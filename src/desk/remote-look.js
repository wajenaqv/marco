// The remote's Look tab: every display setting, one card per topic. The
// controls are built once and brought up to date after each change (sync),
// so switches can animate and nothing jumps under the pointer.

import { WALLS, CLOCKS, DIMS, CLOCK_POS, CLOCK_MOVE, CLOCK_EVERY, SOON_DAYS, EVERY, QR_LOOKS, FRAME_MAX, ROW_SCREENS, ROW_NAMES, SWIPES, IDLES, hhmm } from "./shared.js";
import { drawClock } from "./clock.js";
import { change, onSettings, state, el, btn, icon } from "./remote-core.js";

const syncs = [];
const sync = (fn) => syncs.push(fn);
onSettings((s) => syncs.forEach((fn) => fn(s)));

// ---- controls ----
/** pills on one track; opts are [value, label] */
function seg(opts, get, set, cls) {
  const box = el("div", "seg" + (cls ? " " + cls : ""));
  const bs = opts.map((o) => {
    const b = btn(o[1], "", () => change((x) => set(x, o[0])));
    box.appendChild(b);
    return b;
  });
  sync((s) =>
    bs.forEach((b, i) => {
      const on = get(s) === opts[i][0];
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }),
  );
  return box;
}
/** an on/off switch */
function sw(label, get, set) {
  const b = el("button", "switch");
  b.type = "button";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-label", label);
  b.appendChild(el("i"));
  b.addEventListener("click", () => change((x) => set(x, !get(x))));
  sync((s) => {
    b.classList.toggle("is-on", !!get(s));
    b.setAttribute("aria-checked", get(s) ? "true" : "false");
  });
  return b;
}
/** − value + */
function stepper(label, text, less, more) {
  const box = el("div", "stepper");
  const minus = btn(icon("minus"), "btn-icon", () => change(less));
  minus.setAttribute("aria-label", label + ": less");
  const val = el("span", "stepper-val");
  const plus = btn(icon("plus"), "btn-icon", () => change(more));
  plus.setAttribute("aria-label", label + ": more");
  box.appendChild(minus);
  box.appendChild(val);
  box.appendChild(plus);
  sync((s) => (val.textContent = text(s)));
  return box;
}
/** a setting's line: its name (and note) with the control beside or under it.
    `on` greys the row out while another setting it needs is off */
function row(parent, label, note, ctl, opts) {
  const o = opts || {};
  const r = el("div", "row" + (o.inline ? " is-inline" : ""));
  const t = el("div", "row-text");
  t.appendChild(el("div", "row-label", label));
  if (note) t.appendChild(el("div", "row-note", note));
  r.appendChild(t);
  const c = el("div", "row-ctl");
  c.appendChild(ctl);
  r.appendChild(c);
  parent.appendChild(r);
  if (o.on) sync((s) => r.classList.toggle("is-dim", !o.on(s)));
  return r;
}
function card(parent, kicker, title, tint) {
  const c = el("article", "card " + tint);
  const h = el("div", "card-head");
  const d = el("div");
  d.appendChild(el("p", "kicker", kicker));
  d.appendChild(el("h2", "", title));
  h.appendChild(d);
  c.appendChild(h);
  parent.appendChild(c);
  return c;
}

