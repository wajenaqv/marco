# Features

Everything here is set from the **remote** (the second link that setup gives
you), on your phone or computer. The display picks changes up within a few
seconds. On the display itself, press and hold anywhere to open its own
settings.

For a tour of the remote itself, tab by tab, see [The remote](remote.md).

## Screens

The display has a row of screens you swipe between, left and right:

| Screen | What it shows |
| --- | --- |
| **Home** | The wallpaper, the clock, the weather and what's playing |
| **Photos** | Your photos, one at a time |
| **Up next** | Birthdays, anniversaries and plans coming up |
| **Music** | Big album cover, song, progress bar and play, pause and skip |

Home is always in the row. On the remote's **Look** tab, the **Screens** card, you choose which
others are in it and their order, what a swipe up and a swipe down bring
(the **timer**, the **Wi-Fi** code, or nothing), and which screen the display
goes back to after a while (where it was, home, or photos).

The remote can also jump the display straight to any screen.

On a computer, the arrow keys move between screens and **S** opens settings.

## Home

- **Wallpapers**: ten moving backgrounds. See [Wallpapers](wallpapers.md).
- **Clock styles**: plain, block, extruded, flip-dot and words (the time
  written out). A big clock option, 12 or 24 hours.
- **Clock position**: any corner or the centre. It can **drift** slowly or
  **switch corners** every 15 minutes, hour or 3 hours, so nothing sits in one
  spot for months.
- **Weather**: the temperature and humidity for your city, with a note when
  the air is dusty or hazy, from [Open-Meteo](https://open-meteo.com) (free,
  no key).
- **Now playing**: the song on your Spotify, always or only when it changes,
  with its album cover drawn as ASCII art, as the cover itself, or not at all.
  A tap shows play, pause and skip. See [Spotify](spotify.md).
- **Coming up**: a line for what's on soon (within 1 day, 3 days, a week or 2
  weeks).

## Photos

Upload photos on the remote, and the display shows them one at a time, each
for 15 seconds, a minute, 5 minutes or 30 minutes.

- iPhone photos (HEIC) are converted in your browser before upload.
- Each photo is resized to fit 2048 x 1536 pixels and kept under 1 MB.
- A crop editor on the remote sets what part of each photo shows. Its preview is a 4:3 screen, like an iPad's, so on other shapes the edges differ a little.
- Up to 100 photos, stored in your own free Cloudflare D1 database.

## Up next

A list of dates you care about. Add them on the remote:

- **Yearly** dates, like birthdays and anniversaries (just the month and day).
- **One-off** plans, with a start and an optional end date.

The list counts the days down. Up next can also be its own screen in the row.

## Timer

Pick 1, 5, 10, 15, 25, 45 or 60 minutes on the remote or on the display. A
big countdown shows, and a soft rising chime rings at the end.

On iPads and other touch screens, the chime can only play once you've tapped
the display since it last loaded (browsers block sound until you touch the
page). The "tap once to keep the screen on" tap counts.

## Wi-Fi code

Save your guest Wi-Fi on the remote, and the display shows a QR code guests
can scan to join. Two looks: shimmer tiles or dots. Works for networks with or
without a password.

You can also paste a **Spotify Jam** invite link, and the code becomes one
guests scan to add songs. A Jam link lapses after 6 hours.

## Dimming and night

- **Dim** the whole screen (off, low, medium, high), or only the
  **background**, so the clock stays bright.
- **Night screen**: between the hours you set (11 pm to 7 am by default), the
  display goes black with a dim clock, and lights up for a minute when
  touched. A page can't turn the backlight off, so this is as dark as it gets.

## Fit to frame

If the screen sits behind a mat in a picture frame, turn on fit to frame and
set how many millimetres the mat covers at each edge. The display shows a
guide line while you change them. The clock, text and photos then stay
inside the visible window, while the wallpaper fills the whole screen. See
[Building the frame](devices.md#building-the-frame).

## Orientation

Auto, or lock to portrait or landscape. **Flip** turns it upside down, for
when the cable has to come out of the top.

## Staying up to date

- **Settings are saved on your server**, so the remote, the display and any
  second display all agree. Changes are sent as small patches, so an old tab
  can't overwrite newer settings.
- **The display updates itself.** After you deploy a new version, it notices
  within a few minutes and reloads once it's idle (on home or photos, with no
  timer running and settings closed).
- **Reload** from the remote if you ever need to.
- **Offline note**: if the display loses its internet connection, a small note
  says so, and it carries on with what it has.

## Try it without a server

`bun run dev`, then open `http://localhost:5173/desk/?demo` and
`http://localhost:5173/desk/remote?demo` side by side. Demo mode uses sample
data and saves changes in your browser only.
