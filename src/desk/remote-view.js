// The view at the top of Now: the Amalfi coast through Marco's window,
// painted for the time of day (morning, midday, the aperol hour, blue hour,
// night) and the weather (clouds, rain). One SVG, redrawn only when the
// light or the weather changes, so it costs nothing while you scroll.
// The display (desk.js) draws it too, at the top of its panels: keep this
// file Safari 12 safe.

const W = 1200, H = 260, SEA = 182; // viewBox and the horizon
const MOON = 640;

// the light through the day: sky top to horizon, sea top to bottom, the
// sun's glow, and whether the village windows are lit
const LIGHT = {
  dawn: { cliff: "#2b3074", sky: ["#93acd9", "#d9c3d6", "#ffd8b8"], sea: ["#c6c4dc", "#6c86c2"], glow: "#ffc89a", sun: "#fff1dc", lit: false, dark: false },
  day: { cliff: "#262b6c", sky: ["#6fa8e4", "#a9d1f1", "#e6f1f8"], sea: ["#93c3e8", "#3f72bd"], glow: "#fff4d6", sun: "#fffaf0", lit: false, dark: false },
  aperol: { cliff: "#2a2a66", sky: ["#6f8fd2", "#e9b7a2", "#f7894f"], sea: ["#eb9a6c", "#4b5fae"], glow: "#ff9c5a", sun: "#ffe7c4", lit: false, dark: false },
  blue: { cliff: "#171b4a", shade: 0.45, sky: ["#252c6e", "#4d4f9c", "#c4859a"], sea: ["#4b4c94", "#1d225a"], glow: "#d98aa0", sun: null, lit: true, dark: true },
  night: { cliff: "#080a22", shade: 0.62, sky: ["#0d1130", "#182056", "#2c336f"], sea: ["#1b2154", "#0a0d26"], glow: null, sun: null, lit: true, dark: true },
};

export function phaseAt(h) {
  return h < 5 || h >= 21 ? "night" : h < 7.5 ? "dawn" : h < 17 ? "day" : h < 19.5 ? "aperol" : "blue";
}

// weather codes (WMO): 2-3 and fog bring clouds, drizzle/rain/showers bring rain
const cloudy = (c) => c === 2 || c === 3 || c === 45 || c === 48 || rainy(c);
const rainy = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

// a fixed pseudo-random sequence, so the village is the same every time
function rand(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// mixes a colour toward the night's blue, for walls in shadow after dark
function shade(hex, t) {
  if (!t) return hex;
  const a = parseInt(hex.slice(1), 16), b = 0x161b4a;
  const ch = (x, y) => Math.round(x + (y - x) * t);
  return "#" + ((1 << 24) + (ch(a >> 16, b >> 16) << 16) + (ch((a >> 8) & 255, (b >> 8) & 255) << 8) + ch(a & 255, b & 255)).toString(16).slice(1);
}

const HOUSES = ["#fff7ee", "#f6e6a0", "#ffd2a6", "#f4b9a0", "#fbe3cf", "#cfe6f5", "#fff7ee"];

function village(L) {
  const lit = L.lit;
  const r = rand(11);
  let out = "";
  // the cliff, rising to the right
  out += '<path d="M840 260 L868 196 L900 172 L930 128 L972 104 L1010 70 L1060 52 L1120 30 L1200 18 L1200 260 Z" fill="' + L.cliff + '"/>';
  out += '<path d="M840 260 L868 196 L900 172 L930 128 L950 260 Z" fill="#0b0e26" opacity=".25"/>';
  // rows of houses stepping up the slope; each row starts further right and higher
  const rows = [
    [884, 170, 7],
    [920, 140, 7],
    [952, 112, 6],
    [990, 84, 5],
    [1040, 60, 4],
    [1094, 40, 3],
  ];
  rows.forEach((row) => {
    let x = row[0];
    for (let i = 0; i < row[2]; i++) {
      const w = 34 + Math.round(r() * 14), h = 22 + Math.round(r() * 8);
      const y = row[1] + Math.round(r() * 6) - h + 26;
      const c = HOUSES[Math.floor(r() * HOUSES.length)];

      out += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + shade(c, L.shade) + '"/>';
      out += '<rect x="' + x + '" y="' + (y + h - 3) + '" width="' + w + '" height="3" fill="#1f2358" opacity=".18"/>';
      // one or two windows, lit after sunset
      const n = r() > 0.4 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const on = lit && r() > 0.35;
        out += '<rect x="' + (x + 7 + k * 13) + '" y="' + (y + 8) + '" width="6" height="' + (r() > 0.5 ? 9 : 7) + '" rx="' + (r() > 0.6 ? 3 : 0) + '" fill="' + (on ? "#ffd27a" : "#2a2f74") + '"/>';
      }
      x += w + 2;
    }
  });
  // the majolica dome: yellow and green tiles
  out += '<g transform="translate(1000 96)"><rect x="-4" y="0" width="44" height="20" fill="' + shade("#fff7ee", L.shade) + '"/>' +
    '<path d="M-2 0 A20 22 0 0 1 38 0 Z" fill="' + shade("#f2cf4a", L.shade) + '"/>' +
    '<path d="M8 0 A10 22 0 0 1 18 -21 L18 0 Z M28 0 A10 22 0 0 0 18 -21 L18 0 Z" fill="' + shade("#4f9a6a", L.shade) + '"/>' +
    '<rect x="16" y="-28" width="4" height="8" fill="' + shade("#fff7ee", L.shade) + '"/></g>';
  return out;
}

