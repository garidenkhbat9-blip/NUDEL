import * as THREE from 'three';
import { createCatalogCharacter } from '../../../packages/runub-characters/src/catalog-renderer.mjs';
import { BRIDGE_VERSION, parseViewerCommand } from '../contracts.mjs';

const session = window.__SHOWROOM_SESSION__;
const started = performance.now();
const emit = event => {
  const raw = JSON.stringify({ ...event, version: BRIDGE_VERSION, session });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(raw);
  else if (window.parent !== window) window.parent.postMessage(raw, window.__SHOWROOM_HOST__);
};
let renderer, rig, frame = 0, active = false, reduced = true, disposed = false;
let lastTime = 0, lastRequest = -1, animation = 'idle', yaw = -0.22, targetYaw = -0.22;
let selection = null, frameCount = 0, switches = 0, startupMs = null;
const intervals = [], switchTimes = [];
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
const holder = new THREE.Group(); scene.add(holder);
const owned = [];
let observer;
const events = new AbortController();
const fail = message => emit({ type: 'error', requestId: Math.max(0, lastRequest), message });

function render() {
  if (disposed || !renderer) return;
  holder.rotation.y = yaw;
  renderer.render(scene, camera);
  frameCount++;
}
function loop(now) {
  frame = 0;
  if (disposed || !active || reduced || document.hidden) return;
  if (lastTime) { intervals.push(now - lastTime); if (intervals.length > 600) intervals.shift(); }
  const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.07) : 0;
  lastTime = now;
  yaw += (targetYaw - yaw) * Math.min(1, delta * 18);
  rig?.update(delta, animation);
  render(); frame = requestAnimationFrame(loop);
}
function schedule() {
  cancelAnimationFrame(frame); frame = 0; lastTime = 0;
  if (active && !document.hidden && !disposed) {
    render(); if (!reduced) frame = requestAnimationFrame(loop);
  }
}
function resize() {
  const width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
  renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); render();
}
function dispose() {
  if (disposed) return;
  disposed = true; cancelAnimationFrame(frame); events.abort(); observer?.disconnect();
  rig?.dispose(); rig = null;
  for (const resource of owned) resource.dispose();
  renderer?.dispose(); renderer?.forceContextLoss(); renderer?.domElement.remove();
}
function inspect() {
  const sorted = [...intervals].sort((a,b) => a-b);
  const mean = intervals.reduce((a,b) => a+b,0) / (intervals.length || 1);
  let meshes = 0; rig?.root.traverse(node => { if (node.isMesh) meshes++; });
  emit({ type: 'stats', metrics: { startupMs, switches, switchTimes: switchTimes.slice(-120), frameCount,
    sampleCount: intervals.length, fps: mean ? 1000 / mean : 0, p95FrameMs: sorted[Math.floor(sorted.length * .95)] ?? 0,
    memory: { ...renderer.info.memory }, programs: renderer.info.programs.length,
    calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, active, reduced, animation,
    rigs: holder.children.length, meshes, selection, yaw, frameScheduled: !!frame,
    pose: rig ? rig.root.children[0].position.toArray() : null } });
}
function receive(raw) {
  const command = parseViewerCommand(raw, session);
  if (!command || disposed) return;
  // Diagnostics are read-only and must not advance the host's mutation sequence.
  if (command.type === 'inspect') { inspect(); return; }
  if (command.requestId <= lastRequest) return;
  lastRequest = command.requestId;
  try {
    if (command.type === 'set') {
      const before = performance.now();
      const next = createCatalogCharacter(command.manifest, command.selection, command.config);
      next.update(0, command.selection.animationId);
      const box = new THREE.Box3().setFromObject(next.root);
      const height = box.max.y - box.min.y;
      // Use a stable studio scale; allow extra room for animated arms and tall hats.
      const distance = Math.max(8.8, height * 2.45);
      camera.position.set(0, height * .50, distance); camera.lookAt(0, height * .47, 0);
      if (rig) { holder.remove(rig.root); rig.dispose(); }
      rig = next; holder.add(rig.root); selection = command.selection; animation = selection.animationId;
      yaw = targetYaw = -0.22; renderer.renderLists.dispose();
      render();
      const durationMs = performance.now() - before; switchTimes.push(durationMs);
      if (switchTimes.length > 120) switchTimes.shift();
      switches++; startupMs ??= performance.now() - started;
      emit({ type: 'applied', requestId: command.requestId, characterId: selection.characterId, outfitId: selection.outfitId, durationMs });
      schedule();
    } else if (command.type === 'activity') {
      active = command.active; reduced = command.reducedMotion; schedule();
    } else if (command.type === 'motion') {
      animation = command.animationId; rig?.update(0, animation); render();
    } else if (command.type === 'inspect') inspect();
    else if (command.type === 'dispose') dispose();
  } catch { fail('The runner could not be rendered. Please retry.'); }
}

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  document.body.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xe8fff5, 0x586878, 2.8));
  const key = new THREE.DirectionalLight(0xfff2df, 3.2); key.position.set(3, 6, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x70e4c4, 2); rim.position.set(-4, 3, -2); scene.add(rim);
  const discGeometry = new THREE.CylinderGeometry(1.7, 1.8, .16, 64);
  const discMaterial = new THREE.MeshStandardMaterial({ color: 0x253e4a, roughness: .85 });
  const disc = new THREE.Mesh(discGeometry, discMaterial); disc.position.y = -.12; scene.add(disc);
  owned.push(discGeometry, discMaterial);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d'), gradient = context.createRadialGradient(32,32,2,32,32,32);
  gradient.addColorStop(0,'rgba(0,0,0,.55)'); gradient.addColorStop(1,'rgba(0,0,0,0)');
  context.fillStyle = gradient; context.fillRect(0,0,64,64);
  const texture = new THREE.CanvasTexture(canvas);
  const shadowGeometry = new THREE.PlaneGeometry(2.8, 2.8);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial); shadow.rotation.x = -Math.PI/2; shadow.position.y = -.025; scene.add(shadow);
  owned.push(texture, shadowGeometry, shadowMaterial);
  observer = new ResizeObserver(resize); observer.observe(document.body); resize();
  document.addEventListener('visibilitychange', schedule, { signal: events.signal });
  window.addEventListener('pagehide', dispose, { signal: events.signal });
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); fail('The 3D preview was interrupted. Tap retry to reopen it.'); dispose(); }, { signal: events.signal });
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    drag = { x: event.clientX, y: event.clientY, time: performance.now(), yaw: targetYaw };
    renderer.domElement.setPointerCapture(event.pointerId);
  }, { signal: events.signal });
  renderer.domElement.addEventListener('pointermove', event => {
    if (!drag) return;
    targetYaw = drag.yaw + (event.clientX - drag.x) * .012;
    if (reduced) { yaw = targetYaw; render(); }
  }, { signal: events.signal });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y, elapsed = performance.now() - drag.time;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5 && elapsed < 300) emit({ type: 'swipe', direction: dx < 0 ? 1 : -1 });
    drag = null;
  }, { signal: events.signal });
  renderer.domElement.addEventListener('pointercancel', () => { drag = null; }, { signal: events.signal });
  // Native calls this entry with a serialized string, avoiding Android/iOS message event differences.
  window.__NUDEL_RECEIVE__ = receive;
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.origin === window.__SHOWROOM_HOST__) receive(event.data);
  }, { signal: events.signal });
  emit({ type: 'ready', profile: 'runub-procedural-v1' });
} catch { fail('3D preview is unavailable on this device. Please retry.'); dispose(); }
