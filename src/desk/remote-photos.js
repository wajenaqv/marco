// The remote's Photos tab. Each photo is made to fit the display (2048 x 1536,
// either way round) and saved as a JPEG under PHOTO_MAX here in the browser
// before it's sent, so the full-size original never leaves this device. The
// server keeps at most PHOTO_LIMIT, which keeps the storage inside the free
// plan. Thumbnails are cut as the display will cut them, and a crop editor
// sets where each one leans and how far in it goes.

import { PHOTO_LIMIT, PHOTO_MAX, PHOTO_SIZE } from "./shared.js";
import { demo, key, state, api, both, nudge, onSettings, el, btn, icon, $ } from "./remote-core.js";
import { cutout } from "./remote-look.js";

const pics = $("pics");
const input = $("photo-input");
const drop = $("drop");
const sayEl = $("photo-say");
const meter = $("photo-meter");
let list = []; // [{ id, w, h, fx, fy, fz }] or, in the preview, [{ id, url }]
const urls = {}; // id -> a blob url, so each photo is fetched once
let demoId = 0;

const sayPhotos = (t) => (sayEl.textContent = t || "");

// ---- how the display cuts a photo ----
// The shape of its screen, or of the frame's opening with fit to frame on,
// turned by the orientation. In the frame every photo fills the opening,
// leaning up (50% 30%) unless it has its own crop; outside it, landscape
// photos fill the screen and portrait ones show whole.
function shape() {
  const s = state.settings;
  if (!s) return { w: 4, h: 3, framed: false, pos: "bl" };
  const k = cutout(s);
  const pos = s.big ? "c" : s.clockPos;
  if (!s.frame) return { w: k.W, h: k.H, framed: false, pos: pos };
  return { w: k.W - k.l - k.r, h: k.H - k.t - k.b, framed: true, pos: pos };
}
const tall = (p) => (p.h && p.w ? p.h > p.w : false);
const hasCrop = (p) => p.fx != null && p.fy != null;
function fit(img, p, c) {
  const framed = shape().framed;
  const crop = c || (hasCrop(p) ? { fx: p.fx, fy: p.fy, fz: p.fz || 1 } : null);
  const whole = !crop && !framed && tall(p);
  const at = crop ? crop.fx + "% " + crop.fy + "%" : framed && !whole ? "50% 30%" : "50% 50%";
  img.style.objectFit = whole ? "contain" : "cover";
  img.style.objectPosition = at;
  img.style.transformOrigin = crop ? at : "";
  img.style.transform = crop && crop.fz > 1 ? "scale(" + crop.fz + ")" : "";
}
let shapeSig = "";
function applyShape() {
  const sh = shape();
  const sig = sh.w.toFixed(1) + "|" + sh.h.toFixed(1) + "|" + sh.framed + "|" + sh.pos;
  if (sig === shapeSig) return;
  shapeSig = sig;
  pics.style.setProperty("--ratio", sh.w + " / " + sh.h);
  pics.dataset.pos = sh.pos;
  list.forEach((p) => p.img && fit(p.img, p));
}
onSettings(applyShape);

// ---- the grid ----
let removing = null;
function draw() {
  const n = list.length;
  $("photo-sub").textContent = n
    ? n + (n === 1 ? " photo" : " photos") + ", shown here as the display shows them. Tap one to change its crop."
    : "None yet. The display's photos screen shows them one at a time.";
  $("photo-count").textContent = n + " of " + PHOTO_LIMIT + (demo ? " (in this preview they stay on this page)" : "");
  meter.style.width = Math.min(100, (n / PHOTO_LIMIT) * 100) + "%";
  meter.parentNode.classList.toggle("is-full", n >= PHOTO_LIMIT);
  pics.textContent = "";
  shapeSig = "";
  if (!n) {
    const empty = el("div", "pics-empty");
    empty.innerHTML = icon("photos") + "<p>Your photos will hang here.</p>";
    pics.appendChild(empty);
  }
  list.forEach((p) => {
    const fig = el("figure", "pic");
    const box = el("button", "pic-box");
    box.type = "button";
    box.setAttribute("aria-label", "change this photo's crop");
    const img = el("img");
    img.alt = "";
    img.draggable = false;
    box.appendChild(img);
    box.appendChild(el("span", "pic-clock", "12:45"));
    if (hasCrop(p)) box.appendChild(el("span", "pic-badge", "cropped"));
    box.addEventListener("click", () => openEditor(p));
    fig.appendChild(box);
    const bar = el("figcaption", "pic-bar");
    bar.appendChild(btn(icon("crop") + "<span>crop</span>", "btn-sm", () => openEditor(p)));
    const del = btn("", "btn-sm" + (removing === p.id ? " is-on" : ""), () => {
      if (removing !== p.id) {
        removing = p.id;
        draw();
        setTimeout(() => {
          if (removing === p.id) {
            removing = null;
            draw();
          }
        }, 4000);
        return;
      }
      removing = null;
      remove(p.id);
    });
    del.innerHTML = removing === p.id ? "<span>sure? remove</span>" : icon("bin") + "<span>remove</span>";
    bar.appendChild(del);
    fig.appendChild(bar);
    pics.appendChild(fig);
    p.img = img;
    img.onload = () => {
      if (!p.w) {
        p.w = img.naturalWidth;
        p.h = img.naturalHeight;
      }
      fit(img, p);
      fig.classList.add("is-in");
    };
    if (p.url) img.src = p.url;
    else if (urls[p.id]) img.src = urls[p.id];
    else
      api("/api/desk/photo?id=" + p.id, { cache: "default" })
        .then((res) => (res.ok ? res.blob() : null))
        .then((b) => {
          if (!b) return;
          urls[p.id] = URL.createObjectURL(b);
          img.src = urls[p.id];
        })
        .catch(() => {});
  });
  applyShape();
}

