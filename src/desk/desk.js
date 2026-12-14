// The iPad desk display (desk/index.html). Its screens:
//   home    the wallpaper, with the clock (in one of AfterGlow's styles, or big
//           in the middle), the timer and what's playing on Spotify
//   next    up next: the coming birthdays, anniversaries and plans
//   photos  a slideshow of the photos sent from the remote page, with the clock
//   timer   the timer
//   wifi    a QR code guests scan with a phone camera to join the home Wi-Fi,
//           and, while a Spotify Jam's link is set on the remote, one to join it
//   settings wallpaper, clock style, big clock, now playing, dim, night screen
// Home, up next and photos sit in a row, swiped left and right; swipe up for
// the timer, down for wifi; press and hold for settings. Screens other than
// home and photos go home by themselves after a minute (wifi after ten, so a
// guest has time to scan). A tap on home or photos brings up play, pause and
// skip for Spotify. Keys and the mouse stand in on a desktop.
//
// Written for Safari 12 (old iPad Air on iOS 12): Vite lowers the syntax
// (build.target in vite.config.js), but APIs must exist there too, so no
// flexbox gap, ResizeObserver, Array.at, replaceAll or the like.
//
// The key (in the iPad's link as ?key= or #key=, then kept in localStorage)
// reads two things from worker/index.js, in the x-desk-key header:
//   /api/desk         the dates. Items:
//     { title, kind: "birthday" | "anniversary" | "event", md: "04-21" }     every year
//     { title, kind, date: "2027-03-12", end: "2027-03-14" }                once
//     The next date of each is worked out here, in the iPad's own time zone.
//   /api/desk/photos  the photo mode's photos (each from /api/desk/photo?id=)
//   /api/desk/wifi    the home Wi-Fi's name and password (or none), for the QR
//     code. Kept only in memory here, never in localStorage or on the page.
//   /api/desk/state   what the remote page (desk/remote.html, its own key) last
//     set, asked every few seconds. A newer one replaces what's set here; what's
//     changed on the iPad itself stays until the remote changes something.

import "./desk.css";
import "./marco.css";
import { DIM_ALPHA, BG_ALPHA, FRAME_SHOW, VIEWS, changedFrom, clean, defaults, clockText, drawSettings, drawTimer, el, timerDone, timerLeft } from "./shared.js";
import { QUIET, drawWifi, wifiMatrix, wifiText } from "./wifi.js";
import { drawClock, refreshOf } from "./clock.js";
import { keepAwake } from "./awake.js";
import { HOST } from "./host.js";
import * as chime from "./chime.js";
import { drawView, phaseAt } from "./remote-view.js";

const params = new URLSearchParams(location.search);
const hashKey = (location.hash.match(/key=([^&]+)/) || [])[1];
// ?demo (or window.DESK_DEMO, set by a preview copy that has no query string)
// reads sample data from ./demo.json, the remote's changes from this browser's
// localStorage, and draws the wallpaper on the CPU, as the iPad does
const demo = params.has("demo") || !!window.DESK_DEMO;
const SHOW = 8; // rows on up next
const HORIZON = 366; // days ahead worth showing
const BACK_AFTER = 60 * 1000;
const WIFI_STAYS = 10 * 60 * 1000; // the Wi-Fi screen stays longer, for a guest to scan
const REFRESH = 30 * 60 * 1000;
const STATE_EVERY = 5 * 1000; // how often the iPad asks for the remote's changes
const NP_EVERY = 15 * 1000;
const DONE_FOR = 2 * 60 * 1000; // "time's up" shows this long, or until a tap
const WAKE_FOR = 60 * 1000; // a touch lifts the night screen this long

// ---- the key ----
let key = params.get("key") || (hashKey ? decodeURIComponent(hashKey) : "");
try {
  if (key) localStorage.setItem("desk-key", key);
  else key = localStorage.getItem("desk-key") || "";
} catch (e) {}

// ---- settings (kept on the iPad) ----
let settings = clean(null);
let rev = 0; // the last remote change applied
// Settings live on the server (/api/desk/state), so every page that opens
// gets them: a change here is sent there too. synced: this page has had the
// server's settings at least once (until then it keeps its own choices where
// the server still has the default, and sends them)
let synced = false;
let pending = {}; // changes made here, not yet on the server
try {
  settings = clean(JSON.parse(localStorage.getItem("desk-settings") || "null"));
  rev = +localStorage.getItem("desk-rev") || 0;
  synced = localStorage.getItem("desk-synced") === "1";
} catch (e) {}
function save() {
  try {
    localStorage.setItem("desk-settings", JSON.stringify(settings));
    localStorage.setItem("desk-rev", String(rev));
    if (synced) localStorage.setItem("desk-synced", "1");
  } catch (e) {}
}
// the server's clock minus this one's, so a timer set on the PC ends on time here
let offset = 0;
const now = () => Date.now() + offset;

// ---- the wallpaper ----
const here = /\/$/.test(location.pathname) ? location.pathname : location.pathname.replace(/\/desk$/, "/desk/").replace(/[^/]*$/, "");
const pass = new URLSearchParams();
pass.set("hover", "0");
// a coarser grid than on a desktop, for the old iPad's CPU (?font= ?dpr= ?fps= override)
pass.set("font", params.get("font") || "10");
if (demo) pass.set("render", "cpu");
["tint", "water", "dpr", "fps", "render"].forEach((k) => {
  if (params.has(k)) pass.set(k, params.get(k));
});
const wall = document.getElementById("wall");
let turn = 0; // degrees the orientation setting turns the page: 0, 90, 180 or 270
let pageW = innerWidth, pageH = innerHeight; // the page's own size, once turned
let paused = false; // the night screen stops the wallpaper, sparing the old CPU
let photos = []; // photo mode's photos: [{ id, w, h }] (or { src } in the preview)
// the photos screen, with photos to show
const photoMode = () => screen === "photos" && photos.length > 0;
function setWall() {
  // photo mode needs no wallpaper underneath: stopped, it spares the CPU
  // on the iPad (a touch screen): one pixel per CSS px, a quarter of the
  // pixels to fill, and shimmer as fast as the iPad keeps up (see shimmer.js)
  const q = new URLSearchParams(pass.toString());
  if ("ontouchstart" in window) {
    if (!params.has("dpr")) q.set("dpr", "1");
    if (!params.has("fps") && settings.wall === "shimmer") q.set("fps", "auto");
  }
  const src = paused || photoMode() ? "about:blank" : here + settings.wall + (demo ? ".html" : "") + "?" + q.toString();
  if (wall.getAttribute("src") !== src) wall.src = src;
}

// ---- dates ----
const DAY = 86400000;
const pad = (n) => (n < 10 ? "0" : "") + n;
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parseDay = (s) => {
  const p = s.split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
};
const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const short = (d) => WEEKDAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()];

// The next time each item happens, from today: { item, start, end, inDays, now }
function upcoming(items, today) {
  const out = [];
  const seen = {};
  items.forEach((item) => {
    if (!item || !item.title) return;
    let start, end;
    if (item.md) {
      const p = item.md.split("-").map(Number);
      start = new Date(today.getFullYear(), p[0] - 1, p[1]);
      if (start < today) start = new Date(today.getFullYear() + 1, p[0] - 1, p[1]);
      end = start;
    } else if (item.date) {
      start = parseDay(item.date);
      end = item.end ? parseDay(item.end) : start;
      if (end < today) return; // over
    } else return;
    // the same thing from two places (say a birthday in two calendars) shows once
    const id = item.title.toLowerCase().replace(/\W+/g, " ").trim() + "|" + start.getMonth() + "-" + start.getDate();
    if (seen[id]) return;
    seen[id] = true;
    const inDays = daysBetween(today, start);
    if (inDays > HORIZON) return;
    out.push({ item: item, start: start, end: end, inDays: inDays, now: start <= today && end >= today });
  });
  out.sort((a, b) => a.start - b.start || a.item.title.localeCompare(b.item.title));
  return out;
}

function when(u) {
  if (u.now && u.inDays < 0) return "now";
  if (u.inDays === 0) return "today";
  if (u.inDays === 1) return "tomorrow";
  return u.inDays + " days";
}

function dateText(u) {
  if (+u.end === +u.start) return short(u.start);
  if (u.start.getMonth() === u.end.getMonth()) return u.start.getDate() + "-" + short(u.end).replace(/^\w+ /, "");
  return short(u.start) + " - " + short(u.end);
}

