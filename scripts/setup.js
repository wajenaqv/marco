// Marco setup: everything from a fresh clone to a working desk, in one go.
//
//   bun run setup                      asks a couple of questions
//   bun run setup --city "Lisbon"      no questions (good for AI agents)
//
// What it does, in order (each step is skipped if it's already done):
//   1. signs Wrangler in to your Cloudflare account (opens a browser once)
//   2. makes the D1 database "desk" and writes its id into wrangler.jsonc
//   3. creates the tables (worker/desk.sql)
//   4. looks up your city for the weather and writes it into wrangler.jsonc
//   5. builds and deploys the site
//   6. makes two keys, one for the display and one for the remote, and prints
//      the two links to open (also saved to marco-links.txt, which git ignores)
//
// Options: --city "<name>"  --skip-deploy  --skip-keys  --yes (no questions;
// needs --city, or keeps the weather already set)
//
// Spotify is a separate, optional step afterwards: bun run spotify

import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const DB = "desk";
const CONFIG = "wrangler.jsonc";
const LINKS = "marco-links.txt";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null;
};
const quiet = flag("yes") || !process.stdin.isTTY;

const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;
const step = (n, s) => console.log(`\n${bold(`${n}.`)} ${bold(s)}`);
const ok = (s) => console.log(`   ${green("✓")} ${s}`);
const fail = (s) => {
  console.error(`\n   ✗ ${s}\n`);
  process.exit(1);
};

// What to do about Wrangler errors a first-time Cloudflare user is likely to hit
function hint(out) {
  if (/more than one account|multiple accounts/i.test(out))
    return "\n   Your login can see more than one Cloudflare account. Pick one: copy its Account ID from `bunx wrangler whoami`,\n   then run `CLOUDFLARE_ACCOUNT_ID=<id> bun run setup` (PowerShell: `$env:CLOUDFLARE_ACCOUNT_ID=\"<id>\"; bun run setup`).";
  if (/workers\.dev/i.test(out) && /subdomain/i.test(out))
    return "\n   Your account has no workers.dev subdomain yet. Open https://dash.cloudflare.com, go to Workers & Pages,\n   and choose a subdomain when it asks (any name). Then run `bun run setup` again.";
  if (/authentication error|not authenticated|code: 10000/i.test(out))
    return "\n   Cloudflare didn't accept the sign-in. Run `bunx wrangler login` again, then `bun run setup`.";
  return "";
}

// Runs Wrangler from this project's node_modules (falls back to bunx/npx).
function wrangler(argv, { show = false, input } = {}) {
  const local = existsSync("node_modules/.bin/wrangler");
  const win = process.platform === "win32";
  const cmd = local ? (win ? "node_modules\\.bin\\wrangler.cmd" : "node_modules/.bin/wrangler") : "npx";
  const full = local ? argv : ["--yes", "wrangler", ...argv];
  const res = spawnSync(cmd, full, {
    encoding: "utf8",
    stdio: show ? "inherit" : ["pipe", "pipe", "pipe"],
    input,
    shell: win,
  });
  return { code: res.status, out: `${res.stdout || ""}${res.stderr || ""}` };
}

let rl = null;
async function ask(q, fallback) {
  if (quiet) return fallback;
  rl ??= createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question(`   ${q} `)).trim();
  return a || fallback;
}

const readConfig = () => readFileSync(CONFIG, "utf8");
const writeConfig = (t) => writeFileSync(CONFIG, t);

console.log(bold("\nMarco setup\n") + dim("Turns this folder into your own desk display on Cloudflare's free plan."));

if (!existsSync("node_modules")) {
  step(0, "Installing packages");
  const res = spawnSync(process.platform === "win32" ? "bun.exe" : "bun", ["install"], { stdio: "inherit" });
  if (res.status !== 0) {
    const npm = spawnSync("npm", ["install"], { stdio: "inherit", shell: process.platform === "win32" });
    if (npm.status !== 0) fail("Couldn't install packages. Run `bun install` and try again.");
  }
  ok("packages installed");
}

// 1. Cloudflare sign-in
step(1, "Cloudflare account");
let who = wrangler(["whoami"]);
if (/not authenticated|You are not logged in/i.test(who.out) || who.code !== 0) {
  console.log("   A browser window opens to sign in to Cloudflare (a free account is enough).");
  wrangler(["login"], { show: true });
  who = wrangler(["whoami"]);
  if (who.code !== 0 || /not authenticated|not logged in/i.test(who.out)) fail("Not signed in to Cloudflare. Run `bunx wrangler login`, then this again.");
}
ok("signed in to Cloudflare");

