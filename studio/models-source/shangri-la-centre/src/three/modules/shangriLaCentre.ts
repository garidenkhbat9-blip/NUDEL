import * as THREE from 'three';
import { createArchitecturalPlinthMaps, createBrushedBronzeMaps } from '../textures';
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

/** Builds a flat horizontal ribbon mesh along an XZ curve with constant width (zero twist / z-fighting). */
function createFlatRoadRibbon(
  pointsXZ: [number, number][],
  width: number,
  y: number,
  samples = 64,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    pointsXZ.map(([x, z]) => new THREE.Vector3(x, y, z)),
    false,
    'catmullrom',
    0.45,
  );
  const pts = curve.getPoints(samples);
  const halfW = width * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tangent = new THREE.Vector3();
  const perp = new THREE.Vector3();

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i === 0) {
      tangent.subVectors(pts[1], pts[0]);
    } else if (i === pts.length - 1) {
      tangent.subVectors(pts[i], pts[i - 1]);
    } else {
      tangent.subVectors(pts[i + 1], pts[i - 1]);
    }
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();
    perp.set(-tangent.z, 0, tangent.x);

    positions.push(
      p.x + perp.x * halfW,
      y,
      p.z + perp.z * halfW,
      p.x - perp.x * halfW,
      y,
      p.z - perp.z * halfW,
    );
    const v = i / (pts.length - 1);
    uvs.push(0, v, 1, v);

    if (i < pts.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface FacadeTexSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * TOWER A — Shangri-La Hotel Hero Facade (Cream-Beige Limestone Grid)
 */
function createHotelLimestoneTextures(maxAnisotropy: number): FacadeTexSet {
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

  let s = 2107;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const bg = a.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#dbd0be');
  bg.addColorStop(0.5, '#cbbca6');
  bg.addColorStop(1, '#bfb098');
  a.fillStyle = bg;
  a.fillRect(0, 0, w, h);

  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);

  r.fillStyle = '#b8b8b8';
  r.fillRect(0, 0, w, h);

  const floors = 20;
  const cols = 7;
  const cellH = h / floors;
  const cellW = w / cols;

  for (let f = 0; f < floors; f++) {
    const y = f * cellH;
    a.fillStyle = 'rgba(95, 82, 66, 0.25)';
    a.fillRect(0, y, w, 3);

    const winY = y + cellH * 0.26;
    const winH = cellH * 0.56;

    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const winX = x + cellW * 0.14;
      const winW = cellW * 0.72;

      a.fillStyle = '#182635';
      a.fillRect(winX, winY, winW, winH);
      a.fillStyle = '#334155';
      a.fillRect(winX + winW * 0.48, winY, 2, winH);
      r.fillStyle = '#242424';
      r.fillRect(winX, winY, winW, winH);

      if (rnd() < 0.46) {
        e.globalAlpha = 0.42 + rnd() * 0.55;
        e.fillStyle = rnd() < 0.8 ? '#ffcf82' : '#ffe9be';
        e.fillRect(winX + 2, winY + 2, winW - 4, winH - 4);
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
 * Rich deep sapphire-teal curtain wall for Hotel glass wing, Peak Vue, and Office faces
 */
function createBlueGlassTowerTextures(
  maxAnisotropy: number,
  seedOffset: number,
  floors: number,
  cols: number,
  warmBias: number,
  topHex = '#154470',
  botHex = '#091e36',
): FacadeTexSet {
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

  let s = 3301 + seedOffset * 173;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const grad = a.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, botHex);
  grad.addColorStop(1, topHex);
  a.fillStyle = grad;
  a.fillRect(0, 0, w, h);

  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  r.fillStyle = '#181818';
  r.fillRect(0, 0, w, h);

  const cellH = h / floors;
  const cellW = w / cols;

  for (let f = 0; f < floors; f++) {
    const y = f * cellH;
    const isTopCrown = f <= 1;
    const spandrelH = Math.max(5, cellH * (isTopCrown ? 0.78 : 0.34));

    // Crisp dark architectural spandrel band
    a.fillStyle = '#091626';
    a.fillRect(0, y, w, spandrelH);
    a.fillStyle = '#2d5278';
    a.fillRect(0, y + spandrelH - 1.5, w, 1.5);
    r.fillStyle = '#686868';
    r.fillRect(0, y, w, spandrelH);

    if (isTopCrown) continue;

    // Refined floor-by-floor warm suite lighting (never flat checkerboard)
    const floorLit = warmBias > 0.6 ? 0.38 + rnd() * 0.36 : 0.22 + rnd() * 0.34;
    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const px = x + 3;
      const py = y + spandrelH + 2;
      const pw = cellW - 6;
      const ph = cellH - spandrelH - 3;

      a.fillStyle = `rgba(92, 165, 224, ${(0.05 + rnd() * 0.1).toFixed(3)})`;
      a.fillRect(px, py, pw, ph);

      if (rnd() < floorLit) {
        const isWarm = rnd() < warmBias;
        e.globalAlpha = 0.38 + rnd() * 0.56;
        e.fillStyle = isWarm ? '#ffc45e' : '#9ed9ff';
        e.fillRect(px + 1, py + 1, pw - 2, ph - 2);
        e.globalAlpha = 1;
      }

      // Slim dark vertical aluminum mullions
      a.fillStyle = '#0b1929';
      a.fillRect(x, y, 3, cellH);
      r.fillStyle = '#5c5c5c';
      r.fillRect(x, y, 3, cellH);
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
 * Iconic Tower B (Office Tower) Side Elevation Texture matching the dusk photo:
 * Left cool-white office wing | Solid obsidian core with 1 vertical column of golden windows | Right cyan office flank
 */
function createOfficeNightSideTextures(maxAnisotropy: number): FacadeTexSet {
  const w = 1024;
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

  let s = 7711;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  a.fillStyle = '#091829';
  a.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  r.fillStyle = '#202020';
  r.fillRect(0, 0, w, h);

  const floors = 24;
  const cellH = h / floors;

  for (let f = 0; f < floors; f++) {
    const y = f * cellH;
    const isTop = f <= 1;
    const spandrelH = cellH * (isTop ? 0.85 : 0.34);

    a.fillStyle = '#0f2033';
    a.fillRect(0, y, w, spandrelH);
    r.fillStyle = '#6c6c6c';
    r.fillRect(0, y, w, spandrelH);
    if (isTop) continue;

    const wy = y + spandrelH + 2;
    const wh = cellH - spandrelH - 4;

    for (let c = 0; c < 5; c++) {
      const px = 18 + c * 50;
      a.fillStyle = 'rgba(130, 195, 240, 0.16)';
      a.fillRect(px + 2, wy, 46, wh);
      if (rnd() < 0.72) {
        e.globalAlpha = 0.55 + rnd() * 0.45;
        e.fillStyle = rnd() < 0.7 ? '#eef7d4' : '#c6f0ff';
        e.fillRect(px + 2, wy, 46, wh);
      }
      e.globalAlpha = 1;
    }

    if (f >= 3 && f <= 20) {
      e.fillStyle = '#ffcf70';
      e.globalAlpha = 0.92;
      e.fillRect(w * 0.53, wy + 2, 58, wh - 2);
      e.globalAlpha = 1;
    }

    for (let c = 0; c < 3; c++) {
      const px = 825 + c * 58;
      a.fillStyle = 'rgba(130, 195, 240, 0.14)';
      a.fillRect(px + 2, wy, 54, wh);
      if (rnd() < 0.52) {
        e.globalAlpha = 0.45 + rnd() * 0.5;
        e.fillStyle = '#a8e6ff';
        e.fillRect(px + 2, wy, 54, wh);
      }
      e.globalAlpha = 1;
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

/** Creates the warm-beige & horizontal terracotta-bronze striped Shangri-La Mall podium facade texture */
function createMallStripedCladdingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d8cbb8';
  ctx.fillRect(0, 0, w, h);

  const stripes = [
    { y: 24, h: 18, col: '#b07b5c' },
    { y: 68, h: 14, col: '#c49674' },
    { y: 112, h: 20, col: '#9e6c52' },
    { y: 162, h: 14, col: '#c8a686' },
    { y: 202, h: 28, col: '#2d333d' },
  ];
  stripes.forEach((st) => {
    ctx.fillStyle = st.col;
    ctx.fillRect(0, st.y, w, st.h);
  });

  ctx.fillStyle = 'rgba(70, 58, 46, 0.2)';
  for (let x = 0; x < w; x += 32) {
    ctx.fillRect(x, 0, 2, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Creates crisp dark architectural glass curtain-wall texture with bronze mullions (for ground storefronts & corner atrium). */
function createRetailCurtainWallTexture(
  maxAnisotropy: number,
  cols: number,
  rows: number,
  warmLobby: boolean,
): FacadeTexSet {
  const w = 512;
  const h = 256;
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

  // Deep reflective blue-teal glazing (no bleed-through)
  const grad = a.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#183d54');
  grad.addColorStop(0.55, warmLobby ? '#263a47' : '#0f2738');
  grad.addColorStop(1, '#10212e');
  a.fillStyle = grad;
  a.fillRect(0, 0, w, h);

  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  r.fillStyle = '#1f1f1f';
  r.fillRect(0, 0, w, h);

  const cw = w / cols;
  const ch = h / rows;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const px = col * cw + 4;
      const py = row * ch + 4;
      const pw = cw - 8;
      const ph = ch - 8;

      if (warmLobby) {
        const g = e.createLinearGradient(0, py, 0, py + ph);
        g.addColorStop(0, '#ffd994');
        g.addColorStop(0.65, '#ffbe66');
        g.addColorStop(1, '#8a5d29');
        e.globalAlpha = row === rows - 1 ? 0.85 : 0.45;
        e.fillStyle = g;
        e.fillRect(px, py, pw, ph);
        e.globalAlpha = 1;
      } else if ((row + col) % 2 === 0 || row === rows - 1) {
        e.globalAlpha = row === rows - 1 ? 0.42 : 0.2;
        e.fillStyle = row === rows - 1 ? '#ffd898' : '#7cc8e8';
        e.fillRect(px, py, pw, ph);
        e.globalAlpha = 1;
      }

      // Mullion borders
      a.strokeStyle = '#332d27';
      a.lineWidth = 6;
      a.strokeRect(col * cw + 1, row * ch + 1, cw - 2, ch - 2);
      r.strokeStyle = '#707070';
      r.lineWidth = 6;
      r.strokeRect(col * cw + 1, row * ch + 1, cw - 2, ch - 2);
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

/** Generates either the full "[emblem] Shangri-La" golden logo OR the standalone square golden emblem */
function createShangriLaLogoTexture(
  maxAnisotropy: number,
  emblemOnly: boolean,
): THREE.CanvasTexture {
  const w = emblemOnly ? 192 : 512;
  const h = emblemOnly ? 192 : 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const drawCrest = (cx: number, cy: number, scale: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#d4a644';
    ctx.strokeStyle = '#f5d27a';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(30, -8);
    ctx.lineTo(24, 28);
    ctx.lineTo(-24, 28);
    ctx.lineTo(-30, -8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#141923';
    ctx.fillRect(-16, -2, 32, 6);
    ctx.fillRect(-11, 10, 22, 6);
    ctx.fillRect(-5, -18, 10, 8);
    ctx.restore();
  };

  if (emblemOnly) {
    drawCrest(w / 2, h / 2, 2.0);
  } else {
    drawCrest(62, 64, 0.96);
    ctx.fillStyle = '#c89634';
    ctx.font = '700 62px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Shangri-La', 106, 68);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Шангри-Ла Төв Улаанбаатар — 3 Цамхагт C/U Хэлбэрийн Бүтэн Цогцолбор
 * Matches the real top-down map orientation (rotated -90° around Y), aerial daylight photo, and dusk side view:
 * - Front / Parking side (local +Z / world -X): Recessed colonnade gallery + REAL OPEN ground-floor
 *   pass-through portal beneath the upper green-roof terrace bridge so the inner courtyard is visible.
 * - Olympic Street main Mall side (local +X / world +Z): Open recessed double-height glass pedestrian
 *   main entrance with projecting champagne-gold canopy, warm lobby glow, street-level storefronts,
 *   digital display screens, and a clean flush dark-teal corner glass atrium under Peak Vue.
 * - Clean architectural presentation with no parked cars and no trees.
 */
export function createShangriLaCentre(
  maxAnisotropy: number,
  _isSoftwareGl: boolean,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'shangri-la-centre';
  // Southwest landmark plaza, rotated -90° so П.Гэндэнгийн гудамж sits east (+X), Olympic St south (+Z),
  // Amusement Park Parking west (-X), and Hotel/Ballroom north (-Z).
  // World bounds: x: -52.4..-30.6, z: 28.7..56.3 (clear of border, river & Zaisan).
  group.position.set(-41.5, 0, 42.5);
  group.rotation.y = -Math.PI / 2;

  const stoneMaps = createArchitecturalPlinthMaps(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);

  const hotelCreamTex = createHotelLimestoneTextures(maxAnisotropy);
  const hotelBlueTex = createBlueGlassTowerTextures(maxAnisotropy, 1, 20, 6, 0.36, '#185082', '#0b223d');
  const officeBlueTex = createBlueGlassTowerTextures(maxAnisotropy, 2, 24, 10, 0.3, '#14446f', '#091d33');
  const officeSideNightTex = createOfficeNightSideTextures(maxAnisotropy);
  const peakBroadTex = createBlueGlassTowerTextures(maxAnisotropy, 3, 32, 9, 0.56, '#12497a', '#081f38');
  const peakNarrowTex = createBlueGlassTowerTextures(maxAnisotropy, 4, 32, 5, 0.64, '#0f3961', '#071a30');
  const mallStripeTex = createMallStripedCladdingTexture(maxAnisotropy);
  const cornerAtriumTex = createRetailCurtainWallTexture(maxAnisotropy, 5, 3, false);
  const lobbyStorefrontTex = createRetailCurtainWallTexture(maxAnisotropy, 6, 2, true);
  const logoFullTex = createShangriLaLogoTexture(maxAnisotropy, false);
  const logoEmblemTex = createShangriLaLogoTexture(maxAnisotropy, true);

  // Materials
  const plazaStoneMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: 0xc2c6cc,
    roughness: 0.84,
    metalness: 0.04,
  });
  const drivewayMat = new THREE.MeshStandardMaterial({
    color: 0x7e8a99,
    roughness: 0.88,
    metalness: 0.04,
  });
  const creamStoneMat = new THREE.MeshStandardMaterial({
    color: 0xdfd3be,
    roughness: 0.68,
    metalness: 0.04,
  });
  const mallStripeMat = new THREE.MeshStandardMaterial({
    map: mallStripeTex,
    roughness: 0.62,
    metalness: 0.08,
  });
  const tanLouverMat = new THREE.MeshStandardMaterial({
    color: 0xa69276,
    roughness: 0.65,
    metalness: 0.12,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: 0x16202e,
    roughness: 0.42,
    metalness: 0.68,
  });
  const bronzeMullionMat = new THREE.MeshStandardMaterial({
    color: 0x3b332a,
    roughness: 0.36,
    metalness: 0.72,
  });
  const greenRoofMat = new THREE.MeshStandardMaterial({
    color: 0x4b8a42,
    roughness: 0.9,
    metalness: 0.02,
  });
  const brightLawnMat = new THREE.MeshStandardMaterial({
    color: 0x5ca14c,
    roughness: 0.92,
    metalness: 0.02,
  });
  const pergolaWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.78 });
  const skylightMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.3,
  });
  const goldLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: 1.9,
    roughness: 0.14,
  });
  const soffitGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: 0xffcf78,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const mallScreenMat = new THREE.MeshStandardMaterial({
    color: 0xe6f1ff,
    emissive: 0xbfdfff,
    emissiveIntensity: 0.95,
    roughness: 0.18,
    metalness: 0.15,
  });
  const champagneMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xd8bd8a,
    roughness: 0.26,
    metalness: 0.88,
    anisotropy: 0.75,
  });
  const redBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xfca5a5,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const mallBillMat = new THREE.MeshStandardMaterial({
    color: 0x1e2942,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.72,
    roughness: 0.22,
  });

  const makeFacadeMat = (tex: FacadeTexSet, emissiveTint: number) =>
    new THREE.MeshPhysicalMaterial({
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color(emissiveTint),
      emissiveIntensity: 1.05,
      roughness: 0.58,
      metalness: 0.52,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });

  const hotelCreamMat = makeFacadeMat(hotelCreamTex, 0xffd78c);
  const hotelBlueMat = makeFacadeMat(hotelBlueTex, 0xffe4ad);
  const officeBlueMat = makeFacadeMat(officeBlueTex, 0xd8f0ff);
  const officeSideNightMat = makeFacadeMat(officeSideNightTex, 0xfff5db);
  const peakBroadMat = makeFacadeMat(peakBroadTex, 0xffc86b);
  const peakNarrowMat = makeFacadeMat(peakNarrowTex, 0xffcc70);
  const cornerAtriumMat = makeFacadeMat(cornerAtriumTex, 0xffe2b0);
  const lobbyStorefrontMat = makeFacadeMat(lobbyStorefrontTex, 0xffd690);

  const logoFullMat = new THREE.MeshBasicMaterial({
    map: logoFullTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const logoEmblemMat = new THREE.MeshBasicMaterial({
    map: logoEmblemTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // ============================================================================
  // 1. CLEAN ARCHITECTURAL PARCEL BASE & COURTYARD DROP-OFF U-LOOP DRIVEWAY
  // ============================================================================
  const campusBase = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.2, 21.8), plazaStoneMat);
  campusBase.position.y = 0.1;
  campusBase.receiveShadow = true;
  group.add(campusBase);

  // Curved grey asphalt drop-off U-loop entering from П.Гэндэнгийн гудамж (local -Z / world +X)
  const loopGeo = createFlatRoadRibbon(
    [
      [-2.7, -10.85],
      [-2.7, -6.4],
      [-2.7, -1.8],
      [-2.4, 1.3],
      [-0.45, 2.3],
      [1.75, 1.4],
      [1.9, -0.35],
      [0.35, -1.45],
    ],
    0.92,
    0.24,
    56,
  );
  const loopMesh = new THREE.Mesh(loopGeo, drivewayMat);
  loopMesh.receiveShadow = true;
  group.add(loopMesh);

  const loopTip = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 16), drivewayMat);
  loopTip.position.set(0.35, 0.22, -1.45);
  group.add(loopTip);

  // ============================================================================
  // 2. C/U-SHAPED SHANGRI-LA MALL PODIUM
  //    - local +X (Olympic Street): OPEN MAIN PEDESTRIAN ENTRANCE + STOREFRONTS + SCREENS
  //    - local +Z (Parking / Front): RECESSED COLONNADE + OPEN PASS-THROUGH TO COURTYARD
  // ============================================================================
  // 2A. East Spine (along Olympic Street): x +6.2..+12.6, z -10.0..+3.6 (stops flush at corner atrium!)
  // Split ground level around the open recessed pedestrian entrance vestibule (z: -4.6 .. +1.4)
  const eastUpperBeam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.22, 13.6), mallStripeMat);
  eastUpperBeam.position.set(9.4, 3.45, -3.2); // y: 2.34 .. 4.56
  eastUpperBeam.castShadow = true;
  eastUpperBeam.receiveShadow = true;
  group.add(eastUpperBeam);

  // Ground-level north flank of East Spine (z: -10.0 .. -4.6, d=5.4)
  const eastNorthBase = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.14, 5.4), mallStripeMat);
  eastNorthBase.position.set(9.4, 1.27, -7.3);
  eastNorthBase.castShadow = true;
  eastNorthBase.receiveShadow = true;
  group.add(eastNorthBase);

  // Street-level warm-lit storefront glass along north flank (local +X face)
  const northStorefront = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.8), lobbyStorefrontMat);
  northStorefront.position.set(12.63, 1.15, -7.3);
  northStorefront.rotation.y = Math.PI / 2;
  group.add(northStorefront);

  // Ground-level south flank of East Spine (z: +1.4 .. +3.6, d=2.2)
  const eastSouthBase = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.14, 2.2), mallStripeMat);
  eastSouthBase.position.set(9.4, 1.27, 2.5);
  eastSouthBase.castShadow = true;
  eastSouthBase.receiveShadow = true;
  group.add(eastSouthBase);

  const southFlankStorefront = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.8), lobbyStorefrontMat);
  southFlankStorefront.position.set(12.63, 1.15, 2.5);
  southFlankStorefront.rotation.y = Math.PI / 2;
  group.add(southFlankStorefront);

  // OPEN RECESSED MAIN MALL ENTRANCE VESTIBULE (z: -4.6 .. +1.4, w=6.0, recessed 1.15u deep!)
  const vestibuleCore = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.14, 6.0), darkSlateMat);
  vestibuleCore.position.set(8.8, 1.27, -1.6); // right face sits at x = +11.4
  group.add(vestibuleCore);

  // Warm illuminated glass double-door wall recessed inside the vestibule
  const vestibuleGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.7, 2.04), lobbyStorefrontMat);
  vestibuleGlass.position.set(11.43, 1.22, -1.6);
  vestibuleGlass.rotation.y = Math.PI / 2;
  group.add(vestibuleGlass);

  // Side recessed glass cheeks closing vestibule cleanly
  [-4.56, 1.36].forEach((cz) => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.14, 0.08), bronzeMullionMat);
    cheek.position.set(12.0, 1.27, cz);
    group.add(cheek);
  });

  // Exterior bronze structural columns framing the open main entrance bay
  [-4.3, -2.5, -0.7, 1.1].forEach((cz) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.14, 0.24), champagneMat);
    col.position.set(12.52, 1.27, cz);
    col.castShadow = true;
    group.add(col);
  });

  // Projecting champagne-gold entrance canopy with warm under-canopy downlight glow
  const entryCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 6.4), champagneMat);
  entryCanopy.position.set(12.95, 2.34, -1.6);
  entryCanopy.castShadow = true;
  group.add(entryCanopy);

  const entrySoffit = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 5.8), soffitGlowMat);
  entrySoffit.position.set(12.78, 2.24, -1.6);
  group.add(entrySoffit);

  // Wide welcoming cream stone entry steps/apron along Olympic Street main entrance
  const entryApron = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 6.8), creamStoneMat);
  entryApron.position.set(13.02, 0.22, -1.6);
  entryApron.receiveShadow = true;
  group.add(entryApron);

  // Golden "[crest] Shangri-La" entrance logo above the main Mall canopy
  const mallEntryLogo = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.74), logoFullMat);
  mallEntryLogo.position.set(12.66, 3.05, -1.6);
  mallEntryLogo.rotation.y = Math.PI / 2;
  group.add(mallEntryLogo);

  // Bright illuminated Mall billboard panels along the upper Olympic St facade (matching dusk photo!)
  const screenSpecs: [number, number, number][] = [
    [-7.3, 3.38, 3.2],
    [2.5, 3.38, 1.6],
  ];
  screenSpecs.forEach(([sz, sy, sw]) => {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.18, sw + 0.2), darkSlateMat);
    bezel.position.set(12.62, sy, sz);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(sw, 0.98), mallScreenMat);
    panel.position.set(12.7, sy, sz);
    panel.rotation.y = Math.PI / 2;
    group.add(bezel, panel);
  });

  // East Spine parapet & green roof spanning full length (z: -10.0 .. +9.8)
  const eastSpineParapet = new THREE.Mesh(new THREE.BoxGeometry(6.48, 0.18, 19.88), creamStoneMat);
  eastSpineParapet.position.set(9.4, 4.54, -0.1);
  group.add(eastSpineParapet);

  const eastGreenRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.12, 19.1), greenRoofMat);
  eastGreenRoof.position.set(9.4, 4.66, -0.1);
  eastGreenRoof.receiveShadow = true;
  group.add(eastGreenRoof);

  // 2B. Peak Vue Corner Glass Retail Atrium (x +6.2..+12.6, z +3.6..+9.8)
  // Built cleanly flush with ZERO overlapping beige stripes behind the glass!
  const seAtriumMats = [
    cornerAtriumMat, // +X Olympic St
    cornerAtriumMat, // -X courtyard
    creamStoneMat, // +Y
    creamStoneMat, // -Y
    cornerAtriumMat, // +Z front/parking corner
    mallStripeMat, // -Z meets East Spine cleanly
  ];
  const seAtrium = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.36, 6.2), seAtriumMats);
  seAtrium.position.set(9.4, 2.38, 6.7);
  seAtrium.castShadow = true;
  seAtrium.receiveShadow = true;
  group.add(seAtrium);

  // Corner dark-framed digital billboard on the Olympic Street face of Peak Vue atrium
  const cornerBillFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.55, 3.0), darkSlateMat);
  cornerBillFrame.position.set(12.64, 2.55, 6.6);
  const cornerBillScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.2), mallBillMat);
  cornerBillScreen.position.set(12.73, 2.55, 6.6);
  cornerBillScreen.rotation.y = Math.PI / 2;
  group.add(cornerBillFrame, cornerBillScreen);

  // Ground-level corner doorway framing under the digital display (Olympic St + corner side)
  const cornerCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 3.4), champagneMat);
  cornerCanopy.position.set(12.9, 1.18, 6.6);
  group.add(cornerCanopy);

  // 2C. North Arm (along П.Гэндэнгийн гудамж): x -1.4..+6.2 (w=7.6), z -10.0..-4.4 (d=5.6)
  const northArm = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.36, 5.6), mallStripeMat);
  northArm.position.set(2.4, 2.38, -7.2);
  northArm.castShadow = true;
  northArm.receiveShadow = true;
  group.add(northArm);

  const northArmParapet = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.18, 5.68), creamStoneMat);
  northArmParapet.position.set(2.35, 4.54, -7.2);
  group.add(northArmParapet);

  const northGreenRoof = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.12, 5.0), greenRoofMat);
  northGreenRoof.position.set(2.4, 4.66, -7.2);
  northGreenRoof.receiveShadow = true;
  group.add(northGreenRoof);

  // 2D. South Arm (FRONT / PARKING SIDE — local +Z / world -X)
  // Upper green-roof terrace bridge spans full width x -5.4..+6.2 (preserves C/U map footprint!)
  // Right half (x +1.2..+6.2) is COMPLETELY OPEN underneath so you see right into the courtyard!
  // Left half (x -5.4..+1.2) has a deep recessed glass gallery behind slender exterior columns.
  const southUpperBridge = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.12, 5.6), creamStoneMat);
  southUpperBridge.position.set(0.4, 2.94, 7.0); // y: 2.38 .. 3.50
  southUpperBridge.castShadow = true;
  southUpperBridge.receiveShadow = true;
  group.add(southUpperBridge);

  // Striped stone fascia band on the east portion of the upper bridge
  const southUpperStripe = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.96, 5.72), mallStripeMat);
  southUpperStripe.position.set(3.55, 2.94, 7.0);
  group.add(southUpperStripe);

  // Recessed dark glass gallery wall under the left half (x -5.4..+1.2, recessed back from z=+9.8 to z=+8.95)
  const southGalleryBack = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.18, 4.75), creamStoneMat);
  southGalleryBack.position.set(-2.1, 1.29, 6.575); // back z=+4.2, front z=+8.95
  southGalleryBack.castShadow = true;
  southGalleryBack.receiveShadow = true;
  group.add(southGalleryBack);

  const southGalleryGlass = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.92), cornerAtriumMat);
  southGalleryGlass.position.set(-2.1, 1.24, 8.98);
  group.add(southGalleryGlass);

  // Slender exterior cream colonnade piers framing the recessed gallery along z=+9.58
  [-4.9, -3.5, -2.1, -0.7, 0.7].forEach((cx) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.18, 0.28), creamStoneMat);
    pier.position.set(cx, 1.29, 9.58);
    pier.castShadow = true;
    group.add(pier);
  });

  // OPEN PASS-THROUGH PORTAL (x +1.2..+6.2, y 0.20..2.38): hollow straight through to the courtyard!
  // Only slim structural piers at front/back corners support the upper green-roof bridge.
  const portalPierCoords: [number, number][] = [
    [2.9, 9.55],
    [4.65, 9.55],
    [2.9, 4.45],
    [4.65, 4.45],
  ];
  portalPierCoords.forEach(([px, pz]) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.18, 0.32), creamStoneMat);
    pier.position.set(px, 1.29, pz);
    pier.castShadow = true;
    group.add(pier);
  });

  // Subtle warm soffit ceiling strip inside the open pass-through portal
  const portalSoffitGlow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 0.32), soffitGlowMat);
  portalSoffitGlow.position.set(3.7, 2.34, 7.0);
  group.add(portalSoffitGlow);

  // Continuous green rooftop lawn + white skylights across South Arm top
  const southGreenRoof = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.12, 4.8), greenRoofMat);
  southGreenRoof.position.set(0.4, 3.56, 7.0);
  southGreenRoof.receiveShadow = true;
  group.add(southGreenRoof);

  [-2.6, -1.0, 0.6].forEach((sx) => {
    const sky = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 2.6), skylightMat);
    sky.position.set(sx, 3.68, 7.0);
    group.add(sky);
  });

  // Courtyard-facing glowing billboard signs inside the open inner U-courtyard
  const innerBillboardEast = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 3.2), mallBillMat);
  innerBillboardEast.position.set(6.14, 2.35, -0.2);
  group.add(innerBillboardEast);

  const innerBillboardSouth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 0.16), mallBillMat);
  innerBillboardSouth.position.set(-2.1, 1.85, 4.14);
  group.add(innerBillboardSouth);

  // ============================================================================
  // 3. SHANGRI-LA BALLROOM WING (NORTH-WEST + ENTRY NOTCH + PERGOLA)
  // ============================================================================
  const ballroomBase = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.6, 10.0), creamStoneMat);
  ballroomBase.position.set(-8.4, 1.5, 4.8);
  ballroomBase.castShadow = true;
  ballroomBase.receiveShadow = true;
  group.add(ballroomBase);

  const ballroomNotch = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 4.4), creamStoneMat);
  ballroomNotch.position.set(-11.75, 1.3, 6.8);
  ballroomNotch.castShadow = true;
  ballroomNotch.receiveShadow = true;
  group.add(ballroomNotch);

  const louverGeo = new THREE.BoxGeometry(0.14, 1.55, 0.18);
  for (let l = 0; l < 11; l++) {
    const lv = new THREE.Mesh(louverGeo, tanLouverMat);
    lv.position.set(-10.8 + l * 0.48, 1.48, 9.86);
    group.add(lv);
  }
  const sideLouverGeo = new THREE.BoxGeometry(0.16, 1.35, 0.14);
  for (let l = 0; l < 8; l++) {
    const lv = new THREE.Mesh(sideLouverGeo, tanLouverMat);
    lv.position.set(-12.14, 1.35, 5.0 + l * 0.5);
    group.add(lv);
  }

  const ballroomUpper = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.85, 4.4), creamStoneMat);
  ballroomUpper.position.set(-8.2, 3.22, 4.7);
  ballroomUpper.castShadow = true;
  group.add(ballroomUpper);

  const ballroomUpperLawn = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 3.8), brightLawnMat);
  ballroomUpperLawn.position.set(-8.2, 3.7, 4.7);
  ballroomUpperLawn.receiveShadow = true;
  group.add(ballroomUpperLawn);

  const ballroomSouthLawn = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 2.4), greenRoofMat);
  ballroomSouthLawn.position.set(-8.4, 2.86, 8.2);
  ballroomSouthLawn.receiveShadow = true;
  group.add(ballroomSouthLawn);

  [-9.6, -8.4, -7.2].forEach((sx) => {
    const sky = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.4), skylightMat);
    sky.position.set(sx, 2.98, 8.2);
    group.add(sky);
  });

  const pergolaDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 2.4), pergolaWoodMat);
  pergolaDeck.position.set(-8.4, 2.86, 1.2);
  group.add(pergolaDeck);
  for (let b = 0; b < 5; b++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 0.15), pergolaWoodMat);
    beam.position.set(-8.4, 3.52, 0.35 + b * 0.42);
    group.add(beam);
  }

  // ============================================================================
  // 4. TOWER A — SHANGRI-LA HOTEL (Cream Grid + Stepped Blue Glass Wing)
  // ============================================================================
  const hotelGroup = new THREE.Group();
  hotelGroup.position.set(-8.4, 0.2, -2.0);
  group.add(hotelGroup);

  const hotelH = 19.6;
  const hotelStoneMats = [
    hotelCreamMat,
    hotelCreamMat,
    creamStoneMat,
    creamStoneMat,
    hotelCreamMat,
    hotelCreamMat,
  ];
  const hotelCreamBody = new THREE.Mesh(new THREE.BoxGeometry(6.4, hotelH, 3.6), hotelStoneMats);
  hotelCreamBody.position.set(1.4, hotelH * 0.5, 0);
  hotelCreamBody.castShadow = true;
  hotelCreamBody.receiveShadow = true;
  hotelGroup.add(hotelCreamBody);

  const hotelGlassWing = new THREE.Mesh(new THREE.BoxGeometry(2.8, hotelH + 0.35, 3.85), hotelBlueMat);
  hotelGlassWing.position.set(-3.0, (hotelH + 0.35) * 0.5, 0.05);
  hotelGlassWing.castShadow = true;
  hotelGlassWing.receiveShadow = true;
  hotelGroup.add(hotelGlassWing);

  const hotelTopRibbon = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.68, 3.82), darkSlateMat);
  hotelTopRibbon.position.set(0.15, hotelH - 0.15, 0.04);
  hotelGroup.add(hotelTopRibbon);

  const crownShape = new THREE.Shape();
  crownShape.moveTo(-4.55, 0.0);
  crownShape.lineTo(4.55, 0.0);
  crownShape.lineTo(4.55, 1.55);
  crownShape.lineTo(-4.55, 2.75);
  crownShape.closePath();
  const hotelCrownGeo = new THREE.ExtrudeGeometry(crownShape, {
    depth: 3.78,
    bevelEnabled: false,
  });
  hotelCrownGeo.translate(0, 0, -1.89);
  const hotelCrown = new THREE.Mesh(hotelCrownGeo, creamStoneMat);
  hotelCrown.position.set(0.15, hotelH + 0.15, 0.04);
  hotelCrown.castShadow = true;
  hotelGroup.add(hotelCrown);

  const hotelLogoFront = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.32), logoFullMat);
  hotelLogoFront.position.set(0.1, hotelH + 1.32, 1.98);
  hotelGroup.add(hotelLogoFront);

  const hotelLogoBack = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.32), logoFullMat);
  hotelLogoBack.position.set(0.2, hotelH + 1.32, -1.9);
  hotelLogoBack.rotation.y = Math.PI;
  hotelGroup.add(hotelLogoBack);

  // ============================================================================
  // 5. TOWER B — OFFICE TOWER (Blue Curtain Wall + Dusk Gold L-Strip)
  // ============================================================================
  const northRoofY = 4.66;
  const officeH = 21.2;
  const officeGroup = new THREE.Group();
  officeGroup.position.set(2.4, northRoofY, -7.2);
  group.add(officeGroup);

  const officeMats = [
    officeSideNightMat, // +X east (facing Olympic Street)
    officeBlueMat, // -X west
    darkSlateMat, // +Y roof
    darkSlateMat, // -Y
    officeBlueMat, // +Z south (courtyard & aerial front)
    officeSideNightMat, // -Z north (facing П.Гэндэнгийн гудамж)
  ];
  const officeBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, officeH, 4.8), officeMats);
  officeBody.position.y = officeH * 0.5;
  officeBody.castShadow = true;
  officeBody.receiveShadow = true;
  officeGroup.add(officeBody);

  const officeCrownTrim = new THREE.Mesh(new THREE.BoxGeometry(6.96, 0.85, 4.96), darkSlateMat);
  officeCrownTrim.position.y = officeH + 0.42;
  officeGroup.add(officeCrownTrim);

  const officeEastVert = new THREE.Mesh(new THREE.BoxGeometry(0.12, officeH + 0.4, 0.14), goldLedMat);
  officeEastVert.position.set(3.44, officeH * 0.5 + 0.1, 0.85);
  const officeEastHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 3.2), goldLedMat);
  officeEastHoriz.position.set(3.44, 0.12, -0.75);
  officeGroup.add(officeEastVert, officeEastHoriz);

  const officeNorthVert = new THREE.Mesh(new THREE.BoxGeometry(0.14, officeH + 0.4, 0.12), goldLedMat);
  officeNorthVert.position.set(1.25, officeH * 0.5 + 0.1, -2.44);
  const officeNorthHoriz = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.14, 0.12), goldLedMat);
  officeNorthHoriz.position.set(-1.05, 0.12, -2.44);
  officeGroup.add(officeNorthVert, officeNorthHoriz);

  const officeEastLogo = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.82), logoFullMat);
  officeEastLogo.position.set(3.46, officeH - 0.35, -0.2);
  officeEastLogo.rotation.y = Math.PI / 2;
  officeGroup.add(officeEastLogo);

  const officeNorthLogo = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.94), logoFullMat);
  officeNorthLogo.position.set(-0.3, officeH - 0.35, -2.46);
  officeNorthLogo.rotation.y = Math.PI;
  officeGroup.add(officeNorthLogo);

  const officeBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), redBeaconMat);
  officeBeacon.position.set(0, officeH + 1.05, 0);
  officeGroup.add(officeBeacon);

  // ============================================================================
  // 6. TOWER C — THE PEAK VUE RESIDENCES (TALLEST)
  // ============================================================================
  const eastRoofY = 4.66;
  const peakH = 29.0;
  const peakGroup = new THREE.Group();
  peakGroup.position.set(9.4, eastRoofY, 6.6);
  group.add(peakGroup);

  const peakMainMats = [
    peakBroadMat, // +X
    peakNarrowMat, // -X
    darkSlateMat, // +Y
    darkSlateMat, // -Y
    peakBroadMat, // +Z
    peakBroadMat, // -Z
  ];
  const peakBody = new THREE.Mesh(new THREE.BoxGeometry(5.4, peakH, 5.0), peakMainMats);
  peakBody.position.y = peakH * 0.5;
  peakBody.castShadow = true;
  peakBody.receiveShadow = true;
  peakGroup.add(peakBody);

  const peakStepWing = new THREE.Mesh(new THREE.BoxGeometry(2.4, peakH - 0.35, 5.45), peakNarrowMat);
  peakStepWing.position.set(-1.3, (peakH - 0.35) * 0.5, 0.12);
  peakStepWing.castShadow = true;
  peakGroup.add(peakStepWing);

  const peakStripA = new THREE.Mesh(new THREE.BoxGeometry(0.12, peakH + 0.4, 0.12), goldLedMat);
  peakStripA.position.set(-0.1, peakH * 0.5 + 0.1, 2.88);
  const peakStripB = new THREE.Mesh(new THREE.BoxGeometry(0.12, peakH + 0.4, 0.12), goldLedMat);
  peakStripB.position.set(-2.52, peakH * 0.5 + 0.1, -1.78);
  peakGroup.add(peakStripA, peakStripB);

  const peakCrownBand = new THREE.Mesh(new THREE.BoxGeometry(5.56, 1.6, 5.16), darkSlateMat);
  peakCrownBand.position.y = peakH + 0.2;
  peakGroup.add(peakCrownBand);

  const peakEmblemFront = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), logoEmblemMat);
  peakEmblemFront.position.set(0.32, peakH + 0.2, 2.62);
  peakGroup.add(peakEmblemFront);

  const peakEmblemEast = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), logoEmblemMat);
  peakEmblemEast.position.set(2.82, peakH + 0.2, 0.1);
  peakEmblemEast.rotation.y = Math.PI / 2;
  peakGroup.add(peakEmblemEast);

  const peakEmblemWest = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), logoEmblemMat);
  peakEmblemWest.position.set(-2.82, peakH + 0.2, 0.12);
  peakEmblemWest.rotation.y = -Math.PI / 2;
  peakGroup.add(peakEmblemWest);

  const peakBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), redBeaconMat);
  peakBeacon.position.set(0, peakH + 1.32, 0);
  peakGroup.add(peakBeacon);

  const hitTarget = createHitBox(28.5, 35, 22.5, 'shangri-la-centre');
  hitTarget.position.set(0, 16.5, 0);
  group.add(hitTarget);

  let galaMode = false;
  let currentAtm: AtmosphereMode = 'night';

  const getTargets = () => {
    const winBase = currentAtm === 'night' ? 1.2 : currentAtm === 'golden' ? 0.68 : 0.14;
    const ledBase = currentAtm === 'night' ? 2.1 : currentAtm === 'golden' ? 1.5 : 0.42;
    const boost = galaMode ? 0.95 : 0;
    return {
      win: winBase + boost * 0.5,
      led: ledBase + boost,
      bill: (currentAtm === 'night' ? 1.15 : 0.4) + boost * 0.4,
      screen: (currentAtm === 'night' ? 1.05 : 0.35) + boost * 0.4,
    };
  };

  return {
    id: 'shangri-la-centre',
    group,
    hitTarget,
    setAtmosphere: (mode: AtmosphereMode) => {
      currentAtm = mode;
    },
    triggerAction: () => {
      galaMode = !galaMode;
      soundFX.playPinChime(galaMode ? 1.28 : 0.9);
    },
    update: (dt, elapsed) => {
      const t = getTargets();

      hotelCreamMat.emissiveIntensity = THREE.MathUtils.damp(
        hotelCreamMat.emissiveIntensity,
        t.win * 0.92,
        3,
        dt,
      );
      hotelBlueMat.emissiveIntensity = THREE.MathUtils.damp(
        hotelBlueMat.emissiveIntensity,
        t.win * 0.8,
        3,
        dt,
      );
      officeBlueMat.emissiveIntensity = THREE.MathUtils.damp(
        officeBlueMat.emissiveIntensity,
        t.win * 0.78,
        3,
        dt,
      );
      officeSideNightMat.emissiveIntensity = THREE.MathUtils.damp(
        officeSideNightMat.emissiveIntensity,
        t.win * 1.1,
        3,
        dt,
      );
      peakBroadMat.emissiveIntensity = THREE.MathUtils.damp(
        peakBroadMat.emissiveIntensity,
        t.win * 0.88,
        3,
        dt,
      );
      peakNarrowMat.emissiveIntensity = THREE.MathUtils.damp(
        peakNarrowMat.emissiveIntensity,
        t.win * 0.98,
        3,
        dt,
      );
      lobbyStorefrontMat.emissiveIntensity = THREE.MathUtils.damp(
        lobbyStorefrontMat.emissiveIntensity,
        t.win * 1.05,
        3,
        dt,
      );
      cornerAtriumMat.emissiveIntensity = THREE.MathUtils.damp(
        cornerAtriumMat.emissiveIntensity,
        t.win * 0.65,
        3,
        dt,
      );
      soffitGlowMat.emissiveIntensity = THREE.MathUtils.damp(
        soffitGlowMat.emissiveIntensity,
        t.led * 0.75,
        3,
        dt,
      );
      mallBillMat.emissiveIntensity = THREE.MathUtils.damp(
        mallBillMat.emissiveIntensity,
        t.bill,
        3,
        dt,
      );
      mallScreenMat.emissiveIntensity = THREE.MathUtils.damp(
        mallScreenMat.emissiveIntensity,
        t.screen,
        3,
        dt,
      );

      const pulse = galaMode ? Math.sin(elapsed * 3.0) * 0.55 : Math.sin(elapsed * 0.85) * 0.08;
      goldLedMat.emissiveIntensity =
        THREE.MathUtils.damp(goldLedMat.emissiveIntensity, t.led, 3, dt) + pulse;

      redBeaconMat.emissiveIntensity = Math.sin(elapsed * 2.2) > 0.72 ? 2.4 : 0.35;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
