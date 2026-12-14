// Optional: connect Spotify, for the song on the desk and play, pause and skip.
//
//   bun run spotify
//
// Before you run it, create an app at https://developer.spotify.com/dashboard
// (any name), with the redirect URI  http://127.0.0.1:8888/callback  and the
// Web API ticked. Its Settings page shows the client ID and client secret.
//
// The script asks for those two (or reads SPOTIFY_CLIENT_ID and
// SPOTIFY_CLIENT_SECRET from the environment), prints a link to sign in to
// Spotify, and then stores all three values as Cloudflare secrets on your
// Worker (SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN).
// Nothing is written to disk. Add --print to only print the refresh token.
//
// Skip and pause need Spotify Premium; showing the song works on any account.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const printOnly = process.argv.includes("--print");
let id = process.env.SPOTIFY_CLIENT_ID;
let secret = process.env.SPOTIFY_CLIENT_SECRET;
if (!id || !secret) {
  if (!process.stdin.isTTY) {
    console.error("Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET first (see the top of this file).");
    process.exit(1);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log("Your Spotify app's Settings page (developer.spotify.com/dashboard) shows these two.\n");
  id ||= (await rl.question("Client ID: ")).trim();
  secret ||= (await rl.question("Client secret: ")).trim();
  rl.close();
  if (!id || !secret) process.exit(1);
}

function putSecret(name, value) {
  const win = process.platform === "win32";
  const local = existsSync("node_modules/.bin/wrangler");
  const cmd = local ? (win ? "node_modules\\.bin\\wrangler.cmd" : "node_modules/.bin/wrangler") : "npx";
  const argv = local ? ["secret", "put", name] : ["--yes", "wrangler", "secret", "put", name];
  const res = spawnSync(cmd, argv, { input: value, encoding: "utf8", shell: win });
  return res.status === 0;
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
    const finish = (code) =>
      setTimeout(() => {
        server.stop();
        process.exit(code);
      }, 300);
    if (printOnly) {
      console.log("\nSPOTIFY_REFRESH_TOKEN:\n");
      console.log(data.refresh_token);
      finish(0);
      return page("Done. Copy the refresh token from your terminal, then close this tab.");
    }
    console.log("\nSigned in. Saving the three secrets to your Cloudflare Worker...");
    const saved = [
      ["SPOTIFY_CLIENT_ID", id],
      ["SPOTIFY_CLIENT_SECRET", secret],
      ["SPOTIFY_REFRESH_TOKEN", data.refresh_token],
    ].every(([name, value]) => {
      const done = putSecret(name, value);
      console.log(`  ${done ? "✓" : "✗"} ${name}`);
      return done;
    });
    if (!saved) {
      console.log("\nSome secrets didn't save (is the Worker deployed? run `bun run setup` first).");
      console.log("Run `bun run spotify --print` to get the token and add the three in the Cloudflare dashboard.");
      finish(1);
      return page("Signed in, but saving to Cloudflare failed. Check your terminal.");
    }
    console.log("\nDone. The desk shows what's playing within a few seconds. You can close the browser tab.");
    finish(0);
    return page("Done. Spotify is connected; you can close this tab.");
  },
});

console.log("\nOpen this link, log in to Spotify and agree:\n");
console.log(authorize);
console.log("\nWaiting for Spotify on http://127.0.0.1:8888/callback ...");