// ---- coming up, under the weather on home ----
// The dates within settings.soonDays, the nearest two: "Sam's birthday · in 3 days"
const soonEl = document.getElementById("soon");
let soonSig = "";
function drawSoon(d) {
  const today = midnight(d);
  const on = settings.soon && (settings.clock || settings.big) && items;
  const sig = [on, settings.soonDays, +today, items ? JSON.stringify(items).length + ":" + items.length : 0].join("|");
  if (sig === soonSig) return;
  soonSig = sig;
  while (soonEl.firstChild) soonEl.removeChild(soonEl.firstChild);
  const rows = on ? upcoming(items, today).filter((u) => u.now || u.inDays <= settings.soonDays).slice(0, 2) : [];
  rows.forEach((u) => {
    const how = u.now && u.inDays < 0 ? "now" : u.inDays === 0 ? "today" : u.inDays === 1 ? "tomorrow" : "in " + u.inDays + " days";
    const line = el("div", "desk-soon-row" + (u.inDays <= 0 || u.now ? " is-today" : ""), u.item.title + "  \u00b7  " + how);
    soonEl.appendChild(line);
  });
  soonEl.style.display = rows.length ? "" : "none";
}

// ---- drawing up next ----
const list = document.getElementById("list");
const statusLine = document.getElementById("status");
const todayLine = document.getElementById("today");
let items = null; // null: not loaded yet
let note = "";

function draw() {
  const now = new Date();
  const today = midnight(now);
  todayLine.textContent = short(today);
  while (list.firstChild) list.removeChild(list.firstChild);
  if (items) {
    const rows = upcoming(items, today).slice(0, SHOW);
    rows.forEach((u) => {
      const li = el("li", "desk-row" + (u.inDays <= 0 || u.now ? " is-today" : u.inDays <= 7 ? " is-soon" : ""));
      li.appendChild(el("span", "desk-when", when(u)));
      li.appendChild(el("span", "desk-title", u.item.title));
      li.appendChild(el("span", "desk-date", dateText(u)));
      list.appendChild(li);
    });
    if (!rows.length) list.appendChild(el("li", "desk-row desk-empty", "nothing coming up"));
  }
  statusLine.textContent = note;
}

// ---- loading ----
function cached() {
  try {
    return JSON.parse(localStorage.getItem("desk-items") || "null");
  } catch (e) {
    return null;
  }
}

function load() {
  if (!demo && !key) {
    note = "no key: open this page from the link with the key in it";
    return draw();
  }
  const url = demo ? here + "demo.json" : "/api/desk";
  fetch(url, { cache: "no-store", headers: demo ? {} : { "x-desk-key": key } })
    .then((res) => {
      if (res.status === 403) throw new Error("this key doesn't work any more");
      if (!res.ok) throw new Error("couldn't load (" + res.status + ")");
      return res.json();
    })
    .then((data) => {
      items = data.items || [];
      const t = new Date();
      note = "updated " + pad(t.getHours()) + ":" + pad(t.getMinutes());
      try {
        if (!demo) localStorage.setItem("desk-items", JSON.stringify(items));
      } catch (e) {}
      draw();
    })
    .catch((err) => {
      // offline or the server is down: keep the last list we had
      if (!items) items = cached();
      note = items ? "offline, showing the last list" : err.message;
      draw();
    });
}

// ---- the wallpaper screen: clock, timer, now playing, dim ----
const corner = document.getElementById("corner");
const clockBox = document.getElementById("clockbox");
const timeEl = document.getElementById("time");
const dayEl = document.getElementById("day");
const timerEl = document.getElementById("timer");
const npBox = document.getElementById("np");
const art = document.getElementById("art");
const npTitle = document.getElementById("np-title");
const npArtist = document.getElementById("np-artist");
const npLabel = npBox.querySelector(".desk-np-label");
// the controls a tap brings up over home and photos, and the music screen
const pop = document.getElementById("np-pop");
const popLabel = document.getElementById("pop-label");
const popTitle = document.getElementById("pop-title");
const popArtist = document.getElementById("pop-artist");
const toggleIcons = document.querySelectorAll(".desk-toggle-icon");
const notes = [document.getElementById("pop-note"), document.getElementById("m-note")];
const m = {
  art: document.getElementById("m-art"),
  cover: document.getElementById("m-cover"),
  ascii: document.getElementById("m-ascii"),
  label: document.getElementById("m-label"),
  title: document.getElementById("m-title"),
  artist: document.getElementById("m-artist"),
  bar: document.getElementById("m-bar"),
  at: document.getElementById("m-at"),
  len: document.getElementById("m-len"),
};
// a touch on any of these is a press, never a swipe, hold or tap on the page
const isCtl = (t) => !!(t && t.closest && t.closest(".desk-np-ctl, .desk-pop"));
const weatherEl = document.getElementById("weather");
const dimEl = document.getElementById("dim");
const bgDimEl = document.getElementById("bgdim");
let frameGuideUntil = 0;
const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let playing = null; // the song now playing, or null
let track = null; // the song loaded on Spotify, playing or paused, or null
let heard = false; // a real answer from Spotify has come back (loadPlaying)
let misses = 0; // empty or failed answers in a row
let retryTimer = 0;
// the controls show over the page for this long after a tap on home or photos
const CTL_FOR = 8 * 1000;
let ctlAt = -CTL_FOR;
let noteTimer = 0;
const ctlOn = () => Date.now() - ctlAt < CTL_FOR;
const PLAY_ICON = "M7 4.5v15L19.5 12z";
const PAUSE_ICON = "M6 5h4v14H6zM14 5h4v14h-4z";
// "on song change": now playing shows this long when the song changes (or
// music starts), then fades out
const NP_SHOW = 10 * 1000;
let songKey = ""; // the song last seen, to notice a change
let songAt = 0; // when it changed
let npFade = 0;
let drawn = ""; // what the clock last drew, so it's only redrawn when it changes
let wokeAt = -WAKE_FOR;
let doneSeen = 0; // when this iPad first saw the timer finish

function night(d) {
  if (!settings.night || Date.now() - wokeAt < WAKE_FOR) return false;
  const m = d.getHours() * 60 + d.getMinutes(), from = settings.nightFrom, to = settings.nightTo;
  return from > to ? m >= from || m < to : m >= from && m < to;
}

// Where the clock sits, and how it moves. A clock that never moves can leave a
// faint ghost on the old screen, so "drift" nudges it up to 12 px every few
// minutes, gliding over a minute; "switch corners" also fades it out, moves it
// to the next corner and fades it back in, every 15 min, hour or 3 hours. The
// date, weather, timer and now playing move with it, all inside the frame.
const CORNERS = ["bl", "tr", "br", "tl"];
let shownPos = "", moving = "", movedAt = 0;
function wantedPos(d) {
  const p = settings.clockPos;
  if (settings.clockMove !== "switch") return p;
  const start = Math.max(0, CORNERS.indexOf(p));
  return CORNERS[(start + Math.floor(d.getTime() / (settings.clockEvery * 60000))) % CORNERS.length];
}
function moveClock(d) {
  const want = wantedPos(d), t = Date.now();
  if (!shownPos) shownPos = want; // the first time: no fade
  if (!moving && want !== shownPos) {
    moving = "out";
    movedAt = t;
  } else if (moving === "out" && t - movedAt > 1700) {
    shownPos = want;
    moving = "in";
    movedAt = t;
  } else if (moving === "in" && t - movedAt > 1700) moving = "";
  corner.className = "desk-corner" + (settings.big ? " is-big" : " pos-" + shownPos) + (moving ? " is-slow" : "") + (moving === "out" ? " is-away" : "");
  // the drift: a new small offset every 3 minutes, the same on every tick in between
  let dx = 0, dy = 0;
  if (settings.clockMove !== "off") {
    const n = Math.floor(d.getTime() / (3 * 60000));
    dx = ((n * 7919) % 25) - 12;
    dy = ((n * 104729) % 25) - 12;
  }
  const tr = dx || dy ? "translate(" + dx + "px, " + dy + "px)" : "";
  if (corner.style.transform !== tr) corner.style.webkitTransform = corner.style.transform = tr;
}

// ---- the view at the top of up next, the timer and wifi ----
// The Amalfi coast for the time of day and the weather, as on the remote.
// After sunset the panels go dark too, so the display doesn't glare at night.
// In the demo, ?hour=18 shows another time of day.
const viewBoxes = document.querySelectorAll(".desk-view-art");
function paintViews() {
  const d = new Date();
  const hour = demo && params.has("hour") ? +params.get("hour") : d.getHours() + d.getMinutes() / 60;
  const dusk = phaseAt(hour) === "night" || phaseAt(hour) === "blue";
  document.body.classList.toggle("is-dusk", dusk);
  const code = weatherNow && typeof weatherNow.code === "number" ? weatherNow.code : 0;
  // only the panel on screen is painted; the others catch up when they open
  for (let i = 0; i < viewBoxes.length; i++) {
    const panel = viewBoxes[i].parentNode.parentNode.parentNode;
    if (panel.id === (screen === "next" ? "next" : screen + "-screen")) drawView(viewBoxes[i], hour, code, pageH > pageW);
  }
}

