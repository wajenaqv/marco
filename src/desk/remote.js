// The remote for the iPad desk display (desk/remote.html): the same settings
// and timer as on the iPad, saved to /api/desk/state with the control key,
// where the iPad picks them up within about 5 seconds. Runs on a PC browser.
//
// The control key comes after the # in the link (#key=...), so it isn't sent
// in any request line or log, and it isn't kept on the PC.
// ?demo (or window.DESK_DEMO, in the preview) saves to this browser's
// localStorage instead, where the preview's iPad page reads it.

import "./desk.css";
import "./marco.css";
import { VIEWS, changedFrom, clean, drawSettings, drawTimer, timerDone, PHOTO_LIMIT, PHOTO_MAX, PHOTO_SIZE } from "./shared.js";

const params = new URLSearchParams(location.search);
const demo = params.has("demo") || !!window.DESK_DEMO;
const key = decodeURIComponent((location.hash.match(/key=([^&]+)/) || [])[1] || params.get("key") || "");
const statusEl = document.getElementById("status");
const timerBox = document.getElementById("timerbox");
const setBox = document.getElementById("setbox");
const viewBox = document.getElementById("viewbox");
if (demo) document.getElementById("ipad-link").style.display = "";

let settings = null; // null until loaded
let rev = 0;
let offset = 0; // the server's clock minus this one's
let busy = false;
const now = () => Date.now() + offset;

function say(text) {
  statusEl.textContent = text;
}

function draw() {
  if (!settings) return;
  timerKind = "";
  drawTimerNow();
  drawSettings(setBox, settings, change);
  drawViews();
  shapePhotos();
}

// put a screen on the iPad now. Every press is new (viewAt), so picking the
// same screen again brings it back after the iPad has gone back by itself
function drawViews() {
  viewBox.textContent = "";
  const seg = document.createElement("div");
  seg.className = "desk-seg";
  VIEWS.forEach((v) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "desk-choice";
    b.textContent = v.name;
    b.addEventListener("click", () =>
      change((x) => {
        x.view = v.id;
        x.viewAt = now();
      }),
    );
    seg.appendChild(b);
  });
  viewBox.appendChild(seg);
  // reload the iPad's page: an action, so a plain button that says "sent" for a moment
  const r = document.createElement("button");
  r.type = "button";
  r.className = "desk-choice set-reload" + (Date.now() - reloadSent < 2500 ? " is-sent" : "");
  r.textContent = Date.now() - reloadSent < 2500 ? "sent ✓" : "reload the display";
  r.addEventListener("click", () => {
    reloadSent = Date.now();
    change((x) => (x.reloadAt = now()));
    say("the display reloads within a few seconds");
    setTimeout(() => drawViews(), 2600);
  });
  viewBox.appendChild(r);
}
let reloadSent = 0;

// the timer's buttons stay put between changes; only the time left ticks
let timerBig = null, timerKind = "";
function drawTimerNow() {
  const t = settings.timer, at = now();
  const kind = !t ? "off" : timerDone(t, at) ? "done" : t.end != null ? "running" : "paused";
  if (timerBig && kind === timerKind) {
    if (kind === "running") timerBig.textContent = drawTimer.text(t, at);
    return;
  }
  timerKind = kind;
  timerBig = drawTimer(timerBox, settings, now, change);
}

function got(data, sent) {
  if (!data) return;
  if (data.now && sent) offset = data.now - (sent + Date.now()) / 2;
  rev = data.rev || 0;
  settings = clean(data.settings);
  draw();
}

function load() {
  if (busy) return;
  if (demo) {
    try {
      got(JSON.parse(localStorage.getItem("desk-demo-state") || "null") || { settings: null, rev: 0 });
    } catch (e) {
      got({ settings: null, rev: 0 });
    }
    return say("preview: changes go to the display page in this browser");
  }
  if (!key) return say("no key: open this page from the link with the key in it");
  const sent = Date.now();
  fetch("/api/desk/state", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => {
      if (res.status === 403) throw new Error("this key doesn't work");
      if (!res.ok) throw new Error("couldn't load (" + res.status + ")");
      return res.json();
    })
    .then((data) => got(data, sent))
    .catch((err) => say(err.message));
}

function change(fn) {
  if (!settings) return;
  const before = JSON.parse(JSON.stringify(settings));
  fn(settings);
  settings = clean(settings);
  const patch = changedFrom(before, settings);
  draw();
  if (demo) {
    rev += 1;
    try {
      localStorage.setItem("desk-demo-state", JSON.stringify({ settings: settings, rev: rev }));
      say("sent to the display page");
    } catch (e) {
      say("this browser won't let the preview save");
    }
    return;
  }
  busy = true;
  say("sending...");
  const sent = Date.now();
  fetch("/api/desk/state", {
    method: "POST",
    cache: "no-store",
    headers: { "x-desk-key": key, "content-type": "application/json" },
    // only what changed here, so this page can't put back an old copy
    body: JSON.stringify({ patch: patch }),
  })
    .then((res) => {
      if (res.status === 403) throw new Error("this key can't change the display");
      if (res.status === 409) {
        // the server wants patches from a newer build of this page
        location.reload();
        throw new Error("updating this page...");
      }
      if (!res.ok) throw new Error("couldn't send (" + res.status + ")");
      return res.json();
    })
    .then((data) => {
      got(data, sent);
      say("sent: the display shows it within 5 seconds");
    })
    .catch((err) => say(err.message))
    .then(() => (busy = false));
}