// ---- wallpaper thumbnails ----
// Each wallpaper page can draw one still frame (?still) and post it back as a
// PNG. They're made one at a time in a hidden frame, shrunk, and kept in this
// browser; until then (and for pages without a still mode) a painted swatch
// stands in.
const PAINT = {
  shimmer: "linear-gradient(135deg,#cfe6f5,#f6e6a0 40%,#ffd2a6 70%,#cfe0c2)",
  pond: "radial-gradient(circle at 30% 30%,#cfe6f5,transparent 45%),linear-gradient(160deg,#2f7f86,#7fb0dc 65%,#cfe6f5)",
  satin: "linear-gradient(135deg,#f3c7c0,#ffe9d6 45%,#e3b6a8 75%,#fff1e4)",
  marble: "linear-gradient(125deg,#f6f1ea,#d9d4cc 30%,#fffaf2 55%,#e6e0d8)",
  planet: "radial-gradient(circle at 62% 45%,#7fb0dc 0 16%,#2f5f96 17%,transparent 18%),radial-gradient(circle at 50% 50%,#1f2358,#0b0d24)",
  ink: "radial-gradient(circle at 30% 60%,#3f7fc4,transparent 45%),radial-gradient(circle at 75% 30%,#4b5480,transparent 35%),#0b0d24",
  cloudsea: "linear-gradient(180deg,#0b0d24,#1f2358 45%,#2f5f96 75%,#7fb0dc)",
  silk: "linear-gradient(140deg,#0b0d24,#4b5480 45%,#0b0d24 60%,#2f5f96)",
  currents: "repeating-linear-gradient(160deg,#0b0d24 0 9px,#1f2358 9px 12px,#2f5f96 12px 13px)",
  magnet: "radial-gradient(circle,#7fb0dc 0 1.2px,transparent 1.6px) 0 0/10px 10px,#0b0d24",
};
const THUMB = "marco-wall-v1:";
const thumbs = {};
const thumbWaiters = [];
WALLS.forEach((w) => {
  try {
    const t = localStorage.getItem(THUMB + w.id);
    if (t) thumbs[w.id] = t;
  } catch (e) {}
});
/** CSS background for a wallpaper: its still frame, or its painted swatch */
export function wallBg(id) {
  return thumbs[id] ? 'url("' + thumbs[id] + '") center/cover' : PAINT[id] || "#1f2358";
}
const onThumb = (fn) => thumbWaiters.push(fn);
let thumbsStarted = false;
function makeThumbs() {
  if (thumbsStarted) return;
  thumbsStarted = true;
  const todo = WALLS.map((w) => w.id).filter((id) => !thumbs[id]);
  let frame = null, timer = 0, current = "";
  const next = () => {
    clearTimeout(timer);
    if (frame) frame.remove();
    frame = null;
    current = todo.shift() || "";
    if (!current) return removeEventListener("message", got);
    frame = document.createElement("iframe");
    frame.className = "thumb-maker";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.src = "/desk/" + current + ".html?still=" + current + "&at=40&hover=0";
    document.body.appendChild(frame);
    timer = setTimeout(next, 7000); // no still mode: keep the swatch
  };
  const got = (e) => {
    if (e.origin !== location.origin || !e.data || e.data.still !== current || !e.data.blob) return;
    const id = current;
    shrinkThumb(e.data.blob).then((url) => {
      if (url) {
        thumbs[id] = url;
        try {
          localStorage.setItem(THUMB + id, url);
        } catch (err) {}
        thumbWaiters.forEach((fn) => fn(id));
      }
    });
    next();
  };
  addEventListener("message", got);
  next();
}
function shrinkThumb(blob) {
  return createImageBitmap(blob)
    .then((bmp) => {
      const W = 320, H = 240;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const k = Math.max(W / bmp.width, H / bmp.height);
      const w = bmp.width * k, h = bmp.height * k;
      c.getContext("2d").drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
      return c.toDataURL("image/jpeg", 0.8);
    })
    .catch(() => null);
}

// ---- the cards ----
let clockFaces = [];
function drawClockFaces() {
  const s = state.settings;
  const d = new Date();
  clockFaces.forEach((f) => {
    if (!f.style) return;
    const w = f.wrap.clientWidth || 150, h = f.wrap.clientHeight || 64;
    drawClock(f.box, f.style, d, w * 0.86, h * 0.72, s && s.h24);
    // the grid styles stop shrinking at 4px type: scale those down to fit the tile
    f.box.style.transform = "";
    const k = Math.min(1, (w * 0.9) / (f.box.scrollWidth || 1), (h * 0.84) / (f.box.scrollHeight || 1));
    if (k < 1) f.box.style.transform = "scale(" + k.toFixed(3) + ")";
  });
}
function paintFaces() {
  const bg = wallBg((state.settings && state.settings.wall) || "shimmer");
  clockFaces.forEach((f) => (f.face.style.background = bg));
}

