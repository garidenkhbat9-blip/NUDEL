import fs from 'node:fs/promises';
import { AnimationMixer } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { presets } from '../packages/runub-characters/src/characters.mjs';
import { buildCharacter } from '../packages/runub-characters/src/model.mjs';
import { bakeCharacterClips, nameExportNodes, motionPeriods } from './lib/bake-character-clips.mjs';

// Minimal test-only FileReader for texture-free Node exports. Browser exporter
// uses the native API; this adapter is never shipped in the character runtime.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }).catch(error => this.onerror?.(error)); }
  readAsDataURL(blob) { blob.arrayBuffer().then(result => { this.result = `data:${blob.type};base64,${Buffer.from(result).toString('base64')}`; this.onloadend?.(); }).catch(error => this.onerror?.(error)); }
};
const output = new URL('../dist/character-animation-investigation/', import.meta.url);
await fs.mkdir(output, { recursive: true });
const rows = [];
const fps = 120;
for (const config of presets) {
  const { rig, clips } = bakeCharacterClips(config, fps);
  let loaded;
  try {
    const bytes = await new GLTFExporter().parseAsync(rig.root, { binary: true, trs: true, animations: clips });
    loaded = await new GLTFLoader().parseAsync(bytes, '');
    if (loaded.animations.length !== 4) throw new Error('Missing baked animations');
    let maxWorldMatrixDifference = 0, sampledPoses = 0;
    const mixer = new AnimationMixer(loaded.scene);
    for (const clip of loaded.animations) {
      mixer.stopAllAction(); const action = mixer.clipAction(clip); action.reset().play();
      const sampleTimes = [0, .123, .5, 1.234, 3.987, clip.duration / 4, clip.duration / 2, clip.duration - .007, clip.duration, clip.duration + .031];
      // Probe throughout every clip, including absolute-sine bounce cusps, where
      // linear interpolation is less accurate than smooth gait extrema.
      const speed = { idle: 2, walk: 5.5, run: 11, celebrate: 7 }[clip.name];
      for (let frame = 0; frame < clip.duration * fps; frame += 31) sampleTimes.push((frame + .5) / fps);
      for (let zero = 1; zero * Math.PI / speed < clip.duration; zero++) sampleTimes.push(zero * Math.PI / speed);
      sampleTimes.sort((a, b) => a - b);
      const expected = buildCharacter(config); nameExportNodes(expected.root);
      let elapsed = 0;
      expected.update(0, clip.name);
      try {
      for (const time of sampleTimes) {
        sampledPoses++;
        mixer.setTime(time); loaded.scene.updateMatrixWorld(true);
          const delta = time - elapsed, count = Math.ceil(delta / .05);
          for (let i = 0; i < count; i++) expected.update(delta / count, clip.name);
          elapsed = time;
          expected.root.updateMatrixWorld(true);
          expected.root.traverse(node => {
            const actual = loaded.scene.getObjectByName(node.name);
            if (!actual) throw new Error(`Lost node: ${node.name}`);
            node.matrixWorld.elements.forEach((value, i) => { maxWorldMatrixDifference = Math.max(maxWorldMatrixDifference, Math.abs(value - actual.matrixWorld.elements[i])); });
            if (node.isMesh && node.material.color.toArray().some((value, i) => Math.abs(value - actual.material.color.toArray()[i]) > 1e-5)) throw new Error('GLB material color changed');
          });
      }
      } finally { expected.dispose(); }
    }
    mixer.stopAllAction(); mixer.uncacheRoot(loaded.scene);
    if (maxWorldMatrixDifference > .006) throw new Error(`Baked interpolation error too large: ${config.id}: ${maxWorldMatrixDifference}`);
    await fs.writeFile(new URL(`${config.id}.glb`, output), new Uint8Array(bytes));
    rows.push({ characterId: config.id, bytes: bytes.byteLength, sampledPoses, clips: clips.map(clip => ({ name: clip.name, duration: clip.duration, tracks: clip.tracks.length })), maxWorldMatrixDifference });
    console.log(`${config.id}: ${bytes.byteLength} bytes, four clips, maximum matrix difference ${maxWorldMatrixDifference.toFixed(6)}`);
  } finally {
    rig.dispose();
    const resources = new Set(); loaded?.scene.traverse(node => { if (node.isMesh) { resources.add(node.geometry); resources.add(node.material); } });
    for (const resource of resources) resource.dispose();
  }
}
await fs.writeFile(new URL('report.json', output), JSON.stringify({ status: 'investigation-only', fps, motionPeriods,
  externalValidatorRun: false, deviceTested: false, totalBytes: rows.reduce((sum, row) => sum + row.bytes, 0), rows }, null, 2));