// ---- photos ----
// Each photo is made to fit the iPad's screen (2048 x 1536, either way round)
// and saved as a JPEG under PHOTO_MAX, here in the browser, before it's sent,
// so the full-size original never leaves the PC. The server keeps at most
// PHOTO_LIMIT of them, which keeps the storage inside the free plan.
const noteEl = document.getElementById("photo-note");
const photoSay = document.getElementById("photo-say");
const thumbs = document.getElementById("thumbs");
const input = document.getElementById("photo-input");
const meter = document.getElementById("photo-meter");
let photoList = []; // [{ id, w, h, fx, fy, fz }] or, in the preview, [{ id, url }]
let thumbUrls = {}; // id -> a blob url, so each thumbnail is fetched once
let demoId = 0;

function sayPhotos(text) {
  photoSay.textContent = text || "";
}

// The previews are cut as the iPad will cut them: the shape of its screen, or
// of the frame's cutout when "fit to frame" is on, turned by the orientation
// setting. In the frame every photo fills the cutout, leaning up (50% 30%)
// unless it has its own focus; outside it, landscape photos fill the screen
// and portrait ones show whole. Dragging a preview moves its focus, which is
// saved with the photo and used by the iPad. The clock's place is marked
// faintly on each.
const IPAD = [1024, 768]; // the iPad Air's screen in CSS pixels, landscape
const MM = 132 / 25.4; // CSS pixels per millimetre on it
function photoShape() {
  if (!settings) return { w: 4, h: 3, framed: false };
  const portrait = settings.orient === "portrait";
  const W = portrait ? IPAD[1] : IPAD[0], H = portrait ? IPAD[0] : IPAD[1];
  if (!settings.frame) return { w: W, h: H, framed: false };
  const px = (mm, of) => Math.min(mm * MM, of * 0.2);
  return { w: W - px(settings.fL, W) - px(settings.fR, W), h: H - px(settings.fT, H) - px(settings.fB, H), framed: true };
}
let shapeKey = "";
function shapePhotos() {
  const sh = photoShape();
  const pos = settings && settings.big ? "c" : (settings && settings.clockPos) || "bl";
  const sig = sh.w.toFixed(1) + "|" + sh.h.toFixed(1) + "|" + sh.framed + "|" + pos;
  if (sig === shapeKey) return;
  shapeKey = sig;
  thumbs.style.setProperty("--pic-ratio", (sh.h / sh.w) * 100 + "%");
  thumbs.className = "desk-pics clock-" + pos + (sh.framed ? " is-framed" : "");
  photoList.forEach(placePhoto);
}
const tallOf = (p) => (p.h && p.w ? p.h > p.w : false);
const hasCrop = (p) => p.fx != null && p.fy != null;
// how a photo sits in a box, as on the iPad: its own crop (where it leans,
// how far in) if it has one; else in the frame it fills the cutout leaning
// up, and outside it portrait photos show whole
function fitPhoto(img, p, c) {
  const framed = photoShape().framed;
  const crop = c || (hasCrop(p) ? { fx: p.fx, fy: p.fy, fz: p.fz || 1 } : null);
  const whole = !crop && !framed && tallOf(p);
  const at = crop ? crop.fx + "% " + crop.fy + "%" : whole ? "50% 50%" : framed ? "50% 30%" : "50% 50%";
  img.style.objectFit = whole ? "contain" : "cover";
  img.style.objectPosition = at;
  img.style.transformOrigin = crop ? at : "";
  img.style.transform = crop && crop.fz > 1 ? "scale(" + crop.fz + ")" : "";
}
function placePhoto(p) {
  if (p.img) fitPhoto(p.img, p);
}
function saveCrop(p, c) {
  p.fx = c ? c.fx : null;
  p.fy = c ? c.fy : null;
  p.fz = c ? c.fz : null;
  placePhoto(p);
  if (demo) return;
  sayPhotos("saving the crop...");
  fetch("/api/desk/photo?id=" + p.id, {
    method: "POST",
    headers: { "x-desk-key": key, "content-type": "application/json" },
    body: JSON.stringify({ fx: p.fx, fy: p.fy, fz: p.fz }),
  })
    .then((res) => {
      if (!res.ok) throw new Error("couldn't save the crop (" + res.status + ")");
      sayPhotos(c ? "crop saved: the display uses it the next time this photo shows" : "crop reset");
      change(() => {}); // a new state, so the iPad asks for the photos again
    })
    .catch((err) => sayPhotos(err.message));
}

