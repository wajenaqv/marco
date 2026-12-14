// The remote for the Marco display (desk/remote.html). Runs on a modern phone,
// tablet or computer. Five tabs: Now (show a screen, music, the timer, what's
// coming up), Look (every setting), Photos, Dates and Share (Wi-Fi and Jam).
// Settings are saved to /api/desk/state with the control key, where the
// display picks them up within about 5 seconds. See remote-core.js.

import "./remote.css";
import { VIEWS, PRESETS, timerAct, timerLeft, timerDone, clockText } from "./shared.js";
import { demo, key, state, now, say, setStatusView, onSettings, load, change, api, both, el, btn, icon, $ } from "./remote-core.js";
import { buildLook, buildQuick, showLook } from "./remote-look.js";
import { placeCard } from "./remote-place.js";
import { drawView } from "./remote-view.js";
import { loadPhotos } from "./remote-photos.js";
import { loadDates, onDates, sortedDates, nextDay, daysTo, inText, kindIcon, loadWifi, loadJam } from "./remote-lists.js";

if (demo) $("demo-link").hidden = false;

// ---- the header: status and weather ----
const statusEl = $("status");
let statusTimer = 0;
setStatusView((text, kind) => {
  statusEl.className = "status is-" + kind;
  statusEl.lastChild.textContent = text;
  clearTimeout(statusTimer);
  // "saved" settles back to a quiet "connected"
  if (kind === "ok" && text === "saved") statusTimer = setTimeout(() => (statusEl.lastChild.textContent = "connected"), 2500);
});

const WMO = (c, day) =>
  c === 0 || c === 1 ? (day ? ["sun", "clear"] : ["moon", "clear"]) :
  c === 2 ? ["cloud", "some cloud"] :
  c === 3 ? ["cloud", "cloudy"] :
  c === 45 || c === 48 ? ["fog", "fog"] :
  (c >= 71 && c <= 77) || c === 85 || c === 86 ? ["snow", "snow"] :
  c >= 95 ? ["storm", "storm"] :
  c >= 51 ? ["rain", "rain"] : ["cloud", ""];
function loadWeather() {
  fetch(demo ? "demo.json" : "/api/weather", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const w = d && (demo ? d.weather : d);
      if (!w || typeof w.temp !== "number") return;
      const m = WMO(w.code, w.day !== false);
      const box = $("weather");
      box.innerHTML = icon(m[0]) + "<b>" + Math.round(w.temp) + "°</b><span>" + m[1] + (w.humidity != null ? " · " + w.humidity + "%" : "") + "</span>";
      box.title = "weather at the display";
      box.hidden = false;
      drawOutside(w, m);
      wxCode = w.code;
      paintView();
    })
    .catch(() => {});
}

// the Outside pane on Now: the view through the window
let placeName = "";
function drawOutside(w, m) {
  const box = $("wx");
  const air = w.warn === "dusty" ? "dusty air" : w.warn === "hazy" || (w.aqi != null && w.aqi > 100) ? "hazy air" : w.aqi != null ? (w.aqi <= 50 ? "clean air" : "fair air") : "";
  box.innerHTML =
    '<div class="wx-main">' + icon(m[0], "wx-ico") + '<span class="wx-temp">' + Math.round(w.temp) + "<small>°</small></span></div>" +
    '<p class="wx-what">' + (m[1] || "outside") + "</p>" +
    '<dl class="wx-facts">' +
    (w.humidity != null ? "<div><dt>humidity</dt><dd>" + w.humidity + "%</dd></div>" : "") +
    (air ? "<div><dt>air</dt><dd>" + air + "</dd></div>" : "") +
    "</dl>" +
    '<p class="wx-place" id="wx-place"></p>';
  showPlace();
}
function showPlace() {
  const p = $("wx-place");
  if (p) p.innerHTML = placeName ? icon("pin") + "<span></span>" : "";
  if (placeName) p.lastChild.textContent = placeName;
}
addEventListener("marco-place", (e) => {
  placeName = e.detail && e.detail.name ? e.detail.name : "";
  showPlace();
});

