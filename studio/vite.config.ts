import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vitest/config";

const here = dirname(fileURLToPath(import.meta.url));
/** The NUDEL map project, the single source of the city (NUDEL/map next to NUDEL/studio). */
const MAP_DIR = resolve(here, process.env.NUDEL_MAP_DIR ?? "../map");
const MAP_PUBLIC = join(MAP_DIR, "public");
/** The map's own files the Studio needs, served at the same paths as on nudel-map.pages.dev. */
const SHARED = ["styles", "data"];

function nudelMapFiles(): Plugin {
  const serve = (url: string | undefined, res: import("node:http").ServerResponse) => {
    const path = normalize(decodeURIComponent((url ?? "").split("?")[0])).replace(/^[/\\]+/, "");
    if (!SHARED.some((dir) => path.startsWith(dir + "/") || path.startsWith(dir + "\\"))) return false;
    const file = join(MAP_PUBLIC, path);
    if (!file.startsWith(MAP_PUBLIC) || !existsSync(file) || !statSync(file).isFile()) return false;
    res.setHeader("Content-Type", "application/json");
    createReadStream(file).pipe(res);
    return true;
  };
  return {
    name: "nudel-map-files",
    configureServer(server) { server.middlewares.use((req, res, next) => { if (!serve(req.url, res)) next(); }); },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => { if (!serve(req.url, res)) next(); }); },
    closeBundle() {
      for (const dir of SHARED) {
        const from = join(MAP_PUBLIC, dir);
        if (existsSync(from)) cpSync(from, join(here, "dist", dir), { recursive: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [nudelMapFiles()],
  resolve: {
    alias: { "@nudel/map": join(MAP_DIR, "src") },
    // Map code imported from ../map uses the Studio's copies, so there is one three.js / MapLibre.
    dedupe: ["three", "maplibre-gl", "maplibre-landmarks", "h3-js", "pbf", "@mapbox/vector-tile", "@maplibre/vt-pbf"],
  },
  server: { fs: { allow: [here, MAP_DIR] } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
