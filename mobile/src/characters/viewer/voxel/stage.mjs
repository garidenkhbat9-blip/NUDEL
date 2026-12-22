import * as THREE from 'three';
/** NUDEL display stage: soft studio lights, segmented pedestal. */
export function makeEnv(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x8f99a8);
  const panel = (c, i, w, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(...p); m.lookAt(0, 1, 0); s.add(m); };
  panel('#ffffff', 5, 7, 5, [3, 7, 4]); panel('#cfe4ff', 3, 3, 7, [-7, 3, 1]); panel('#ffe3c4', 2.4, 3, 6, [7, 2, -2]); panel('#ffffff', 3, 8, 2, [0, 4, -7]); panel('#c9ced8', 1, 14, 14, [0, -4, 0]);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .035).texture; g.dispose(); return t;
}
export function lights(scene, shadow = 2048) {
  const k = new THREE.DirectionalLight('#fff0dc', 2.5); k.position.set(2.2, 4.2, 3.2); k.castShadow = true; k.shadow.mapSize.set(shadow, shadow); k.shadow.radius = 5; k.shadow.bias = -.0006; k.shadow.normalBias = .012;
  Object.assign(k.shadow.camera, { left: -1.3, right: 1.3, top: 2.2, bottom: -1, near: .5, far: 10 });
  const r = new THREE.DirectionalLight('#bfe6ff', 1.7); r.position.set(-2.6, 2.6, -3); const f = new THREE.HemisphereLight('#ffffff', '#b9a89c', .55); scene.add(k, r, f); return k;
}
export function pedestal(accent = '#c9f227', warm = '#ff9a3d') {
  const g = new THREE.Group(), M = (c, r, m, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
  const lathe = (pts, m, n = 96) => { const x = new THREE.Mesh(new THREE.LatheGeometry([...pts].reverse().map(p => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), n), m); x.receiveShadow = x.castShadow = true; g.add(x); return x; };
  const steel = M('#777f8e', .38, .45), side = M('#5c6473', .42, .45);
  lathe([[0, 0], [.56, 0], [.575, -.004]], steel); lathe([[.665, -.004], [.72, -.004], [.735, -.012]], steel);
  lathe([[.735, -.012], [.90, -.105], [.905, -.125], [.905, -.155], [.88, -.175], [0, -.175]], side);
  const glow = new THREE.MeshStandardMaterial({ color: '#1b2208', emissive: accent, emissiveIntensity: 1.25 }); lathe([[.575, -.004], [.578, -.001], [.662, -.001], [.665, -.004]], glow);
  const amber = new THREE.MeshStandardMaterial({ color: '#331a08', emissive: warm, emissiveIntensity: 1.3 }), frame = M('#343a46', .5, .4), seam = M('#2a303b', .6, .3), tilt = Math.atan2(.093, .165);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4; const h = new THREE.Group(); h.rotation.y = a; g.add(h);
    const p = new THREE.Group(); p.position.set(0, -.060, .822); p.rotation.x = tilt; h.add(p);
    const b = (w, hh, d, m, y = 0) => { const x = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); x.position.y = y; p.add(x); }; b(.30, .010, .075, frame, .002); b(.27, .010, .045, amber, .005);
    const q = new THREE.Group(); q.rotation.y = a + Math.PI / 8; g.add(q); const s = new THREE.Mesh(new THREE.BoxGeometry(.007, .006, .175), seam); s.position.set(0, -.0575, .820); s.rotation.x = tilt; q.add(s);
  }
  return g;
}