// ---- the crop editor ----
// A big copy of the iPad's view of one photo (the cutout's shape, the clock's
// place marked): drag to move it, zoom with the slider, the mouse wheel or two
// fingers, then save. The crop is the point it leans to (fx, fy, 0-100 across
// and down) and its zoom (fz, 1-4); the iPad draws it with the same CSS
const ed = {};
function buildEditor() {
  if (ed.wrap) return;
  const make = (tag, cls, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  ed.wrap = make("div", "desk-crop", document.body);
  ed.wrap.style.display = "none";
  const panel = make("div", "desk-crop-panel desk-glass", ed.wrap);
  make("h2", "desk-card-title", panel).textContent = "edit crop";
  make("p", "desk-photo-note", panel).textContent = "Drag to move the photo, zoom with the slider, the mouse wheel or two fingers. This is what the display shows.";
  ed.box = make("div", "desk-pic-box desk-crop-box can-move", panel);
  ed.img = make("img", "", ed.box);
  ed.img.alt = "";
  ed.img.draggable = false;
  const clock = make("div", "desk-pic-clock", ed.box);
  clock.innerHTML = "<b>12:45</b><span>Sunday 13</span>";
  const zoomRow = make("label", "desk-field desk-crop-zoom", panel);
  zoomRow.appendChild(document.createTextNode("zoom"));
  ed.zoom = make("input", "", zoomRow);
  ed.zoom.type = "range";
  ed.zoom.min = "1";
  ed.zoom.max = "4";
  ed.zoom.step = "0.01";
  ed.zoom.addEventListener("input", () => {
    ed.c.fz = +ed.zoom.value;
    drawEditor();
  });
  const row = make("div", "desk-crop-row", panel);
  const btn = (label, on, act) => {
    const b = make("button", "desk-choice" + (on ? " is-on" : ""), row);
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", act);
  };
  btn("save", true, () => {
    const p = ed.p;
    closeEditor();
    saveCrop(p, { fx: ed.c.fx, fy: ed.c.fy, fz: ed.c.fz });
  });
  btn("reset", false, () => {
    const p = ed.p;
    closeEditor();
    saveCrop(p, null);
  });
  btn("cancel", false, closeEditor);
  ed.wrap.addEventListener("click", (e) => e.target === ed.wrap && closeEditor());
  addEventListener("keydown", (e) => e.key === "Escape" && ed.p && closeEditor());

  // drag with one pointer, pinch with two
  const pts = {};
  let drag = null;
  const startDrag = () => {
    const ids = Object.keys(pts);
    if (ids.length === 1) {
      const q = pts[ids[0]];
      drag = { x: q.x, y: q.y, fx: ed.c.fx, fy: ed.c.fy };
    } else if (ids.length === 2) {
      const a = pts[ids[0]], b = pts[ids[1]];
      drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y) || 1, fz: ed.c.fz };
    } else drag = null;
  };
  ed.box.addEventListener("pointerdown", (e) => {
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    ed.box.setPointerCapture(e.pointerId);
    startDrag();
    e.preventDefault();
  });
  ed.box.addEventListener("pointermove", (e) => {
    if (!pts[e.pointerId] || !drag) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    const ids = Object.keys(pts);
    if (drag.pinch && ids.length === 2) {
      const a = pts[ids[0]], b = pts[ids[1]];
      ed.c.fz = clampZ((drag.fz * Math.hypot(a.x - b.x, a.y - b.y)) / drag.pinch);
    } else if (!drag.pinch) {
      // the photo follows the pointer. With object-position p% and the same
      // point as the scale's origin, the photo's left edge sits at
      // -p/100 * (z * (ox + bw) - bw), so a move of dx px is this change in p
      const m = editorSpan();
      const q = pts[ids[0]];
      if (m.x > 0.5) ed.c.fx = clampP(drag.fx - ((q.x - drag.x) * 100) / m.x);
      if (m.y > 0.5) ed.c.fy = clampP(drag.fy - ((q.y - drag.y) * 100) / m.y);
    }
    drawEditor();
  });
  const up = (e) => {
    delete pts[e.pointerId];
    startDrag();
  };
  ed.box.addEventListener("pointerup", up);
  ed.box.addEventListener("pointercancel", up);
  ed.box.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      ed.c.fz = clampZ(ed.c.fz * Math.exp(-e.deltaY * 0.0015));
      drawEditor();
    },
    { passive: false }
  );
}
const clampP = (v) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
const clampZ = (v) => Math.round(Math.max(1, Math.min(4, v)) * 100) / 100;
// how far the crop point moves the photo, in px for 100%, across and down
function editorSpan() {
  const bw = ed.box.clientWidth, bh = ed.box.clientHeight;
  const nw = ed.img.naturalWidth || 1, nh = ed.img.naturalHeight || 1;
  const k = Math.max(bw / nw, bh / nh), z = ed.c.fz;
  return { x: z * nw * k - bw, y: z * nh * k - bh };
}
function drawEditor() {
  ed.zoom.value = String(ed.c.fz);
  fitPhoto(ed.img, ed.p, ed.c);
}
function openEditor(p) {
  buildEditor();
  ed.p = p;
  const framed = photoShape().framed;
  ed.c = hasCrop(p) ? { fx: p.fx, fy: p.fy, fz: p.fz || 1 } : { fx: 50, fy: framed ? 30 : 50, fz: 1 };
  ed.box.parentNode.className = "desk-crop-panel desk-glass " + thumbs.className.replace("desk-pics", "").trim();
  const ratio = thumbs.style.getPropertyValue("--pic-ratio") || "75%";
  ed.box.style.setProperty("--pic-ratio", ratio);
  // as big as the window allows, the whole cutout in view
  const r = parseFloat(ratio) / 100 || 0.75;
  ed.box.style.width = Math.round(Math.max(200, Math.min(innerWidth - 80, 760, (innerHeight * 0.62) / r))) + "px";
  ed.img.src = p.img && p.img.src ? p.img.src : "";
  ed.wrap.style.display = "";
  document.body.classList.add("is-cropping");
  drawEditor();
}
function closeEditor() {
  ed.p = null;
  ed.wrap.style.display = "none";
  document.body.classList.remove("is-cropping");
}

