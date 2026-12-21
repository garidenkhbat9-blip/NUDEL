import * as THREE from 'three';
import { createArchitecturalGlassMaterial } from '../materials';
import {
  createBrushedBronzeMaps,
  createCompassDialTexture,
  createGerFeltPBRMaps,
  createTimberPBRMaps,
} from '../textures';
import { soundFX } from '../audio';
import type { SceneModuleInstance } from '../../types/modules';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _forwardX = new THREE.Vector3(1, 0, 0);

function createHitSphere(radius: number, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 12, 10),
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

/**
 * 1. Тэнгэрийн Эко-Гэрүүд (Floating Sky-Island Mongolian Gers)
 * Authentic Mongolian Gers with quilted wool-felt walls, crimson-gold belt ornaments, carved doorway & Toono crown,
 * warm hearth skylight, timber terrace deck with balustrade & entrance lanterns, set atop sculpted levitating sky-islands.
 */
export function createSkyFloatingGers(
  maxAnisotropy: number,
  _isSoftwareGl: boolean,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'sky-gers';

  const feltMaps = createGerFeltPBRMaps(maxAnisotropy);
  const timberMaps = createTimberPBRMaps(maxAnisotropy, '#7c2d12');
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);

  const feltMat = new THREE.MeshStandardMaterial({
    map: feltMaps.map,
    normalMap: feltMaps.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0xf7f3ea,
    roughness: 0.88,
    metalness: 0.02,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.58,
    metalness: 0.06,
  });
  const crimsonOrnamentMat = new THREE.MeshStandardMaterial({
    color: 0x9f1d1d,
    roughness: 0.45,
    metalness: 0.12,
  });
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    color: 0xd9a441,
    roughness: 0.26,
    metalness: 0.88,
    anisotropy: 0.75,
  });
  const islandRockMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.84,
    metalness: 0.12,
  });
  const islandRimMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.62,
    metalness: 0.25,
  });
  const mossTurfMat = new THREE.MeshStandardMaterial({
    color: 0x2f5a3f,
    roughness: 0.9,
    metalness: 0.02,
  });
  const hearthMat = new THREE.MeshStandardMaterial({
    color: 0xffdf91,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const repulsorCyanMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });

  // Authentic Ger dome profile via LatheGeometry (clean closed wall-to-toono silhouette)
  const roofProfile = [
    new THREE.Vector2(0.54, 1.3),
    new THREE.Vector2(1.12, 1.06),
    new THREE.Vector2(1.98, 0.62),
    new THREE.Vector2(2.74, 0.02),
    new THREE.Vector2(2.68, 0.0),
  ];
  const roofGeo = new THREE.LatheGeometry(roofProfile, 36);
  const wallGeo = new THREE.CylinderGeometry(2.68, 2.7, 1.44, 36);

  // Floating Sky-Island Base Geometries (zero giant vertical cables!)
  const underRockGeo = new THREE.CylinderGeometry(3.18, 0.78, 1.35, 9);
  const terraceStoneGeo = new THREE.CylinderGeometry(3.58, 3.2, 0.24, 18);
  const mossRimGeo = new THREE.CylinderGeometry(3.44, 3.44, 0.06, 28);
  const woodFloorGeo = new THREE.CylinderGeometry(2.86, 2.86, 0.1, 32);

  const beltLowerGeo = new THREE.TorusGeometry(2.72, 0.042, 6, 36);
  const beltUpperGeo = new THREE.TorusGeometry(2.7, 0.045, 6, 36);
  const eaveCollarGeo = new THREE.TorusGeometry(2.73, 0.062, 8, 36);

  const toonoOuterGeo = new THREE.TorusGeometry(0.55, 0.075, 10, 28);
  const toonoBarGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.06, 6);
  const skylightGeo = new THREE.CylinderGeometry(0.5, 0.52, 0.06, 24);

  const repulsorHousingGeo = new THREE.TorusGeometry(2.15, 0.09, 8, 32);
  const repulsorGlowGeo = new THREE.TorusGeometry(2.15, 0.045, 8, 32);
  const finGeo = new THREE.BoxGeometry(0.14, 0.56, 0.72);

  // Circular terrace rail leaving front entrance gap (±28° around +Z)
  const railArcLen = Math.PI * 2 - 0.96;
  const railArcStart = Math.PI * 0.5 + 0.48;
  const railBarGeo = new THREE.TorusGeometry(3.32, 0.036, 6, 32, railArcLen);
  const postGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.62, 6);
  const lanternGeo = new THREE.BoxGeometry(0.18, 0.24, 0.18);

  const placements = [
    { x: -25.5, baseY: 11.4, z: -36, scale: 1.14, rotY: 0.35, phase: 0.0 },
    { x: -14.0, baseY: 14.2, z: -39, scale: 0.94, rotY: -0.25, phase: 2.1 },
    { x: -34.5, baseY: 12.8, z: -28, scale: 0.88, rotY: 0.65, phase: 4.2 },
  ];

  const gerNodes: {
    pod: THREE.Group;
    baseY: number;
    baseRotY: number;
    phase: number;
  }[] = [];

  let altitudeBoost = 0;
  let targetAltitudeBoost = 0;

  placements.forEach((cfg) => {
    const pod = new THREE.Group();
    pod.position.set(cfg.x, cfg.baseY, cfg.z);
    pod.rotation.y = cfg.rotY;
    pod.scale.setScalar(cfg.scale);

    // 1. Sculpted Floating Sky-Island Base + Moss Terrace + Wooden Ger Floor
    const underRock = new THREE.Mesh(underRockGeo, islandRockMat);
    underRock.position.y = -0.92;
    underRock.castShadow = true;
    pod.add(underRock);

    const terraceStone = new THREE.Mesh(terraceStoneGeo, islandRimMat);
    terraceStone.position.y = -0.125;
    terraceStone.receiveShadow = true;
    pod.add(terraceStone);

    const mossRim = new THREE.Mesh(mossRimGeo, mossTurfMat);
    mossRim.position.y = 0.025;
    mossRim.receiveShadow = true;
    pod.add(mossRim);

    const woodFloor = new THREE.Mesh(woodFloorGeo, timberMat);
    woodFloor.position.y = 0.05;
    woodFloor.receiveShadow = true;
    pod.add(woodFloor);

    // Anti-gravity repulsor ring & 3 underside stabilizer fins
    const repulsorHousing = new THREE.Mesh(repulsorHousingGeo, islandRimMat);
    repulsorHousing.rotation.x = Math.PI / 2;
    repulsorHousing.position.y = -0.32;
    pod.add(repulsorHousing);

    const repulsorGlow = new THREE.Mesh(repulsorGlowGeo, repulsorCyanMat);
    repulsorGlow.rotation.x = Math.PI / 2;
    repulsorGlow.position.y = -0.39;
    pod.add(repulsorGlow);

    for (let f = 0; f < 3; f++) {
      const fa = (f / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, bronzeMat);
      fin.position.set(Math.sin(fa) * 1.55, -0.78, Math.cos(fa) * 1.55);
      fin.rotation.y = fa;
      fin.rotation.x = -0.45;
      pod.add(fin);
    }

    // 2. Authentic Mongolian Ger Wall, Crimson-Gold Decorative Belts & Domed Roof
    const wall = new THREE.Mesh(wallGeo, feltMat);
    wall.position.y = 0.82;
    wall.castShadow = true;
    wall.receiveShadow = true;
    pod.add(wall);

    const lowerBelt = new THREE.Mesh(beltLowerGeo, crimsonOrnamentMat);
    lowerBelt.rotation.x = Math.PI / 2;
    lowerBelt.position.y = 0.54;
    pod.add(lowerBelt);

    const upperBelt = new THREE.Mesh(beltUpperGeo, bronzeMat);
    upperBelt.rotation.x = Math.PI / 2;
    upperBelt.position.y = 1.24;
    pod.add(upperBelt);

    const eaveCollar = new THREE.Mesh(eaveCollarGeo, timberMat);
    eaveCollar.rotation.x = Math.PI / 2;
    eaveCollar.position.y = 1.54;
    pod.add(eaveCollar);

    const roof = new THREE.Mesh(roofGeo, feltMat);
    roof.position.y = 1.54;
    roof.castShadow = true;
    pod.add(roof);

    // 3. Carved Mongolian Doorway (Хаалга) with Lintel, Twin Crimson Leaves, Knockers & Steps
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.32, 0.14), timberMat);
    doorFrame.position.set(0, 0.76, 2.66);
    pod.add(doorFrame);

    const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.2), bronzeMat);
    doorLintel.position.set(0, 1.46, 2.68);
    pod.add(doorLintel);

    [-0.19, 0.19].forEach((lx) => {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.14, 0.05), crimsonOrnamentMat);
      leaf.position.set(lx, 0.72, 2.75);
      pod.add(leaf);

      const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12), bronzeMat);
      knocker.position.set(lx * 0.45, 0.75, 2.79);
      pod.add(knocker);
    });

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.28), timberMat);
    step1.position.set(0, 0.06, 2.98);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.28), islandRimMat);
    step2.position.set(0, 0.0, 3.24);
    pod.add(step1, step2);

    // 4. Sculpted Carved Toono Crown (Тооно) over Recessed Warm Hearth Skylight
    const skylight = new THREE.Mesh(skylightGeo, hearthMat);
    skylight.position.y = 2.8;
    pod.add(skylight);

    const toono = new THREE.Mesh(toonoOuterGeo, timberMat);
    toono.rotation.x = Math.PI / 2;
    toono.position.y = 2.86;
    pod.add(toono);

    for (let b = 0; b < 4; b++) {
      const bar = new THREE.Mesh(toonoBarGeo, timberMat);
      bar.position.y = 2.87;
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = (b * Math.PI) / 4;
      pod.add(bar);
    }

    const toonoBoss = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bronzeMat);
    toonoBoss.position.y = 2.89;
    pod.add(toonoBoss);

    // 5. Circular Terrace Balustrade & Flanking Entrance Lanterns
    const railBar = new THREE.Mesh(railBarGeo, bronzeMat);
    railBar.rotation.x = Math.PI / 2;
    railBar.rotation.z = -railArcStart;
    railBar.position.y = 0.65;
    pod.add(railBar);

    const postCount = 9;
    for (let p = 0; p < postCount; p++) {
      const frac = p / (postCount - 1);
      const a = railArcStart + frac * railArcLen;
      const px = Math.cos(a) * 3.32;
      const pz = Math.sin(a) * 3.32;
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(px, 0.34, pz);
      pod.add(post);

      // Warm entrance lanterns on the two posts flanking the front doorway
      if (p === 0 || p === postCount - 1) {
        const lantern = new THREE.Mesh(lanternGeo, hearthMat);
        lantern.position.set(px, 0.77, pz);
        pod.add(lantern);
      }
    }

    group.add(pod);
    gerNodes.push({ pod, baseY: cfg.baseY, baseRotY: cfg.rotY, phase: cfg.phase });
  });

  const hitTarget = createHitSphere(11.5, 'sky-gers');
  hitTarget.position.set(-24, 13.0, -35);
  group.add(hitTarget);

  return {
    id: 'sky-gers',
    group,
    hitTarget,
    triggerAction: () => {
      targetAltitudeBoost = targetAltitudeBoost > 1 ? 0 : 4.2;
      soundFX.playPinChime(1.15);
    },
    update: (dt, elapsed) => {
      altitudeBoost = THREE.MathUtils.damp(altitudeBoost, targetAltitudeBoost, 3.0, dt);
      const boostRatio = altitudeBoost / 4.2;
      hearthMat.emissiveIntensity = 1.35 + boostRatio * 0.75 + Math.sin(elapsed * 2.8) * 0.18;
      repulsorCyanMat.emissiveIntensity =
        1.15 + boostRatio * 1.1 + Math.sin(elapsed * 3.4) * 0.22;

      for (let i = 0; i < gerNodes.length; i++) {
        const node = gerNodes[i];
        node.pod.position.y =
          node.baseY + altitudeBoost + Math.sin(elapsed * 0.95 + node.phase) * 0.42;
        node.pod.rotation.y = node.baseRotY + Math.sin(elapsed * 0.24 + node.phase) * 0.08;
      }
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/**
 * 3. Хөх Тэнгэрийн Агаарын Трамвай (Calatrava-Inspired Aerial Sky-Tram)
 * Sculpted split Y-frame pylons, station boarding decks, dual tension cables, and aerodynamic teardrop gondolas.
 */
/** [Studio] Original stations [x, cable height, z]; createAerialSkyTram takes another loop (≥ 3 stations). */
export const DEFAULT_TRAM_STATIONS: [number, number, number][] = [
  [20, 11.5, 28], [18, 10.5, 6], [12, 11.0, -16], [-12, 12.8, -30], [-22, 10.5, -4], [-4, 10.2, 10.8],
];

export function createAerialSkyTram(isSoftwareGl: boolean, stations = DEFAULT_TRAM_STATIONS): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'aerial-tram';

  const stationPoints = stations.map((p) => new THREE.Vector3(...p));

  const tramCurve = new THREE.CatmullRomCurve3(stationPoints, true, 'catmullrom', 0.45);

  const structuralSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.32,
    metalness: 0.72,
  });
  const darkAnchorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.6,
  });
  const cabinAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.25,
    metalness: 0.85,
    clearcoat: 0.8,
  });
  const warmInteriorMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.3,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.92,
  });
  const glassMat = createArchitecturalGlassMaterial('#93c5fd', isSoftwareGl, 0.48);

  // Dual tensioned track cables
  const upperCableGeo = new THREE.TubeGeometry(tramCurve, 150, 0.08, 6, true);
  const upperCable = new THREE.Mesh(upperCableGeo, cableMat);
  group.add(upperCable);

  const lowerCablePoints = stationPoints.map((p) => new THREE.Vector3(p.x, p.y - 0.35, p.z));
  const lowerCurve = new THREE.CatmullRomCurve3(lowerCablePoints, true, 'catmullrom', 0.45);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(lowerCurve, 140, 0.045, 5, true), cableMat));

  // Sweeping Y-frame architectural pylons with station boarding canopies
  const padGeo = new THREE.CylinderGeometry(1.4, 1.8, 0.45, 16);
  const deckGeo = new THREE.BoxGeometry(3.2, 0.24, 1.8);
  const beaconGeo = new THREE.SphereGeometry(0.22, 10, 8);

  stationPoints.forEach((pt, idx) => {
    const tower = new THREE.Group();
    tower.position.set(pt.x, 0, pt.z);

    // Orient pylon tangent to track
    tramCurve.getTangentAt(idx / stationPoints.length, _vecB);
    _vecB.y = 0;
    if (_vecB.lengthSq() > 0.001) {
      _vecB.normalize();
      tower.quaternion.setFromUnitVectors(_forwardX, _vecB);
    }

    const basePad = new THREE.Mesh(padGeo, darkAnchorMat);
    basePad.position.y = 0.225;
    basePad.receiveShadow = true;
    tower.add(basePad);

    // Split sweeping legs
    [-1, 1].forEach((side) => {
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.3, side * 1.1),
        new THREE.Vector3(0, pt.y * 0.55, side * 0.38),
        new THREE.Vector3(0, pt.y + 0.15, side * 0.65),
      ]);
      const legMesh = new THREE.Mesh(new THREE.TubeGeometry(legCurve, 14, 0.22, 8, false), structuralSteelMat);
      legMesh.castShadow = true;
      tower.add(legMesh);
    });

    // Crossbar & suspended boarding platform canopy
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 1.7), darkAnchorMat);
    beam.position.y = pt.y + 0.1;
    tower.add(beam);

    const stationDeck = new THREE.Mesh(deckGeo, darkAnchorMat);
    stationDeck.position.set(0, pt.y - 2.65, 0);
    tower.add(stationDeck);

    const beacon = new THREE.Mesh(beaconGeo, warmInteriorMat);
    beacon.position.set(0, pt.y + 0.48, 0);
    tower.add(beacon);

    group.add(tower);
  });

  // 3 Aerodynamic Teardrop Gondolas (Lathe hull + panoramic canopy + overhead bogie carriage)
  const gondolaProfile = [
    new THREE.Vector2(0.0, -1.25),
    new THREE.Vector2(0.55, -1.1),
    new THREE.Vector2(0.88, -0.55),
    new THREE.Vector2(0.95, 0.25),
    new THREE.Vector2(0.65, 0.95),
    new THREE.Vector2(0.0, 1.25),
  ];
  const fuselageGeo = new THREE.LatheGeometry(gondolaProfile, 20);
  fuselageGeo.rotateZ(Math.PI / 2);
  fuselageGeo.scale(1.35, 0.85, 0.88);

  const canopyGeo = new THREE.SphereGeometry(0.84, 18, 12);
  canopyGeo.scale(1.42, 0.55, 0.84);

  const bogieGeo = new THREE.BoxGeometry(1.1, 0.24, 0.34);
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.3, -0.55, 0.55),
    new THREE.Vector3(0, -1.35, 0),
  ]);
  const armGeo = new THREE.TubeGeometry(armCurve, 12, 0.055, 6, false);

  const cabins: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const cabin = new THREE.Group();

    const bogie = new THREE.Mesh(bogieGeo, darkAnchorMat);
    cabin.add(bogie);

    const hangerArm = new THREE.Mesh(armGeo, structuralSteelMat);
    cabin.add(hangerArm);

    const lowerHull = new THREE.Mesh(fuselageGeo, cabinAccentMat);
    lowerHull.position.y = -1.65;
    lowerHull.castShadow = true;
    cabin.add(lowerHull);

    const glassCanopy = new THREE.Mesh(canopyGeo, glassMat);
    glassCanopy.position.y = -1.42;
    cabin.add(glassCanopy);

    const cabinCore = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.65), warmInteriorMat);
    cabinCore.position.y = -1.55;
    cabin.add(cabinCore);

    group.add(cabin);
    cabins.push(cabin);
  }

  const hitTarget = createHitSphere(9, 'aerial-tram');
  hitTarget.position.set(14, 10.5, -4);
  group.add(hitTarget);

  let progress = 0;

  return {
    id: 'aerial-tram',
    group,
    hitTarget,
    getRideTransform: (outPos, outLook) => {
      const t = progress % 1;
      const ahead = (t + 0.045) % 1;
      tramCurve.getPointAt(t, outPos);
      outPos.y -= 1.3;
      tramCurve.getPointAt(ahead, outLook);
      outLook.y -= 1.6;
      return true;
    },
    update: (dt) => {
      progress = (progress + dt * 0.028) % 1;
      for (let i = 0; i < cabins.length; i++) {
        const t = (progress + i / cabins.length) % 1;
        tramCurve.getPointAt(t, _vecA);
        tramCurve.getTangentAt(t, _vecB);

        cabins[i].position.copy(_vecA);
        _vecB.y = 0;
        if (_vecB.lengthSq() > 0.0001) {
          _vecB.normalize();
          _quat.setFromUnitVectors(_forwardX, _vecB);
          cabins[i].quaternion.slerp(_quat, 0.25);
        }
      }
      hitTarget.position.copy(cabins[0].position);
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/** Generates a warm honey-amber sunburst spruce soundboard texture with authentic f-holes */
function createMorinKhuurSoundboardTexture(
  maxAnisotropy: number,
  withFHoles: boolean,
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich amber-honey sunburst fading to deep roasted walnut edges (matching classic Morin Khuur)
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.52, w * 0.08, w * 0.5, h * 0.5, h * 0.56);
  bg.addColorStop(0.0, '#d89b52');
  bg.addColorStop(0.36, '#b77435');
  bg.addColorStop(0.68, '#7a3f1a');
  bg.addColorStop(1.0, '#3a1a0c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine vertical spruce wood-grain fibers
  for (let x = 0; x < w; x += 2) {
    const shade = Math.sin(x * 0.27) * 0.5 + 0.5;
    ctx.fillStyle =
      shade > 0.5 ? 'rgba(255, 224, 178, 0.055)' : 'rgba(30, 12, 4, 0.09)';
    ctx.fillRect(x, 0, 1.5, h);
  }

  // Subtle cream-maple purfling border around soundboard perimeter
  ctx.strokeStyle = 'rgba(240, 210, 160, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  if (withFHoles) {
    const drawFHole = (side: -1 | 1) => {
      ctx.save();
      ctx.translate(w * 0.5 + side * 56, h * 0.5);
      ctx.scale(side, 1);

      // Soft recessed dark bevel shadow
      ctx.strokeStyle = '#180903';
      ctx.fillStyle = '#120602';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(8, -74);
      ctx.bezierCurveTo(32, -48, -14, 48, 12, 76);
      ctx.stroke();

      // Classic violin-style terminal eyes
      ctx.beginPath();
      ctx.arc(8, -74, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(12, 76, 10.5, 0, Math.PI * 2);
      ctx.fill();

      // Crisp small center notches
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(2, -2);
      ctx.lineTo(14, -6);
      ctx.moveTo(-2, 4);
      ctx.lineTo(10, 1);
      ctx.stroke();

      // Warm rim edge highlight inside cut
      ctx.strokeStyle = 'rgba(235, 190, 130, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(11, -72);
      ctx.bezierCurveTo(34, -46, -12, 48, 14, 74);
      ctx.stroke();

      ctx.restore();
    };
    drawFHole(-1);
    drawFHole(1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 4. Оддын Луужин ба Морин Хуур (Monumental Armillary Compass & Sculpted Morin Khuur)
 * Stepped granite plinth, vernier astrolabe dial, non-intersecting 3-axis armillary rings,
 * and a detailed classic sunburst-wood Morin Khuur with carved f-holes, ebony fingerboard,
 * maple bridge, lathe-turned pegs, and paired-ear horse-head scroll.
 */
export function createHoloCompassMorinKhuur(maxAnisotropy: number): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'holo-compass';
  group.position.set(0, 0, -16);

  const dialTex = createCompassDialTexture(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);
  const timberMaps = createTimberPBRMaps(maxAnisotropy, '#6a3319');
  const frontBoardTex = createMorinKhuurSoundboardTexture(maxAnisotropy, true);
  const backBoardTex = createMorinKhuurSoundboardTexture(maxAnisotropy, false);

  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.16,
  });
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.22,
    metalness: 0.92,
    anisotropy: 0.75,
  });
  const rosewoodMat = new THREE.MeshPhysicalMaterial({
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    color: 0xb46936,
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const horseWoodMat = new THREE.MeshPhysicalMaterial({
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    color: 0xa1441b,
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const maneWoodMat = new THREE.MeshPhysicalMaterial({
    map: timberMaps.map,
    color: 0x3b190d,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });
  const pegEbonyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e1817,
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });
  const mouthInnerMat = new THREE.MeshStandardMaterial({
    color: 0x190805,
    roughness: 0.85,
    metalness: 0.02,
  });
  const soundFrontMat = new THREE.MeshPhysicalMaterial({
    map: frontBoardTex,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.88,
    clearcoatRoughness: 0.15,
  });
  const soundBackMat = new THREE.MeshPhysicalMaterial({
    map: backBoardTex,
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const ebonyMat = new THREE.MeshPhysicalMaterial({
    color: 0x141114,
    roughness: 0.2,
    metalness: 0.1,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15,
  });
  const mapleMat = new THREE.MeshStandardMaterial({
    color: 0xe6c89a,
    roughness: 0.52,
    metalness: 0.02,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee0,
    roughness: 0.34,
    metalness: 0.05,
  });
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xf8f3e6,
    emissive: 0xe7dcc2,
    emissiveIntensity: 0.42,
    roughness: 0.25,
    metalness: 0.12,
  });
  const cyanAccentMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 1.05,
    roughness: 0.18,
  });
  const dialMat = new THREE.MeshBasicMaterial({
    map: dialTex,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 1. Two-stepped monumental granite plinth
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(5.35, 5.65, 0.28, 40), graniteMat);
  step1.position.y = 0.14;
  step1.receiveShadow = true;
  group.add(step1);

  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(4.78, 4.98, 0.24, 40), graniteMat);
  step2.position.y = 0.4;
  step2.receiveShadow = true;
  group.add(step2);

  // Brass rim curb
  const curb = new THREE.Mesh(new THREE.TorusGeometry(4.79, 0.06, 10, 48), bronzeMat);
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.52;
  group.add(curb);

  // 2. Engraved vernier astrolabe dial
  const dialPlane = new THREE.Mesh(new THREE.CircleGeometry(4.7, 48), dialMat);
  dialPlane.rotation.x = -Math.PI / 2;
  dialPlane.position.y = 0.54;
  group.add(dialPlane);

  // 3. Concentric 3-Axis Armillary Rings (strictly outside Morin Khuur max radius 2.47 & above plinth 0.54)
  const pivotY = 4.9;

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(4.08, 0.075, 14, 72), bronzeMat);
  ringOuter.position.y = pivotY;
  group.add(ringOuter);

  const ringMid = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.052, 12, 64), cyanAccentMat);
  ringMid.position.y = pivotY;
  group.add(ringMid);

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.048, 12, 56), bronzeMat);
  ringInner.position.y = pivotY;
  group.add(ringInner);

  // 4. Classic Detailed Sculpted Morin Khuur (centered at y = 0 inside pivotY = 4.9 -> max radius <= 2.47)
  const khuurGroup = new THREE.Group();
  khuurGroup.position.y = pivotY;

  // 4A. Trapezoid Soundbox (Цар): y = -2.22 .. -0.76 (bottom half-width 0.71, top half-width 0.52)
  const boxShape = new THREE.Shape();
  boxShape.moveTo(-0.71, -2.22);
  boxShape.lineTo(0.71, -2.22);
  boxShape.lineTo(0.52, -0.76);
  boxShape.lineTo(-0.52, -0.76);
  boxShape.closePath();

  const soundBoxGeo = new THREE.ExtrudeGeometry(boxShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 3,
  });
  soundBoxGeo.translate(0, 0, -0.18);
  const soundBox = new THREE.Mesh(soundBoxGeo, rosewoodMat);
  soundBox.castShadow = true;
  soundBox.receiveShadow = true;
  khuurGroup.add(soundBox);

  // Normalized-UV trapezoid plates for crisp sunburst wood grain & carved f-holes
  const makeTrapezoidFaceGeo = (inset: number): THREE.BufferGeometry => {
    const bw = 0.71 - inset;
    const tw = 0.52 - inset;
    const by = -2.22 + inset;
    const ty = -0.76 - inset;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -bw, by, 0,
      bw, by, 0,
      tw, ty, 0,
      -bw, by, 0,
      tw, ty, 0,
      -tw, ty, 0,
    ]);
    const uvs = new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 0,
      1, 1,
      0, 1,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  };

  const frontPlate = new THREE.Mesh(makeTrapezoidFaceGeo(0.025), soundFrontMat);
  frontPlate.position.z = 0.228;
  khuurGroup.add(frontPlate);

  const backPlate = new THREE.Mesh(makeTrapezoidFaceGeo(0.025), soundBackMat);
  backPlate.rotation.y = Math.PI;
  backPlate.position.z = -0.228;
  khuurGroup.add(backPlate);

  // Thin pale maple binding strips along angled side edges
  const sideEdgeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 1.48, 0.45), mapleMat);
  sideEdgeLeft.position.set(-0.618, -1.49, 0);
  sideEdgeLeft.rotation.z = -0.129;
  const sideEdgeRight = sideEdgeLeft.clone();
  sideEdgeRight.position.x = 0.618;
  sideEdgeRight.rotation.z = 0.129;
  khuurGroup.add(sideEdgeLeft, sideEdgeRight);

  // 4B. Sculpted Ebony Tailpiece (Чавхдас тогтоогч) & Ivory Endpin
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.045, -2.18);
  tailShape.lineTo(0.045, -2.18);
  tailShape.quadraticCurveTo(0.075, -1.96, 0.125, -1.72);
  tailShape.lineTo(0.11, -1.64);
  tailShape.lineTo(-0.11, -1.64);
  tailShape.lineTo(-0.125, -1.72);
  tailShape.quadraticCurveTo(-0.075, -1.96, -0.045, -2.18);
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  tailGeo.translate(0, 0, -0.017);
  const tailpiece = new THREE.Mesh(tailGeo, ebonyMat);
  tailpiece.position.z = 0.246;
  khuurGroup.add(tailpiece);

  const endPin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.08), ivoryMat);
  endPin.position.set(0, -2.23, 0.19);
  khuurGroup.add(endPin);

  // 4C. Carved Pale Maple Bridge (Тэвх) standing between the two f-holes
  const bridgeShape = new THREE.Shape();
  bridgeShape.moveTo(-0.22, 0);
  bridgeShape.lineTo(-0.12, 0);
  bridgeShape.quadraticCurveTo(-0.09, 0.06, 0, 0.06);
  bridgeShape.quadraticCurveTo(0.09, 0.06, 0.12, 0);
  bridgeShape.lineTo(0.22, 0);
  bridgeShape.lineTo(0.19, 0.13);
  bridgeShape.quadraticCurveTo(0, 0.18, -0.19, 0.13);
  bridgeShape.closePath();
  const bridgeGeo = new THREE.ExtrudeGeometry(bridgeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  bridgeGeo.translate(0, 0, -0.016);
  const bridge = new THREE.Mesh(bridgeGeo, mapleMat);
  bridge.position.set(0, -1.5, 0.268);
  bridge.rotation.x = Math.PI / 2 - 0.14;
  khuurGroup.add(bridge);

  // 4D. Tapered Neck (Иш), Black Ebony Fingerboard (Нүүр), Brass Collar & Ivory Nut
  const neckHeel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.22), horseWoodMat);
  neckHeel.position.set(0, -0.74, 0.04);
  khuurGroup.add(neckHeel);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.145, 2.08, 0.135), rosewoodMat);
  neck.position.set(0, 0.28, 0.065);
  neck.castShadow = true;
  khuurGroup.add(neck);

  // Contrasting glossy black ebony fingerboard
  const fingerboard = new THREE.Mesh(new THREE.BoxGeometry(0.128, 2.06, 0.045), ebonyMat);
  fingerboard.position.set(0, 0.27, 0.148);
  khuurGroup.add(fingerboard);

  // Subtle decorative brass collar & ivory nut (самар)
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.042, 0.065), ivoryMat);
  nut.position.set(0, 1.29, 0.155);
  khuurGroup.add(nut);

  const collarRing = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.04, 0.155), bronzeMat);
  collarRing.position.set(0, -0.68, 0.072);
  khuurGroup.add(collarRing);

  // 4E. Graceful S-Curved Beveled Pegbox (Чихний хайрцаг) matching reference scroll
  const cheekShape = new THREE.Shape();
  // Shape coords: X = forward (+Z after rotateY(-Math.PI/2)), Y = vertical relative to y = 1.24
  cheekShape.moveTo(-0.02, 0.0);
  cheekShape.bezierCurveTo(-0.1, 0.12, -0.19, 0.28, -0.22, 0.46); // rear curved shoulder back
  cheekShape.lineTo(-0.22, 0.51); // crisp step below neck arch
  cheekShape.lineTo(0.05, 0.51); // top pegbox ridge
  cheekShape.bezierCurveTo(0.04, 0.38, 0.11, 0.23, 0.16, 0.07); // front cheek sweeping back toward neck
  cheekShape.quadraticCurveTo(0.15, 0.01, 0.1, 0.0);
  cheekShape.closePath();

  const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 16,
  });
  cheekGeo.translate(0, 0, -0.023);
  cheekGeo.rotateY(-Math.PI / 2);

  const pegboxLeft = new THREE.Mesh(cheekGeo, horseWoodMat);
  pegboxLeft.position.set(-0.088, 1.24, 0.04);
  pegboxLeft.castShadow = true;
  const pegboxRight = new THREE.Mesh(cheekGeo, horseWoodMat);
  pegboxRight.position.set(0.088, 1.24, 0.04);
  pegboxRight.castShadow = true;
  khuurGroup.add(pegboxLeft, pegboxRight);

  // Curved back wall of pegbox (solid warm amber mahogany between cheeks)
  const pegBackShape = new THREE.Shape();
  pegBackShape.moveTo(-0.06, 0.0);
  pegBackShape.bezierCurveTo(-0.13, 0.14, -0.2, 0.3, -0.22, 0.51);
  pegBackShape.lineTo(-0.12, 0.51);
  pegBackShape.bezierCurveTo(-0.1, 0.3, -0.04, 0.15, 0.03, 0.0);
  pegBackShape.closePath();
  const pegBackGeo = new THREE.ExtrudeGeometry(pegBackShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 14,
  });
  pegBackGeo.translate(0, 0, -0.08);
  pegBackGeo.rotateY(-Math.PI / 2);
  const pegboxBack = new THREE.Mesh(pegBackGeo, horseWoodMat);
  pegboxBack.position.set(0, 1.24, 0.04);
  khuurGroup.add(pegboxBack);

  // Dark Ebony Faceted Tapered Tuning Pegs (Чих) with opposing rounded shaft buttons
  const pegPaddleProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.025, 0.01),
    new THREE.Vector2(0.028, 0.16),
    new THREE.Vector2(0.056, 0.21),
    new THREE.Vector2(0.048, 0.38),
    new THREE.Vector2(0.028, 0.42),
    new THREE.Vector2(0.0, 0.43),
  ];
  // 6 radial segments give the authentic carved hexagonal faceted paddle look
  const ebonyPegGeo = new THREE.LatheGeometry(pegPaddleProfile, 6);
  ebonyPegGeo.rotateZ(-Math.PI / 2); // extends toward +X

  const leftPegY = 1.56;
  const leftPegZ = 0.01;
  const rightPegY = 1.63;
  const rightPegZ = 0.05;

  const leftPeg = new THREE.Mesh(ebonyPegGeo, pegEbonyMat);
  leftPeg.rotation.y = Math.PI;
  leftPeg.position.set(-0.075, leftPegY, leftPegZ);
  leftPeg.castShadow = true;
  khuurGroup.add(leftPeg);

  const rightPeg = new THREE.Mesh(ebonyPegGeo, pegEbonyMat);
  rightPeg.position.set(0.075, rightPegY, rightPegZ);
  rightPeg.castShadow = true;
  khuurGroup.add(rightPeg);

  // Inner string-winding spindle shafts passing cleanly through opposite cheek with button tips
  const pegTipGeo = new THREE.SphereGeometry(0.028, 10, 8);
  const spindleGeo = new THREE.CylinderGeometry(0.023, 0.025, 0.25, 10);
  spindleGeo.rotateZ(Math.PI / 2);

  const leftSpindle = new THREE.Mesh(spindleGeo, pegEbonyMat);
  leftSpindle.position.set(0, leftPegY, leftPegZ);
  const leftTip = new THREE.Mesh(pegTipGeo, pegEbonyMat);
  leftTip.scale.set(0.75, 1, 1);
  leftTip.position.set(0.125, leftPegY, leftPegZ);

  const rightSpindle = new THREE.Mesh(spindleGeo, pegEbonyMat);
  rightSpindle.position.set(0, rightPegY, rightPegZ);
  const rightTip = new THREE.Mesh(pegTipGeo, pegEbonyMat);
  rightTip.scale.set(0.75, 1, 1);
  rightTip.position.set(-0.125, rightPegY, rightPegZ);
  khuurGroup.add(leftSpindle, leftTip, rightSpindle, rightTip);

  // 4F. True 3D Sculpted Horse-Head Scroll (Морин толгой — lofted anatomy + flowing wavy carved mane)
  interface LoftStation {
    center: THREE.Vector3;
    rx: number;
    ryTop: number;
    ryBot: number;
    cheekBulge?: number;
  }

  const buildLoftedMesh = (
    stations: LoftStation[],
    radialSegs: number,
    mat: THREE.Material,
    flipDorsal = false,
  ): THREE.Mesh => {
    const numRings = stations.length;
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const right = new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3();
    const up = new THREE.Vector3();

    for (let i = 0; i < numRings; i++) {
      const s = stations[i];
      if (i === 0) {
        tangent.subVectors(stations[1].center, s.center).normalize();
      } else if (i === numRings - 1) {
        tangent.subVectors(s.center, stations[i - 1].center).normalize();
      } else {
        tangent.subVectors(stations[i + 1].center, stations[i - 1].center).normalize();
      }
      // Right-handed frame: right x tangent = +up
      up.crossVectors(right, tangent).normalize();

      const bulge = s.cheekBulge ?? 0;
      for (let j = 0; j <= radialSegs; j++) {
        const theta = (j / radialSegs) * Math.PI * 2;
        const c = Math.cos(theta);
        const sn = Math.sin(theta);
        const dorsalCoord = flipDorsal ? -sn : sn;
        const ry = dorsalCoord >= 0 ? s.ryTop : s.ryBot;
        // Subtle lower-cheek masseter swell along the jaw side
        const jawFactor = dorsalCoord < -0.15 ? 1 + bulge * Math.abs(dorsalCoord) : 1;
        const px = s.center.x + right.x * c * s.rx * jawFactor;
        const py = s.center.y + up.y * sn * ry;
        const pz = s.center.z + up.z * sn * ry;
        verts.push(px, py, pz);
        uvs.push(j / radialSegs, i / (numRings - 1));
      }
    }

    const row = radialSegs + 1;
    for (let i = 0; i < numRings - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * row + j;
        const b = a + 1;
        const c = (i + 1) * row + j;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(c, d, b);
      }
    }

    // Closed start cap (normal -T) & end cap (normal +T)
    const startCenterIdx = verts.length / 3;
    const sc = stations[0].center;
    verts.push(sc.x, sc.y, sc.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }

    const endCenterIdx = verts.length / 3;
    const ec = stations[numRings - 1].center;
    verts.push(ec.x, ec.y, ec.z);
    uvs.push(0.5, 1);
    const lastOffset = (numRings - 1) * row;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endCenterIdx, lastOffset + j, lastOffset + j + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const horseGroup = new THREE.Group();
  horseGroup.position.set(0, 1.72, 0.04);
  khuurGroup.add(horseGroup);

  // Graceful Arched Equine Neck sweeping up from pegbox back shoulder and curving over to the poll
  const neckStations: LoftStation[] = [
    { center: new THREE.Vector3(0, 0.0, -0.095), rx: 0.092, ryTop: 0.115, ryBot: 0.135 },
    { center: new THREE.Vector3(0, 0.12, -0.145), rx: 0.088, ryTop: 0.105, ryBot: 0.128 },
    { center: new THREE.Vector3(0, 0.25, -0.14), rx: 0.086, ryTop: 0.098, ryBot: 0.12 },
    { center: new THREE.Vector3(0, 0.37, -0.085), rx: 0.084, ryTop: 0.092, ryBot: 0.112 },
    { center: new THREE.Vector3(0, 0.45, 0.015), rx: 0.084, ryTop: 0.088, ryBot: 0.104 },
    { center: new THREE.Vector3(0, 0.46, 0.125), rx: 0.088, ryTop: 0.092, ryBot: 0.098 },
    { center: new THREE.Vector3(0, 0.41, 0.21), rx: 0.094, ryTop: 0.1, ryBot: 0.096 },
  ];
  horseGroup.add(buildLoftedMesh(neckStations, 18, horseWoodMat, true));

  // Expressive 3D Sculpted Horse Head angling proudly forward and downward over the strings
  const headStations: LoftStation[] = [
    { center: new THREE.Vector3(0, 0.43, 0.185), rx: 0.09, ryTop: 0.09, ryBot: 0.095 },
    { center: new THREE.Vector3(0, 0.39, 0.235), rx: 0.104, ryTop: 0.098, ryBot: 0.118, cheekBulge: 0.24 },
    { center: new THREE.Vector3(0, 0.33, 0.28), rx: 0.1, ryTop: 0.09, ryBot: 0.106, cheekBulge: 0.16 },
    { center: new THREE.Vector3(0, 0.255, 0.325), rx: 0.078, ryTop: 0.072, ryBot: 0.074 },
    { center: new THREE.Vector3(0, 0.18, 0.365), rx: 0.064, ryTop: 0.058, ryBot: 0.058 },
    { center: new THREE.Vector3(0, 0.12, 0.395), rx: 0.072, ryTop: 0.064, ryBot: 0.062 }, // flared nostril pad
    { center: new THREE.Vector3(0, 0.078, 0.415), rx: 0.06, ryTop: 0.048, ryBot: 0.046 }, // sculpted upper lip/muzzle tip
    { center: new THREE.Vector3(0, 0.058, 0.41), rx: 0.036, ryTop: 0.028, ryBot: 0.026 },
  ];
  horseGroup.add(buildLoftedMesh(headStations, 18, horseWoodMat, true));

  // Sculpted cheekbones / masseter jaw contours & firm lower chin
  const jawGeo = new THREE.SphereGeometry(0.068, 12, 10);
  jawGeo.scale(0.88, 1.05, 1.28);
  [-0.062, 0.062].forEach((jx) => {
    const jaw = new THREE.Mesh(jawGeo, horseWoodMat);
    jaw.position.set(jx, 0.315, 0.22);
    jaw.rotation.x = 0.52;
    horseGroup.add(jaw);
  });

  // Slightly parted expressive mouth: dark recessed groove + sculpted lower jaw lip
  const mouthSlot = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.02, 0.068), mouthInnerMat);
  mouthSlot.position.set(0, 0.064, 0.382);
  mouthSlot.rotation.x = 0.58;
  horseGroup.add(mouthSlot);

  const lowerLipGeo = new THREE.SphereGeometry(0.046, 12, 10);
  lowerLipGeo.scale(0.95, 0.56, 1.18);
  const lowerLip = new THREE.Mesh(lowerLipGeo, horseWoodMat);
  lowerLip.position.set(0, 0.042, 0.376);
  lowerLip.rotation.x = 0.62;
  horseGroup.add(lowerLip);

  // Flared sculpted nostril wings + recessed dark nostril openings
  const nostrilWingGeo = new THREE.SphereGeometry(0.03, 10, 8);
  nostrilWingGeo.scale(0.75, 1.15, 1.1);
  const nostrilHoleGeo = new THREE.SphereGeometry(0.017, 8, 8);
  nostrilHoleGeo.scale(0.6, 1.15, 0.9);
  [-0.048, 0.048].forEach((nx) => {
    const wing = new THREE.Mesh(nostrilWingGeo, horseWoodMat);
    wing.position.set(nx, 0.115, 0.422);
    const hole = new THREE.Mesh(nostrilHoleGeo, mouthInnerMat);
    hole.position.set(nx * 1.12, 0.106, 0.436);
    hole.rotation.z = nx < 0 ? 0.35 : -0.35;
    horseGroup.add(wing, hole);
  });

  // Sculpted brow ridges & recessed glossy obsidian almond eyes
  const browGeo = new THREE.SphereGeometry(0.028, 10, 8);
  browGeo.scale(0.75, 0.65, 1.6);
  const eyeSocketGeo = new THREE.SphereGeometry(0.024, 10, 8);
  const eyeGeo = new THREE.SphereGeometry(0.02, 10, 8);
  eyeGeo.scale(0.75, 0.92, 1.1);
  [-1, 1].forEach((side) => {
    const brow = new THREE.Mesh(browGeo, horseWoodMat);
    brow.position.set(side * 0.082, 0.375, 0.285);
    brow.rotation.x = 0.55;
    brow.rotation.y = side * -0.22;

    const socket = new THREE.Mesh(eyeSocketGeo, maneWoodMat);
    socket.position.set(side * 0.086, 0.348, 0.288);

    const eye = new THREE.Mesh(eyeGeo, ebonyMat);
    eye.position.set(side * 0.095, 0.348, 0.296);

    horseGroup.add(brow, socket, eye);
  });

  // Paired Alert Hollowed/Curved Ears (not plain cones!) flanking the crown
  const earShape = new THREE.Shape();
  earShape.moveTo(-0.028, 0.0);
  earShape.quadraticCurveTo(-0.042, 0.07, 0.0, 0.135);
  earShape.quadraticCurveTo(0.036, 0.068, 0.024, 0.0);
  earShape.closePath();
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  });
  earGeo.translate(0, 0, -0.012);
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, horseWoodMat);
    ear.position.set(side * 0.066, 0.455, 0.19);
    ear.rotation.x = 0.48; // alert forward tilt
    ear.rotation.y = side * 0.36;
    ear.rotation.z = side * -0.28;
    ear.castShadow = true;
    horseGroup.add(ear);
  });

  // Carved Wavy Flowing Dark-Walnut Mane (Дэл) & Forelock Tuft (Хөхөл)
  const forelockCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.515, 0.125),
    new THREE.Vector3(0, 0.495, 0.205),
    new THREE.Vector3(0, 0.44, 0.265),
  ]);
  const forelockMesh = new THREE.Mesh(new THREE.TubeGeometry(forelockCurve, 10, 0.042, 8, false), maneWoodMat);
  horseGroup.add(forelockMesh);

  // Central thick sculpted mane crest cascading closely down the arched back of the neck
  const maneSpinePts = [
    new THREE.Vector3(0, 0.505, 0.13),
    new THREE.Vector3(0, 0.538, 0.015),
    new THREE.Vector3(0, 0.47, -0.105),
    new THREE.Vector3(0, 0.34, -0.195),
    new THREE.Vector3(0, 0.18, -0.225),
    new THREE.Vector3(0, 0.015, -0.185),
  ];
  const maneSpineCurve = new THREE.CatmullRomCurve3(maneSpinePts);
  const maneCore = new THREE.Mesh(new THREE.TubeGeometry(maneSpineCurve, 22, 0.048, 10, false), maneWoodMat);
  maneCore.scale.set(1.42, 1.0, 1.0);
  maneCore.castShadow = true;
  horseGroup.add(maneCore);

  // Overlapping wavy carved mane locks flanking left & right sides (matching flowing carved grooves in photo)
  [-1, 1].forEach((side) => {
    const waveLockCount = 4;
    for (let w = 0; w < waveLockCount; w++) {
      const t0 = 0.05 + w * 0.2;
      const t1 = Math.min(0.98, t0 + 0.32);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 5; k++) {
        const t = THREE.MathUtils.lerp(t0, t1, k / 5);
        const p = maneSpineCurve.getPointAt(t);
        const wave = Math.sin(k * 1.45 + w * 0.8) * 0.014;
        const flareX = side * (0.048 + Math.sin((k / 5) * Math.PI) * 0.032);
        pts.push(new THREE.Vector3(flareX, p.y - 0.02 + wave * 0.4, p.z + wave));
      }
      const lockCurve = new THREE.CatmullRomCurve3(pts);
      const lockMesh = new THREE.Mesh(new THREE.TubeGeometry(lockCurve, 12, 0.024, 7, false), maneWoodMat);
      lockMesh.castShadow = true;
      horseGroup.add(lockMesh);
    }
  });

  // 4G. Two Taut Cream-Ivory Horsehair Strings (Tailpiece -> Bridge -> Nut -> Pegbox spindles)
  const buildString = (offsetX: number, radius: number, pegY: number, pegZ: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(offsetX * 0.9, -1.66, 0.268), // anchored on tailpiece
      new THREE.Vector3(offsetX, -1.49, 0.325), // over top of maple bridge
      new THREE.Vector3(offsetX * 0.85, 1.29, 0.192), // over ivory nut
      new THREE.Vector3(offsetX * 0.58, pegY, pegZ + 0.02), // wound onto ebony peg spindle inside pegbox
    ]);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius, 6, false), stringMat);
    khuurGroup.add(mesh);
  };
  buildString(-0.042, 0.011, leftPegY, leftPegZ); // bass string (эр чавхдас)
  buildString(0.042, 0.0085, rightPegY, rightPegZ); // treble string (эм чавхдас)

  group.add(khuurGroup);

  const hitTarget = createHitSphere(5.5, 'holo-compass');
  hitTarget.position.set(0, 4.6, 0);
  group.add(hitTarget);

  let pulseBoost = 0;

  return {
    id: 'holo-compass',
    group,
    hitTarget,
    triggerAction: () => {
      pulseBoost = 1.0;
      soundFX.playHarmonicPulse();
    },
    update: (dt, elapsed) => {
      pulseBoost = THREE.MathUtils.damp(pulseBoost, 0, 1.8, dt);

      dialPlane.rotation.z = elapsed * 0.12;

      // Smooth 3-axis gimbal motion — strictly outside Morin Khuur bounding sphere
      ringOuter.rotation.y = elapsed * (0.34 + pulseBoost * 1.25);
      ringOuter.rotation.x = Math.sin(elapsed * 0.34) * 0.24;

      ringMid.rotation.x = elapsed * (0.5 + pulseBoost * 1.45);
      ringMid.rotation.z = elapsed * 0.24;

      ringInner.rotation.y = -elapsed * (0.64 + pulseBoost * 1.7);
      ringInner.rotation.z = Math.cos(elapsed * 0.42) * 0.32;

      khuurGroup.position.y = pivotY + Math.sin(elapsed * 1.35) * 0.08;
      khuurGroup.rotation.y = elapsed * (0.28 + pulseBoost * 1.45);
      cyanAccentMat.emissiveIntensity = 1.0 + pulseBoost * 1.4;
    },
    dispose: () => {
      dialTex.dispose();
      frontBoardTex.dispose();
      backBoardTex.dispose();
      disposeGroupResources(group);
    },
  };
}
