// What the iPad desk page (desk.js) and the remote page (remote.js) share:
// the settings, the timer, and the buttons that change them.
// Safari 12 on the iPad: no flexbox gap, ResizeObserver, Array.at and the like.
// worker/index.js (cleanSettings) checks the same lists.

// The bright wallpapers that fill the screen first: the iPad's screen isn't
// OLED, so mostly-black ones look grey and washed out there.
export const WALLS = [
  { id: "shimmer", name: "shimmer" },
  { id: "pond", name: "pond" },
  { id: "satin", name: "satin" },
  { id: "marble", name: "marble" },
  // darker ones, on black: they look greyer on the iPad's screen (asked for anyway)
  { id: "planet", name: "planet" },
  { id: "ink", name: "ink" },
  { id: "cloudsea", name: "cloud sea" },
  { id: "silk", name: "silk" },
  { id: "currents", name: "currents" },
  { id: "magnet", name: "magnet" },
];
// AfterGlow's clock styles (afterglow/clockstyles.js); "text" is the plain one
export const CLOCKS = [
  { id: "text", name: "plain" },
  { id: "heywajih", name: "block" },
  { id: "extruded", name: "extruded" },
  { id: "flip-dot", name: "flip-dot" },
  { id: "words", name: "words" },
];
export const DIMS = ["off", "low", "medium", "high"];
export const DIM_ALPHA = [0, 0.25, 0.45, 0.65];
// the background dim can go darker: the clock stays readable over it
export const BG_ALPHA = [0, 0.35, 0.55, 0.75];
// the night screen: from 11 pm to 7 am, iPad time
export const NIGHT_FROM = 23 * 60; // the night screen's default hours, minutes after midnight
export const NIGHT_TO = 7 * 60;
// where the clock sits, and how it moves so it never leaves a faint ghost on the screen
export const CLOCK_POS = [
  ["bl", "bottom left"],
  ["br", "bottom right"],
  ["tl", "top left"],
  ["tr", "top right"],
  ["c", "centre"],
];
export const CLOCK_MOVE = [
  ["off", "off"],
  ["drift", "drift"],
  ["switch", "switch corners"],
];
export const SOON_DAYS = [
  [1, "1 day"],
  [3, "3 days"],
  [7, "1 week"],
  [14, "2 weeks"],
];
export const CLOCK_EVERY = [
  [15, "15 min"],
  [60, "1 hour"],
  [180, "3 hours"],
];
// 11:00 pm, from minutes after midnight
export function hhmm(m) {
  const h = Math.floor(m / 60), mm = m % 60;
  return (h % 12 || 12) + ":" + (mm < 10 ? "0" : "") + mm + (h < 12 ? " am" : " pm");
}
export const PRESETS = [1, 5, 10, 15, 25, 45, 60]; // timer, minutes
// photo mode: how long each photo stays, seconds
export const EVERY = [
  { s: 15, name: "15 sec" },
  { s: 60, name: "1 min" },
  { s: 300, name: "5 min" },
  { s: 1800, name: "30 min" },
];
// Photos live in the free D1 database (worker/index.js): at most this many,
// each at most PHOTO_MAX bytes after resizing, so they stay far inside the
// free plan's 500 MB a database
export const PHOTO_LIMIT = 100;
export const PHOTO_MAX = 1000000;
export const PHOTO_SIZE = [2048, 1536]; // the iPad Air's screen, px

// the screens the remote can put on the iPad (screen: desk.js's name for it)
export const VIEWS = [
  { id: "wall", name: "home", screen: "home" },
  { id: "next", name: "up next", screen: "next" },
  { id: "photos", name: "photos", screen: "photos" },
  { id: "music", name: "music", screen: "music" },
  { id: "timer", name: "timer", screen: "timer" },
  { id: "wifi", name: "wifi", screen: "wifi" },
];

// the Wi-Fi QR code's looks (wifi.js draws them), picked like the clock styles
export const QR_LOOKS = [
  { id: "tiles", name: "shimmer tiles" },
  { id: "dots", name: "dots" },
];