// 2. D1 database
step(2, "Database");
let config = readConfig();
if (config.includes("YOUR_D1_DATABASE_ID")) {
  let id = null;
  const made = wrangler(["d1", "create", DB]);
  id = (made.out.match(/database_id["'\s:=]+["']?([0-9a-f-]{36})/i) || [])[1];
  if (!id) {
    // already made on an earlier run: find it in the list
    const list = wrangler(["d1", "list", "--json"]);
    try {
      const rows = JSON.parse(list.out.slice(list.out.indexOf("[")));
      id = (rows.find((r) => r.name === DB) || {}).uuid || null;
    } catch {}
  }
  if (!id) fail(`Couldn't make the database. Wrangler said:\n${made.out}${hint(made.out)}`);
  writeConfig(config.replace("YOUR_D1_DATABASE_ID", id));
  ok(`database "${DB}" ready, id saved in ${CONFIG}`);
} else ok(`database already set in ${CONFIG}`);

// 3. tables
step(3, "Tables");
const schema = wrangler(["d1", "execute", DB, "--remote", "--file", "worker/desk.sql", "--yes"]);
if (schema.code !== 0) fail(`Couldn't create the tables. Wrangler said:\n${schema.out}${hint(schema.out)}`);
ok("tables created (or already there)");

// 4. weather
step(4, "Weather");
let city = option("city");
if (!city && !quiet) city = await ask("Which city is the display in? (for the weather, e.g. Lisbon)", "");
if (city) {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(city)}`);
  const place = res.ok ? ((await res.json()).results || [])[0] : null;
  if (!place) fail(`Couldn't find "${city}". Try a bigger nearby city, or set WEATHER_LAT and WEATHER_LON in ${CONFIG} by hand.`);
  config = readConfig()
    .replace(/"WEATHER_LAT":\s*"[^"]*"/, `"WEATHER_LAT": "${place.latitude.toFixed(2)}"`)
    .replace(/"WEATHER_LON":\s*"[^"]*"/, `"WEATHER_LON": "${place.longitude.toFixed(2)}"`)
    .replace(/"WEATHER_TZ":\s*"[^"]*"/, `"WEATHER_TZ": "${place.timezone || "auto"}"`);
  writeConfig(config);
  ok(`weather for ${place.name}${place.country ? ", " + place.country : ""} (${place.timezone || "auto"})`);
} else ok(`keeping the weather location already in ${CONFIG}`);

// 5. deploy
let site = null;
if (!flag("skip-deploy")) {
  step(5, "Deploy");
  const build = spawnSync(process.platform === "win32" ? "node_modules\\.bin\\vite.cmd" : "node_modules/.bin/vite", ["build"], {
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  if (build.status !== 0) fail("The build failed (see above).");
  ok("built");
  const dep = wrangler(["deploy"]);
  if (dep.code !== 0) fail(`Deploy failed. Wrangler said:\n${dep.out}${hint(dep.out)}`);
  site = (dep.out.match(/https:\/\/[^\s]+\.workers\.dev/) || [])[0] || null;
  ok(site ? `live at ${site}` : "deployed (find the address in the Cloudflare dashboard)");
}

// 6. keys
if (!flag("skip-keys")) {
  step(6, "Keys");
  const make = (role, label) => {
    const key = randomBytes(24).toString("base64url");
    const hash = createHash("sha256").update(key).digest("hex");
    const res = wrangler(["d1", "execute", DB, "--remote", "--yes", "--command", `INSERT INTO desk_keys (hash, label, role) VALUES ('${hash}', '${label}', '${role}')`]);
    if (res.code !== 0) fail(`Couldn't save the ${label} key. Wrangler said:\n${res.out}`);
    return key;
  };
  const read = make("read", "display");
  const control = make("control", "remote");
  const base = site || "https://<your site>";
  const display = `${base}/desk/#key=${read}`;
  const remote = `${base}/desk/remote#key=${control}`;
  writeFileSync(LINKS, `Marco links. Keep these private: anyone with a link can see (display) or change (remote) your desk.\n\nDisplay: ${display}\nRemote:  ${remote}\n`);
  ok(`two keys made (only their hashes are stored); links saved to ${LINKS}`);
  console.log(`\n   ${bold("On the display")} (old tablet, laptop or phone), open in its browser:\n   ${display}`);
  console.log(`\n   ${bold("On your computer or phone")}, open the remote:\n   ${remote}`);
}

console.log(`\n${green(bold("Done."))} Next: add your dates and photos on the remote. Spotify is optional: ${bold("bun run spotify")}.`);
console.log(dim("Full guide: docs/README.md\n"));
rl?.close();
