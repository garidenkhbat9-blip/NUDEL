// Draws every runner and look in full, mid-stride, for Home and Profile.
//   node scripts/build-hero-figures.mjs   (needs Playwright + Chrome, like build-showroom.mjs)
import fs from 'node:fs/promises';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT = process.env.NUDEL_PLAYWRIGHT ?? 'C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright/index.mjs';
const CHROME = process.env.NUDEL_CHROME ?? 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const OUT = 'assets/characters/figures';
const source = `import * as THREE from 'three';
import { build, MATS } from './src/characters/viewer/voxel/engine.mjs';
import { CHARS } from './src/characters/viewer/voxel/roster.mjs';
window.renderFigures = () => {
  const size = 900, keep = 520, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.setSize(size, size);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .1, 40), materials = MATS();
  scene.add(new THREE.HemisphereLight('#ffffff', '#9aa3b5', 2.4));
  const sun = new THREE.DirectionalLight('#fff2df', 2.6); sun.position.set(3, 5, 4); scene.add(sun);
  camera.position.set(0, 2.2, 11); camera.lookAt(0, 1.45, 0);
  const copy = document.createElement('canvas'), context = copy.getContext('2d', { willReadFrequently: true });
  const out = document.createElement('canvas');
  return CHARS.flatMap(def => def.looks.map((style, look) => {
    const rig = build(def, style, materials); rig.root.rotation.y = -.5; rig.pose(def.moves.run(.62, look)); scene.add(rig.root);
    renderer.render(scene, camera); rig.dispose();
    copy.width = copy.height = size; context.drawImage(renderer.domElement, 0, 0);
    const { data } = context.getImageData(0, 0, size, size);
    let left = size, right = 0, top = size, bottom = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 8) {
      const x = (i >> 2) % size, y = Math.floor((i >> 2) / size);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    const width = right - left + 1, height = bottom - top + 1, scale = Math.min(1, keep / Math.max(width, height));
    out.width = Math.round(width * scale); out.height = Math.round(height * scale);
    const target = out.getContext('2d'); target.imageSmoothingQuality = 'high';
    target.drawImage(copy, left, top, width, height, 0, 0, out.width, out.height);
    return { key: def.id + '-look-' + (look + 1), uri: out.toDataURL('image/webp', .86) };
  }));
};`;
const { chromium } = await import(pathToFileURL(PLAYWRIGHT));
const bundled = await build({ stdin: { contents: source, resolveDir: process.cwd() }, bundle: true, format: 'iife', write: false, minify: true });
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--enable-unsafe-swiftshader'] });
let figures;
try {
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: bundled.outputFiles[0].text });
  figures = await page.evaluate(() => window.renderFigures());
} finally { await browser.close(); }

await fs.mkdir(OUT, { recursive: true });
let bytes = 0;
for (const { key, uri } of figures) {
  const image = Buffer.from(uri.split(',')[1], 'base64'); bytes += image.length;
  await fs.writeFile(`${OUT}/${key}.webp`, image);
}
await fs.writeFile('src/characters/figures.ts', `/** Made by scripts/build-hero-figures.mjs. Full figures, keyed \`<characterId>-<outfitId>\`. */
export const figures: Record<string, number> = {
${figures.map(({ key }) => `  '${key}': require('../../${OUT}/${key}.webp'),`).join('\n')}
};
`);
console.log(JSON.stringify({ figures: figures.length, bytes }));