function tick() {
  if (new Date().getSeconds() === 0) paintViews();
  // a size change the resize events missed (see relayout)
  if (orient() && screen === "wifi") setTimeout(drawWifiScreen, 0);
  const d = new Date();
  // dim and the night screen
  const dark = night(d);
  if (dark !== paused) {
    paused = dark;
    setWall();
    syncPhotos();
  }
  document.body.classList.toggle("is-night", dark);
  dimEl.style.opacity = dark ? 0.85 : DIM_ALPHA[settings.dim];
  bgDimEl.style.opacity = BG_ALPHA[settings.bgDim];

  // a faint guide line at the cutout's edge: while settings is open, and for a
  // few seconds after the frame setting changes on the remote (not on page load)
  const fSig = [settings.frame, settings.fT, settings.fR, settings.fB, settings.fL, settings.frameAt].join("|");
  if (tick.fSig !== undefined && fSig !== tick.fSig && Math.abs(now() - settings.frameAt) < 30000) frameGuideUntil = Date.now() + FRAME_SHOW;
  tick.fSig = fSig;
  document.body.classList.toggle("frame-show", document.body.classList.contains("is-framed") && (screen === "settings" || Date.now() < frameGuideUntil));

  // the clock: in the corner, or big in the middle
  moveClock(d);
  clockBox.style.display = settings.clock || settings.big ? "" : "none";
  const style = settings.clock || settings.big ? settings.clockStyle : "text";
  const every = refreshOf(style);
  const w = pageW * (settings.big ? 0.86 : 0.46), h = pageH * (settings.big ? 0.5 : 0.24);
  const sig = [style, settings.big, settings.h24, d.getHours(), d.getMinutes(), every ? Math.floor(d.getTime() / every) : 0, w, h].join("|");
  if (sig !== drawn) {
    drawn = sig;
    drawClock(timeEl, style, d, w, h, settings.h24);
  }
  dayEl.textContent = LONG_DAYS[d.getDay()] + ", " + d.getDate() + " " + LONG_MONTHS[d.getMonth()];
  drawSoon(d);

  // the timer, under the clock
  const t = settings.timer, at = now();
  if (timerDone(t, at)) {
    if (!doneSeen) {
      doneSeen = Date.now();
      wokeAt = Date.now(); // a finished timer lifts the night screen
      beep();
    }
    if (Date.now() - doneSeen > DONE_FOR) {
      settings.timer = null;
      save();
    }
  } else {
    if (doneSeen) stopBeep(); // stopped here or from the remote
    doneSeen = 0;
  }
  const tt = settings.timer;
  timerEl.style.display = tt ? "" : "none";
  if (tt) {
    timerEl.className = "desk-timer" + (timerDone(tt, at) ? " is-done" : tt.end == null ? " is-paused" : "");
    timerEl.textContent = timerDone(tt, at) ? "time's up" : "timer " + clockText(timerLeft(tt, at)) + (tt.end == null ? " paused" : "");
  }
  if (screen === "timer") timerBig = drawTimerScreen(timerBig);
  if (screen === "music") drawProgress();
  // a heartbeat for the safety net in index.html: while it's fresh, the page
  // is running and handles reloads itself
  window.deskBeat = Date.now();
}

function drawCorner() {
  const ctl = ctlOn();
  const np = settings.np !== "off" && playing;
  const left = NP_SHOW - (Date.now() - songAt);
  const show = np && (settings.np === "always" || left > 0);
  // the controls: over the page, so nothing under them moves
  document.body.classList.toggle("ctl-open", ctl);
  clearTimeout(npFade);
  const ends = [];
  if (ctl) ends.push(CTL_FOR - (Date.now() - ctlAt));
  if (show) {
    npBox.style.display = "";
    npBox.className = "desk-np";
    // in "on song change", fade out after its ten seconds
    if (settings.np === "change" && left > 0) ends.push(left);
  } else if (npBox.style.display !== "none") {
    // fade out, then take it away so the clock settles back down
    npBox.className = "desk-np is-gone";
    npFade = setTimeout(() => (npBox.style.display = "none"), 800);
  }
  if (ends.length) npFade = setTimeout(drawCorner, Math.max.apply(null, ends) + 50);
  // with the controls up, the song shows paused too
  const t = track;
  popLabel.textContent = !t ? "spotify" : t.playing ? "now playing" : "paused";
  popTitle.textContent = t ? t.title || "" : heard ? "nothing playing" : "checking spotify\u2026";
  popArtist.textContent = t ? (t.artists || []).join(", ") : "";
  for (let i = 0; i < toggleIcons.length; i++) toggleIcons[i].setAttribute("d", t && t.playing ? PAUSE_ICON : PLAY_ICON);
  if (screen === "music") drawMusic();
  if (!show) return;
  npTitle.textContent = playing.title || "";
  npArtist.textContent = (playing.artists || []).join(", ");
  npLabel.textContent = "now playing";
  const src = playing.image || "";
  const want = src ? settings.art : "off";
  art.deskWant = src + "|" + want;
  if (want === "off") {
    art.style.display = artAscii.style.display = "none";
    return;
  }
  loadCover(src, (ok) => {
    if (art.deskWant !== src + "|" + want) return;
    if (want === "cover" && ok) {
      if (art.getAttribute("src") !== ok) art.src = ok;
      art.style.display = "";
    } else art.style.display = "none";
    if (want === "ascii" && ok) asciiCover(ok);
    else artAscii.style.display = "none";
  });
}

// ---- the music screen ----
// The song on Spotify, big: its cover (as the "album cover" setting has it),
// name, artist, how far in it is, and big play, pause and skip
const mins = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2);
};
// how far into the song: what Spotify said, plus the time since, while it plays
const progressOf = (t) => Math.min(t.duration_ms || 0, (t.progress_ms || 0) + (t.playing ? Date.now() - (t.gotAt || Date.now()) : 0));
let endAsked = 0;
function drawProgress() {
  const t = track;
  if (!t || !t.duration_ms) {
    m.bar.style.width = "0";
    m.at.textContent = m.len.textContent = "";
    return;
  }
  const at = progressOf(t);
  m.bar.style.width = ((at / t.duration_ms) * 100).toFixed(2) + "%";
  m.at.textContent = mins(at);
  m.len.textContent = mins(t.duration_ms);
  // the song's over: ask for the next one (once every few seconds at most)
  if (t.playing && at >= t.duration_ms && Date.now() - endAsked > 4000) {
    endAsked = Date.now();
    setTimeout(() => loadPlaying(true), 1500);
  }
}
function drawMusic() {
  const t = track;
  m.label.textContent = !t ? "spotify" : t.playing ? "now playing" : "paused";
  m.title.textContent = t ? t.title || "" : heard ? "nothing playing" : "checking spotify\u2026";
  m.artist.textContent = t ? (t.artists || []).join(", ") : heard ? "play something on spotify" : "";
  const src = t && t.image ? t.image : "";
  const want = src ? settings.art : "off";
  const key = src + "|" + want;
  if (m.art.deskWant !== key) {
    m.art.deskWant = key;
    if (want === "off") musicArt("none");
    else {
      if (!m.art.deskState) musicArt("wait");
      // the old cover stays until the new one has loaded, so nothing jumps
      loadCover(src, (ok) => {
        if (m.art.deskWant !== key) return;
        if (!ok) return musicArt("none");
        if (want === "cover") {
          if (m.cover.getAttribute("src") !== ok) m.cover.src = ok;
          musicArt("cover");
        } else {
          const size = m.art.clientWidth || Math.round(Math.min(pageW, pageH) * 0.5);
          asciiInto(m.ascii, ok, size, 28, () => musicArt("ascii"), () => musicArt("none"));
        }
      });
    }
  }
  drawProgress();
}
// what the cover box shows: one thing at a time (cover, ascii, an empty
// square while the first cover loads), or no box at all and the song centred
function musicArt(state) {
  m.art.deskState = state;
  m.art.className = "desk-music-art is-" + state;
  document.body.classList.toggle("music-no-art", state === "none");
}
// a cover that stops loading later just leaves the song
m.cover.onerror = () => {
  if (m.art.deskState === "cover") musicArt("none");
};

// The cover comes through our own server, so the Afterglow grid can read its
// colours. If that fails it loads straight from Spotify, and with no cover at
// all the song shows on its own. A cover that won't load is asked again a
// minute later
function coverUrl(u) {
  if (demo) return /^https?:/.test(u) ? "" : here + u; // the preview's own sample cover
  return "/api/now-playing/art?u=" + encodeURIComponent(u);
}
const coverGot = {}; // Spotify's address: the address that loaded, or false
function loadCover(u, done) {
  if (Object.prototype.hasOwnProperty.call(coverGot, u)) return done(coverGot[u]);
  const tries = [coverUrl(u)];
  if (!demo && /^https:\/\//.test(u)) tries.push(u);
  const next = (i) => {
    if (i >= tries.length) {
      coverGot[u] = false;
      setTimeout(() => delete coverGot[u], 60000);
      return done(false);
    }
    if (!tries[i]) return next(i + 1);
    const im = new Image();
    im.onload = () => {
      coverGot[u] = tries[i];
      done(tries[i]);
    };
    im.onerror = () => next(i + 1);
    im.src = tries[i];
  };
  next(0);
}

// a word under the song for a few seconds, when a button didn't work
function npSay(text) {
  notes.forEach((n) => (n.textContent = text));
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => notes.forEach((n) => (n.textContent = "")), 6000);
}