function clockCard(box) {
  const c = card(box, "the time", "Clock", "tint-sky");
  // the styles, each drawn by the display's own clock code over the current wallpaper
  const tiles = el("div", "tiles tiles-clock");
  clockFaces = [];
  [{ id: "", name: "off" }].concat(CLOCKS).forEach((k) => {
    const b = el("button", "tile");
    b.type = "button";
    const face = el("div", "tile-face");
    const clock = el("div", "tile-clock");
    // drawClock owns this inner box (it sets its class)
    const inner = el("div");
    clock.appendChild(inner);
    if (!k.id) inner.appendChild(el("span", "tile-none", "no clock"));
    face.appendChild(clock);
    b.appendChild(face);
    b.appendChild(el("span", "tile-name", k.name));
    b.addEventListener("click", () =>
      change((x) => {
        x.clock = !!k.id;
        if (k.id) x.clockStyle = k.id;
      }),
    );
    clockFaces.push({ style: k.id, box: inner, wrap: clock, face: face });
    tiles.appendChild(b);
    sync((s) => {
      const on = k.id ? s.clock && s.clockStyle === k.id : !s.clock;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  });
  row(c, "style", "", tiles);
  sync(() => {
    paintFaces();
    drawClockFaces();
  });
  onThumb(paintFaces);
  setInterval(drawClockFaces, 30 * 1000);

  // where it sits: a little screen with its five places
  const map = el("div", "posmap");
  const mapIn = el("div", "posmap-screen");
  map.appendChild(mapIn);
  CLOCK_POS.forEach((p) => {
    const b = el("button", "pos pos-" + p[0]);
    b.type = "button";
    b.setAttribute("aria-label", p[1]);
    b.title = p[1];
    b.innerHTML = '<span class="pos-clock">12:45</span><span class="pos-dot"></span>';
    b.addEventListener("click", () => change((x) => (x.clockPos = p[0])));
    mapIn.appendChild(b);
    sync((s) => {
      const on = (s.big ? "c" : s.clockPos) === p[0];
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  });
  sync((s) => {
    map.classList.toggle("is-portrait", s.orient === "portrait");
    map.classList.toggle("is-big", s.big);
    mapIn.style.background = wallBg(s.wall);
  });
  onThumb(() => state.settings && (mapIn.style.background = wallBg(state.settings.wall)));
  const posNote = row(c, "position", "", map);
  sync((s) => (posNote.querySelector(".row-label").textContent = s.big ? "position (a big clock sits in the centre)" : "position"));

  row(c, "big clock", "fills the middle of the screen", sw("big clock", (s) => s.big, (x, v) => (x.big = v)), { inline: true });
  row(c, "24-hour time", "13:05 instead of 1:05 pm", sw("24-hour time", (s) => s.h24, (x, v) => (x.h24 = v)), { inline: true });
  row(c, "move", "stops a faint ghost of the clock staying on an old screen", seg(CLOCK_MOVE, (s) => s.clockMove, (x, v) => (x.clockMove = v)));
  row(c, "switch corners every", "", seg(CLOCK_EVERY, (s) => s.clockEvery, (x, v) => (x.clockEvery = v)), { on: (s) => s.clockMove === "switch" });
}

function wallCard(box) {
  const c = card(box, "behind everything", "Wallpaper", "tint-lemon");
  const groups = [
    ["fills the screen", "the best fit for an old, non-OLED screen", WALLS.slice(0, 4)],
    ["on black", "these look greyer on a screen that isn't OLED", WALLS.slice(4)],
  ];
  groups.forEach((g) => {
    const tiles = el("div", "tiles tiles-wall");
    g[2].forEach((w) => {
      const b = el("button", "tile");
      b.type = "button";
      const face = el("div", "tile-face");
      face.style.background = wallBg(w.id);
      face.appendChild(el("span", "tile-check")).innerHTML = icon("check");
      b.appendChild(face);
      b.appendChild(el("span", "tile-name", w.name));
      b.addEventListener("click", () => change((x) => (x.wall = w.id)));
      onThumb((id) => id === w.id && (face.style.background = wallBg(w.id)));
      sync((s) => {
        b.classList.toggle("is-on", s.wall === w.id);
        b.setAttribute("aria-pressed", s.wall === w.id ? "true" : "false");
      });
      tiles.appendChild(b);
    });
    row(c, g[0], g[1], tiles);
  });
}

function lightCard(box) {
  const c = card(box, "brightness", "Light & night", "tint-leaf");
  const dims = DIMS.map((d, i) => [i, d]);
  row(c, "dim the background", "the clock and date stay bright", seg(dims, (s) => s.bgDim, (x, v) => (x.bgDim = v)));
  row(c, "dim everything", "", seg(dims, (s) => s.dim, (x, v) => (x.dim = v)));
  row(c, "night screen", "dark between these times; a touch lights it for a minute", sw("night screen", (s) => s.night, (x, v) => (x.night = v)), { inline: true });

  // the night on a 24-hour strip
  const bar = el("div", "nightbar");
  const strip = el("div", "nightbar-strip");
  const a = el("i", "nightbar-band"), b = el("i", "nightbar-band");
  strip.appendChild(a);
  strip.appendChild(b);
  bar.appendChild(strip);
  const marks = el("div", "nightbar-marks");
  ["12 am", "6 am", "12 pm", "6 pm", "12 am"].forEach((m) => marks.appendChild(el("span", "", m)));
  bar.appendChild(marks);
  sync((s) => {
    const f = s.nightFrom / 1440, t = s.nightTo / 1440;
    const put = (e, x0, x1) => {
      e.style.left = x0 * 100 + "%";
      e.style.width = Math.max(0, x1 - x0) * 100 + "%";
    };
    if (f <= t) {
      put(a, f, t);
      put(b, 0, 0);
    } else {
      put(a, f, 1);
      put(b, 0, t);
    }
  });
  row(c, "night hours", "", bar, { on: (s) => s.night });
  const step = (k, by) => (x) => (x[k] = (x[k] + by + 1440) % 1440);
  const times = el("div", "pair");
  [["nightFrom", "starts"], ["nightTo", "ends"]].forEach((n) => {
    const w = el("div", "pair-item");
    w.appendChild(el("span", "pair-label", n[1]));
    w.appendChild(stepper("night " + n[1], (s) => hhmm(s[n[0]]), step(n[0], -15), step(n[0], 15)));
    times.appendChild(w);
  });
  row(c, "in 15-minute steps", "", times, { on: (s) => s.night });
}

function displayCard(box) {
  const c = card(box, "the screen itself", "Display", "tint-sand");
  const orient = el("div", "tiles tiles-orient");
  [["auto", "auto"], ["landscape", "landscape"], ["portrait", "portrait"]].forEach((o) => {
    const b = el("button", "tile tile-icon");
    b.type = "button";
    b.innerHTML = icon(o[0]) + '<span class="tile-name">' + o[1] + "</span>";
    b.addEventListener("click", () => change((x) => (x.orient = o[0])));
    sync((s) => {
      b.classList.toggle("is-on", s.orient === o[0]);
      b.setAttribute("aria-pressed", s.orient === o[0] ? "true" : "false");
    });
    orient.appendChild(b);
  });
  row(c, "orientation", "stays this way up however the device reports it's held", orient);
  row(c, "upside down", "for a device hung with its button on top", sw("upside down", (s) => s.flip, (x, v) => (x.flip = v)), { inline: true });
  row(c, "each photo for", "", seg(EVERY.map((e) => [e.s, e.name]), (s) => s.every, (x, v) => (x.every = v)));
  row(c, "wi-fi code style", "", seg(QR_LOOKS.map((q) => [q.id, q.name]), (s) => s.qr, (x, v) => (x.qr = v)));
}

// the frame's cutout, drawn to scale on the display's screen
const IPAD = [1024, 768], MM = 132 / 25.4;
export function cutout(s) {
  const portrait = s.orient === "portrait";
  const W = portrait ? IPAD[1] : IPAD[0], H = portrait ? IPAD[0] : IPAD[1];
  const px = (mm, of) => Math.min(mm * MM, of * 0.2);
  return { W: W, H: H, t: px(s.fT, H), b: px(s.fB, H), l: px(s.fL, W), r: px(s.fR, W) };
}
function frameCard(box) {
  const c = card(box, "picture frame", "Fit to frame", "tint-sky");
  row(c, "fit to frame", "keeps the clock and photos inside the mat's opening", sw("fit to frame", (s) => s.frame, (x, v) => {
    x.frame = v;
    x.frameAt = v ? Date.now() : 0;
  }), { inline: true });
  const ed = el("div", "frame-ed");
  const side = (k, name) => {
    const w = el("div", "frame-side frame-" + k);
    w.appendChild(el("span", "pair-label", name));
    w.appendChild(stepper(name + " edge", (s) => s[k] + " mm", (x) => {
      x[k] = Math.max(0, x[k] - 1);
      x.frame = true;
      x.frameAt = Date.now();
    }, (x) => {
      x[k] = Math.min(FRAME_MAX, x[k] + 1);
      x.frame = true;
      x.frameAt = Date.now();
    }));
    return w;
  };
  const screen = el("div", "frame-screen");
  const hole = el("div", "frame-hole");
  hole.innerHTML = '<span class="frame-clock">12:45</span>';
  screen.appendChild(hole);
  ed.appendChild(side("fT", "top"));
  ed.appendChild(side("fL", "left"));
  ed.appendChild(screen);
  ed.appendChild(side("fR", "right"));
  ed.appendChild(side("fB", "bottom"));
  sync((s) => {
    const k = cutout(s);
    screen.style.aspectRatio = k.W + " / " + k.H;
    screen.classList.toggle("is-portrait", s.orient === "portrait");
    hole.style.top = (k.t / k.H) * 100 + "%";
    hole.style.bottom = (k.b / k.H) * 100 + "%";
    hole.style.left = (k.l / k.W) * 100 + "%";
    hole.style.right = (k.r / k.W) * 100 + "%";
  });
  row(c, "the mat's edges", "how far the opening sits in from each edge of the screen. The display draws a guide line while you change them", ed, { on: (s) => s.frame });
}

function screensCard(box) {
  const c = card(box, "swiping on the display", "Screens", "tint-lemon");
  const list = el("ol", "order");
  sync((s) => {
    const R = s.row;
    list.textContent = "";
    R.concat(ROW_SCREENS.filter((n) => R.indexOf(n) < 0)).forEach((n) => {
      const i = R.indexOf(n), on = i >= 0;
      const li = el("li", "order-item" + (on ? "" : " is-off"));
      li.appendChild(el("span", "order-at", on ? String(i + 1) : "·"));
      const name = el("span", "order-name");
      name.innerHTML = icon(n === "next" ? "next" : n) + "<span>" + ROW_NAMES[n] + "</span>";
      li.appendChild(name);
      [[-1, "left", "earlier"], [1, "right", "later"]].forEach((m) => {
        const can = on && i + m[0] >= 0 && i + m[0] < R.length;
        const b = btn(icon(m[1]), "btn-icon", () =>
          change((x) => {
            const r = x.row.slice(), a = r.indexOf(n), j = a + m[0];
            if (a < 0 || j < 0 || j >= r.length) return;
            r[a] = r[j];
            r[j] = n;
            x.row = r;
          }),
        );
        b.setAttribute("aria-label", ROW_NAMES[n] + ": move " + m[2]);
        b.disabled = !can;
        li.appendChild(b);
      });
      if (n === "home") li.appendChild(el("span", "order-fixed", "always"));
      else {
        const b = el("button", "switch" + (on ? " is-on" : ""));
        b.type = "button";
        b.setAttribute("role", "switch");
        b.setAttribute("aria-checked", on ? "true" : "false");
        b.setAttribute("aria-label", ROW_NAMES[n]);
        b.appendChild(el("i"));
        b.addEventListener("click", () =>
          change((x) => {
            const r = x.row.filter((m) => m !== n);
            if (!on) r.push(n);
            x.row = r;
          }),
        );
        li.appendChild(b);
      }
      list.appendChild(li);
    });
  });
  row(c, "left to right", "the order a swipe goes through", list);
  const swipe = (k, other) => (x, v) => {
    if (v !== "off" && x[other] === v) x[other] = x[k];
    x[k] = v;
  };
  const opts = SWIPES.map((v) => [v, v === "wifi" ? "wi-fi" : v]);
  row(c, "swipe up shows", "", seg(opts, (s) => s.swipeUp, swipe("swipeUp", "swipeDown")));
  row(c, "swipe down shows", "", seg(opts, (s) => s.swipeDown, swipe("swipeDown", "swipeUp")));
  const idle = seg(IDLES, (s) => s.idle, (x, v) => (x.idle = v));
  sync((s) => (idle.lastChild.disabled = s.row.indexOf("photos") < 0));
  row(c, "after 5 minutes, go to", "", idle);
}

function infoCard(box) {
  const c = card(box, "beside the clock", "On screen", "tint-leaf");
  row(c, "weather", "temperature and humidity under the date", sw("weather", (s) => s.weather, (x, v) => (x.weather = v)), { inline: true });
  row(c, "coming up", "dates that are close, under the weather", sw("coming up", (s) => s.soon, (x, v) => (x.soon = v)), { inline: true });
  row(c, "within", "", seg(SOON_DAYS, (s) => s.soonDays, (x, v) => (x.soonDays = v)), { on: (s) => s.soon });
  row(c, "now playing", "", seg([["always", "always"], ["change", "new song"], ["off", "off"]], (s) => s.np, (x, v) => (x.np = v)));
  row(c, "album cover", "", seg([["ascii", "in characters"], ["cover", "spotify's"], ["off", "none"]], (s) => s.art, (x, v) => (x.art = v)), { on: (s) => s.np !== "off" });
}

export function buildLook(box) {
  clockCard(box);
  wallCard(box);
  lightCard(box);
  displayCard(box);
  frameCard(box);
  screensCard(box);
  infoCard(box);
}
/** the tab came into view: clock faces can measure themselves, and the
    wallpaper stills start being made */
export function showLook() {
  drawClockFaces();
  makeThumbs();
}
addEventListener("resize", () => clockFaces.length && drawClockFaces());

/** The Now tab's quick changes: the wallpaper as a strip, and the settings
    changed most from day to day */
export function buildQuick(box) {
  const strip = el("div", "strip");
  WALLS.forEach((w) => {
    const b = el("button", "tile tile-strip");
    b.type = "button";
    const face = el("div", "tile-face");
    face.style.background = wallBg(w.id);
    face.appendChild(el("span", "tile-check")).innerHTML = icon("check");
    b.appendChild(face);
    b.appendChild(el("span", "tile-name", w.name));
    b.addEventListener("click", () => change((x) => (x.wall = w.id)));
    onThumb((id) => id === w.id && (face.style.background = wallBg(w.id)));
    sync((s) => {
      b.classList.toggle("is-on", s.wall === w.id);
      b.setAttribute("aria-pressed", s.wall === w.id ? "true" : "false");
    });
    strip.appendChild(b);
  });
  row(box, "wallpaper", "", strip);
  const cols = el("div", "quick-cols");
  box.appendChild(cols);
  const left = el("div"), right = el("div");
  cols.appendChild(left);
  cols.appendChild(right);
  row(left, "night screen", "", sw("night screen", (s) => s.night, (x, v) => (x.night = v)), { inline: true });
  row(left, "big clock", "", sw("big clock", (s) => s.big, (x, v) => (x.big = v)), { inline: true });
  row(left, "weather", "", sw("weather", (s) => s.weather, (x, v) => (x.weather = v)), { inline: true });
  const dims = DIMS.map((d, i) => [i, d]);
  row(right, "dim the background", "", seg(dims, (s) => s.bgDim, (x, v) => (x.bgDim = v)));
  row(right, "now playing", "", seg([["always", "always"], ["change", "new song"], ["off", "off"]], (s) => s.np, (x, v) => (x.np = v)));
}