// ---- tabs ----
const TABS = [
  ["now", "Now", "now"],
  ["look", "Look", "look"],
  ["photos", "Photos", "photos"],
  ["dates", "Dates", "dates"],
  ["share", "Share", "share"],
];
const loaded = {};
const tabsEl = $("tabs");
TABS.forEach((t) => {
  const b = el("button", "tab");
  b.type = "button";
  b.dataset.tab = t[0];
  b.innerHTML = icon(t[2]) + "<span>" + t[1] + "</span>";
  b.addEventListener("click", () => go(t[0]));
  tabsEl.appendChild(b);
});
function go(tab, quiet) {
  if (!TABS.some((t) => t[0] === tab)) tab = "now";
  Array.prototype.forEach.call(tabsEl.children, (b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle("is-on", on);
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  Array.prototype.forEach.call(document.querySelectorAll(".panel"), (p) => (p.hidden = p.dataset.panel !== tab));
  try {
    localStorage.setItem("marco-remote-tab", tab);
  } catch (e) {}
  if (!quiet) window.scrollTo({ top: 0, behavior: "instant" });
  // the wallpaper stills are wanted on Now (quick changes) and Look
  if (tab === "look" || tab === "now") requestAnimationFrame(() => showLook(tab));
  // each tab's data is fetched the first time it's opened (dates are always
  // wanted, for coming up on Now)
  if (tab === "photos" && !loaded.photos) (loaded.photos = true), loadPhotos();
  if (tab === "share" && !loaded.share) {
    loaded.share = true;
    loadWifi();
    loadJam();
  }
}
Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), (b) => b.addEventListener("click", () => go(b.getAttribute("data-go"))));