function drawPhotos() {
  const n = photoList.length;
  noteEl.textContent =
    n + " of " + PHOTO_LIMIT + " photos, shown here as the display shows them. Tap a photo to change its crop." +
    (demo ? " In this preview they stay on this page; the display page shows sample photos." : "");
  meter.style.width = Math.min(100, (n / PHOTO_LIMIT) * 100) + "%";
  meter.parentNode.classList.toggle("is-full", n >= PHOTO_LIMIT);
  thumbs.textContent = "";
  shapeKey = "";
  photoList.forEach((p) => {
    const pic = document.createElement("div");
    pic.className = "desk-pic";
    const box = document.createElement("div");
    box.className = "desk-pic-box";
    const img = document.createElement("img");
    img.alt = "";
    img.draggable = false;
    box.appendChild(img);
    const clock = document.createElement("div");
    clock.className = "desk-pic-clock";
    clock.innerHTML = "<b>12:45</b><span>Sunday 13</span>";
    box.appendChild(clock);
    pic.appendChild(box);
    const row = document.createElement("div");
    row.className = "desk-pic-row";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "desk-choice desk-pic-btn";
    edit.textContent = "edit crop";
    edit.addEventListener("click", () => openEditor(p));
    box.addEventListener("click", () => openEditor(p));
    const del = document.createElement("button");
    del.type = "button";
    del.className = "desk-choice desk-pic-btn";
    del.textContent = "remove";
    del.addEventListener("click", () => removePhoto(p.id));
    row.appendChild(edit);
    row.appendChild(del);
    pic.appendChild(row);
    thumbs.appendChild(pic);
    p.img = img;
    p.box = box;
    img.onload = () => {
      if (!p.w) {
        p.w = img.naturalWidth;
        p.h = img.naturalHeight;
      }
      placePhoto(p);
    };
    if (p.url) img.src = p.url;
    else if (thumbUrls[p.id]) img.src = thumbUrls[p.id];
    else
      fetch("/api/desk/photo?id=" + p.id, { headers: { "x-desk-key": key } })
        .then((res) => (res.ok ? res.blob() : null))
        .then((b) => {
          if (!b) return;
          thumbUrls[p.id] = URL.createObjectURL(b);
          img.src = thumbUrls[p.id];
        })
        .catch(() => {});
  });
  shapePhotos();
}

function loadPhotos() {
  if (demo) return drawPhotos();
  if (!key) return;
  fetch("/api/desk/photos", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      if (!d) return;
      photoList = d.photos || [];
      drawPhotos();
    })
    .catch(() => {});
}

// iPhone photos come as HEIC. Safari opens those by itself; elsewhere (Chrome
// on Windows) they're turned into a JPEG here first, by the heic-to library,
// fetched only when a HEIC photo is picked. A Live Photo is its still picture:
// the moving part is a separate video file, which isn't sent.
const isHeic = (file) => /^image\/hei[cf]/.test(file.type || "") || /\.hei[cf]$/i.test(file.name || "");
// heic-to (a current libheif) opens the photos newer iPhones take, which the
// older heic2any can't; heic2any stays as a second try
function heicToJpeg(file) {
  const viaHeic2any = () =>
    import("heic2any")
      .then((m) => m.default({ blob: file, toType: "image/jpeg", quality: 0.92 }))
      .then((out) => (Array.isArray(out) ? out[0] : out) || null)
      .catch((err) => {
        console.warn("heic2any", err);
        return null;
      });
  return import("heic-to")
    .then((m) => m.heicTo({ blob: file, type: "image/jpeg", quality: 0.92 }))
    .then((out) => out || viaHeic2any())
    .catch((err) => {
      console.warn("heic-to", err);
      return viaHeic2any();
    });
}

// one picked file -> { blob, w, h }: a JPEG that fits the iPad, or { fail }
// saying why it couldn't be made. The browser turns the picture the right way
// up (its EXIF orientation) as it draws it
function shrink(file) {
  return shrinkImage(file).then((out) => {
    if (out && !out.fail) return out;
    if (!isHeic(file)) return out || { fail: "this browser couldn't open it" };
    sayPhotos(photoSay.textContent + " (turning an iPhone photo into a JPEG takes a few seconds)");
    return heicToJpeg(file).then((jpeg) =>
      jpeg ? shrinkImage(jpeg).then((o) => o || { fail: "it was turned from HEIC but still wouldn't open" })
        : { fail: "it's an iPhone HEIC photo this browser couldn't convert. On the iPhone, upload it from this page in Safari instead" }
    );
  });
}

