import * as THREE from 'three';
// NUDEL voxel engine v2: jointed limbs, merged meshes (few draw calls), automatic z-fight removal, planted feet.
const C = new THREE.Color(), Q = new THREE.Quaternion(), QY = new THREE.Quaternion(), YY = new THREE.Vector3(0, 1, 0), MM = new THREE.Matrix4(), QR = new THREE.Quaternion(), ER = new THREE.Euler();
const FACES = (() => { // chamfered unit cube template: positions are computed per box because the chamfer is absolute
  const out = [], ax = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
  for (const [a, b, c] of ax) for (const s of [1, -1]) out.push({ t: 'f', a, b, c, s });
  for (const [a, b, c] of ax) for (const s of [1, -1]) for (const t of [1, -1]) out.push({ t: 'e', a, b, c, s, u: t });
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) out.push({ t: 'c', s: [x, y, z] });
  return out;
})();
export function emit(box, P, N, K) {
  const h = box.s.map(v => v / 2), ch = Math.min(.022, Math.min(...h) * .35), m = new THREE.Matrix4().compose(new THREE.Vector3(...box.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.r || [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
  C.set(box.c); const v = new THREE.Vector3(), n = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  const poly = (pts, nn) => {
    A.set(...pts[1]).sub(v.set(...pts[0])); B.set(...pts[2]).sub(v.set(...pts[0])); if (A.cross(B).dot(n.set(...nn)) < 0) pts.reverse();
    n.set(...nn).normalize().transformDirection(m);
    for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { v.set(...q).applyMatrix4(m); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); K.push(C.r, C.g, C.b); }
  };
  for (const f of FACES) {
    if (f.t === 'f') { const p = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => { const q = []; q[f.a] = f.s * h[f.a]; q[f.b] = x * (h[f.b] - ch); q[f.c] = y * (h[f.c] - ch); return q; }), nn = [0, 0, 0]; nn[f.a] = f.s; poly(p, nn); }
    else if (f.t === 'e') { const mk = (o, w) => { const q = []; q[f.a] = f.s * (h[f.a] - (o ? ch : 0)); q[f.b] = f.u * (h[f.b] - (o ? 0 : ch)); q[f.c] = w * (h[f.c] - ch); return q; }; const nn = [0, 0, 0]; nn[f.a] = f.s; nn[f.b] = f.u; poly([mk(0, 1), mk(0, -1), mk(1, -1), mk(1, 1)], nn); }
    else { const s = f.s; poly([0, 1, 2].map(i => s.map((x, j) => x * (h[j] - (i === j ? 0 : ch)))), s); }
  }
}
/** Two boxes of one part sharing a surface flicker (z-fighting): push the later one out by a hair. */
export function unfight(boxes) {
  let fixed = 0; const E = .007;
  for (let pass = 0; pass < 4; pass++) for (let j = 1; j < boxes.length; j++) for (let i = 0; i < j; i++) {
    const a = boxes[i], b = boxes[j]; if (a.r || b.r) continue;
    for (let x = 0; x < 3; x++) for (const s of [1, -1]) {
      const fa = a.p[x] + s * a.s[x] / 2, fb = b.p[x] + s * b.s[x] / 2; if (Math.abs(fa - fb) > E) continue;
      const y = (x + 1) % 3, z = (x + 2) % 3; if ([y, z].some(q => Math.min(a.p[q] + a.s[q] / 2, b.p[q] + b.s[q] / 2) - Math.max(a.p[q] - a.s[q] / 2, b.p[q] - b.s[q] / 2) < .004)) continue;
      const g = E * 1.5 + s * (fa - fb); b.s[x] += g; b.p[x] += s * g / 2; fixed++;
    }
  }
  return fixed;
}
export const MATS = () => ({
  std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .68 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .16, metalness: .25 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .8 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .05, transparent: true, opacity: .26, depthWrite: false }),
});
const BODY = { hw: 1.02, hh: .92, hd: .9, tw: .86, th: .8, td: .52, aw: .27, au: .33, af: .36, lw: .33, lu: .32, ls: .36, lx: .22, fl: .66, foot: 1 };
export function build(def, look, mats) {
  const D = { ...BODY, ...def.body, ...look.body }, g = {}, parts = {}, G = (n, par, p) => { const o = g[n] = new THREE.Group(); o.name = n; o.position.set(...p); par?.add(o); parts[n] = []; return o; };
  const root = new THREE.Group(); G('actor', root, [0, 0, 0]); const hip = D.lu + D.ls + .1; g.actor.position.y = 0;
  const pivot = G('hip', g.actor, [0, hip, 0]); G('body', pivot, [0, 0, 0]); G('head', g.body, [0, D.th + .05, 0]); G('eyes', g.head, [0, 0, 0]); for (const n of ['mouth', 'joyEyes', 'joyMouth']) G(n, g.head, [0, 0, 0]);
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    G('arm' + n, g.body, [s * (D.tw / 2 + D.aw / 2 + .02), D.th - .12, 0]); G('fore' + n, g['arm' + n], [0, -D.au, 0]); G('hand' + n, g['fore' + n], [0, -D.af, 0]);
    G('leg' + n, pivot, [s * D.lx, 0, 0]); G('shin' + n, g['leg' + n], [0, -D.lu, 0]);
  }
  G('back', g.body, [0, D.th * .82, -D.td / 2]); G('tail1', g.body, [0, .1, -D.td / 2 + .02]); G('tail2', g.tail1, [0, 0, -.42]); G('tail3', g.tail2, [0, 0, -.40]); G('fx', root, [0, 0, 0]); G('prop', g.handR, [0, 0, 0]); G('propL', g.handL, [0, 0, 0]);
  for (let i = 1; i < 5; i++) G('spin' + i, g.head, [0, 0, 0]);
  const b = (n, s, p, c, o = {}) => { parts[n].push({ s: [...s], p: [...p], c, r: o.r, m: o.m || 'std' }); };
  const X = { D, b, g, hy: D.hh / 2, look, def, both: fn => { fn('L', 1); fn('R', -1); } };
  look.make(X); let fixed = 0, tris = 0, draws = 0;
  for (const n in parts) {
    fixed += unfight(parts[n]); const by = {}; for (const q of parts[n]) (by[q.m] ??= []).push(q);
    for (const m in by) { const P = [], N = [], K = []; by[m].forEach(q => emit(q, P, N, K)); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); const x = new THREE.Mesh(geo, mats[m]); x.castShadow = m !== 'glass' && m !== 'glow'; x.receiveShadow = m === 'std'; g[n].add(x); tris += P.length / 9; draws++; }
  }
  const fx = (D.lw * 1.32 * D.foot + .04) / 2, fz = (D.fl * D.foot + .05) / 2, foot = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => new THREE.Vector3(x * fx, -D.ls - .103, .115 + z * fz)), v = new THREE.Vector3();
  const api = { root, g, D, stats: { fixed, tris, draws }, parts, dispose() { root.traverse(o => o.geometry?.dispose()); root.removeFromParent(); },
    pose(P) {
      const q = { y: 0, x: 0, z: 0, rx: 0, ry: 0, rz: 0, bx: 0, by: 0, bz: 0, hx: 0, hy: 0, hz: 0, la: [0, .1, 0], ra: [0, .1, 0], le: .15, re: .15, ll: [0, .03], rl: [0, .03], lk: 0, rk: 0, tx: .5, ty: 0, back: 0, sy: 1, blink: 1, air: 0, plant: true, four: false, ...P };
      g.actor.position.set(q.x, 0, q.z); pivot.rotation.set(q.rx, q.ry, q.rz); pivot.position.y = hip; { const k = q.sc ?? 1, w = 1 / Math.sqrt(q.sy); g.actor.scale.set(k * w, k * q.sy, k * w); } g.actor.rotation.y = 0;
      g.body.rotation.set(q.bx, q.by, q.bz); g.head.rotation.set(q.hx, q.hy, q.hz);
      g.armL.rotation.set(-q.la[0], q.la[2] || 0, q.la[1], 'XYZ'); g.armR.rotation.set(-q.ra[0], -(q.ra[2] || 0), -q.ra[1], 'XYZ'); g.foreL.rotation.set(-q.le, 0, 0); g.foreR.rotation.set(-q.re, 0, 0);
      // hand targets (body space, x = outwards): two-bone reach so a hand really arrives where it should
      for (const [k, n, s] of [['lh', 'L', 1], ['rh', 'R', -1]]) if (q[k]) {
        const w = q[k][3] ?? 1, S = g['arm' + n].position, d = v.set(s * q[k][0], q[k][1], q[k][2]).sub(S), a = D.au, f = D.af, L = Math.min(d.length(), (a + f) * .999), dir = d.clone().normalize(), pole = new THREE.Vector3(s * .8, -.5, -.35); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
        const c = Math.min(1, (a * a + L * L - f * f) / (2 * a * L)), el = dir.clone().multiplyScalar(a * c).addScaledVector(pole, a * Math.sqrt(Math.max(0, 1 - c * c))), lo = dir.clone().multiplyScalar(L).sub(el), y = el.clone().normalize().negate(), x = new THREE.Vector3().crossVectors(lo, el).normalize(), z = new THREE.Vector3().crossVectors(x, y);
        g['arm' + n].quaternion.slerp(QY.setFromRotationMatrix(MM.makeBasis(x, y, z)), w); const bend = Math.acos(Math.max(-1, Math.min(1, el.dot(lo) / (a * f)))); g['fore' + n].rotation.x = g['fore' + n].rotation.x * (1 - w) - bend * w; }
      g.eyes.visible = g.mouth.visible = !q.joy || !g.joyEyes.children.length; g.joyEyes.visible = !!q.joy; g.joyMouth.visible = !!q.joy;
      g.legL.rotation.set(-q.ll[0], 0, q.ll[1]); g.legR.rotation.set(-q.rl[0], 0, -q.rl[1]); g.shinL.rotation.x = q.lk; g.shinR.rotation.x = q.rk;
      g.tail1.rotation.set(q.tx, q.ty, 0); g.tail2.rotation.set(q.tx * .55, q.ty * .8, 0); g.tail3.rotation.set(q.tx * .5, q.ty * .9, 0); g.back.rotation.x = q.back; g.eyes.scale.y = q.blink; g.eyes.position.y = (g.eyes.userData.y || 0) * (1 - q.blink);
      for (const n of ['prop', 'propL', 'fx']) { const e = q[n] || {}; g[n].position.set(...(e.p || [0, 0, 0])); g[n].rotation.set(...(e.r || [0, 0, 0])); g[n].scale.setScalar(e.s ?? 1); g[n].visible = e.v ?? n !== 'fx'; }
      for (let i = 1; i < 5; i++) g['spin' + i].rotation.y = (i % 2 ? 1 : -1) * (q.rot || 0);
      for (const n of ['prop', 'propL']) if (q[n]?.level != null) { // keep a carried thing upright whatever the arm does
        root.updateMatrixWorld(true); Q.setFromRotationMatrix(g[n].parent.matrixWorld).invert(); g[n].quaternion.setFromRotationMatrix(root.matrixWorld).multiply(QY.setFromAxisAngle(YY, q[n].level)); g[n].quaternion.premultiply(Q); if (q[n].r) g[n].quaternion.multiply(QR.setFromEuler(ER.set(...q[n].r))); }
      root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); let min = 9;
      if (!def.nolegs) for (const [n, up] of [['shinL', q.gL || 0], ['shinR', q.gR || 0]]) for (const f of foot) min = Math.min(min, v.copy(f).applyMatrix4(g[n].matrixWorld).applyMatrix4(inv).y - up); // gL/gR: what that foot stands on
      if (q.four || def.nolegs) for (const n of ['handL', 'handR']) min = Math.min(min, v.set(0, -.14, 0).applyMatrix4(g[n].matrixWorld).applyMatrix4(inv).y);
      if (q.plant && !def.nolegs) g.actor.position.y = -min + q.air; else g.actor.position.y = q.y; if (q.plant === false) g.actor.position.y = Math.max(q.y, def.nolegs ? q.y : q.y); g.actor.position.y += q.dy || 0; api.minFoot = min + g.actor.position.y;
    } };
  api.pose({}); return api;
}
