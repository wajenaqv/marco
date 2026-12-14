// Cloudflare Worker for the desk display.
//
// Static files are served straight from dist/ (see wrangler.jsonc); only
// requests to /api/* run this code.
//
// GET /api/now-playing -> what you're listening to on Spotify right now,
// or the last track played. Shape:
//   { playing, title, artists, album, url, image, duration_ms, progress_ms?,
//     played_at?, profile }                    (200)
//   { error }                                  (503 not configured, 502 Spotify down)
//
// Secrets (Cloudflare dashboard -> Workers -> your Worker -> Settings ->
// Variables and secrets, never in the repo): SPOTIFY_CLIENT_ID,
// SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN (from scripts/spotify-token.js,
// scopes user-read-currently-playing, user-read-recently-played and, for the
// desk page's play and skip buttons, user-modify-playback-state).
// Answers are cached at the edge for 5 s (fresh enough to follow song
// changes, while visitors still can't hammer Spotify); the profile link,
// which never changes, is fetched at most once an hour per Worker instance.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";
const CACHE_SECONDS = 5;
const PROFILE_MS = 60 * 60 * 1000;
let cachedProfile = { url: null, until: 0 };

// Spotify access tokens last an hour; keep one per Worker instance
let cachedToken = { value: null, expires: 0, scope: "" };
const CONTROL_SCOPE = "user-modify-playback-state";
const canControl = () => cachedToken.scope.split(" ").includes(CONTROL_SCOPE);

async function accessToken(env) {
  if (cachedToken.value && Date.now() < cachedToken.expires - 60_000) return cachedToken.value;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: env.SPOTIFY_REFRESH_TOKEN }),
  });
  if (!res.ok) throw new Error(`spotify token: ${res.status}`);
  const data = await res.json();
  // the access the refresh token was given: play and skip need
  // user-modify-playback-state, which older tokens don't have
  cachedToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000, scope: data.scope || "" };
  return cachedToken.value;
}

const describe = (t) =>
  t && {
    title: t.name,
    artists: (t.artists ?? []).map((a) => a.name),
    album: t.album?.name ?? null,
    url: t.external_urls?.spotify ?? null,
    duration_ms: t.duration_ms ?? null,
    // smallest cover that is at least 64 px (Spotify sends 640, 300 and 64)
    image: [...(t.album?.images ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0)).find((i) => (i.width ?? 0) >= 64)?.url ?? t.album?.images?.[0]?.url ?? null,
  };

export async function nowPlaying(env) {
  const token = await accessToken(env);
  const headers = { Authorization: `Bearer ${token}` };
  const needProfile = !cachedProfile.url || Date.now() > cachedProfile.until;
  const [current, me] = await Promise.all([fetch(`${API}/me/player/currently-playing`, { headers }), needProfile ? fetch(`${API}/me`, { headers }) : null]);
  if (me?.ok) cachedProfile = { url: (await me.json()).external_urls?.spotify ?? null, until: Date.now() + PROFILE_MS };
  const profile = cachedProfile.url;

  // 200 with a track = something is loaded (maybe paused); 204 = nothing
  if (current.status === 200) {
    const data = await current.json();
    if (data.item && data.currently_playing_type === "track") {
      return { playing: Boolean(data.is_playing), ...describe(data.item), progress_ms: data.progress_ms ?? 0, profile, canControl: canControl() };
    }
  }
  const recent = await fetch(`${API}/me/player/recently-played?limit=1`, { headers });
  if (recent.ok) {
    const item = (await recent.json()).items?.[0];
    if (item) return { playing: false, ...describe(item.track), played_at: item.played_at, profile, canControl: canControl() };
  }
  return { playing: false, profile, canControl: canControl() };
}

const json = (body, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });

