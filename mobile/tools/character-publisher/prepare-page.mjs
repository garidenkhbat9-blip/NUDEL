import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildCharacter } from '/shared/model.mjs';
import { validateProceduralConfig } from '/shared/catalog.mjs';
try {
  const config = validateProceduralConfig(await (await fetch('/draft.json')).json());
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(196, 236);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#eae6fa');
  scene.add(new THREE.HemisphereLight('#ffffff', '#b0a5d3', 2.4));
  const light = new THREE.DirectionalLight('#fff6eb', 3); light.position.set(-3, 7, 7); scene.add(light);
  const camera = new THREE.OrthographicCamera(-1.75, 1.75, 2.12, -2.12, .1, 30);
  camera.position.set(3.4, 3.1, 8); camera.lookAt(0, 1.95, 0);
  const rig = buildCharacter(config); scene.add(rig.root);
  try {
    const bounds = new THREE.Box3().setFromObject(rig.root); camera.updateMatrixWorld();
    let extent = 0;
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const projected = new THREE.Vector3(x, y, z).project(camera); extent = Math.max(extent, Math.abs(projected.x), Math.abs(projected.y));
    }
    if (extent > .96) { camera.zoom = .96 / extent; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
    const thumbnail = renderer.domElement.toDataURL('image/png');
    const bytes = await new GLTFExporter().parseAsync(rig.root, { binary: true, trs: true });
    let binary = ''; for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
    window.publishPreparation = { thumbnail, staticGlb: btoa(binary), drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  } finally { rig.dispose(); renderer.dispose(); renderer.forceContextLoss(); }
} catch (error) { window.publishPreparationError = String(error.message); }