// Fit to frame: everything but the wallpaper keeps inside the picture frame's
// cutout, this many mm in from each edge of the iPad's screen as it hangs
// (top, bottom, left, right). Defaults: 4 mm all round, set to match the mat
// with the outline the iPad shows while they change
export const FRAME_SIDES = [
  ["fT", "top"],
  ["fB", "bottom"],
  ["fL", "left"],
  ["fR", "right"],
];
export const FRAME_MAX = 30; // mm
export const FRAME_SHOW = 10000; // after a frame change from the remote, the iPad shows its guide line this long

// the layout: the screens left to right (home always one of them), what a
// swipe up or down brings, and where the iPad goes back to after a while
export const ROW_SCREENS = ["home", "photos", "next", "music"];
export const ROW_NAMES = { home: "home", photos: "photos", next: "up next", music: "music" };
export const SWIPES = ["timer", "wifi", "off"];
export const IDLES = [["last", "where it was"], ["home", "home"], ["photos", "photos"]];
export function cleanRow(r) {
  if (!Array.isArray(r)) return ["home", "photos", "next", "music"];
  const out = [];
  r.forEach((n) => {
    if (ROW_SCREENS.indexOf(n) >= 0 && out.indexOf(n) < 0) out.push(n);
  });
  if (out.indexOf("home") < 0) out.unshift("home");
  return out;
}

export function defaults() {
  return { row: ["home", "photos", "next", "music"], swipeUp: "timer", swipeDown: "wifi", idle: "last", mode: "wall", every: 60, wall: "shimmer", clock: true, clockStyle: "text", big: false, np: "always", art: "ascii", weather: true, dim: 0, bgDim: 0, night: false, orient: "auto", flip: false, qr: "tiles", frame: false, fT: 4, fR: 4, fB: 4, fL: 4, frameAt: 0, reloadAt: 0, clockPos: "bl", clockMove: "drift", clockEvery: 60, h24: false, soon: true, soonDays: 7, nightFrom: NIGHT_FROM, nightTo: NIGHT_TO, view: null, viewAt: 0, timer: null };
}

const has = (list, id) => list.some((x) => x.id === id);
const ms = (n) => typeof n === "number" && isFinite(n) && n > 0;

