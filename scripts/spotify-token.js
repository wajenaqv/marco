// One-time helper: get the Spotify refresh token that /api/now-playing uses.
//
// 1. Create an app at https://developer.spotify.com/dashboard with the
//    redirect URI  http://127.0.0.1:8888/callback  (Web API).
// 2. In PowerShell, from the repo folder:
//      $env:SPOTIFY_CLIENT_ID = "your client id"
//      $env:SPOTIFY_CLIENT_SECRET = "your client secret"
//      bun scripts/spotify-token.js
// 3. Open the printed link, log in and agree. The refresh token is printed
//    here in your terminal. Put the three values in Cloudflare as secrets
//    (Workers -> your Worker -> Settings -> Variables and secrets):
//    SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN.
//
// Nothing is saved to disk; the secrets only ever appear in your terminal.

const id = process.env.SPOTIFY_CLIENT_ID;
const secret = process.env.SPOTIFY_CLIENT_SECRET;
if (!id || !secret) {
  console.error("Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET first (see the top of this file).");
  process.exit(1);
}

const REDIRECT = "http://127.0.0.1:8888/callback";
// reading the song, plus play, pause and skip from the desk page
const SCOPES = "user-read-currently-playing user-read-recently-played user-modify-playback-state";
const state = crypto.randomUUID();
const authorize = `https://accounts.spotify.com/authorize?${new URLSearchParams({ client_id: id, response_type: "code", redirect_uri: REDIRECT, scope: SCOPES, state })}`;

const page = (text) => new Response(`<!doctype html><meta charset="utf-8"><body style="font:16px monospace;background:#000;color:#33ff99;padding:2rem">${text}</body>`, { headers: { "content-type": "text/html; charset=utf-8" } });

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 8888,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname !== "/callback") return new Response("not found", { status: 404 });
    if (url.searchParams.get("state") !== state) return page("State mismatch. Run the script again.");
    const error = url.searchParams.get("error");
    if (error) return page(`Spotify said: ${error}. Run the script again.`);
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: url.searchParams.get("code"), redirect_uri: REDIRECT }),
    });
    const data = await res.json();
    if (!res.ok || !data.refresh_token) {
      console.error("Token exchange failed:", data);
      setTimeout(() => process.exit(1), 300);
      return page("Something went wrong. Check your terminal.");
    }
    console.log("\nSPOTIFY_REFRESH_TOKEN (add it to Cloudflare as a secret):\n");
    console.log(data.refresh_token);
    console.log("\nDone. You can close the browser tab.");
    setTimeout(() => {
      server.stop();
      process.exit(0);
    }, 300);
    return page("Done. Copy the refresh token from your terminal, then close this tab.");
  },
});

console.log("Open this link, log in to Spotify and agree:\n");
console.log(authorize);
console.log("\nWaiting for Spotify on http://127.0.0.1:8888/callback ...");