// The iPad desk display (desk/). Private: birthdays and plans, and what the
// iPad shows. Needs the D1 database bound as DESK (schema in worker/desk.sql).
// Keys are checked by their SHA-256 against desk_keys, so no key is stored
// anywhere but in its own link. Two kinds:
//   read     the iPad's: reads the dates and the settings
//   control  the remote page's (desk/remote/): also changes the settings
// A key comes in the x-desk-key header (or ?key=).
//
// GET  /api/desk          -> { items: [{ title, kind, md } | { title, kind, date, end }] }
// GET  /api/desk/photos   -> { photos: [{ id, w, h }], limit, max }
// GET  /api/desk/photo?id=  -> the JPEG
// POST /api/desk/photos   a JPEG (already resized by the remote) -> { id }   (control key only)
// DELETE /api/desk/photo?id=                                                  (control key only)
// POST /api/desk/photo?id=  { fx, fy, fz } where the crop leans, 0-100 each (or null), and its zoom 1-4  (control key only)
// GET  /api/desk/state    -> { settings, rev, now }   (the iPad asks every few seconds)
// POST /api/desk/state    { settings } -> the same     (either key: the iPad saves its own settings screen here too)
// errors: { error }  403 wrong or missing key, 400 bad settings, 503 not configured
// desk_items holds the dates: add and edit them on the remote page, or insert
// rows yourself (see worker/desk.sql).
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const priv = (body, status) => {
  const res = json(body, status);
  res.headers.set("x-robots-tag", "noindex");
  return res;
};

/** The key's role ("read" or "control"), or null */
async function deskRole(env, request, url) {
  const key = request.headers.get("x-desk-key") ?? url.searchParams.get("key") ?? "";
  if (key.length < 24) return null;
  const row = await env.DESK.prepare("SELECT role FROM desk_keys WHERE hash = ?").bind(await sha256(key)).first();
  return row ? row.role || "read" : null;
}

async function desk(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  if (!(await deskRole(env, request, url))) return priv({ error: "forbidden" }, 403);
  const { results } = await env.DESK.prepare("SELECT title, kind, md, date, end_date AS end FROM desk_items").all();
  // leave out empty fields, so each item is either yearly (md) or once (date)
  const items = results.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v != null && v !== "")));
  return priv({ items }, 200);
}