/** Settings with every field checked, so a bad saved copy can't break the page */
export function clean(s) {
  const d = defaults();
  if (!s || typeof s !== "object") return d;
  if (s.mode === "photos") d.mode = "photos";
  d.row = cleanRow(s.row);
  if (SWIPES.indexOf(s.swipeUp) >= 0) d.swipeUp = s.swipeUp;
  if (SWIPES.indexOf(s.swipeDown) >= 0) d.swipeDown = s.swipeDown;
  if (d.swipeDown === d.swipeUp && d.swipeUp !== "off") d.swipeDown = "off";
  if (IDLES.some((i) => i[0] === s.idle)) d.idle = s.idle;
  if (d.idle === "photos" && d.row.indexOf("photos") < 0) d.idle = "last";
  if (EVERY.some((e) => e.s === s.every)) d.every = s.every;
  if (has(WALLS, s.wall)) d.wall = s.wall;
  d.clock = s.clock !== false;
  if (has(CLOCKS, s.clockStyle)) d.clockStyle = s.clockStyle;
  d.big = s.big === true;
  // now playing: "always", "change" (for a few seconds when the song changes) or
  // "off". true and false are how older settings said always and off
  d.np = s.np === false || s.np === "off" ? "off" : s.np === "change" ? "change" : "always";
  // the album cover beside it: redrawn in characters, Spotify's own, or none
  d.art = s.art === "cover" || s.art === "off" ? s.art : "ascii";
  d.weather = s.weather !== false; // temperature and humidity under the date
  if ([0, 1, 2, 3].indexOf(s.dim) >= 0) d.dim = s.dim;
  if ([0, 1, 2, 3].indexOf(s.bgDim) >= 0) d.bgDim = s.bgDim;
  d.night = s.night === true;
  const mins = (v) => typeof v === "number" && isFinite(v) && v >= 0 && v < 1440;
  if (mins(s.nightFrom)) d.nightFrom = Math.round(s.nightFrom / 15) * 15 % 1440;
  if (mins(s.nightTo)) d.nightTo = Math.round(s.nightTo / 15) * 15 % 1440;
  if (CLOCK_POS.some((p) => p[0] === s.clockPos)) d.clockPos = s.clockPos;
  if (CLOCK_MOVE.some((p) => p[0] === s.clockMove)) d.clockMove = s.clockMove;
  if (CLOCK_EVERY.some((p) => p[0] === s.clockEvery)) d.clockEvery = s.clockEvery;
  d.h24 = s.h24 === true; // a 24 hour clock (13:05) instead of 1:05 pm
  // coming up: dates within soonDays shown under the weather on home
  d.soon = s.soon !== false;
  if (SOON_DAYS.some((p) => p[0] === s.soonDays)) d.soonDays = s.soonDays;
  if (s.orient === "landscape" || s.orient === "portrait") d.orient = s.orient;
  d.flip = s.flip === true;
  if (has(QR_LOOKS, s.qr)) d.qr = s.qr;
  d.frame = s.frame === true;
  FRAME_SIDES.forEach((f) => {
    const v = s[f[0]];
    if (typeof v === "number" && isFinite(v)) d[f[0]] = Math.max(0, Math.min(FRAME_MAX, Math.round(v)));
  });
  if (typeof s.frameAt === "number" && isFinite(s.frameAt)) d.frameAt = s.frameAt;
  // when the remote last asked the iPad to reload its page
  if (typeof s.reloadAt === "number" && isFinite(s.reloadAt)) d.reloadAt = s.reloadAt;
  // the screen the remote last picked, and when: picking it again shows it again
  if (has(VIEWS, s.view) && typeof s.viewAt === "number" && isFinite(s.viewAt)) {
    d.view = s.view;
    d.viewAt = s.viewAt;
  }
  const t = s.timer;
  if (t && ms(t.end) && ms(t.total)) d.timer = { end: t.end, total: t.total };
  else if (t && ms(t.left) && ms(t.total)) d.timer = { left: t.left, total: t.total };
  return d;
}

// ---- the timer: { end, total } while it runs, { left, total } paused, null off ----
export function timerLeft(t, now) {
  if (!t) return null;
  return t.end != null ? Math.max(0, t.end - now) : t.left;
}
export const timerDone = (t, now) => !!(t && t.end != null && t.end <= now);