// ---- now: greeting, over the view ----
let wxCode = 0;
// in the demo, ?hour=18&wx=3 shows another time of day and weather
const Q = new URLSearchParams(location.search);
function paintView() {
  const d = new Date();
  const hour = demo && Q.has("hour") ? +Q.get("hour") : d.getHours() + d.getMinutes() / 60;
  drawView($("view-art"), hour, demo && Q.has("wx") ? +Q.get("wx") : wxCode, narrow.matches);
  return hour;
}
const narrow = matchMedia("(max-width: 720px)");
narrow.addEventListener("change", paintView);
function greet() {
  const d = new Date(), h = paintView();
  $("h-now").textContent = h < 5 ? "Buonanotte" : h < 12 ? "Buongiorno" : h < 17 ? "Buon pomeriggio" : h < 22 ? "Buonasera" : "Buonanotte";
  $("now-sub").textContent = d.toLocaleDateString([], { weekday: narrow.matches ? "short" : "long", day: "numeric", month: narrow.matches ? "short" : "long" }) + " · " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// ---- now: show a screen ----
const SCREEN_ICON = { wall: "home", next: "next", photos: "photos", music: "music", timer: "timer", wifi: "wifi" };
const screensBox = $("screens");
const screenBtns = VIEWS.map((v) => {
  const b = el("button", "screen");
  b.type = "button";
  b.innerHTML = '<span class="screen-ico">' + icon(SCREEN_ICON[v.id]) + '</span><span class="screen-name">' + v.name + '</span><span class="screen-sent">' + icon("check") + "</span>";
  b.addEventListener("click", () => {
    change((x) => {
      x.view = v.id;
      x.viewAt = now();
    });
    b.classList.remove("is-pop");
    void b.offsetWidth; // restart the animation
    b.classList.add("is-pop");
  });
  screensBox.appendChild(b);
  return { b: b, v: v };
});
function ago(ms) {
  const m = Math.round(ms / 60000);
  return m < 1 ? "just now" : m === 1 ? "a minute ago" : m < 60 ? m + " minutes ago" : "a while ago";
}
function drawScreens() {
  const s = state.settings;
  if (!s) return;
  const recent = s.view && now() - s.viewAt < 60 * 60 * 1000;
  screenBtns.forEach((x) => {
    const on = recent && s.view === x.v.id;
    x.b.classList.toggle("is-on", on);
    x.b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const v = recent && VIEWS.filter((x) => x.id === s.view)[0];
  $("screens-say").textContent = v
    ? "Last sent: " + v.name + ", " + ago(now() - s.viewAt) + ". After 5 minutes untouched, the display goes back by itself."
    : "Tap one and the display switches within about 5 seconds.";
}
onSettings(drawScreens);
let reloadSent = 0;
$("reload").innerHTML = icon("reload") + "<span>reload display</span>";
$("reload").addEventListener("click", () => {
  if (Date.now() - reloadSent < 3000) return;
  reloadSent = Date.now();
  change((x) => (x.reloadAt = now()));
  const b = $("reload");
  b.classList.add("is-sent");
  b.lastChild.textContent = "reloading";
  setTimeout(() => {
    b.classList.remove("is-sent");
    b.lastChild.textContent = "reload display";
  }, 3000);
});

// ---- now: the timer ----
// a ring that empties as it runs, the time in the middle, presets and controls
const timerBox = $("timer");
const R = 86, LEN = 2 * Math.PI * R;
timerBox.innerHTML =
  '<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true">' +
  '<circle class="ring-track" cx="100" cy="100" r="' + R + '"/>' +
  '<circle class="ring-arc" cx="100" cy="100" r="' + R + '" stroke-dasharray="' + LEN + '" stroke-dashoffset="' + LEN + '"/></svg>' +
  '<div class="ring-in"><div class="ring-time" id="t-time">0:00</div><div class="ring-state" id="t-state">ready</div></div></div>';
const presets = el("div", "presets");
PRESETS.forEach((m) => {
  const b = btn("<b>" + m + "</b><span>min</span>", "preset", () => change((x) => (x.timer = timerAct(x.timer, "start", now(), m))));
  b.setAttribute("aria-label", "start a " + m + " minute timer");
  presets.appendChild(b);
});
timerBox.appendChild(presets);
const tCtl = el("div", "actions timer-ctl");
const tAdd = btn("<b>+1</b><span>min</span>", "preset", () => change((x) => (x.timer = timerAct(x.timer, "add", now()))));
tAdd.setAttribute("aria-label", "add a minute");
presets.appendChild(tAdd);
const tPause = btn("pause", "btn-main", () =>
  change((x) => (x.timer = timerAct(x.timer, x.timer && x.timer.end != null ? "pause" : "resume", now()))),
);
const tStop = btn("stop", "", () => change((x) => (x.timer = null)));
tCtl.appendChild(tPause);
tCtl.appendChild(tStop);
timerBox.appendChild(tCtl);
function drawTimer() {
  const s = state.settings;
  if (!s) return;
  const t = s.timer, at = now();
  const done = timerDone(t, at);
  const left = timerLeft(t, at);
  $("t-time").textContent = !t ? "0:00" : done ? "time's up" : clockText(left);
  $("t-state").textContent = !t ? "pick a time" : done ? "done" : t.end != null ? "running" : "paused";
  const frac = !t || done ? 0 : Math.max(0, Math.min(1, left / t.total));
  timerBox.querySelector(".ring-arc").setAttribute("stroke-dashoffset", String(LEN * (1 - frac)));
  timerBox.classList.toggle("is-done", done);
  timerBox.classList.toggle("is-on", !!t && !done);
  tPause.hidden = !t || done;
  tPause.textContent = t && t.end == null ? "resume" : "pause";
  tStop.hidden = !t;
  tCtl.hidden = !t;
}
onSettings(drawTimer);

// ---- now: music ----
// What's playing (the public /api/now-playing) and play, pause and skip
// through /api/desk/player with the control key. The bar moves on its own
// between asks.
const musicBox = $("music");
musicBox.innerHTML =
  '<div class="art" id="m-art"></div>' +
  '<div class="music-info">' +
  '<p class="music-title" id="m-title">Asking Spotify…</p>' +
  '<p class="music-artist" id="m-artist"></p>' +
  '<div class="progress"><div class="bar"><i id="m-bar"></i></div><div class="times"><span id="m-at"></span><span id="m-len"></span></div></div>' +
  '<div class="player" id="m-ctl"></div>' +
  '<p class="say" id="m-say" aria-live="polite"></p></div>';
const SP_SAYS = {
  "needs permission": "Spotify needs a new sign-in that allows play and skip (bun run spotify, on your computer).",
  "no device": "Nothing to control: start something in Spotify first.",
  premium: "Play and skip need Spotify Premium.",
  "spotify said no": "Spotify said no to that.",
};
let track = null, trackAt = 0, spotifyOff = false;
const ctl = $("m-ctl");
const bPrev = btn(icon("prev"), "btn-round", () => spAct("previous"));
bPrev.setAttribute("aria-label", "previous song");
const bToggle = btn(icon("play"), "btn-round btn-main btn-play", () => spAct("toggle"));
const bNext = btn(icon("skip"), "btn-round", () => spAct("next"));
bNext.setAttribute("aria-label", "next song");
ctl.appendChild(bPrev);
ctl.appendChild(bToggle);
ctl.appendChild(bNext);
const mmss = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
};
function drawMusic() {
  const art = $("m-art");
  musicBox.classList.toggle("is-empty", !track);
  if (!track) {
    $("m-title").textContent = spotifyOff ? "Spotify isn't connected" : "Nothing playing";
    $("m-artist").textContent = spotifyOff ? "Run bun run spotify on your computer to connect it (docs/spotify.md)." : "Start something in Spotify and it shows here.";
    art.style.backgroundImage = "";
    art.innerHTML = icon("music");
  } else {
    $("m-title").textContent = track.title;
    $("m-artist").textContent = (track.artists || []).join(", ") + (track.album ? " · " + track.album : "");
    if (track.image) {
      art.innerHTML = "";
      art.style.backgroundImage = 'url("' + String(track.image).replace(/"/g, "") + '")';
    }
  }
  const playing = !!(track && track.playing);
  bToggle.innerHTML = icon(playing ? "pause" : "play");
  bToggle.setAttribute("aria-label", playing ? "pause" : "play");
  musicBox.classList.toggle("is-playing", playing);
  ctl.classList.toggle("is-off", spotifyOff || (track && track.canControl === false));
  tickMusic();
}
function tickMusic() {
  const len = track && track.duration_ms;
  if (!len) {
    $("m-bar").style.width = "0";
    $("m-at").textContent = "";
    $("m-len").textContent = "";
    return;
  }
  const at = Math.min(len, (track.progress_ms || 0) + (track.playing ? Date.now() - trackAt : 0));
  $("m-bar").style.width = (at / len) * 100 + "%";
  $("m-at").textContent = mmss(at);
  $("m-len").textContent = mmss(len);
  // the song has ended here: ask what's on now
  if (track.playing && at >= len && Date.now() - trackAt > 3000) loadSpotify();
}
function loadSpotify() {
  trackAt = Date.now(); // so an ended song asks once, not every second
  fetch(demo ? "demo.json" : "/api/now-playing", { cache: "no-store" })
    .then((res) => {
      spotifyOff = res.status === 503;
      return res.ok ? res.json() : null;
    })
    .then((d) => {
      if (demo) {
        d = d && d.nowPlaying;
        if (d && track && track.title === d.title) {
          d.playing = track.playing;
          d.progress_ms = track.progress_ms + (track.playing ? Date.now() - trackAt : 0);
        }
      }
      track = d && d.title ? d : null;
      trackAt = Date.now();
      drawMusic();
    })
    .catch(() => drawMusic());
}
function spAct(act) {
  if (act === "toggle") act = track && track.playing ? "pause" : "play";
  const sayEl = $("m-say");
  const done = () => {
    if (track && (act === "play" || act === "pause")) {
      track.progress_ms = Math.min(track.duration_ms || 0, (track.progress_ms || 0) + (track.playing ? Date.now() - trackAt : 0));
      trackAt = Date.now();
      track.playing = act === "play";
    }
    drawMusic();
  };
  if (demo) {
    sayEl.textContent = act === "next" || act === "previous" ? "The preview can't skip; the real remote will." : "";
    return done();
  }
  if (!key) return (sayEl.textContent = "No key.");
  sayEl.textContent = "";
  ctl.classList.add("is-busy");
  api("/api/desk/player", { method: "POST", json: { action: act } })
    .then(both)
    .then((r) => {
      if (r[0].status === 403) throw new Error("This key doesn't work.");
      if (!r[0].ok) throw new Error(SP_SAYS[r[1].error] || "Spotify didn't answer.");
      done();
      setTimeout(loadSpotify, 900);
    })
    .catch((err) => (sayEl.textContent = err.message))
    .then(() => ctl.classList.remove("is-busy"));
}

// ---- now: coming up ----
function drawSoon() {
  const ul = $("soon");
  ul.textContent = "";
  const list = sortedDates().filter((d) => daysTo(nextDay(d)) >= 0).slice(0, 5);
  if (!list.length) {
    const li = el("li", "soon-empty");
    li.textContent = "Nothing coming up. Add birthdays and trips under Dates.";
    ul.appendChild(li);
    return;
  }
  list.forEach((d) => {
    const n = daysTo(nextDay(d));
    const li = el("li", "soon-item");
    const ic = el("span", "date-icon kind-" + (kindIcon(d.kind) === "star" ? "event" : d.kind));
    ic.innerHTML = icon(kindIcon(d.kind));
    li.appendChild(ic);
    const t = el("div", "date-text");
    t.appendChild(el("b", "", d.title));
    const p = nextDay(d).split("-");
    t.appendChild(el("span", "", new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })));
    li.appendChild(t);
    li.appendChild(el("span", "when" + (n <= 7 ? " is-close" : ""), inText(n)));
    ul.appendChild(li);
  });
}
onDates(drawSoon);

