# Troubleshooting

Start with the line that matches what you see.

## The screen

**It went to sleep.**
On an iPad or other touch screen, Marco keeps the screen on with a silent
looping video, and the video can only start after a tap. Each time the
browser itself reloads the page you'll see **"tap once to keep the screen
on"**: tap once and it stays on until the next time the browser restarts.
Marco's own updates don't need another tap, because they reload only the
inner page. On a computer, Marco can't keep the screen on: set the
computer's power settings so the screen doesn't sleep while plugged in. On
Android, see [Devices](devices.md#android-tablets-and-phones) for the
Stay awake option.

**It's dark, with only a dim clock.**
That's the night screen. Check its hours on the remote (Night screen), or
turn it off.

**It's black, or the wallpaper's missing, with a small "no internet" note.**
The display can't reach the internet. Marco keeps showing what it has and
brings the wallpaper back by itself once the connection returns. If your
other devices are fine, turn the display's Wi-Fi off and on, or restart the
router. To see whether the display is reaching your server at all:

```sh
bunx wrangler d1 execute desk --remote --command "SELECT * FROM desk_seen ORDER BY at DESC"
```

Each row is a kind of browser and when it last checked in.

**It says "no key: open this page from the link with the key in it".**
Open the display link (the one ending in `#key=…`) once on that device. It
then remembers the key. Private or incognito tabs forget it.

**It says "this key doesn't work any more".**
The key was deleted, or the database was replaced. Make a new one with
`bun run keys read "display"` and open its link.

**The wallpaper stutters.**
Older devices draw the wallpapers on the CPU. Try another wallpaper
(shimmer and pond are tuned for old iPads), or dim the background.

**Things sit under the frame's mat.**
Turn on fit to frame on the remote and set each edge's millimetres until
the guide line meets the mat. See [Building the frame](devices.md#building-the-frame).

## Touch and sound

**Taps and swipes do nothing.**
Reload the page once (remote → Reload), then tap once. If Guided Access is
on, check the touch areas weren't turned off when you started it.

**The timer chime doesn't ring.**
Browsers only play sound after a touch. Tap the display once after it
loads (the "tap once" tap counts), and check the device isn't muted or on
silent.

## The remote

**A setting I picked jumps back.**
An old remote tab may be open somewhere. Close other copies of the remote
and reload. Current versions reload old tabs by themselves.

**The remote says forbidden.**
You're using the display link, or an old key. Open the remote link (it
ends in `/desk/remote#key=…`).

**A photo won't upload.**
Marco keeps at most 100 photos of up to 1 MB each (after resizing). Delete
a few on the remote. Very large HEIC photos can take a while to convert on
an old phone.

## Weather and Spotify

**No weather.**
The city's coordinates are missing. Run `bun run setup --city "Your City"`
again, or set `WEATHER_LAT` and `WEATHER_LON` in `wrangler.jsonc` and
`bun run deploy`.

**No song, or the buttons don't work.**
See [Spotify](spotify.md#if-somethings-off).

## Setup and deploys

**`bun run setup` stops at the Cloudflare login.**
Run `bunx wrangler login` on its own, finish the sign-in in your browser,
then run setup again. It picks up where it left off: an existing database
is reused.

**The display didn't pick up my changes.**
It checks for a new version every few minutes and reloads once it's idle
(home or photos, no timer, settings closed). Or use Reload on the remote.

**I want to start over.**
`bunx wrangler d1 execute desk --remote --file worker/desk.sql` is safe to
run again (it only creates what's missing). To wipe everything, delete the
`desk` database in the Cloudflare dashboard and run `bun run setup`.
