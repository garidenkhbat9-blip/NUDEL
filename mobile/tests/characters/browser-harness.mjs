import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildCharacter as originalBuilder } from '/original/model.mjs';
import { presets } from '/original/characters.mjs';
import { createCharacterState, ANIMATION_IDS } from '/shared/index.mjs';
import { createCharacter } from '/shared/renderer.mjs';
import { exportStaticGlb } from '/shared/export.mjs';

const check = (condition, message) => { if (!condition) throw new Error(message); };
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(196, 236); renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#eae6fa');
  scene.add(new THREE.HemisphereLight('#ffffff', '#b0a5d3', 2.4));
  const key = new THREE.DirectionalLight('#fff6eb', 3); key.position.set(-3, 7, 7); scene.add(key);
  const camera = new THREE.OrthographicCamera(-1.75, 1.75, 2.12, -2.12, .1, 30);
  camera.position.set(3.4, 3.1, 8); camera.lookAt(0, 1.95, 0);
  const canvas = document.createElement('canvas'); canvas.width = 196; canvas.height = 236;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const draw = root => {
    scene.add(root); renderer.render(scene, camera); scene.remove(root);
    context.drawImage(renderer.domElement, 0, 0);
    return context.getImageData(0, 0, 196, 236).data;
  };
  const meshInfo = root => {
    root.updateMatrixWorld(true);
    const list = [];
    root.traverse(node => { if (node.isMesh) list.push({ matrix: node.matrixWorld.toArray(), color: node.material.color.toArray() }); });
    return list;
  };
  document.body.style.cssText = 'margin:0;padding:24px;background:#202238;color:white;font:14px Arial;display:grid;grid-template-columns:repeat(6,196px);gap:12px';
  const rows = [], pixels = [];
  for (const preset of presets) {
    const state = createCharacterState(preset.id);
    const actual = createCharacter(state), baseline = originalBuilder(preset);
    let pixelDifferences = 0;
    for (const motion of ANIMATION_IDS) {
      for (let frame = 0; frame < 30; frame++) { actual.update(1/60, motion); baseline.update(1/60, motion); }
      const a = draw(actual.root), b = draw(baseline.root);
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) pixelDifferences++;
    }
    actual.dispose(); baseline.dispose();
    const neutral = createCharacter(state);
    const neutralPixels = draw(neutral.root);
    for (const value of neutralPixels) pixels.push(value);
    check(neutralPixels.some((value, index) => index % 4 === 0 && value !== neutralPixels[0]), 'Blank canvas');
    const png = renderer.domElement.toDataURL('image/png');
    const figure = document.createElement('div'), img = document.createElement('img'), label = document.createElement('p');
    img.src = png; label.textContent = `${preset.name} · ${preset.id}`; figure.append(img, label); document.body.append(figure);
    const data = await exportStaticGlb(state);
    const loaded = await new GLTFLoader().parseAsync(data, '');
    const expected = meshInfo(neutral.root), exported = meshInfo(loaded.scene);
    check(expected.length === exported.length, 'GLB mesh count differs');
    expected.forEach((mesh, i) => {
      mesh.matrix.forEach((value, j) => check(Math.abs(value - exported[i].matrix[j]) < 1e-5, 'GLB transform changed'));
      mesh.color.forEach((value, j) => check(Math.abs(value - exported[i].color[j]) < 1e-5, 'GLB color changed'));
    });
    let encoded = ''; for (const byte of new Uint8Array(data)) encoded += String.fromCharCode(byte);
    rows.push({ id: preset.id, pixelDifferences, meshes: expected.length, roundTripMeshes: exported.length,
      clips: loaded.animations.length, glbBytes: data.byteLength, png, glb: btoa(encoded),
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
    neutral.dispose();
    const resources = new Set(); loaded.scene.traverse(node => { if (node.isMesh) { resources.add(node.geometry); resources.add(node.material); } });
    for (const resource of resources) resource.dispose();
  }
  renderer.dispose();
  window.characterAudit = { rows, pixels };
} catch (error) { window.characterAuditError = String(error.stack || error); }
