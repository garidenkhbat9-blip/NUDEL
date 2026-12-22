import * as THREE from 'three';
import { createAnimatedRiverMaterial } from '../materials';
import {
  createAlhanKheeTexture,
  createArchitecturalPlinthMaps,
  createBrushedBronzeMaps,
  createRiverbedPBRMaps,
  createTimberPBRMaps,
} from '../textures';
import { soundFX } from '../audio';
import {
  createHeadlightBeamTexture,
  createSupercar,
  createTaillightGlowTexture,
  SUPERCAR_PRESETS,
  type SupercarInstance,
} from './supercarFactory';
import type { SceneModuleInstance } from '../../types/modules';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
/** Studio: a point of the module's own space in world space (the module may sit anywhere on the map). */
const _lookWorld = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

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
 * 6. Хээтэй Гэрэлт Гудамж (Architectural Alhan Khee Promenade & Night Market Pavilions)
 * Granite stone promenade, dark-steel & laser-cut brass Alhan Khee pergola arches, street lanterns, and standing-seam timber kiosks.
 */
export function createGerelGudamjArch(maxAnisotropy: number): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'gerel-gudamj';
  group.position.set(-22, 0, -22);

  const patternTex = createAlhanKheeTexture(maxAnisotropy);
  const stoneMaps = createArchitecturalPlinthMaps(maxAnisotropy);
  const timberMaps = createTimberPBRMaps(maxAnisotropy, '#6d3b22');

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
    metalness: 0.08,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.82,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.65,
    metalness: 0.05,
  });
  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
    roughness: 0.28,
  });

  // 1. Stepped granite promenade + side curbs
  const promenade = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.1, 22.5), stoneMat);
  promenade.position.y = 0.05;
  promenade.receiveShadow = true;
  group.add(promenade);

  const curbGeo = new THREE.BoxGeometry(0.35, 0.16, 22.5);
  [-4.4, 4.4].forEach((cx) => {
    const curb = new THREE.Mesh(curbGeo, darkSteelMat);
    curb.position.set(cx, 0.08, 0);
    group.add(curb);
  });

  // 2. 5 Architectural Steel & Alhan Khee Fretwork Pergola Arches
  const archMats: THREE.MeshStandardMaterial[] = [];
  const archSpanCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.1, 0, 0),
    new THREE.Vector3(-3.85, 3.85, 0),
    new THREE.Vector3(0, 5.2, 0),
    new THREE.Vector3(3.85, 3.85, 0),
    new THREE.Vector3(4.1, 0, 0),
  ]);
  const outerFrameCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.35, 0, 0),
    new THREE.Vector3(-4.1, 4.05, 0),
    new THREE.Vector3(0, 5.5, 0),
    new THREE.Vector3(4.1, 4.05, 0),
    new THREE.Vector3(4.35, 0, 0),
  ]);

  const fretworkGeo = new THREE.TubeGeometry(archSpanCurve, 36, 0.22, 10, false);
  const frameGeo = new THREE.TubeGeometry(outerFrameCurve, 36, 0.11, 8, false);
  const footingGeo = new THREE.BoxGeometry(0.65, 0.85, 0.65);
  const lanternPostGeo = new THREE.CylinderGeometry(0.06, 0.09, 1.5, 8);
  const lanternBodyGeo = new THREE.BoxGeometry(0.32, 0.42, 0.32);
  const lanternCapGeo = new THREE.ConeGeometry(0.34, 0.22, 4);

  for (let i = 0; i < 5; i++) {
    const z = -8.5 + i * 4.25;
    const archMat = new THREE.MeshStandardMaterial({
      map: patternTex,
      emissiveMap: patternTex,
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 1.05,
      roughness: 0.28,
      metalness: 0.55,
    });
    archMats.push(archMat);

    const fretwork = new THREE.Mesh(fretworkGeo, archMat);
    fretwork.position.z = z;
    fretwork.castShadow = true;
    group.add(fretwork);

    const outerRib = new THREE.Mesh(frameGeo, darkSteelMat);
    outerRib.position.z = z;
    outerRib.castShadow = true;
    group.add(outerRib);

    [-4.2, 4.2].forEach((x) => {
      const foot = new THREE.Mesh(footingGeo, darkSteelMat);
      foot.position.set(x, 0.425, z);
      group.add(foot);

      // Street lantern bollard
      const post = new THREE.Mesh(lanternPostGeo, darkSteelMat);
      post.position.set(x * 0.8, 0.75, z + 1.4);
      group.add(post);

      const glassBox = new THREE.Mesh(lanternBodyGeo, warmWindowMat);
      glassBox.position.set(x * 0.8, 1.68, z + 1.4);
      group.add(glassBox);

      const cap = new THREE.Mesh(lanternCapGeo, darkSteelMat);
      cap.position.set(x * 0.8, 1.98, z + 1.4);
      cap.rotation.y = Math.PI / 4;
      group.add(cap);
    });
  }

  // 3. Boutique Timber-and-Glass Night-Market Kiosks with cantilevered awnings & benches
  const kioskOffsets = [
    { x: -2.65, z: -4.2, rotY: Math.PI / 2 },
    { x: 2.65, z: 3.6, rotY: -Math.PI / 2 },
  ];
  kioskOffsets.forEach((k) => {
    const kiosk = new THREE.Group();
    kiosk.position.set(k.x, 0.1, k.z);
    kiosk.rotation.y = k.rotY;

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.55, 1.55), timberMat);
    body.position.y = 0.775;
    body.castShadow = true;
    kiosk.add(body);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.45), darkSteelMat);
    counter.position.set(0, 0.65, 0.92);
    kiosk.add(counter);

    const shopWindow = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 1.6), warmWindowMat);
    shopWindow.position.y = 1.05;
    kiosk.add(shopWindow);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.1, 0.9), darkSteelMat);
    awning.position.set(0, 1.55, 0.95);
    awning.rotation.x = 0.25;
    kiosk.add(awning);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.72, 4), darkSteelMat);
    roof.position.y = 1.92;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    kiosk.add(roof);

    // Timber bench beside kiosk
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.36, 0.45), timberMat);
    bench.position.set(2.1, 0.18, 0.2);
    kiosk.add(bench);

    group.add(kiosk);
  });

  const hitTarget = createHitBox(9, 6, 22, 'gerel-gudamj');
  hitTarget.position.set(0, 2.6, 0);
  group.add(hitTarget);

  let festiveHueShift = false;

  return {
    id: 'gerel-gudamj',
    group,
    hitTarget,
    triggerAction: () => {
      festiveHueShift = !festiveHueShift;
      soundFX.playPinChime(festiveHueShift ? 1.35 : 0.95);
    },
    update: (_dt, elapsed) => {
      for (let i = 0; i < archMats.length; i++) {
        const wave = Math.sin(elapsed * 3.0 - i * 0.85) * 0.5 + 0.5;
        archMats[i].emissiveIntensity = 0.7 + wave * 1.4;
        if (festiveHueShift) {
          archMats[i].emissive.setHSL((elapsed * 0.12 + i * 0.1) % 1, 0.78, 0.54);
        } else {
          archMats[i].emissive.setHex(0xf59e0b);
        }
      }
    },
    dispose: () => {
      patternTex.dispose();
      disposeGroupResources(group);
    },
  };
}

/**
 * 7. Энхтайвны Кинетик Зам ба Урсах Тээвэр (Architectural Peace Avenue Transit & Chamfered EVs)
 * Granite sidewalks, cantilevered streetlamps, extruded aerodynamic buses & EVs with wheel wells, headlights/taillights, and reactive bike lane.
 */