const pad = (n) => (n < 10 ? "0" : "") + n;
/** 4:59, or 1:02:03 */
export function clockText(left) {
  const s = Math.ceil(left / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return (h ? h + ":" + pad(m) : m) + ":" + pad(s % 60);
}

export function timerAct(t, act, now, minutes) {
  const left = timerLeft(t, now);
  if (act === "start") return { end: now + minutes * 60000, total: minutes * 60000 };
  if (act === "stop") return null;
  if (act === "add") {
    if (!t || timerDone(t, now)) return { end: now + 60000, total: 60000 };
    return t.end != null ? { end: t.end + 60000, total: t.total + 60000 } : { left: t.left + 60000, total: t.total + 60000 };
  }
  if (act === "pause" && t && t.end != null && left > 0) return { left: left, total: t.total };
  if (act === "resume" && t && t.end == null) return { end: now + t.left, total: t.total };
  return t;
}

// ---- buttons ----
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function button(label, on, act) {
  const b = el("button", "desk-choice" + (on ? " is-on" : ""), label);
  b.type = "button";
  b.addEventListener("click", (e) => {
    e.stopPropagation(); // not the desktop click that switches screens
    act();
  });
  return b;
}

// ---- the settings ----
// One row per setting: its name (and a short note when the name alone isn't
// enough) on the left, the control on the right; a long list of choices gets
// the whole width under its name. On/off settings are switches, numbers are
// steppers, the rest are segmented pills. On the iPad one section shows at a
// time, picked from a row of tabs along the top; the remote shows every
// section as its own card, one under another.

// Rows that only matter when another setting is on (the night hours, the
// frame's edges...) always show, greyed out while it's off, so switching it
// never pushes the rest of the page around
let dimRows = false;
function when(on, fill) {
  dimRows = !on;
  fill();
  dimRows = false;
}

// one column: every control sits under its name, except a switch, which
// sits at the end of its name's line
function setRow(box, label, note, inline) {
  const r = el("div", "set-row" + (inline ? "" : " is-wide") + (dimRows ? " is-dim" : ""));
  if (dimRows) r.setAttribute("aria-disabled", "true");
  const t = el("div", "set-text");
  t.appendChild(el("div", "set-label", label));
  if (note) t.appendChild(el("div", "set-note", note));
  r.appendChild(t);
  const c = el("div", "set-ctl");
  r.appendChild(c);
  box.appendChild(r);
  return c;
}

// pills on one track: a few short choices
function seg(box, label, note, items, wide) {
  const c = setRow(box, label, note, wide);
  const r = el("div", "desk-seg");
  items.forEach((b) => r.appendChild(b));
  c.appendChild(r);
}

// separate chips that wrap: many choices, or long names
function chips(box, label, note, items) {
  const c = setRow(box, label, note, true);
  const r = el("div", "set-chips");
  items.forEach((b) => r.appendChild(b));
  c.appendChild(r);
}

// an on/off switch
function toggle(box, label, note, on, set) {
  const c = setRow(box, label, note, true);
  const b = el("button", "set-switch" + (on ? " is-on" : ""));
  b.type = "button";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", on ? "true" : "false");
  b.setAttribute("aria-label", label);
  b.appendChild(el("i"));
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    set(!on);
  });
  c.appendChild(b);
}

// − value + (and the bigger steps either side, when given)
function stepper(box, label, note, value, steps) {
  const c = setRow(box, label, note);
  const r = el("div", "set-step");
  steps.forEach((st, i) => {
    if (i === steps.length / 2) r.appendChild(el("span", "set-value", value));
    const b = button(st[0], false, st[1]);
    b.setAttribute("aria-label", st[2] || st[0]);
    r.appendChild(b);
  });
  c.appendChild(r);
}

const SVG = "http://www.w3.org/2000/svg";
// a small chevron, drawn: left or right
function chevron(dir) {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("viewBox", "0 0 16 16");
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(SVG, "path");
  p.setAttribute("d", dir < 0 ? "M10 3 L5 8 L10 13" : "M6 3 L11 8 L6 13");
  s.appendChild(p);
  return s;
}

function clear(box) {
  while (box.firstChild) box.removeChild(box.firstChild);
}

const SECTIONS = [
  ["display", "display"],
  ["layout", "screens"],
  ["clock", "clock"],
  ["info", "on screen"],
  ["frame", "frame"],
  ["light", "brightness"],
];

function fillDisplay(box, s, change) {
  chips(box, "wallpaper", "", WALLS.map((w) => button(w.name, s.wall === w.id, () => change((x) => (x.wall = w.id)))));
  seg(box, "each photo for", "", EVERY.map((e) => button(e.name, s.every === e.s, () => change((x) => (x.every = e.s)))), true);
  // the page keeps this way up whichever way the iPad reports it's held
  seg(box, "orientation", "", ["auto", "landscape", "portrait"].map((o) => button(o, s.orient === o, () => change((x) => (x.orient = o)))));
  toggle(box, "upside down", "", s.flip, (v) => change((x) => (x.flip = v)));
  seg(box, "wifi code", "", QR_LOOKS.map((q) => button(q.name, s.qr === q.id, () => change((x) => (x.qr = q.id)))));
}