// ---- play, pause and skip ----
// Through /api/desk/player (worker/index.js), which asks Spotify. It needs
// Spotify Premium and a sign-in that allows control; the reason shows if not.
const NP_SAYS = {
  "needs permission": "play and skip need a one-time spotify sign-in: bun run spotify",
  "no device": "play something on spotify first",
  premium: "needs spotify premium",
};
function control(act) {
  ctlAt = Date.now(); // a press keeps the buttons up
  if (act === "toggle") act = track && track.playing ? "pause" : "play";
  const done = () => {
    if (track && (act === "play" || act === "pause")) {
      track.progress_ms = progressOf(track);
      track.gotAt = Date.now();
      track.playing = act === "play";
    }
    playing = track && track.playing ? track : null;
    drawCorner();
  };
  if (demo) {
    if (act === "next" || act === "previous") npSay("the preview can't skip; it will online");
    return done();
  }
  if (!key) return npSay("no key");
  fetch("/api/desk/player", {
    method: "POST",
    cache: "no-store",
    headers: { "x-desk-key": key, "content-type": "application/json" },
    body: JSON.stringify({ action: act }),
  })
    .then((res) =>
      res
        .json()
        .catch(() => ({}))
        .then((d) => {
          if (res.ok) {
            npSay("");
            done();
            setTimeout(() => loadPlaying(true), 800); // the new song, or the real state
          } else npSay(NP_SAYS[d.error] || "spotify didn't answer");
        }),
    )
    .catch(() => npSay("offline"));
  drawCorner();
}
Array.prototype.forEach.call(document.querySelectorAll(".desk-np-ctl button"), (b) =>
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    control(b.getAttribute("data-act"));
  }),
);
// the song in the controls opens the music screen
document.getElementById("pop-song").addEventListener("click", (e) => {
  e.stopPropagation();
  ctlAt = -CTL_FOR;
  show("music");
});

// ---- the weather, under the date ----
// From /api/weather (Open-Meteo, cached on the server for 15 minutes)
const WEATHER_EVERY = 15 * 60 * 1000;
let weatherNow = null;
function loadWeather() {
  if (!settings.weather || paused) return;
  fetch(demo ? here + "demo.json" : "/api/weather", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      weatherNow = demo ? d && d.weather : d;
      paintViews();
      drawWeather();
    })
    .catch(() => {}); // offline: keep the last one
}
function drawWeather() {
  const w = weatherNow;
  const on = settings.weather && (settings.clock || settings.big) && w && typeof w.temp === "number";
  weatherEl.style.display = on ? "" : "none";
  if (!on) return;
  weatherEl.textContent = Math.round(w.temp) + "\u00b0" + (typeof w.humidity === "number" ? "  \u00b7  " + Math.round(w.humidity) + "% humidity" : "");
  if (w.warn) weatherEl.appendChild(el("b", "", w.warn === "dusty" ? "dusty air" : "hazy air"));
}

// ---- the Afterglow cover ----
// The album cover redrawn as a small grid of JetBrains Mono characters: each
// cell takes the cover's colour there, and a denser character where it's
// brighter, on a dark square. The picture comes through our own server
// (/api/now-playing/art), so the canvas is allowed to read its colours.
const artAscii = document.getElementById("art-ascii");
const RAMP = " .:-=+*#%@";
const GRID = 10; // characters each way
// the corner's small cover
function asciiCover(url) {
  asciiInto(artAscii, url, Math.round(Math.min(pageW, pageH) * 0.11), GRID);
}
// the cover drawn in grid x grid characters on the canvas cv, size CSS px across
function asciiInto(cv, url, size, grid, ok, bad) {
  const sig = url + "|" + size + "|" + grid;
  const fail = () => {
    cv.deskSig = "";
    cv.style.display = "none"; // a picture it can't read: just the words
    if (bad) bad();
  };
  if (sig === cv.deskSig) {
    cv.style.display = "";
    if (ok) ok();
    return;
  }
  cv.deskSig = sig;
  const im = new Image();
  // straight from Spotify, the canvas may read it only with CORS
  if (/^https?:/.test(url)) im.crossOrigin = "anonymous";
  im.onload = () => {
    if (cv.deskSig !== sig) return;
    try {
      // the cover shrunk to one pixel a cell: that pixel is the cell's colour
      const small = document.createElement("canvas");
      small.width = small.height = grid;
      const sc = small.getContext("2d");
      sc.drawImage(im, 0, 0, grid, grid);
      const px = sc.getImageData(0, 0, grid, grid).data;
      const dpr = window.devicePixelRatio || 1;
      cv.width = cv.height = Math.round(size * dpr);
      const ctx = cv.getContext("2d");
      const cell = cv.width / grid;
      ctx.fillStyle = "#1f2358"; // Marco's indigo
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.font = "700 " + Math.round(cell * 1.05) + "px 'JetBrains Mono', Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < grid * grid; i++) {
        const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
        const y = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        // dark parts still show faintly, so a dark cover isn't a blank square
        const ch = RAMP.charAt(Math.min(RAMP.length - 1, 1 + Math.floor(y * (RAMP.length - 1))));
        // brighten the colour a little, so it reads on the dark square
        const lift = (v) => Math.min(255, Math.round(v * 0.75 + 70));
        ctx.fillStyle = "rgb(" + lift(r) + "," + lift(g) + "," + lift(b) + ")";
        ctx.fillText(ch, (i % grid + 0.5) * cell, (Math.floor(i / grid) + 0.55) * cell);
      }
      cv.style.display = "";
      if (ok) ok();
    } catch (e) {
      fail();
    }
  };
  im.onerror = () => {
    if (cv.deskSig === sig) fail();
  };
  im.src = url;
}
// a cover that won't load just leaves the words
art.onerror = () => (art.style.display = "none");

// Spotify now and then answers "nothing" for a moment while a song plays
// (and a fetch can fail), so one empty or failed answer doesn't wipe the song:
// it asks again in a few seconds, and only a second one in a row counts. Until
// the first real answer, the music screen says it's checking
const MISSES = 2;
function missed() {
  if (++misses < MISSES && (track || !heard)) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => loadPlaying(true), 3000);
    return true; // keep what's showing
  }
  return false;
}
function loadPlaying(force) {
  if (!force && (settings.np === "off" || paused)) return;
  const url = demo ? here + "demo.json" : "/api/now-playing";
  fetch(url, { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (demo) data = data && data.nowPlaying;
      if (data && data.artists && !Array.isArray(data.artists)) data.artists = [data.artists];
      // the preview keeps its own play and pause, so the buttons can be tried
      if (demo && track && data && data.title === track.title) data.playing = track.playing;
      const got = data && data.title ? data : null;
      if (!got && missed()) return;
      misses = 0;
      heard = true;
      track = got;
      if (track) track.gotAt = Date.now();
      playing = track && track.playing ? track : null;
      const k = playing ? playing.title + "|" + (playing.artists || []).join(",") : "";
      if (k && k !== songKey) songAt = Date.now(); // a new song, or music starting
      songKey = k;
      drawCorner();
    })
    .catch(() => {
      if (missed()) return;
      heard = true;
      playing = track = null; // offline: hide it rather than show an old song
      drawCorner();
    });
}

// ---- a chime when the timer ends (chime.js). In the host page (host.js)
// the host rings it: its sound, unlocked by the one tap there, outlives
// this frame's reloads. Alone, this page unlocks its own on a touch ----
function hostChime() {
  try {
    return window.top !== window && window.parent.deskChime ? window.parent.deskChime : null;
  } catch (e) {
    return null;
  }
}
function unlockAudio() {
  let w = null;
  try {
    w = window.top !== window ? window.parent.deskWake : null;
  } catch (e) {}
  if (w) {
    // in the host: this touch restarts its keep-awake video and its sound
    try {
      w();
    } catch (e) {}
  } else chime.unlock();
}
function beep() {
  const h = hostChime();
  if (!(h && h.ring())) chime.ring();
}
function stopBeep() {
  const h = hostChime();
  if (h) h.quiet();
  chime.quiet();
}

// ---- changes, from this iPad or the remote ----
function change(fn) {
  const before = JSON.parse(JSON.stringify(settings));
  fn(settings);
  settings = clean(settings);
  save();
  send(changedFrom(before, settings));
  redraw();
  stay();
}
function redraw() {
  placePanels();
  // a screen just taken out of the layout: go back home
  // (music can be opened from the song without being in the row)
  if ((screen === "photos" || screen === "next") && !inRow(screen)) show("home");
  orient();
  setWall();
  syncPhotos();
  drawn = "";
  tick();
  drawCorner();
  if (settings.np !== "off" && !playing) loadPlaying();
  drawWeather();
  if (settings.weather && !weatherNow) loadWeather();
  if (screen === "timer") timerBig = drawTimerScreen(null);
  if (screen === "wifi") drawWifiScreen();
  if (screen === "settings") drawSettings(settingsBox, settings, change, true);
}