function shrinkImage(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth, h0 = img.naturalHeight;
      const long = Math.max(PHOTO_SIZE[0], PHOTO_SIZE[1]), short = Math.min(PHOTO_SIZE[0], PHOTO_SIZE[1]);
      const fit = w0 >= h0 ? Math.min(1, long / w0, short / h0) : Math.min(1, short / w0, long / h0);
      const w = Math.max(1, Math.round(w0 * fit)), h = Math.max(1, Math.round(h0 * fit));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#000"; // a see-through PNG gets black behind it
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      // lower the quality until it's under the size cap
      const tryQ = (q) =>
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve({ fail: "this browser couldn't make a JPEG of it" });
            if (blob.size <= PHOTO_MAX || q <= 0.4) return resolve(blob.size <= PHOTO_MAX ? { blob, w, h } : { fail: "it stayed over 1 MB even made smaller" });
            tryQ(q - 0.1);
          },
          "image/jpeg",
          q
        );
      tryQ(0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function upload(files) {
  let added = 0, full = false;
  const problems = []; // "name: why", one for each photo that wasn't added
  const room = () => PHOTO_LIMIT - photoList.length;
  const fail = (file, why) => problems.push((file.name || "a photo") + ": " + why);
  const next = (i) => {
    if (i >= files.length || full) {
      let text = added + " added";
      if (full) text += ", the limit of " + PHOTO_LIMIT + " is reached, so the rest weren't sent";
      if (problems.length) text += ". Not added: " + problems.slice(0, 5).join("; ") + (problems.length > 5 ? "; and " + (problems.length - 5) + " more" : "");
      sayPhotos(text);
      input.value = "";
      if (!demo) loadPhotos();
      return;
    }
    if (room() <= 0) {
      full = true;
      return next(i);
    }
    sayPhotos("sending " + (i + 1) + " of " + files.length + "...");
    shrink(files[i])
      .catch(() => ({ fail: "this browser couldn't open it" }))
      .then((out) => {
        if (!out || out.fail) {
          fail(files[i], (out && out.fail) || "this browser couldn't open it");
          return next(i + 1);
        }
        if (demo) {
          photoList.push({ id: "demo" + ++demoId, url: URL.createObjectURL(out.blob) });
          added += 1;
          drawPhotos();
          return next(i + 1);
        }
        fetch("/api/desk/photos", {
          method: "POST",
          headers: { "x-desk-key": key, "content-type": "image/jpeg", "x-width": String(out.w), "x-height": String(out.h) },
          body: out.blob,
        })
          .then((res) => res.json().then((d) => [res, d], () => [res, {}]))
          .then((r) => {
            const res = r[0], d = r[1];
            if (res.status === 409) full = true;
            else if (res.status === 403) fail(files[i], "this page's key can't add photos");
            else if (!res.ok) fail(files[i], (d && d.error) || "the server said no (" + res.status + ")");
            else if (d && d.id) {
              added += 1;
              photoList.push({ id: d.id });
              drawPhotos();
            }
          })
          .catch(() => fail(files[i], "the upload didn't go through: check the connection"))
          .then(() => next(i + 1));
      });
  };
  next(0);
}

function removePhoto(id) {
  if (demo) {
    photoList = photoList.filter((p) => p.id !== id);
    return drawPhotos();
  }
  sayPhotos("removing...");
  fetch("/api/desk/photo?id=" + id, { method: "DELETE", headers: { "x-desk-key": key } })
    .then((res) => {
      if (!res.ok) throw new Error("couldn't remove it (" + res.status + ")");
      if (thumbUrls[id]) URL.revokeObjectURL(thumbUrls[id]);
      delete thumbUrls[id];
      photoList = photoList.filter((p) => p.id !== id);
      drawPhotos();
      sayPhotos("removed: the display stops showing it within 10 minutes");
    })
    .catch((err) => sayPhotos(err.message));
}

// ---- wifi ----
// The home Wi-Fi for the iPad's QR code, saved to /api/desk/wifi with the
// control key. The server never sends the password back here: an empty
// password field keeps the saved one.
const wifiForm = document.getElementById("wifi-form");
const wifiNote = document.getElementById("wifi-note");
const wifiSsid = document.getElementById("wifi-ssid");
const wifiPass = document.getElementById("wifi-pass");
const wifiSecBox = document.getElementById("wifi-sec");
const wifiSay = document.getElementById("wifi-say");
let wifiSaved = null; // { ssid, sec, hasPass } or null
let wifiSec = "password"; // "password", or "open" for a network with no password
const SECS = [
  ["password", "password"],
  ["open", "no password"],
];
const wifiPassField = wifiPass.parentNode;

function drawWifiForm() {
  const open = wifiSec === "open";
  wifiNote.textContent = wifiSaved
    ? "Saved: " + wifiSaved.ssid + (wifiSaved.sec === "open" ? " (no password)." : ". Leave the password empty to keep the saved one.") +
      (demo ? " In this preview nothing leaves this page." : "")
    : "Not set yet. The display's wifi screen shows a QR code for it once it's saved.";
  wifiPassField.style.display = open ? "none" : "";
  wifiSecBox.textContent = "";
  SECS.forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "desk-choice" + (wifiSec === o[0] ? " is-on" : "");
    b.textContent = o[1];
    b.addEventListener("click", () => {
      wifiSec = o[0];
      drawWifiForm();
    });
    wifiSecBox.appendChild(b);
  });
}

function gotWifi(w) {
  const sec = w && w.sec === "open" ? "open" : "password";
  wifiSaved = w && w.ssid ? { ssid: w.ssid, sec: sec, hasPass: sec !== "open" } : null;
  if (wifiSaved) {
    if (!wifiSsid.value) wifiSsid.value = wifiSaved.ssid;
    wifiSec = wifiSaved.sec;
  }
  drawWifiForm();
}

function loadWifi() {
  if (demo) {
    try {
      return gotWifi(JSON.parse(localStorage.getItem("desk-demo-wifi") || "null"));
    } catch (e) {
      return gotWifi(null);
    }
  }
  if (!key) return drawWifiForm();
  fetch("/api/desk/wifi", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => gotWifi(d && d.wifi))
    .catch(() => drawWifiForm());
}

