// The Wi-Fi screen's QR code: guests scan it with a phone camera to join the
// home Wi-Fi. The network's details come from /api/desk/wifi with the iPad's
// key (worker/index.js keeps them in the D1 database, never in this repo); this
// file only turns them into a code and draws it.
//
// The code is the standard Wi-Fi form, WIFI:T:WPA;S:<name>;P:<password>;;
// (or WIFI:T:nopass;S:<name>;; with no password),
// with \ ; , : and " escaped, at error correction level H (the most spare, so
// the dots and the shimmer can't break it). It's drawn the Afterglow way, in
// shimmer's colours: dark water-coloured dots on a light glint-coloured patch,
// the three corner squares solid and plain, and 4 modules of quiet margin.

import qrcode from "qrcode-generator";

// shimmer's own two colours (afterglow palettes.js, SHIMMER.natural)
const LIGHT = "#fff3d6"; // the glint, a touch lighter, for the patch
const DARKS = ["#0a3a4d", "#0d4d66", "#08303f"]; // the water, three depths
const FINDER = "#062530";
export const QUIET = 4; // modules of empty margin round the code

/** \ ; , : and " get a backslash in front, as the Wi-Fi QR form needs */
export function escapeWifi(s) {
  return String(s).replace(/([\\;,:"])/g, "\\$1");
}

/** the text the code holds: T:WPA with the password (a phone works out WPA2
 *  or WPA3 by itself), or T:nopass for a network with no password */
export function wifiText(w) {
  if (w.sec === "open") return "WIFI:T:nopass;S:" + escapeWifi(w.ssid) + ";;";
  return "WIFI:T:WPA;S:" + escapeWifi(w.ssid) + ";P:" + escapeWifi(w.pass) + ";;";
}

/** the code's modules: m[row][col] true for dark. Level H; UTF-8 bytes */
export function wifiMatrix(text) {
  const qr = qrcode(0, "H");
  // the library takes one byte a character: hand it the UTF-8 bytes that way,
  // so a name with emoji or accents still comes out right
  qr.addData(unescape(encodeURIComponent(text)), "Byte");
  qr.make();
  const n = qr.getModuleCount();
  const m = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) row.push(qr.isDark(r, c));
    m.push(row);
  }
  return m;
}

// the three 7x7 corner squares, which phones find first
function inFinder(n, r, c) {
  return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
}

// a steady pseudo-random number per module, so the dots' shades don't move
function hash(r, c) {
  let h = (r * 374761393 + c * 668265263) | 0;
  h = Math.imul ? Math.imul(h ^ (h >>> 13), 1274126177) : (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Draws the code on a 2D context, size px square, margin included. The light
 * patch fills the square; the corner squares are always solid and plain.
 *   tiles   soft-cornered squares with shimmer's water running across them
 *           (the default; settings.qr in shared.js picks the look)
 *   dots    round dots in shimmer's water colours
 */
export function drawWifi(ctx, m, size, style) {
  const n = m.length, total = n + QUIET * 2, u = size / total;
  ctx.fillStyle = LIGHT;
  ctx.fillRect(0, 0, size, size);
  let wash = null;
  if (style !== "dots") {
    wash = ctx.createLinearGradient(0, 0, size, size);
    wash.addColorStop(0, "#08303f");
    wash.addColorStop(0.45, "#0d4d66");
    wash.addColorStop(0.7, "#0b3f55");
    wash.addColorStop(1, "#1f2f3a");
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!m[r][c] || inFinder(n, r, c)) continue;
      const x = (c + QUIET) * u, y = (r + QUIET) * u;
      if (wash) {
        ctx.fillStyle = wash;
        roundRect(ctx, x + u * 0.06, y + u * 0.06, u * 0.88, u * 0.88, u * 0.28);
      } else {
        ctx.fillStyle = DARKS[Math.floor(hash(r, c) * DARKS.length)];
        ctx.beginPath();
        ctx.arc(x + u / 2, y + u / 2, u * 0.47, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // the corner squares: solid, square, unstyled
  [[0, 0], [0, n - 7], [n - 7, 0]].forEach((p) => {
    const x = (p[1] + QUIET) * u, y = (p[0] + QUIET) * u;
    ctx.fillStyle = FINDER;
    ctx.fillRect(x, y, 7 * u, 7 * u);
    ctx.fillStyle = LIGHT;
    ctx.fillRect(x + u, y + u, 5 * u, 5 * u);
    ctx.fillStyle = FINDER;
    ctx.fillRect(x + 2 * u, y + 2 * u, 3 * u, 3 * u);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.fill();
}