// What the remote page may set, and nothing else (desk.js reads the same)
const DESK_WALLS = ["shimmer", "pond", "satin", "marble", "planet", "ink", "cloudsea", "silk", "currents", "magnet"];
const DESK_EVERY = [15, 60, 300, 1800];
const DESK_VIEWS = ["wall", "next", "photos", "music", "timer", "wifi"];
const DESK_CLOCKS = ["text", "heywajih", "extruded", "flip-dot", "words"];
const frameMm = (v) => (typeof v === "number" && isFinite(v) ? Math.max(0, Math.min(30, Math.round(v))) : 4);
const nightMin = (v, d) => (typeof v === "number" && isFinite(v) && v >= 0 && v < 1440 ? (Math.round(v / 15) * 15) % 1440 : d);
function deskRow(r) {
  if (!Array.isArray(r)) return ["home", "photos", "next", "music"];
  const out = [];
  r.forEach((n) => {
    if (["home", "photos", "next", "music"].includes(n) && !out.includes(n)) out.push(n);
  });
  if (!out.includes("home")) out.unshift("home");
  return out;
}
function cleanSettings(s) {
  if (!s || typeof s !== "object") return null;
  const out = {
    mode: s.mode === "photos" ? "photos" : "wall",
    // the layout: screens left to right (home always), what swipes bring, where it goes back to
    row: deskRow(s.row),
    swipeUp: ["timer", "wifi", "off"].includes(s.swipeUp) ? s.swipeUp : "timer",
    swipeDown: ["timer", "wifi", "off"].includes(s.swipeDown) ? s.swipeDown : "wifi",
    idle: ["last", "home", "photos"].includes(s.idle) ? s.idle : "last",
    every: DESK_EVERY.includes(s.every) ? s.every : 60,
    wall: DESK_WALLS.includes(s.wall) ? s.wall : "shimmer",
    clock: s.clock !== false,
    clockStyle: DESK_CLOCKS.includes(s.clockStyle) ? s.clockStyle : "text",
    big: s.big === true,
    np: s.np === false || s.np === "off" ? "off" : s.np === "change" ? "change" : "always",
    art: s.art === "cover" || s.art === "off" ? s.art : "ascii",
    weather: s.weather !== false, // temperature and humidity by the clock
    dim: [0, 1, 2, 3].includes(s.dim) ? s.dim : 0,
    bgDim: [0, 1, 2, 3].includes(s.bgDim) ? s.bgDim : 0,
    night: s.night === true,
    // the night screen's hours, minutes after midnight in 15 minute steps
    nightFrom: nightMin(s.nightFrom, 23 * 60),
    nightTo: nightMin(s.nightTo, 7 * 60),
    // where the clock sits and how it moves (drift, or switch corners every so often)
    clockPos: ["bl", "br", "tl", "tr", "c"].includes(s.clockPos) ? s.clockPos : "bl",
    clockMove: ["off", "drift", "switch"].includes(s.clockMove) ? s.clockMove : "drift",
    clockEvery: [15, 60, 180].includes(s.clockEvery) ? s.clockEvery : 60,
    // a 24 hour clock, and dates coming up within soonDays shown on home
    h24: s.h24 === true,
    soon: s.soon !== false,
    soonDays: [1, 3, 7, 14].includes(s.soonDays) ? s.soonDays : 7,
    orient: ["landscape", "portrait"].includes(s.orient) ? s.orient : "auto",
    flip: s.flip === true,
    qr: s.qr === "dots" ? "dots" : "tiles", // the Wi-Fi QR code's look
    // fit to frame: on, the inset in mm from each edge, and when it last changed
    frame: s.frame === true,
    fT: frameMm(s.fT),
    fR: frameMm(s.fR),
    fB: frameMm(s.fB),
    fL: frameMm(s.fL),
    frameAt: typeof s.frameAt === "number" && isFinite(s.frameAt) ? Math.round(s.frameAt) : 0,
    // when the remote last asked the iPad to reload its page
    reloadAt: typeof s.reloadAt === "number" && isFinite(s.reloadAt) ? Math.round(s.reloadAt) : 0,
    // the screen the remote last picked, and when, so picking it again shows it again
    view: DESK_VIEWS.includes(s.view) ? s.view : null,
    viewAt: typeof s.viewAt === "number" && isFinite(s.viewAt) ? Math.round(s.viewAt) : 0,
    timer: null,
  };
  if (out.swipeDown === out.swipeUp && out.swipeUp !== "off") out.swipeDown = "off";
  if (out.idle === "photos" && !out.row.includes("photos")) out.idle = "last";
  const t = s.timer;
  const ms = (n) => typeof n === "number" && isFinite(n) && n > 0;
  if (t && ms(t.end) && ms(t.total)) out.timer = { end: Math.round(t.end), total: Math.round(t.total) };
  else if (t && ms(t.left) && ms(t.total)) out.timer = { left: Math.round(t.left), total: Math.round(t.total) };
  return out;
}

async function deskSeen(env, request, role) {
  const ua = (request.headers.get("user-agent") || "unknown").slice(0, 200);
  await env.DESK.prepare(
    "INSERT INTO desk_seen (ua, role, at) VALUES (?, ?, datetime('now')) " +
      "ON CONFLICT(ua) DO UPDATE SET role = excluded.role, at = excluded.at WHERE desk_seen.at < datetime('now', '-60 seconds')",
  )
    .bind(ua, role)
    .run();
}
async function deskState(request, env, url, ctx) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  // when each kind of device (by its browser's description, nothing else) last
  // asked, at most once a minute: shows whether a screen is reaching the server
  if (ctx) ctx.waitUntil(deskSeen(env, request, role).catch(() => {}));
  if (request.method === "POST") {
    // both keys: the iPad's own settings screen saves here too, so every page
    // that opens gets the same settings (photos, dates and Wi-Fi stay remote-only)
    let body;
    try {
      body = await request.json();
    } catch {
      return priv({ error: "bad settings" }, 400);
    }
    // { patch }: only the settings a page changed, laid over what's saved, so a
    // page opened on a second screen (or an old copy) can't put back the rest.
    // A whole copy ({ settings }) comes only from pages built before patches:
    // it isn't saved (it could be stale), and the page is told so (409) rather
    // than quietly given the old settings back, which looked like a pick that
    // didn't stick. A remote reloads itself on 409
    if (body && body.settings && !body.patch) return priv({ error: "this page is out of date: reload it" }, 409);
    let next = null;
    if (body && body.patch && typeof body.patch === "object" && !Array.isArray(body.patch)) {
      const row = await env.DESK.prepare("SELECT settings FROM desk_state WHERE id = 1").first();
      let saved = {};
      try {
        saved = row ? JSON.parse(row.settings) || {} : {};
      } catch {}
      next = { ...saved, ...body.patch };
    }
    const settings = next && cleanSettings(next);
    if (settings) await env.DESK.prepare(
      "INSERT INTO desk_state (id, settings, rev, updated) VALUES (1, ?, 1, datetime('now')) " +
        "ON CONFLICT(id) DO UPDATE SET settings = excluded.settings, rev = desk_state.rev + 1, updated = excluded.updated",
    )
      .bind(JSON.stringify(settings))
      .run();
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  const row = await env.DESK.prepare("SELECT settings, rev FROM desk_state WHERE id = 1").first();
  return priv({ settings: row ? JSON.parse(row.settings) : null, rev: row ? row.rev : 0, now: Date.now() }, 200);
}

