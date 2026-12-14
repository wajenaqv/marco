// The remote's core: the key, the settings it holds, and how changes reach
// the display. Every other remote-*.js module builds on this.
//
// The control key comes after the # in the link (#key=...), so it isn't sent
// in any request line or log, and it isn't kept in this browser.
// ?demo (or window.DESK_DEMO) saves to this browser's localStorage instead,
// where the display page in demo mode reads it.

import { clean, changedFrom } from "./shared.js";

const params = new URLSearchParams(location.search);
export const demo = params.has("demo") || !!window.DESK_DEMO;
export const key = decodeURIComponent((location.hash.match(/key=([^&]+)/) || [])[1] || params.get("key") || "");

export const state = { settings: null, rev: 0, offset: 0, busy: false };
/** The server's clock: timers and "show this screen" use it, not this device's */
export const now = () => Date.now() + state.offset;

// ---- status, shown in the header ----
let statusView = () => {};
export const setStatusView = (fn) => (statusView = fn);
/** kind: "ok", "busy" or "error" */
export function say(text, kind) {
  statusView(text, kind || "ok");
}

// ---- listeners: drawn again whenever the settings change ----
const listeners = [];
export const onSettings = (fn) => listeners.push(fn);
function emit() {
  listeners.forEach((fn) => {
    try {
      fn(state.settings);
    } catch (e) {
      console.error(e);
    }
  });
}

/** fetch with the key; JSON bodies are sent as JSON */
export function api(path, opts) {
  const o = Object.assign({ cache: "no-store" }, opts || {});
  o.headers = Object.assign({ "x-desk-key": key }, o.headers || {});
  if (o.json !== undefined) {
    o.body = JSON.stringify(o.json);
    o.headers["content-type"] = "application/json";
    delete o.json;
  }
  return fetch(path, o);
}
/** [response, body] with an empty body when it isn't JSON */
export const both = (res) => res.json().then((d) => [res, d || {}], () => [res, {}]);

function got(data, sent) {
  if (!data) return;
  if (data.now && sent) state.offset = data.now - (sent + Date.now()) / 2;
  state.rev = data.rev || 0;
  state.settings = clean(data.settings);
  emit();
}

const DEMO_STATE = "desk-demo-state";
export function load() {
  if (state.busy) return;
  if (demo) {
    let d = null;
    try {
      d = JSON.parse(localStorage.getItem(DEMO_STATE) || "null");
    } catch (e) {}
    got(d || { settings: null, rev: 0 });
    return say("preview: nothing leaves this browser");
  }
  if (!key) return say("no key: open the remote from its link", "error");
  const sent = Date.now();
  api("/api/desk/state")
    .then((res) => {
      if (res.status === 403) throw new Error("this key doesn't work");
      if (!res.ok) throw new Error("can't load (" + res.status + "): retrying");
      return res.json();
    })
    .then((data) => {
      got(data, sent);
      say("connected");
    })
    .catch((err) => say(err instanceof TypeError ? "offline: retrying every 10 s" : err.message, "error"));
}

/** Change the settings: fn edits a copy; only what differs is sent, so this
    page can't put back an old copy of a setting another remote changed */
export function change(fn) {
  if (!state.settings) return;
  const before = JSON.parse(JSON.stringify(state.settings));
  fn(state.settings);
  state.settings = clean(state.settings);
  const patch = changedFrom(before, state.settings);
  emit();
  if (demo) {
    state.rev += 1;
    try {
      localStorage.setItem(DEMO_STATE, JSON.stringify({ settings: state.settings, rev: state.rev }));
      say("sent to the preview display");
    } catch (e) {
      say("this browser won't let the preview save", "error");
    }
    return;
  }
  state.busy = true;
  say("sending", "busy");
  const sent = Date.now();
  api("/api/desk/state", { method: "POST", json: { patch: patch } })
    .then((res) => {
      if (res.status === 403) throw new Error("this key can't change the display");
      if (res.status === 409) {
        // the server wants patches from a newer build of this page
        location.reload();
        throw new Error("updating this page");
      }
      if (!res.ok) throw new Error("not saved (" + res.status + "): try again");
      return res.json();
    })
    .then((data) => {
      state.busy = false;
      got(data, sent);
      say("saved");
    })
    .catch((err) => {
      state.busy = false;
      say(err instanceof TypeError ? "not saved: offline? try again" : err.message, "error");
    });
}
/** A new state with nothing changed, so the display fetches photos, dates,
    Wi-Fi or the Jam again */
export const nudge = () => change(() => {});

