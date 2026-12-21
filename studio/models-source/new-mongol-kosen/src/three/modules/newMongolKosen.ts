import * as THREE from 'three';
import { createArchitecturalPlinthMaps } from '../textures';
import { soundFX } from '../audio';
import type { AtmosphereMode, SceneModuleInstance } from '../../types/modules';

function createHitBox(w: number, h: number, d: number, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  mesh.layers.set(1);
  mesh.name = name;
  return mesh;
}

function disposeGroupResources(group: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.normalMap) textures.add(std.normalMap);
        if (std.emissiveMap) textures.add(std.emissiveMap);
        if (std.roughnessMap) textures.add(std.roughnessMap);
      });
    }
  });
  geometries.forEach((g) => {
    if (!g.userData?.shared) g.dispose();
  });
  materials.forEach((m) => {
    if (!m.userData?.shared) m.dispose();
  });
  textures.forEach((t) => {
    if (!t.userData?.shared) t.dispose();
  });
}

interface FacadeMaps {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Slate-grey precast wing facade with neat columns of recessed white-framed classroom windows.
 */
function createSlateWindowGridMaps(
  maxAnisotropy: number,
  bgHex: string,
  cols: number,
  rows: number,
  seed: number,
): FacadeMaps {
  const w = 512;
  const h = 512;
  const aC = document.createElement('canvas');
  aC.width = w;
  aC.height = h;
  const a = aC.getContext('2d')!;

  const eC = document.createElement('canvas');
  eC.width = w;
  eC.height = h;
  const e = eC.getContext('2d')!;

  const rC = document.createElement('canvas');
  rC.width = w;
  rC.height = h;
  const r = rC.getContext('2d')!;

  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  a.fillStyle = bgHex;
  a.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  r.fillStyle = '#b4b4b4';
  r.fillRect(0, 0, w, h);

  const ch = h / rows;
  const cw = w / cols;
  a.fillStyle = 'rgba(20, 26, 36, 0.14)';
  for (let row = 1; row < rows; row++) {
    a.fillRect(0, row * ch - 1, w, 2);
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + cw * 0.24;
      const wy = row * ch + ch * 0.24;
      const ww = cw * 0.52;
      const wh = ch * 0.52;

      a.fillStyle = '#d6dde6';
      a.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      a.fillStyle = '#1b2c40';
      a.fillRect(wx, wy, ww, wh);
      a.fillStyle = '#cbd5e1';
      a.fillRect(wx + ww * 0.52, wy, 2.5, wh);
      a.fillRect(wx, wy + wh * 0.34, ww, 2.2);

      r.fillStyle = '#202020';
      r.fillRect(wx, wy, ww, wh);

      if (rnd() < 0.44) {
        e.globalAlpha = 0.45 + rnd() * 0.5;
        e.fillStyle = rnd() < 0.72 ? '#ffe5ad' : '#d2eeff';
        e.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        e.globalAlpha = 1;
      }
    }
  }

