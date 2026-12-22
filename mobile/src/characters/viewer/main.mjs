import * as THREE from 'three';
import { BRIDGE_VERSION, parseViewerCommand } from '../contracts.mjs';
import { VOXEL_PROFILE } from '../../../packages/runub-characters/src/catalog.mjs';
import { build, MATS } from './voxel/engine.mjs';
import { CHARS } from './voxel/roster.mjs';
import { blend } from './voxel/motion.mjs';
import { makeEnv, lights, pedestal } from './voxel/stage.mjs';
import { makeWorld } from './voxel/world.mjs';

const session = window.__SHOWROOM_SESSION__;
const started = performance.now();
const emit = event => {
  const raw = JSON.stringify({ ...event, version: BRIDGE_VERSION, session });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(raw);
  else if (window.parent !== window) window.parent.postMessage(raw, window.__SHOWROOM_HOST__);
};
const MOTION = { idle: 'idle', walk: 'run', run: 'run', celebrate: 'win' };
const FRONT = -0.45, SIDE = -1;
// Sharpest first. A phone that cannot keep up steps down and stays there.
const QUALITY = [{ ratio: 1.5, shadow: true }, { ratio: 1.15, shadow: true }, { ratio: 1, shadow: false }];

let renderer, frame = 0, active = false, reduced = true, disposed = false;
let lastTime = 0, lastRequest = -1, frameCount = 0, switches = 0, startupMs = null;
let selection = null, animation = 'idle', act = 'idle';
let def = null, look = 0, actor = null;         // the runner on stage
let next = null;                                // the runner waiting for the swap spin
let clock = 0, pose = null, from = null, mix = 1, swap = 0, turn = 0, going = 0;
let yaw = FRONT, targetYaw = FRONT, far = 12, quality = 0, slow = [];
const intervals = [], switchTimes = [];
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 90);
const holder = new THREE.Group(); scene.add(holder);
let materials, world, disc, key, sparks, paper, observer;
const events = new AbortController();
const fail = message => emit({ type: 'error', requestId: Math.max(0, lastRequest), message });

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const SPARKS = 26, PAPER = 60;
const sparkDirections = Array.from({ length: SPARKS }, (_, i) =>
  new THREE.Vector3(Math.cos(i * 2.4), .35 + (i % 5) * .28, Math.sin(i * 2.4)).multiplyScalar(1.3 + (i % 3) * .5));
const paperBits = Array.from({ length: PAPER }, (_, i) => {
  const angle = i * 2.4, reach = 1.5 * (.5 + (i * 37 % 50) / 50);
  return [Math.cos(angle) * reach, 2.4 + (i * 53 % 40) / 22, Math.sin(angle) * reach];
});

/** These two run in a stance that only reads from the side. */
const sideways = () => def?.id === 'skater' || (def?.id === 'uvul' && look === 1);
const restYaw = () => (act === 'run' && sideways() ? SIDE : FRONT);
/** Seconds into the cheer that follows a runner's own celebration move, or below zero. */
function cheer() {
  const [move, all] = def.moves.cycle, time = clock % all - move + .1;
  return time >= 0 ? time : clock > all ? time + all : -1;
}