// The desk's dates, edited from the remote (control key only):
// GET    /api/desk/items       -> { items: [{ id, title, kind, md, date, end }] }
// POST   /api/desk/items       { id?, title, kind, md } for a yearly date (MM-DD),
//                              or { id?, title, kind, date, end? } for a one-off (YYYY-MM-DD)
// DELETE /api/desk/items?id=
const ITEM_KINDS = ["birthday", "anniversary", "event"];
const realDay = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const isMd = (v) => typeof v === "string" && /^\d\d-\d\d$/.test(v) && realDay(2024, +v.slice(0, 2), +v.slice(3));
const isDay = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && realDay(+v.slice(0, 4), +v.slice(5, 7), +v.slice(8));

async function deskItems(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  if ((await deskRole(env, request, url)) !== "control") return priv({ error: "forbidden" }, 403);
  if (request.method === "POST") {
    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return priv({ error: "send JSON" }, 400);
    const title = typeof b.title === "string" ? b.title.trim().replace(/\s+/g, " ") : "";
    if (!title || title.length > 80) return priv({ error: "the name must be 1 to 80 characters" }, 400);
    const kind = ITEM_KINDS.includes(b.kind) ? b.kind : "event";
    let md = null, date = null, end = null;
    if (b.md != null) {
      if (!isMd(b.md)) return priv({ error: "that isn't a real day" }, 400);
      md = b.md;
    } else {
      if (!isDay(b.date)) return priv({ error: "pick a date" }, 400);
      date = b.date;
      if (b.end != null && b.end !== "") {
        if (!isDay(b.end) || b.end < date) return priv({ error: "the end must be on or after the start" }, 400);
        if (b.end !== date) end = b.end;
      }
    }
    const id = parseInt(b.id, 10);
    if (id > 0) {
      const res = await env.DESK.prepare("UPDATE desk_items SET title = ?, kind = ?, md = ?, date = ?, end_date = ? WHERE id = ?")
        .bind(title, kind, md, date, end, id)
        .run();
      if (!res.meta.changes) return priv({ error: "that date is gone" }, 404);
    } else {
      const n = await env.DESK.prepare("SELECT COUNT(*) AS n FROM desk_items").first();
      if (n.n >= 500) return priv({ error: "that's 500 dates, remove some first" }, 409);
      await env.DESK.prepare("INSERT INTO desk_items (title, kind, md, date, end_date, source) VALUES (?, ?, ?, ?, ?, 'remote')")
        .bind(title, kind, md, date, end)
        .run();
    }
  } else if (request.method === "DELETE") {
    const id = parseInt(url.searchParams.get("id"), 10);
    if (!(id > 0)) return priv({ error: "no such date" }, 404);
    await env.DESK.prepare("DELETE FROM desk_items WHERE id = ?").bind(id).run();
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  const { results } = await env.DESK.prepare("SELECT id, title, kind, md, date, end_date AS end FROM desk_items ORDER BY id").all();
  return priv({ items: results }, 200);
}

// Photos for the iPad's photo mode, kept as BLOBs in the same free D1
// database. Capped so it can't grow past the free plan (500 MB a database):
// at most PHOTO_LIMIT photos of at most PHOTO_MAX bytes, 100 MB in all
const PHOTO_LIMIT = 100;
const PHOTO_MAX = 1000000;

async function deskPhotos(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  if (request.method === "POST") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    if (request.headers.get("content-type") !== "image/jpeg") return priv({ error: "send a JPEG" }, 415);
    const body = await request.arrayBuffer();
    const b = new Uint8Array(body);
    if (body.byteLength > PHOTO_MAX) return priv({ error: "photo too big" }, 413);
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return priv({ error: "send a JPEG" }, 415);
    const n = await env.DESK.prepare("SELECT COUNT(*) AS n FROM desk_photos").first();
    if (n.n >= PHOTO_LIMIT) return priv({ error: `full: ${PHOTO_LIMIT} photos at most, remove some first` }, 409);
    const w = Math.max(0, Math.min(10000, parseInt(request.headers.get("x-width"), 10) || 0));
    const h = Math.max(0, Math.min(10000, parseInt(request.headers.get("x-height"), 10) || 0));
    const res = await env.DESK.prepare("INSERT INTO desk_photos (data, w, h, bytes, added) VALUES (?, ?, ?, ?, datetime('now'))")
      .bind(body, w, h, body.byteLength)
      .run();
    return priv({ id: res.meta.last_row_id }, 200);
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  const { results } = await env.DESK.prepare("SELECT id, w, h, fx, fy, fz FROM desk_photos ORDER BY id").all();
  return priv({ photos: results, limit: PHOTO_LIMIT, max: PHOTO_MAX }, 200);
}

async function deskPhoto(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  const id = parseInt(url.searchParams.get("id"), 10);
  if (!(id > 0)) return priv({ error: "no such photo" }, 404);
  if (request.method === "DELETE") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    await env.DESK.prepare("DELETE FROM desk_photos WHERE id = ?").bind(id).run();
    return priv({ ok: true }, 200);
  } else if (request.method === "POST") {
    // where this photo's crop leans, set by dragging it on the remote
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    const body = await request.json().catch(() => null);
    if (!body) return priv({ error: "send JSON" }, 400);
    const pct = (v) => (v === null || v === undefined || !isFinite(Number(v)) ? null : Math.round(Math.max(0, Math.min(100, Number(v))) * 10) / 10);
    const fx = pct(body.fx), fy = pct(body.fy);
    // and how far in it's zoomed, 1 (none) to 4
    const fz = fx === null || !isFinite(Number(body.fz)) ? null : Math.round(Math.max(1, Math.min(4, Number(body.fz))) * 100) / 100;
    await env.DESK.prepare("UPDATE desk_photos SET fx = ?, fy = ?, fz = ? WHERE id = ?").bind(fx, fy, fz, id).run();
    return priv({ ok: true, fx, fy, fz }, 200);
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  const row = await env.DESK.prepare("SELECT data FROM desk_photos WHERE id = ?").bind(id).first();
  if (!row) return priv({ error: "no such photo" }, 404);
  return new Response(new Uint8Array(row.data), {
    headers: {
      "content-type": "image/jpeg",
      // a photo never changes under its id: the iPad keeps it a week
      "cache-control": "private, max-age=604800",
      "x-robots-tag": "noindex",
    },
  });
}

// The Wi-Fi for the desk's guest QR code. GET (either key): { wifi: { ssid,
// pass, sec } } or { wifi: null }; the iPad needs the password to draw the
// code, and nothing comes back without a valid key. POST (control key only):
// { ssid, pass, sec }; sec is "password" (any WPA network: phones work out
// WPA2 or WPA3 by themselves) or "open" (no password). An empty pass keeps the
// one saved, so the remote never has to load it. DELETE (control key) forgets it.
// Rows saved before as "WPA2" or "WPA3" read as "password".
const wifiSec = (v) => (v === "open" ? "open" : "password");
async function deskWifi(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  if (request.method === "POST") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return priv({ error: "bad wifi" }, 400);
    }
    const ssid = typeof body?.ssid === "string" ? body.ssid : "";
    let pass = typeof body?.pass === "string" ? body.pass : "";
    const sec = wifiSec(body?.sec);
    if (!ssid || ssid.length > 32) return priv({ error: "the network name must be 1 to 32 characters" }, 400);
    if (sec === "open") pass = "";
    else {
      if (!pass) {
        const old = await env.DESK.prepare("SELECT pass FROM desk_wifi WHERE id = 1").first();
        if (!old || !old.pass) return priv({ error: "type the password" }, 400);
        pass = old.pass;
      }
      if (pass.length < 8 || pass.length > 63) return priv({ error: "the password must be 8 to 63 characters" }, 400);
    }
    await env.DESK.prepare(
      "INSERT INTO desk_wifi (id, ssid, pass, sec, updated) VALUES (1, ?, ?, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET ssid = excluded.ssid, pass = excluded.pass, sec = excluded.sec, updated = excluded.updated"
    )
      .bind(ssid, pass, sec)
      .run();
  } else if (request.method === "DELETE") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    await env.DESK.prepare("DELETE FROM desk_wifi WHERE id = 1").run();
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  const row = await env.DESK.prepare("SELECT ssid, pass, sec FROM desk_wifi WHERE id = 1").first();
  // the remote gets the name and type only; the password goes to the iPad
  if (!row) return priv({ wifi: null }, 200);
  const sec = wifiSec(row.sec);
  return priv({ wifi: role === "read" ? { ssid: row.ssid, pass: sec === "open" ? "" : row.pass, sec } : { ssid: row.ssid, sec, hasPass: sec !== "open" } }, 200);
}