export function loadPhotos() {
  if (demo) {
    return fetch("demo.json")
      .then((r) => r.json())
      .then((d) => {
        if (!list.length) list = (d.photos || []).map((p) => ({ id: "demo" + ++demoId, url: p.src }));
        draw();
      })
      .catch(draw);
  }
  api("/api/desk/photos")
    .then((res) => (res.ok ? res.json() : null))
    .then((d) => {
      if (!d) return;
      list = d.photos || [];
      draw();
    })
    .catch(() => {});
}

function saveCrop(p, c) {
  p.fx = c ? c.fx : null;
  p.fy = c ? c.fy : null;
  p.fz = c ? c.fz : null;
  draw();
  if (demo) return sayPhotos(c ? "crop saved (preview)" : "crop reset");
  sayPhotos("saving the crop");
  api("/api/desk/photo?id=" + p.id, { method: "POST", json: { fx: p.fx, fy: p.fy, fz: p.fz } })
    .then((res) => {
      if (!res.ok) throw new Error("couldn't save the crop (" + res.status + ")");
      sayPhotos(c ? "Crop saved: the display uses it the next time this photo shows." : "Crop reset.");
      nudge(); // a new state, so the display asks for the photos again
    })
    .catch((err) => sayPhotos(err.message));
}

function remove(id) {
  const gone = () => {
    if (urls[id]) URL.revokeObjectURL(urls[id]);
    delete urls[id];
    list = list.filter((p) => p.id !== id);
    draw();
  };
  if (demo) return gone();
  sayPhotos("removing");
  api("/api/desk/photo?id=" + id, { method: "DELETE" })
    .then((res) => {
      if (!res.ok) throw new Error("couldn't remove it (" + res.status + ")");
      gone();
      sayPhotos("Removed: the display stops showing it within 10 minutes.");
    })
    .catch((err) => sayPhotos(err.message));
}

