import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
/** NUDEL World Studio, whose published-world code the map bundles (src/published-world.ts). */
const STUDIO_SRC = resolve(here, '../studio/src');

export default defineConfig({
  resolve: {
    alias: { '@nudel/studio': STUDIO_SRC },
    // Studio code bundled here uses the map's own packages: one three.js, one MapLibre.
    dedupe: ['three', 'maplibre-gl', 'maplibre-landmarks', 'pbf', '@mapbox/vector-tile', '@maplibre/vt-pbf'],
  },
  server: { fs: { allow: [here, STUDIO_SRC] } },
  build: {
    rolldownOptions: {
      output: {
        // Libraries in their own long-cached files, apart from app code that changes often.
        codeSplitting: {
          groups: [
            { name: 'maplibre', test: /node_modules[\\/]maplibre-gl[\\/]/ },
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
          ],
        },
      },
    },
  },
});