  const map = new THREE.CanvasTexture(aC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;
  const roughnessMap = new THREE.CanvasTexture(rC);
  roughnessMap.anisotropy = maxAnisotropy;
  return { map, emissiveMap, roughnessMap };
}

/**
 * Long West academic wing cool-grey facade with iconic wide continuous horizontal ribbon windows.
 */
function createRibbonWindowMaps(maxAnisotropy: number, rows = 6, cols = 12): FacadeMaps {
  const w = 1024;
  const h = 512;
  const aC = document.createElement('canvas');
  aC.width = w;
  aC.height = h;
  const a = aC.getContext('2d')!;

  const eC = document.createElement('canvas');
  eC.width = w;
  eC.height = h;
  const e = eC.getContext('2d')!;

  const rC = document.createElement('canvas');
  rC.width = w;
  rC.height = h;
  const r = rC.getContext('2d')!;

  let s = 4817;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  a.fillStyle = '#7c8590';
  a.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  r.fillStyle = '#b0b0b0';
  r.fillRect(0, 0, w, h);

  const ch = h / rows;

  for (let row = 0; row < rows; row++) {
    const wy = row * ch + ch * 0.22;
    const wh = ch * 0.56;

    const grad = a.createLinearGradient(0, wy, 0, wy + wh);
    grad.addColorStop(0, '#5a8ab5');
    grad.addColorStop(0.55, '#2b4f73');
    grad.addColorStop(1, '#1c334a');
    a.fillStyle = grad;
    a.fillRect(14, wy, w - 28, wh);

    a.strokeStyle = '#dde3ea';
    a.lineWidth = 3;
    a.strokeRect(14, wy, w - 28, wh);

    r.fillStyle = '#1b1b1b';
    r.fillRect(14, wy, w - 28, wh);

    const floorOn = rnd() < 0.65;
    const pw = (w - 28) / cols;
    for (let c = 0; c < cols; c++) {
      const px = 14 + c * pw;
      a.fillStyle = '#d3dce6';
      a.fillRect(px, wy, 3, wh);
      if (floorOn && rnd() < 0.55) {
        e.globalAlpha = 0.4 + rnd() * 0.48;
        e.fillStyle = rnd() < 0.6 ? '#eef6ff' : '#ffe3a8';
        e.fillRect(px + 4, wy + 2, pw - 6, wh - 4);
        e.globalAlpha = 1;
      }
    }
    a.fillStyle = '#c8d2dc';
    a.fillRect(14, wy + wh * 0.3, w - 28, 2);
  }

  const map = new THREE.CanvasTexture(aC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;
  const roughnessMap = new THREE.CanvasTexture(rC);
  roughnessMap.anisotropy = maxAnisotropy;
  return { map, emissiveMap, roughnessMap };
}

/**
 * Iconic rounded corner sky-blue glass rotunda curtain wall (8 stories tall).
 */
function createGlassRotundaMaps(maxAnisotropy: number): FacadeMaps {
  const w = 512;
  const h = 1024;
  const aC = document.createElement('canvas');
  aC.width = w;
  aC.height = h;
  const a = aC.getContext('2d')!;

  const eC = document.createElement('canvas');
  eC.width = w;
  eC.height = h;
  const e = eC.getContext('2d')!;

  const rC = document.createElement('canvas');
  rC.width = w;
  rC.height = h;
  const r = rC.getContext('2d')!;

  let s = 9103;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const skyGrad = a.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#5ba0dc');
  skyGrad.addColorStop(0.35, '#8ac4ee');
  skyGrad.addColorStop(0.7, '#4c88c4');
  skyGrad.addColorStop(1, '#264b73');
  a.fillStyle = skyGrad;
  a.fillRect(0, 0, w, h);

  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  r.fillStyle = '#141414';
  r.fillRect(0, 0, w, h);

  const floors = 8;
  const panes = 10;
  const fh = h / floors;
  const pw = w / panes;

  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    a.fillStyle = '#1d3752';
    a.fillRect(0, y, w, fh * 0.14);
    r.fillStyle = '#484848';
    r.fillRect(0, y, w, fh * 0.14);

    a.fillStyle = 'rgba(220, 236, 250, 0.55)';
    a.fillRect(0, y + fh * 0.54, w, 2.5);

    const floorLit = rnd() < 0.7;
    for (let p = 0; p < panes; p++) {
      const x = p * pw;
      a.fillStyle = 'rgba(255, 255, 255, 0.08)';
      if ((p + f) % 3 === 0) a.fillRect(x + 2, y + fh * 0.16, pw - 4, fh * 0.8);

      if (floorLit && rnd() < 0.52) {
        e.globalAlpha = 0.35 + rnd() * 0.5;
        e.fillStyle = rnd() < 0.65 ? '#d8f1ff' : '#ffdfa0';
        e.fillRect(x + 4, y + fh * 0.18, pw - 8, fh * 0.74);
        e.globalAlpha = 1;
      }

      a.fillStyle = '#1e3954';
      a.fillRect(x, y, 2.5, fh);
    }
  }

  const map = new THREE.CanvasTexture(aC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  const emissiveMap = new THREE.CanvasTexture(eC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;
  const roughnessMap = new THREE.CanvasTexture(rC);
  roughnessMap.anisotropy = maxAnisotropy;
  return { map, emissiveMap, roughnessMap };
}

function createRoofSignTexture(
  maxAnisotropy: number,
  text: string,
  colorHex: string,
  glowHex: string,
): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.font = '800 66px system-ui, "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = glowHex;
  ctx.shadowBlur = 14;
  ctx.fillStyle = colorHex;
  ctx.fillText(text, w / 2, h / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createBannerStripTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 192;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(10, 12, w - 20, 40);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 20px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KOSEN', w / 2, 38);

  const colors = ['#0284c7', '#dc2626', '#16a34a', '#2563eb', '#d97706', '#0f766e'];
  for (let i = 0; i < 6; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    ctx.fillStyle = colors[i];
    ctx.fillRect(16 + col * 82, 70 + row * 124, 74, 108);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(22 + col * 82, 82 + row * 124, 62, 16);
    ctx.fillRect(22 + col * 82, 108 + row * 124, 44, 10);
  }

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(10, h - 48, w - 20, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Шинэ Монгол Коосэн Технологийн Коллеж (New Mongol Institute of Technology / KOSEN)
 * True-scale L/Г-shaped campus footprint matching the real Google Maps outline verbatim:
 * - Total parcel footprint: ~19.2 (East-West X) × 21.6 (North-South Z).
 * - TOP-LEFT (North-West) ROUNDED CORNER: 8-story semi-cylindrical sky-blue reflective glass rotunda.
 * - TOP ARM (North Wing, West-to-East, x: -6.4..+9.6, z: -10.8..-3.8): slate-grey 7-story wing
 *   with 2 recessed lower floors + 5 cantilevered upper floors, vertical banner, and red "ШИНЭ МОНГОЛ" rooftop sign.
 * - LEFT LEG (West Wing, North-to-South, x: -9.6..-3.2, z: -7.6..+10.8): long 7-story wing with
 *   wide continuous horizontal ribbon windows, ground glazed lobby, 3 flagpoles, and blue "КООСЭН" rooftop sign.
 * - INNER L-CORNER NOTCH: recessed 6-tier dark-burgundy open exterior balcony connector slot.
 */
export function createNewMongolKosen(
  maxAnisotropy: number,
  _isSoftwareGl: boolean,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'new-mongol-kosen';
  // North-East urban campus zone (x: 29.8..51.2, z: -56.0..-33.0 -> clear of borders, Blue Sky & state palace)
  group.position.set(40.5, 0, -44.5);

  const stoneMaps = createArchitecturalPlinthMaps(maxAnisotropy);
  const northUpperTex = createSlateWindowGridMaps(maxAnisotropy, '#6d7580', 8, 5, 1301);
  const northLowerTex = createSlateWindowGridMaps(maxAnisotropy, '#545d68', 8, 2, 2407);
  const ribbonTex = createRibbonWindowMaps(maxAnisotropy, 6, 12);
  const rotundaTex = createGlassRotundaMaps(maxAnisotropy);
  const bannerTex = createBannerStripTexture(maxAnisotropy);
  const signRedTex = createRoofSignTexture(maxAnisotropy, 'ШИНЭ МОНГОЛ', '#ff3b30', '#ff2d20');
  const signBlueTex = createRoofSignTexture(maxAnisotropy, 'КООСЭН', '#38bdf8', '#0284c7');

  const plazaMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    color: 0xc8cdd4,
    roughness: 0.84,
    metalness: 0.04,
  });
  const slateWallMat = new THREE.MeshStandardMaterial({
    color: 0x6b737d,
    roughness: 0.72,
    metalness: 0.08,
  });
  const lightConcreteMat = new THREE.MeshStandardMaterial({
    color: 0xbcc2c9,
    roughness: 0.68,
    metalness: 0.05,
  });
  const maroonBalconyMat = new THREE.MeshStandardMaterial({
    color: 0x5c262e,
    roughness: 0.58,
    metalness: 0.14,
  });
  const railWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xdce3ec,
    roughness: 0.34,
    metalness: 0.62,
  });
  const flagpoleMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.25,
    metalness: 0.86,
  });
  const lobbyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16344f,
    emissive: 0xffd796,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const roofAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  const makeLitFacadeMat = (maps: FacadeMaps, emissiveHex: number, clearcoat = 0.0) =>
    new THREE.MeshPhysicalMaterial({
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      emissiveMap: maps.emissiveMap,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: 0.95,
      roughness: clearcoat > 0.2 ? 0.22 : 0.72,
      metalness: clearcoat > 0.2 ? 0.58 : 0.1,
      clearcoat,
      clearcoatRoughness: 0.06,
    });

  const northUpperMat = makeLitFacadeMat(northUpperTex, 0xffdf9e, 0.0);
  const northLowerMat = makeLitFacadeMat(northLowerTex, 0xffd994, 0.0);
  const ribbonMat = makeLitFacadeMat(ribbonTex, 0xe8f3ff, 0.28);
  const rotundaGlassMat = makeLitFacadeMat(rotundaTex, 0xd4eeff, 1.0);

  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.5,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const signRedMat = new THREE.MeshBasicMaterial({
    map: signRedTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const signBlueMat = new THREE.MeshBasicMaterial({
    map: signBlueTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  // ============================================================================
  // 1. CLEAN CAMPUS PLAZA BASE MATCHING L-SHAPED PARCEL
  // ============================================================================
  const campusBase = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.22, 23.0), plazaMat);
  campusBase.position.y = 0.11;
  campusBase.receiveShadow = true;
  group.add(campusBase);

  // Subtle decorative cream-capped perimeter posts along the North-West front sidewalk
  const postGeo = new THREE.BoxGeometry(0.28, 0.78, 0.28);
  const capGeo = new THREE.BoxGeometry(0.38, 0.14, 0.38);
  for (let i = 0; i < 6; i++) {
    const px = -1.2 + i * 2.05;
    const post = new THREE.Mesh(postGeo, slateWallMat);
    post.position.set(px, 0.61, -11.1);
    const cap = new THREE.Mesh(capGeo, lightConcreteMat);
    cap.position.set(px, 1.05, -11.1);
    group.add(post, cap);
  }

  // ============================================================================
  // 2. TOP ARM (NORTH WING, x: -3.2..+9.6, z: -10.8..-3.8)
  //    2 Recessed Lower Floors + 5 Cantilevered Upper Floors (matches photo left wing!)
  // ============================================================================
  const northLowerMats = [
    northLowerMat, // +X east end
    slateWallMat, // -X joins rotunda
    slateWallMat,
    slateWallMat,
    northLowerMat, // +Z inner courtyard
    northLowerMat, // -Z hero north street face!
  ];
  const northLower = new THREE.Mesh(new THREE.BoxGeometry(12.4, 3.7, 6.2), northLowerMats);
  northLower.position.set(3.2, 2.07, -7.1); // y: 0.22..3.92
  northLower.castShadow = true;
  northLower.receiveShadow = true;
  group.add(northLower);

  const northUpperMats = [
    northUpperMat, // +X east end
    slateWallMat, // -X joins rotunda
    lightConcreteMat, // +Y roof
    slateWallMat,
    northUpperMat, // +Z inner courtyard
    northUpperMat, // -Z hero north overhang!
  ];
  // Overhangs cleanly outward toward north (-Z) and east (+X) just like the photo!
  const northUpper = new THREE.Mesh(new THREE.BoxGeometry(13.0, 8.9, 6.9), northUpperMats);
  northUpper.position.set(3.1, 8.37, -7.35); // y: 3.92..12.82, z: -10.8..-3.9
  northUpper.castShadow = true;
  northUpper.receiveShadow = true;
  group.add(northUpper);

  // Subtle recessed inner notch step right inside the L-corner matching the map (x: -3.2..-0.8, z: -4.6..-3.8)
  const notchTrim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 12.35, 0.72), slateWallMat);
  notchTrim.position.set(-2.0, 6.395, -4.16);
  group.add(notchTrim);

  // Vertical college photo banner on the North-West wall right beside the rounded glass rotunda!
  const bannerWall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 13.3, 6.2), slateWallMat);
  bannerWall.position.set(-3.1, 6.87, -7.2); // y: 0.22..13.52
  bannerWall.castShadow = true;
  group.add(bannerWall);

  const bannerPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 4.15), bannerMat);
  bannerPanel.position.set(-3.1, 7.3, -10.36);
  bannerPanel.rotation.y = Math.PI;
  group.add(bannerPanel);

  // Glowing Red Rooftop Sign "ШИНЭ МОНГОЛ" atop North Wing corner facing North-West (-Z)
  const redSign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.35), signRedMat);
  redSign.position.set(-0.8, 13.92, -10.6);
  redSign.rotation.y = Math.PI;
  group.add(redSign);

  // Also subtle back-side rooftop signage visible when orbiting from courtyard (+Z)
  const redSignBack = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.28), signRedMat);
  redSignBack.position.set(2.8, 13.62, -3.72);
  group.add(redSignBack);

  // ============================================================================
  // 3. NORTH-WEST ROUNDED CORNER: 8-STORY SKY-BLUE GLASS ROTUNDA (HERO!)
  //    Exact quarter/semi-cylinder corner shown on Google Maps!
  // ============================================================================
  const rotRadius = 3.2;
  const rotH = 13.6;
  const rotCenterX = -6.4;
  const rotCenterZ = -7.6;

  // Solid cylinder core tinted slate inside so zero hollow seams from any angle
  const rotCore = new THREE.Mesh(
    new THREE.CylinderGeometry(rotRadius - 0.14, rotRadius - 0.14, rotH, 24),
    slateWallMat,
  );
  rotCore.position.set(rotCenterX, 0.22 + rotH * 0.5, rotCenterZ);
  rotCore.castShadow = true;
  group.add(rotCore);

  // Sweeping reflective sky-blue curtain-wall drum curving around the entire NW corner
  const rotGeo = new THREE.CylinderGeometry(
    rotRadius,
    rotRadius,
    rotH,
    32,
    1,
    false,
    Math.PI * 0.72,
    Math.PI * 1.06,
  );
  const rotMesh = new THREE.Mesh(rotGeo, rotundaGlassMat);
  rotMesh.position.set(rotCenterX, 0.22 + rotH * 0.5, rotCenterZ);
  rotMesh.castShadow = true;
  rotMesh.receiveShadow = true;
  group.add(rotMesh);

  // Thick light-grey concrete circular crown drum cap above the glass atrium
  const rotCap = new THREE.Mesh(
    new THREE.CylinderGeometry(rotRadius + 0.12, rotRadius + 0.1, 0.72, 32),
    lightConcreteMat,
  );
  rotCap.position.set(rotCenterX, 14.12, rotCenterZ);
  rotCap.castShadow = true;
  group.add(rotCap);

  // Subtle sky-blue rim light arc hugging the NW rounded crown
  const rotRim = new THREE.Mesh(
    new THREE.TorusGeometry(rotRadius + 0.08, 0.055, 8, 32, Math.PI),
    roofAccentMat,
  );
  rotRim.rotation.x = Math.PI / 2;
  rotRim.rotation.z = Math.PI * 0.75;
  rotRim.position.set(rotCenterX, 13.78, rotCenterZ);
  group.add(rotRim);

  // ============================================================================
  // 4. RECESSED 6-TIER DARK-BURGUNDY OPEN BALCONY SLOT (BETWEEN ROTUNDA & WEST WING)
  // ============================================================================
  const slotX = -7.65;
  const slotZ = -3.85;
  for (let b = 0; b < 6; b++) {
    const by = 2.6 + b * 1.68;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 1.55), maroonBalconyMat);
    deck.position.set(-9.15, by, slotZ);
    deck.castShadow = true;
    group.add(deck);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.48), railWhiteMat);
    rail.position.set(-9.76, by + 0.52, slotZ);
    group.add(rail);
  }
  [slotZ - 0.68, slotZ + 0.68].forEach((bz) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.12, 11.4, 0.12), railWhiteMat);
    col.position.set(-9.72, 6.5, bz);
    group.add(col);
  });
  const slotBack = new THREE.Mesh(new THREE.BoxGeometry(4.6, 12.2, 1.6), slateWallMat);
  slotBack.position.set(slotX + 1.25, 6.32, slotZ);
  group.add(slotBack);

  // ============================================================================
  // 5. LONG LEFT LEG (WEST WING, x: -9.6..-3.2, z: -3.1..+10.8 — FULL TRUE SCALE!)
  //    7-story academic block with wide horizontal ribbon windows & glazed ground lobby
  // ============================================================================
  const westLen = 13.9;
  const westCenterZ = 3.85; // spans -3.1 .. +10.8

  // Ground-floor recessed glazed main entrance lobby facing West (-X)
  const westLobby = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.35, westLen - 0.4), lobbyGlassMat);
  westLobby.position.set(-6.4, 1.39, westCenterZ); // y: 0.22..2.57
  group.add(westLobby);

  // Projecting entrance canopy & 3 slender flagpoles along the West entry plaza
  const entryAwning = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 3.8), railWhiteMat);
  entryAwning.position.set(-9.75, 2.38, -0.6);
  entryAwning.castShadow = true;
  group.add(entryAwning);

  const westBodyMats = [
    ribbonMat, // +X inner courtyard face
    ribbonMat, // -X hero west ribbon-window face!
    lightConcreteMat, // +Y roof
    slateWallMat, // -Y
    ribbonMat, // +Z south end
    slateWallMat, // -Z joins balcony slot
  ];
  const westUpper = new THREE.Mesh(new THREE.BoxGeometry(6.4, 10.25, westLen), westBodyMats);
  westUpper.position.set(-6.4, 7.69, westCenterZ); // y: 2.57..12.82
  westUpper.castShadow = true;
  westUpper.receiveShadow = true;
  group.add(westUpper);

  // Rooftop stepped penthouse + glowing blue "КООСЭН" sign facing West (-X)
  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.15, 5.2), lightConcreteMat);
  penthouse.position.set(-6.1, 13.38, 1.2);
  penthouse.castShadow = true;
  group.add(penthouse);

  const blueSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.12), signBlueMat);
  blueSign.position.set(-9.66, 13.52, 0.8);
  blueSign.rotation.y = -Math.PI / 2;
  group.add(blueSign);

  // 3 slender metallic campus flagpoles beside the West entrance
  const flagColors = [0x2563eb, 0xdc2626, 0x0ea5e9];
  flagColors.forEach((hex, idx) => {
    const fz = -2.2 + idx * 0.95;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 5.2, 6), flagpoleMat);
    pole.position.set(-10.05, 2.82, fz);
    group.add(pole);

    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.42),
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    flag.position.set(-10.05, 5.1, fz + 0.39);
    flag.rotation.y = Math.PI / 2;
    group.add(flag);
  });

  const hitTarget = createHitBox(21.0, 15.5, 23.4, 'new-mongol-kosen');
  hitTarget.position.set(0, 7.2, 0);
  group.add(hitTarget);

  let galaMode = false;
  let currentAtm: AtmosphereMode = 'night';

  return {
    id: 'new-mongol-kosen',
    group,
    hitTarget,
    setAtmosphere: (mode: AtmosphereMode) => {
      currentAtm = mode;
    },
    triggerAction: () => {
      galaMode = !galaMode;
      soundFX.playPinChime(galaMode ? 1.24 : 0.92);
    },
    update: (dt, elapsed) => {
      const winTarget =
        (currentAtm === 'night' ? 1.05 : currentAtm === 'golden' ? 0.58 : 0.14) +
        (galaMode ? 0.65 : 0);
      northUpperMat.emissiveIntensity = THREE.MathUtils.damp(
        northUpperMat.emissiveIntensity,
        winTarget * 0.9,
        3,
        dt,
      );
      northLowerMat.emissiveIntensity = THREE.MathUtils.damp(
        northLowerMat.emissiveIntensity,
        winTarget * 0.85,
        3,
        dt,
      );
      ribbonMat.emissiveIntensity = THREE.MathUtils.damp(
        ribbonMat.emissiveIntensity,
        winTarget * 0.95,
        3,
        dt,
      );
      rotundaGlassMat.emissiveIntensity = THREE.MathUtils.damp(
        rotundaGlassMat.emissiveIntensity,
        winTarget * 0.88,
        3,
        dt,
      );
      lobbyGlassMat.emissiveIntensity = THREE.MathUtils.damp(
        lobbyGlassMat.emissiveIntensity,
        winTarget * 0.92,
        3,
        dt,
      );

      const pulse = galaMode ? Math.sin(elapsed * 3.2) * 0.45 : Math.sin(elapsed * 1.1) * 0.08;
      roofAccentMat.emissiveIntensity =
        (currentAtm === 'night' ? 1.25 : 0.45) + (galaMode ? 0.75 : 0) + pulse;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