// ---- the crop editor ----
// A big copy of the display's view of one photo (the opening's shape, the
// clock's place marked): drag to move it, zoom with the slider, the wheel or
// two fingers, then save. The crop is the point it leans to (fx, fy, 0-100
// across and down) and its zoom (fz, 1-4); the display draws it with the same CSS.
const ed = {};
const clampP = (v) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
const clampZ = (v) => Math.round(Math.max(1, Math.min(4, v)) * 100) / 100;
function buildEditor() {
  if (ed.dlg) return;
  ed.dlg = el("dialog", "crop");
  ed.dlg.setAttribute("aria-labelledby", "crop-title");
  const panel = el("div", "crop-panel card tint-sky");
  ed.dlg.appendChild(panel);
  const head = el("div", "card-head");
  const h = el("div");
  const t = el("h2", "", "Edit crop");
  t.id = "crop-title";
  h.appendChild(t);
  head.appendChild(h);
  panel.appendChild(head);
  panel.appendChild(el("p", "hint", "Drag to move the photo; zoom with the slider, the mouse wheel or two fingers. This is exactly what the display shows."));
  ed.box = el("div", "crop-box");
  ed.img = el("img");
  ed.img.alt = "";
  ed.img.draggable = false;
  ed.box.appendChild(ed.img);
  ed.clock = el("span", "pic-clock", "12:45");
  ed.box.appendChild(ed.clock);
  panel.appendChild(ed.box);
  const zoom = el("div", "crop-zoom");
  const less = btn(icon("minus"), "btn-icon", () => setZoom(ed.c.fz - 0.25));
  less.setAttribute("aria-label", "zoom out");
  ed.zoom = el("input");
  ed.zoom.type = "range";
  ed.zoom.min = "1";
  ed.zoom.max = "4";
  ed.zoom.step = "0.01";
  ed.zoom.setAttribute("aria-label", "zoom");
  ed.zoom.addEventListener("input", () => setZoom(+ed.zoom.value));
  const more = btn(icon("plus"), "btn-icon", () => setZoom(ed.c.fz + 0.25));
  more.setAttribute("aria-label", "zoom in");
  zoom.appendChild(less);
  zoom.appendChild(ed.zoom);
  zoom.appendChild(more);
  panel.appendChild(zoom);
  const acts = el("div", "actions");
  acts.appendChild(btn("save crop", "btn-main", () => {
    const p = ed.p;
    close();
    saveCrop(p, { fx: ed.c.fx, fy: ed.c.fy, fz: ed.c.fz });
  }));
  acts.appendChild(btn("reset", "", () => {
    const p = ed.p;
    close();
    saveCrop(p, null);
  }));
  acts.appendChild(btn("cancel", "btn-quiet", close));
  panel.appendChild(acts);
  ed.dlg.addEventListener("click", (e) => e.target === ed.dlg && close());
  ed.dlg.addEventListener("close", () => (ed.p = null));
  document.body.appendChild(ed.dlg);

  // drag with one pointer, pinch with two
  const pts = {};
  let drag = null;
  const start = () => {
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
    ed.box.classList.add("is-dragging");
    start();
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
      const m = span();
      const q = pts[ids[0]];
      if (m.x > 0.5) ed.c.fx = clampP(drag.fx - ((q.x - drag.x) * 100) / m.x);
      if (m.y > 0.5) ed.c.fy = clampP(drag.fy - ((q.y - drag.y) * 100) / m.y);
    }
    paint();
  });
  const up = (e) => {
    delete pts[e.pointerId];
    if (!Object.keys(pts).length) ed.box.classList.remove("is-dragging");
    start();
  };
  ed.box.addEventListener("pointerup", up);
  ed.box.addEventListener("pointercancel", up);
  ed.box.addEventListener("lostpointercapture", up);
  ed.box.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      setZoom(ed.c.fz * Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
}
function setZoom(z) {
  ed.c.fz = clampZ(z);
  paint();
}
// how far the crop point moves the photo, in px for 100%, across and down
function span() {
  const bw = ed.box.clientWidth, bh = ed.box.clientHeight;
  const nw = ed.img.naturalWidth || 1, nh = ed.img.naturalHeight || 1;
  const k = Math.max(bw / nw, bh / nh), z = ed.c.fz;
  return { x: z * nw * k - bw, y: z * nh * k - bh };
}
function paint() {
  ed.zoom.value = String(ed.c.fz);
  ed.zoom.style.setProperty("--fill", ((ed.c.fz - 1) / 3) * 100 + "%");
  fit(ed.img, ed.p, ed.c);
}
function openEditor(p) {
  buildEditor();
  ed.p = p;
  const sh = shape();
  ed.c = hasCrop(p) ? { fx: p.fx, fy: p.fy, fz: p.fz || 1 } : { fx: 50, fy: sh.framed ? 30 : 50, fz: 1 };
  ed.box.style.aspectRatio = sh.w + " / " + sh.h;
  ed.box.dataset.pos = sh.pos;
  // as big as the window allows, with the whole opening in view
  const r = sh.h / sh.w;
  ed.box.style.width = Math.round(Math.max(220, Math.min(innerWidth - 72, 820, (innerHeight * 0.58) / r))) + "px";
  ed.img.src = p.img && p.img.src ? p.img.src : "";
  ed.dlg.showModal();
  paint();
}
function close() {
  if (ed.dlg && ed.dlg.open) ed.dlg.close();
}