// the settings' own "reload" button (in its top bar)
document.getElementById("reload-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  location.reload();
});

// A new release reloads the page by itself (the iPad sits taped in its
// frame, nothing to swipe away): every few minutes it asks for the build's
// version.json, and reloads when it's a newer one, but only while nothing is
// going on: on home or photos, no timer running, no settings open. On the
// iPad that reloads only this page inside the host (host.js), so the screen
// stays on
const BUILD = typeof __DESK_BUILD__ === "string" ? __DESK_BUILD__ : "";
function checkBuild() {
  if (demo || !BUILD) return;
  fetch(here + "version.json?t=" + Date.now(), { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      if (!d || !d.build || d.build === BUILD) return;
      // once per new build, so an old copy held somewhere can't reload in a loop
      let tried = "";
      try {
        tried = localStorage.getItem("desk-build-tried") || "";
      } catch (e) {}
      if (tried === String(d.build)) return;
      const t = settings.timer, running = t && t.end != null && !timerDone(t, now());
      if ((screen === "home" || screen === "photos") && !running) {
        try {
          localStorage.setItem("desk-build-tried", String(d.build));
        } catch (e) {}
        location.reload();
      }
    })
    .catch(() => {});
}
setInterval(checkBuild, 3 * 60 * 1000);

// what the remote page last set: from the server, or in the preview from this
// browser's localStorage, where the preview's remote page writes it
function applyRemote(data) {
  if (!data || !data.settings || !(data.rev > rev)) return;
  rev = data.rev;
  const was = settings.viewAt, reloadWas = settings.reloadAt;
  // the server's settings win; a change made here and not yet sent stays on top
  settings = clean(Object.assign(clean(data.settings), pending));
  synced = true;
  save();
  // the remote's "reload the iPad", pressed just now (settings and the key
  // are kept in localStorage and the address, so the page comes back the same)
  if (settings.reloadAt > reloadWas && Math.abs(now() - settings.reloadAt) < 2 * 60 * 1000) {
    location.reload();
    return;
  }
  redraw();
  load(); // the remote may have added, changed or removed dates
  loadPhotos(); // or photos
  loadWifi(true); // or changed the Wi-Fi
  // the remote picked a screen just now: show it. An old pick (from before the
  // iPad last loaded the page) doesn't move it
  const v = settings.view && VIEWS.filter((x) => x.id === settings.view)[0];
  if (v && settings.viewAt > was && Math.abs(now() - settings.viewAt) < 2 * 60 * 1000) show(v.screen);
}
// send this page's changes to the server, a moment after the last one: only
// the settings changed here, never the whole copy, so a page opened on another
// screen (or an old copy) can't put back settings changed elsewhere
let sendTimer = 0;
function send(patch) {
  if (demo || !key) return;
  Object.assign(pending, patch || {});
  if (!Object.keys(pending).length) return;
  clearTimeout(sendTimer);
  sendTimer = setTimeout(() => {
    const out = pending;
    pending = {};
    fetch("/api/desk/state", {
      method: "POST",
      cache: "no-store",
      headers: { "x-desk-key": key, "content-type": "application/json" },
      body: JSON.stringify({ patch: out }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) pending = Object.assign(out, pending); // try again with the next change
        else applyRemote(data);
      })
      .catch(() => (pending = Object.assign(out, pending)));
  }, 400);
}

function loadState() {
  if (demo) {
    try {
      applyRemote(JSON.parse(localStorage.getItem("desk-demo-state") || "null"));
    } catch (e) {}
    return;
  }
  if (!key) return;
  const sent = Date.now();
  fetch("/api/desk/state", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data) return;
      // the server's clock, allowing for the trip there and back
      if (data.now) offset = data.now - (sent + Date.now()) / 2;
      applyRemote(data);
    })
    .then(() => netSaw(true), () => netSaw(false));
}

// ---- photo mode ----
// The photos come in a shuffled order, each for settings.every seconds, the
// next one loaded behind the current one and faded in over it. Only the two
// shown are kept in memory (the old iPad has 1 GB); the browser caches the rest.
const layers = [document.getElementById("photo-a"), document.getElementById("photo-b")];
let front = 0, order = [], photoTimer = 0, photoOn = false, loadedFor = "";
const PHOTOS_EVERY = 10 * 60 * 1000; // how often the list is asked for again

function loadPhotos() {
  const done = (list) => {
    const ids = (l) => l.map((p) => p.id || p.src).join(",");
    const was = ids(photos);
    // a new crop focus from the remote is taken up as each photo next shows
    const focus = {};
    (list || []).forEach((p) => (focus[p.id || p.src] = p));
    order.forEach((p, i) => (order[i] = focus[p.id || p.src] || p));
    photos = list || [];
    if (ids(photos) !== was) {
      order = [];
      syncPhotos(true);
    }
  };
  if (demo) {
    fetch(here + "demo.json", { cache: "no-store" })
      .then((res) => res.json())
      .then((d) => done(d.photos))
      .catch(() => done([]));
    return;
  }
  if (!key) return;
  fetch("/api/desk/photos", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => d && done(d.photos))
    .catch(() => {}); // offline: keep the list we have
}

// a photo's address: the preview's own file, or the private photo, fetched
// with the key in a header (not in the address) and kept as a blob
function photoUrl(p, cb) {
  if (p.src) return cb(here + p.src);
  fetch("/api/desk/photo?id=" + p.id, { headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.blob() : null))
    .then((b) => cb(b ? URL.createObjectURL(b) : null))
    .catch(() => cb(null));
}

function nextPhoto() {
  clearTimeout(photoTimer);
  if (!photoOn || !photos.length) return;
  if (!order.length) {
    // a new shuffle each time round
    order = photos.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1)), t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
  }
  const p = order.shift();
  photoUrl(p, (url) => {
    if (!photoOn) return;
    if (!url) {
      photoTimer = setTimeout(nextPhoto, 5000);
      return;
    }
    const back = layers[1 - front], old = layers[front];
    back.onload = () => {
      // landscape photos fill the screen; portrait ones show whole
      // A crop set on the remote (where it leans, how far in) fills the
      // screen as set, portrait or not
      const crop = p.fx != null && p.fy != null;
      const tall = back.naturalHeight > back.naturalWidth && !crop;
      back.className = "desk-photo is-on" + (tall ? " is-tall" : "");
      const at = crop ? p.fx + "% " + p.fy + "%" : "";
      const z = crop && p.fz > 1 ? p.fz : 1;
      back.style.objectPosition = at;
      back.style.webkitTransformOrigin = back.style.transformOrigin = at;
      back.style.webkitTransform = back.style.transform = z > 1 ? "scale(" + z + ")" : "";
      old.className = "desk-photo" + (old.className.indexOf("is-tall") >= 0 ? " is-tall" : "");
      front = 1 - front;
      // let the old one fade out, then free it
      setTimeout(() => {
        if (old.src && old.src.indexOf("blob:") === 0) URL.revokeObjectURL(old.src);
        if (old.className.indexOf("is-on") < 0) old.removeAttribute("src");
      }, 2000);
      photoTimer = setTimeout(nextPhoto, settings.every * 1000);
    };
    back.onerror = () => (photoTimer = setTimeout(nextPhoto, 5000));
    back.src = url;
  });
}

// start, stop or restart the slideshow to match the settings
function syncPhotos(restart) {
  const on = photoMode() && !paused;
  const sig = on + "|" + settings.every;
  if (on === photoOn && !restart && sig === loadedFor) return;
  loadedFor = sig;
  photoOn = on;
  document.body.classList.toggle("is-photos", on);
  document.body.classList.toggle("no-photos", !photos.length);
  setWall();
  clearTimeout(photoTimer);
  if (on) nextPhoto();
  else layers.forEach((l) => (l.className = "desk-photo"));
}

// ---- the timer screen ----
const timerBox = document.getElementById("timerbox");
let timerBig = null;
let timerKind = "";
function drawTimerScreen(big) {
  const t = settings.timer, at = now();
  const kind = !t ? "off" : timerDone(t, at) ? "done" : t.end != null ? "running" : "paused";
  // between taps only the time left changes: keep the buttons, so a tap isn't lost
  if (big && kind === timerKind) {
    if (kind === "running") big.textContent = clockText(timerLeft(t, at));
    return big;
  }
  timerKind = kind;
  return drawTimer(timerBox, settings, now, change);
}

