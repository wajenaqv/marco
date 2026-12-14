// The remote's Dates and Share tabs: birthdays, anniversaries and trips
// (/api/desk/items), the guest Wi-Fi (/api/desk/wifi) and a Spotify Jam's
// invite link (/api/desk/jam), each with the control key.

import qrcode from "qrcode-generator";
import { demo, api, both, nudge, change, now, el, btn, icon, $ } from "./remote-core.js";
import { escapeWifi } from "./wifi.js";

// ---- dates ----
// A yearly one keeps only its month and day; a one-off keeps its date, and
// maybe an end for a trip
const KINDS = [
  ["birthday", "birthday"],
  ["anniversary", "anniversary"],
  ["event", "other"],
];
const KIND_ICON = { birthday: "cake", anniversary: "rings", event: "star" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let dates = []; // [{ id, title, kind, md, date, end }]
let editing = null, kind = "birthday", yearly = true, removing = null, demoId = 0;
const dateWaiters = [];
export const onDates = (fn) => dateWaiters.push(fn);

const two = (n) => (n < 10 ? "0" : "") + n;
const iso = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
const todayIso = () => iso(new Date());
// the next time it happens, as YYYY-MM-DD (a trip still on counts as today)
function nextOf(it) {
  const t = todayIso();
  if (it.md) {
    const y = new Date().getFullYear();
    return y + "-" + it.md >= t ? y + "-" + it.md : y + 1 + "-" + it.md;
  }
  if (it.date <= t && (it.end || it.date) >= t) return t;
  return it.date;
}
const isOver = (it) => !it.md && (it.end || it.date) < todayIso();
/** days from today to an ISO date */
export function daysTo(day) {
  const p = day.split("-");
  const a = new Date(+p[0], +p[1] - 1, +p[2]), b = new Date();
  b.setHours(0, 0, 0, 0);
  return Math.round((a - b) / 86400000);
}
export function inText(n) {
  return n === 0 ? "today" : n === 1 ? "tomorrow" : n < 0 ? "over" : n < 60 ? "in " + n + " days" : n < 365 ? "in " + Math.round(n / 30.4) + " months" : "in a year";
}
const dayText = (d) => {
  const p = d.split("-");
  return +p[2] + " " + MONTHS[+p[1] - 1] + " " + p[0];
};
function whenText(it) {
  if (it.md) return +it.md.slice(3) + " " + MONTHS[+it.md.slice(0, 2) - 1] + ", every year";
  return dayText(it.date) + (it.end ? " to " + dayText(it.end) : "");
}
/** the dates, soonest first, the ones that are over last */
export function sortedDates() {
  return dates
    .filter((d) => !isOver(d))
    .sort((a, b) => (nextOf(a) < nextOf(b) ? -1 : nextOf(a) > nextOf(b) ? 1 : a.title.localeCompare(b.title)))
    .concat(dates.filter(isOver).sort((a, b) => (a.date < b.date ? 1 : -1)));
}
export const nextDay = nextOf;
export const kindIcon = (k) => KIND_ICON[k] || "star";

function seg(box, list, on, pick) {
  box.textContent = "";
  list.forEach((o) => {
    const b = btn(o[1], on === o[0] ? "is-on" : "", () => pick(o[0]));
    b.setAttribute("aria-pressed", on === o[0] ? "true" : "false");
    box.appendChild(b);
  });
}
function drawForm() {
  seg($("date-kind"), KINDS, kind, (k) => {
    kind = k;
    if (editing == null) yearly = k !== "event";
    drawForm();
  });
  seg($("date-repeat"), [[true, "every year"], [false, "once"]], yearly, (v) => {
    yearly = v;
    drawForm();
  });
  $("date-end-field").hidden = yearly;
  $("date-save").textContent = editing == null ? "add date" : "save changes";
  $("date-cancel").hidden = editing == null;
  $("date-form-title").textContent = editing == null ? "Add a date" : "Edit date";
}
function resetForm() {
  editing = null;
  kind = "birthday";
  yearly = true;
  $("date-title").value = "";
  $("date-day").value = "";
  $("date-end").value = "";
  drawForm();
}
function editDate(it) {
  editing = it.id;
  kind = KIND_ICON[it.kind] ? it.kind : "event";
  yearly = !!it.md;
  $("date-title").value = it.title;
  $("date-day").value = it.md ? new Date().getFullYear() + "-" + it.md : it.date;
  $("date-end").value = it.end || "";
  $("date-say").textContent = "";
  drawForm();
  drawDates();
  $("date-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  $("date-title").focus({ preventScroll: true });
}
function drawDates() {
  const yearlyN = dates.filter((d) => d.md).length;
  $("dates-sub").textContent = dates.length
    ? dates.length + (dates.length === 1 ? " date" : " dates") + ", " + yearlyN + " every year. They show on the display's up next, and under the weather when they're close."
    : "Birthdays, anniversaries and trips. They show on the display's up next, and under the weather when they're close.";
  const ul = $("date-list");
  ul.textContent = "";
  if (!dates.length) {
    const li = el("li", "dates-empty");
    li.innerHTML = icon("dates") + "<p>No dates yet. Add the first one beside this list.</p>";
    ul.appendChild(li);
  }
  sortedDates().forEach((it) => {
    const li = el("li", "date" + (editing === it.id ? " is-editing" : "") + (isOver(it) ? " is-over" : ""));
    const badge = el("span", "date-icon kind-" + (KIND_ICON[it.kind] ? it.kind : "event"));
    badge.innerHTML = icon(kindIcon(it.kind));
    li.appendChild(badge);
    const text = el("div", "date-text");
    text.appendChild(el("b", "", it.title));
    text.appendChild(el("span", "", whenText(it)));
    li.appendChild(text);
    const n = isOver(it) ? -1 : daysTo(nextOf(it));
    li.appendChild(el("span", "when" + (n >= 0 && n <= 7 ? " is-close" : ""), inText(n)));
    const acts = el("div", "date-acts");
    const ed = btn(icon("edit"), "btn-icon", () => editDate(it));
    ed.setAttribute("aria-label", "edit " + it.title);
    acts.appendChild(ed);
    const del = btn(removing === it.id ? "sure?" : icon("bin"), "btn-icon" + (removing === it.id ? " is-on is-wide" : ""), () => {
      if (removing !== it.id) {
        removing = it.id;
        return drawDates();
      }
      removing = null;
      sendDate("DELETE", null, it.id);
    });
    del.setAttribute("aria-label", removing === it.id ? "yes, remove " + it.title : "remove " + it.title);
    acts.appendChild(del);
    li.appendChild(acts);
    ul.appendChild(li);
  });
  dateWaiters.forEach((fn) => fn(dates));
}
function gotDates(list) {
  dates = list || [];
  drawDates();
}
export function loadDates() {
  if (demo) {
    return fetch("demo.json")
      .then((r) => r.json())
      .then((d) => gotDates((d.items || []).map((x) => Object.assign({ id: "demo" + ++demoId }, x))))
      .catch(() => gotDates([]));
  }
  api("/api/desk/items")
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => d && gotDates(d.items))
    .catch(() => {});
}
function sendDate(method, body, id) {
  const sayEl = $("date-say");
  if (demo) {
    if (method === "DELETE") dates = dates.filter((d) => d.id !== id);
    else if (body.id) dates = dates.map((d) => (d.id === body.id ? Object.assign({ id: d.id }, body) : d));
    else dates.push(Object.assign({}, body, { id: "demo" + ++demoId }));
    if (method !== "DELETE") resetForm();
    sayEl.textContent = method === "DELETE" ? "Removed." : "Saved (in this preview it stays on this page).";
    return drawDates();
  }
  sayEl.textContent = "Saving…";
  busy("date-form", true);
  api("/api/desk/items" + (method === "DELETE" ? "?id=" + id : ""), { method: method, json: body || undefined })
    .then(both)
    .then((r) => {
      if (r[0].status === 403) throw new Error("This key can't change the dates.");
      if (!r[0].ok) throw new Error(r[1].error || "Couldn't save (" + r[0].status + ").");
      if (method !== "DELETE") resetForm();
      gotDates(r[1].items);
      sayEl.textContent = method === "DELETE" ? "Removed." : "Saved: on the display within a few seconds.";
      nudge(); // a new state, so the display asks for the dates again
    })
    .catch((err) => (sayEl.textContent = err instanceof TypeError ? "Couldn't reach the server: check the connection and try again." : err.message))
    .then(() => busy("date-form", false));
}
$("date-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const sayEl = $("date-say");
  const title = $("date-title").value.trim();
  const day = $("date-day").value, end = $("date-end").value;
  if (!title) return (sayEl.textContent = "Give it a name.");
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return (sayEl.textContent = "Pick a date.");
  const body = { title: title, kind: kind };
  if (editing != null) body.id = editing;
  if (yearly) body.md = day.slice(5);
  else {
    body.date = day;
    if (end) {
      if (end < day) return (sayEl.textContent = "The last day must be on or after the first.");
      body.end = end;
    }
  }
  sendDate("POST", body);
});
$("date-cancel").addEventListener("click", () => {
  resetForm();
  $("date-say").textContent = "";
  drawDates();
});
drawForm();