function sendWifi(method, body) {
  if (demo) {
    try {
      localStorage.setItem("desk-demo-wifi", JSON.stringify(method === "DELETE" ? null : { ssid: body.ssid, sec: body.sec }));
    } catch (e) {}
    wifiPass.value = "";
    if (method === "DELETE") wifiSsid.value = "";
    wifiSay.textContent = method === "DELETE" ? "forgotten" : "saved (the preview's display page shows a sample code)";
    return loadWifi();
  }
  wifiSay.textContent = "saving...";
  fetch("/api/desk/wifi", {
    method: method,
    cache: "no-store",
    headers: { "x-desk-key": key, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
    .then((res) => res.json().then((d) => [res, d], () => [res, {}]))
    .then((r) => {
      if (r[0].status === 403) throw new Error("this key can't change the wifi");
      if (!r[0].ok) throw new Error(r[1].error || "couldn't save (" + r[0].status + ")");
      wifiPass.value = "";
      if (method === "DELETE") wifiSsid.value = "";
      gotWifi(r[1].wifi);
      wifiSay.textContent = method === "DELETE" ? "forgotten" : "saved";
      change(() => {}); // a new state, so the iPad picks the change up within 5 seconds
    })
    .catch((err) => (wifiSay.textContent = err.message));
}

wifiForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const ssid = wifiSsid.value;
  if (!ssid) return (wifiSay.textContent = "type the network name");
  if (wifiSec === "open") return sendWifi("POST", { ssid: ssid, pass: "", sec: "open" });
  if (wifiPass.value && (wifiPass.value.length < 8 || wifiPass.value.length > 63)) {
    return (wifiSay.textContent = "a Wi-Fi password is 8 to 63 characters");
  }
  if (!wifiPass.value && !(wifiSaved && wifiSaved.hasPass)) return (wifiSay.textContent = "type the password");
  sendWifi("POST", { ssid: ssid, pass: wifiPass.value, sec: wifiSec });
});
document.getElementById("wifi-forget").addEventListener("click", () => sendWifi("DELETE"));

// ---- spotify ----
// What's playing (the public /api/now-playing) and play, pause and skip
// through /api/desk/player with the control key.
const spNow = document.getElementById("sp-now");
const spToggle = document.getElementById("sp-toggle");
const spSay = document.getElementById("sp-say");
const SP_SAYS = {
  "needs permission": "Spotify needs a new sign-in that allows play and skip (scripts/spotify-token.js).",
  "no device": "Nothing to control: play something on Spotify first.",
  premium: "Play and skip need Spotify Premium.",
};
let spTrack = null;
function drawSpotify() {
  spNow.textContent = spTrack
    ? (spTrack.playing ? "Playing: " : "Paused: ") + spTrack.title + " by " + (spTrack.artists || []).join(", ")
    : "Nothing playing.";
  spToggle.textContent = spTrack && spTrack.playing ? "pause" : "play";
}
function loadSpotify() {
  fetch(demo ? "demo.json" : "/api/now-playing", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      if (demo) {
        d = d && d.nowPlaying;
        if (d && spTrack && spTrack.title === d.title) d.playing = spTrack.playing;
      }
      spTrack = d && d.title ? d : null;
      drawSpotify();
    })
    .catch(() => {});
}
function spAct(act) {
  if (act === "toggle") act = spTrack && spTrack.playing ? "pause" : "play";
  const done = () => {
    if (spTrack && (act === "play" || act === "pause")) spTrack.playing = act === "play";
    drawSpotify();
  };
  if (demo) {
    spSay.textContent = act === "next" || act === "previous" ? "the preview can't skip; it will online" : "";
    return done();
  }
  if (!key) return (spSay.textContent = "no key");
  spSay.textContent = "...";
  fetch("/api/desk/player", {
    method: "POST",
    cache: "no-store",
    headers: { "x-desk-key": key, "content-type": "application/json" },
    body: JSON.stringify({ action: act }),
  })
    .then((res) => res.json().then((d) => [res, d], () => [res, {}]))
    .then((r) => {
      if (r[0].status === 403) throw new Error("this key doesn't work");
      if (!r[0].ok) throw new Error(SP_SAYS[r[1].error] || "Spotify didn't answer.");
      spSay.textContent = "";
      done();
      setTimeout(loadSpotify, 800);
    })
    .catch((err) => (spSay.textContent = err.message));
}
Array.prototype.forEach.call(document.getElementById("sp-ctl").children, (b) => b.addEventListener("click", () => spAct(b.getAttribute("data-act"))));