function fillLayout(box, s, change) {
  const R = s.row;
  // the screens, left to right as a swipe goes: each can move along, and all
  // but home can be turned off (the ones that are off sit at the end)
  const list = el("div", "set-screens");
  const shift = (n, by) =>
    change((x) => {
      const r = x.row.slice(), i = r.indexOf(n), j = i + by;
      if (i < 0 || j < 0 || j >= r.length) return;
      r[i] = r[j];
      r[j] = n;
      x.row = r;
    });
  const all = R.concat(ROW_SCREENS.filter((n) => R.indexOf(n) < 0));
  all.forEach((n) => {
    const i = R.indexOf(n), on = i >= 0;
    const line = el("div", "set-screen" + (on ? "" : " is-off"));
    line.appendChild(el("span", "set-screen-at", on ? String(i + 1) : "–"));
    line.appendChild(el("span", "set-screen-name", ROW_NAMES[n]));
    const moves = el("span", "set-screen-moves");
    [[-1, "move left"], [1, "move right"]].forEach((m) => {
      const b = el("button", "desk-choice set-icon");
      b.type = "button";
      b.setAttribute("aria-label", ROW_NAMES[n] + ", " + m[1]);
      b.appendChild(chevron(m[0]));
      const can = on && i + m[0] >= 0 && i + m[0] < R.length;
      if (!can) b.disabled = true;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (can) shift(n, m[0]);
      });
      moves.appendChild(b);
    });
    line.appendChild(moves);
    const sw = el("span", "set-screen-sw");
    if (n !== "home") {
      const b = el("button", "set-switch" + (on ? " is-on" : ""));
      b.type = "button";
      b.setAttribute("role", "switch");
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.setAttribute("aria-label", ROW_NAMES[n]);
      b.appendChild(el("i"));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        change((x) => {
          const r = x.row.filter((m) => m !== n);
          if (!on) r.push(n);
          x.row = r;
        });
      });
      sw.appendChild(b);
    }
    line.appendChild(sw);
    list.appendChild(line);
  });
  const c = setRow(box, "left to right", "the order a swipe goes through", true);
  c.appendChild(list);

  const swipe = (key, other) => (v) =>
    change((x) => {
      if (v !== "off" && x[other] === v) x[other] = x[key];
      x[key] = v;
    });
  seg(box, "swipe up", "", SWIPES.map((v) => button(v, s.swipeUp === v, () => swipe("swipeUp", "swipeDown")(v))));
  seg(box, "swipe down", "", SWIPES.map((v) => button(v, s.swipeDown === v, () => swipe("swipeDown", "swipeUp")(v))));
  seg(
    box,
    "after 5 minutes, go to",
    "",
    IDLES.filter((i) => i[0] !== "photos" || R.indexOf("photos") >= 0).map((i) => button(i[1], s.idle === i[0], () => change((x) => (x.idle = i[0])))),
  );
}

function fillClock(box, s, change) {
  chips(
    box,
    "style",
    "",
    [button("off", !s.clock, () => change((x) => (x.clock = false)))].concat(
      CLOCKS.map((c) =>
        button(c.name, s.clock && s.clockStyle === c.id, () =>
          change((x) => {
            x.clock = true;
            x.clockStyle = c.id;
          }),
        ),
      ),
    ),
  );
  toggle(box, "big clock", "", s.big, (v) => change((x) => (x.big = v)));
  toggle(box, "24-hour time", "", s.h24, (v) => change((x) => (x.h24 = v)));
  chips(box, "position", "", CLOCK_POS.map((p) => button(p[1], s.clockPos === p[0], () => change((x) => (x.clockPos = p[0])))));
  // a still clock can leave a faint ghost on the old screen: drift nudges it a
  // few pixels every few minutes; switch corners also fades it to the next corner
  seg(box, "move", "stops a faint ghost of the clock staying on the screen", CLOCK_MOVE.map((p) => button(p[1], s.clockMove === p[0], () => change((x) => (x.clockMove = p[0])))), true);
  when(s.clockMove === "switch", () =>
    seg(box, "switch every", "", CLOCK_EVERY.map((p) => button(p[1], s.clockEvery === p[0], () => change((x) => (x.clockEvery = p[0]))))),
  );
}

