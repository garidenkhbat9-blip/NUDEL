import { roundedLoop } from '../../../walk-path';
import * as THREE from 'three';
import { createArchitecturalGlassMaterial } from '../materials';
import {
  createBrushedBronzeMaps,
  createContactShadowTexture,
  createMechaArmorMaps,
} from '../textures';
import { soundFX } from '../audio';
import type { SceneModuleInstance } from '../../types/modules';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _localFoot = new THREE.Vector3();
const _footWorldLeft = new THREE.Vector3();
/** Studio: a point of the module's own space in world space (the module may sit anywhere on the map). */
const _lookWorld = new THREE.Vector3();
const _footWorldRight = new THREE.Vector3();
const _tmpStart = new THREE.Vector3();
const _tmpEnd = new THREE.Vector3();
const _quatTarget = new THREE.Quaternion();
const _forwardZ = new THREE.Vector3(0, 0, 1);
const _ufoDummy = new THREE.Object3D();
const _ufoColor = new THREE.Color();
const _ufoColorB = new THREE.Color();
const _ufoLevelQuat = new THREE.Quaternion();
const _ufoLaunchDir = new THREE.Vector3(0.32, 0.92, -0.22).normalize();
const _ufoLaunchQuat = new THREE.Quaternion().setFromUnitVectors(_forwardZ, _ufoLaunchDir);

interface DustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  active: boolean;
}

interface LegRig {
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
  anklePivot: THREE.Group;
  upperPistonPivot: THREE.Group;
  lowerPistonPivot: THREE.Group;
  upperPistonTarget: THREE.Object3D;
  lowerPistonTarget: THREE.Object3D;
}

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
 * Төмөр Баатар — Хотоор Алхагч Аварга Робот (Sovereign Guardian Titan)
 * Zero-skate 2-Bone Analytical IK bipedal locomotion: planted foot locks tightly to world coordinates (y = 0)
 * while the body advances smoothly; per-foot contact shadows weld each foot to the stone plaza.
 * Features swept dorsal stabilizer fins, ceremonial Mongolian warrior duulga helmet with sweeping scanner beam,
 * ornate gauntlet-held Aegis shield & plasma-runed greatsword, dynamic lookAt hydraulic pistons, and stone dust puffs.
 */
/** [Studio] Original patrol loop; createWalkingMecha takes another loop (≥ 3 points, y ignored). */
export const DEFAULT_MECHA_PATROL: [number, number, number][] = [
  [10, 0, 34.4], [16.6, 0, 36.6], [18.0, 0, 41.5], [16.0, 0, 46.8],
  [10, 0, 48.6], [3.8, 0, 46.6], [2.2, 0, 41.5], [4.0, 0, 36.4],
];

