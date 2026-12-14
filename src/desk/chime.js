// The timer's chime. iOS lets a page make sound only from a touch, and only
// from the end of one (touchend or click; touchstart doesn't count since
// iOS 9), so unlock() is called there. On the iPad the sound lives in the
// host page (host.js), which never reloads: its "tap once to keep the screen
// on" touch unlocks it for good, and the desk in its frame asks it to ring.
//
// A chime that rises four notes, again and again for 6 seconds; a touch, or
// the remote's stop, ends it. Square and triangle waves together, high up
// where the iPad's small speaker is loudest, through a compressor so it can
// be loud without crackling. Still follows the iPad's own volume.
let audio = null, ringing = [];

export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!audio) audio = new AC();
    else if (audio.state === "running") return; // already unlocked: leave it be
    if (audio.resume) audio.resume();
    // a silent sound played inside the touch is what wakes it on iOS
    const b = audio.createBuffer(1, 1, 22050), src = audio.createBufferSource();
    src.buffer = b;
    src.connect(audio.destination);
    src.start(0);
  } catch (e) {}
}

const RING_FOR = 6; // seconds
const NOTES = [1047, 1319, 1568, 2093]; // C, E, G, high C

export function ring() {
  if (!audio) return false;
  quiet();
  try {
    if (audio.resume) audio.resume();
    const out = audio.createDynamicsCompressor ? audio.createDynamicsCompressor() : audio.createGain();
    out.connect(audio.destination);
    const start = audio.currentTime + 0.05;
    for (let bar = 0; bar * 0.9 < RING_FOR; bar++) {
      NOTES.forEach((f, i) => {
        const t0 = start + bar * 0.9 + i * 0.12;
        ["square", "triangle"].forEach((wave) => {
          const o = audio.createOscillator(), g = audio.createGain();
          o.type = wave;
          o.frequency.value = f;
          const peak = wave === "square" ? 0.5 : 0.9;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + (i === 3 ? 0.32 : 0.14));
          o.connect(g);
          g.connect(out);
          o.start(t0);
          o.stop(t0 + 0.36);
          ringing.push(o);
        });
      });
    }
    return true;
  } catch (e) {
    return false;
  }
}

export function quiet() {
  ringing.forEach((o) => {
    try {
      o.stop(0);
    } catch (e) {}
  });
  ringing = [];
}