/** disable a form's buttons while it saves, so a second tap can't send twice */
function busy(form, on) {
  Array.prototype.forEach.call($(form).querySelectorAll("button"), (b) => (b.disabled = on));
}

// ---- QR codes, drawn here as a preview ----
function drawQr(box, text, label) {
  box.textContent = "";
  box.classList.toggle("is-empty", !text);
  if (!text) {
    const p = el("div", "qr-empty");
    p.innerHTML = icon("share") + "<span>" + label + "</span>";
    box.appendChild(p);
    return;
  }
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), q = 2, cell = 8;
  const size = (n + q * 2) * cell;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.setAttribute("role", "img");
  c.setAttribute("aria-label", "QR code");
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#1f2358";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x)) continue;
      const px = (x + q) * cell, py = (y + q) * cell;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px + 0.6, py + 0.6, cell - 1.2, cell - 1.2, 2.2);
      else ctx.rect(px + 0.6, py + 0.6, cell - 1.2, cell - 1.2);
      ctx.fill();
    }
  box.appendChild(c);
  if (label) box.appendChild(el("span", "qr-label", label));
}

// ---- wifi ----
// The server never sends the password back: an empty password keeps the saved one
let wifiSaved = null; // { ssid, sec, hasPass } or null
let wifiSec = "password";
const SECS = [["password", "password"], ["open", "no password"]];
function drawWifi() {
  const open = wifiSec === "open";
  $("wifi-note").textContent = wifiSaved
    ? "Saved: " + wifiSaved.ssid + (wifiSaved.sec === "open" ? " (no password)." : ". Leave the password empty to keep the saved one.") + (demo ? " In this preview nothing leaves this page." : "")
    : "Not set yet. Once it's saved, the display's Wi-Fi screen shows a code guests scan to join.";
  $("wifi-pass-field").hidden = open;
  seg($("wifi-sec"), SECS, wifiSec, (v) => {
    wifiSec = v;
    drawWifi();
  });
  drawWifiQr();
}
// the code is drawn from what's typed: the saved password never comes back here
function drawWifiQr() {
  const ssid = $("wifi-ssid").value, pass = $("wifi-pass").value;
  const ready = ssid && (wifiSec === "open" || pass.length >= 8);
  const text = ready ? (wifiSec === "open" ? "WIFI:T:nopass;S:" + escapeWifi(ssid) + ";;" : "WIFI:T:WPA;S:" + escapeWifi(ssid) + ";P:" + escapeWifi(pass) + ";;") : "";
  drawQr($("wifi-qr"), text, text ? "preview of " + ssid : wifiSaved ? "saved; type the password to preview its code" : "type the network to preview its code");
}
function gotWifi(w) {
  const sec = w && w.sec === "open" ? "open" : "password";
  wifiSaved = w && w.ssid ? { ssid: w.ssid, sec: sec, hasPass: sec !== "open" } : null;
  if (wifiSaved) {
    if (!$("wifi-ssid").value) $("wifi-ssid").value = wifiSaved.ssid;
    wifiSec = wifiSaved.sec;
  }
  drawWifi();
}
export function loadWifi() {
  if (demo) {
    let w = null;
    try {
      w = JSON.parse(localStorage.getItem("desk-demo-wifi") || "null");
    } catch (e) {}
    return gotWifi(w);
  }
  api("/api/desk/wifi")
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => gotWifi(d && d.wifi))
    .catch(() => drawWifi());
}
function sendWifi(method, body) {
  const sayEl = $("wifi-say");
  const done = (w) => {
    $("wifi-pass").value = "";
    if (method === "DELETE") $("wifi-ssid").value = "";
    gotWifi(w);
    sayEl.textContent = method === "DELETE" ? "Forgotten." : "Saved: the display's Wi-Fi screen shows its code.";
  };
  if (demo) {
    const w = method === "DELETE" ? null : { ssid: body.ssid, sec: body.sec };
    try {
      localStorage.setItem("desk-demo-wifi", JSON.stringify(w));
    } catch (e) {}
    return done(w);
  }
  sayEl.textContent = "Saving…";
  busy("wifi-form", true);
  api("/api/desk/wifi", { method: method, json: body || undefined })
    .then(both)
    .then((r) => {
      if (r[0].status === 403) throw new Error("This key can't change the Wi-Fi.");
      if (!r[0].ok) throw new Error(r[1].error || "Couldn't save (" + r[0].status + ").");
      done(r[1].wifi);
      nudge();
    })
    .catch((err) => (sayEl.textContent = err instanceof TypeError ? "Couldn't reach the server: check the connection and try again." : err.message))
    .then(() => busy("wifi-form", false));
}
$("wifi-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const sayEl = $("wifi-say");
  const ssid = $("wifi-ssid").value, pass = $("wifi-pass").value;
  if (!ssid) return (sayEl.textContent = "Type the network name.");
  if (wifiSec === "open") return sendWifi("POST", { ssid: ssid, pass: "", sec: "open" });
  if (pass && (pass.length < 8 || pass.length > 63)) return (sayEl.textContent = "A Wi-Fi password is 8 to 63 characters.");
  if (!pass && !(wifiSaved && wifiSaved.hasPass)) return (sayEl.textContent = "Type the password.");
  sendWifi("POST", { ssid: ssid, pass: pass, sec: wifiSec });
});
$("wifi-ssid").addEventListener("input", drawWifiQr);
$("wifi-pass").addEventListener("input", drawWifiQr);
// forgetting loses the saved password, so it asks once first
let forgetAt = 0;
$("wifi-forget").addEventListener("click", () => {
  const b = $("wifi-forget");
  if (Date.now() - forgetAt > 4000) {
    forgetAt = Date.now();
    b.textContent = "yes, forget the wi-fi";
    b.classList.add("is-on");
    setTimeout(() => {
      b.textContent = "forget it";
      b.classList.remove("is-on");
    }, 4000);
    return;
  }
  forgetAt = 0;
  b.textContent = "forget it";
  b.classList.remove("is-on");
  sendWifi("DELETE");
});