function place(value) {
  actor?.dispose();
  ({ def, look, actor } = value); next = null;
  const style = def.looks[look];
  world.set(style.place, style.c); world.reset();
  holder.add(actor.root); from = null; mix = 1;
}
function drawConfetti() {
  const time = act === 'win' ? cheer() : -1;
  paper.visible = time >= 0 && time < 2;
  if (!paper.visible) return;
  const spread = 1 - Math.exp(-time * 3);
  paperBits.forEach(([x, y, z], i) => {
    P.set(x * spread * 1.1 + Math.sin(time * 3 + i) * .12, 1.3 + y * spread - time * time * .85, z * spread);
    Q.setFromEuler(E.set(time * 5 + i, time * 3 + i * 2, time * 4));
    paper.setMatrixAt(i, M.compose(P, Q, S.setScalar(P.y < .02 ? 0 : 1)));
  });
  paper.instanceMatrix.needsUpdate = true;
}
function drawSparks() {
  const time = (1 - swap - .4) / .6;
  sparks.visible = swap > 0 && time > 0;
  if (!sparks.visible) return;
  sparkDirections.forEach((d, i) => {
    P.set(d.x * time, .9 + d.y * time * 1.6 - time * time * 1.1, d.z * time);
    sparks.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(time * 6 + i, time * 5, 0)), S.setScalar(Math.max(0, 1 - time) * 1.5)));
  });
  sparks.instanceMatrix.needsUpdate = true;
}
/** Spin the old look down, exchange it, spin the new one up. */
function stepSwap(delta) {
  if (swap <= 0) { turn = 0; holder.scale.setScalar(1); return; }
  swap = Math.max(0, swap - delta * 2.1);
  if (next && swap < .55) place(next);
  const k = 1 - swap;
  turn = swap > 0 ? k * Math.PI * 4 : 0;
  holder.scale.setScalar(Math.max(.03, k < .45 ? 1 - k / .45 * .97
    : Math.min(1, .03 + (k - .45) / .3 * 1.09 - Math.max(0, (k - .75) / .25) * .12)));
}
function render(delta = 0) {
  if (disposed || !renderer || !actor) return;
  pose = def.moves[act](clock, look);
  if (from && mix < 1) pose = blend(from, pose, mix * mix * (3 - 2 * mix));
  actor.pose(pose); drawConfetti(); drawSparks();
  const target = act === 'run' ? 1 : 0;
  going = reduced ? target : going + (target - going) * Math.min(1, delta * 4.5);
  holder.rotation.y = yaw + turn;
  disc.scale.setScalar(Math.max(.001, 1.75 * (1 - going))); disc.position.y = -going * .1;
  camera.position.set(0, 2.9 + going * 1.5, far + going * .8); camera.lookAt(0, 1.42 - going * .12, 0);
  const [move, all] = def.moves.cycle;
  world.step(delta, def.speed * going, yaw, act === 'win' ? clock % all - move : -1, going, performance.now() / 1000);
  renderer.render(scene, camera); frameCount++;
}
function applyQuality() {
  const level = QUALITY[quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, level.ratio));
  if (key.castShadow !== level.shadow) key.castShadow = level.shadow;
}
function watchSpeed(interval) {
  if (quality === QUALITY.length - 1) return;
  slow.push(interval);
  if (slow.length < 45) return;
  const middle = slow.sort((a, b) => a - b)[22]; slow = [];
  if (middle > 24) { quality++; applyQuality(); resize(); }
}
function loop(now) {
  frame = 0;
  if (disposed || !active || reduced || document.hidden) return;
  if (lastTime) { intervals.push(now - lastTime); if (intervals.length > 600) intervals.shift(); watchSpeed(now - lastTime); }
  const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
  lastTime = now; clock += delta;
  mix = Math.min(1, mix + delta * 4.5); yaw += (targetYaw - yaw) * Math.min(1, delta * 12);
  stepSwap(delta); render(delta);
  frame = requestAnimationFrame(loop);
}
function schedule() {
  cancelAnimationFrame(frame); frame = 0; lastTime = 0; slow = [];
  if (active && !document.hidden && !disposed) {
    render(); if (!reduced) frame = requestAnimationFrame(loop);
  }
}
/** One readable moment of the motion, for people who asked for less movement. */
function still() {
  if (next) place(next);
  swap = turn = 0; mix = 1; yaw = targetYaw; holder.scale.setScalar(1);
  clock = act === 'win' ? def.moves.cycle[0] + .3 : act === 'run' ? .9 : .5;
  render();
}
function resize() {
  const width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
  renderer.setSize(width, height, false); camera.aspect = width / height;
  far = Math.max(9.4, 5.6 / Math.min(1, camera.aspect * 1.08) + 3.8);
  camera.updateProjectionMatrix(); render();
}
function dispose() {
  if (disposed) return;
  disposed = true; cancelAnimationFrame(frame); events.abort(); observer?.disconnect();
  next?.actor.dispose(); actor?.dispose(); next = actor = null;
  scene.traverse(node => { node.geometry?.dispose(); node.material?.dispose?.(); });
  renderer?.dispose(); renderer?.forceContextLoss(); renderer?.domElement.remove();
}
function inspect() {
  const sorted = [...intervals].sort((a,b) => a-b);
  const mean = intervals.reduce((a,b) => a+b,0) / (intervals.length || 1);
  emit({ type: 'stats', metrics: { startupMs, switches, switchTimes: switchTimes.slice(-120), frameCount,
    sampleCount: intervals.length, fps: mean ? 1000 / mean : 0, p95FrameMs: sorted[Math.floor(sorted.length * .95)] ?? 0,
    memory: { ...renderer.info.memory }, programs: renderer.info.programs.length,
    calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, active, reduced, animation, quality,
    rigs: holder.children.length, selection, yaw, frameScheduled: !!frame } });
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
      const before = performance.now(), wanted = CHARS.find(item => item.id === command.config.id);
      if (!wanted?.looks[command.config.look]) throw new Error('Unknown runner');
      const value = { def: wanted, look: command.config.look, actor: build(wanted, wanted.looks[command.config.look], materials) };
      next?.actor.dispose();
      if (!actor || reduced || !active) { place(value); swap = 0; }
      else {
        next = value; if (swap <= .55) swap = 1;
        sparks.material.color.set(wanted.looks[value.look].c).lerp(new THREE.Color('#ffffff'), .45);
      }
      selection = command.selection; targetYaw = restYaw();
      if (reduced) still(); else render();
      const durationMs = performance.now() - before; switchTimes.push(durationMs);
      if (switchTimes.length > 120) switchTimes.shift();
      switches++; startupMs ??= performance.now() - started;
      emit({ type: 'applied', requestId: command.requestId, characterId: selection.characterId, outfitId: selection.outfitId, durationMs });
      schedule();
    } else if (command.type === 'activity') {
      active = command.active; reduced = command.reducedMotion;
      if (reduced && actor) still();
      schedule();
    } else if (command.type === 'motion') {
      animation = command.animationId;
      if (MOTION[animation] !== act) { from = pose; mix = from ? 0 : 1; act = MOTION[animation]; clock = 0; if (act === 'run') world.reset(); }
      if (sideways() || act !== 'run') targetYaw = restYaw();
      if (actor) { if (reduced) still(); else render(); }
    } else if (command.type === 'dispose') dispose();
  } catch { fail('Дүрийг зурж чадсангүй. Дахин оролдоно уу.'); }
}

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.NeutralToneMapping;
  document.body.appendChild(renderer.domElement);
  materials = MATS();
  scene.environment = makeEnv(renderer); scene.environmentIntensity = .55;
  key = lights(scene, 1024); key.position.multiplyScalar(1.7);
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 4, bottom: -1.6, far: 18 });
  disc = pedestal(); scene.add(disc);
  world = makeWorld(scene);
  sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(.11, .11, .11), new THREE.MeshBasicMaterial(), SPARKS);
  paper = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, .02, .085), new THREE.MeshBasicMaterial(), PAPER);
  const colors = ['#f5cb74', '#70e4c4', '#ff6f91', '#ffffff', '#7fb8ff'].map(value => new THREE.Color(value));
  for (let i = 0; i < PAPER; i++) paper.setColorAt(i, colors[i % colors.length]);
  for (const mesh of [sparks, paper]) { mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); }
  applyQuality();
  observer = new ResizeObserver(resize); observer.observe(document.body); resize();
  document.addEventListener('visibilitychange', schedule, { signal: events.signal });
  window.addEventListener('pagehide', dispose, { signal: events.signal });
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); fail('3D дүр тасарлаа. Дахин оролдоно уу.'); dispose(); }, { signal: events.signal });
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    drag = { x: event.clientX, y: event.clientY, time: performance.now(), yaw: targetYaw };
    renderer.domElement.setPointerCapture(event.pointerId);
  }, { signal: events.signal });
  renderer.domElement.addEventListener('pointermove', event => {
    if (!drag) return;
    targetYaw = drag.yaw + (event.clientX - drag.x) * .011;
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
  emit({ type: 'ready', profile: VOXEL_PROFILE });
} catch { fail('Энэ төхөөрөмж дээр 3D дүр харуулах боломжгүй байна.'); dispose(); }
