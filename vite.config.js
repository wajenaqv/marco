// The iPad desk display (desk/, served at /desk/; code in src/desk/)
// and its remote (desk/remote.html, served at /desk/remote). The Worker in
// worker/index.js answers /api/*.
import { defineConfig } from "vite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const page = (p) => new URL(p, import.meta.url).pathname;
const root = fileURLToPath(new URL(".", import.meta.url));

// Cloudflare serves /desk/remote from desk/remote.html and /desk/ from
// desk/index.html. Do the same in `bun run dev` and `bun run preview`.
function cleanUrls() {
  const rewrite = (dir) => (req, _res, next) => {
    const [path, query] = req.url.split("?");
    const clean = path.replace(/\/$/, "");
    if (clean && !clean.includes(".")) {
      const q = query ? `?${query}` : "";
      if (existsSync(join(dir, `${clean}.html`))) req.url = `${clean}.html${q}`;
      else if (existsSync(join(dir, clean, "index.html"))) req.url = `${clean}/index.html${q}`;
    }
    next();
  };
  return {
    name: "clean-urls",
    configureServer(server) {
      server.middlewares.use(rewrite(root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite(join(root, "dist")));
    },
  };
}

// The desk page's build id: baked into its JS and written to desk/version.json,
// so the iPad can see a new release and reload itself (src/desk/desk.js)
const deskBuild = String(Date.now());
function deskVersion() {
  return {
    name: "desk-version",
    // the safety-net script in desk/index.html gets the same id
    transformIndexHtml(html) {
      return html.split("__DESK_BUILD_ID__").join(deskBuild);
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "desk/version.json", source: JSON.stringify({ build: deskBuild }) });
    },
  };
}

export default defineConfig({
  plugins: [cleanUrls(), deskVersion()],
  define: { __DESK_BUILD__: JSON.stringify(deskBuild) },
  build: {
    // Safari 12 (the old iPad Air on the desk, desk/): lower newer syntax such as
    // ?? and ?. , which it can't parse, and CSS such as inset. Newer browsers
    // run the same code.
    target: ["es2017", "safari12"],
    cssTarget: "safari12",
    rollupOptions: {
      input: {
        desk: page("./desk/index.html"),
        deskShimmer: page("./desk/shimmer.html"),
        deskPond: page("./desk/pond.html"),
        deskSatin: page("./desk/satin.html"),
        deskMarble: page("./desk/marble.html"),
        deskPlanet: page("./desk/planet.html"),
        deskInk: page("./desk/ink.html"),
        deskCloudsea: page("./desk/cloudsea.html"),
        deskCurrents: page("./desk/currents.html"),
        deskMagnet: page("./desk/magnet.html"),
        deskSilk: page("./desk/silk.html"),
        deskRemote: page("./desk/remote.html"),
      },
    },
  },
});