// ---- small DOM helpers ----
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
export function btn(label, cls, act) {
  const b = el("button", "btn" + (cls ? " " + cls : ""));
  b.type = "button";
  if (label instanceof Node) b.appendChild(label);
  else b.innerHTML = label;
  if (act) b.addEventListener("click", act);
  return b;
}
export const $ = (id) => document.getElementById(id);

// ---- icons: 24px line drawings in the pen style of the brand illustration ----
const P = {
  home: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10 19v-5h4v5"/>',
  next: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><circle cx="12" cy="14.5" r="1.4"/>',
  photos: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="m4 17 5-5 4 4 2.5-2.5L20 18"/><circle cx="15.5" cy="9.5" r="1.6"/>',
  music: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.5" r="2.3"/><circle cx="16.8" cy="15.5" r="2.3"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M10 3.5h4M18 7l1.4-1.4"/>',
  wifi: '<path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.6a7.6 7.6 0 0 1 11 0M9.4 15.6a3.4 3.4 0 0 1 5.2 0"/><circle cx="12" cy="18.6" r="1"/>',
  look: '<path d="M5 20V10a7 7 0 0 1 14 0v10z"/><path d="M12 3v17M5 13h14"/>',
  share: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>',
  dates: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M8 13.5h2M11 13.5h2M14 13.5h2M8 16.5h2M11 16.5h2"/>',
  now: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  reload: '<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4.5V8h-3.5"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor" stroke="none"/>',
  prev: '<path d="M18 6v12l-8.5-6z" fill="currentColor" stroke="none"/><path d="M7 6v12" stroke-width="2.2"/>',
  skip: '<path d="M6 6v12l8.5-6z" fill="currentColor" stroke="none"/><path d="M17 6v12" stroke-width="2.2"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  check: '<path d="m5.5 12.5 4 4 9-9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  crop: '<path d="M6.5 3v14.5H21M3 6.5h14.5V21"/>',
  bin: '<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13"/>',
  edit: '<path d="M5 19h3.5L19 8.5 15.5 5 5 15.5z"/><path d="m13.5 7 3.5 3.5"/>',
  cake: '<path d="M5 20v-7h14v7M4 20h16"/><path d="M5 15.5c2 1.3 3.5 1.3 4.7 0 1.3 1.3 3.3 1.3 4.6 0 1.3 1.3 3 1.3 4.7 0"/><path d="M12 13V9.5"/><path d="M12 8c-1.2-1-.7-2.6 0-3.5.7.9 1.2 2.5 0 3.5z"/>',
  rings: '<circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/><path d="m10 6.5 2-2.5 2 2.5"/>',
  star: '<path d="m12 4 2.3 5 5.2.5-3.9 3.6 1.1 5.3L12 15.7l-4.7 2.7 1.1-5.3-3.9-3.6 5.2-.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .6-8A5.5 5.5 0 0 0 7 10.5 3.8 3.8 0 0 0 7 18z"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 .6-8A5.5 5.5 0 0 0 7 7.5 3.8 3.8 0 0 0 7 15z"/><path d="m9 18-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>',
  snow: '<path d="M7 14h10a4 4 0 0 0 .6-8A5.5 5.5 0 0 0 7 6.5 3.8 3.8 0 0 0 7 14z"/><path d="M9 18h.01M12 20h.01M15 18h.01"/>',
  storm: '<path d="M7 14h10a4 4 0 0 0 .6-8A5.5 5.5 0 0 0 7 6.5 3.8 3.8 0 0 0 7 14z"/><path d="m12.5 15-2 3.5h3l-2 3.5"/>',
  fog: '<path d="M4 9h16M6 13h12M4 17h16"/>',
  upload: '<path d="M12 16V4.5M7.5 9 12 4.5 16.5 9"/><path d="M5 15v4.5h14V15"/>',
  rotate: '<path d="M5 12a7 7 0 0 1 12-4.9L19 9"/><path d="M19 4.5V9h-4.5"/><path d="M19 12a7 7 0 0 1-12 4.9L5 15"/><path d="M5 19.5V15h4.5"/>',
  landscape: '<rect x="3" y="6.5" width="18" height="11" rx="2"/>',
  portrait: '<rect x="6.5" y="3" width="11" height="18" rx="2"/>',
  auto: '<rect x="7" y="4.5" width="10" height="15" rx="2" opacity=".55"/><rect x="4.5" y="7" width="15" height="10" rx="2"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  locate: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
};
export function icon(name, cls) {
  return '<svg class="ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (P[name] || "") + "</svg>";
}