function fillInfo(box, s, change) {
  toggle(box, "weather", "", s.weather, (v) => change((x) => (x.weather = v)));
  toggle(box, "coming up", "dates soon, under the weather", s.soon, (v) => change((x) => (x.soon = v)));
  when(s.soon, () => seg(box, "within", "", SOON_DAYS.map((p) => button(p[1], s.soonDays === p[0], () => change((x) => (x.soonDays = p[0]))))));
  seg(
    box,
    "now playing",
    "",
    [
      ["always", "always"],
      ["change", "new song"],
      ["off", "off"],
    ].map((o) => button(o[1], s.np === o[0], () => change((x) => (x.np = o[0])))),
  );
  seg(
    box,
    "album cover",
    "",
    [
      ["ascii", "ascii"],
      ["cover", "spotify"],
      ["off", "none"],
    ].map((o) => button(o[1], s.art === o[0], () => change((x) => (x.art = o[0])))),
  );
}

function fillFrame(box, s, change) {
  // fit everything inside the mat's cutout. The sizes show here only; on the
  // iPad a faint guide line marks the cutout while settings is open
  const framed = (x) => {
    x.frame = true;
    x.frameAt = Date.now();
  };
  toggle(box, "fit to frame", "keeps the clock and photos inside the mat (on the display only)", s.frame, (v) =>
    change((x) => {
      x.frame = v;
      x.frameAt = v ? Date.now() : 0;
    }),
  );
  when(s.frame, () => FRAME_SIDES.forEach((f) => {
    const k = f[0];
    stepper(box, f[1] + " edge", "", s[k] + " mm", [
      ["−", () => change((x) => {
        x[k] = Math.max(0, x[k] - 1);
        framed(x);
      }), "1 mm less"],
      ["+", () => change((x) => {
        x[k] = Math.min(FRAME_MAX, x[k] + 1);
        framed(x);
      }), "1 mm more"],
    ]);
  }));
}

function fillLight(box, s, change) {
  // dims only the wallpaper or photos: the clock, date and timer stay bright
  seg(box, "dim background", "the clock and date stay bright", DIMS.map((name, i) => button(name, s.bgDim === i, () => change((x) => (x.bgDim = i)))), true);
  seg(box, "dim everything", "", DIMS.map((name, i) => button(name, s.dim === i, () => change((x) => (x.dim = i)))), true);
  toggle(box, "night screen", "dark between these times; a touch lights it for a minute", s.night, (v) => change((x) => (x.night = v)));
  const step = (k, by) => () => change((x) => (x[k] = (x[k] + by + 1440) % 1440));
  when(s.night, () => [["nightFrom", "starts"], ["nightTo", "ends"]].forEach((n) => {
    const k = n[0];
    stepper(box, n[1], "", hhmm(s[k]), [
      ["−1 h", step(k, -60), "an hour earlier"],
      ["−15", step(k, -15), "15 minutes earlier"],
      ["+15", step(k, 15), "15 minutes later"],
      ["+1 h", step(k, 60), "an hour later"],
    ]);
  }));
}

const FILL = { display: fillDisplay, layout: fillLayout, clock: fillClock, info: fillInfo, frame: fillFrame, light: fillLight };

// the iPad's open section, kept on the iPad only (it isn't a setting)
let tab = "";
function openTab() {
  if (!tab) {
    try {
      tab = localStorage.getItem("desk-tab") || "";
    } catch (e) {}
  }
  if (!FILL[tab]) tab = "display";
  return tab;
}

/** The settings. change(fn) applies fn to the settings and redraws. With
    tabs (the iPad), one section at a time beside a list of them; without
    (the remote), every section as its own card */
