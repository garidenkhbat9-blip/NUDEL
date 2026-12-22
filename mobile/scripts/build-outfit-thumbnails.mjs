// Draws one portrait per runner and look with the app's own voxel engine. Used by build-showroom.mjs.
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';

const PLAYWRIGHT = process.env.NUDEL_PLAYWRIGHT ?? 'C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright/index.mjs';
const CHROME = process.env.NUDEL_CHROME ?? 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';

const source = `import * as THREE from 'three';
import { build, MATS } from './src/characters/viewer/voxel/engine.mjs';
import { CHARS } from './src/characters/viewer/voxel/roster.mjs';
window.renderPortraits = () => {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 40), materials = MATS();
  scene.add(new THREE.HemisphereLight('#ffffff', '#9aa3b5', 2.4));
  const sun = new THREE.DirectionalLight('#fff2df', 2.6); sun.position.set(3, 5, 4); scene.add(sun);
  return CHARS.map(def => ({ id: def.id, looks: def.looks.map((style, look) => {
    const rig = build(def, style, materials); rig.root.rotation.y = -.42; rig.pose(def.moves.idle(.5, look)); scene.add(rig.root);
    const middle = rig.D.lu + rig.D.ls + .1 + rig.D.th + .3;
    camera.position.set(0, middle + .62, 6.1); camera.lookAt(0, middle + .12, 0);
    const draw = (size, type, quality) => { renderer.setSize(size, size); renderer.render(scene, camera); return renderer.domElement.toDataURL(type, quality); };
    const images = { png: draw(144, 'image/png'), webp: draw(184, 'image/webp', .8) };
    rig.dispose(); return images;
  }) }));
};`;

/** @returns {Promise<{ id: string, looks: { png: string, webp: string }[] }[]>} data URIs in roster order */
export async function renderPortraits() {
  const { chromium } = await import(pathToFileURL(PLAYWRIGHT));
  const bundled = await build({ stdin: { contents: source, resolveDir: process.cwd() }, bundle: true, format: 'iife', write: false, minify: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.setContent('<html><body></body></html>');
    await page.addScriptTag({ content: bundled.outputFiles[0].text });
    return await page.evaluate(() => window.renderPortraits());
  } finally { await browser.close(); }
}