// ---- spotify jam ----
// Only Spotify's own links are taken; it lapses after 6 hours
const JAM_FOR = 6 * 60 * 60 * 1000;
const JAM_OK = /^https:\/\/(open\.spotify\.com|spotify\.link)\/\S+$/;
function gotJam(j) {
  const on = j && j.link && (!j.until || Date.now() < j.until) ? j : null;
  $("jam-note").textContent = on
    ? "On the display's Wi-Fi screen until " + new Date(on.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ", then it goes by itself."
    : "No Jam on now. Start one in Spotify on your phone, tap Share, copy the link and paste it here.";
  drawQr($("jam-qr"), on ? on.link : "", on ? "scan to join the jam" : "no jam on now");
}
export function loadJam() {
  if (demo) {
    let j = null;
    try {
      j = JSON.parse(localStorage.getItem("desk-demo-jam") || "null");
    } catch (e) {}
    return gotJam(j);
  }
  api("/api/desk/jam")
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => gotJam(d && d.jam))
    .catch(() => gotJam(null));
}
function sendJam(method, link) {
  const sayEl = $("jam-say");
  if (demo) {
    const j = method === "DELETE" ? null : { link: link, at: Date.now(), until: Date.now() + JAM_FOR };
    try {
      localStorage.setItem("desk-demo-jam", JSON.stringify(j));
    } catch (e) {}
    $("jam-link").value = "";
    sayEl.textContent = method === "DELETE" ? "Cleared." : "Sent to the preview display.";
    gotJam(j);
    return nudge();
  }
  sayEl.textContent = "Saving…";
  busy("jam-form", true);
  api("/api/desk/jam", { method: method, json: link ? { link: link } : undefined })
    .then(both)
    .then((r) => {
      if (r[0].status === 403) throw new Error("This key can't change the Jam.");
      if (!r[0].ok) throw new Error(r[1].error || "Couldn't save (" + r[0].status + ").");
      $("jam-link").value = "";
      gotJam(r[1].jam);
      sayEl.textContent = method === "DELETE" ? "Cleared." : "On the display's Wi-Fi screen.";
      nudge();
    })
    .catch((err) => (sayEl.textContent = err instanceof TypeError ? "Couldn't reach the server: check the connection and try again." : err.message))
    .then(() => busy("jam-form", false));
}
$("jam-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const link = $("jam-link").value.trim();
  if (!JAM_OK.test(link)) return ($("jam-say").textContent = "Paste a Spotify Jam link (open.spotify.com or spotify.link).");
  sendJam("POST", link);
});
$("jam-clear").addEventListener("click", () => sendJam("DELETE"));

// "show on display" buttons on the Share cards
Array.prototype.forEach.call(document.querySelectorAll("[data-show]"), (b) =>
  b.addEventListener("click", () => {
    const v = b.getAttribute("data-show");
    change((x) => {
      x.view = v;
      x.viewAt = now();
    });
    b.classList.add("is-sent");
    setTimeout(() => b.classList.remove("is-sent"), 1600);
  }),
);