// ---- uploads ----
// iPhone photos come as HEIC. Safari opens those by itself; elsewhere (Chrome
// on Windows) they're turned into a JPEG here first, by heic-to, fetched only
// when a HEIC photo is picked; heic2any is a second try. A Live Photo is its
// still picture: the moving part is a separate video file, which isn't sent.
const isHeic = (f) => /^image\/hei[cf]/.test(f.type || "") || /\.hei[cf]$/i.test(f.name || "");
function heicToJpeg(file) {
  const second = () =>
    import("heic2any")
      .then((m) => m.default({ blob: file, toType: "image/jpeg", quality: 0.92 }))
      .then((out) => (Array.isArray(out) ? out[0] : out) || null)
      .catch(() => null);
  return import("heic-to")
    .then((m) => m.heicTo({ blob: file, type: "image/jpeg", quality: 0.92 }))
    .then((out) => out || second())
    .catch(second);
}
// one file -> { blob, w, h }: a JPEG that fits the display, or { fail } saying why.
// The browser turns the picture the right way up (its EXIF orientation) as it draws it
function shrink(file) {
  return shrinkImage(file).then((out) => {
    if (out && !out.fail) return out;
    if (!isHeic(file)) return out || { fail: "this browser couldn't open it" };
    sayPhotos(sayEl.textContent + " (turning an iPhone photo into a JPEG takes a few seconds)");
    return heicToJpeg(file).then((jpeg) =>
      jpeg
        ? shrinkImage(jpeg).then((o) => o || { fail: "it was turned from HEIC but still wouldn't open" })
        : { fail: "it's an iPhone HEIC photo this browser couldn't convert. On the iPhone, upload it from Safari instead" },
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
      const k = w0 >= h0 ? Math.min(1, long / w0, short / h0) : Math.min(1, short / w0, long / h0);
      const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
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
            if (blob.size <= PHOTO_MAX) return resolve({ blob, w, h });
            if (q <= 0.4) return resolve({ fail: "it stayed over 1 MB even made smaller" });
            tryQ(q - 0.1);
          },
          "image/jpeg",
          q,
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
  const problems = [];
  const fail = (f, why) => problems.push((f.name || "a photo") + ": " + why);
  drop.classList.add("is-busy");
  const next = (i) => {
    if (i >= files.length || full) {
      let text = added + (added === 1 ? " photo added" : " photos added");
      if (full) text += "; the limit of " + PHOTO_LIMIT + " is reached, so the rest weren't sent";
      if (problems.length) text += ". Not added: " + problems.slice(0, 5).join("; ") + (problems.length > 5 ? "; and " + (problems.length - 5) + " more" : "");
      sayPhotos(text + ".");
      input.value = "";
      drop.classList.remove("is-busy");
      if (!demo) {
        loadPhotos();
        if (added) nudge();
      }
      return;
    }
    if (PHOTO_LIMIT - list.length <= 0) {
      full = true;
      return next(i);
    }
    sayPhotos("Sending " + (i + 1) + " of " + files.length + "…");
    shrink(files[i])
      .catch(() => ({ fail: "this browser couldn't open it" }))
      .then((out) => {
        if (!out || out.fail) {
          fail(files[i], (out && out.fail) || "this browser couldn't open it");
          return next(i + 1);
        }
        if (demo) {
          list.push({ id: "demo" + ++demoId, url: URL.createObjectURL(out.blob) });
          added += 1;
          draw();
          return next(i + 1);
        }
        fetch("/api/desk/photos", {
          method: "POST",
          headers: { "x-desk-key": key, "content-type": "image/jpeg", "x-width": String(out.w), "x-height": String(out.h) },
          body: out.blob,
        })
          .then(both)
          .then((r) => {
            const res = r[0], d = r[1];
            if (res.status === 409) full = true;
            else if (res.status === 403) fail(files[i], "this key can't add photos");
            else if (!res.ok) fail(files[i], d.error || "the server said no (" + res.status + ")");
            else if (d.id) {
              added += 1;
              list.push({ id: d.id });
              draw();
            }
          })
          .catch(() => fail(files[i], "the upload didn't go through: check the connection"))
          .then(() => next(i + 1));
      });
  };
  next(0);
}
input.addEventListener("change", () => input.files && input.files.length && upload(Array.prototype.slice.call(input.files)));
// drag photos from the computer onto the card
["dragenter", "dragover"].forEach((t) =>
  drop.addEventListener(t, (e) => {
    e.preventDefault();
    drop.classList.add("is-over");
  }),
);
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("is-over")));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  const files = Array.prototype.filter.call((e.dataTransfer && e.dataTransfer.files) || [], (f) => /^image\//.test(f.type) || isHeic(f));
  if (files.length) upload(files);
});
