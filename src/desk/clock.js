// Draws the desk clock in one of AfterGlow's styles (afterglow/clockstyles.js,
// copied unchanged): rows of characters in a <pre>, the faint ones (unlit
// dots, depth) in a dimmer span. "text" is the plain clock, in HTML.
import { clockGrid, everyOf } from "./afterglow/clockstyles.js";

const ADVANCE = 0.6; // JetBrains Mono: each character is 0.6 em wide
const LINE = 1.05; // and the rows 1.05 em apart (the <pre>'s line-height)

/** How often the style changes while shown, ms (0: only with the minute) */
export const refreshOf = (style) => (style === "text" ? 0 : everyOf(style));

/** Draw the time into box, filling at most w x h px; h24 for 13:05 */
export function drawClock(box, style, d, w, h, h24) {
  while (box.firstChild) box.removeChild(box.firstChild);
  const two = (n) => (n < 10 ? "0" : "") + n;
  const text = (h24 ? two(d.getHours()) : d.getHours() % 12 || 12) + ":" + two(d.getMinutes());
  const ampm = h24 ? "" : d.getHours() < 12 ? "am" : "pm";
  if (style === "text") {
    box.className = "desk-time";
    box.appendChild(document.createTextNode(text));
    if (ampm) {
      const a = document.createElement("span");
      a.className = "desk-ampm";
      a.textContent = ampm;
      box.appendChild(a);
    }
    box.style.fontSize = "";
    return;
  }
  const g = clockGrid(style, text, d.getTime(), true);
  const cols = g.reduce((n, r) => Math.max(n, r.length), 0);
  const pre = document.createElement("pre");
  pre.className = "desk-grid";
  g.forEach((cells, y) => {
    let run = "", dim = -1;
    const flush = () => {
      if (!run) return;
      if (dim) {
        const s = document.createElement("span");
        s.className = "desk-faint";
        s.textContent = run;
        pre.appendChild(s);
      } else pre.appendChild(document.createTextNode(run));
      run = "";
    };
    cells.forEach((c) => {
      const isDim = c[1] ? 1 : 0;
      if (isDim !== dim) {
        flush();
        dim = isDim;
      }
      run += c[0];
    });
    flush();
    if (y < g.length - 1) pre.appendChild(document.createTextNode("\n"));
  });
  box.className = "desk-time is-grid";
  box.style.fontSize = Math.max(4, Math.floor(Math.min(w / (cols * ADVANCE), h / (g.length * LINE)))) + "px";
  box.appendChild(pre);
}