// ---- orientation ----
// iOS 12 Safari can't lock the screen's rotation from a page, so the page
// turns itself: when the setting asks for landscape and the iPad is held (or
// reports itself) in portrait, or the other way round, the whole page is
// rotated a quarter turn, and "turn upside down" adds a half turn. Sizes in
// the CSS go by --vw and --vh, the turned page's own width and height.
// "fit to frame": on the iPad, everything but the wallpaper keeps inside the
// mat's cutout. The insets are millimetres of glass hidden by the mat, at each
// edge of the screen as it hangs; an iPad Air shows 132 CSS px to the inch.
const MM = 132 / 25.4;
function frameInsets(W, H) {
  if (!settings.frame || !("ontouchstart" in window)) return null;
  const px = (mm, of) => Math.round(Math.min(mm * MM, of * 0.2));
  return { t: px(settings.fT, H), r: px(settings.fR, W), b: px(settings.fB, H), l: px(settings.fL, W) };
}

function orient() {
  const W = window.innerWidth, H = window.innerHeight;
  const f = frameInsets(W, H);
  const iw = f ? W - f.l - f.r : W, ih = f ? H - f.t - f.b : H;
  const wide = W >= H;
  const quarter = settings.orient !== "auto" && (settings.orient === "landscape") !== wide;
  const t = ((quarter ? 90 : 0) + (settings.flip ? 180 : 0)) % 360;
  const w = quarter ? ih : iw, h = quarter ? iw : ih;
  const key = t + "|" + w + "|" + h + "|" + (f ? [f.t, f.r, f.b, f.l].join(",") : "");
  if (key === orient.last) return false;
  orient.last = key;
  turn = t;
  pageW = w;
  pageH = h;
  const b = document.body.style, root = document.documentElement.style;
  root.setProperty("--vw", w / 100 + "px");
  root.setProperty("--vh", h / 100 + "px");
  // the strips under the mat, by the page's own edges (the wallpaper and dim reach into them)
  const g = f || { t: 0, r: 0, b: 0, l: 0 };
  const side = { 0: [g.t, g.r, g.b, g.l], 90: [g.r, g.b, g.l, g.t], 180: [g.b, g.l, g.t, g.r], 270: [g.l, g.t, g.r, g.b] }[t];
  ["--ft", "--fr", "--fb", "--fl"].forEach((v, i) => root.setProperty(v, side[i] + "px"));
  document.body.classList.toggle("is-framed", !!f);
  document.body.classList.toggle("is-tall-page", h > w); // settings puts its sections across the top
  const how = { 0: "", 90: "rotate(90deg) translateY(-100%)", 180: "rotate(180deg) translate(-100%, -100%)", 270: "rotate(270deg) translateX(-100%)" }[t];
  const moved = t || f;
  b.right = moved ? "auto" : "";
  b.bottom = moved ? "auto" : "";
  b.width = moved ? w + "px" : "";
  b.height = moved ? h + "px" : "";
  b.webkitTransformOrigin = b.transformOrigin = moved ? "0 0" : "";
  b.webkitTransform = b.transform = ((f ? "translate(" + f.l + "px, " + f.t + "px) " : "") + how).trim();
  drawn = ""; // the clock is sized to the page: redraw it
  return true;
}

// a swipe on the glass, turned into the page's own directions
function pageMove(dx, dy) {
  const a = (turn * Math.PI) / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  return [dx * c + dy * s, -dx * s + dy * c];
}

// ---- the Wi-Fi screen ----
// The network's details come from /api/desk/wifi with the iPad's key and stay
// in memory only. The QR code is drawn here, in the browser; the password is
// never shown as text. While a Spotify Jam's invite link is set on the remote
// (/api/desk/jam, it lapses after 6 hours), its code shows beside the Wi-Fi's.
const wifiBox = document.getElementById("wifibox");
const wifiCard = document.getElementById("wifi-card");
const qrBox = document.getElementById("qr");
const qrCanvas = document.getElementById("qr-canvas");
const wifiCaption = document.getElementById("wifi-caption");
const jamCard = document.getElementById("jam-card");
const jamCanvas = document.getElementById("jam-canvas");
let wifi = null; // { ssid, pass, sec }, or null when none is set
let jam = null; // { link, until }, or null
let wifiDrawn = "";
let wifiLoaded = 0;
const WIFI_EVERY = 30 * 60 * 1000;

function loadWifi(force) {
  if (!force && Date.now() - wifiLoaded < 20 * 1000) return;
  wifiLoaded = Date.now();
  const got = (w, j) => {
    wifi = w && w.ssid && (w.pass || w.sec === "open") ? w : null;
    if (j !== undefined) jam = j && j.link ? j : null;
    wifiDrawn = "";
    if (screen === "wifi") drawWifiScreen();
  };
  if (demo) {
    fetch(here + "demo.json", { cache: "no-store" })
      .then((res) => res.json())
      .then((d) => {
        // the preview's remote can set or clear a sample Jam link
        let j = d.jam || null;
        try {
          const own = localStorage.getItem("desk-demo-jam");
          if (own) j = JSON.parse(own);
        } catch (e) {}
        got(d.wifi, j);
      })
      .catch(() => got(null, null));
    return;
  }
  if (!key) return;
  const ask = (path) =>
    fetch(path, { cache: "no-store", headers: { "x-desk-key": key } })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null); // offline: keep what we have
  Promise.all([ask("/api/desk/wifi"), ask("/api/desk/jam")]).then((r) => {
    if (r[0]) got(r[0].wifi, r[1] ? r[1].jam : undefined);
  });
}

// one code on its canvas, whole pixels a module so every module is the same
// size and the edges stay sharp
function drawCode(canvas, text, size, look) {
  const m = wifiMatrix(text);
  const dpr = window.devicePixelRatio || 1;
  const unit = Math.max(1, Math.floor((size * dpr) / (m.length + QUIET * 2)));
  const px = unit * (m.length + QUIET * 2);
  canvas.width = canvas.height = px;
  canvas.style.width = canvas.style.height = px / dpr + "px";
  drawWifi(canvas.getContext("2d"), m, px, look);
}

function drawWifiScreen() {
  // a Jam link that has run out goes by itself
  if (jam && jam.until && now() > jam.until) jam = null;
  const two = !!(wifi && jam);
  const tall = pageH > pageW;
  // the code fills what the view leaves, less when two share it
  const size = Math.floor(
    two ? (tall ? Math.min(pageH * 0.26, pageW * 0.6) : Math.min(pageH * 0.4, pageW * 0.3)) : Math.min(pageH * 0.44, pageW * 0.7),
  );
  const look = settings.qr; // shimmer tiles or dots, picked on the remote or in settings
  const sig = (wifi ? wifiText(wifi) : "") + "|" + (jam ? jam.link : "") + "|" + size + "|" + look + "|" + tall;
  if (sig === wifiDrawn) return;
  wifiDrawn = sig;
  wifiBox.className = "desk-wifi" + (two ? " is-two" : "") + (tall ? " is-tall" : "");
  jamCard.style.display = jam ? "" : "none";
  if (jam) drawCode(jamCanvas, jam.link, size, look);
  if (!wifi) {
    qrBox.style.display = "none";
    wifiCard.style.display = jam ? "none" : "";
    wifiCaption.className = "desk-wifi-caption desk-wifi-empty";
    wifiCaption.textContent = "set the wifi on the remote page";
    return;
  }
  wifiCard.style.display = "";
  qrBox.style.display = "";
  drawCode(qrCanvas, wifiText(wifi), size, look);
  wifiCaption.className = "desk-wifi-caption";
  wifiCaption.textContent = "scan to join wifi";
  wifiCaption.appendChild(el("b", "", wifi.ssid));
}

// ---- screens, swipes, keys and the mouse ----
// Home, up next and photos sit in a row, swiped left and right. Swipe up from
// any of them for the timer (it sits below), down for wifi (it sits above),
// and back the other way returns to the screen you came from. Press and hold
// anywhere opens settings. Without a touch screen: the arrow keys, a mouse
// drag or the scroll wheel do the same, S or a right-click opens settings,
// and Esc goes home. A plain click does nothing, so nothing flips by accident.
const settingsBox = document.getElementById("setbox");
const dots = document.getElementById("dots").children;
// the screens left to right, as the layout setting has them (home always there)
const inRow = (n) => settings.row.indexOf(n) >= 0;
const REST_AFTER = 5 * 60 * 1000; // home or photos, when the other one is where it goes back to
const HOLD = 650; // ms of press and hold that opens settings
let screen = "home";
let from = "home"; // the row screen the timer, wifi or settings was opened from
let backTimer = 0;

// Where it goes back to after a while: the layout's choice, or (where it
// was) home or photos, whichever it last rested on
function restScreen() {
  const i = settings.idle;
  if (i === "home" || (i === "photos" && inRow("photos"))) return i;
  let r = "home";
  try {
    r = localStorage.getItem("desk-rest") || "home";
  } catch (e) {}
  return r === "photos" && inRow("photos") ? "photos" : "home";
}
// any other screen goes back by itself: after a minute, ten for wifi so a
// guest has time to scan, five from home or photos when the other is chosen
function stay() {
  clearTimeout(backTimer);
  const to = restScreen();
  if (screen === to) return;
  const resting = screen === "home" || screen === "photos" || screen === "music";
  if (resting && settings.idle === "last") return;
  backTimer = setTimeout(() => show(to), screen === "wifi" ? WIFI_STAYS : resting ? REST_AFTER : BACK_AFTER);
}