// POST /api/desk/player { action: "play" | "pause" | "next" | "previous" }
// Play, pause and skip on your Spotify, from the iPad (read key) or the
// remote (control key). Needs a refresh token with user-modify-playback-state
// (scripts/spotify-token.js asks for it) and Spotify Premium.
// errors: { error: "needs permission" | "no device" | "premium" | ... }
const PLAYER = {
  play: ["PUT", "/me/player/play"],
  pause: ["PUT", "/me/player/pause"],
  next: ["POST", "/me/player/next"],
  previous: ["POST", "/me/player/previous"],
};
async function deskPlayer(request, env, url, ctx) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  if (request.method !== "POST") return priv({ error: "not allowed" }, 405);
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET || !env.SPOTIFY_REFRESH_TOKEN) return priv({ error: "not configured" }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return priv({ error: "bad action" }, 400);
  }
  const how = Object.hasOwn(PLAYER, body?.action) ? PLAYER[body.action] : null;
  if (!how) return priv({ error: "bad action" }, 400);
  let token;
  try {
    token = await accessToken(env);
  } catch {
    return priv({ error: "spotify unavailable" }, 502);
  }
  if (!canControl()) return priv({ error: "needs permission" }, 409);
  const res = await fetch(`${API}${how[1]}`, { method: how[0], headers: { Authorization: `Bearer ${token}`, "Content-Length": "0" } });
  // the song changed: the next /api/now-playing asks Spotify again
  ctx.waitUntil(caches.default.delete(new Request(`${url.origin}/api/now-playing`)));
  if (res.ok) return priv({ ok: true }, 200);
  let reason = "";
  try {
    reason = (await res.json())?.error?.reason || "";
  } catch {}
  if (res.status === 404) return priv({ error: "no device" }, 409);
  if (reason === "PREMIUM_REQUIRED") return priv({ error: "premium" }, 409);
  if (res.status === 401 || res.status === 403) return priv({ error: res.status === 403 && reason ? "spotify said no" : "needs permission" }, 409);
  return priv({ error: "spotify unavailable" }, 502);
}