// ---- spotify jam ----
// A Jam's invite link, for a QR code on the iPad's wifi screen, saved to
// /api/desk/jam. Only Spotify's own links are taken; it lapses after 6 hours.
const jamForm = document.getElementById("jam-form");
const jamNote = document.getElementById("jam-note");
const jamInput = document.getElementById("jam-link");
const jamSay = document.getElementById("jam-say");
const JAM_FOR = 6 * 60 * 60 * 1000;
const JAM_OK = /^https:\/\/(open\.spotify\.com|spotify\.link)\/\S+$/;
function gotJam(j) {
  const on = j && j.link && (!j.until || Date.now() < j.until) ? j : null;
  jamNote.textContent = on
    ? "On the display's wifi screen until " + new Date(on.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + "."
    : "No Jam on now. Start one in Spotify on your phone, tap Share, copy the link and paste it here.";
}
function loadJam() {
  if (demo) {
    try {
      return gotJam(JSON.parse(localStorage.getItem("desk-demo-jam") || "null"));
    } catch (e) {
      return gotJam(null);
    }
  }
  if (!key) return gotJam(null);
  fetch("/api/desk/jam", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => gotJam(d && d.jam))
    .catch(() => gotJam(null));
}
function sendJam(method, link) {
  if (demo) {
    const j = method === "DELETE" ? null : { link: link, at: Date.now(), until: Date.now() + JAM_FOR };
    try {
      localStorage.setItem("desk-demo-jam", JSON.stringify(j));
    } catch (e) {}
    jamInput.value = "";
    jamSay.textContent = method === "DELETE" ? "cleared" : "sent to the display page";
    gotJam(j);
    return change(() => {}); // so the preview's iPad page picks it up
  }
  jamSay.textContent = "saving...";
  fetch("/api/desk/jam", {
    method: method,
    cache: "no-store",
    headers: { "x-desk-key": key, "content-type": "application/json" },
    body: link ? JSON.stringify({ link: link }) : undefined,
  })
    .then((res) => res.json().then((d) => [res, d], () => [res, {}]))
    .then((r) => {
      if (r[0].status === 403) throw new Error("this key can't change the Jam");
      if (!r[0].ok) throw new Error(r[1].error || "couldn't save (" + r[0].status + ")");
      jamInput.value = "";
      gotJam(r[1].jam);
      jamSay.textContent = method === "DELETE" ? "cleared" : "on the display's wifi screen";
      change(() => {}); // a new state, so the iPad picks the change up within 5 seconds
    })
    .catch((err) => (jamSay.textContent = err.message));
}
jamForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const link = jamInput.value.trim();
  if (!JAM_OK.test(link)) return (jamSay.textContent = "paste a Spotify Jam link (open.spotify.com or spotify.link)");
  sendJam("POST", link);
});
document.getElementById("jam-clear").addEventListener("click", () => sendJam("DELETE"));