function sea(L, sx, sunY, moon) {
  let out = '<rect y="' + SEA + '" width="' + W + '" height="' + (H - SEA) + '" fill="url(#mv-sea)"/>';
  // glitter under the sun or the moon
  const gx = moon ? MOON : sx;
  if (L.sun || moon) {
    const r = rand(5);
    const col = moon ? "#e9ecff" : L.sun;
    for (let i = 0; i < 26; i++) {
      const y = SEA + 6 + i * 3 + Math.round(r() * 2);
      const spread = 14 + i * 6;
      const x = gx - spread / 2 + r() * spread;
      const w = 10 + r() * (moon ? 16 : 30);
      out += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + w.toFixed(1) + '" height="1.6" rx=".8" fill="' + col + '" opacity="' + (0.35 + r() * 0.5).toFixed(2) + '"/>';
    }
  }
  // soft lines on the water
  for (let i = 0; i < 4; i++) out += '<rect x="' + (120 + i * 150) + '" y="' + (SEA + 26 + i * 12) + '" width="' + (60 + i * 10) + '" height="1.4" fill="#fff" opacity=".18"/>';
  // a little boat with an aperol stripe
  out += '<g transform="translate(440 214)"><path d="M0 0 L46 0 L40 9 L5 9 Z" fill="#fff7ee"/><rect x="3" y="3" width="40" height="2" fill="#f46a2d"/><rect x="14" y="-7" width="16" height="7" rx="1" fill="#fff7ee"/>' +
    '<rect x="-30" y="11" width="28" height="1.4" fill="#fff" opacity=".45"/><rect x="-50" y="14" width="22" height="1.2" fill="#fff" opacity=".3"/></g>';
  return out;
}