// GET /api/desk/jam    -> { jam: { link, at } | null }   (either key)
// POST /api/desk/jam   { link }                          (control key only)
// DELETE /api/desk/jam                                    (control key only)
// The invite link of a Spotify Jam, pasted on the remote, for a QR code on the
// iPad's wifi screen. Only Spotify's own links; it lapses after 6 hours.
const JAM_FOR = 6 * 60 * 60 * 1000;
export function jamLink(text) {
  if (typeof text !== "string") return null;
  const t = text.trim();
  if (!t || t.length > 200 || /\s/.test(t)) return null;
  let u;
  try {
    u = new URL(t);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  if (u.hostname !== "open.spotify.com" && u.hostname !== "spotify.link") return null;
  return u.href;
}
async function deskJam(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  if (request.method === "POST") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return priv({ error: "bad link" }, 400);
    }
    const link = jamLink(body?.link);
    if (!link) return priv({ error: "paste a Spotify Jam link (open.spotify.com or spotify.link)" }, 400);
    await env.DESK.prepare("INSERT INTO desk_jam (id, link, at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET link = excluded.link, at = excluded.at")
      .bind(link, Date.now())
      .run();
  } else if (request.method === "DELETE") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    await env.DESK.prepare("DELETE FROM desk_jam WHERE id = 1").run();
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  const row = await env.DESK.prepare("SELECT link, at FROM desk_jam WHERE id = 1").first();
  if (!row) return priv({ jam: null }, 200);
  if (Date.now() - row.at > JAM_FOR) {
    await env.DESK.prepare("DELETE FROM desk_jam WHERE id = 1").run();
    return priv({ jam: null }, 200);
  }
  return priv({ jam: { link: row.link, at: row.at, until: row.at + JAM_FOR } }, 200);
}