// ---- dates ----
// Birthdays, anniversaries and other dates for up next and coming up, kept in
// the desk database (/api/desk/items, control key). A yearly one keeps only
// its month and day; a one-off keeps its date, and maybe an end for a trip
const dateForm = document.getElementById("date-form");
const dateTitle = document.getElementById("date-title");
const dateDay = document.getElementById("date-day");
const dateEnd = document.getElementById("date-end");
const dateEndField = document.getElementById("date-end-field");
const dateKindBox = document.getElementById("date-kind");
const dateRepeatBox = document.getElementById("date-repeat");
const dateSave = document.getElementById("date-save");
const dateCancel = document.getElementById("date-cancel");
const dateSay = document.getElementById("date-say");
const dateNote = document.getElementById("dates-note");
const dateList = document.getElementById("date-list");
const KINDS = [
  ["birthday", "birthday"],
  ["anniversary", "anniversary"],
  ["event", "other"],
];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let dates = []; // [{ id, title, kind, md, date, end }]
let editing = null; // the id being edited, or null for a new one
let dateKind = "birthday", yearly = true, removing = null, demoDateId = 0;
const two = (n) => (n < 10 ? "0" : "") + n;
const todayIso = () => {
  const d = new Date();
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
};
// the next time it happens, as YYYY-MM-DD, for sorting
function nextOf(it) {
  const t = todayIso();
  if (it.md) {
    const y = new Date().getFullYear();
    return y + "-" + it.md >= t ? y + "-" + it.md : y + 1 + "-" + it.md;
  }
  return (it.end || it.date) < t ? "9" + it.date : it.date; // past ones go last
}
function dayText(iso) {
  const p = iso.split("-");
  return +p[2] + " " + MONTH_NAMES[+p[1] - 1] + " " + p[0];
}
function whenText(it) {
  if (it.md) return +it.md.slice(3) + " " + MONTH_NAMES[+it.md.slice(0, 2) - 1] + ", every year";
  return dayText(it.date) + (it.end ? " to " + dayText(it.end) : "") + ((it.end || it.date) < todayIso() ? " (over)" : "");
}
function seg(box, list, on, pick) {
  box.textContent = "";
  list.forEach((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "desk-choice" + (on === o[0] ? " is-on" : "");
    b.textContent = o[1];
    b.addEventListener("click", () => pick(o[0]));
    box.appendChild(b);
  });
}
function drawDateForm() {
  seg(dateKindBox, KINDS, dateKind, (k) => {
    dateKind = k;
    if (editing == null) yearly = k !== "event";
    drawDateForm();
  });
  seg(dateRepeatBox, [[true, "every year"], [false, "once"]], yearly, (v) => {
    yearly = v;
    drawDateForm();
  });
  dateEndField.style.display = yearly ? "none" : "";
  dateSave.textContent = editing == null ? "add" : "save";
  dateCancel.style.display = editing == null ? "none" : "";
}
function resetDateForm() {
  editing = null;
  dateKind = "birthday";
  yearly = true;
  dateTitle.value = "";
  dateDay.value = "";
  dateEnd.value = "";
  drawDateForm();
}
function editDate(it) {
  editing = it.id;
  dateKind = KINDS.some((k) => k[0] === it.kind) ? it.kind : "event";
  yearly = !!it.md;
  dateTitle.value = it.title;
  dateDay.value = it.md ? new Date().getFullYear() + "-" + it.md : it.date;
  dateEnd.value = it.end || "";
  dateSay.textContent = "";
  drawDateForm();
  dateForm.scrollIntoView({ behavior: "smooth", block: "center" });
  dateTitle.focus();
}
function drawDates() {
  const yearlyN = dates.filter((d) => d.md).length;
  dateNote.textContent =
    dates.length + " dates (" + yearlyN + " every year). They show on the display's up next, and under the weather when they're close." +
    (demo ? " In this preview they stay on this page." : "");
  dateList.textContent = "";
  dates
    .slice()
    .sort((a, b) => (nextOf(a) < nextOf(b) ? -1 : nextOf(a) > nextOf(b) ? 1 : a.title.localeCompare(b.title)))
    .forEach((it) => {
      const li = document.createElement("li");
      li.className = "desk-date" + (editing === it.id ? " is-editing" : "");
      const text = document.createElement("div");
      text.className = "desk-date-text";
      const t = document.createElement("b");
      t.textContent = it.title;
      const w = document.createElement("span");
      w.textContent = whenText(it);
      text.appendChild(t);
      text.appendChild(w);
      li.appendChild(text);
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "desk-choice desk-pic-btn";
      edit.textContent = "edit";
      edit.addEventListener("click", () => editDate(it));
      const del = document.createElement("button");
      del.type = "button";
      del.className = "desk-choice desk-pic-btn" + (removing === it.id ? " is-on" : "");
      del.textContent = removing === it.id ? "sure? remove" : "remove";
      del.addEventListener("click", () => {
        if (removing !== it.id) {
          removing = it.id;
          return drawDates();
        }
        removing = null;
        sendDate("DELETE", null, it.id);
      });
      li.appendChild(edit);
      li.appendChild(del);
      dateList.appendChild(li);
    });
}
function gotDates(list) {
  dates = list || [];
  drawDates();
}
function loadDates() {
  if (demo) return drawDates();
  if (!key) return;
  fetch("/api/desk/items", { cache: "no-store", headers: { "x-desk-key": key } })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => d && gotDates(d.items))
    .catch(() => {});
}
function sendDate(method, body, id) {
  if (demo) {
    if (method === "DELETE") dates = dates.filter((d) => d.id !== id);
    else if (body.id) dates = dates.map((d) => (d.id === body.id ? Object.assign({ id: d.id }, body) : d));
    else dates.push(Object.assign({}, body, { id: "demo" + ++demoDateId }));
    if (method !== "DELETE") resetDateForm();
    dateSay.textContent = method === "DELETE" ? "removed" : "saved";
    return drawDates();
  }
  dateSay.textContent = "saving...";
  fetch("/api/desk/items" + (method === "DELETE" ? "?id=" + id : ""), {
    method: method,
    headers: { "x-desk-key": key, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
    .then((res) => res.json().then((d) => [res, d], () => [res, {}]))
    .then((r) => {
      if (r[0].status === 403) throw new Error("this key can't change the dates");
      if (!r[0].ok) throw new Error(r[1].error || "couldn't save (" + r[0].status + ")");
      if (method !== "DELETE") resetDateForm();
      gotDates(r[1].items);
      dateSay.textContent = method === "DELETE" ? "removed" : "saved: on the display within a few seconds";
      change(() => {}); // a new state, so the iPad asks for the dates again
    })
    .catch((err) => (dateSay.textContent = err.message));
}
dateForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = dateTitle.value.trim();
  if (!title) return (dateSay.textContent = "give it a name");
  if (!/^\d{4}-\d\d-\d\d$/.test(dateDay.value)) return (dateSay.textContent = "pick a date");
  const body = { title: title, kind: dateKind };
  if (editing != null) body.id = editing;
  if (yearly) body.md = dateDay.value.slice(5);
  else {
    body.date = dateDay.value;
    if (dateEnd.value) {
      if (dateEnd.value < dateDay.value) return (dateSay.textContent = "the end must be on or after the start");
      body.end = dateEnd.value;
    }
  }
  sendDate("POST", body);
});
dateCancel.addEventListener("click", () => {
  resetDateForm();
  dateSay.textContent = "";
  drawDates();
});
drawDateForm();

input.addEventListener("change", () => input.files && input.files.length && upload(Array.prototype.slice.call(input.files)));

load();
loadDates();
loadPhotos();
loadWifi();
loadSpotify();
loadJam();
setInterval(loadSpotify, 15 * 1000);
setInterval(load, 10 * 1000); // keeps up with changes made from another PC
setInterval(() => settings && drawTimerNow(), 1000);

// A tab left open across a release keeps the old page; it reloads onto the
// new build by itself, only while it's in the background (when it's left,
// and every 10 minutes after), so it never reloads under the pointer
const BUILD = typeof __DESK_BUILD__ === "string" ? __DESK_BUILD__ : "";
function checkBuild() {
  if (!BUILD || busy) return;
  fetch("/desk/version.json?t=" + Date.now(), { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      if (d && d.build && d.build !== BUILD && !busy) location.reload();
    })
    .catch(() => {});
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) checkBuild();
});
setInterval(() => {
  if (document.hidden) checkBuild();
}, 10 * 60 * 1000);