export function drawSettings(box, s, change, tabs) {
  const keep = box.querySelector(".set-pane"), keepRail = box.querySelector(".set-rail");
  const top = keep ? keep.scrollTop : 0, left = keepRail ? keepRail.scrollLeft : 0;
  const was = !tabs && box.firstChild ? box.getBoundingClientRect().top : null;
  clear(box);
  if (!tabs) {
    // one column of cards. Redrawing takes away whatever the browser held
    // the page still by, so anything above that changes height at the same
    // moment would move the page under the pointer: keep the cards where
    // they were on screen
    box.className = "set-cards";
    SECTIONS.forEach((sec) => {
      const card = el("section", "desk-card set-card");
      card.appendChild(el("h3", "desk-card-title", sec[1]));
      FILL[sec[0]](card, s, change);
      box.appendChild(card);
    });
    if (was != null) {
      const by = box.getBoundingClientRect().top - was;
      if (Math.abs(by) > 0.5) window.scrollTo({ top: window.pageYOffset + by, behavior: "instant" });
    }
    return;
  }
  const at = openTab();
  box.className = "set-sheet desk-glass";
  const rail = el("nav", "set-rail");
  rail.setAttribute("aria-label", "settings sections");
  SECTIONS.forEach((sec) => {
    const b = el("button", "set-tab" + (sec[0] === at ? " is-on" : ""), sec[1]);
    b.type = "button";
    if (sec[0] === at) b.setAttribute("aria-current", "true");
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      tab = sec[0];
      try {
        localStorage.setItem("desk-tab", tab);
      } catch (err) {}
      drawSettings(box, s, change, true);
      const p = box.querySelector(".set-pane");
      if (p) p.scrollTop = 0;
    });
    rail.appendChild(b);
  });
  box.appendChild(rail);
  const pane = el("div", "set-pane");
  pane.appendChild(el("h3", "set-pane-title", SECTIONS.filter((x) => x[0] === at)[0][1]));
  FILL[at](pane, s, change);
  box.appendChild(pane);
  pane.scrollTop = top;
  rail.scrollLeft = left;
}

/** The timer: what's left, and its buttons. now() is the shared clock. */
export function drawTimer(box, s, now, change) {
  clear(box);
  const t = s.timer, at = now();
  const left = timerLeft(t, at);
  const big = el("div", "desk-timer-big" + (timerDone(t, at) ? " is-done" : ""), t ? (timerDone(t, at) ? "time's up" : clockText(left)) : "0:00");
  box.appendChild(big);
  box.appendChild(el("div", "desk-set-label", t ? (t.end != null ? (timerDone(t, at) ? "done" : "running") : "paused") : "start a timer"));
  const r = el("div", "desk-choices");
  PRESETS.forEach((m) => r.appendChild(button(m + " min", false, () => change((x) => (x.timer = timerAct(x.timer, "start", now(), m))))));
  box.appendChild(r);
  const r2 = el("div", "desk-choices");
  r2.appendChild(button("+1 min", false, () => change((x) => (x.timer = timerAct(x.timer, "add", now())))));
  if (t && t.end != null && !timerDone(t, at)) r2.appendChild(button("pause", false, () => change((x) => (x.timer = timerAct(x.timer, "pause", now())))));
  if (t && t.end == null) r2.appendChild(button("resume", false, () => change((x) => (x.timer = timerAct(x.timer, "resume", now())))));
  if (t) r2.appendChild(button("stop", false, () => change((x) => (x.timer = null))));
  box.appendChild(r2);
  return big;
}
/** What the big timer text says now (for the redraw between taps) */
drawTimer.text = (t, at) => (!t ? "0:00" : timerDone(t, at) ? "time's up" : clockText(timerLeft(t, at)));

/** Only the settings that differ between a and b, so a page sends what it
 *  changed and never its whole copy (another screen's choices stay as they are) */
export function changedFrom(a, b) {
  const out = {};
  Object.keys(b).forEach((k) => {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out[k] = b[k];
  });
  return out;
}
