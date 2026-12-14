# Devices

Marco is a web page, so any device with a browser can show it. Open the
display link (from `bun run setup`, or see [Setup](setup.md#8-make-the-keys))
in the device's browser and leave it there.

What changes from device to device is how you keep the screen on and the
browser in front. This page covers that, then the frame build.

| Device | Status |
| --- | --- |
| iPad Air (1st gen), iOS 12 | Built for it and used daily |
| Desktop browsers (Chrome, Safari, Firefox, Edge) | Used for the remote and for trying the display |
| Newer iPads | Should work the same as the old one; not tested |
| Android tablets and phones | Should work: it's a standard web page; not tested |
| Old laptops and desktop computers | Works in any current browser; keep-awake is up to the computer |

If you run it on something new, an issue or a note in the README with how it
went helps the next person.

## How it decides what to do

On a **touch device**, the display link opens a small host page that holds
the page in a frame plus a tiny silent looping video. The video is what keeps
the screen on (old iOS has no other way for a page to do it). The first time
the page loads it shows **"tap once to keep the screen on"**: one tap starts
the video, and it keeps playing from then on, also when Marco updates itself,
because updates reload only the frame.

On a **computer** (no touch screen) there's no host page and no video. The
computer's own power settings decide when the screen sleeps.

Neither does any harm elsewhere: the video is invisible and silent, and
`?solo` at the end of the address skips the host page if you ever want to.

## iPad

Tested on a first-generation iPad Air on iOS 12.5 (Safari 12), the oldest
iPad Marco is written for. Newer iPads run the same page.

1. **Open the display link in Safari.** Not in a private tab: the page keeps
   its key in Safari's storage.
2. **Tap once** when it says "tap once to keep the screen on".
3. **Keep it charging.** It's meant to stay plugged in. A 90° Lightning cable
   makes it easier to hide in a frame.
4. **Lock it to Marco with Guided Access** (optional, recommended). It stops
   a stray swipe from leaving Safari:
   Settings → Accessibility → Guided Access → on. Then, on the Marco page,
   triple-click the Home button and tap Start. Triple-click again (and your
   passcode) to leave.
5. **Turn off notifications and sounds** you don't want popping up over the
   display (Do Not Disturb works well).
6. **Pick a bright wallpaper.** Old iPads have LCD screens, so mostly-black
   wallpapers look grey and washed out. Shimmer, pond, satin and marble suit
   them best; they're first in the list for that reason.
7. **Set the night screen** on the remote so it goes dark while you sleep. A
   page can't turn the backlight off, so the night screen is black with a dim
   clock instead.

The settings screen (press and hold) has a **fullscreen** button. On some iPads
Safari still keeps the thin status bar at the top; that's Safari, not Marco.

On an old iPad, the wallpapers draw on the CPU (iOS 12 has no WebGL2), at up
to 30 frames a second. They're tuned to look right at that speed.

## Android tablets and phones

Not tested yet, but nothing in Marco is iPad-only. It uses the same host page
and keep-awake video as the iPad.

1. **Open the display link in Chrome** and tap once when asked.
2. **Keep it plugged in.**
3. If the screen still sleeps, Android has a backup: Settings → About →
   tap Build number seven times to turn on Developer options, then Developer
   options → **Stay awake** (the screen stays on while charging).
4. **Keep Chrome in front** with Settings → Security → **App pinning**
   (the name differs a little between makers), then pin Chrome from the
   recent apps screen. A kiosk browser app such as Fully Kiosk Browser also
   works, and can start the page by itself after a restart.

Phones work the same way. The layout fits the screen, but the dates list and
the remote's photo crop editor are most comfortable on a tablet-sized screen.

## Laptops and desktop computers

An old laptop with its keyboard folded away, or a small monitor on a spare
computer, makes a good display.

1. **Open the display link** in Chrome, Edge, Firefox or Safari.
2. **Go fullscreen**: F11 on Windows and Linux, Control-Command-F on a Mac. Or
   start Chrome as a kiosk, which has no bars at all and no way to leave by
   accident:

   ```sh
   chrome --kiosk "https://<your site>/desk/"
   ```

   (On Windows the program is usually
   `"C:\Program Files\Google\Chrome\Application\chrome.exe"`; on a Mac,
   `open -a "Google Chrome" --args --kiosk "https://<your site>/desk/"`.)
3. **Stop the screen sleeping** in the computer's power settings while it's
   plugged in. Marco doesn't keep a computer awake by itself.
4. The keyboard works too: **arrow keys** move between screens, **S** opens
   settings.

Use the plain `/desk/` address once the display link has been opened in that
browser: the key is kept in the browser's storage.

## Building the frame

The original Marco lives in a cheap photo frame on a desk. Here's how it's
built. The same idea works for any tablet.

**You need:**

- a picture frame whose opening is a little bigger than the device (for a
  9.7-inch iPad, a 21 x 30 cm frame), ideally without the glass
- a mat (passe-partout) with a window about the size of the screen
- foam board, to make a pocket behind the mat
- tape that won't leave marks
- a right-angle charging cable

**Steps:**

1. Take the glass out. Touch works through the mat's window, and there's no
   glare.
2. Tape the device to the back of the mat, screen facing out through the
   window. Hide the Home button behind the mat if it has one.
3. Cut foam board to hold the device snug from behind, and leave a gap at the
   bottom for the cable.
4. On the remote, turn on **fit to frame** and set how many millimetres the
   mat covers at each edge. The display shows a guide line while you change
   them, so you can match the mat exactly. The clock and photos then stay
   inside the window.

Fit to frame works in millimetres on a first-generation iPad Air. Screens
with a different pixel density will be off a little, so treat the numbers as
a size to adjust until the guide line sits right.

**Hanging it instead:** a tablet wall mount does the same job without the
frame. Pick one that lets the cable in and keeps the device charging.

## The original build

This is the exact frame the first Marco runs in, on a desk at home. It cost
next to nothing beyond the iPad and a cable.

**Parts:**

- **Device:** a first-generation iPad Air (iOS 12.5, the newest it gets).
- **Frame:** IKEA RÖDALM, 21 x 30 cm, black. Used without its glass.
- **Mat:** the mat that comes with the frame, with its window showing
  the iPad's screen.
- **Back:** a piece of foam board cut to make a pocket that holds the iPad
  against the mat.
- **Tape:** to hold the iPad behind the mat.
- **Cable:** a 90° (right-angle) Lightning cable, so the plug doesn't push the
  iPad away from the mat, and a charger. It stays plugged in all the time.

**How it went together:**

1. The glass came out of the frame, so touch works through the window.
2. The iPad sits behind the mat, screen out, taped in place, with the Home
   button hidden behind the mat. It isn't reachable, so everything is done
   by touch on the screen or from the remote.
3. The foam-board pocket holds it from behind, and the right-angle cable
   leaves room for the plug.
4. On the iPad: Safari, the display link, Guided Access on, AssistiveTouch
   off, and one tap after each Safari restart so the screen stays on.

**Settings it runs with:**

| Setting | Value |
| --- | --- |
| Fit to frame | on: top 10 mm, bottom 10 mm, left 12 mm, right 12 mm |
| Orientation | auto |
| Wallpaper | shimmer (bright wallpapers suit its LCD screen better than dark ones) |
| Clock | words, bottom left |

The fit-to-frame numbers match how this mat overlaps this iPad. Use them as a
starting point and move them until the guide line sits on your mat's edge.

**Not recorded:** the mat window's exact size, the kind of tape, and which
edge the cable comes out of. Measure your own mat rather than relying on a
number here. A photo of the finished frame is welcome in this section.