export function createWalkingMecha(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  patrolPoints: [number, number, number][] = DEFAULT_MECHA_PATROL,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'walking-mecha';

  const armorMaps = createMechaArmorMaps(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);
  const shadowTex = createContactShadowTexture(maxAnisotropy);

  // Studio-grade PBR materials with strong roughness/metalness contrast
  const primaryArmorMat = new THREE.MeshPhysicalMaterial({
    map: armorMaps.map,
    normalMap: armorMaps.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.8,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
  });
  const slateTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.72,
  });
  const chassisDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.72,
    metalness: 0.65,
  });
  const crimsonAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0x7f1d1d,
    roughness: 0.36,
    metalness: 0.45,
    clearcoat: 0.5,
  });
  const bronzeTrimMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xd99b38,
    roughness: 0.22,
    metalness: 0.94,
    anisotropy: 0.8,
  });
  const chromePistonMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.96,
  });
  const reactorCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.5,
    roughness: 0.14,
  });
  const canopyGlassMat = createArchitecturalGlassMaterial('#38bdf8', isSoftwareGl, 0.48);

  // Open patrol curve in the South-Central Ulaanbaatar district (free of tracks or floating halos)
  // Studio: follow the drawn line exactly (corners rounded by a few metres); a spline through
  // the bare corner points swung far off the street and through buildings.
  const patrolCurve = new THREE.CatmullRomCurve3(
    roundedLoop(patrolPoints.map(([x, , z]) => [x, z] as [number, number]), 6, 1).map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    'centripetal',
  );
  const patrolLength = patrolCurve.getLength();

  // Dedicated tight per-foot contact shadows + central body ambient shadow (keeps feet anchored to floor)
  const makeFootShadow = () => {
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 4.4), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.03;
    group.add(mesh);
    return { mesh, mat };
  };
  const leftFootShadow = makeFootShadow();
  const rightFootShadow = makeFootShadow();

  const bodyShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const bodyShadow = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.8), bodyShadowMat);
  bodyShadow.rotation.x = -Math.PI / 2;
  bodyShadow.position.y = 0.025;
  group.add(bodyShadow);

  // Mecha Root Rig (walks freely on stone plinth at y = 0)
  const mechaRoot = new THREE.Group();
  mechaRoot.position.set(patrolPoints[0][0], 0, patrolPoints[0][2]);
  group.add(mechaRoot);

  // 1. Pelvis / Heavy Armored Waist Assembly
  const basePelvisY = 6.35;
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, basePelvisY, 0);
  mechaRoot.add(pelvisGroup);

  const pelvisCore = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.3, 2.55), chassisDarkMat);
  pelvisCore.castShadow = true;
  pelvisGroup.add(pelvisCore);

  const waistBelt = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.36, 2.75), bronzeTrimMat);
  waistBelt.position.y = 0.45;
  pelvisGroup.add(waistBelt);

  const groinPlate = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.55, 0.56), primaryArmorMat);
  groinPlate.position.set(0, -0.35, 1.32);
  groinPlate.rotation.x = -0.12;
  groinPlate.castShadow = true;
  pelvisGroup.add(groinPlate);

  const beltMedallion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.2, 6),
    bronzeTrimMat,
  );
  beltMedallion.rotation.x = Math.PI / 2;
  beltMedallion.position.set(0, 0.16, 1.55);
  pelvisGroup.add(beltMedallion);

  [-2.02, 2.02].forEach((sx) => {
    const hipTasset = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.55, 2.35), primaryArmorMat);
    hipTasset.position.set(sx, -0.35, 0);
    hipTasset.rotation.z = Math.sign(sx) * -0.15;
    hipTasset.castShadow = true;
    pelvisGroup.add(hipTasset);
  });

  // 2. Heavy Articulated Legs (L1 = 4.05, L2 = 3.75) solved via exact 2-Bone Analytical IK
  const thighLen = 4.05;
  const shinLen = 3.75;
  const footSoleOffset = 0.48;
  const hipHalfWidth = 1.65;

  const shinShape = new THREE.Shape();
  shinShape.moveTo(-0.62, 0);
  shinShape.lineTo(0.76, -0.18);
  shinShape.lineTo(1.04, -1.85);
  shinShape.lineTo(0.56, -3.65);
  shinShape.lineTo(-0.68, -3.65);
  shinShape.lineTo(-0.84, -1.4);
  shinShape.closePath();
  const shinArmorGeo = new THREE.ExtrudeGeometry(shinShape, {
    depth: 1.24,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.09,
    bevelSegments: 2,
  });
  shinArmorGeo.translate(0, 0, -0.62);
  shinArmorGeo.rotateY(-Math.PI / 2);

  function buildLeg(side: -1 | 1): LegRig {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * hipHalfWidth, -0.15, 0);
    pelvisGroup.add(hipPivot);

    const hipJoint = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.74, 0.96, 16),
      bronzeTrimMat,
    );
    hipJoint.rotation.z = Math.PI / 2;
    hipPivot.add(hipJoint);

    const thighFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 3.65, 0.96), chassisDarkMat);
    thighFrame.position.y = -2.0;
    thighFrame.castShadow = true;
    hipPivot.add(thighFrame);

    const thighArmor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 3.15, 1.62), primaryArmorMat);
    thighArmor.position.set(side * 0.08, -1.82, 0.12);
    thighArmor.castShadow = true;
    hipPivot.add(thighArmor);

    const thighStripe = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.28, 1.7), crimsonAccentMat);
    thighStripe.position.set(side * 0.08, -0.95, 0.12);
    hipPivot.add(thighStripe);

    // Upper Hydraulic Cylinder Sleeve
    const upperPistonPivot = new THREE.Group();
    upperPistonPivot.position.set(0, -0.88, -0.78);
    hipPivot.add(upperPistonPivot);

    const upperCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 1.65, 10),
      bronzeTrimMat,
    );
    upperCyl.rotation.x = Math.PI / 2;
    upperCyl.position.z = 0.82;
    upperPistonPivot.add(upperCyl);

    const upperPistonTarget = new THREE.Object3D();
    upperPistonTarget.position.set(0, -0.88, -0.78);
    hipPivot.add(upperPistonTarget);

    // Knee Joint & Forward Armored Guard Shield
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -thighLen, 0);
    hipPivot.add(kneePivot);

    const kneeDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.64, 0.64, 1.4, 14),
      chassisDarkMat,
    );
    kneeDrum.rotation.z = Math.PI / 2;
    kneePivot.add(kneeDrum);

    const kneeShield = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.42, 0.62), primaryArmorMat);
    kneeShield.position.set(0, 0.22, 0.88);
    kneeShield.rotation.x = -0.22;
    kneeShield.castShadow = true;
    kneePivot.add(kneeShield);

    const kneeCrest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.22), bronzeTrimMat);
    kneeCrest.position.set(0, 0.42, 1.18);
    kneePivot.add(kneeCrest);

    const shinArmor = new THREE.Mesh(shinArmorGeo, primaryArmorMat);
    shinArmor.castShadow = true;
    kneePivot.add(shinArmor);

    // Lower Chrome Hydraulic Rod
    const lowerPistonPivot = new THREE.Group();
    lowerPistonPivot.position.set(0, -1.9, -0.74);
    kneePivot.add(lowerPistonPivot);

    const lowerRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 1.8, 8),
      chromePistonMat,
    );
    lowerRod.rotation.x = Math.PI / 2;
    lowerRod.position.z = 0.9;
    lowerPistonPivot.add(lowerRod);

    const lowerPistonTarget = new THREE.Object3D();
    lowerPistonTarget.position.set(0, -1.9, -0.74);
    kneePivot.add(lowerPistonTarget);

    // Ankle & Wide 4-Claw Heavy Armored Foot with Traction Tread Pad (bottom at y = -footSoleOffset)
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -shinLen, 0);
    kneePivot.add(anklePivot);

    const ankleCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.62, 0.46, 12),
      chassisDarkMat,
    );
    anklePivot.add(ankleCollar);

    const footChassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.36, 1.85), slateTrimMat);
    footChassis.position.set(0, -0.24, 0.14);
    footChassis.castShadow = true;
    anklePivot.add(footChassis);

    // Basalt-grip sole pad seated right at -footSoleOffset (-0.48)
    const treadSole = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 2.75), chassisDarkMat);
    treadSole.position.set(0, -0.43, 0.28);
    treadSole.receiveShadow = true;
    anklePivot.add(treadSole);

    [-0.6, -0.2, 0.2, 0.6].forEach((tx, idx) => {
      const len = idx === 1 || idx === 2 ? 1.28 : 1.04;
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, len), primaryArmorMat);
      toe.position.set(tx, -0.28, 1.24);
      toe.rotation.x = 0.08;
      toe.castShadow = true;
      anklePivot.add(toe);
    });

    const heelAnchor = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.34, 0.92), bronzeTrimMat);
    heelAnchor.position.set(0, -0.28, -0.94);
    heelAnchor.castShadow = true;
    anklePivot.add(heelAnchor);

    return {
      hipPivot,
      kneePivot,
      anklePivot,
      upperPistonPivot,
      lowerPistonPivot,
      upperPistonTarget,
      lowerPistonTarget,
    };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // 3. Upper Torso Carapace + Golden-Amber & Cyan Sovereign Reactor + Twin Swept Stabilizer Wings
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.72, 0);
  pelvisGroup.add(torsoPivot);

  const spineCol = new THREE.Mesh(
    new THREE.CylinderGeometry(1.28, 1.18, 1.25, 14),
    chassisDarkMat,
  );
  spineCol.position.y = 0.5;
  torsoPivot.add(spineCol);

  const chestShape = new THREE.Shape();
  chestShape.moveTo(-2.75, 1.05);
  chestShape.lineTo(2.75, 1.05);
  chestShape.lineTo(3.45, 3.05);
  chestShape.lineTo(2.45, 4.15);
  chestShape.lineTo(-2.45, 4.15);
  chestShape.lineTo(-3.45, 3.05);
  chestShape.closePath();

  const chestGeo = new THREE.ExtrudeGeometry(chestShape, {
    depth: 2.95,
    bevelEnabled: true,
    bevelThickness: 0.26,
    bevelSize: 0.22,
    bevelSegments: 3,
  });
  chestGeo.translate(0, 0, -1.45);

  const chestCarapace = new THREE.Mesh(chestGeo, primaryArmorMat);
  chestCarapace.castShadow = true;
  chestCarapace.receiveShadow = true;
  torsoPivot.add(chestCarapace);

  // Layered Crimson & Bronze Sovereign Breastplate Mantle
  const chestBreastplate = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.52, 3.25), bronzeTrimMat);
  chestBreastplate.position.set(0, 4.18, 0.08);
  chestBreastplate.castShadow = true;
  torsoPivot.add(chestBreastplate);

  // Twin Angled Chest Intake Vents
  [-1.9, 1.9].forEach((vx) => {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.35), crimsonAccentMat);
    vent.position.set(vx, 3.05, 1.56);
    vent.rotation.z = Math.sign(vx) * 0.24;
    torsoPivot.add(vent);
  });

  // Recessed Sovereign Reactor Core
  const reactorHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.18, 0.45, 8),
    chassisDarkMat,
  );
  reactorHousing.rotation.x = Math.PI / 2;
  reactorHousing.position.set(0, 2.68, 1.66);
  torsoPivot.add(reactorHousing);

  const reactorBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.06, 0.18, 8),
    bronzeTrimMat,
  );
  reactorBezel.rotation.x = Math.PI / 2;
  reactorBezel.position.set(0, 2.68, 1.82);
  torsoPivot.add(reactorBezel);

  const reactorOrb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), reactorCoreMat);
  reactorOrb.scale.set(1, 1, 0.55);
  reactorOrb.position.set(0, 2.68, 1.84);
  torsoPivot.add(reactorOrb);

  const reactorTurbine = new THREE.Group();
  reactorTurbine.position.set(0, 2.68, 1.9);
  const bladeGeo = new THREE.BoxGeometry(0.14, 1.45, 0.08);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(bladeGeo, chassisDarkMat);
    blade.rotation.z = (b * Math.PI) / 3;
    reactorTurbine.add(blade);
  }
  torsoPivot.add(reactorTurbine);

  const chestLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.76, 0.08, 18),
    canopyGlassMat,
  );
  chestLens.rotation.x = Math.PI / 2;
  chestLens.position.set(0, 2.68, 1.98);
  torsoPivot.add(chestLens);

  const reactorLight = new THREE.PointLight(0xf59e0b, 4.8, 16, 1.5);
  reactorLight.position.set(0, 2.68, 2.8);
  torsoPivot.add(reactorLight);

  // Dorsal Twin Thruster Packs + Swept Sovereign Armor Stabilizer Fins ("сүртэй" silhouette!)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-1.1, 1.2);
  finShape.lineTo(-2.35, 5.2);
  finShape.lineTo(-0.75, 4.65);
  finShape.lineTo(0.45, 1.1);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });

  const dorsalWings: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.75, 1.55), chassisDarkMat);
    pack.position.set(side * 1.22, 2.72, -1.95);
    pack.castShadow = true;
    torsoPivot.add(pack);

    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.68, 0.72, 12),
      bronzeTrimMat,
    );
    nozzle.position.set(side * 1.22, 1.15, -2.08);
    nozzle.rotation.x = 0.28;
    torsoPivot.add(nozzle);

    const exhaustGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 0.16, 12),
      visorMat,
    );
    exhaustGlow.position.set(side * 1.22, 0.84, -2.2);
    exhaustGlow.rotation.x = 0.28;
    torsoPivot.add(exhaustGlow);

    // Swept Towering Armored Wing-Banner Pivot
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 1.45, 3.65, -2.15);
    wingPivot.rotation.y = side * -0.35;
    wingPivot.rotation.z = side * -0.22;

    const wingBlade = new THREE.Mesh(finGeo, primaryArmorMat);
    if (side === 1) wingBlade.scale.x = -1;
    wingBlade.castShadow = true;
    wingPivot.add(wingBlade);

    const goldRib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.34), bronzeTrimMat);
    goldRib.position.set(side * 1.05, 2.35, 0.12);
    goldRib.rotation.z = side * -0.34;
    wingPivot.add(goldRib);

    torsoPivot.add(wingPivot);
    dorsalWings.push(wingPivot);
  });

  // 4. Sovereign Mongolian Duulga Warrior Helmet Head + Dual Optics + Sweeping Searchlight
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 4.55, 0.22);
  torsoPivot.add(headPivot);

  const neckCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.85, 0.68, 12),
    chassisDarkMat,
  );
  neckCol.position.y = 0.24;
  headPivot.add(neckCol);

  const helmDome = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.1, 1.15, 10), primaryArmorMat);
  helmDome.position.y = 0.96;
  helmDome.castShadow = true;
  headPivot.add(helmDome);

  [-1.05, 1.05].forEach((cx) => {
    const cheekWing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.25, 1.45), primaryArmorMat);
    cheekWing.position.set(cx, 0.72, -0.05);
    cheekWing.rotation.z = Math.sign(cx) * -0.24;
    cheekWing.castShadow = true;
    headPivot.add(cheekWing);
  });

  // V-Shaped Forged Bronze Brow Crest + Tall Ceremonial Helmet Plume
  [-0.36, 0.36].forEach((bx) => {
    const browFin = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.18, 0.22), bronzeTrimMat);
    browFin.position.set(bx, 1.24, 1.06);
    browFin.rotation.z = Math.sign(bx) * 0.28;
    headPivot.add(browFin);
  });

  const crestCrown = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.78, 8), bronzeTrimMat);
  crestCrown.position.y = 1.85;
  headPivot.add(crestCrown);

  const crestSpike = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.16, 1.35, 8),
    bronzeTrimMat,
  );
  crestSpike.position.y = 2.75;
  headPivot.add(crestSpike);

  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.38, 0.48), chassisDarkMat);
  visorFrame.position.set(0, 0.92, 0.86);
  headPivot.add(visorFrame);

  const visorStrip = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.18, 0.18), visorMat);
  visorStrip.position.set(0, 0.92, 1.06);
  headPivot.add(visorStrip);

  // Studio: a volumetric light beam instead of a flat plastic cone. Bright at the visor, fading
  // with distance, soft at its edges, stopping at the ground where it leaves a pool of light.
  const BEAM_LEN = 30;
  const scanUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1 },
    uToGround: { value: new THREE.Matrix4() },
    uCore: { value: new THREE.Color(0x7fe3ff) },
    uEdge: { value: new THREE.Color(0x0ea5e9) },
  };
  const makeBeamMat = (strength: number, softness: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...scanUniforms, uStrength: { value: strength }, uSoft: { value: softness } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform mat4 uToGround;
        varying float vAlong;
        varying float vFacing;
        varying float vGroundY;
        void main() {
          vAlong = 1.0 - uv.y;
          vGroundY = (uToGround * vec4(position, 1.0)).y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 n = normalize(normalMatrix * normal);
          vFacing = abs(dot(n, normalize(-mv.xyz)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uIntensity, uStrength, uSoft;
        uniform vec3 uCore, uEdge;
        varying float vAlong;
        varying float vFacing;
        varying float vGroundY;
        void main() {
          if (vGroundY < 0.0) discard;
          float fall = pow(1.0 - vAlong, 1.6) * smoothstep(0.0, 0.05, vAlong);
          float edge = pow(vFacing, uSoft);
          float shimmer = 0.88 + 0.12 * sin(vAlong * 38.0 - uTime * 5.0);
          float ground = smoothstep(0.0, 0.8, vGroundY);
          float a = uStrength * uIntensity * fall * edge * shimmer * ground;
          vec3 col = mix(uCore, uEdge, smoothstep(0.0, 0.7, vAlong) * 0.85 + (1.0 - edge) * 0.15);
          gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        }`,
    });
  const beamGeo = (radius: number) => {
    const g = new THREE.ConeGeometry(radius, BEAM_LEN, 40, 30, true);
    g.translate(0, -BEAM_LEN / 2, 0);
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const scanBeam = new THREE.Group();
  scanBeam.position.set(0, 0.9, 1.12);
  scanBeam.rotation.x = 0.6;
  scanBeam.add(new THREE.Mesh(beamGeo(5.2), makeBeamMat(0.5, 1.3)));
  scanBeam.add(new THREE.Mesh(beamGeo(1.7), makeBeamMat(0.75, 0.9)));
  scanBeam.children.forEach((m) => (m.renderOrder = 2));
  headPivot.add(scanBeam);

  // Pool of light where the beam meets the ground (placed every frame).
  const poolMat = new THREE.ShaderMaterial({
    uniforms: scanUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uIntensity;
      uniform vec3 uCore, uEdge;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float glow = pow(1.0 - r, 1.7);
        float ring = smoothstep(0.06, 0.0, abs(r - fract(uTime * 0.35))) * (1.0 - r) * 0.5;
        vec3 col = mix(uCore, uEdge, smoothstep(0.0, 0.8, r));
        gl_FragColor = vec4(col, clamp((glow * 0.7 + ring) * uIntensity, 0.0, 1.0));
      }`,
  });
  const beamPool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), poolMat);
  beamPool.rotation.order = 'YXZ';
  beamPool.renderOrder = 1;
  group.add(beamPool);
  const _beamM = new THREE.Matrix4();
  const _beamO = new THREE.Vector3();
  const _beamD = new THREE.Vector3();
  const placeBeam = () => {
    scanBeam.updateWorldMatrix(true, false);
    _beamM.copy(scanBeam.matrix);
    for (let p = scanBeam.parent; p && p !== group; p = p.parent) _beamM.premultiply(p.matrix);
    scanUniforms.uToGround.value.copy(_beamM);
    _beamO.setFromMatrixPosition(_beamM);
    _beamD.set(0, 0, 1).transformDirection(_beamM);
    const hits = _beamD.y < -0.05 && _beamO.y > 0 && -_beamO.y / _beamD.y < BEAM_LEN;
    beamPool.visible = hits;
    if (!hits) return;
    const t = -_beamO.y / _beamD.y;
    const r = 5.2 * (t / BEAM_LEN) * 0.9;
    const down = -_beamD.y;
    beamPool.position.set(_beamO.x + _beamD.x * t, 0.06, _beamO.z + _beamD.z * t);
    beamPool.rotation.set(-Math.PI / 2, Math.atan2(_beamD.x, _beamD.z), 0);
    beamPool.scale.set(r, Math.min(r / down, r * 2.5), 1);
  };

  // 5. Heavy Armored Gauntlets: Ornate Aegis Tower Shield (Left Hand) & Plasma-Runed Greatsword (Right Hand)
  const swordCoreMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.8,
    roughness: 0.14,
  });
  let swordPivotRef: THREE.Group | null = null;

  // Sculpted Kite-Hexagonal Aegis Shield Geometry
  const shieldOuterShape = new THREE.Shape();
  shieldOuterShape.moveTo(0, 2.85);
  shieldOuterShape.lineTo(1.22, 2.38);
  shieldOuterShape.lineTo(1.86, 1.32);
  shieldOuterShape.lineTo(1.68, -0.88);
  shieldOuterShape.lineTo(0.88, -2.42);
  shieldOuterShape.lineTo(0, -3.18);
  shieldOuterShape.lineTo(-0.88, -2.42);
  shieldOuterShape.lineTo(-1.68, -0.88);
  shieldOuterShape.lineTo(-1.86, 1.32);
  shieldOuterShape.lineTo(-1.22, 2.38);
  shieldOuterShape.closePath();

  const shieldBodyGeo = new THREE.ExtrudeGeometry(shieldOuterShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.11,
    bevelSegments: 3,
  });
  shieldBodyGeo.rotateY(-Math.PI / 2);

  // Inner Raised Bronze Rim Frame Shape (beveled crest overlay)
  const shieldCrestShape = new THREE.Shape();
  shieldCrestShape.moveTo(0, 2.52);
  shieldCrestShape.lineTo(1.02, 2.12);
  shieldCrestShape.lineTo(1.56, 1.18);
  shieldCrestShape.lineTo(1.42, -0.76);
  shieldCrestShape.lineTo(0.72, -2.08);
  shieldCrestShape.lineTo(0, -2.74);
  shieldCrestShape.lineTo(-0.72, -2.08);
  shieldCrestShape.lineTo(-1.42, -0.76);
  shieldCrestShape.lineTo(-1.56, 1.18);
  shieldCrestShape.lineTo(-1.02, 2.12);
  shieldCrestShape.closePath();

  const shieldHole = new THREE.Path();
  shieldHole.moveTo(0, 2.18);
  shieldHole.lineTo(0.84, 1.84);
  shieldHole.lineTo(1.28, 1.02);
  shieldHole.lineTo(1.16, -0.66);
  shieldHole.lineTo(0.56, -1.74);
  shieldHole.lineTo(0, -2.28);
  shieldHole.lineTo(-0.56, -1.74);
  shieldHole.lineTo(-1.16, -0.66);
  shieldHole.lineTo(-1.28, 1.02);
  shieldHole.lineTo(-0.84, 1.84);
  shieldHole.closePath();
  shieldCrestShape.holes.push(shieldHole);

  const shieldCrestGeo = new THREE.ExtrudeGeometry(shieldCrestShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  shieldCrestGeo.rotateY(-Math.PI / 2);

  // Swept Winged Crossguard for Sovereign Greatsword
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-1.42, 0.36);
  guardShape.lineTo(-0.78, 0.02);
  guardShape.lineTo(-0.36, 0.24);
  guardShape.lineTo(0.36, 0.24);
  guardShape.lineTo(0.78, 0.02);
  guardShape.lineTo(1.42, 0.36);
  guardShape.lineTo(1.05, -0.22);
  guardShape.lineTo(0.42, -0.34);
  guardShape.lineTo(-0.42, -0.34);
  guardShape.lineTo(-1.05, -0.22);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, -0.16);

  // Composite Broadsword Blade Profile (swept heroic broadsword taper with fuller spine)
  const bladeEdgeShape = new THREE.Shape();
  bladeEdgeShape.moveTo(-0.48, 0);
  bladeEdgeShape.lineTo(0.48, 0);
  bladeEdgeShape.lineTo(0.56, 3.85);
  bladeEdgeShape.lineTo(0.36, 4.95);
  bladeEdgeShape.lineTo(0, 5.95);
  bladeEdgeShape.lineTo(-0.36, 4.95);
  bladeEdgeShape.lineTo(-0.56, 3.85);
  bladeEdgeShape.closePath();
  const bladeEdgeGeo = new THREE.ExtrudeGeometry(bladeEdgeShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  bladeEdgeGeo.translate(0, 0, -0.045);

  const bladeSpineShape = new THREE.Shape();
  bladeSpineShape.moveTo(-0.24, 0);
  bladeSpineShape.lineTo(0.24, 0);
  bladeSpineShape.lineTo(0.28, 3.7);
  bladeSpineShape.lineTo(0, 5.25);
  bladeSpineShape.lineTo(-0.28, 3.7);
  bladeSpineShape.closePath();
  const bladeSpineGeo = new THREE.ExtrudeGeometry(bladeSpineShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  bladeSpineGeo.translate(0, 0, -0.09);

  function buildArm(side: -1 | 1) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 3.72, 3.48, 0);
    torsoPivot.add(shoulderPivot);

    const shoulderDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 1.04, 12),
      chassisDarkMat,
    );
    shoulderDrum.rotation.z = Math.PI / 2;
    shoulderPivot.add(shoulderDrum);

    // 3 Stepped Lamellar Pauldron Scales with Crimson & Bronze Accent
    for (let s = 0; s < 3; s++) {
      const mat = s === 0 ? primaryArmorMat : s === 1 ? bronzeTrimMat : crimsonAccentMat;
      const scalePlate = new THREE.Mesh(
        new THREE.BoxGeometry(2.05 - s * 0.25, 0.46, 2.55 - s * 0.22),
        mat,
      );
      scalePlate.position.set(side * (0.48 + s * 0.32), 0.85 - s * 0.48, 0);
      scalePlate.rotation.z = side * (-0.28 - s * 0.14);
      scalePlate.castShadow = true;
      shoulderPivot.add(scalePlate);
    }

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.65, 1.16), primaryArmorMat);
    upperArm.position.set(side * 0.38, -1.42, 0);
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.38, -2.85, 0);
    shoulderPivot.add(elbowPivot);

    const elbowJoint = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 1.08, 12),
      bronzeTrimMat,
    );
    elbowJoint.rotation.z = Math.PI / 2;
    elbowPivot.add(elbowJoint);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.45, 1.32), primaryArmorMat);
    forearm.position.set(0, -1.32, 0.16);
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    const wristCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.66, 0.34, 8),
      bronzeTrimMat,
    );
    wristCuff.position.set(0, -2.5, 0.18);
    elbowPivot.add(wristCuff);

    // Sculpted Armored Gauntlet Fist gripping weapon/shield handle
    const gauntletGroup = new THREE.Group();
    gauntletGroup.position.set(0, -2.84, 0.22);
    elbowPivot.add(gauntletGroup);

    const palmBlock = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.64, 0.82), chassisDarkMat);
    palmBlock.castShadow = true;
    gauntletGroup.add(palmBlock);

    const knuckleGuard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.3, 0.44), bronzeTrimMat);
    knuckleGuard.position.set(0, 0.08, 0.38);
    gauntletGroup.add(knuckleGuard);

    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.42), primaryArmorMat);
      finger.position.set(-0.28 + f * 0.19, -0.24, 0.26);
      finger.rotation.x = 0.55;
      gauntletGroup.add(finger);
    }

    if (side === -1) {
      // Left Hand: Multi-Layered Ceremonial Sovereign Aegis Shield
      const shieldPivot = new THREE.Group();
      shieldPivot.position.set(-0.72, 0.72, 0.26);
      shieldPivot.rotation.y = 0.32;
      shieldPivot.rotation.x = 0.08;
      gauntletGroup.add(shieldPivot);

      // Internal Forged Steel Grip Bracket connecting Gauntlet Fist to Shield Spine
      const gripBracket = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.24), chromePistonMat);
      gripBracket.position.set(0.32, -0.68, 0);
      shieldPivot.add(gripBracket);

      const armClamp = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 1.36), bronzeTrimMat);
      armClamp.position.set(0.34, 0.62, -0.1);
      shieldPivot.add(armClamp);

      // Primary Beveled Armor Face
      const shieldMesh = new THREE.Mesh(shieldBodyGeo, primaryArmorMat);
      shieldMesh.castShadow = true;
      shieldPivot.add(shieldMesh);

      // Forged Brushed-Bronze Crest Rim
      const shieldCrest = new THREE.Mesh(shieldCrestGeo, bronzeTrimMat);
      shieldCrest.position.x = -0.26;
      shieldCrest.castShadow = true;
      shieldPivot.add(shieldCrest);

      // Crimson Heraldic Inlay Wings + Lower Piercing Spire
      [-0.78, 0.78].forEach((iz) => {
        const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 0.54), crimsonAccentMat);
        inlay.position.set(-0.32, 0.96, iz);
        inlay.rotation.x = Math.sign(iz) * 0.24;
        shieldPivot.add(inlay);
      });

      const bottomSpire = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 1.05, 4),
        chromePistonMat,
      );
      bottomSpire.rotation.z = Math.PI;
      bottomSpire.position.set(-0.16, -3.55, 0);
      shieldPivot.add(bottomSpire);

      const topCrestSpike = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.92, 4),
        bronzeTrimMat,
      );
      topCrestSpike.position.set(-0.16, 3.22, 0);
      shieldPivot.add(topCrestSpike);

      // Glowing Cyan Energy Barrier Slits along Shield Face
      [-1, 1].forEach((sz) => {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.14), visorMat);
        slit.position.set(-0.36, -0.58, sz * 0.76);
        slit.rotation.x = sz * -0.24;
        shieldPivot.add(slit);
      });

      // Central 3-Tier Sun-Soyombo Shield Medallion Boss
      const outerBoss = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.98, 0.34, 8),
        chassisDarkMat,
      );
      outerBoss.rotation.z = Math.PI / 2;
      outerBoss.position.set(-0.38, 0.18, 0);
      shieldPivot.add(outerBoss);

      const bronzeBoss = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.78, 0.24, 8),
        bronzeTrimMat,
      );
      bronzeBoss.rotation.z = Math.PI / 2;
      bronzeBoss.position.set(-0.5, 0.18, 0);
      shieldPivot.add(bronzeBoss);

      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.14), bronzeTrimMat);
        rib.rotation.x = (r * Math.PI) / 4;
        rib.position.set(-0.44, 0.18, 0);
        shieldPivot.add(rib);
      }

      const shieldCore = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), reactorCoreMat);
      shieldCore.scale.set(0.55, 1, 1);
      shieldCore.position.set(-0.6, 0.18, 0);
      shieldPivot.add(shieldCore);
    } else {
      // Right Hand: Colossal Plasma-Runed Guardian Greatsword ("Мөнх Тэнгэрийн Илд")
      const swordPivot = new THREE.Group();
      swordPivot.position.set(0.04, -0.1, 0.28);
      swordPivot.rotation.x = Math.PI * 0.44;
      swordPivot.rotation.z = -0.12;
      gauntletGroup.add(swordPivot);

      // Fluted Dark-Alloy Hilt & Spiked Lotus Pommel
      const hiltGrip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.17, 1.75, 12),
        chassisDarkMat,
      );
      hiltGrip.position.y = -0.18;
      swordPivot.add(hiltGrip);

      const pommelOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 1), bronzeTrimMat);
      pommelOrb.position.y = -1.16;
      swordPivot.add(pommelOrb);

      const pommelSpike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 6), chromePistonMat);
      pommelSpike.rotation.x = Math.PI;
      pommelSpike.position.y = -1.56;
      swordPivot.add(pommelSpike);

      // Swept Double-Winged Forged Bronze Crossguard + Crimson Inlay Collar
      const crossGuard = new THREE.Mesh(guardGeo, bronzeTrimMat);
      crossGuard.position.y = 0.78;
      crossGuard.castShadow = true;
      swordPivot.add(crossGuard);

      const guardCollar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.46, 0.46), crimsonAccentMat);
      guardCollar.position.y = 0.84;
      swordPivot.add(guardCollar);

      // Ricasso Plasma Capacitor Crystal
      const ricassoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), swordCoreMat);
      ricassoCore.scale.set(0.85, 1.35, 0.9);
      ricassoCore.position.y = 1.06;
      swordPivot.add(ricassoCore);

      // Gleaming Beveled Chrome Cutting Blade + Recessed Gunmetal Spine
      const bladeGroup = new THREE.Group();
      bladeGroup.position.y = 0.94;
      swordPivot.add(bladeGroup);

      const bladeEdgeMesh = new THREE.Mesh(bladeEdgeGeo, chromePistonMat);
      bladeEdgeMesh.castShadow = true;
      bladeGroup.add(bladeEdgeMesh);

      const bladeSpineMesh = new THREE.Mesh(bladeSpineGeo, primaryArmorMat);
      bladeGroup.add(bladeSpineMesh);

      // Glowing Central Plasma Fuller Channel + Side Edge Energy Filaments
      const fullerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 4.45, 0.24), swordCoreMat);
      fullerBeam.position.y = 2.5;
      bladeGroup.add(fullerBeam);

      for (let c = 0; c < 4; c++) {
        const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.25), bronzeTrimMat);
        chevron.position.y = 0.75 + c * 0.65;
        bladeGroup.add(chevron);
      }

      swordPivotRef = swordPivot;
    }

    return { shoulderPivot, elbowPivot };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 6. Subtle Natural Stone Dust Puffs on Heavy Foot Impact (Zero artificial blue floor rings!)
  const dustPuffs: DustPuff[] = [];
  const puffGeo = new THREE.DodecahedronGeometry(0.36, 1);
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0xf59e0b : 0x64748b,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    dustPuffs.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      maxAge: 0.65,
      active: false,
    });
  }

  function spawnFootImpactDust(worldPos: THREE.Vector3, count: number, power = 1) {
    let spawned = 0;
    for (let i = 0; i < dustPuffs.length && spawned < count; i++) {
      const p = dustPuffs[i];
      if (p.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + (i % 3) * 0.4;
      const spd = (1.6 + (i % 4) * 0.45) * power;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.55 + (i % 3) * 0.14;
      p.vx = Math.cos(angle) * spd;
      p.vy = (0.9 + (i % 2) * 0.5) * power;
      p.vz = Math.sin(angle) * spd;
      p.mesh.visible = true;
      p.mesh.position.set(worldPos.x, 0.18, worldPos.z);
      p.mesh.scale.setScalar(0.55 * power);
      p.mat.opacity = 0.52;
      spawned++;
    }
  }

  // Footstep station planner along the patrol curve.
  // Studio: the number of steps follows the route's length, so every stride stays about
  // MECHA_STRIDE long however long the route is drawn (a fixed 10 steps made giant leaps on a
  // long route). Even, so left and right feet still alternate around the loop.
  const MECHA_STRIDE = 5;
  const N_STEPS = Math.max(10, 2 * Math.round(patrolLength / (2 * MECHA_STRIDE)));
  function getStepStation(stepIdx: number, side: -1 | 1, out: THREE.Vector3) {
    const u = (((stepIdx % N_STEPS) + N_STEPS) % N_STEPS) / N_STEPS;
    patrolCurve.getPointAt(u, out);
    patrolCurve.getTangentAt(u, _tan);
    _tan.y = 0;
    _tan.normalize();
    // World +X local axis when facing _tan (+Z forward): up x forward = (tan.z, 0, -tan.x)
    _right.set(_tan.z, 0, -_tan.x);
    out.addScaledVector(_right, side * hipHalfWidth);
    out.y = 0;
  }

  // Solve 2-Bone Analytical IK so foot sole locks strictly to world target without sliding/floating
  function solveLegIK(
    leg: LegRig,
    side: -1 | 1,
    footWorldPos: THREE.Vector3,
    footTiltPitch: number,
    pelvisY: number,
    swayX: number,
  ) {
    _localFoot.copy(footWorldPos);
    // Foot stations are in the module's own space (like mechaRoot.position): to world first.
    if (mechaRoot.parent) _localFoot.applyMatrix4(mechaRoot.parent.matrixWorld);
    mechaRoot.worldToLocal(_localFoot);

    const hipLocalX = side * hipHalfWidth + swayX;
    const hipLocalY = pelvisY - 0.15;
    const ankleTargetY = _localFoot.y + footSoleOffset;

    const dy = ankleTargetY - hipLocalY;
    const dz = _localFoot.z;
    const dx = _localFoot.x - hipLocalX;

    // Subtle hip roll if path curves sharply
    const rollAngle = THREE.MathUtils.clamp(Math.atan2(dx, -dy), -0.16, 0.16);
    leg.hipPivot.rotation.z = rollAngle;

    const d = THREE.MathUtils.clamp(Math.hypot(dy, dz), 2.4, thighLen + shinLen - 0.2);
    const phi = -Math.atan2(dz, -dy);

    const cosBeta = THREE.MathUtils.clamp(
      (thighLen * thighLen + d * d - shinLen * shinLen) / (2 * thighLen * d),
      -0.998,
      0.998,
    );
    const beta = Math.acos(cosBeta);

    const cosGamma = THREE.MathUtils.clamp(
      (thighLen * thighLen + shinLen * shinLen - d * d) / (2 * thighLen * shinLen),
      -0.998,
      0.998,
    );
    const gamma = Math.acos(cosGamma);

    const hipPitch = phi - beta;
    const kneePitch = Math.PI - gamma;

    leg.hipPivot.rotation.x = hipPitch;
    leg.kneePivot.rotation.x = kneePitch;
    leg.anklePivot.rotation.x = -(hipPitch + kneePitch) + footTiltPitch;
  }

  const hitTarget = createHitBox(9.5, 20, 8.5, 'walking-mecha');
  hitTarget.position.set(mechaRoot.position.x, 9.6, mechaRoot.position.z);
  group.add(hitTarget);

  let stepCounter = 0;
  let walkSpeedMult = 1.0;
  let lastPlantedStep = -1;
  let impactDip = 0;
  let overdriveTimer = 0;
  let overdriveStompDone = false;

  return {
    id: 'walking-mecha',
    group,
    hitTarget,
    setMechaSpeed: (speed: number) => {
      walkSpeedMult = speed;
    },
    triggerAction: () => {
      overdriveTimer = 2.4;
      overdriveStompDone = false;
      soundFX.playMechaStomp();
    },
    update: (dt, elapsed) => {
      const pausedForOverdrive = overdriveTimer > 0;
      const effectiveSpeed = pausedForOverdrive ? 0.0 : walkSpeedMult;

      // Slow, thunderous colossal Titan cadence (~2.2s per massive stride at 1.0x)
      if (effectiveSpeed > 0.01) {
        // A giant slows into a turn: up to half speed through a sharp corner.
        const u0 = ((((stepCounter - 0.5) % N_STEPS) + N_STEPS) % N_STEPS) / N_STEPS;
        patrolCurve.getTangentAt(u0, _vecA);
        patrolCurve.getTangentAt((u0 + 6 / patrolLength) % 1, _vecB);
        const turn = Math.acos(THREE.MathUtils.clamp(_vecA.x * _vecB.x + _vecA.z * _vecB.z, -1, 1));
        const turnSlow = 1 - 0.5 * THREE.MathUtils.clamp(turn / (Math.PI / 2), 0, 1);
        stepCounter += dt * 0.46 * effectiveSpeed * turnSlow;
      }

      const currStep = Math.floor(stepCounter);
      const stepFrac = stepCounter - currStep; // 0..1

      // Left foot stays planted on even currStep, Right foot stays planted on odd currStep
      const leftIsPlanted = currStep % 2 === 0;

      // Timing inside each colossal step:
      // 0.00..0.14 = heavy weight pre-load
      // 0.14..0.86 = slow, high-arc sweeping forward stride
      // 0.86..1.00 = foot slammed flat onto y=0 (heavy double-support settle)
      const rawSwing = THREE.MathUtils.clamp((stepFrac - 0.14) / 0.72, 0, 1);
      // Quintic ease for heavy mechanical inertia at launch & touchdown
      const swingSmooth =
        rawSwing * rawSwing * rawSwing * (rawSwing * (rawSwing * 6 - 15) + 10);
      const swingLift = Math.sin(rawSwing * Math.PI);
      const swingArcY = swingLift * 1.95;

      // Deliberate toe-off then heel-strike pitch
      let swingTilt = 0;
      if (rawSwing > 0 && rawSwing < 1) {
        swingTilt = Math.sin(rawSwing * Math.PI * 2) * 0.22;
      }

      if (leftIsPlanted) {
        getStepStation(currStep, -1, _footWorldLeft);
        getStepStation(currStep - 1, 1, _tmpStart);
        getStepStation(currStep + 1, 1, _tmpEnd);
        _footWorldRight.lerpVectors(_tmpStart, _tmpEnd, swingSmooth);
        _footWorldRight.y = swingArcY;
      } else {
        getStepStation(currStep, 1, _footWorldRight);
        getStepStation(currStep - 1, -1, _tmpStart);
        getStepStation(currStep + 1, -1, _tmpEnd);
        _footWorldLeft.lerpVectors(_tmpStart, _tmpEnd, swingSmooth);
        _footWorldLeft.y = swingArcY;
      }

      // Trigger physical impact suspension compression & dust puff when foot slams down
      if (stepFrac >= 0.86 && lastPlantedStep !== currStep && effectiveSpeed > 0.05) {
        lastPlantedStep = currStep;
        impactDip = 0.44;
        spawnFootImpactDust(leftIsPlanted ? _footWorldRight : _footWorldLeft, 7, 1.15);
      }
      impactDip = THREE.MathUtils.damp(impactDip, 0, 6.5, dt);

      // Overdrive Seismic Stomp recoil
      let overdriveSquat = 0;
      if (overdriveTimer > 0) {
        overdriveTimer = Math.max(0, overdriveTimer - dt);
        overdriveSquat = Math.sin((overdriveTimer / 2.4) * Math.PI) * 0.82;
        if (!overdriveStompDone && overdriveTimer < 1.8) {
          overdriveStompDone = true;
          impactDip = 0.65;
          spawnFootImpactDust(mechaRoot.position, 14, 1.95);
        }
      }

      // True center-of-mass position (at stepFrac=0, midway between currStep-1 and currStep -> currStep - 0.5)
      const wrappedStep = (((currStep + stepFrac - 0.5) % N_STEPS) + N_STEPS) % N_STEPS;
      const bodyCurveU = wrappedStep / N_STEPS;
      patrolCurve.getPointAt(bodyCurveU, _vecA);
      // Face where the feet are going: the path's direction a couple of metres ahead (a fixed
      // share of the whole loop looked tens of metres ahead on a long route: sideways moonwalk).
      patrolCurve.getPointAt((bodyCurveU + 2.5 / patrolLength) % 1, _vecB);

      mechaRoot.position.set(_vecA.x, 0, _vecA.z);
      _vecC.subVectors(_vecB, _vecA);
      _vecC.y = 0;
      if (_vecC.lengthSq() > 0.0001) {
        _vecC.normalize();
        _quatTarget.setFromUnitVectors(_forwardZ, _vecC);
        mechaRoot.quaternion.slerp(_quatTarget, 1 - Math.exp(-7.0 * dt));
      }

      // C1-continuous lateral weight shift (exact 0 at foot-change boundaries -> ZERO snapping!)
      const continuousPhase = (currStep + stepFrac) * Math.PI;
      const swayX = -Math.sin(continuousPhase) * 0.24;

      // Heavy vertical bounce: lowest on touchdown impact, gently rises over planted stance leg
      const pelvisY =
        basePelvisY - impactDip - overdriveSquat + Math.sin(rawSwing * Math.PI) * 0.14;
      pelvisGroup.position.set(swayX, pelvisY, 0);
      pelvisGroup.rotation.z = -swayX * 0.07;

      // Update world transforms before solving world-locked 2-Bone Leg IK
      mechaRoot.updateMatrixWorld(true);
      solveLegIK(
        leftLeg,
        -1,
        _footWorldLeft,
        leftIsPlanted ? 0 : swingTilt,
        pelvisY,
        swayX,
      );
      solveLegIK(
        rightLeg,
        1,
        _footWorldRight,
        leftIsPlanted ? swingTilt : 0,
        pelvisY,
        swayX,
      );

      // Dynamic LookAt alignment for sliding leg hydraulic pistons
      mechaRoot.updateMatrixWorld(true);
      [leftLeg, rightLeg].forEach((leg) => {
        leg.lowerPistonTarget.getWorldPosition(_vecB);
        leg.upperPistonPivot.lookAt(_vecB);
        leg.upperPistonTarget.getWorldPosition(_vecB);
        leg.lowerPistonPivot.lookAt(_vecB);
      });

      // Keep tight per-foot contact shadows glued directly under each foot
      leftFootShadow.mesh.position.set(_footWorldLeft.x, 0.03, _footWorldLeft.z);
      leftFootShadow.mat.opacity = leftIsPlanted ? 0.85 : Math.max(0.24, 0.85 - swingLift * 0.52);
      leftFootShadow.mesh.scale.setScalar(leftIsPlanted ? 1.0 : 1.0 - swingLift * 0.25);

      rightFootShadow.mesh.position.set(_footWorldRight.x, 0.03, _footWorldRight.z);
      rightFootShadow.mat.opacity = leftIsPlanted
        ? Math.max(0.24, 0.85 - swingLift * 0.52)
        : 0.85;
      rightFootShadow.mesh.scale.setScalar(leftIsPlanted ? 1.0 - swingLift * 0.25 : 1.0);

      bodyShadow.position.set(mechaRoot.position.x, 0.025, mechaRoot.position.z);
      hitTarget.position.set(mechaRoot.position.x, 9.6, mechaRoot.position.z);

      // Smooth continuous torso counter-rotation & arm swing in opposite phase to legs
      const strideCos = Math.cos(continuousPhase);
      const isMoving = effectiveSpeed > 0.02 ? 1 : 0;
      torsoPivot.rotation.y = THREE.MathUtils.damp(
        torsoPivot.rotation.y,
        -strideCos * 0.09 * isMoving,
        5,
        dt,
      );
      torsoPivot.rotation.x = 0.07 * isMoving + overdriveSquat * 0.28;

      leftArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(
        leftArm.shoulderPivot.rotation.x,
        -0.16 + strideCos * 0.24 * isMoving - overdriveSquat * 0.25,
        5,
        dt,
      );
      leftArm.elbowPivot.rotation.x = -0.68;

      // Right Arm & Greatsword Knightly Poise + Overdrive Dramatic Sword Raise & Cleave
      const swordRaise =
        overdriveTimer > 0
          ? Math.sin(((2.4 - overdriveTimer) / 2.4) * Math.PI) * 1.15
          : 0;
      rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(
        rightArm.shoulderPivot.rotation.x,
        -0.12 - strideCos * 0.22 * isMoving - swordRaise,
        6,
        dt,
      );
      rightArm.elbowPivot.rotation.x = THREE.MathUtils.damp(
        rightArm.elbowPivot.rotation.x,
        -0.58 - swordRaise * 0.42,
        6,
        dt,
      );
      if (swordPivotRef) {
        swordPivotRef.rotation.x = THREE.MathUtils.damp(
          swordPivotRef.rotation.x,
          Math.PI * 0.42 + (overdriveTimer > 0 ? 0.26 : 0),
          6,
          dt,
        );
      }
      swordCoreMat.emissiveIntensity = THREE.MathUtils.damp(
        swordCoreMat.emissiveIntensity,
        overdriveTimer > 0 ? 5.8 : 2.8 + Math.sin(elapsed * 3.4) * 0.4,
        6,
        dt,
      );

      // Swept Dorsal Stabilizer Wings flare dramatically on Overdrive
      dorsalWings.forEach((w, idx) => {
        const s = idx === 0 ? -1 : 1;
        const targetZ = overdriveTimer > 0 ? s * -0.52 : s * -0.22;
        w.rotation.z = THREE.MathUtils.damp(w.rotation.z, targetZ, 5, dt);
      });

      // Duulga Helmet Head slowly scanning horizon
      headPivot.rotation.y = Math.sin(elapsed * 0.42) * 0.38;
      headPivot.rotation.x = Math.sin(elapsed * 0.8) * 0.04;

      // Internal turbine + Sovereign Reactor Glow
      reactorTurbine.rotation.z -= dt * (overdriveTimer > 0 ? 8.5 : 2.4);
      const glowTarget = overdriveTimer > 0 ? 4.5 : 2.1 + Math.sin(elapsed * 2.8) * 0.3;
      reactorCoreMat.emissiveIntensity = THREE.MathUtils.damp(
        reactorCoreMat.emissiveIntensity,
        glowTarget,
        5,
        dt,
      );
      reactorLight.intensity = overdriveTimer > 0 ? 13.0 : 5.6;
      scanUniforms.uTime.value = elapsed;
      scanUniforms.uIntensity.value = THREE.MathUtils.damp(scanUniforms.uIntensity.value, overdriveTimer > 0 ? 1.7 : 1, 4, dt);
      placeBeam();

      // Update stone dust puffs (zero allocations)
      for (let i = 0; i < dustPuffs.length; i++) {
        const p = dustPuffs[i];
        if (!p.active) continue;
        p.age += dt;
        const t = p.age / p.maxAge;
        if (t >= 1) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 2.4 * dt;
        p.mesh.rotation.x += dt * 3;
        p.mesh.rotation.y += dt * 2.5;
        p.mesh.scale.setScalar(0.55 + t * 1.15);
        p.mat.opacity = (1 - t) * 0.52;
      }
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/**
 * Харь Гаригийн Хөлөг — Гэрлийн Хурдаар Үсрэгч (Grand Alien Mothership & Hyper-Dimensional Warp)
 * 4-Act automated & interactive sequence:
 * 1. Curved banking atmospheric approach over Ulaanbaatar -> smooth hover deceleration at (18, 19.5, 4)
 * 2. Mechanical hull petals flare & ventral iris opens -> GLSL multi-layer alien tractor beam + levitating motes + glyph ground rings
 * 3. Warp drive singularity charge: chromatic spacetime portal aperture opens in front of ship + gravitic recoil
 * 4. Relativistic warp-stretch lightspeed punch-through into outer space: GLSL slipstream warp cone,
 *    expanding sonic-light shockwave rings, 48 multi-hued star-streaks, and afterimage disc echoes
 */
/** [Studio] Original flight: approach points, then the hover point where it scans and opens the portal. */
export const DEFAULT_UFO_ROUTE: { approach: [number, number, number][]; hover: [number, number, number] } = {
  approach: [[-54, 78, -52], [-25, 38, -20], [1, 24.0, -7]],
  hover: [18, 19.5, 4],
};

export function createAlienUfo(isSoftwareGl: boolean, route = DEFAULT_UFO_ROUTE): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'alien-ufo';

  const UFO_BASE_SCALE = 1.38;
  const hoverPos = new THREE.Vector3(...route.hover);
  const approachCurve = new THREE.CatmullRomCurve3([
    ...route.approach.map((p) => new THREE.Vector3(...p)),
    hoverPos.clone(),
  ]);

  // Sculpted PBR Stealth-Alloy + Iridescent Canopy Materials
  const stealthHullMat = new THREE.MeshPhysicalMaterial({
    color: 0x131b2b,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const darkSpineMat = new THREE.MeshStandardMaterial({
    color: 0x080c14,
    roughness: 0.52,
    metalness: 0.8,
  });
  const alloyRibMat = new THREE.MeshPhysicalMaterial({
    color: 0xa5b4fc,
    roughness: 0.2,
    metalness: 0.94,
    anisotropy: 0.8,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e1b4b,
    roughness: 0.06,
    metalness: 0.22,
    iridescence: isSoftwareGl ? 0 : 1.0,
    iridescenceIOR: 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x10b981,
    emissiveIntensity: 0.34,
  });
  const plasmaGlowMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x10b981,
    emissiveIntensity: 2.8,
    roughness: 0.14,
  });

  const ufoRoot = new THREE.Group();
  ufoRoot.position.copy(hoverPos);
  ufoRoot.scale.setScalar(UFO_BASE_SCALE);
  group.add(ufoRoot);

  // Inner spinning saucer hull sub-assembly
  const hullSpinGroup = new THREE.Group();
  ufoRoot.add(hullSpinGroup);

  // Counter-rotating dorsal orbital halo ring
  const dorsalHaloGroup = new THREE.Group();
  dorsalHaloGroup.position.y = 0.72;
  ufoRoot.add(dorsalHaloGroup);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.065, 10, 48), alloyRibMat);
  haloRing.rotation.x = Math.PI / 2;
  dorsalHaloGroup.add(haloRing);

  const haloEnergyRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.58, 0.032, 8, 48),
    plasmaGlowMat,
  );
  haloEnergyRing.rotation.x = Math.PI / 2;
  dorsalHaloGroup.add(haloEnergyRing);

  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.42), darkSpineMat);
    pylon.position.set(Math.sin(a) * 2.66, -0.08, Math.cos(a) * 2.66);
    pylon.rotation.y = a;
    dorsalHaloGroup.add(pylon);
  }

  // 1. Sculpted Aerodynamic Disc Core (LatheGeometry)
  const hullProfile = [
    new THREE.Vector2(0.0, -0.94),
    new THREE.Vector2(1.45, -0.86),
    new THREE.Vector2(2.95, -0.48),
    new THREE.Vector2(4.6, -0.06),
    new THREE.Vector2(4.72, 0.09),
    new THREE.Vector2(3.25, 0.46),
    new THREE.Vector2(2.02, 0.78),
    new THREE.Vector2(1.48, 0.88),
    new THREE.Vector2(0.0, 0.92),
  ];
  const mainHull = new THREE.Mesh(new THREE.LatheGeometry(hullProfile, 44), stealthHullMat);
  mainHull.castShadow = true;
  hullSpinGroup.add(mainHull);

  // Upper Iridescent Bio-Stealth Canopy Dome
  const domeGeo = new THREE.SphereGeometry(1.85, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
  domeGeo.scale(1.0, 0.66, 1.0);
  const canopyDome = new THREE.Mesh(domeGeo, canopyMat);
  canopyDome.position.y = 0.7;
  hullSpinGroup.add(canopyDome);

  // Glowing Recessed Equatorial Plasma Channel (exposed when outer petals flare!)
  const plasmaCoreRing = new THREE.Mesh(
    new THREE.CylinderGeometry(4.42, 4.42, 0.24, 40, 1, true),
    plasmaGlowMat,
  );
  hullSpinGroup.add(plasmaCoreRing);

  // 6 Articulated Radial Armor Petals + Ventral Harmonic Fins
  const finShape = new THREE.Shape();
  finShape.moveTo(-1.18, 0);
  finShape.lineTo(1.18, 0);
  finShape.lineTo(1.56, 1.2);
  finShape.lineTo(0.88, 1.72);
  finShape.lineTo(-0.88, 1.72);
  finShape.lineTo(-1.56, 1.2);
  finShape.closePath();

  const petalGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  petalGeo.rotateX(Math.PI / 2);

  const hullPetals: { pivot: THREE.Group; baseAngle: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petalPivot = new THREE.Group();
    petalPivot.rotation.y = a;

    const petalMesh = new THREE.Mesh(petalGeo, stealthHullMat);
    petalMesh.position.set(0, 0.14, 3.16);
    petalMesh.castShadow = true;
    petalPivot.add(petalMesh);

    const trimFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.64), alloyRibMat);
    trimFin.position.set(0, 0.22, 3.96);
    petalPivot.add(trimFin);

    const ventralFin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 1.35), darkSpineMat);
    ventralFin.position.set(0, -0.32, 3.35);
    ventralFin.rotation.x = 0.2;
    petalPivot.add(ventralFin);

    const navNode = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), plasmaGlowMat);
    navNode.position.set(0, 0.12, 4.88);
    petalPivot.add(navNode);

    hullSpinGroup.add(petalPivot);
    hullPetals.push({ pivot: petalPivot, baseAngle: a });
  }

  // 2. Ventral Mechanical Iris Aperture & Singularity Emitter Hub
  const emitterCore = new THREE.Mesh(new THREE.SphereGeometry(0.92, 22, 14), plasmaGlowMat);
  emitterCore.scale.set(1, 0.44, 1);
  emitterCore.position.y = -0.86;
  hullSpinGroup.add(emitterCore);

  const irisBlades: THREE.Mesh[] = [];
  const irisGeo = new THREE.BoxGeometry(0.92, 0.12, 1.24);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const blade = new THREE.Mesh(irisGeo, darkSpineMat);
    blade.position.set(Math.sin(a) * 0.74, -0.92, Math.cos(a) * 0.74);
    blade.rotation.y = a;
    hullSpinGroup.add(blade);
    irisBlades.push(blade);
  }

  // Localized Ship Atmosphere Glow PointLight
  const shipLight = new THREE.PointLight(0x10b981, 8.0, 36, 1.35);
  shipLight.position.set(0, -1.8, 0);
  ufoRoot.add(shipLight);

  // 3. Multi-Layered Alien Tractor Beam (anchored below hoverPos: y = 0 -> 19.5)
  const beamGroup = new THREE.Group();
  beamGroup.position.set(hoverPos.x, 0, hoverPos.z);
  beamGroup.visible = false;
  // Studio: the beam reaches the ground from any hover height (it was made for 19.5 m).
  beamGroup.scale.y = Math.max(0.3, hoverPos.y / 19.5);
  group.add(beamGroup);

  const beamUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uColor: { value: new THREE.Color(0x10b981) },
  };

  // Custom GLSL Outer Shimmering Abduction Ray Shader
  const outerBeamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vNormalDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vNormalDir;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float rim = abs(dot(viewDir, normalize(vNormalDir)));
        float edgeFade = pow(rim, 1.3);

        // Upward-rising helical tractor scan bands
        float scanBands = sin(vUv.y * 30.0 - uTime * 8.0 + sin(vUv.x * 6.2831) * 1.6) * 0.5 + 0.5;
        float curtains = sin(vUv.x * 37.699 + uTime * 3.4) * 0.5 + 0.5;
        float vFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.86, vUv.y);

        float alpha = (0.18 + 0.36 * scanBands + 0.16 * curtains) * edgeFade * vFade * uIntensity;
        vec3 col = mix(uColor, vec3(0.78, 1.0, 0.96), scanBands * 0.48);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const outerBeamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 5.4, 18.8, 40, 12, true),
    outerBeamMat,
  );
  outerBeamMesh.position.y = 9.4;
  beamGroup.add(outerBeamMesh);

  const innerBeamMat = new THREE.MeshBasicMaterial({
    color: 0xa7f3d0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const innerBeamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 1.85, 18.8, 24, 1, true),
    innerBeamMat,
  );
  innerBeamMesh.position.y = 9.4;
  beamGroup.add(innerBeamMesh);

  // Pulsing Alien Geometric Scan Footprint Shader on the Stone Plaza below the Beam
  const groundFootprintMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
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
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float glyphRing = smoothstep(0.035, 0.0, abs(r - 0.68)) * (sin(ang * 12.0 + uTime * 2.4) * 0.4 + 0.6);
        float outerRing = smoothstep(0.025, 0.0, abs(r - 0.88));
        float pulse = sin(r * 20.0 - uTime * 6.5) * 0.5 + 0.5;
        float radialFade = pow(1.0 - r, 1.25);
        float alpha = ((0.26 + 0.48 * pulse) * radialFade + glyphRing * 0.65 + outerRing * 0.5) * uIntensity;
        gl_FragColor = vec4(mix(uColor, vec3(0.85, 1.0, 0.96), pulse * 0.45 + glyphRing * 0.4), alpha);
      }
    `,
  });
  const groundScanMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.6), groundFootprintMat);
  groundScanMesh.rotation.x = -Math.PI / 2;
  groundScanMesh.position.y = 0.05;
  beamGroup.add(groundScanMesh);

  // 22 Swirling Anti-Gravity Motes Rising Inside the Tractor Beam
  const moteCount = 22;
  const moteGeo = new THREE.OctahedronGeometry(0.22, 0);
  const moteMat = new THREE.MeshStandardMaterial({
    color: 0xd1fae5,
    emissive: 0x34d399,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });
  const motesInst = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motesInst.frustumCulled = false;
  beamGroup.add(motesInst);

  // 4. HYPER-DIMENSIONAL LIGHTSPEED JUMP RIG (GLSL Portal + Slipstream Cone + Shockwaves + 48 Streaks + Echoes)
  const warpTunnelGroup = new THREE.Group();
  warpTunnelGroup.position.copy(hoverPos);
  warpTunnelGroup.quaternion.copy(_ufoLaunchQuat);
  warpTunnelGroup.visible = false;
  group.add(warpTunnelGroup);

  const warpUniforms = {
    uTime: { value: 0 },
    uCharge: { value: 0 },
    uLaunch: { value: 0 },
  };

  // 4A. Chromatic Spacetime Singularity Portal Disc ahead of ship (+Z in warpTunnelGroup)
  const portalMat = new THREE.ShaderMaterial({
    uniforms: warpUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
      uniform float uCharge;
      uniform float uLaunch;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Swirling galactic warp vortex arms
        float swirl = sin(ang * 5.0 - r * 14.0 + uTime * 10.0) * 0.5 + 0.5;
        float rays = pow(sin(ang * 18.0 + uTime * 6.0) * 0.5 + 0.5, 4.0) * smoothstep(0.15, 0.9, r);

        // Crisp concentric event-horizon rings
        float ringA = exp(-pow((r - 0.52) * 14.0, 2.0));
        float ringB = exp(-pow((r - 0.78) * 16.0, 2.0));
        float coreStar = exp(-r * 5.5);

        float strength = max(uCharge, 1.0 - smoothstep(0.0, 0.85, uLaunch));
        float radialMask = smoothstep(1.0, 0.45, r);

        vec3 cyanCol = vec3(0.22, 0.88, 1.0);
        vec3 violetCol = vec3(0.76, 0.42, 1.0);
        vec3 whiteCol = vec3(0.96, 0.98, 1.0);

        vec3 col = mix(violetCol, cyanCol, swirl * 0.7 + ringA * 0.3);
        col = mix(col, whiteCol, coreStar * 0.85 + ringB * 0.45);

        float alpha = (coreStar * 0.95 + ringA * 0.85 + ringB * 0.72 + swirl * 0.35 * radialMask + rays * 0.45) * strength * radialMask;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const portalDisc = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), portalMat);
  portalDisc.position.z = 13.5;
  warpTunnelGroup.add(portalDisc);

  // 4B. GLSL Relativistic Slipstream Tunnel Cone (Doppler cyan -> violet -> white energy ribbons)
  const slipstreamMat = new THREE.ShaderMaterial({
    uniforms: warpUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vNormalDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uLaunch;
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vNormalDir;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float rim = abs(dot(viewDir, normalize(vNormalDir)));
        float edgeFade = pow(rim, 0.75);

        // High-speed longitudinal plasma ribbons shooting into deep space
        float streaksA = pow(sin(vUv.x * 62.83 + sin(vUv.y * 10.0) * 1.5) * 0.5 + 0.5, 3.0);
        float streaksB = sin(vUv.x * 31.415 - uTime * 14.0) * 0.5 + 0.5;
        float pulseWave = sin(vUv.y * 18.0 - uTime * 22.0) * 0.5 + 0.5;

        float lenFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        float lifeFade = smoothstep(0.0, 0.08, uLaunch) * (1.0 - smoothstep(0.32, 1.0, uLaunch));

        vec3 col = mix(vec3(0.32, 0.92, 1.0), vec3(0.84, 0.56, 1.0), vUv.y * 0.8 + streaksB * 0.2);
        col = mix(col, vec3(1.0), pulseWave * streaksA * 0.65);

        float alpha = (0.16 + 0.58 * streaksA + 0.26 * pulseWave) * edgeFade * lenFade * lifeFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const slipstreamGeo = new THREE.CylinderGeometry(7.4, 1.8, 165, 36, 1, true);
  slipstreamGeo.rotateX(Math.PI / 2);
  slipstreamGeo.translate(0, 0, 74);
  const slipstreamMesh = new THREE.Mesh(slipstreamGeo, slipstreamMat);
  warpTunnelGroup.add(slipstreamMesh);

  // 4C. Dual Sonic-Light Shockwave Rings
  const shockwaveMatA = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shockwaveRingA = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.14, 12, 56), shockwaveMatA);
  shockwaveRingA.position.z = 11.5;
  warpTunnelGroup.add(shockwaveRingA);

  const shockwaveMatB = new THREE.MeshBasicMaterial({
    color: 0xe879f9,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shockwaveRingB = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 12, 48), shockwaveMatB);
  shockwaveRingB.position.z = 5.5;
  warpTunnelGroup.add(shockwaveRingB);

  // 4D. 3 Translucent Afterimage Silhouette Ring Echoes
  const echoRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  for (let e = 0; e < 3; e++) {
    const eMat = new THREE.MeshBasicMaterial({
      color: e === 0 ? 0xa5f3fc : e === 1 ? 0xc4b5fd : 0xf0abfc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const eMesh = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.22, 10, 44), eMat);
    eMesh.position.z = 4 + e * 14;
    warpTunnelGroup.add(eMesh);
    echoRings.push({ mesh: eMesh, mat: eMat });
  }

  // 4E. 48 Multi-Hued Relativistic Star-Streaks (`InstancedMesh` with `setColorAt`)
  const streakCount = 48;
  const streakGeo = new THREE.CylinderGeometry(0.02, 0.11, 20.0, 6);
  streakGeo.rotateX(Math.PI / 2);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const streakInst = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
  streakInst.frustumCulled = false;
  const streakPalette = [0xffffff, 0x67e8f9, 0x60a5fa, 0xd8b4fe];
  for (let i = 0; i < streakCount; i++) {
    _ufoColor.setHex(streakPalette[i % streakPalette.length]);
    streakInst.setColorAt(i, _ufoColor);
  }
  if (streakInst.instanceColor) streakInst.instanceColor.needsUpdate = true;
  warpTunnelGroup.add(streakInst);

  // 4F. Brilliant Hyper-Nova Core Flash
  const novaMat = new THREE.MeshBasicMaterial({
    color: 0xf5d0fe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const novaSphere = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 14), novaMat);
  novaSphere.position.z = 12.5;
  warpTunnelGroup.add(novaSphere);

  const hitTarget = createHitBox(15, 22, 15, 'alien-ufo');
  hitTarget.position.copy(hoverPos);
  group.add(hitTarget);

  // Studio: the approach takes as long as the drawn route needs at cruise speed (a tour over the
  // city is minutes, not the original 5.8 s), easing into the hover over the last few seconds.
  // The other acts keep their original timing, shifted by the longer approach.
  const UFO_CRUISE = 70; // m/s along the route
  const approachLen = approachCurve.getLength();
  const DECEL = 4.0;
  const APPROACH = Math.max(5.8, Math.min(600, approachLen / UFO_CRUISE + DECEL / 2));
  const SHIFT = APPROACH - 5.8;
  /** Metres flown along the approach after t seconds: cruise, then a steady stop at the hover. */
  const flown = (t: number) => {
    const v = approachLen / (APPROACH - DECEL / 2);
    const cruise = APPROACH - DECEL;
    if (t <= cruise) return v * t;
    const tau = Math.min(DECEL, t - cruise);
    return v * cruise + v * tau - (v * tau * tau) / (2 * DECEL);
  };
  const _bankA = new THREE.Vector3();
  const _bankB = new THREE.Vector3();

  // 4-Act Loop Clock (approach + 12.2 s)
  const CYCLE_SEC = APPROACH + 12.2;
  let cycleTime = 0; // starts at the beginning of its route

  return {
    id: 'alien-ufo',
    group,
    hitTarget,
    cycleSeconds: CYCLE_SEC,
    setPhaseTime: (phaseTime: number) => {
      cycleTime = ((phaseTime % CYCLE_SEC) + CYCLE_SEC) % CYCLE_SEC;
      if (cycleTime >= 6.0 + SHIFT && cycleTime < 12.2 + SHIFT) {
        soundFX.playUfoBeam();
      } else if (cycleTime >= 12.4 + SHIFT && cycleTime < 14.2 + SHIFT) {
        soundFX.playUfoWarp();
      }
    },
    triggerAction: () => {
      // Jump directly into dramatic Warp Portal Charge -> Lightspeed Launch!
      cycleTime = 12.55 + SHIFT;
      soundFX.playUfoWarp();
    },
    update: (dt, elapsed) => {
      cycleTime = (cycleTime + dt) % CYCLE_SEC;
      // The original 18 s clock: the approach squeezed into 0..5.8, the rest as it was.
      const ct = cycleTime < APPROACH ? (cycleTime / APPROACH) * 5.8 : cycleTime - SHIFT;
      beamUniforms.uTime.value = elapsed;
      warpUniforms.uTime.value = elapsed;

      let beamStrength = 0;
      let petalFlare = 0;
      let irisOpen = 0;
      let warpCharge = 0;

      if (ct < 5.8) {
        // ACT 1: Atmospheric Curved Banking Approach -> Decelerate into Hover
        ufoRoot.visible = true;
        warpTunnelGroup.visible = false;
        // Arrives out of a flash of light at the start of its route instead of popping in.
        ufoRoot.scale.setScalar(UFO_BASE_SCALE * THREE.MathUtils.smoothstep(cycleTime, 0, 1.2));

        const rawU = cycleTime / APPROACH;
        const easeU = THREE.MathUtils.clamp(flown(cycleTime) / approachLen, 0, 1);
        const ahead = 10 / approachLen;
        approachCurve.getPointAt(easeU, _vecA);
        approachCurve.getPointAt(Math.min(1, easeU + ahead), _vecB);

        ufoRoot.position.copy(_vecA);
        // lookAt takes a world point; _vecB is in the module's own space.
        _lookWorld.copy(_vecB);
        if (ufoRoot.parent) _lookWorld.applyMatrix4(ufoRoot.parent.matrixWorld);
        ufoRoot.lookAt(_lookWorld);
        // Bank into turns like an aircraft: roll by how sharply the path bends ahead.
        approachCurve.getTangentAt(easeU, _bankA);
        approachCurve.getTangentAt(Math.min(1, easeU + 30 / approachLen), _bankB);
        const bend = _bankA.x * _bankB.z - _bankA.z * _bankB.x;
        ufoRoot.rotateZ(THREE.MathUtils.clamp(bend * 1.4, -0.55, 0.55));
        const levelBlend = THREE.MathUtils.smoothstep(cycleTime, APPROACH - DECEL, APPROACH - 0.1);
        void rawU;
        ufoRoot.quaternion.slerp(_ufoLevelQuat, levelBlend);

        hullSpinGroup.rotation.y += dt * 0.85;
        dorsalHaloGroup.rotation.y -= dt * 0.55;
      } else if (ct < 12.6) {
        // ACT 2: Precision Hover & Alien Tractor Beam
        ufoRoot.visible = true;
        warpTunnelGroup.visible = false;
        ufoRoot.scale.setScalar(UFO_BASE_SCALE);

        const hoverY = hoverPos.y + Math.sin(elapsed * 1.9) * 0.24;
        ufoRoot.position.set(
          hoverPos.x + Math.cos(elapsed * 1.1) * 0.16,
          hoverY,
          hoverPos.z + Math.sin(elapsed * 1.3) * 0.16,
        );
        ufoRoot.quaternion.slerp(_ufoLevelQuat, 1 - Math.exp(-6 * dt));

        hullSpinGroup.rotation.y += dt * 1.15;
        dorsalHaloGroup.rotation.y -= dt * 0.72;

        irisOpen =
          THREE.MathUtils.smoothstep(ct, 5.8, 6.3) *
          (1 - THREE.MathUtils.smoothstep(ct, 12.1, 12.6));
        petalFlare = irisOpen * 0.58;
        beamStrength =
          THREE.MathUtils.smoothstep(ct, 6.05, 6.65) *
          (1 - THREE.MathUtils.smoothstep(ct, 11.85, 12.4));
      } else if (ct < 14.1) {
        // ACT 3: Warp Singularity Portal Charge, Skyward Pitch & Gravitic Recoil
        ufoRoot.visible = true;
        ufoRoot.scale.setScalar(UFO_BASE_SCALE);

        warpCharge = (ct - 12.6) / 1.5; // 0..1
        const recoil = Math.pow(warpCharge, 2.0) * 2.8;
        const vib = warpCharge * 0.13;

        ufoRoot.position
          .copy(hoverPos)
          .addScaledVector(_ufoLaunchDir, -recoil);
        ufoRoot.position.x += Math.sin(elapsed * 48) * vib;
        ufoRoot.position.y += Math.cos(elapsed * 53) * vib;

        ufoRoot.quaternion.slerp(_ufoLaunchQuat, 1 - Math.exp(-4.8 * dt));
        hullSpinGroup.rotation.y += dt * (1.2 + warpCharge * 9.5);
        dorsalHaloGroup.rotation.y -= dt * (0.75 + warpCharge * 6.5);
        petalFlare = 0.58 + warpCharge * 0.5;
        irisOpen = 0.28;

        // Open the Hyper-Dimensional Spacetime Portal Ring ahead of the ship!
        warpTunnelGroup.visible = true;
        warpUniforms.uCharge.value = THREE.MathUtils.smoothstep(warpCharge, 0.15, 0.95);
        warpUniforms.uLaunch.value = 0;

        portalDisc.visible = true;
        portalDisc.scale.setScalar(0.15 + Math.pow(warpCharge, 0.75) * 1.05);
        portalDisc.rotation.z += dt * (1.5 + warpCharge * 6.0);

        slipstreamMesh.visible = false;
        shockwaveRingA.visible = false;
        shockwaveRingB.visible = false;
        novaSphere.visible = false;
        streakInst.visible = false;
        for (let e = 0; e < echoRings.length; e++) echoRings[e].mesh.visible = false;
      } else if (ct < 15.8) {
        // ACT 4: ULTRA-SLEEK LIGHTSPEED PUNCH-THROUGH + SLIPSTREAM TUNNEL + SHOCKWAVES
        const launchTime = ct - 14.1; // 0..1.7s
        const tNorm = launchTime / 1.7;

        warpTunnelGroup.visible = true;
        warpUniforms.uCharge.value = 0;
        warpUniforms.uLaunch.value = tNorm;

        if (launchTime < 0.85) {
          const wU = launchTime / 0.85; // 0..1
          const dist = Math.pow(wU, 3.0) * 420;
          ufoRoot.visible = true;
          ufoRoot.position.copy(hoverPos).addScaledVector(_ufoLaunchDir, dist);
          ufoRoot.quaternion.copy(_ufoLaunchQuat);

          // Relativistic Lorentz-style compression & light-streak elongation
          const pinch = UFO_BASE_SCALE * (1 - wU * 0.56);
          const stretch = UFO_BASE_SCALE * (1 + Math.pow(wU, 1.85) * 18.0);
          ufoRoot.scale.set(pinch, pinch, stretch);
          hullSpinGroup.rotation.y += dt * 12.0;
          dorsalHaloGroup.rotation.y -= dt * 8.0;
          petalFlare = 0.92;
        } else {
          ufoRoot.visible = false;
        }

        // Portal Aperture holds briefly then snaps shut after ship pierces through
        portalDisc.visible = launchTime < 0.95;
        const portalCollapse = Math.max(0.01, 1.2 - Math.pow(Math.min(1, launchTime / 0.95), 2.2) * 1.18);
        portalDisc.scale.setScalar(portalCollapse);
        portalDisc.rotation.z += dt * 10.0;

        // GLSL Slipstream Tunnel Cone
        slipstreamMesh.visible = true;

        // Dual Sonic-Light Shockwave Rings expanding perpendicularly
        const shockU = Math.min(1, launchTime / 0.9);
        shockwaveRingA.visible = launchTime < 0.9;
        shockwaveRingA.scale.setScalar(0.35 + Math.pow(shockU, 0.55) * 4.4);
        shockwaveMatA.opacity = (1 - shockU) * 0.9;

        const shockBU = Math.min(1, Math.max(0, launchTime - 0.08) / 0.82);
        shockwaveRingB.visible = launchTime >= 0.08 && launchTime < 0.92;
        shockwaveRingB.scale.setScalar(0.3 + Math.pow(shockBU, 0.6) * 3.8);
        shockwaveMatB.opacity = (1 - shockBU) * 0.85;

        // Afterimage Disc Echoes along launch path
        for (let e = 0; e < echoRings.length; e++) {
          const echoDelay = 0.05 + e * 0.07;
          const echoAge = launchTime - echoDelay;
          const visible = echoAge > 0 && echoAge < 0.65;
          echoRings[e].mesh.visible = visible;
          if (visible) {
            const eNorm = echoAge / 0.65;
            echoRings[e].mesh.scale.setScalar(1.0 + eNorm * 1.45);
            echoRings[e].mat.opacity = (1 - eNorm) * 0.72;
          }
        }

        // Hyper-Nova Core Flash
        const novaScale = 0.4 + Math.sin(Math.min(1, launchTime / 0.52) * Math.PI) * 5.2;
        novaSphere.visible = launchTime < 0.52;
        novaSphere.scale.setScalar(novaScale);
        novaMat.opacity = Math.max(0, 1 - launchTime / 0.48) * 0.95;

        // 48 Multi-Hued Relativistic Star-Streaks
        streakInst.visible = true;
        streakMat.opacity = Math.max(0, 1 - Math.pow(tNorm, 1.35)) * 0.96;
        for (let i = 0; i < streakCount; i++) {
          const a = (i / streakCount) * Math.PI * 2 + (i % 5) * 0.21;
          const rad = 1.6 + (i % 7) * 1.05;
          const zTravel = (i % 5) * 6.0 + Math.pow(tNorm, 1.32) * (155 + (i % 4) * 35);
          _ufoDummy.position.set(Math.cos(a) * rad, Math.sin(a) * rad, zTravel);
          _ufoDummy.rotation.set(0, 0, 0);
          _ufoDummy.scale.set(1, 1, 0.7 + tNorm * 3.2);
          _ufoDummy.updateMatrix();
          streakInst.setMatrixAt(i, _ufoDummy.matrix);
        }
        streakInst.instanceMatrix.needsUpdate = true;
      } else {
        // Vanished cleanly in deep space before next atmospheric arrival
        ufoRoot.visible = false;
        warpTunnelGroup.visible = false;
      }

      // Color shift between Alien Emerald-Cyan (beam) & Hyper-Violet-Cyan (warp)
      _ufoColor.setHex(0x10b981);
      _ufoColorB.setHex(0xc084fc);
      _ufoColor.lerp(_ufoColorB, warpCharge);

      plasmaGlowMat.emissive.copy(_ufoColor);
      plasmaGlowMat.emissiveIntensity = 2.4 + warpCharge * 5.0 + beamStrength * 1.5;
      canopyMat.emissive.copy(_ufoColor);
      canopyMat.emissiveIntensity = 0.3 + warpCharge * 1.1;
      shipLight.color.copy(_ufoColor);
      shipLight.intensity = 7.5 + beamStrength * 7.5 + warpCharge * 14.0;

      // Expand 6 outer radial petals & ventral iris shutters
      for (let i = 0; i < hullPetals.length; i++) {
        const { pivot } = hullPetals[i];
        const ext = petalFlare;
        pivot.position.set(
          Math.sin(hullPetals[i].baseAngle) * ext,
          0,
          Math.cos(hullPetals[i].baseAngle) * ext,
        );
        pivot.rotation.x = -ext * 0.24;
      }
      for (let i = 0; i < irisBlades.length; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = 0.74 + irisOpen * 0.82;
        irisBlades[i].position.set(Math.sin(a) * r, -0.92, Math.cos(a) * r);
      }

      // Update Tractor Beam & Swirling Levitating Motes
      beamGroup.visible = beamStrength > 0.01;
      if (beamGroup.visible) {
        beamUniforms.uIntensity.value = beamStrength;
        beamUniforms.uColor.value.copy(_ufoColor);
        innerBeamMat.opacity = 0.34 * beamStrength;

        for (let i = 0; i < moteCount; i++) {
          const frac = (elapsed * (0.28 + (i % 4) * 0.06) + i / moteCount) % 1;
          const y = 0.4 + frac * 18.0;
          const radius = THREE.MathUtils.lerp(3.8, 0.75, frac) * (0.55 + (i % 3) * 0.22);
          const angle = elapsed * 2.6 + i * 1.35 + frac * 4.4;

          _ufoDummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
          _ufoDummy.rotation.set(elapsed * 2 + i, elapsed * 1.5, i);
          _ufoDummy.scale.setScalar((0.75 + (i % 3) * 0.28) * beamStrength);
          _ufoDummy.updateMatrix();
          motesInst.setMatrixAt(i, _ufoDummy.matrix);
        }
        motesInst.instanceMatrix.needsUpdate = true;
      }

      // Keep raycast hitTarget tracking ship when visible, or anchored at hover spot when in warp
      if (ufoRoot.visible) {
        hitTarget.position.copy(ufoRoot.position);
      } else {
        hitTarget.position.copy(hoverPos);
      }
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

