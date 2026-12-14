// Keeps the iPad's screen on (the page is the iPad's whole job, and Guided
// Access with Auto-Lock "Never" still lets it sleep). iOS 12 has no wake lock,
// but it keeps the screen on while a video with sound plays, so a tiny silent
// video plays all the time. Two catches, as in NoSleep.js (its video is used
// here): a video with the loop attribute doesn't count, so it skips back
// before its end instead, and iOS lets a page start a video with sound only
// from a touch. After that one touch iOS lets the same video play on by itself
// (after the screen wakes, say), but a reload makes a new video, which needs
// a new touch. So on the iPad this video lives in the host page (host.js),
// which never reloads: the desk itself reloads inside it.
//
// keepAwake(needTap): needTap(true) while the video isn't playing with sound
// (a touch is needed), needTap(false) once it is. It also starts the video
// muted, in case that's enough for iOS, and tries sound first without a
// touch, in case iOS allows it.
import { mp4 } from "nosleep.js/src/media.js";

let video = null, blessed = false, report = () => {};

function make() {
  video = document.createElement("video");
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.setAttribute("aria-hidden", "true");
  video.setAttribute("data-host", "");
  // in the page (iOS may not play one that isn't), but too small and faint to see
  video.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1";
  const source = document.createElement("source");
  source.src = mp4;
  source.type = "video/mp4";
  video.appendChild(source);
  video.addEventListener("timeupdate", () => {
    if (video.currentTime > 0.5) video.currentTime = Math.random() * 0.4;
  });
  ["playing", "pause", "volumechange"].forEach((n) => video.addEventListener(n, () => setTimeout(say, 0)));
  document.body.appendChild(video);
}

const good = () => !!video && !video.paused && !video.muted;
function say() {
  report(!good());
}

// play() as iOS allows it: done(true) if it plays
function tryPlay(done) {
  let p;
  try {
    p = video.play();
  } catch (e) {
    return done(false);
  }
  if (p && p.then) p.then(() => done(true), () => done(false));
  else setTimeout(() => done(!video.paused), 300);
}

// without a touch: with sound if iOS lets it, else muted
function play() {
  if (!video) make();
  if (good()) return say();
  video.muted = false;
  tryPlay((ok) => {
    if (ok && !video.muted) {
      blessed = true;
      return say();
    }
    if (blessed) return say(); // iOS paused it for now (a call); the next try starts it again
    video.muted = true;
    tryPlay(say);
  });
}

// from a touch: start it with sound (this must run inside the touch's handler)
export function wake() {
  if (!video) make();
  if (good()) return;
  video.muted = false;
  tryPlay((ok) => {
    if (ok) blessed = true;
    say();
  });
}

export function keepAwake(needTap) {
  if (needTap) report = needTap;
  play();
  // with no host, any touch on the page is the touch
  if (!needTap) {
    document.addEventListener("touchend", wake, true);
    document.addEventListener("click", wake, true);
  }
  document.addEventListener("visibilitychange", () => document.hidden || play());
  addEventListener("pageshow", play);
  // if iOS paused it (a call, another app's sound, the screen waking), start it again
  setInterval(play, 15000);
}