export function createKineticBoulevard(isSoftwareGl: boolean): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'kinetic-boulevard';
  group.position.set(0, 0, -6);

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    roughness: 0.9,
    metalness: 0.05,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.75,
    metalness: 0.14,
  });
  const laneGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const bikeLaneMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    emissive: 0x0d9488,
    emissiveIntensity: 0.55,
    roughness: 0.45,
  });

  // 1. 4-Lane Expressway Roadway & Granite Curbs
  const roadMesh = new THREE.Mesh(new THREE.BoxGeometry(84, 0.08, 8.4), asphaltMat);
  roadMesh.position.y = 0.04;
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  [-4.4, 4.4].forEach((cz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(84, 0.16, 0.45), curbMat);
    curb.position.set(0, 0.08, cz);
    group.add(curb);
  });

  const bikePath = new THREE.Mesh(new THREE.BoxGeometry(84, 0.1, 1.65), bikeLaneMat);
  bikePath.position.set(0, 0.05, 5.45);
  group.add(bikePath);

  // Center double median & dashed sub-lane dividers via InstancedMesh
  const dashCount = 26;
  const dashGeo = new THREE.BoxGeometry(1.75, 0.025, 0.11);
  const dashInst = new THREE.InstancedMesh(dashGeo, laneGlowMat, dashCount * 3);
  let dashIdx = 0;
  for (let i = 0; i < dashCount; i++) {
    const dx = -40 + i * 3.2;
    [0, -1.95, 1.95].forEach((dz) => {
      _dummy.position.set(dx, 0.095, dz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(dz === 0 ? 1.15 : 0.72, 1, dz === 0 ? 1.1 : 0.75);
      _dummy.updateMatrix();
      dashInst.setMatrixAt(dashIdx++, _dummy.matrix);
    });
  }
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  group.add(dashInst);

  // Cantilevered architectural streetlamps along boulevard
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.6,
  });
  const lampMastGeo = new THREE.CylinderGeometry(0.055, 0.085, 3.6, 8);
  const lampArmGeo = new THREE.BoxGeometry(0.1, 0.08, 1.35);
  const lampDiffuserGeo = new THREE.BoxGeometry(0.24, 0.08, 0.48);

  for (let lx = -36; lx <= 36; lx += 12) {
    const post = new THREE.Mesh(lampMastGeo, curbMat);
    post.position.set(lx, 1.8, -4.4);
    group.add(post);

    const arm = new THREE.Mesh(lampArmGeo, curbMat);
    arm.position.set(lx, 3.58, -3.75);
    group.add(arm);

    const lightHead = new THREE.Mesh(lampDiffuserGeo, lampHeadMat);
    lightHead.position.set(lx, 3.52, -3.2);
    group.add(lightHead);
  }

  // 2. Vivid Exotic Supercars Fleet (4 Independent Lanes + Collision-Free Spacing)
  const LOOP_MIN_X = -41;
  const LOOP_MAX_X = 41;
  const LOOP_LEN = LOOP_MAX_X - LOOP_MIN_X; // 82 units
  const MIN_CAR_GAP = 10.5; // strictly keeps supercars & headlight cones separated

  const wrapX = (x: number): number => {
    let wrapped = (x - LOOP_MIN_X) % LOOP_LEN;
    if (wrapped < 0) wrapped += LOOP_LEN;
    return LOOP_MIN_X + wrapped;
  };

  const forwardGap = (fromX: number, toX: number, dir: number): number => {
    let d = (toX - fromX) * dir;
    if (d <= 0) d += LOOP_LEN;
    return d;
  };

  const beamTexture = createHeadlightBeamTexture();
  const tailGlowTexture = createTaillightGlowTexture();

  interface SupercarTrafficUnit {
    car: SupercarInstance;
    x: number;
    laneId: number;
    laneZ: number;
    dir: number;
    baseSpeed: number;
    currentSpeed: number;
  }

  // 4 distinct lanes: 0 (east inner), 1 (east outer), 2 (west inner), 3 (west outer)
  const laneConfigs = [
    { laneId: 0, dir: 1, laneZ: 1.05, startXs: [-34, 7], speeds: [11.6, 11.1] },
    { laneId: 1, dir: 1, laneZ: 2.85, startXs: [-14, 27], speeds: [8.9, 8.5] },
    { laneId: 2, dir: -1, laneZ: -1.05, startXs: [34, -7], speeds: [11.8, 11.2] },
    { laneId: 3, dir: -1, laneZ: -2.85, startXs: [14, -27], speeds: [9.1, 8.6] },
  ];

  const vehicles: SupercarTrafficUnit[] = [];
  const laneGroups: SupercarTrafficUnit[][] = [[], [], [], []];
  let presetIndex = 0;

  laneConfigs.forEach((cfg) => {
    cfg.startXs.forEach((startX, slotIdx) => {
      const preset = SUPERCAR_PRESETS[presetIndex % SUPERCAR_PRESETS.length];
      const car = createSupercar({
        variant: preset.variant,
        color: preset.color,
        accentColor: preset.accentColor,
        caliperColor: preset.caliperColor,
        rimColor: preset.rimColor,
        scale: 0.94,
        initialLightIntensity: 1.0,
        beamTexture,
        tailGlowTexture,
        isSoftwareGl,
      });

      car.group.name = `supercar-${presetIndex}-${preset.variant}`;
      if (cfg.dir === -1) car.group.rotation.y = Math.PI;
      car.group.position.set(startX, 0.08, cfg.laneZ);
      group.add(car.group);

      const unit: SupercarTrafficUnit = {
        car,
        x: startX,
        laneId: cfg.laneId,
        laneZ: cfg.laneZ,
        dir: cfg.dir,
        baseSpeed: cfg.speeds[slotIdx],
        currentSpeed: cfg.speeds[slotIdx],
      };
      vehicles.push(unit);
      laneGroups[cfg.laneId].push(unit);
      presetIndex++;
    });
  });

  // 3. Reactive cyclists on separated inbound/outbound bike sub-lanes
  const bikeMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.8,
  });
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.52,
  });
  const cyclists: { group: THREE.Group; x: number; dir: number; speed: number }[] = [];
  for (let c = 0; c < 4; c++) {
    const cg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.36, 0.16), bikeMat);
    frame.position.y = 0.42;
    cg.add(frame);

    const wake = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 0.45), wakeMat);
    const dir = c % 2 === 0 ? 1 : -1;
    const bikeZ = dir === 1 ? 5.05 : 5.85;
    wake.position.set(-dir * 1.45, 0.12, 0);
    cg.add(wake);

    const sx = dir === 1 ? -30 + Math.floor(c / 2) * 41 : 30 - Math.floor(c / 2) * 41;
    cg.position.set(sx, 0.08, bikeZ);
    group.add(cg);
    cyclists.push({ group: cg, x: sx, dir, speed: 5.4 });
  }

  const hitTarget = createHitBox(76, 4, 13.5, 'kinetic-boulevard');
  hitTarget.position.set(0, 1.6, 0.6);
  group.add(hitTarget);

  let trafficMultiplier = 1.0;
  let targetLightLevel = 1.0;
  let currentLightLevel = 1.0;

  return {
    id: 'kinetic-boulevard',
    group,
    hitTarget,
    setAtmosphere: (mode) => {
      targetLightLevel = mode === 'night' ? 1.0 : mode === 'golden' ? 0.62 : 0.0;
    },
    setTrafficSpeed: (speed) => {
      trafficMultiplier = speed;
    },
    triggerAction: () => {
      trafficMultiplier = trafficMultiplier > 1.8 ? 1.0 : 2.5;
      soundFX.playPinChime(trafficMultiplier > 1.8 ? 1.4 : 1.0);
    },
    update: (dt, elapsed) => {
      if (Math.abs(currentLightLevel - targetLightLevel) > 0.002) {
        currentLightLevel = THREE.MathUtils.damp(currentLightLevel, targetLightLevel, 5.5, dt);
        for (let i = 0; i < vehicles.length; i++) {
          vehicles[i].car.setLightIntensity(currentLightLevel);
        }
        lampHeadMat.emissiveIntensity = 0.25 + currentLightLevel * 1.45;
      }

      // Adaptive cruise + strict safe following distance per lane (zero merging/clipping)
      for (let l = 0; l < laneGroups.length; l++) {
        const lane = laneGroups[l];
        for (let i = 0; i < lane.length; i++) {
          const v = lane[i];
          let minAheadGap = LOOP_LEN;
          let aheadSpeed = v.baseSpeed;

          for (let j = 0; j < lane.length; j++) {
            if (i === j) continue;
            const other = lane[j];
            const g = forwardGap(v.x, other.x, v.dir);
            if (g < minAheadGap) {
              minAheadGap = g;
              aheadSpeed = other.currentSpeed;
            }
          }

          let desiredSpeed = v.baseSpeed;
          if (minAheadGap < MIN_CAR_GAP + 5.0) {
            const blend = THREE.MathUtils.clamp((minAheadGap - MIN_CAR_GAP) / 5.0, 0, 1);
            desiredSpeed = THREE.MathUtils.lerp(Math.min(v.baseSpeed, aheadSpeed * 0.92), v.baseSpeed, blend);
          }
          v.currentSpeed = THREE.MathUtils.damp(v.currentSpeed, desiredSpeed, 6.0, dt);

          let stepDist = v.currentSpeed * trafficMultiplier * dt;
          if (minAheadGap - stepDist < MIN_CAR_GAP) {
            stepDist = Math.max(0, minAheadGap - MIN_CAR_GAP);
          }

          v.x = wrapX(v.x + v.dir * stepDist);
          v.car.group.position.x = v.x;
          v.car.spinWheels(stepDist);
        }
      }

      for (let i = 0; i < cyclists.length; i++) {
        const c = cyclists[i];
        c.x = wrapX(c.x + c.dir * c.speed * trafficMultiplier * dt);
        c.group.position.x = c.x;
      }

      laneGlowMat.emissiveIntensity =
        (0.35 + currentLightLevel * 0.65) + Math.sin(elapsed * 2.2) * 0.22;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/**
 * 8. Туулын Гэрэлт Гүүр ба Био-Эрэг (Engineered Tied-Arch River Bridge & Realistic Flowing Tuul River)
 * Contoured pebble/cobble riverbed, sloped mossy-granite natural embankments, multi-octave normal-perturbed PBR river,
 * midstream boulders & animated pier/rock whitewater wakes, riverbank sedge reeds, and multi-cluster willow trees.
 */
export function createGlowingRiverBridge(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'river-bridge';

  const riverCenterZ = (x: number) => Math.sin(x * 0.075) * -3.2 + 18.5;
  const riverHalfWidth = (x: number) => 5.45 + Math.sin(x * 0.13 + 0.8) * 0.65;

  // 1A. Textured Pebble & River-Sand Bed Trench (visible beneath translucent flowing water!)
  const bedMaps = createRiverbedPBRMaps(maxAnisotropy);
  const bedGeo = new THREE.PlaneGeometry(114, 13.4, 96, 14);
  bedGeo.rotateX(-Math.PI / 2);
  const bedPos = bedGeo.attributes.position;
  for (let i = 0; i < bedPos.count; i++) {
    const x = bedPos.getX(i);
    const localZ = bedPos.getZ(i); // -6.7 .. +6.7
    const halfW = riverHalfWidth(x) + 0.8;
    const zRatio = THREE.MathUtils.clamp(localZ / 6.7, -1, 1);
    const absR = Math.abs(zRatio);
    // Concave channel profile: deep center (0.025) rising toward sloped gravel margins (0.32)
    const bedY = 0.025 + Math.pow(absR, 2.2) * 0.29 + Math.sin(x * 0.4 + localZ * 0.9) * 0.015;
    bedPos.setY(i, bedY);
    bedPos.setZ(i, riverCenterZ(x) + zRatio * halfW);
  }
  bedGeo.computeVertexNormals();

  const bedMat = new THREE.MeshStandardMaterial({
    map: bedMaps.map,
    normalMap: bedMaps.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.55,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  // 1B. Natural Sloped Riverbanks (North & South Contoured Earth/Moss/Wet-Granite Embankments)
  const bankVertexMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.06,
  });

  ([-1, 1] as const).forEach((sideSign) => {
    const bankGeo = new THREE.PlaneGeometry(114, 3.8, 96, 6);
    bankGeo.rotateX(-Math.PI / 2);
    const bPos = bankGeo.attributes.position;
    const bColors = new Float32Array(bPos.count * 3);

    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const rawZ = bPos.getZ(i); // -1.9 .. +1.9
      // t = 0 at wet inner water edge -> t = 1 at outer plaza edge
      const t = sideSign === -1 ? (1.9 - rawZ) / 3.8 : (rawZ + 1.9) / 3.8;
      const halfW = riverHalfWidth(x);
      // Inner edge dips cleanly into riverbed (halfW - 0.55), outer crest meets plaza at (halfW + 3.25)
      const worldZ = riverCenterZ(x) + sideSign * THREE.MathUtils.lerp(halfW - 0.55, halfW + 3.25, t);
      const bermH =
        Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * 0.44 +
        (1 - t) * 0.06 +
        Math.sin(x * 0.28 + sideSign) * 0.05 * Math.sin(t * Math.PI);
      const y = THREE.MathUtils.lerp(0.11, 0.015, Math.pow(t, 1.4)) + Math.max(0, bermH);

      bPos.setZ(i, worldZ);
      bPos.setY(i, y);

      // Wet slate shoreline -> mossy river meadow -> architectural plaza granite
      if (t < 0.28) {
        _color.setRGB(0.14, 0.19, 0.23);
      } else if (t < 0.72) {
        _color.setRGB(0.22, 0.34, 0.24);
      } else {
        _color.setRGB(0.16, 0.21, 0.27);
      }
      bColors[i * 3] = _color.r;
      bColors[i * 3 + 1] = _color.g;
      bColors[i * 3 + 2] = _color.b;
    }

    bankGeo.setAttribute('color', new THREE.BufferAttribute(bColors, 3));
    bankGeo.computeVertexNormals();
    const bankMesh = new THREE.Mesh(bankGeo, bankVertexMat);
    bankMesh.receiveShadow = true;
    bankMesh.castShadow = true;
    group.add(bankMesh);
  });

  // 1C. Translucent Multi-Octave Flowing PBR River Surface (y = 0.24)
  const riverGeo = new THREE.PlaneGeometry(114, 11.4, 120, 16);
  riverGeo.rotateX(-Math.PI / 2);
  const posAttr = riverGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const halfW = riverHalfWidth(x) + 0.15;
    const zRatio = THREE.MathUtils.clamp(posAttr.getZ(i) / 5.7, -1, 1);
    posAttr.setZ(i, riverCenterZ(x) + zRatio * halfW);
  }
  riverGeo.computeVertexNormals();

  const { material: riverMat, updateTime: updateRiver } = createAnimatedRiverMaterial(
    isSoftwareGl,
    1.0,
  );
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.position.y = 0.24;
  riverMesh.receiveShadow = true;
  group.add(riverMesh);

  // 1D. Riverbank Boulders + Midstream Wet Rock Shoals (`InstancedMesh`)
  const rockGeo = new THREE.IcosahedronGeometry(0.48, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.12,
  });
  const shoreRockCount = 68;
  const midstreamClusters: [number, number, number][] = [
    [-34, 0.4, 1.15],
    [-16, -1.2, 1.3],
    [13, 1.1, 1.25],
    [29, -0.7, 1.35],
    [43, 0.8, 1.1],
  ];
  const midRocksPerCluster = 4;
  const totalRocks = shoreRockCount + midstreamClusters.length * midRocksPerCluster;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, totalRocks);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  for (let i = 0; i < shoreRockCount; i++) {
    const t = i / (shoreRockCount - 1);
    const x = -51 + t * 102 + Math.sin(i * 3.1) * 0.8;
    const side = i % 2 === 0 ? -1 : 1;
    const halfW = riverHalfWidth(x);
    const z = riverCenterZ(x) + side * (halfW - 0.15 + ((i * 7) % 5) * 0.22);
    const sx = 0.65 + ((i * 19) % 10) * 0.11;
    const sy = 0.35 + ((i * 13) % 7) * 0.08;
    const sz = 0.55 + ((i * 23) % 9) * 0.1;

    _dummy.position.set(x, 0.18 + sy * 0.18, z);
    _dummy.rotation.set(i * 0.4, i * 1.3, i * 0.2);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(i, _dummy.matrix);

    const shade = 0.16 + ((i * 11) % 7) * 0.04;
    _color.setRGB(shade, shade + 0.02, shade + 0.05);
    rockInst.setColorAt(i, _color);
  }

  // Midstream boulders peeking cleanly above water surface (y = 0.24)
  midstreamClusters.forEach(([cx, zOff, cScale], cIdx) => {
    const cz = riverCenterZ(cx) + zOff;
    for (let k = 0; k < midRocksPerCluster; k++) {
      const idx = shoreRockCount + cIdx * midRocksPerCluster + k;
      const ox = (k - 1.5) * 0.62;
      const oz = Math.sin(k * 2.1 + cIdx) * 0.52;
      const s = cScale * (0.55 + (k === 1 ? 0.55 : (k % 2) * 0.25));
      _dummy.position.set(cx + ox, 0.2 + s * 0.12, cz + oz);
      _dummy.rotation.set(k * 0.7, cIdx + k, k * 0.3);
      _dummy.scale.set(s * 1.15, s * 0.62, s * 0.92);
      _dummy.updateMatrix();
      rockInst.setMatrixAt(idx, _dummy.matrix);
      _color.setRGB(0.14 + k * 0.03, 0.18 + k * 0.03, 0.22 + k * 0.03);
      rockInst.setColorAt(idx, _color);
    }
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 1E. Animated Whitewater Downstream Wakes around Bridge Piers & Midstream Boulders (Custom GLSL)
  const wakeUniforms = { uTime: { value: 0 } };
  const wakeMat = new THREE.ShaderMaterial({
    uniforms: wakeUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        // Obstacle near u = 0.22, water flows toward +u (downstream +X)
        float dx = vUv.x - 0.22;
        float dy = abs(vUv.y - 0.5) * 2.0;

        // V-shaped Kelvin wake arms trailing downstream
        float wakeSpread = max(0.08, dx * 0.68 + 0.11);
        float vArm = exp(-pow((dy - wakeSpread * 0.78) * 9.5, 2.0)) * smoothstep(-0.04, 0.12, dx) * (1.0 - smoothstep(0.18, 0.96, dx));
        float bowWave = exp(-pow((length(vec2(dx * 1.4, dy * 0.85)) - 0.12) * 14.0, 2.0));

        float flowPulse = sin(dx * 28.0 - uTime * 7.2) * 0.5 + 0.5;
        float rippleRing = sin(length(vec2(dx, dy)) * 22.0 - uTime * 5.0) * 0.5 + 0.5;

        float foam = (vArm * (0.45 + 0.55 * flowPulse) + bowWave * (0.55 + 0.45 * rippleRing));
        float edgeFade = smoothstep(1.0, 0.72, max(abs(vUv.x * 2.0 - 1.0), dy));
        float alpha = clamp(foam * edgeFade * 0.68, 0.0, 0.78);
        gl_FragColor = vec4(0.84, 0.96, 1.0, alpha);
      }
    `,
  });

  const wakeGeo = new THREE.PlaneGeometry(5.8, 3.2);
  wakeGeo.rotateX(-Math.PI / 2);

  // Add downstream wakes behind midstream boulders + behind the 4 bridge piers
  const wakeCoords: [number, number, number][] = [
    ...midstreamClusters.map(([cx, zOff, s]): [number, number, number] => [cx + 1.1, riverCenterZ(cx) + zOff, s * 0.9]),
    [-1.4, 18.5 - 4.4, 0.92],
    [3.6, 18.5 - 4.4, 0.92],
    [-1.4, 18.5 + 4.4, 0.92],
    [3.6, 18.5 + 4.4, 0.92],
  ];
  wakeCoords.forEach(([wx, wz, ws]) => {
    const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
    wakeMesh.position.set(wx, 0.275, wz);
    wakeMesh.scale.set(ws, 1, ws);
    group.add(wakeMesh);
  });

  // 1F. Riverbank Sedge & Reed Grass Tufts (`InstancedMesh`)
  const reedCount = 96;
  const reedGeo = new THREE.ConeGeometry(0.055, 0.78, 4);
  reedGeo.translate(0, 0.39, 0);
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount * 3);
  for (let i = 0; i < reedCount; i++) {
    const t = i / (reedCount - 1);
    const x = -50 + t * 100 + Math.sin(i * 4.7) * 0.5;
    const side = i % 2 === 0 ? -1 : 1;
    const z = riverCenterZ(x) + side * (riverHalfWidth(x) + 0.45 + ((i * 5) % 4) * 0.25);
    for (let b = 0; b < 3; b++) {
      const idx = i * 3 + b;
      _dummy.position.set(x + (b - 1) * 0.14, 0.22, z + Math.sin(b * 2) * 0.12);
      _dummy.rotation.set((b - 1) * 0.18, i + b * 1.1, (b % 2 === 0 ? 1 : -1) * 0.16);
      _dummy.scale.setScalar(0.75 + ((i + b) % 4) * 0.18);
      _dummy.updateMatrix();
      reedInst.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.27 + (b % 3) * 0.03, 0.44, 0.32 + ((i + b) % 3) * 0.06);
      reedInst.setColorAt(idx, _color);
    }
  }
  reedInst.instanceMatrix.needsUpdate = true;
  if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
  reedInst.computeBoundingSphere();
  group.add(reedInst);

  // 2. Iconic Golden Gate–Style Suspension Bridge (International Orange) at x = 0, z = 18.5
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0, 18.5);

  const orangeSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0xc83726,
    roughness: 0.42,
    metalness: 0.28,
    clearcoat: 0.28,
    clearcoatRoughness: 0.35,
  });
  const orangeCableMat = new THREE.MeshPhysicalMaterial({
    color: 0xb82e20,
    roughness: 0.38,
    metalness: 0.38,
  });
  const darkOrangeTrimMat = new THREE.MeshStandardMaterial({
    color: 0x992319,
    roughness: 0.5,
    metalness: 0.32,
  });
  const concreteFenderMat = new THREE.MeshStandardMaterial({
    color: 0x8d837a,
    roughness: 0.84,
    metalness: 0.08,
  });
  const darkAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.86,
    metalness: 0.06,
  });
  const suspenderMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.88,
  });
  const laneMarkMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const archAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b0,
    emissive: 0xffb347,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const towerBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xfca5a5,
    emissive: 0xef4444,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });

  const deckY = 3.35;
  const deckHalfLen = 11.4;
  const deckLen = deckHalfLen * 2; // 22.8
  const deckW = 5.4;
  const trussSideX = 2.74;
  const towerZ = 4.4;
  const towerLegX = 2.98;
  const towerTopY = 13.55;
  const midSagY = 4.18;
  const anchorY = 1.65;

  // Exact parabolic main-cable & backstay height function
  const getCableY = (z: number): number => {
    const az = Math.abs(z);
    if (az <= towerZ) {
      const t = az / towerZ;
      return midSagY + (towerTopY - midSagY) * t * t;
    }
    // Side span catenary swooping smoothly from tower saddle down to bank anchorage
    const t = Math.min(1, (az - towerZ) / (deckHalfLen - towerZ));
    // Slight realistic sag below straight chord
    const linear = towerTopY + (anchorY - towerTopY) * t;
    return linear - Math.sin(t * Math.PI) * 1.15;
  };

  // 2A. Concrete Fender Islands & Twin Art Deco Stepped Towers (z = -4.4 and +4.4)
  [-towerZ, towerZ].forEach((tz) => {
    // Broad rounded-end concrete fender pad seated cleanly in riverbed
    const fenderBody = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.72, 1.8),
      concreteFenderMat,
    );
    fenderBody.position.set(0, 0.28, tz);
    fenderBody.receiveShadow = true;
    fenderBody.castShadow = true;
    bridgeGroup.add(fenderBody);

    [-3.6, 3.6].forEach((endX) => {
      const endCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.96, 0.72, 16),
        concreteFenderMat,
      );
      endCap.position.set(endX, 0.28, tz);
      endCap.castShadow = true;
      bridgeGroup.add(endCap);
    });

    // Stepped concrete pier pedestal beneath twin steel legs
    const pierStep = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.74, 1.32),
      concreteFenderMat,
    );
    pierStep.position.set(0, 0.96, tz);
    pierStep.castShadow = true;
    pierStep.receiveShadow = true;
    bridgeGroup.add(pierStep);

    // Twin stepped Art Deco vertical tower legs (4 vertical setbacks + side ribs)
    const tierSpecs: { y0: number; y1: number; w: number; d: number }[] = [
      { y0: 1.32, y1: 3.35, w: 0.92, d: 1.1 },
      { y0: 3.35, y1: 6.45, w: 0.8, d: 0.96 },
      { y0: 6.45, y1: 9.55, w: 0.68, d: 0.82 },
      { y0: 9.55, y1: towerTopY, w: 0.56, d: 0.68 },
    ];
    [-towerLegX, towerLegX].forEach((lx) => {
      tierSpecs.forEach(({ y0, y1, w, d }) => {
        const h = y1 - y0;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), orangeSteelMat);
        seg.position.set(lx, y0 + h * 0.5, tz);
        seg.castShadow = true;
        seg.receiveShadow = true;
        bridgeGroup.add(seg);

        // Recessed darker Art Deco vertical flute ribs on outer leg edge
        const outerSign = Math.sign(lx);
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, h * 0.94, d * 0.42),
          darkOrangeTrimMat,
        );
        rib.position.set(lx + outerSign * (w * 0.48), y0 + h * 0.5, tz);
        bridgeGroup.add(rib);
      });

      // Ornate cable saddle casting cap + aviation warning beacon
      const saddle = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.34, 0.94),
        darkOrangeTrimMat,
      );
      saddle.position.set(lx, towerTopY + 0.08, tz);
      bridgeGroup.add(saddle);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), towerBeaconMat);
      beacon.position.set(lx, towerTopY + 0.42, tz);
      bridgeGroup.add(beacon);
    });

    // Iconic UNDER-DECK Double X-Bracing (between pier pedestal y=1.32 and deck y=3.20)
    const spanX = towerLegX * 2 - 0.5;
    const midY = 2.24;
    const braceLen = Math.hypot(spanX, 1.56);
    const braceAng = Math.atan2(1.56, spanX);
    [-1, 1].forEach((sign) => {
      const diag = new THREE.Mesh(
        new THREE.BoxGeometry(braceLen, 0.24, 0.36),
        orangeSteelMat,
      );
      diag.position.set(0, midY, tz);
      diag.rotation.z = sign * braceAng;
      diag.castShadow = true;
      bridgeGroup.add(diag);
    });
    const underMidBar = new THREE.Mesh(
      new THREE.BoxGeometry(spanX, 0.2, 0.4),
      darkOrangeTrimMat,
    );
    underMidBar.position.set(0, midY, tz);
    bridgeGroup.add(underMidBar);

    // 3 Iconic Horizontal Art Deco Portal Struts above roadway (forming 4 stacked windows!)
    const strutSpecs = [
      { y: 6.38, h: 0.72, d: 0.68 },
      { y: 9.48, h: 0.66, d: 0.6 },
      { y: 12.62, h: 0.74, d: 0.54 },
    ];
    strutSpecs.forEach(({ y, h, d }) => {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(towerLegX * 2 - 0.1, h, d),
        orangeSteelMat,
      );
      strut.position.set(0, y, tz);
      strut.castShadow = true;
      bridgeGroup.add(strut);

      // Subtle stepped Art Deco relief cornice strip on top & bottom of each strut
      const topTrim = new THREE.Mesh(
        new THREE.BoxGeometry(towerLegX * 2 - 0.2, 0.1, d + 0.12),
        darkOrangeTrimMat,
      );
      topTrim.position.set(0, y + h * 0.48, tz);
      bridgeGroup.add(topTrim);

      // Warm subtle architectural uplight band inside portal
      const portalGlow = new THREE.Mesh(
        new THREE.BoxGeometry(towerLegX * 2 - 1.15, 0.06, d + 0.08),
        archAccentMat,
      );
      portalGlow.position.set(0, y - h * 0.48, tz);
      bridgeGroup.add(portalGlow);
    });
  });

  // 2B. Main Roadway Deck, Sidewalks, Center Lane Dashes & Under-Deck Warren Truss Girder
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.2, deckLen), darkAsphaltMat);
  deckSlab.position.y = deckY + 0.04;
  deckSlab.receiveShadow = true;
  deckSlab.castShadow = true;
  bridgeGroup.add(deckSlab);

  // Subtle dashed center lane line
  const dashGeo = new THREE.PlaneGeometry(0.12, 1.05);
  dashGeo.rotateX(-Math.PI / 2);
  const dashCount = 12;
  const dashInst = new THREE.InstancedMesh(dashGeo, laneMarkMat, dashCount);
  for (let i = 0; i < dashCount; i++) {
    const z = -10.2 + i * 1.85;
    _dummy.position.set(0, deckY + 0.155, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    dashInst.setMatrixAt(i, _dummy.matrix);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  bridgeGroup.add(dashInst);

  // Stiffening Truss Chords & Open Diagonal Warren Truss Lattice on BOTH sides
  const trussBotY = deckY - 0.56;
  const trussTopY = deckY + 0.16;
  const trussH = trussTopY - trussBotY;
  const bayLen = 1.2;
  const bayCount = Math.floor(deckLen / bayLen); // 19 bays
  const diagLen = Math.hypot(bayLen, trussH);
  const diagAng = Math.atan2(trussH, bayLen);

  const diagGeo = new THREE.BoxGeometry(0.08, 0.08, diagLen);
  const diagInst = new THREE.InstancedMesh(diagGeo, orangeSteelMat, bayCount * 2);
  const postGeo = new THREE.BoxGeometry(0.08, trussH, 0.08);
  const postInst = new THREE.InstancedMesh(postGeo, darkOrangeTrimMat, (bayCount + 1) * 2);

  let dIdx = 0;
  let pIdx = 0;
  [-trussSideX, trussSideX].forEach((sx) => {
    const topChord = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.14, deckLen),
      orangeSteelMat,
    );
    topChord.position.set(sx, trussTopY, 0);
    topChord.castShadow = true;
    const botChord = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.14, deckLen),
      orangeSteelMat,
    );
    botChord.position.set(sx, trussBotY, 0);
    botChord.castShadow = true;
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, deckLen),
      orangeSteelMat,
    );
    rail.position.set(sx, trussTopY + 0.34, 0);
    bridgeGroup.add(topChord, botChord, rail);

    for (let i = 0; i <= bayCount; i++) {
      const z = -deckHalfLen + i * bayLen;
      _dummy.position.set(sx, (trussTopY + trussBotY) * 0.5, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, _dummy.matrix);

      if (i < bayCount) {
        const zMid = z + bayLen * 0.5;
        _dummy.position.set(sx, (trussTopY + trussBotY) * 0.5, zMid);
        _dummy.rotation.set(i % 2 === 0 ? diagAng : -diagAng, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        diagInst.setMatrixAt(dIdx++, _dummy.matrix);
      }
    }
  });
  diagInst.instanceMatrix.needsUpdate = true;
  postInst.instanceMatrix.needsUpdate = true;
  diagInst.computeBoundingSphere();
  postInst.computeBoundingSphere();
  bridgeGroup.add(diagInst, postInst);

  // Under-deck transverse floor beams
  const crossGeo = new THREE.BoxGeometry(deckW + 0.18, 0.14, 0.14);
  const crossInst = new THREE.InstancedMesh(crossGeo, darkOrangeTrimMat, 10);
  for (let i = 0; i < 10; i++) {
    const z = -9.9 + i * 2.2;
    _dummy.position.set(0, trussBotY + 0.02, z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    crossInst.setMatrixAt(i, _dummy.matrix);
  }
  crossInst.instanceMatrix.needsUpdate = true;
  crossInst.computeBoundingSphere();
  bridgeGroup.add(crossInst);

  // 2C. Sweeping Main Suspension Cables & Dense Vertical Suspender Ropes
  const cablePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const z = -deckHalfLen + (i / 60) * deckLen;
    cablePoints.push(new THREE.Vector3(0, getCableY(z), z));
  }
  const mainCableCurve = new THREE.CatmullRomCurve3(cablePoints);
  const mainCableGeo = new THREE.TubeGeometry(mainCableCurve, 64, 0.13, 10, false);

  const hangerZs: number[] = [];
  for (let z = -10.4; z <= 10.41; z += 0.8) {
    if (Math.abs(Math.abs(z) - towerZ) < 0.45) continue;
    hangerZs.push(z);
  }
  const hangerGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.0, 5);
  const clampGeo = new THREE.SphereGeometry(0.16, 6, 6);
  const hangerInst = new THREE.InstancedMesh(hangerGeo, suspenderMat, hangerZs.length * 2);
  const clampInst = new THREE.InstancedMesh(clampGeo, orangeSteelMat, hangerZs.length * 2);

  let hIdx = 0;
  [-towerLegX, towerLegX].forEach((sideX) => {
    const cableMesh = new THREE.Mesh(mainCableGeo, orangeCableMat);
    cableMesh.position.x = sideX;
    cableMesh.castShadow = true;
    bridgeGroup.add(cableMesh);

    const anchorX = Math.sign(sideX) * trussSideX;
    hangerZs.forEach((hz) => {
      const cy = getCableY(hz);
      const len = Math.max(0.2, cy - trussTopY);
      _dummy.position.set(anchorX, trussTopY + len * 0.5, hz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, len, 1);
      _dummy.updateMatrix();
      hangerInst.setMatrixAt(hIdx, _dummy.matrix);

      _dummy.position.set(sideX, cy, hz);
      _dummy.scale.setScalar(0.95);
      _dummy.updateMatrix();
      clampInst.setMatrixAt(hIdx, _dummy.matrix);
      hIdx++;
    });
  });
  hangerInst.instanceMatrix.needsUpdate = true;
  clampInst.instanceMatrix.needsUpdate = true;
  hangerInst.computeBoundingSphere();
  clampInst.computeBoundingSphere();
  bridgeGroup.add(hangerInst, clampInst);

  // 2D. Warm Golden Deck Streetlamps along BOTH sides
  const lampPoleGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.92, 6);
  const lampBulbGeo = new THREE.SphereGeometry(0.085, 8, 8);
  const lampZs = [-9.6, -6.8, -2.6, 0, 2.6, 6.8, 9.6];
  const poleInst = new THREE.InstancedMesh(lampPoleGeo, darkOrangeTrimMat, lampZs.length * 2);
  const bulbInst = new THREE.InstancedMesh(lampBulbGeo, archAccentMat, lampZs.length * 2);
  let lIdx = 0;
  [-2.58, 2.58].forEach((lx) => {
    lampZs.forEach((lz) => {
      _dummy.position.set(lx, trussTopY + 0.46, lz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      poleInst.setMatrixAt(lIdx, _dummy.matrix);

      _dummy.position.set(lx, trussTopY + 0.96, lz);
      _dummy.updateMatrix();
      bulbInst.setMatrixAt(lIdx, _dummy.matrix);
      lIdx++;
    });
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  bridgeGroup.add(poleInst, bulbInst);

  // 2E. Stepped Concrete Bank Anchorages & Smooth Sloped Approach Ramps
  [-1, 1].forEach((side) => {
    const az = side * (deckHalfLen + 0.7);
    const anchorBlock = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.2, 1.8),
      concreteFenderMat,
    );
    anchorBlock.position.set(0, 1.6, az);
    anchorBlock.castShadow = true;
    anchorBlock.receiveShadow = true;
    bridgeGroup.add(anchorBlock);

    // Dual orange cable housing pylons atop anchorage
    [-towerLegX, towerLegX].forEach((px) => {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.35, 1.15),
        orangeSteelMat,
      );
      cap.position.set(px, 2.15, side * deckHalfLen);
      bridgeGroup.add(cap);
    });

    // Smooth asphalt approach ramp connecting bridge roadway cleanly to ground plaza
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0.05);
    rampShape.lineTo(4.2, 0.05);
    rampShape.lineTo(0, deckY + 0.14);
    rampShape.closePath();
    const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: deckW,
      bevelEnabled: false,
    });
    rampGeo.translate(0, 0, -deckW * 0.5);
    const rampMesh = new THREE.Mesh(rampGeo, darkAsphaltMat);
    rampMesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    rampMesh.position.set(0, 0, side * (deckHalfLen + 0.8));
    rampMesh.receiveShadow = true;
    bridgeGroup.add(rampMesh);
  });

  group.add(bridgeGroup);

  // 3. Multi-Cluster Organic Riverbank Willows (3 overlapping canopy lobes per tree via InstancedMesh)
  const treeCount = 26;
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.21, 1.5, 8);
  trunkGeo.translate(0, 0.75, 0);
  const lobeGeo = new THREE.IcosahedronGeometry(0.85, 1);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x422006, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x0f766e,
    emissiveIntensity: 0.26,
    roughness: 0.65,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownInst = new THREE.InstancedMesh(lobeGeo, crownMat, treeCount * 3);
  trunkInst.castShadow = true;
  crownInst.castShadow = true;

  for (let i = 0; i < treeCount; i++) {
    const t = i / (treeCount - 1);
    let x = -46 + t * 92;
    if (Math.abs(x) < 5.4) x = x < 0 ? -6.2 : 6.2;
    const rz = riverCenterZ(x);
    const bankSide = i % 2 === 0 ? -(riverHalfWidth(x) + 2.5) : riverHalfWidth(x) + 2.5;
    const z = rz + bankSide + ((i % 3) - 1) * 0.6;
    const s = 0.85 + ((i * 37) % 30) / 100;

    _dummy.position.set(x, 0.05, z);
    _dummy.rotation.set(0, i * 1.1, 0);
    _dummy.scale.setScalar(s);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(i, _dummy.matrix);

    const lobeOffsets: [number, number, number, number][] = [
      [0, 2.15, 0, 1.0],
      [-0.45, 1.82, 0.32, 0.72],
      [0.42, 1.88, -0.28, 0.76],
    ];
    lobeOffsets.forEach(([ox, oy, oz, ls], lIdx) => {
      _dummy.position.set(x + ox * s, oy * s + 0.05, z + oz * s);
      _dummy.rotation.set(lIdx * 0.5, i + lIdx, 0);
      _dummy.scale.setScalar(s * ls);
      _dummy.updateMatrix();
      const idx = i * 3 + lIdx;
      crownInst.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.41 + (i % 5) * 0.02, 0.58, 0.36 + (lIdx % 3) * 0.06);
      crownInst.setColorAt(idx, _color);
    });
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst);
  group.add(crownInst);

  const hitTarget = createHitBox(14, 15, 28, 'river-bridge');
  hitTarget.position.set(0, 6.2, 18.5);
  group.add(hitTarget);

  let auroraPulse = false;

  return {
    id: 'river-bridge',
    group,
    hitTarget,
    triggerAction: () => {
      auroraPulse = !auroraPulse;
      soundFX.playPinChime(auroraPulse ? 1.25 : 0.9);
    },
    update: (_dt, elapsed) => {
      updateRiver(elapsed);
      wakeUniforms.uTime.value = elapsed;
      if (auroraPulse) {
        archAccentMat.emissive.setHSL((elapsed * 0.16) % 1, 0.85, 0.56);
        archAccentMat.emissiveIntensity = 1.9;
      } else {
        archAccentMat.emissive.setHex(0xffb347);
        archAccentMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 2.0) * 0.25;
      }
      towerBeaconMat.emissiveIntensity = Math.sin(elapsed * 2.4) > 0.65 ? 2.6 : 0.35;
      crownMat.emissiveIntensity = 0.24 + Math.sin(elapsed * 1.6) * 0.08;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/**
 * 9. Богд Ханы Гэрлэн Буга ба Ойн Жим (Sculpted 3D Bogd Khan Maral Stags & Pine Sanctuary)
 * Full 3D anatomical stags (LatheGeometry torso, sculpted haunches/chest, articulated neck/head/ears/tail/knees/hooves)
 * with branching TubeGeometry antlers on every stag, forest moss & granite boulders, and 4 organic behaviors:
 * Walking, Grazing grass, Alert scanning, and Spirited Leaping.
 */
export function createGlowingDeerTrail(): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'deer-trail';

  const timberMaps = createTimberPBRMaps(4, '#703d22', 8, 1);
  const bronzeMaps = createBrushedBronzeMaps(4);

  const trailCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(24.5, 0.85, 31.5),
      new THREE.Vector3(31.5, 1.35, 28.5),
      new THREE.Vector3(38.5, 1.6, 33.5),
      new THREE.Vector3(35.5, 1.25, 41.0),
      new THREE.Vector3(25.5, 0.95, 39.0),
    ],
    true,
  );

  // 0. Natural Forest Meadow Floor Mound, Moss Carpet & Granite Outcrops (kept strictly south of river)
  const meadowGeo = new THREE.CircleGeometry(10.6, 36);
  meadowGeo.rotateX(-Math.PI / 2);
  const meadowPos = meadowGeo.attributes.position;
  const meadowColors = new Float32Array(meadowPos.count * 3);
  for (let i = 0; i < meadowPos.count; i++) {
    const lx = meadowPos.getX(i);
    const lz = meadowPos.getZ(i);
    const r = Math.hypot(lx, lz);
    const edgeFade = THREE.MathUtils.clamp(1 - r / 10.6, 0, 1);
    const h = Math.pow(edgeFade, 0.7) * 0.14 + Math.sin(lx * 0.45) * Math.cos(lz * 0.45) * 0.04 * edgeFade;
    meadowPos.setY(i, 0.02 + Math.max(0, h));

    const mossMix = edgeFade * (0.75 + Math.sin(lx * 0.8 + lz * 0.6) * 0.2);
    _color.setRGB(
      THREE.MathUtils.lerp(0.14, 0.19, mossMix),
      THREE.MathUtils.lerp(0.18, 0.31, mossMix),
      THREE.MathUtils.lerp(0.22, 0.18, mossMix),
    );
    meadowColors[i * 3] = _color.r;
    meadowColors[i * 3 + 1] = _color.g;
    meadowColors[i * 3 + 2] = _color.b;
  }
  meadowGeo.setAttribute('color', new THREE.BufferAttribute(meadowColors, 3));
  meadowGeo.computeVertexNormals();
  const meadowMesh = new THREE.Mesh(
    meadowGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  meadowMesh.position.set(31.5, 0, 35.4);
  meadowMesh.receiveShadow = true;
  group.add(meadowMesh);

  // Wild Meadow Grass Tufts & Granite Forest Boulders (`InstancedMesh`)
  const tuftGeo = new THREE.ConeGeometry(0.05, 0.46, 4);
  tuftGeo.translate(0, 0.23, 0);
  const tuftInst = new THREE.InstancedMesh(
    tuftGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    180,
  );
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 14.0;
    const rad = 1.5 + ((i * 37) % 100) * 0.082;
    const gx = 31.5 + Math.cos(a) * rad;
    const gz = Math.max(25.2, 35.4 + Math.sin(a) * rad);
    _dummy.position.set(gx, 0.08, gz);
    _dummy.rotation.set(((i % 5) - 2) * 0.12, i * 0.9, ((i % 3) - 1) * 0.14);
    _dummy.scale.setScalar(0.75 + (i % 4) * 0.18);
    _dummy.updateMatrix();
    tuftInst.setMatrixAt(i, _dummy.matrix);
    _color.setHSL(0.26 + (i % 4) * 0.025, 0.45, 0.28 + (i % 5) * 0.04);
    tuftInst.setColorAt(i, _color);
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  tuftInst.computeBoundingSphere();
  group.add(tuftInst);

  const forestRockGeo = new THREE.DodecahedronGeometry(0.65, 1);
  const forestRockInst = new THREE.InstancedMesh(
    forestRockGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.06 }),
    14,
  );
  forestRockInst.castShadow = true;
  forestRockInst.receiveShadow = true;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3;
    const rad = 8.4 + (i % 3) * 1.1;
    const rx = 31.5 + Math.cos(a) * rad;
    const rz = Math.max(25.2, 35.4 + Math.sin(a) * rad);
    _dummy.position.set(rx, 0.18, rz);
    _dummy.rotation.set(i * 0.5, i * 1.2, i * 0.3);
    _dummy.scale.set(1.1 + (i % 3) * 0.35, 0.58 + (i % 2) * 0.24, 0.9 + (i % 4) * 0.2);
    _dummy.updateMatrix();
    forestRockInst.setMatrixAt(i, _dummy.matrix);
    const g = 0.22 + (i % 4) * 0.05;
    _color.setRGB(g, g + 0.02, g + 0.03);
    forestRockInst.setColorAt(i, _color);
  }
  forestRockInst.instanceMatrix.needsUpdate = true;
  if (forestRockInst.instanceColor) forestRockInst.instanceColor.needsUpdate = true;
  forestRockInst.computeBoundingSphere();
  group.add(forestRockInst);

  // 1. Timber Boardwalk Deck + Steel Cable Handrails
  const walkwayMat = new THREE.MeshStandardMaterial({
    map: timberMaps.map,
    normalMap: timberMaps.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.78,
    metalness: 0.05,
  });
  const cableRailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.85,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
  });

  const trailGeo = new THREE.TubeGeometry(trailCurve, 72, 0.56, 8, true);
  trailGeo.scale(1, 0.22, 1);
  const trailMesh = new THREE.Mesh(trailGeo, walkwayMat);
  trailMesh.receiveShadow = true;
  trailMesh.castShadow = true;
  group.add(trailMesh);

  // Handrail cable hovering above boardwalk
  const railPts = trailCurve.getPoints(32).map((p) => new THREE.Vector3(p.x, p.y + 0.58, p.z));
  const railCurve = new THREE.CatmullRomCurve3(railPts, true);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 64, 0.025, 5, true), cableRailMat));

  const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.9, 6);
  for (let i = 0; i < 18; i++) {
    trailCurve.getPointAt(i / 18, _vecA);
    const post = new THREE.Mesh(postGeo, walkwayMat);
    post.position.set(_vecA.x, _vecA.y * 0.5 + 0.25, _vecA.z);
    group.add(post);

    if (i % 3 === 0) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), lanternMat);
      bollard.position.set(_vecA.x, _vecA.y + 0.65, _vecA.z);
      group.add(bollard);
    }
  }

  // 2. Multi-Tier Siberian Pines via InstancedMesh (arc arranged strictly south of the river)
  const pineCount = 24;
  const pineTrunkGeo = new THREE.CylinderGeometry(0.09, 0.17, 1.35, 7);
  pineTrunkGeo.translate(0, 0.675, 0);
  const tierGeo = new THREE.ConeGeometry(0.85, 1.45, 8);

  const pineTrunkInst = new THREE.InstancedMesh(
    pineTrunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x3b220a, roughness: 0.92 }),
    pineCount,
  );
  const pineTierInst = new THREE.InstancedMesh(
    tierGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }),
    pineCount * 3,
  );
  pineTierInst.castShadow = true;

  for (let i = 0; i < pineCount; i++) {
    // Wrap pines around East, South, and West rim (-0.18*PI to 1.18*PI) so zero trees enter Tuul River
    const angle = -0.16 * Math.PI + (i / (pineCount - 1)) * 1.32 * Math.PI;
    const rad = 10.6 + (i % 4) * 1.9;
    const px = 31.5 + Math.cos(angle) * rad;
    const pz = Math.max(25.2, 35.4 + Math.sin(angle) * rad);
    const s = 0.86 + ((i * 23) % 28) / 100;

    _dummy.position.set(px, 0, pz);
    _dummy.rotation.set(0, angle, 0);
    _dummy.scale.setScalar(s);
    _dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(i, _dummy.matrix);

    for (let tier = 0; tier < 3; tier++) {
      _dummy.position.set(px, (1.35 + tier * 0.85) * s, pz);
      _dummy.rotation.set(0, angle + tier * 0.4, 0);
      _dummy.scale.setScalar(s * (1.0 - tier * 0.24));
      _dummy.updateMatrix();
      const idx = i * 3 + tier;
      pineTierInst.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.37 + (i % 3) * 0.02, 0.42, 0.2 + tier * 0.03);
      pineTierInst.setColorAt(idx, _color);
    }
  }
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineTierInst.instanceMatrix.needsUpdate = true;
  if (pineTierInst.instanceColor) pineTierInst.instanceColor.needsUpdate = true;
  pineTrunkInst.computeBoundingSphere();
  pineTierInst.computeBoundingSphere();
  group.add(pineTrunkInst);
  group.add(pineTierInst);

  // 3. Sculpted 3D Anatomical Bogd Khan Maral Stags (Full 3D Lathe/Sphere volumes, zero paper-flat extrusion!)
  const creamFurMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4ead7,
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.6,
    sheenColor: new THREE.Color(0xfffbeb),
  });
  const maneFurMat = new THREE.MeshStandardMaterial({
    color: 0x452b1a,
    roughness: 0.88,
    metalness: 0.02,
  });
  const hoofNoseMat = new THREE.MeshStandardMaterial({
    color: 0x171412,
    roughness: 0.28,
    metalness: 0.18,
  });
  const antlerMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xe6c896,
    emissive: 0xd97706,
    emissiveIntensity: 0.38,
    roughness: 0.26,
    metalness: 0.48,
    clearcoat: 0.4,
  });

  // Sculpted 3D Organic Torso via LatheGeometry (broad chest -> slim waist -> rounded hindquarter)
  const torsoLathePts = [
    new THREE.Vector2(0.0, -0.66),
    new THREE.Vector2(0.16, -0.61),
    new THREE.Vector2(0.25, -0.42),
    new THREE.Vector2(0.22, -0.14),
    new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.28, 0.4),
    new THREE.Vector2(0.21, 0.56),
    new THREE.Vector2(0.0, 0.62),
  ];
  const torso3DGeo = new THREE.LatheGeometry(torsoLathePts, 18);
  torso3DGeo.rotateX(Math.PI / 2); // +Z forward!
  torso3DGeo.scale(0.84, 1.06, 1.0);

  // Sculpted 3D Tapered Muscular Neck (LatheGeometry rising from chest to cranium)
  const neckPts = [
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.15, 0.2),
    new THREE.Vector2(0.125, 0.42),
    new THREE.Vector2(0.105, 0.62),
  ];
  const neckGeo = new THREE.LatheGeometry(neckPts, 14);
  neckGeo.scale(0.86, 1.0, 1.08);

  // Articulated 2-Segment Leg Geometries (upper muscular thigh + slender lower cannon bone + cloven hoof)
  const upperLegGeo = new THREE.CylinderGeometry(0.078, 0.044, 0.42, 10);
  upperLegGeo.translate(0, -0.21, 0);
  const lowerLegGeo = new THREE.CylinderGeometry(0.036, 0.026, 0.4, 10);
  lowerLegGeo.translate(0, -0.2, 0);
  const hoofGeo = new THREE.CylinderGeometry(0.032, 0.046, 0.075, 8);
  hoofGeo.translate(0, -0.037, 0);

  // Sweeping Multi-Tine Royal Stag Antler Rack (Main Beam + Brow + Bez + Trez + Crown Fork!)
  const makeTube = (pts: THREE.Vector3[], r: number) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, r, 6, false);

  const antlerMainGeo = makeTube(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.1, 0.18, 0.02),
      new THREE.Vector3(0.24, 0.38, -0.14),
      new THREE.Vector3(0.32, 0.58, -0.34),
      new THREE.Vector3(0.26, 0.78, -0.26),
    ],
    0.022,
  );
  const browTineGeo = makeTube(
    [
      new THREE.Vector3(0.06, 0.1, 0.01),
      new THREE.Vector3(0.1, 0.16, 0.18),
      new THREE.Vector3(0.08, 0.28, 0.28),
    ],
    0.015,
  );
  const midTineGeo = makeTube(
    [
      new THREE.Vector3(0.22, 0.36, -0.12),
      new THREE.Vector3(0.28, 0.48, 0.04),
      new THREE.Vector3(0.24, 0.62, 0.14),
    ],
    0.015,
  );
  const crownTineGeo = makeTube(
    [
      new THREE.Vector3(0.31, 0.56, -0.32),
      new THREE.Vector3(0.42, 0.72, -0.38),
      new THREE.Vector3(0.44, 0.85, -0.28),
    ],
    0.013,
  );

  // Ear leaf geometry
  const earGeo = new THREE.ConeGeometry(0.065, 0.22, 6);
  earGeo.scale(0.55, 1, 0.85);
  earGeo.translate(0, 0.11, 0);

  type DeerBehavior = 'walk' | 'graze' | 'look' | 'leap';

  interface ArticulatedLeg {
    hip: THREE.Group;
    knee: THREE.Group;
  }

  interface SpiritDeer {
    root: THREE.Group;
    bodyPivot: THREE.Group;
    neckPivot: THREE.Group;
    headPivot: THREE.Group;
    earL: THREE.Mesh;
    earR: THREE.Mesh;
    tailPivot: THREE.Group;
    legs: ArticulatedLeg[];
    curvePos: number;
    baseSpeed: number;
    scale: number;
    behavior: DeerBehavior;
    stateTimer: number;
    phaseOffset: number;
    lookTargetYaw: number;
  }

  const deerWalkCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(25.2, 0.08, 33.6),
      new THREE.Vector3(31.2, 0.12, 29.8),
      new THREE.Vector3(36.8, 0.14, 34.4),
      new THREE.Vector3(33.5, 0.12, 39.2),
      new THREE.Vector3(27.2, 0.1, 38.2),
    ],
    true,
  );

  // 4 Distinct Coat Colors (Warm Siberian Maral Russet -> Golden Fawn -> Noble Silver-Cream Spirit -> Amber Chestnut)
  const coatPalette = [0xa8683a, 0xc79258, 0xdad0be, 0x9c5b34];
  const deers: SpiritDeer[] = [];

  for (let d = 0; d < 4; d++) {
    const coatMat = new THREE.MeshPhysicalMaterial({
      color: coatPalette[d],
      emissive: d === 2 ? 0x38bdf8 : 0x78350f,
      emissiveIntensity: d === 2 ? 0.22 : 0.08,
      roughness: 0.56,
      metalness: 0.04,
      sheen: 0.8,
      sheenColor: new THREE.Color(0xfef3c7),
      clearcoat: 0.18,
    });

    const deerRoot = new THREE.Group();
    const scale = d === 0 ? 1.24 : d === 2 ? 1.12 : 0.98 + d * 0.04;
    deerRoot.scale.setScalar(scale);

    // Body Center at y = 0.88 (so 0.42 + 0.4 + 0.06 legs rest flush at y = 0.0!)
    const bodyPivot = new THREE.Group();
    bodyPivot.position.set(0, 0.88, 0);
    deerRoot.add(bodyPivot);

    // 3D Sculpted Barrel Torso
    const torsoMesh = new THREE.Mesh(torso3DGeo, coatMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    bodyPivot.add(torsoMesh);

    // Muscular Rounded Shoulders & Hindquarters
    [-0.12, 0.12].forEach((sx) => {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coatMat);
      shoulder.scale.set(0.75, 1.12, 1.08);
      shoulder.position.set(sx, -0.04, 0.36);
      shoulder.castShadow = true;
      bodyPivot.add(shoulder);

      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), coatMat);
      haunch.scale.set(0.78, 1.18, 1.15);
      haunch.position.set(sx, -0.02, -0.38);
      haunch.castShadow = true;
      bodyPivot.add(haunch);
    });

    // Pale Cream Belly Undercoat & White Rump Patch
    const bellyPatch = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), creamFurMat);
    bellyPatch.scale.set(0.72, 0.62, 1.9);
    bellyPatch.position.set(0, -0.12, 0.02);
    bodyPivot.add(bellyPatch);

    const rumpPatch = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), creamFurMat);
    rumpPatch.scale.set(0.95, 1.0, 0.55);
    rumpPatch.position.set(0, 0.04, -0.58);
    bodyPivot.add(rumpPatch);

    // Articulated Tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.12, -0.62);
    const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 6), creamFurMat);
    tailMesh.rotation.x = -Math.PI * 0.72;
    tailMesh.position.set(0, -0.07, -0.06);
    tailPivot.add(tailMesh);
    bodyPivot.add(tailPivot);

    // Articulated Muscular Neck + Shaggy Maral Chest Mane
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.1, 0.44);
    neckPivot.rotation.x = 0.26; // Natural proud forward slope
    bodyPivot.add(neckPivot);

    const neckMesh = new THREE.Mesh(neckGeo, coatMat);
    neckMesh.castShadow = true;
    neckPivot.add(neckMesh);

    const maneMesh = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.54, 8), maneFurMat);
    maneMesh.scale.set(0.72, 1, 0.95);
    maneMesh.position.set(0, 0.22, 0.1);
    maneMesh.rotation.x = Math.PI - 0.15;
    neckPivot.add(maneMesh);

    // Articulated Sculpted Head (Cranium, Tapered Muzzle, Obsidian Nose, Eyes, Ears, & Antlers!)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.58, 0.02);
    headPivot.rotation.x = -0.22; // Counter-tilt so head sits level
    neckPivot.add(headPivot);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), coatMat);
    cranium.scale.set(0.84, 0.88, 1.15);
    cranium.castShadow = true;
    headPivot.add(cranium);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.088, 0.25, 10), coatMat);
    muzzle.rotation.x = Math.PI * 0.56;
    muzzle.position.set(0, -0.04, 0.16);
    muzzle.castShadow = true;
    headPivot.add(muzzle);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.05, 0.18), creamFurMat);
    jaw.position.set(0, -0.08, 0.12);
    jaw.rotation.x = 0.12;
    headPivot.add(jaw);

    const nosePad = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), hoofNoseMat);
    nosePad.scale.set(1.1, 0.85, 0.9);
    nosePad.position.set(0, -0.055, 0.285);
    headPivot.add(nosePad);

    // Glossy Dark Eyes + Mobile Sculpted Ears
    const eyeGeo = new THREE.SphereGeometry(0.024, 8, 8);
    const earL = new THREE.Mesh(earGeo, coatMat);
    earL.position.set(-0.095, 0.07, -0.04);
    earL.rotation.set(-0.28, 0.22, 0.58);
    headPivot.add(earL);

    const earR = new THREE.Mesh(earGeo, coatMat);
    earR.position.set(0.095, 0.07, -0.04);
    earR.rotation.set(-0.28, -0.22, -0.58);
    headPivot.add(earR);

    [-0.086, 0.086].forEach((ex) => {
      const eye = new THREE.Mesh(eyeGeo, hoofNoseMat);
      eye.position.set(ex, 0.025, 0.085);
      headPivot.add(eye);
    });

    // EVERY SINGLE DEER wears proud branching 3D antlers! (Leader gets royal 4-tine rack, others 3-tine racks)
    const antlerScale = d === 0 ? 1.15 : d === 2 ? 1.02 : 0.86;
    ([-1, 1] as const).forEach((side) => {
      const antlerGroup = new THREE.Group();
      antlerGroup.position.set(side * 0.058, 0.1, -0.02);
      antlerGroup.scale.set(side * antlerScale, antlerScale, antlerScale);

      antlerGroup.add(new THREE.Mesh(antlerMainGeo, antlerMat));
      antlerGroup.add(new THREE.Mesh(browTineGeo, antlerMat));
      antlerGroup.add(new THREE.Mesh(midTineGeo, antlerMat));
      if (d === 0 || d === 2) {
        antlerGroup.add(new THREE.Mesh(crownTineGeo, antlerMat));
      }
      headPivot.add(antlerGroup);
    });

    // 4 Articulated 2-Segment Legs with Knees/Hocks & Cloven Hooves
    const legSpecs: [number, number, boolean][] = [
      [-0.14, 0.36, true],
      [0.14, 0.36, true],
      [-0.14, -0.38, false],
      [0.14, -0.38, false],
    ];
    const legs: ArticulatedLeg[] = legSpecs.map(([lx, lz]) => {
      const hip = new THREE.Group();
      hip.position.set(lx, -0.08, lz);
      bodyPivot.add(hip);

      const upperMesh = new THREE.Mesh(upperLegGeo, coatMat);
      upperMesh.castShadow = true;
      hip.add(upperMesh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.4, 0);
      hip.add(knee);

      const lowerMesh = new THREE.Mesh(lowerLegGeo, coatMat);
      lowerMesh.castShadow = true;
      knee.add(lowerMesh);

      const hoofMesh = new THREE.Mesh(hoofGeo, hoofNoseMat);
      hoofMesh.position.set(0, -0.38, 0.012);
      knee.add(hoofMesh);

      return { hip, knee };
    });

    group.add(deerRoot);

    // Stagger initial behaviors so the herd looks alive from frame 1!
    const initialBehaviors: DeerBehavior[] = ['walk', 'graze', 'look', 'walk'];
    deers.push({
      root: deerRoot,
      bodyPivot,
      neckPivot,
      headPivot,
      earL,
      earR,
      tailPivot,
      legs,
      curvePos: (d * 0.24) % 1,
      baseSpeed: 0.036 + (d % 2) * 0.006,
      scale,
      behavior: initialBehaviors[d],
      stateTimer: 2.5 + d * 1.4,
      phaseOffset: d * 1.7,
      lookTargetYaw: d % 2 === 0 ? 0.42 : -0.42,
    });
  }

  const hitTarget = createHitBox(18, 6, 18, 'deer-trail');
  hitTarget.position.set(31.5, 2.5, 34.5);
  group.add(hitTarget);

  let sprintBoost = 0;

  return {
    id: 'deer-trail',
    group,
    hitTarget,
    triggerAction: () => {
      sprintBoost = 2.6;
      soundFX.playPinChime(1.45);
      // Rally the whole herd into a spirited leap & run!
      deers.forEach((d, idx) => {
        d.behavior = 'leap';
        d.stateTimer = 2.6 + idx * 0.25;
      });
    },
    update: (dt, elapsed) => {
      sprintBoost = THREE.MathUtils.damp(sprintBoost, 0, 1.1, dt);

      for (let i = 0; i < deers.length; i++) {
        const d = deers[i];
        d.stateTimer -= dt;

        // Cycle organically through distinct realistic deer behaviors
        if (d.stateTimer <= 0) {
          if (d.behavior === 'walk') {
            d.behavior = i % 2 === 0 ? 'graze' : 'look';
            d.stateTimer = d.behavior === 'graze' ? 3.8 + (i % 2) : 2.8;
            d.lookTargetYaw = Math.sin(elapsed + i * 2.1) >= 0 ? 0.48 : -0.48;
          } else if (d.behavior === 'graze') {
            d.behavior = 'look';
            d.stateTimer = 2.2;
            d.lookTargetYaw = -d.lookTargetYaw;
          } else if (d.behavior === 'look') {
            d.behavior = i === 0 || i === 2 ? 'leap' : 'walk';
            d.stateTimer = d.behavior === 'leap' ? 2.4 : 4.5;
          } else {
            // leap -> back to calm walk
            d.behavior = 'walk';
            d.stateTimer = 4.6 + i * 0.5;
          }
        }

        // Compute target locomotion speed & posture per behavior
        let moveSpeed = 0;
        let targetNeckPitch = 0.26;
        let targetNeckYaw = 0;
        let targetHeadPitch = -0.22;
        let targetBodyPitch = 0;
        let jumpOffsetY = 0;

        const tLocal = elapsed + d.phaseOffset;

        if (d.behavior === 'walk') {
          moveSpeed = d.baseSpeed * (1 + sprintBoost * 0.8);
          targetNeckPitch = 0.28 + Math.sin(tLocal * 3.8) * 0.05;
          targetHeadPitch = -0.22 - Math.sin(tLocal * 3.8) * 0.04;
        } else if (d.behavior === 'graze') {
          moveSpeed = 0;
          // Bow body & neck gracefully down so muzzle reaches meadow grass tufts
          const nibble = Math.sin(tLocal * 6.5) * 0.06;
          targetBodyPitch = 0.16;
          targetNeckPitch = 2.02 + nibble;
          targetNeckYaw = Math.sin(tLocal * 1.1) * 0.14;
          targetHeadPitch = -0.68 - nibble * 0.5;
        } else if (d.behavior === 'look') {
          moveSpeed = 0;
          targetNeckPitch = -0.08;
          targetNeckYaw = Math.sin(tLocal * 1.45) * 0.48;
          targetHeadPitch = -0.05;
        } else {
          // 'leap': Spirited bounding gallop!
          moveSpeed = d.baseSpeed * (2.35 + sprintBoost * 0.9);
          const leapWave = Math.sin(tLocal * 5.6);
          jumpOffsetY = Math.max(0, leapWave) * 0.42;
          targetBodyPitch = -Math.cos(tLocal * 5.6) * 0.22;
          targetNeckPitch = 0.16 - leapWave * 0.12;
          targetHeadPitch = -0.14;
        }

        // Advance along meadow loop and steer smoothly
        d.curvePos = (d.curvePos + dt * moveSpeed) % 1;
        deerWalkCurve.getPointAt(d.curvePos, _vecA);
        deerWalkCurve.getPointAt((d.curvePos + 0.02) % 1, _vecB);

        d.root.position.set(_vecA.x, _vecA.y + jumpOffsetY, _vecA.z);
        _vecB.y = d.root.position.y;
        // lookAt takes a world point; _vecB is in the module's own space.
        _lookWorld.copy(_vecB);
        if (d.root.parent) _lookWorld.applyMatrix4(d.root.parent.matrixWorld);
        d.root.lookAt(_lookWorld);

        // Smoothly damp neck, head, ears & tail postures
        d.bodyPivot.rotation.x = THREE.MathUtils.damp(d.bodyPivot.rotation.x, targetBodyPitch, 7, dt);
        d.neckPivot.rotation.x = THREE.MathUtils.damp(d.neckPivot.rotation.x, targetNeckPitch, 5.5, dt);
        d.neckPivot.rotation.y = THREE.MathUtils.damp(d.neckPivot.rotation.y, targetNeckYaw, 4.5, dt);
        d.headPivot.rotation.x = THREE.MathUtils.damp(d.headPivot.rotation.x, targetHeadPitch, 5.5, dt);

        // Expressive ear twitch & tail flick
        const earTwitch = Math.pow(Math.max(0, Math.sin(tLocal * 3.1)), 12) * 0.32;
        d.earL.rotation.z = 0.58 + earTwitch;
        d.earR.rotation.z = -0.58 - earTwitch * 0.7;
        d.tailPivot.rotation.x = Math.sin(tLocal * 4.4) * 0.18;

        // Articulated 2-Segment Leg & Knee Kinematics per Behavior
        if (d.behavior === 'walk') {
          const s = tLocal * 4.6;
          const phase = [0, Math.PI, Math.PI, 0];
          for (let l = 0; l < 4; l++) {
            const swing = Math.sin(s + phase[l]);
            const lift = Math.max(0, Math.cos(s + phase[l]));
            const isFront = l < 2;
            d.legs[l].hip.rotation.x = THREE.MathUtils.damp(
              d.legs[l].hip.rotation.x,
              swing * 0.36,
              9,
              dt,
            );
            // Front knees bend backward (+X), hind hocks flex forward (-X)
            d.legs[l].knee.rotation.x = THREE.MathUtils.damp(
              d.legs[l].knee.rotation.x,
              (isFront ? 0.52 : -0.45) * lift,
              9,
              dt,
            );
          }
        } else if (d.behavior === 'leap') {
          const gs = tLocal * 5.6;
          const frontReach = Math.sin(gs) * 0.65;
          const hindPush = -Math.sin(gs - 0.55) * 0.68;
          for (let l = 0; l < 4; l++) {
            const isFront = l < 2;
            const targetHip = (isFront ? frontReach : hindPush) + (l % 2 === 0 ? 0.08 : -0.08);
            const liftKnee = isFront
              ? Math.max(0, Math.sin(gs + 0.4)) * 0.92
              : Math.max(0, -Math.sin(gs - 0.3)) * 0.75;
            d.legs[l].hip.rotation.x = THREE.MathUtils.damp(d.legs[l].hip.rotation.x, targetHip, 11, dt);
            d.legs[l].knee.rotation.x = THREE.MathUtils.damp(
              d.legs[l].knee.rotation.x,
              isFront ? liftKnee : -liftKnee,
              11,
              dt,
            );
          }
        } else {
          // Standing balanced while grazing or looking alertly (slight natural stance widen)
          const stanceAngles = [-0.08, 0.06, 0.06, -0.05];
          for (let l = 0; l < 4; l++) {
            d.legs[l].hip.rotation.x = THREE.MathUtils.damp(
              d.legs[l].hip.rotation.x,
              d.behavior === 'graze' && l < 2 ? -0.14 + (l === 0 ? -0.08 : 0.08) : stanceAngles[l],
              6,
              dt,
            );
            d.legs[l].knee.rotation.x = THREE.MathUtils.damp(d.legs[l].knee.rotation.x, 0.04, 6, dt);
          }
        }
      }

      antlerMat.emissiveIntensity = 0.34 + sprintBoost * 0.65 + Math.sin(elapsed * 2.5) * 0.12;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