// the timer and wifi panels slide in from below or above, as the swipes have them
const slides = { timer: document.getElementById("timer-screen"), wifi: document.getElementById("wifi-screen") };
function placePanels() {
  ["timer", "wifi"].forEach((n) => {
    const e = slides[n];
    const below = settings.swipeUp === n || (settings.swipeDown !== n && n === "timer");
    e.classList.toggle("desk-from-below", below);
    e.classList.toggle("desk-from-above", !below);
  });
  const want = settings.row.length;
  const box = document.getElementById("dots");
  if (box.children.length !== want) {
    box.innerHTML = "";
    for (let i = 0; i < want; i++) box.appendChild(document.createElement("i"));
  }
}

function show(name) {
  if (name === "home" || name === "photos") {
    try {
      localStorage.setItem("desk-rest", name);
    } catch (e) {}
  }
  placePanels();
  if (inRow(name)) from = name;
  else if (inRow(screen)) from = screen;
  if (!inRow(from)) from = "home";
  screen = name;
  // up next slides off to whichever side it sits on, from where you are
  // and so does music
  if (inRow(screen)) {
    ["next", "music"].forEach((n) => document.body.classList.toggle(n + "-left", inRow(n) && settings.row.indexOf(screen) > settings.row.indexOf(n)));
  }
  ["home", "next", "photos", "music", "timer", "wifi", "settings"].forEach((n) => document.body.classList.toggle("on-" + n, n === screen));
  const at = settings.row.indexOf(screen);
  for (let i = 0; i < dots.length; i++) dots[i].className = i === at ? "on" : "";
  // the dots fade in for a moment after a move along the row, then go
  if (at >= 0) {
    document.body.classList.add("dots-on");
    clearTimeout(show.dotsTimer);
    show.dotsTimer = setTimeout(() => document.body.classList.remove("dots-on"), 2500);
  } else document.body.classList.remove("dots-on");
  syncPhotos();
  if (screen === "next") draw();
  if (screen === "music") {
    drawMusic();
    loadPlaying(true);
  }
  paintViews();
  if (screen === "timer") timerBig = drawTimerScreen();
  if (screen === "wifi") {
    drawWifiScreen();
    loadWifi();
  }
  if (screen === "settings") drawSettings(settingsBox, settings, change, true);
  freezeWall();
  stay();
}

// the wallpaper holds still while settings is open: its glass panels blur
// what's behind them, and blurring a moving picture is too much for the old
// iPad. The wallpaper pages take { type: "paused" } (afterglow/common.js)
function freezeWall() {
  try {
    wall.contentWindow.postMessage({ type: "paused", value: screen === "settings" }, location.origin);
  } catch (e) {}
}
wall.addEventListener("load", () => {
  freezeWall();
  checkWall();
});

// A wallpaper that couldn't load (the iPad had no internet at that moment)
// would stay black for good: it's tried again every 20 s until it loads, and
// at once when the iPad comes back online. A small note says when this iPad
// can't reach the internet, so a black screen isn't a mystery
let wallRetry = 0;
function checkWall() {
  clearTimeout(wallRetry);
  const src = wall.getAttribute("src") || "";
  if (!src || src === "about:blank") return;
  let ok = false;
  try {
    const doc = wall.contentDocument;
    ok = !!(doc && doc.body && doc.body.children.length && doc.title);
  } catch (e) {
    ok = true; // can't look inside: assume it's fine
  }
  if (!ok) wallRetry = setTimeout(retryWall, 20000);
}
function retryWall() {
  const src = wall.getAttribute("src") || "";
  if (!src || src === "about:blank") return;
  wall.src = "about:blank";
  setTimeout(() => {
    if (wall.getAttribute("src") === "about:blank") setWall();
  }, 50);
}
const netEl = document.getElementById("net");
let netFails = 0;
function netSaw(ok) {
  const was = netFails >= 2;
  netFails = ok ? 0 : netFails + 1;
  const off = netFails >= 2 || navigator.onLine === false;
  if (netEl) netEl.style.display = off ? "" : "none";
  if (was && !off) retryWall(); // back online: the wallpaper again
}
addEventListener("online", () => {
  netSaw(true);
  retryWall();
  loadState();
  loadPlaying(true);
});
addEventListener("offline", () => netSaw(false));

// go towards a side: "right" and "left" along the row, "down" to the timer,
// "up" to wifi. From the timer or wifi, the way back returns where you were
function move(dir) {
  if (screen === "settings") return show(from);
  const R = settings.row, at = R.indexOf(screen);
  if (at >= 0) {
    if (dir === "right" && at < R.length - 1) show(R[at + 1]);
    else if (dir === "left" && at > 0) show(R[at - 1]);
    else if (dir === "down" && settings.swipeUp !== "off") show(settings.swipeUp);
    else if (dir === "up" && settings.swipeDown !== "off") show(settings.swipeDown);
  } else if (screen === settings.swipeUp) {
    if (dir === "up") show(from);
  } else if (screen === settings.swipeDown) {
    if (dir === "down") show(from);
  } else show(from); // a screen the remote opened that the swipes don't reach: any swipe goes back
}

function openSettings() {
  if (screen !== "settings") show("settings");
}
document.getElementById("settings-close").addEventListener("click", (e) => {
  e.stopPropagation();
  show(from);
});

// ---- fullscreen ----
// Safari on an iPad (iOS 12 and later) can put the page fullscreen, the way
// YouTube does, which hides the top bar with the time and battery. It only
// starts from a tap, so it can't come back by itself after a reload: once
// it's been turned on, the next tap anywhere turns it on again, and a small
// hint says so for a while. The button in settings turns it off for good.
const root = document.documentElement;
const fullBtn = document.getElementById("full-btn");
const fullNote = document.getElementById("full-note");
const fullHint = document.getElementById("full-hint");
const canFull = !!(root.requestFullscreen || root.webkitRequestFullscreen);
const FULL_HINT_FOR = 20000;
let hintTimer = 0;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function wantFull() {
  try {
    return localStorage.getItem("desk-full") === "1";
  } catch (e) {
    return false;
  }
}
function setWantFull(on) {
  try {
    if (on) localStorage.setItem("desk-full", "1");
    else localStorage.removeItem("desk-full");
  } catch (e) {}
}
function fullNoteSay(text) {
  fullNote.textContent = text;
  fullNote.style.display = text ? "" : "none";
}
// from the home screen icon the iPad can't hide its top bar at all: there the
// button stays, and says to open the link in Safari instead
const homeIcon = !!navigator.standalone;
let fullCheck = 0;
// the whole page goes fullscreen; if Safari refuses that, the next tap tries
// the page's body instead
let fullTarget = root;
let fullTried = false; // one switch of target for each try, however many ways it fails
function goFull() {
  if (isFull()) return;
  if (!canFull) return fullFailed();
  const t = fullTarget;
  fullTried = true;
  try {
    const p = t.requestFullscreen ? t.requestFullscreen() : t.webkitRequestFullscreen();
    if (p && p.catch) p.catch(fullFailed);
  } catch (e) {
    fullFailed();
  }
  // some browsers say nothing when they refuse: if it isn't fullscreen soon, say so
  clearTimeout(fullCheck);
  fullCheck = setTimeout(() => {
    if (!isFull()) fullFailed();
  }, 1500);
}
function leaveFull() {
  try {
    if (document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  } catch (e) {}
}
function fullFailed() {
  if (fullTried && !homeIcon) fullTarget = fullTarget === root ? document.body : root;
  fullTried = false;
  fullNoteSay(homeIcon ? "the top bar can't be hidden from the home screen icon: open the link in a Safari tab instead" : "fullscreen didn't start in this browser");
}
function drawFull() {
  if (!canFull && !homeIcon) return;
  const on = isFull();
  fullBtn.textContent = on ? "exit fullscreen" : "fullscreen";
  if (on) {
    clearTimeout(fullCheck);
    fullNoteSay("");
  }
  clearTimeout(hintTimer);
  const hint = !on && wantFull();
  document.body.classList.toggle("full-hint-on", hint);
  if (hint) hintTimer = setTimeout(() => document.body.classList.remove("full-hint-on"), FULL_HINT_FOR);
}
// from a tap or a click: back to fullscreen if it was on before
function fullAgain() {
  if (wantFull() && !isFull()) goFull();
}
if (canFull || homeIcon) {
  fullBtn.style.display = "";
  document.body.classList.add("can-full");
  fullBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isFull()) {
      setWantFull(false);
      leaveFull();
    } else {
      setWantFull(true);
      goFull();
    }
  });
  ["fullscreenchange", "webkitfullscreenchange"].forEach((n) => document.addEventListener(n, drawFull));
  ["fullscreenerror", "webkitfullscreenerror"].forEach((n) => document.addEventListener(n, fullFailed));
  drawFull();
}