// /api/desk/place: where the desk is, for the weather. GET with any key,
// POST { name, lat, lon, tz } or DELETE with the control key. Coordinates are
// kept to 2 decimals (about 1 km): enough for the weather, no closer.
async function deskPlace(request, env, url) {
  if (!env.DESK) return priv({ error: "not configured" }, 503);
  const role = await deskRole(env, request, url);
  if (!role) return priv({ error: "forbidden" }, 403);
  if (request.method === "POST") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return priv({ error: "bad place" }, 400);
    }
    const lat = Math.round(Number(body?.lat) * 100) / 100, lon = Math.round(Number(body?.lon) * 100) / 100;
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return priv({ error: "bad place" }, 400);
    const name = (typeof body?.name === "string" ? body.name : "").trim().slice(0, 80) || "home";
    const tz = typeof body?.tz === "string" && /^[A-Za-z0-9_+\-\/]{1,64}$/.test(body.tz) ? body.tz : "auto";
    await env.DESK.prepare(
      "INSERT INTO desk_place (id, name, lat, lon, tz, updated) VALUES (1, ?, ?, ?, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET name = excluded.name, lat = excluded.lat, lon = excluded.lon, tz = excluded.tz, updated = excluded.updated"
    )
      .bind(name, lat, lon, tz)
      .run();
  } else if (request.method === "DELETE") {
    if (role !== "control") return priv({ error: "forbidden" }, 403);
    await env.DESK.prepare("DELETE FROM desk_place WHERE id = 1").run();
  } else if (request.method !== "GET") return priv({ error: "not allowed" }, 405);
  let row = null;
  try {
    row = await env.DESK.prepare("SELECT name, lat, lon, tz FROM desk_place WHERE id = 1").first();
  } catch {
    return priv({ error: "run the setup again to add the desk_place table" }, 503);
  }
  return priv({ place: row ? { name: row.name, lat: row.lat, lon: row.lon, tz: row.tz } : null }, 200);
}

