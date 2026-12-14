// The host page: on the iPad, /desk at the top level is only this. It holds
// the keep-awake video (awake.js) and shows the desk itself (desk.js) in a
// frame over the whole screen. New releases and the remote's "reload the
// iPad" reload that frame, never the host, so the video, started once by a
// touch, plays on and the screen stays on. Until it plays with sound, a
// clear cover over the frame takes the next touch for it, with a small note.
//
// HOST is this host's version: desk.js reloads the whole page (one touch
// needed again) only when its own HOST_V is newer, i.e. when this file
// changes in a way the iPad needs. 2: the host rings the timer's chime. 3: only
// the first tap is taken here; later touches pass through to the desk.
import { keepAwake, wake } from "./awake.js";
import { unlock, ring, quiet } from "./chime.js";

export const HOST = 3;

export function host() {
  window.deskHost = HOST;
  // the timer's chime, rung for the desk in the frame (chime.js)
  window.deskChime = { unlock, ring, quiet };
  // the desk's own touches (desk.js) start the video and the sound again, so
  // after the first tap this page never has to take a touch for itself
  window.deskWake = () => {
    wake();
    unlock();
  };
  const body = document.body;
  // the desk's own markup isn't used here
  Array.prototype.slice.call(body.children).forEach((n) => {
    if (n.tagName !== "SCRIPT") body.removeChild(n);
  });
  body.className = "desk-host";

  const css = document.createElement("style");
  css.textContent =
    "html,body.desk-host{margin:0;width:100%;height:100%;overflow:hidden;background:#000}" +
    // 1px with a min of 100%: old iOS otherwise widens a frame to its content
    ".desk-host-frame{position:fixed;top:0;left:0;width:1px;min-width:100%;height:1px;min-height:100%;border:0;display:block;background:#000}" +
    ".desk-host-cover{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2;display:none}" +
    ".desk-host-cover.is-on{display:block}" +
    // after the first tap the note may show again, but touches pass through to the desk
    ".desk-host-cover.is-note{display:block;pointer-events:none}" +
    ".desk-host-cover span{position:absolute;left:50%;bottom:28px;-webkit-transform:translateX(-50%);transform:translateX(-50%);" +
    "padding:8px 16px;border-radius:999px;background:rgba(0,0,0,0.55);color:rgba(255,255,255,0.85);" +
    "font:13px/1.3 -apple-system,Helvetica,sans-serif;white-space:nowrap}";
  document.head.appendChild(css);

  // the same page, inside: ?in=1 only so the address differs from this one
  // (a browser won't load a frame at its own page's address)
  const parts = location.href.split("#");
  const src = parts[0] + (parts[0].indexOf("?") < 0 ? "?" : "&") + "in=1" + (parts.length > 1 ? "#" + parts.slice(1).join("#") : "");
  const frame = document.createElement("iframe");
  frame.className = "desk-host-frame";
  frame.title = "desk";
  frame.setAttribute("scrolling", "no");
  frame.setAttribute("allow", "fullscreen; autoplay");
  frame.setAttribute("allowfullscreen", "");
  frame.setAttribute("webkitallowfullscreen", "");
  frame.src = src;
  body.appendChild(frame);

  const cover = document.createElement("div");
  cover.className = "desk-host-cover is-on";
  const note = document.createElement("span");
  note.textContent = "tap once to keep the screen on";
  cover.appendChild(note);
  body.appendChild(cover);
  let tapped = false;
  const take = (e) => {
    e.preventDefault(); // no click passes through to the desk underneath
    wake();
    unlock(); // the same touch lets the chime ring from now on
    tapped = true;
    cover.className = "desk-host-cover";
  };
  cover.addEventListener("touchend", take);
  cover.addEventListener("click", take);
  cover.addEventListener("touchmove", (e) => e.preventDefault());

  // Only the first tap is taken here. If the video stops again later, the
  // note shows but every touch still reaches the desk, which wakes it
  keepAwake((needTap) => {
    cover.className = "desk-host-cover" + (needTap ? (tapped ? " is-note" : " is-on") : "");
  });
}