// ---- start ----
buildLook($("look"));
placeCard($("look"));
buildQuick($("quick"));
let first = "now";
try {
  first = localStorage.getItem("marco-remote-tab") || "now";
} catch (e) {}
go(first, true);
greet();
say(demo ? "preview" : key ? "connecting" : "no key: open the remote from its link", key || demo ? "busy" : "error");
load();
loadDates();
loadSpotify();
loadWeather();
addEventListener("marco-weather", loadWeather); // a new place was set

// ---- light and dark ----
// The page's head picks one before the first paint; this button switches and
// remembers. With no choice saved, it follows the system.
const THEME = "marco-remote-theme";
const themeBtn = $("theme");
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  const dark = t === "dark";
  themeBtn.innerHTML = icon(dark ? "sun" : "moon");
  themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
  themeBtn.title = dark ? "light mode" : "dark mode";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#0c0d10" : "#faf9f6";
}
setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
themeBtn.addEventListener("click", () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(t);
  try {
    localStorage.setItem(THEME, t);
  } catch (e) {}
});
darkQuery.addEventListener("change", (e) => {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME);
  } catch (err) {}
  if (!saved) setTheme(e.matches ? "dark" : "light");
});
setInterval(load, 10 * 1000); // keeps up with changes made from another device
setInterval(loadSpotify, 15 * 1000);
setInterval(loadWeather, 15 * 60 * 1000);
setInterval(() => {
  drawTimer();
  tickMusic();
}, 1000);
setInterval(() => {
  greet();
  drawScreens();
}, 30 * 1000);
// come back to a tab after a while: catch up at once
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return checkBuild();
  load();
  loadSpotify();
});

// A tab left open across a release keeps the old page; it reloads onto the
// new build by itself, only while it's in the background (when it's left,
// and every 10 minutes after), so it never reloads under the pointer
const BUILD = typeof __DESK_BUILD__ === "string" ? __DESK_BUILD__ : "";
function checkBuild() {
  if (!BUILD || state.busy) return;
  fetch("/desk/version.json?t=" + Date.now(), { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      if (d && d.build && d.build !== BUILD && !state.busy && document.hidden) location.reload();
    })
    .catch(() => {});
}
setInterval(() => document.hidden && checkBuild(), 10 * 60 * 1000);