// GET /api/weather -> { temp, humidity, code, aqi, dust, pm10, warn }
// The weather at home (the place set on the remote, else WEATHER_LAT,
// WEATHER_LON and WEATHER_TZ in wrangler.jsonc "vars") for the desk's clock, from
// Open-Meteo (free, no key), asked at most every 15 minutes. warn is "dusty"
// or "hazy" when the air is bad, else null. Nothing private in it.
const WEATHER_SECONDS = 15 * 60;
/** Where the weather is for: the place set on the remote, else the vars */
async function weatherPlace(env) {
  if (env.DESK) {
    try {
      const row = await env.DESK.prepare("SELECT lat, lon, tz FROM desk_place WHERE id = 1").first();
      if (row) return { lat: row.lat, lon: row.lon, tz: row.tz || "auto" };
    } catch {} // no desk_place table yet: setup adds it
  }
  if (env.WEATHER_LAT === undefined || env.WEATHER_LON === undefined) return null;
  return { lat: Number(env.WEATHER_LAT), lon: Number(env.WEATHER_LON), tz: env.WEATHER_TZ || "auto" };
}
async function weather(place) {
  const { lat, lon } = place;
  if (!isFinite(lat) || !isFinite(lon)) throw new Error("weather: no place set");
  const q = `latitude=${lat}&longitude=${lon}&timezone=${encodeURIComponent(place.tz)}`;
  const [f, a] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,relative_humidity_2m,weather_code,is_day`),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=us_aqi,pm10,pm2_5,dust`),
  ]);
  if (!f.ok) throw new Error(`weather: ${f.status}`);
  const c = (await f.json()).current ?? {};
  const air = a.ok ? (await a.json()).current ?? {} : {};
  const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
  const out = {
    temp: num(c.temperature_2m),
    humidity: num(c.relative_humidity_2m),
    code: num(c.weather_code),
    day: c.is_day === 1,
    aqi: num(air.us_aqi),
    dust: num(air.dust),
    pm10: num(air.pm10),
  };
  // dust in the air (µg/m³) or coarse particles from a sandstorm, else a
  // poor air quality index (US AQI over 100: unhealthy for some people)
  out.warn = (out.dust ?? 0) >= 150 || (out.pm10 ?? 0) >= 250 ? "dusty" : (out.aqi ?? 0) > 100 ? "hazy" : null;
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/now-playing") {
      if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET || !env.SPOTIFY_REFRESH_TOKEN) return json({ error: "not configured" }, 503);
      const cache = caches.default;
      const key = new Request(`${url.origin}${url.pathname}`);
      const hit = await cache.match(key);
      if (hit) return hit;
      let res;
      try {
        res = json(await nowPlaying(env), 200, CACHE_SECONDS);
      } catch {
        return json({ error: "spotify unavailable" }, 502);
      }
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    // the album cover, passed through from Spotify's image host so the desk
    // page can read its colours (a canvas can't read another site's picture
    // unless that site allows it). Only Spotify's cover images, nothing else
    if (url.pathname === "/api/now-playing/art") {
      const u = url.searchParams.get("u") || "";
      // Spotify's own image hosts only (i.scdn.co, mosaic.scdn.co, image-cdn-*.spotifycdn.com)
      if (!/^https:\/\/((i|mosaic)\.scdn\.co|image-cdn-[a-z0-9-]+\.spotifycdn\.com)\/image\/[A-Za-z0-9]{16,128}$/.test(u))
        return json({ error: "not a cover" }, 400);
      const cache = caches.default;
      const key = new Request(`${url.origin}${url.pathname}?u=${encodeURIComponent(u)}`);
      const hit = await cache.match(key);
      if (hit) return hit;
      const up = await fetch(u);
      const type = up.headers.get("content-type") || "";
      if (!up.ok || !type.startsWith("image/")) return json({ error: "no cover" }, 502);
      const res = new Response(up.body, { headers: { "content-type": type, "cache-control": "public, max-age=86400" } });
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    if (url.pathname === "/api/desk") return desk(request, env, url);
    if (url.pathname === "/api/desk/state") return deskState(request, env, url, ctx);
    if (url.pathname === "/api/desk/items") return deskItems(request, env, url);
    if (url.pathname === "/api/desk/photos") return deskPhotos(request, env, url);
    if (url.pathname === "/api/desk/photo") return deskPhoto(request, env, url);
    if (url.pathname === "/api/desk/wifi") return deskWifi(request, env, url);
    if (url.pathname === "/api/desk/jam") return deskJam(request, env, url);
    if (url.pathname === "/api/desk/place") return deskPlace(request, env, url);
    if (url.pathname === "/api/desk/player") return deskPlayer(request, env, url, ctx);
    if (url.pathname === "/api/weather") {
      const place = await weatherPlace(env);
      if (!place) return json({ error: "weather unavailable" }, 502);
      // cached per place (inside Cloudflare only), so a new place shows at once
      const cache = caches.default;
      const key = new Request(`${url.origin}${url.pathname}?at=${place.lat},${place.lon}`);
      const hit = await cache.match(key);
      if (hit) return hit;
      let res;
      try {
        res = json(await weather(place), 200, WEATHER_SECONDS);
      } catch {
        return json({ error: "weather unavailable" }, 502);
      }
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
    // Not normally reached (only /api/* runs the Worker), but serve files if it is
    return env.ASSETS.fetch(request);
  },
};
