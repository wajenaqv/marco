# Spotify

Optional. With Spotify connected, Marco shows the song you're playing (or
the last one you played), its album cover, and play, pause and skip buttons.

- **Showing the song** works on any Spotify account.
- **Play, pause and skip** need Spotify Premium, and control whichever
  device Spotify is playing on (your phone, a speaker, a computer).

## Connect it

You'll make a small Spotify app of your own. It takes about five minutes and
costs nothing.

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard),
   sign in, and **Create app**. Any name and description.
2. For **Redirect URI**, enter exactly:

   ```
   http://127.0.0.1:8888/callback
   ```

3. Tick **Web API**, agree to Spotify's terms and save.
4. Open the app's **Settings**. You'll need its **Client ID** and **Client
   secret** in a moment.
5. In the Marco folder, run:

   ```sh
   bun run spotify
   ```

   Paste the client ID and secret when it asks. It prints a link: open it,
   sign in to Spotify and approve. The script then saves three secrets on
   your Cloudflare Worker (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
   `SPOTIFY_REFRESH_TOKEN`). Nothing is written to disk.

The display picks the song up within a few seconds. No redeploy needed.

The sign-in asks for three permissions: what's playing now, what you played
recently (for when nothing is playing), and controlling playback (for the
buttons).

## Using it

- **Home**: the song shows in a corner, with its cover drawn as ASCII art, as
  the cover itself, or with no cover (remote → Now playing). Show it always,
  only when the song changes, or never.
- **A tap** on home or photos fades in play, pause and skip.
- **The song's name** opens the **music** screen: big cover, progress bar and
  big buttons. Add the music screen to the row on the remote's Look tab (Screens card).
- **Spotify Jam**: start a Jam in the Spotify app, copy its invite link, and
  paste it on the remote. The display's Wi-Fi screen turns it into a QR code
  guests can scan. It clears itself after 6 hours.

## If something's off

| What you see | Why, and what to do |
| --- | --- |
| No song at all | Spotify isn't connected yet. Run `bun run spotify`. |
| "checking spotify…" for a long time | The Worker can't reach Spotify. Check the three secrets exist: `bunx wrangler secret list` |
| "play and skip need a one-time spotify sign-in" | The sign-in was made without the playback permission. Run `bun run spotify` again. |
| "needs spotify premium" | Showing the song works on a free account; the buttons don't. |
| "play something on spotify first" | Spotify has no active device. Start a song anywhere, then the buttons work. |
| It stopped working after months | Spotify can expire the sign-in. Run `bun run spotify` again. |

## Turning it off

Delete the three secrets in the Cloudflare dashboard (your Worker → Settings →
Variables and secrets), or with `bunx wrangler secret delete <name>`. You can
also remove the app on Spotify's dashboard, and remove its access on
[spotify.com/account/apps](https://www.spotify.com/account/apps/).