// a swipe (or drag) of dx, dy in the page's own directions
function swiped(dx, dy) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < 40) return false;
  // settings scrolls up and down if it's ever taller than the screen: only a
  // sideways swipe closes it
  if (screen === "settings" && ay > ax) return true;
  // the finger moving left brings the screen on the right, moving up brings the one below
  if (ax > ay) move(dx < 0 ? "right" : "left");
  else move(dy < 0 ? "down" : "up");
  return true;
}

// a tap on home or photos clears a finished timer, or on the song in the
// corner opens the music screen, or else brings up play, pause and skip for a
// few seconds (a second tap puts them away)
function onSong(x, y) {
  if (x == null || npBox.style.display === "none" || /is-gone/.test(npBox.className) || corner.classList.contains("is-away")) return false;
  const r = npBox.getBoundingClientRect();
  return x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 12 && y <= r.bottom + 12;
}
function tapped(x, y) {
  if (screen !== "home" && screen !== "photos") return;
  if (timerDone(settings.timer, now())) return change((s) => (s.timer = null));
  if (onSong(x, y)) {
    ctlAt = -CTL_FOR;
    drawCorner();
    return show("music");
  }
  if (ctlOn()) ctlAt = -CTL_FOR;
  else {
    ctlAt = Date.now();
    loadPlaying(true);
  }
  drawCorner();
}

let x0 = null, y0 = 0, holdTimer = 0;

// Inside settings, the tabs scroll sideways and the open section up and down,
// each in its own box. A finger there scrolls that box and is never a swipe.
// iOS 12 hands a scroll that's already at the top or bottom of a box on to
// the page, which can't move, so the box would stick: nudging it 1 px off its
// end as the finger lands keeps the scroll inside the box.
let inSet = false;
function scroller(target) {
  let n = target;
  while (n && n !== settingsBox && n !== document.body) {
    if (n.classList && (n.classList.contains("set-pane") || n.classList.contains("set-rail"))) return n;
    n = n.parentNode;
  }
  return null;
}
function keepInside(box) {
  if (!box) return;
  if (box.classList.contains("set-rail")) {
    const max = box.scrollWidth - box.clientWidth;
    if (max <= 0) return;
    if (box.scrollLeft <= 0) box.scrollLeft = 1;
    else if (box.scrollLeft >= max) box.scrollLeft = max - 1;
  } else {
    const max = box.scrollHeight - box.clientHeight;
    if (max <= 0) return;
    if (box.scrollTop <= 0) box.scrollTop = 1;
    else if (box.scrollTop >= max) box.scrollTop = max - 1;
  }
}
function startHold() {
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => {
    x0 = null; // the hold is used up: lifting the finger does nothing more
    openSettings();
  }, HOLD);
}
document.addEventListener("touchstart", (e) => {
  const t = e.touches[0];
  x0 = t.clientX;
  y0 = t.clientY;
  inSet = screen === "settings" && settingsBox.contains(e.target);
  if (inSet) keepInside(scroller(e.target));
  stopBeep();
  // a touch lifts the night screen for a minute
  if (document.body.classList.contains("is-night")) {
    wokeAt = Date.now();
    x0 = null; // and does nothing else
    tick();
    return;
  }
  // the play, pause and skip buttons are buttons: no swipe, hold or tap
  if (isCtl(e.target)) {
    x0 = null;
    clearTimeout(holdTimer);
    return;
  }
  // press and hold opens settings, unless it's on a button in settings
  if (e.touches.length === 1 && !(screen === "settings" && settingsBox.contains(e.target))) startHold();
  else clearTimeout(holdTimer);
}, { passive: true });
// no page scrolling, rubber-banding or pull to refresh: the page never moves,
// except inside settings, which scrolls if it's ever taller than the screen
document.addEventListener("touchmove", (e) => {
  const t = e.touches[0];
  if (x0 != null && Math.abs(t.clientX - x0) + Math.abs(t.clientY - y0) > 10) clearTimeout(holdTimer);
  if (screen === "settings" && scroller(e.target)) return; // a settings box scrolling
  e.preventDefault();
}, { passive: false });
document.addEventListener("touchend", (e) => {
  clearTimeout(holdTimer);
  fullAgain();
  unlockAudio(); // iOS counts the end of a touch, not its start, for sound
  if (x0 == null) return;
  const t = e.changedTouches[0];
  const moved = pageMove(t.clientX - x0, t.clientY - y0);
  x0 = null;
  if (inSet) return; // a scroll or a tap on a setting: never a swipe
  if (!swiped(moved[0], moved[1])) tapped(t.clientX, t.clientY);
});
document.addEventListener("touchcancel", () => {
  clearTimeout(holdTimer);
  x0 = null;
});

// the keyboard
addEventListener("keydown", (e) => {
  const k = e.key;
  if (k === "ArrowRight" || k === "Right") move("right");
  else if (k === "ArrowLeft" || k === "Left") move("left");
  else if (k === "ArrowDown" || k === "Down") move("down");
  else if (k === "ArrowUp" || k === "Up") move("up");
  else if (k === "s" || k === "S") screen === "settings" ? show(from) : openSettings();
  else if (k === "Escape" || k === "Esc") show("home");
  else return;
  e.preventDefault();
});

// the mouse, where there's no touch screen: a drag is a swipe, the wheel goes
// up and down, a right-click opens settings. A touch screen sends its own
// touches, and the mouse events it adds after them are left alone
const touchy = "ontouchstart" in window;
let mx = null, my = 0;
if (!touchy) {
  addEventListener("mousedown", (e) => {
    if (e.button !== 0 || isCtl(e.target)) return;
    if (screen === "settings" && settingsBox.contains(e.target)) return; // clicks on settings, not drags
    fullAgain();
    unlockAudio();
    stopBeep();
    mx = e.clientX;
    my = e.clientY;
  });
  addEventListener("mouseup", (e) => {
    if (mx == null || e.button !== 0) return;
    const moved = pageMove(e.clientX - mx, e.clientY - my);
    mx = null;
    if (!swiped(moved[0], moved[1])) tapped(e.clientX, e.clientY);
  });
  // one move for each turn of the wheel, however many steps the wheel sends
  let wheelAt = 0;
  addEventListener("wheel", (e) => {
    if (screen === "settings" && settingsBox.contains(e.target)) return; // settings scrolls itself
    e.preventDefault();
    if (Math.abs(e.deltaY) < 4 || Date.now() - wheelAt < 700) return;
    wheelAt = Date.now();
    move(e.deltaY > 0 ? "down" : "up");
  }, { passive: false });
}
addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (!touchy) openSettings();
});
// Turning the iPad: iOS 12 sends resize and orientationchange before it
// reports the new size, so the layout is checked again a little later, and
// every second in tick() as well
function relayout() {
  if (!orient()) return;
  tick();
  if (screen === "wifi") drawWifiScreen();
}
function turned() {
  relayout();
  setTimeout(relayout, 300);
  setTimeout(relayout, 1000);
}
addEventListener("resize", turned);
addEventListener("orientationchange", turned);

// ---- go ----
if (demo) {
  const link = document.getElementById("remote-link");
  link.style.display = "";
  // opens in this same frame: the preview's viewer won't open a new tab
  link.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    location.href = here + "remote.html";
  });
}
orient();
// it starts where it was left resting, home or photos (or photos, for a saved
// photo mode from before photos had a screen of its own)
let rest = "";
try {
  rest = localStorage.getItem("desk-rest") || "";
} catch (e) {}
show(settings.idle !== "last" ? restScreen() : (rest === "photos" || (!rest && settings.mode === "photos")) && inRow("photos") ? "photos" : "home");
document.body.classList.remove("dots-on");
setWall();
const old = cached();
if (old && !demo) items = old;
draw();
load();
setInterval(load, REFRESH);
// On the iPad this page runs inside the host page (host.js), which keeps the
// screen on and never reloads; with no host, this page keeps it on itself. A
// host older than this release (HOST) reloads once, whole: one touch needed
let hostV = 0;
try {
  hostV = window.top !== window ? window.parent.deskHost || 0 : 0;
} catch (e) {}
if (!hostV) keepAwake();
else if (hostV < HOST) {
  let tried = "";
  try {
    tried = localStorage.getItem("desk-host-tried") || "";
    if (tried !== String(HOST)) localStorage.setItem("desk-host-tried", String(HOST));
  } catch (e) {}
  if (tried !== String(HOST)) window.parent.location.reload();
}
tick();
drawCorner();
loadPlaying();
loadState();
loadPhotos();
setInterval(loadPhotos, PHOTOS_EVERY);
loadWifi(true);
setInterval(() => loadWifi(true), WIFI_EVERY);
setInterval(tick, 1000);
setInterval(() => loadPlaying(screen === "music"), NP_EVERY);
loadWeather();
setInterval(loadWeather, WEATHER_EVERY);
setInterval(loadState, demo ? 1000 : STATE_EVERY);