function sky(L, phase, hour, code) {
  let out = '<rect width="' + W + '" height="' + SEA + '" fill="url(#mv-sky)"/>';
  let sx = 0, sunY = 0, moon = false;
  if (phase === "night" || phase === "blue") {
    const r = rand(3);
    const n = phase === "night" ? 60 : 18;
    for (let i = 0; i < n; i++) {
      const x = r() * W * 0.78, y = r() * (SEA - 50);
      out += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (0.6 + r() * 1.1).toFixed(2) + '" fill="#fff" opacity="' + (0.3 + r() * 0.6).toFixed(2) + '"/>';
    }
  }
  if (phase === "night") {
    moon = true;
    out += '<circle cx="' + MOON + '" cy="58" r="16" fill="#f4f2e6"/><circle cx="' + (MOON + 8) + '" cy="52" r="14" fill="url(#mv-skyc)"/>';
  }
  if (L.glow) {
    // the sun crosses from left to right through the day, low at its ends
    const t = Math.max(0, Math.min(1, (hour - 6) / 14));
    sx = 300 + t * 470;
    sunY = phase === "blue" ? SEA + 30 : phase === "dawn" || phase === "aperol" ? SEA - 26 : 40 + Math.abs(t - 0.45) * 160;
    out += '<circle cx="' + sx + '" cy="' + sunY + '" r="240" fill="url(#mv-glow)"/>';
    if (L.sun) out += '<circle cx="' + sx + '" cy="' + sunY + '" r="' + (phase === "day" ? 20 : 26) + '" fill="' + L.sun + '"/>';
  }
  // the far headland, lilac in the haze
  out += '<path d="M0 132 C120 120 220 140 330 160 C400 172 460 178 520 ' + SEA + ' L0 ' + SEA + ' Z" fill="' + (L.dark ? "#2e3478" : "#9a8fc8") + '" opacity="' + (L.dark ? 0.9 : 0.55) + '"/>';
  out += '<path d="M0 156 C90 150 170 162 250 ' + SEA + ' L0 ' + SEA + ' Z" fill="' + (L.dark ? "#22285f" : "#7d79b8") + '" opacity="' + (L.dark ? 1 : 0.6) + '"/>';
  if (cloudy(code)) {
    const r = rand(9);
    const col = L.dark ? "#5a5f96" : "#fff7ee";
    const n = code === 3 || code >= 45 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const x = 80 + r() * 820, y = 20 + r() * 80, w = 90 + r() * 120;
      out += '<g opacity="' + (L.dark ? 0.55 : 0.8) + '" fill="' + col + '"><ellipse cx="' + x + '" cy="' + y + '" rx="' + w / 2 + '" ry="12"/><ellipse cx="' + (x - w * 0.12) + '" cy="' + (y - 9) + '" rx="' + w * 0.22 + '" ry="13"/><ellipse cx="' + (x + w * 0.14) + '" cy="' + (y - 7) + '" rx="' + w * 0.18 + '" ry="10"/></g>';
    }
    if (code === 3 || code >= 45) out += '<rect width="' + W + '" height="' + SEA + '" fill="' + (L.dark ? "#1a1d40" : "#c9cfdc") + '" opacity=".35"/>';
  }
  return { svg: out, sx: sx, sunY: sunY, moon: moon };
}

function rain() {
  const r = rand(21);
  let out = '<g stroke="#e8eef8" stroke-width="1.2" opacity=".5">';
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * H;
    out += '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + (x - 6).toFixed(1) + '" y2="' + (y + 16).toFixed(1) + '"/>';
  }
  return out + "</g>";
}

/** Paints the view into box, for the hour (0-24, with fractions) and a weather code */
export function drawView(box, hour, code, narrow) {
  const phase = phaseAt(hour);
  const L = LIGHT[phase];
  // redraw when the light, the weather or the sun's place changes (every half hour)
  const sig = phase + "|" + code + "|" + Math.round(hour * 2) + "|" + !!narrow;
  box.parentNode.classList.toggle("is-dusk", L.dark);
  box.parentNode.setAttribute("data-light", phase);
  // each view keeps its own note of what it shows (the display has three)
  if (box.getAttribute("data-sig") === sig) return;
  box.setAttribute("data-sig", sig);
  const s = sky(L, phase, hour, code);
  box.innerHTML =
    '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="mv-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + L.sky[0] + '"/><stop offset=".6" stop-color="' + L.sky[1] + '"/><stop offset="1" stop-color="' + L.sky[2] + '"/></linearGradient>' +
    '<radialGradient id="mv-skyc"><stop offset="0" stop-color="' + L.sky[0] + '"/><stop offset="1" stop-color="' + L.sky[0] + '"/></radialGradient>' +
    '<linearGradient id="mv-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + L.sea[0] + '"/><stop offset="1" stop-color="' + L.sea[1] + '"/></linearGradient>' +
    (L.glow ? '<radialGradient id="mv-glow"><stop offset="0" stop-color="' + L.glow + '" stop-opacity=".95"/><stop offset=".35" stop-color="' + L.glow + '" stop-opacity=".45"/><stop offset="1" stop-color="' + L.glow + '" stop-opacity="0"/></radialGradient>' : "") +
    "</defs>" +
    s.svg +
    sea(L, s.sx, s.sunY, s.moon) +
    // on a phone the village sits smaller in the corner, clear of the greeting
    (narrow ? '<g transform="translate(360 78) scale(.7)">' + village(L) + "</g>" : village(L)) +
    (rainy(code) ? rain() : "") +
    "</svg>";
}
