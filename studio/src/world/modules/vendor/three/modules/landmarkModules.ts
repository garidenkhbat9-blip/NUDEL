import * as THREE from 'three';
import { createAnimatedRiverMaterial, createArchitecturalGlassMaterial } from '../materials';
import {
  createArchitecturalPlinthMaps,
  createBarkPBRMaps,
  createBoulderGraniteMaps,
  createBrushedBronzeMaps,
  createCurtainWallMaps,
  createMonumentReliefMaps,
  createSukhbaatarSteleMaps,
} from '../textures';
import { soundFX } from '../audio';
import type { SceneModuleInstance } from '../../types/modules';

const _dummy = new THREE.Object3D();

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
 * 1. Зайсан Толгой — Огторгуйн Астролаб Обсерватори, Портал ба Гэрэлт Хүрхрээ
 * Sculpted rocky hillside terraces + grand staircase flanked by dual animated GLSL glowing cascades & plunge pools,
 * stationary rune-inlaid observatory colonnade, 3 nested counter-rotating bronze-and-gold Armillary Gimbal Rings,
 * floating GLSL swirling Plasma Planet core, and an interactive Bifrost Sky Portal Beam.
 */
export function createZaisanMemorial(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'zaisan-memorial';
  group.position.set(-14, 0, 40);

  const stoneMaps = createArchitecturalPlinthMaps(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);

  const hillStoneMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    color: 0x2c3646,
    roughness: 0.9,
    metalness: 0.06,
  });
  const graniteBoulderMat = new THREE.MeshStandardMaterial({
    color: 0x3f4a59,
    roughness: 0.88,
    metalness: 0.08,
  });
  const travertineMat = new THREE.MeshStandardMaterial({
    color: 0xd8d3c8,
    roughness: 0.72,
    metalness: 0.05,
  });
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xb6863c,
    roughness: 0.26,
    metalness: 0.9,
    anisotropy: 0.75,
  });
  const eldritchGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.55,
    roughness: 0.22,
  });
  const astralCyanMat = new THREE.MeshStandardMaterial({
    color: 0xe0f7ff,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });
  const telescopeGlassMat = createArchitecturalGlassMaterial('#67e8f9', isSoftwareGl, 0.52);

  // 1. Irregular Natural Rocky Hill Terraces & Scattered Granite Boulders
  const lowerMound = new THREE.Mesh(
    new THREE.CylinderGeometry(8.0, 10.2, 1.85, 20),
    hillStoneMat,
  );
  lowerMound.position.y = 0.92;
  lowerMound.scale.set(1.08, 1, 0.95);
  lowerMound.receiveShadow = true;
  lowerMound.castShadow = true;
  group.add(lowerMound);

  const upperMound = new THREE.Mesh(
    new THREE.CylinderGeometry(5.7, 7.8, 2.4, 18),
    hillStoneMat,
  );
  upperMound.position.y = 2.98;
  upperMound.receiveShadow = true;
  upperMound.castShadow = true;
  group.add(upperMound);

  const boulderGeo = new THREE.DodecahedronGeometry(0.92, 1);
  for (let b = 0; b < 16; b++) {
    const a = (b / 16) * Math.PI * 2 + 0.35;
    if (Math.sin(a) < -0.55) continue; // Keep North stair + dual waterfall canyon clear
    const rad = 7.6 + (b % 3) * 0.92;
    const rock = new THREE.Mesh(boulderGeo, graniteBoulderMat);
    rock.position.set(Math.cos(a) * rad, 0.45 + (b % 2) * 0.68, Math.sin(a) * rad);
    rock.scale.set(1.22, 0.65 + (b % 3) * 0.18, 0.92);
    rock.rotation.set(b * 0.4, b * 1.1, 0);
    rock.castShadow = true;
    group.add(rock);
  }

  // 2. Grand Stone Staircase with Luminous Steps & Side Balustrades (North face -Z)
  for (let s = 0; s < 14; s++) {
    const isLanding = s === 6;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.28, isLanding ? 1.1 : 0.56),
      travertineMat,
    );
    step.position.set(0, 0.18 + s * 0.29, -9.8 + s * 0.36);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }
  [-1.26, 1.26].forEach((bx) => {
    const cheekCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bx, 0.45, -9.9),
      new THREE.Vector3(bx, 2.28, -7.35),
      new THREE.Vector3(bx, 4.38, -4.85),
    ]);
    const balustrade = new THREE.Mesh(
      new THREE.TubeGeometry(cheekCurve, 16, 0.15, 6, false),
      travertineMat,
    );
    balustrade.castShadow = true;
    group.add(balustrade);
  });

  // 3. DUAL GLOWING CASCADING WATERFALLS FLANKING THE STAIRCASE + PLUNGE POOLS
  const waterfallUniforms = {
    uTime: { value: 0 },
    uPortalActive: { value: 0 },
  };
  const waterfallMat = new THREE.ShaderMaterial({
    uniforms: waterfallUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPortalActive;
      varying vec2 vUv;
      void main() {
        float flow = vUv.y * 5.0 + uTime * (1.85 + uPortalActive * 0.85);
        float s1 = sin(vUv.x * 22.0 + sin(flow * 1.3) * 1.4) * 0.5 + 0.5;
        float s2 = cos(vUv.x * 38.0 - flow * 2.2) * 0.5 + 0.5;
        float streak = pow(s1 * 0.65 + s2 * 0.55, 1.85);
        float dropRipple = sin(flow * 2.8 + vUv.x * 8.0) * 0.5 + 0.5;

        // Horizontal crest foam surges at the 3 natural rock ledges
        float ledge1 = smoothstep(0.12, 0.0, abs(vUv.y - 0.72));
        float ledge2 = smoothstep(0.12, 0.0, abs(vUv.y - 0.40));
        float bottomSplash = smoothstep(0.16, 0.0, vUv.y);
        float foam = clamp(streak * 0.6 + (ledge1 + ledge2) * 0.55 + bottomSplash * 0.8 + dropRipple * 0.25, 0.0, 1.0);

        vec3 deepWater = mix(vec3(0.04, 0.36, 0.58), vec3(0.12, 0.62, 0.88), uPortalActive);
        vec3 glowFoam = mix(vec3(0.45, 0.94, 1.0), vec3(0.85, 0.98, 1.0), foam);
        vec3 col = mix(deepWater, glowFoam, foam);

        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float alpha = clamp((0.58 + foam * 0.42) * edgeFade, 0.0, 0.94);
        gl_FragColor = vec4(col * (1.1 + uPortalActive * 0.45), alpha);
      }
    `,
  });

  // Sculpted 3-tier waterfall ribbon geometry descending beside the steps
  const wfGeo = new THREE.PlaneGeometry(1.85, 1.0, 10, 32);
  const wfPos = wfGeo.attributes.position;
  for (let i = 0; i < wfPos.count; i++) {
    const u = wfPos.getY(i) + 0.5; // 0 = bottom, 1 = top
    const ledgeWave = Math.sin(u * Math.PI * 3.0) * 0.16;
    const wy = 0.24 + u * 4.18 + ledgeWave * 0.25;
    const wz = -10.35 + u * 5.45 - Math.pow(1 - u, 1.5) * 0.18;
    wfPos.setXYZ(i, wfPos.getX(i), wy, wz);
  }
  wfGeo.computeVertexNormals();

  const plungeWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.88,
  });

  const mistRings: THREE.Mesh[] = [];
  [-2.85, 2.85].forEach((wx) => {
    // Stone waterfall spillway frame curbs
    const leftCurb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.3, 0.65), graniteBoulderMat);
    leftCurb.position.set(wx + (wx < 0 ? -1.05 : 1.05), 2.15, -7.6);
    leftCurb.rotation.x = 0.84;
    group.add(leftCurb);

    // Crest spillover lip at summit rim
    const crestLip = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.8), travertineMat);
    crestLip.position.set(wx, 4.38, -4.95);
    group.add(crestLip);

    // Animated GLSL rushing water cascade ribbon
    const wfMesh = new THREE.Mesh(wfGeo, waterfallMat);
    wfMesh.position.x = wx;
    group.add(wfMesh);

    // Basalt plunge catch basin at staircase foot
    const basinCurb = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.85, 0.42, 18),
      graniteBoulderMat,
    );
    basinCurb.position.set(wx, 0.21, -10.65);
    basinCurb.receiveShadow = true;
    group.add(basinCurb);

    const poolDisc = new THREE.Mesh(new THREE.CircleGeometry(1.42, 18), plungeWaterMat);
    poolDisc.rotation.x = -Math.PI / 2;
    poolDisc.position.set(wx, 0.44, -10.65);
    group.add(poolDisc);

    const splashRing = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.95, 20),
      astralCyanMat,
    );
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(wx, 0.46, -10.65);
    group.add(splashRing);
    mistRings.push(splashRing);
  });

  // Rising glowing mist spray particles above the dual plunge pools
  const mistCount = 48;
  const mistPositions = new Float32Array(mistCount * 3);
  const mistSeeds: { side: number; angle: number; speed: number; offset: number }[] = [];
  for (let i = 0; i < mistCount; i++) {
    const side = i % 2 === 0 ? -2.85 : 2.85;
    mistSeeds.push({
      side,
      angle: (i * 2.399) % (Math.PI * 2),
      speed: 0.75 + (i % 5) * 0.16,
      offset: (i / mistCount) * Math.PI * 2,
    });
    mistPositions[i * 3] = side;
    mistPositions[i * 3 + 1] = 0.6;
    mistPositions[i * 3 + 2] = -10.65;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistPointsMat = new THREE.PointsMaterial({
    color: 0xa5f3fc,
    size: 0.24,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mistPoints = new THREE.Points(mistGeo, mistPointsMat);
  group.add(mistPoints);

  // 4. Summit Observatory Plaza & Runic Stone Colonnade
  const summitDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(5.9, 6.0, 0.34, 36),
    travertineMat,
  );
  summitDeck.position.y = 4.28;
  summitDeck.receiveShadow = true;
  group.add(summitDeck);

  // Engraved concentric astrolabe degree rings inlaid on summit floor
  [1.8, 3.1, 4.2].forEach((r, idx) => {
    const inlay = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.09, 48),
      idx === 1 ? astralCyanMat : bronzeMat,
    );
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 4.46;
    group.add(inlay);
  });

  // 10 Stone Observatory Piers + Stationary Crown Ring with Glowing Arcane Rune Trim
  const pillarGeo = new THREE.BoxGeometry(0.42, 3.2, 0.52);
  for (let p = 0; p < 10; p++) {
    const a = (p / 10) * Math.PI * 2;
    const pillar = new THREE.Mesh(pillarGeo, travertineMat);
    pillar.position.set(Math.cos(a) * 4.75, 6.02, Math.sin(a) * 4.75);
    pillar.rotation.y = -a;
    pillar.castShadow = true;
    group.add(pillar);
  }

  const arcadeRing = new THREE.Mesh(new THREE.TorusGeometry(4.75, 0.24, 10, 48), travertineMat);
  arcadeRing.rotation.x = Math.PI / 2;
  arcadeRing.position.y = 7.62;
  arcadeRing.castShadow = true;
  group.add(arcadeRing);

  const arcaneTrimRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.52, 0.06, 8, 48),
    eldritchGoldMat,
  );
  arcaneTrimRing.rotation.x = Math.PI / 2;
  arcaneTrimRing.position.y = 7.62;
  group.add(arcaneTrimRing);

  // 3 Brass Panoramic Viewfinder Scopes along North overlook
  [-1.75, 0, 1.75].forEach((vx, idx) => {
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(vx, 4.45, -5.3 + Math.abs(vx) * 0.14);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.95, 8), bronzeMat);
    post.position.y = 0.475;
    scopeGroup.add(post);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.58, 10), bronzeMat);
    barrel.rotation.x = Math.PI / 2 - 0.15;
    barrel.rotation.z = (idx - 1) * 0.28;
    barrel.position.y = 0.98;
    scopeGroup.add(barrel);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), telescopeGlassMat);
    lens.position.set(0, 0.94, -0.26);
    scopeGroup.add(lens);

    group.add(scopeGroup);
  });

  // 5. ASTRAL ARMILLARY OBSERVATORY & FLOATING PLASMA PLANET (y = 7.85)
  const observatoryCenterY = 7.85;

  // Sculpted bronze & granite pedestal cradle on terrace floor
  const cradleBase = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(1.25, 0.12),
        new THREE.Vector2(0.85, 0.45),
        new THREE.Vector2(0.52, 0.92),
        new THREE.Vector2(1.05, 1.35),
        new THREE.Vector2(0.32, 1.1),
      ],
      24,
    ),
    bronzeMat,
  );
  cradleBase.position.y = 4.45;
  cradleBase.castShadow = true;
  group.add(cradleBase);

  const cradleEmitterOrb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), astralCyanMat);
  cradleEmitterOrb.position.y = 5.68;
  group.add(cradleEmitterOrb);

  // 3 Nested Gimbal Rings
  const gimbal1 = new THREE.Group();
  gimbal1.position.y = observatoryCenterY;
  group.add(gimbal1);

  const ring1Bronze = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.11, 10, 56), bronzeMat);
  gimbal1.add(ring1Bronze);
  const ring1Neon = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.035, 8, 56), astralCyanMat);
  gimbal1.add(ring1Neon);
  // 12 Degree Studs around Outer Gimbal
  const studGeo = new THREE.BoxGeometry(0.08, 0.22, 0.16);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stud = new THREE.Mesh(studGeo, eldritchGoldMat);
    stud.position.set(Math.cos(a) * 3.16, Math.sin(a) * 3.16, 0);
    stud.rotation.z = a;
    gimbal1.add(stud);
  }

  const gimbal2 = new THREE.Group();
  gimbal2.position.y = observatoryCenterY;
  group.add(gimbal2);

  const ring2Bronze = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.085, 10, 48), bronzeMat);
  gimbal2.add(ring2Bronze);
  const ring2Gold = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.035, 8, 48), eldritchGoldMat);
  gimbal2.add(ring2Gold);

  const gimbal3 = new THREE.Group();
  gimbal3.position.y = observatoryCenterY;
  group.add(gimbal3);

  const ring3Mandala = new THREE.Mesh(
    new THREE.RingGeometry(1.52, 1.82, 36),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  gimbal3.add(ring3Mandala);
  const ring3Trim = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.055, 8, 42), astralCyanMat);
  gimbal3.add(ring3Trim);

  // Floating Plasma Planet Core (GLSL Animated Solar-Nebula Orb + Planetary Ring)
  const plasmaUniforms = {
    uTime: { value: 0 },
    uPortalActive: { value: 0 },
  };
  const plasmaMat = new THREE.ShaderMaterial({
    uniforms: plasmaUniforms,
    vertexShader: `
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPortalActive;
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      void main() {
        vec3 p = normalize(vLocalPos);
        float t = uTime * (0.9 + uPortalActive * 1.4);
        float swirlA = sin(p.x * 5.2 + t + sin(p.y * 4.5 - t * 0.7) * 1.6);
        float swirlB = cos(p.z * 6.0 - t * 1.2 + sin(p.x * 3.8 + p.y * 4.2) * 1.8);
        float plasma = clamp((swirlA * 0.5 + swirlB * 0.5) * 0.5 + 0.5, 0.0, 1.0);

        float fresnel = pow(1.0 - abs(vNormalDir.z), 2.4);
        vec3 deepCore = vec3(0.06, 0.24, 0.62);
        vec3 midCyan = vec3(0.14, 0.85, 0.98);
        vec3 hotGold = vec3(1.0, 0.78, 0.28);

        vec3 col = mix(deepCore, midCyan, smoothstep(0.25, 0.75, plasma));
        col = mix(col, hotGold, pow(plasma, 2.8) * (0.65 + uPortalActive * 0.5));
        col += mix(midCyan, hotGold, 0.4) * fresnel * (0.95 + uPortalActive * 0.75);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const planetGroup = new THREE.Group();
  planetGroup.position.y = observatoryCenterY;
  const planetOrb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), plasmaMat);
  planetGroup.add(planetOrb);

  const planetRing = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.48, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  planetRing.rotation.x = Math.PI * 0.42;
  planetRing.rotation.y = 0.28;
  planetGroup.add(planetRing);
  group.add(planetGroup);

  // 6. BIFROST / ASTRAL SKY PORTAL BEAM (Fires straight skyward when rings align!)
  const beamUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.12 },
  };
  const portalBeamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      void main() {
        float edge = pow(abs(vNormalView.z), 1.3);
        float helixA = sin(vUv.x * 18.8495 - vUv.y * 12.0 + uTime * 5.2) * 0.5 + 0.5;
        float helixB = cos(vUv.x * 12.566 + vUv.y * 8.0 - uTime * 3.8) * 0.5 + 0.5;
        float pulse = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        vec3 col = mix(vec3(0.14, 0.82, 1.0), vec3(1.0, 0.76, 0.26), pow(helixA, 2.2) * 0.65);
        float alpha = edge * pulse * (0.35 + helixA * helixB * 0.65) * uIntensity;
        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
  });

  const skyBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.72, 34, 24, 1, true),
    portalBeamMat,
  );
  skyBeam.position.y = observatoryCenterY + 17.0;
  group.add(skyBeam);

  const innerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 34, 16, 1, true),
    portalBeamMat,
  );
  innerBeam.position.y = observatoryCenterY + 17.0;
  group.add(innerBeam);

  const observatoryLight = new THREE.PointLight(0x38bdf8, 4.5, 22, 1.4);
  observatoryLight.position.set(0, 8.2, 0);
  group.add(observatoryLight);

  const hitTarget = createHitBox(17, 15, 18, 'zaisan-memorial');
  hitTarget.position.set(0, 6.8, -1.5);
  group.add(hitTarget);

  let portalActive = false;
  let portalBlend = 0;

  return {
    id: 'zaisan-memorial',
    group,
    hitTarget,
    triggerAction: () => {
      portalActive = !portalActive;
      soundFX.playHarmonicPulse();
    },
    update: (dt, elapsed) => {
      portalBlend = THREE.MathUtils.damp(portalBlend, portalActive ? 1.0 : 0.0, 2.4, dt);

      waterfallUniforms.uTime.value = elapsed;
      waterfallUniforms.uPortalActive.value = portalBlend;
      plasmaUniforms.uTime.value = elapsed;
      plasmaUniforms.uPortalActive.value = portalBlend;
      beamUniforms.uTime.value = elapsed;
      beamUniforms.uIntensity.value = 0.08 + portalBlend * 1.05;

      skyBeam.visible = beamUniforms.uIntensity.value > 0.05;
      innerBeam.visible = skyBeam.visible;

      // Smoothly align Armillary gimbal rings coplanar when portal activates, otherwise graceful tilted orbit
      const spinBoost = 1.0 + portalBlend * 2.8;
      gimbal1.rotation.x = THREE.MathUtils.damp(
        gimbal1.rotation.x,
        portalActive ? Math.PI / 2 : 0.35 + Math.sin(elapsed * 0.42) * 0.45,
        2.6,
        dt,
      );
      gimbal1.rotation.y += dt * 0.48 * spinBoost;

      gimbal2.rotation.z = THREE.MathUtils.damp(
        gimbal2.rotation.z,
        portalActive ? 0.0 : 0.52 + Math.cos(elapsed * 0.55) * 0.4,
        2.6,
        dt,
      );
      gimbal2.rotation.x = THREE.MathUtils.damp(
        gimbal2.rotation.x,
        portalActive ? Math.PI / 2 : -0.45,
        2.6,
        dt,
      );
      gimbal2.rotation.y -= dt * 0.72 * spinBoost;

      gimbal3.rotation.x = THREE.MathUtils.damp(
        gimbal3.rotation.x,
        portalActive ? Math.PI / 2 : 0.78,
        2.8,
        dt,
      );
      gimbal3.rotation.z += dt * 1.15 * spinBoost;

      // Gently levitating Plasma Planet Core
      planetGroup.position.y = observatoryCenterY + Math.sin(elapsed * 1.65) * 0.16;
      planetGroup.rotation.y += dt * (0.45 + portalBlend * 0.9);
      planetRing.rotation.z += dt * 0.65;

      // Plunge pool splash rings & rising mist spray
      for (let m = 0; m < mistRings.length; m++) {
        const wave = (elapsed * 1.35 + m * 0.5) % 1;
        mistRings[m].scale.setScalar(0.55 + wave * 0.95);
      }
      const posAttr = mistGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < mistCount; i++) {
        const seed = mistSeeds[i];
        const cycle = (elapsed * seed.speed * 0.55 + seed.offset) % 1;
        const rad = 0.25 + cycle * 1.15;
        posAttr.setXYZ(
          i,
          seed.side + Math.cos(seed.angle + elapsed * 0.6) * rad,
          0.45 + Math.sin(cycle * Math.PI) * 1.35,
          -10.65 + Math.sin(seed.angle + elapsed * 0.6) * rad,
        );
      }
      posAttr.needsUpdate = true;

      observatoryLight.intensity = 4.2 + portalBlend * 10.5 + Math.sin(elapsed * 4.5) * 0.5;
      observatoryLight.color.setHex(portalActive ? 0x67e8f9 : 0x38bdf8);
      eldritchGoldMat.emissiveIntensity = 1.2 + portalBlend * 1.3 + Math.sin(elapsed * 3.0) * 0.2;
      plungeWaterMat.emissiveIntensity = 0.8 + portalBlend * 0.9;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/**
 * Helper: Builds a smooth elliptical lofted tube along a 3D curve with custom (rx, ry) cross-section scaling.
 * Ideal for organic anatomical bronze sculpture (equestrian torso, neck, head, limbs, mane, tail, coat).
 */
function createLoftedCurveGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (t: number) => [number, number],
  capEnds = true,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Stabilize frame orientation with world-up reference when tangent isn't vertical
  const worldUp = new THREE.Vector3(0, 1, 0);
  const fallbackSide = new THREE.Vector3(1, 0, 0);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const tangent = frames.tangents[i];
    const [rx, ry] = radiusFn(t);

    if (Math.abs(tangent.dot(worldUp)) < 0.96) {
      b.crossVectors(tangent, worldUp).normalize();
      n.crossVectors(b, tangent).normalize();
    } else {
      n.crossVectors(fallbackSide, tangent).normalize();
      b.crossVectors(tangent, n).normalize();
    }

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(v);
      const sin = Math.sin(v);
      const vx = p.x + b.x * cos * rx + n.x * sin * ry;
      const vy = p.y + b.y * cos * rx + n.y * sin * ry;
      const vz = p.z + b.z * cos * rx + n.z * sin * ry;
      positions.push(vx, vy, vz);
      uvs.push(t, j / radialSegments);
    }
  }

  const ringStride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const d = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const bIdx = i * ringStride + (j + 1);
      indices.push(a, d, bIdx);
      indices.push(d, c, bIdx);
    }
  }

  if (capEnds) {
    const startCenterIdx = positions.length / 3;
    const p0 = curve.getPointAt(0);
    positions.push(p0.x, p0.y, p0.z);
    uvs.push(0, 0.5);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }

    const endCenterIdx = positions.length / 3;
    const p1 = curve.getPointAt(1);
    positions.push(p1.x, p1.y, p1.z);
    uvs.push(1, 0.5);
    const lastOffset = tubularSegments * ringStride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, lastOffset + j, lastOffset + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: Builds a sculpted rough-hewn craggy granite boulder pedestal matching the iconic Ulaanbaatar monument rock.
 */
function createCraggyBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(2.55, 3.25, 4.15, 14, 16, 20);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const hash = (x: number, y: number, z: number) => {
    const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return n - Math.floor(n);
  };

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Normalized height 0 (bottom) .. 1 (summit)
    const hNorm = THREE.MathUtils.clamp((y + 1.625) / 3.25, 0, 1);

    // Taper width & depth upward naturally like the real boulder
    const taperX = THREE.MathUtils.lerp(1.06, 0.68, Math.pow(hNorm, 1.15));
    const taperZ = THREE.MathUtils.lerp(1.04, 0.72, Math.pow(hNorm, 1.05));
    x *= taperX;
    z *= taperZ;

    // Slight forward crest step & natural rear slope at summit
    if (hNorm > 0.76) {
      const crest = (hNorm - 0.76) / 0.24;
      y -= Math.max(0, -z) * 0.16 * crest;
      y += Math.max(0, z) * 0.08 * crest;
    }

    // Multi-octave quarry fracture displacement (zero displacement at bottom base seam)
    const baseLock = THREE.MathUtils.smoothstep(hNorm, 0.02, 0.18);
    const broadFacet =
      Math.sin(y * 2.4 + z * 1.5) * 0.13 +
      Math.cos(x * 2.9 - y * 2.1) * 0.11 +
      Math.sin(z * 2.3 + x * 2.2) * 0.1;
    const sharpChisel = (hash(Math.round(x * 3), Math.round(y * 3), Math.round(z * 3)) - 0.5) * 0.16;

    // Keep side plaque zones and front stele niche slightly flatter for clean architectural insets
    const inFrontSteleZone = z > 1.2 && Math.abs(x) < 0.72 && hNorm > 0.08 && hNorm < 0.74;
    const inSidePlaqueZone = Math.abs(x) > 0.85 && Math.abs(z) < 1.15 && hNorm > 0.22 && hNorm < 0.64;
    const calmMask = inFrontSteleZone || inSidePlaqueZone ? 0.22 : 1.0;

    const disp = (broadFacet + sharpChisel) * baseLock * calmMask;
    const radialLen = Math.hypot(x, z) || 1;
    x += (x / radialLen) * disp;
    z += (z / radialLen) * disp * 0.85;
    if (hNorm > 0.92) {
      y += disp * 0.45;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * 2. Сүхбаатарын Хөшөө — Монгол Өвийн Хүрэл Цогцолбор
 * Authentic 3-step gray granite terrace with flowerbeds, 8 carved stone guardian lions linked by forged catenary chains,
 * 2-tier reddish porphyry base, rough-hewn pale granite craggy boulder with front arched Soyombo & Mongolian-script stele
 * + side bronze bas-reliefs, and an anatomically lofted bronze equestrian statue of D. Sukhbaatar.
 */
export function createSukhbaatarStatue(maxAnisotropy: number): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'sukhbaatar-statue';
  group.position.set(0, 0, -28);

  const stoneMaps = createArchitecturalPlinthMaps(maxAnisotropy);
  const boulderMaps = createBoulderGraniteMaps(maxAnisotropy);
  const steleMaps = createSukhbaatarSteleMaps(maxAnisotropy);
  const reliefMaps = createMonumentReliefMaps(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);

  const grayTerraceMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0x9aa3af,
    roughness: 0.76,
    metalness: 0.08,
  });
  const porphyryMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0x6f3934,
    roughness: 0.58,
    metalness: 0.1,
  });
  const boulderMat = new THREE.MeshStandardMaterial({
    map: boulderMaps.map,
    normalMap: boulderMaps.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    color: 0xe3d5c8,
    roughness: 0.88,
    metalness: 0.04,
  });
  const carvedLionMat = new THREE.MeshStandardMaterial({
    map: boulderMaps.map,
    normalMap: boulderMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xded4c8,
    roughness: 0.78,
    metalness: 0.06,
  });
  const steleMat = new THREE.MeshStandardMaterial({
    map: steleMaps.map,
    normalMap: steleMaps.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.52,
    metalness: 0.08,
  });
  const bronzeReliefMat = new THREE.MeshPhysicalMaterial({
    map: reliefMaps.map,
    normalMap: reliefMaps.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.42,
    metalness: 0.84,
    clearcoat: 0.25,
  });
  const patinatedBronzeMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0x6c5942,
    roughness: 0.36,
    metalness: 0.88,
    clearcoat: 0.32,
    clearcoatRoughness: 0.35,
  });
  const burnishedBronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0x9c7b4d,
    roughness: 0.28,
    metalness: 0.92,
    clearcoat: 0.4,
  });
  const forgedChainMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    roughness: 0.45,
    metalness: 0.85,
  });
  const planterSoilMat = new THREE.MeshStandardMaterial({
    color: 0x2b241d,
    roughness: 0.95,
  });
  const leafBedMat = new THREE.MeshStandardMaterial({
    color: 0x2d5a34,
    roughness: 0.86,
  });

  // 1. Wide 3-Step Gray Granite Terrace & Surrounding Colorful Flowerbed Planter
  const outerCurb = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.24, 11.0), grayTerraceMat);
  outerCurb.position.y = 0.12;
  outerCurb.receiveShadow = true;
  group.add(outerCurb);

  const flowerSoil = new THREE.Mesh(new THREE.BoxGeometry(8.36, 0.04, 10.56), planterSoilMat);
  flowerSoil.position.y = 0.245;
  group.add(flowerSoil);

  // Instanced flower blossoms (purple, marigold yellow, crimson) & foliage around the outer garden border
  const blossomGeo = new THREE.DodecahedronGeometry(0.085, 0);
  const blossomMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.02 });
  const flowerCoords: [number, number, number][] = [];
  const palette = [0x7c3aed, 0xa855f7, 0xfacc15, 0xf97316, 0xe11d48];
  let seed = 1;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 160; i++) {
    const side = i % 4;
    let fx = 0;
    let fz = 0;
    if (side === 0) {
      fx = (rnd() - 0.5) * 8.0;
      fz = 4.92 + (rnd() - 0.5) * 0.42;
    } else if (side === 1) {
      fx = (rnd() - 0.5) * 8.0;
      fz = -4.92 + (rnd() - 0.5) * 0.42;
    } else if (side === 2) {
      fx = 3.92 + (rnd() - 0.5) * 0.42;
      fz = (rnd() - 0.5) * 9.8;
    } else {
      fx = -3.92 + (rnd() - 0.5) * 0.42;
      fz = (rnd() - 0.5) * 9.8;
    }
    flowerCoords.push([fx, 0.31 + rnd() * 0.06, fz]);
  }
  const flowerMesh = new THREE.InstancedMesh(blossomGeo, blossomMat, flowerCoords.length);
  const leafTuftGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const leafMesh = new THREE.InstancedMesh(leafTuftGeo, leafBedMat, flowerCoords.length);
  const tmpColor = new THREE.Color();
  flowerCoords.forEach(([fx, fy, fz], idx) => {
    _dummy.position.set(fx, fy, fz);
    _dummy.scale.setScalar(0.85 + rnd() * 0.5);
    _dummy.rotation.set(rnd(), rnd(), rnd());
    _dummy.updateMatrix();
    flowerMesh.setMatrixAt(idx, _dummy.matrix);
    tmpColor.setHex(palette[idx % palette.length]);
    flowerMesh.setColorAt(idx, tmpColor);

    _dummy.position.set(fx, fy - 0.05, fz);
    _dummy.scale.set(1.25, 0.55, 1.25);
    _dummy.updateMatrix();
    leafMesh.setMatrixAt(idx, _dummy.matrix);
  });
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  leafMesh.instanceMatrix.needsUpdate = true;
  group.add(leafMesh, flowerMesh);

  // 3 stepped granite terrace slabs inside the flowerbed
  const terraceTiers = [
    { w: 7.45, h: 0.2, d: 9.65, y: 0.34 },
    { w: 6.75, h: 0.2, d: 8.95, y: 0.54 },
    { w: 6.05, h: 0.22, d: 8.25, y: 0.75 },
  ];
  terraceTiers.forEach((t) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), grayTerraceMat);
    slab.position.y = t.y;
    slab.receiveShadow = true;
    slab.castShadow = true;
    group.add(slab);
  });

  // 2. 8 Sculpted Chiseled Stone Guardian Lions (Арслан) + Heavy Forged Catenary Chains
  const lionCoords: { x: number; z: number; rotY: number }[] = [
    { x: -2.72, z: 3.82, rotY: Math.PI * 0.22 },
    { x: 0, z: 3.82, rotY: 0 },
    { x: 2.72, z: 3.82, rotY: -Math.PI * 0.22 },
    { x: 2.72, z: 0, rotY: Math.PI * 0.5 },
    { x: 2.72, z: -3.82, rotY: Math.PI * 0.78 },
    { x: 0, z: -3.82, rotY: Math.PI },
    { x: -2.72, z: -3.82, rotY: -Math.PI * 0.78 },
    { x: -2.72, z: 0, rotY: -Math.PI * 0.5 },
  ];

  // Carved beveled body profile of seated Mongolian guardian lion
  const lionBodyShape = new THREE.Shape();
  lionBodyShape.moveTo(-0.22, 0.0);
  lionBodyShape.lineTo(0.22, 0.0);
  lionBodyShape.lineTo(0.24, 0.14);
  lionBodyShape.lineTo(0.18, 0.34); // puffed proud chest
  lionBodyShape.lineTo(0.11, 0.42); // neck base
  lionBodyShape.lineTo(-0.08, 0.38); // arched spine
  lionBodyShape.lineTo(-0.2, 0.22); // seated haunches
  lionBodyShape.closePath();
  const lionBodyGeo = new THREE.ExtrudeGeometry(lionBodyShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  lionBodyGeo.translate(0, 0, -0.11);
  lionBodyGeo.rotateY(-Math.PI / 2);

  // Carved muscular tucked hind thigh plates
  const lionThighShape = new THREE.Shape();
  lionThighShape.moveTo(-0.18, 0.0);
  lionThighShape.lineTo(0.02, 0.0);
  lionThighShape.lineTo(0.06, 0.12);
  lionThighShape.lineTo(-0.04, 0.25);
  lionThighShape.lineTo(-0.19, 0.16);
  lionThighShape.closePath();
  const lionThighGeo = new THREE.ExtrudeGeometry(lionThighShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  lionThighGeo.translate(0, 0, -0.0275);
  lionThighGeo.rotateY(-Math.PI / 2);

  // Carved lion head profile (chiseled skull + projecting snout + fierce open jaw)
  const lionHeadShape = new THREE.Shape();
  lionHeadShape.moveTo(-0.09, 0.0);
  lionHeadShape.lineTo(0.08, 0.0); // lower jaw
  lionHeadShape.lineTo(0.15, 0.04); // chin
  lionHeadShape.lineTo(0.11, 0.08); // mouth gap
  lionHeadShape.lineTo(0.165, 0.11); // upper muzzle
  lionHeadShape.lineTo(0.145, 0.175); // nose bridge
  lionHeadShape.lineTo(0.09, 0.22); // brow ridge
  lionHeadShape.lineTo(-0.02, 0.24); // crown
  lionHeadShape.lineTo(-0.11, 0.17); // occiput
  lionHeadShape.closePath();
  const lionHeadGeo = new THREE.ExtrudeGeometry(lionHeadShape, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  lionHeadGeo.translate(0, 0, -0.075);
  lionHeadGeo.rotateY(-Math.PI / 2);

  const lionPlinthGeo = new THREE.BoxGeometry(0.62, 0.36, 0.62);
  const lionCapGeo = new THREE.BoxGeometry(0.56, 0.08, 0.56);
  const lionForelegGeo = new THREE.CylinderGeometry(0.055, 0.046, 0.34, 6);
  const lionPawGeo = new THREE.BoxGeometry(0.1, 0.055, 0.13);
  const lionToeGeo = new THREE.BoxGeometry(0.024, 0.036, 0.045);
  const lionCurlGeo = new THREE.TorusGeometry(0.036, 0.018, 5, 8);
  const lionBrowGeo = new THREE.BoxGeometry(0.17, 0.036, 0.055);
  const lionSnoutPadGeo = new THREE.BoxGeometry(0.13, 0.055, 0.07);
  const lionFangGeo = new THREE.ConeGeometry(0.013, 0.042, 4);
  const lionEarGeo = new THREE.ConeGeometry(0.038, 0.07, 4);
  const lionTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, -0.2),
    new THREE.Vector3(0, 0.2, -0.28),
    new THREE.Vector3(0, 0.34, -0.22),
    new THREE.Vector3(0, 0.4, -0.15),
  ]);
  const lionTailGeo = createLoftedCurveGeometry(lionTailCurve, 10, 6, (t) => [
    0.028 + Math.sin(t * Math.PI) * 0.022,
    0.032 + Math.sin(t * Math.PI) * 0.022,
  ]);

  lionCoords.forEach(({ x, z, rotY }) => {
    const lionPedestal = new THREE.Mesh(lionPlinthGeo, grayTerraceMat);
    lionPedestal.position.set(x, 1.04, z);
    lionPedestal.castShadow = true;
    lionPedestal.receiveShadow = true;
    group.add(lionPedestal);

    const lionCap = new THREE.Mesh(lionCapGeo, carvedLionMat);
    lionCap.position.set(x, 1.25, z);
    group.add(lionCap);

    const lion = new THREE.Group();
    lion.position.set(x, 1.29, z);
    lion.rotation.y = rotY;

    const body = new THREE.Mesh(lionBodyGeo, carvedLionMat);
    body.castShadow = true;
    lion.add(body);

    // Chiseled haunches + planted forelegs + 3-claw paws
    [-1, 1].forEach((side) => {
      const thigh = new THREE.Mesh(lionThighGeo, carvedLionMat);
      thigh.position.set(side * 0.125, 0.0, -0.02);
      thigh.castShadow = true;
      lion.add(thigh);

      const leg = new THREE.Mesh(lionForelegGeo, carvedLionMat);
      leg.position.set(side * 0.11, 0.18, 0.16);
      leg.rotation.x = -0.12;
      leg.castShadow = true;
      lion.add(leg);

      const paw = new THREE.Mesh(lionPawGeo, carvedLionMat);
      paw.position.set(side * 0.11, 0.028, 0.21);
      lion.add(paw);

      [-0.032, 0, 0.032].forEach((tx) => {
        const toe = new THREE.Mesh(lionToeGeo, carvedLionMat);
        toe.position.set(side * 0.11 + tx, 0.022, 0.275);
        lion.add(toe);
      });

      const ear = new THREE.Mesh(lionEarGeo, carvedLionMat);
      ear.position.set(side * 0.095, 0.61, 0.08);
      ear.rotation.z = -side * 0.45;
      lion.add(ear);
    });

    // Sculpted Fierce Lion Head, Brow, Snout & Roaring Fangs
    const headMesh = new THREE.Mesh(lionHeadGeo, carvedLionMat);
    headMesh.position.set(0, 0.39, 0.1);
    headMesh.castShadow = true;
    lion.add(headMesh);

    const brow = new THREE.Mesh(lionBrowGeo, carvedLionMat);
    brow.position.set(0, 0.56, 0.22);
    brow.rotation.x = 0.22;
    lion.add(brow);

    const snoutPad = new THREE.Mesh(lionSnoutPadGeo, carvedLionMat);
    snoutPad.position.set(0, 0.495, 0.25);
    lion.add(snoutPad);

    [-0.04, 0.04].forEach((fx) => {
      const upperFang = new THREE.Mesh(lionFangGeo, carvedLionMat);
      upperFang.position.set(fx, 0.46, 0.265);
      upperFang.rotation.x = Math.PI;
      lion.add(upperFang);
    });

    // Traditional Mongolian Spiral-Curl Mane Rosettes framing head & neck
    for (let m = 0; m < 10; m++) {
      const angle = -Math.PI * 0.72 + (m / 9) * Math.PI * 1.44;
      const curl = new THREE.Mesh(lionCurlGeo, carvedLionMat);
      curl.position.set(
        Math.sin(angle) * 0.145,
        0.5 + Math.cos(angle) * 0.145,
        0.065 - Math.abs(Math.sin(angle)) * 0.025,
      );
      curl.rotation.y = Math.sin(angle) * 0.45;
      lion.add(curl);
    }
    for (let c = 0; c < 5; c++) {
      const a = -Math.PI * 0.45 + (c / 4) * Math.PI * 0.9;
      const chestCurl = new THREE.Mesh(lionCurlGeo, carvedLionMat);
      chestCurl.position.set(Math.sin(a) * 0.125, 0.34, 0.19 - Math.abs(Math.sin(a)) * 0.04);
      chestCurl.rotation.x = 0.35;
      lion.add(chestCurl);
    }

    // Curled Carved Stone Tail sweeping up the spine
    const tail = new THREE.Mesh(lionTailGeo, carvedLionMat);
    lion.add(tail);

    group.add(lion);
  });

  // Heavy forged-iron catenary chains linking the 8 stone lions
  const linkRingGeo = new THREE.TorusGeometry(0.038, 0.012, 5, 10);
  for (let i = 0; i < lionCoords.length; i++) {
    const a = lionCoords[i];
    const b = lionCoords[(i + 1) % lionCoords.length];
    const p1 = new THREE.Vector3(a.x, 1.42, a.z);
    const p2 = new THREE.Vector3(b.x, 1.42, b.z);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    mid.y = 1.04;
    const spanCurve = new THREE.CatmullRomCurve3([p1, mid, p2]);
    const chainCable = new THREE.Mesh(
      new THREE.TubeGeometry(spanCurve, 14, 0.022, 6, false),
      forgedChainMat,
    );
    group.add(chainCable);

    for (let k = 1; k <= 7; k++) {
      const linkPos = spanCurve.getPointAt(k / 8);
      const link = new THREE.Mesh(linkRingGeo, forgedChainMat);
      link.position.copy(linkPos);
      link.rotation.y = (k % 2) * (Math.PI / 2) + Math.atan2(p2.x - p1.x, p2.z - p1.z);
      group.add(link);
    }
  }

  // 3. 2-Tier Polished Red-Brown Porphyry Base
  const porphyryBase1 = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.68, 5.45), porphyryMat);
  porphyryBase1.position.y = 1.2;
  porphyryBase1.castShadow = true;
  porphyryBase1.receiveShadow = true;
  group.add(porphyryBase1);

  const porphyryBase2 = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.68, 4.65), porphyryMat);
  porphyryBase2.position.y = 1.88;
  porphyryBase2.castShadow = true;
  porphyryBase2.receiveShadow = true;
  group.add(porphyryBase2);

  // 4. Massive Rough-Hewn Pale Granite Craggy Boulder Pedestal
  const boulderGeo = createCraggyBoulderGeometry();
  const boulderMesh = new THREE.Mesh(boulderGeo, boulderMat);
  boulderMesh.position.y = 3.84;
  boulderMesh.castShadow = true;
  boulderMesh.receiveShadow = true;
  group.add(boulderMesh);

  const rearButtress = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), boulderMat);
  rearButtress.position.set(0, 2.95, -1.68);
  rearButtress.scale.set(1.15, 1.35, 0.92);
  rearButtress.rotation.set(0.25, 0.4, 0.15);
  rearButtress.castShadow = true;
  group.add(rearButtress);

  // 5. Front Arched Soyombo & Vertical Mongolian Script Stele (+Z Face)
  const steleShape = new THREE.Shape();
  const sw = 0.64;
  const sh = 1.48;
  steleShape.moveTo(-sw, 0);
  steleShape.lineTo(sw, 0);
  steleShape.lineTo(sw, sh);
  steleShape.absarc(0, sh, sw, 0, Math.PI, false);
  steleShape.closePath();

  const steleFrameGeo = new THREE.ExtrudeGeometry(steleShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  const steleFrame = new THREE.Mesh(steleFrameGeo, carvedLionMat);
  steleFrame.position.set(0, 2.24, 1.82);
  steleFrame.castShadow = true;
  group.add(steleFrame);

  const steleFaceGeo = new THREE.ShapeGeometry(steleShape, 20);
  const fPos = steleFaceGeo.attributes.position as THREE.BufferAttribute;
  const fUv = steleFaceGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const px = fPos.getX(i);
    const py = fPos.getY(i);
    fUv.setXY(i, (px + sw) / (sw * 2), py / (sh + sw));
  }
  fUv.needsUpdate = true;
  const steleFace = new THREE.Mesh(steleFaceGeo, steleMat);
  steleFace.position.set(0, 2.24, 2.045);
  group.add(steleFace);

  // 6. Side Dark Bronze Bas-Relief Frieze Plaques (-X and +X Flanks of Boulder)
  [-1, 1].forEach((side) => {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.18, 2.38), carvedLionMat);
    bezel.position.set(side * 1.15, 3.68, -0.05);
    bezel.rotation.z = side * 0.14;
    group.add(bezel);

    const relief = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), bronzeReliefMat);
    relief.position.set(side * 1.245, 3.68, -0.05);
    relief.rotation.set(0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    relief.rotateX(-0.14);
    group.add(relief);
  });

  // 7. Heroic Anatomically Sculpted Bronze Horse & Rider Statue (facing South +Z)
  const statueGroup = new THREE.Group();
  statueGroup.position.set(0, 5.25, -0.12);

  // 7a. Sculpted Horse Torso (Asymmetric Anatomical Cross-Section: sharp spine/withers, broad ribcage, tucked flank)
  const buildHorseTorsoGeometry = (): THREE.BufferGeometry => {
    const stations = [
      { z: -1.24, y: 0.78, w: 0.18, top: 0.16, bot: 0.14 }, // tailhead / rump tip
      { z: -1.04, y: 0.84, w: 0.34, top: 0.26, bot: 0.28 }, // muscular croup
      { z: -0.74, y: 0.88, w: 0.37, top: 0.25, bot: 0.32 }, // hindquarters / hip
      { z: -0.36, y: 0.92, w: 0.33, top: 0.21, bot: 0.31 }, // loin / saddle dip
      { z: 0.04, y: 1.02, w: 0.38, top: 0.26, bot: 0.37 }, // deep ribcage barrel
      { z: 0.44, y: 1.16, w: 0.39, top: 0.34, bot: 0.39 }, // withers & girth
      { z: 0.78, y: 1.26, w: 0.35, top: 0.31, bot: 0.38 }, // broad pectoral chest
      { z: 0.98, y: 1.32, w: 0.22, top: 0.2, bot: 0.25 }, // chest prow
      { z: 1.06, y: 1.34, w: 0.08, top: 0.08, bot: 0.09 }, // front cap
    ];
    const radSegs = 20;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const u = i / (stations.length - 1);
      for (let j = 0; j <= radSegs; j++) {
        const theta = (j / radSegs) * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        // Sculpted anatomical silhouette: pinched dorsal ridge at top, broad rib flank, cleft chest bottom
        let vx = sinT * s.w;
        const vyRel = cosT >= 0 ? Math.pow(cosT, 0.85) * s.top : -Math.pow(-cosT, 0.9) * s.bot;
        // Subtle spinal furrow & pectoral breastbone cleft
        if (i >= 5 && cosT < -0.5) {
          vx *= 1.08;
        }
        const ridgePinch = cosT > 0.75 ? 0.72 : 1.0;
        positions.push(vx * ridgePinch, s.y + vyRel, s.z);
        uvs.push(u, j / radSegs);
      }
    }

    const stride = radSegs + 1;
    for (let i = 0; i < stations.length - 1; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };
  const horseTorso = new THREE.Mesh(buildHorseTorsoGeometry(), patinatedBronzeMat);
  horseTorso.castShadow = true;
  statueGroup.add(horseTorso);

  // Chiseled Shoulder Blades (дал) & Hindquarter Thighs (гуя) extruded organically onto flanks
  const shoulderFlankShape = new THREE.Shape();
  shoulderFlankShape.moveTo(0.28, 1.46);
  shoulderFlankShape.lineTo(0.56, 1.54);
  shoulderFlankShape.lineTo(0.84, 1.24);
  shoulderFlankShape.lineTo(0.68, 0.96);
  shoulderFlankShape.lineTo(0.32, 1.06);
  shoulderFlankShape.closePath();
  const shoulderFlankGeo = new THREE.ExtrudeGeometry(shoulderFlankShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  shoulderFlankGeo.translate(0, 0, -0.07);
  shoulderFlankGeo.rotateY(-Math.PI / 2);

  const thighFlankShape = new THREE.Shape();
  thighFlankShape.moveTo(-1.12, 0.98);
  thighFlankShape.lineTo(-0.62, 1.02);
  thighFlankShape.lineTo(-0.56, 0.62);
  thighFlankShape.lineTo(-0.98, 0.56);
  thighFlankShape.closePath();
  const thighFlankGeo = new THREE.ExtrudeGeometry(thighFlankShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  thighFlankGeo.translate(0, 0, -0.08);
  thighFlankGeo.rotateY(-Math.PI / 2);

  [-1, 1].forEach((side) => {
    const shBlade = new THREE.Mesh(shoulderFlankGeo, patinatedBronzeMat);
    shBlade.position.x = side * 0.29;
    shBlade.castShadow = true;
    statueGroup.add(shBlade);

    const thMuscle = new THREE.Mesh(thighFlankGeo, patinatedBronzeMat);
    thMuscle.position.x = side * 0.27;
    thMuscle.castShadow = true;
    statueGroup.add(thMuscle);
  });

  // Arched Muscular Horse Neck (Crest-pinched profile)
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.26, 0.68),
    new THREE.Vector3(0, 1.68, 0.88),
    new THREE.Vector3(0, 2.06, 1.05),
    new THREE.Vector3(0, 2.28, 1.12),
  ]);
  const horseNeckGeo = createLoftedCurveGeometry(neckCurve, 16, 12, (t) => [
    THREE.MathUtils.lerp(0.26, 0.125, t),
    THREE.MathUtils.lerp(0.36, 0.18, t),
  ]);
  const horseNeck = new THREE.Mesh(horseNeckGeo, patinatedBronzeMat);
  horseNeck.castShadow = true;
  statueGroup.add(horseNeck);

  // Chiseled Sculpted Horse Skull/Head (beveled cranium, nasal bridge, flared muzzle & parted roaring jaw!)
  const upperHeadShape = new THREE.Shape();
  upperHeadShape.moveTo(1.0, 2.28); // poll
  upperHeadShape.lineTo(1.16, 2.38); // forehead crest
  upperHeadShape.lineTo(1.42, 2.2); // nasal bridge
  upperHeadShape.lineTo(1.62, 2.04); // flared nostril / muzzle top
  upperHeadShape.lineTo(1.57, 1.97); // upper lip
  upperHeadShape.lineTo(1.36, 2.04); // mouth cleft
  upperHeadShape.lineTo(1.18, 2.08); // cheek
  upperHeadShape.lineTo(0.98, 2.18); // throatlatch
  upperHeadShape.closePath();
  const upperHeadGeo = new THREE.ExtrudeGeometry(upperHeadShape, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.048,
    bevelSize: 0.036,
    bevelSegments: 2,
  });
  upperHeadGeo.translate(0, 0, -0.075);
  upperHeadGeo.rotateY(-Math.PI / 2);
  const horseHeadMesh = new THREE.Mesh(upperHeadGeo, patinatedBronzeMat);
  horseHeadMesh.castShadow = true;
  statueGroup.add(horseHeadMesh);

  // Parted Lower Jaw (matching roaring expression in reference Photo 1)
  const lowerJawShape = new THREE.Shape();
  lowerJawShape.moveTo(1.12, 2.13);
  lowerJawShape.lineTo(1.25, 2.05);
  lowerJawShape.lineTo(1.52, 1.93);
  lowerJawShape.lineTo(1.48, 1.88);
  lowerJawShape.lineTo(1.2, 1.97);
  lowerJawShape.lineTo(1.06, 2.09);
  lowerJawShape.closePath();
  const lowerJawGeo = new THREE.ExtrudeGeometry(lowerJawShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  lowerJawGeo.translate(0, 0, -0.055);
  lowerJawGeo.rotateY(-Math.PI / 2);
  statueGroup.add(new THREE.Mesh(lowerJawGeo, patinatedBronzeMat));

  // Cheekbone ridges, brow & hollow-carved pointed ears
  [-0.088, 0.088].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.14), patinatedBronzeMat);
    cheek.position.set(cx, 2.14, 1.18);
    cheek.rotation.x = 0.5;
    statueGroup.add(cheek);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.17, 4), patinatedBronzeMat);
    ear.position.set(cx * 0.85, 2.43, 1.1);
    ear.rotation.x = 0.3;
    ear.rotation.z = -Math.sign(cx) * 0.2;
    statueGroup.add(ear);
  });

  // Sculpted Multi-Lock Wind-Swept Mane cascading down right side of neck
  for (let m = 0; m < 6; m++) {
    const yTop = 2.32 - m * 0.16;
    const zTop = 1.06 - m * 0.08;
    const lockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, yTop, zTop),
      new THREE.Vector3(0.11 + (m % 2) * 0.03, yTop - 0.11, zTop - 0.06),
      new THREE.Vector3(0.15, yTop - 0.24, zTop - 0.16),
    ]);
    statueGroup.add(
      new THREE.Mesh(
        createLoftedCurveGeometry(lockCurve, 7, 5, (t) => [0.042 * (1 - t * 0.65), 0.024 * (1 - t * 0.6)]),
        patinatedBronzeMat,
      ),
    );
  }

  // Dramatic Multi-Strand Flowing Bronze Tail sweeping onto rear rock slope
  [
    { dx: 0, dz: 0, s: 1.0 },
    { dx: -0.055, dz: -0.03, s: 0.72 },
    { dx: 0.055, dz: -0.02, s: 0.72 },
  ].forEach((tr) => {
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tr.dx * 0.4, 0.88, -1.2),
      new THREE.Vector3(tr.dx, 0.76, -1.52 + tr.dz),
      new THREE.Vector3(tr.dx * 1.4, 0.42, -1.8 + tr.dz),
      new THREE.Vector3(tr.dx * 1.6, 0.04, -1.98 + tr.dz),
    ]);
    const strand = new THREE.Mesh(
      createLoftedCurveGeometry(tCurve, 14, 7, (t) => [
        (0.055 + Math.sin(t * Math.PI) * 0.045) * tr.s,
        (0.075 + Math.sin(t * Math.PI) * 0.05) * tr.s,
      ]),
      patinatedBronzeMat,
    );
    strand.castShadow = true;
    statueGroup.add(strand);
  });

  // Anatomically Jointed Equine Legs (Sharp Knee/Hock/Fetlock Joints & Flared Hooves)
  const buildEquineLeg = (pts: THREE.Vector3[], radii: number[]) => {
    const legCurve = new THREE.CatmullRomCurve3(pts);
    const legMesh = new THREE.Mesh(
      createLoftedCurveGeometry(legCurve, 18, 9, (t) => {
        const idx = t * (radii.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(radii.length - 1, i0 + 1);
        const r = THREE.MathUtils.lerp(radii[i0], radii[i1], idx - i0);
        return [r * 0.92, r * 1.15];
      }),
      patinatedBronzeMat,
    );
    legMesh.castShadow = true;
    statueGroup.add(legMesh);

    const endPt = pts[pts.length - 1];
    const prevPt = pts[pts.length - 2];
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.088, 0.095, 8), burnishedBronzeMat);
    hoof.position.copy(endPt);
    hoof.rotation.x = Math.atan2(endPt.z - prevPt.z, prevPt.y - endPt.y) * 0.35;
    statueGroup.add(hoof);
  };

  // Hind Legs: muscular gaskin -> sharp backward hock -> slim cannon -> fetlock -> hoof
  buildEquineLeg(
    [
      new THREE.Vector3(-0.22, 0.74, -0.88),
      new THREE.Vector3(-0.24, 0.44, -1.16), // hock
      new THREE.Vector3(-0.24, 0.18, -0.98), // fetlock
      new THREE.Vector3(-0.24, -0.02, -1.04), // hoof
    ],
    [0.155, 0.082, 0.064, 0.056],
  );
  buildEquineLeg(
    [
      new THREE.Vector3(0.22, 0.74, -0.8),
      new THREE.Vector3(0.24, 0.44, -1.0), // hock
      new THREE.Vector3(0.24, 0.19, -0.82), // fetlock
      new THREE.Vector3(0.24, -0.02, -0.87), // hoof
    ],
    [0.155, 0.082, 0.064, 0.056],
  );

  // Right Foreleg: forearm -> carpus knee -> slim cannon -> fetlock -> planted/advancing hoof
  buildEquineLeg(
    [
      new THREE.Vector3(0.22, 1.14, 0.66),
      new THREE.Vector3(0.24, 0.74, 0.86), // knee
      new THREE.Vector3(0.23, 0.34, 0.96), // fetlock
      new THREE.Vector3(0.23, 0.06, 1.05), // hoof
    ],
    [0.145, 0.074, 0.06, 0.054],
  );

  // Left Foreleg: raised high & bent sharply at knee (signature Sukhbaatar silhouette)
  buildEquineLeg(
    [
      new THREE.Vector3(-0.22, 1.16, 0.68),
      new THREE.Vector3(-0.24, 1.24, 1.16), // raised knee
      new THREE.Vector3(-0.24, 0.9, 1.32), // bent fetlock
      new THREE.Vector3(-0.24, 0.72, 1.17), // curled hoof
    ],
    [0.145, 0.075, 0.06, 0.054],
  );

  // Ornate Mongolian Saddle (Эмээл), Scalloped Flaps, Breastplate & Bridle
  const saddleBlanket = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.82), patinatedBronzeMat);
  saddleBlanket.position.set(0, 1.18, -0.14);
  saddleBlanket.rotation.x = -0.22;
  statueGroup.add(saddleBlanket);

  [-0.4, 0.4].forEach((fx) => {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.48), burnishedBronzeMat);
    flap.position.set(fx, 1.04, -0.1);
    flap.rotation.z = Math.sign(fx) * 0.25;
    statueGroup.add(flap);
  });

  const saddleSeat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.56), burnishedBronzeMat);
  saddleSeat.position.set(0, 1.27, -0.14);
  saddleSeat.rotation.x = -0.22;
  statueGroup.add(saddleSeat);

  [-0.36, 0.08].forEach((pz) => {
    const pommel = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.036, 6, 12, Math.PI),
      burnishedBronzeMat,
    );
    pommel.position.set(0, 1.32 - pz * 0.2, pz);
    statueGroup.add(pommel);
  });

  // Chest breastplate strap + medallion
  const breastCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 1.26, 0.4),
    new THREE.Vector3(0, 1.18, 0.98),
    new THREE.Vector3(0.34, 1.26, 0.4),
  ]);
  statueGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(breastCurve, 12, 0.02, 5, false), burnishedBronzeMat),
  );
  const breastBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 10), burnishedBronzeMat);
  breastBoss.position.set(0, 1.18, 0.99);
  breastBoss.rotation.x = Math.PI / 2;
  statueGroup.add(breastBoss);

  // Bridle headstall & reins
  const muzzleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.015, 6, 12), burnishedBronzeMat);
  muzzleStrap.position.set(0, 2.04, 1.48);
  muzzleStrap.rotation.x = 0.65;
  statueGroup.add(muzzleStrap);

  [-0.11, 0.11].forEach((rx) => {
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, 2.0, 1.45),
      new THREE.Vector3(rx * 1.4, 1.66, 0.78),
      new THREE.Vector3(-0.24, 1.88, 0.18),
    ]);
    statueGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(reinCurve, 10, 0.014, 5, false), burnishedBronzeMat),
    );
  });

  // 7b. Heroic Sculpted Damdin Sukhbaatar Rider (Chiseled Draped Deel, Sculpted Face & Hat, Articulated Hands)
  const riderGroup = new THREE.Group();
  riderGroup.position.set(0, 1.34, -0.14);

  // Sculpted Torso in Traditional Mongolian Deel (Broad Shoulders -> Cinched Waist, not a plain cylinder!)
  const buildDeelTorsoGeo = (): THREE.BufferGeometry => {
    const rings = [
      { y: 0.36, z: 0.03, rx: 0.21, rz: 0.17 }, // cinched waist
      { y: 0.54, z: 0.05, rx: 0.24, rz: 0.19 }, // ribcage
      { y: 0.76, z: 0.06, rx: 0.29, rz: 0.21 }, // broad chest
      { y: 0.94, z: 0.06, rx: 0.32, rz: 0.2 }, // squared shoulders
      { y: 1.03, z: 0.07, rx: 0.14, rz: 0.13 }, // upright collar base
      { y: 1.11, z: 0.07, rx: 0.11, rz: 0.11 }, // stand-up Mongolian collar (босоо зах)
    ];
    const segs = 18;
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const fold = i < 4 ? Math.sin(a * 5 + i * 0.7) * 0.012 : 0;
        pos.push(Math.sin(a) * (r.rx + fold), r.y, r.z + Math.cos(a) * (r.rz + fold));
        uvs.push(j / segs, i / (rings.length - 1));
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        idx.push(a, d, b);
        idx.push(b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const deelTorso = new THREE.Mesh(buildDeelTorsoGeo(), patinatedBronzeMat);
  deelTorso.castShadow = true;
  riderGroup.add(deelTorso);

  // Diagonal Deel Overlap Lapel (Энгэр) & Chest Drapery Folds
  const lapelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 1.04, 0.19),
    new THREE.Vector3(0.14, 0.88, 0.25),
    new THREE.Vector3(0.12, 0.62, 0.24),
    new THREE.Vector3(0.08, 0.39, 0.2),
  ]);
  riderGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(lapelCurve, 10, 0.026, 6, false), burnishedBronzeMat),
  );

  // Multi-Panel Draped Lower Deel Coat Skirts (Front-Left, Front-Right, Sweeping Rear Drapes — NO cone cylinder!)
  [-1, 1].forEach((side) => {
    const flankPanelShape = new THREE.Shape();
    flankPanelShape.moveTo(0.08, 0.4);
    flankPanelShape.lineTo(-0.14, 0.4);
    flankPanelShape.lineTo(-0.28, -0.02);
    flankPanelShape.lineTo(0.16, -0.04);
    flankPanelShape.closePath();
    const flankPanelGeo = new THREE.ExtrudeGeometry(flankPanelShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    flankPanelGeo.translate(0, 0, -0.025);
    flankPanelGeo.rotateY(-Math.PI / 2);
    const panel = new THREE.Mesh(flankPanelGeo, patinatedBronzeMat);
    panel.position.set(side * 0.24, 0.0, 0.0);
    panel.rotation.z = side * 0.28;
    panel.castShadow = true;
    riderGroup.add(panel);
  });
  const rearCoatDrape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.09), patinatedBronzeMat);
  rearCoatDrape.position.set(0, 0.16, -0.18);
  rearCoatDrape.rotation.x = 0.45;
  riderGroup.add(rearCoatDrape);

  // Twisted Waist Sash (Бүс) & Fluttering Side Sash Ends
  const waistSash = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.042, 7, 14), burnishedBronzeMat);
  waistSash.position.set(0, 0.38, 0.03);
  waistSash.rotation.x = Math.PI / 2;
  riderGroup.add(waistSash);

  [-1, 1].forEach((s) => {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.36, 0.04),
      new THREE.Vector3(-0.26 - s * 0.02, 0.22, -0.04 - s * 0.05),
      new THREE.Vector3(-0.31 - s * 0.03, 0.05, -0.16 - s * 0.08),
    ]);
    riderGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.022, 5, false), burnishedBronzeMat),
    );
  });

  // Rider's Seated Legs & Upturned-Toe Mongolian Riding Boots in Arch Stirrups
  [-1, 1].forEach((side) => {
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.22, 0.22, 0.02),
      new THREE.Vector3(side * 0.36, -0.02, 0.22), // bent knee
      new THREE.Vector3(side * 0.34, -0.36, 0.06), // calf into boot
    ]);
    const rLeg = new THREE.Mesh(
      createLoftedCurveGeometry(legCurve, 10, 8, (t) => [0.105 - t * 0.028, 0.115 - t * 0.028]),
      patinatedBronzeMat,
    );
    rLeg.castShadow = true;
    riderGroup.add(rLeg);

    // Sculpted upturned-toe Mongolian riding boot (Монгол гутал)
    const bootShape = new THREE.Shape();
    bootShape.moveTo(-0.08, 0.0);
    bootShape.lineTo(0.14, 0.0);
    bootShape.lineTo(0.19, 0.05); // characteristic upturned toe
    bootShape.lineTo(0.06, 0.085);
    bootShape.lineTo(-0.07, 0.085);
    bootShape.closePath();
    const bootGeo = new THREE.ExtrudeGeometry(bootShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    bootGeo.translate(0, 0, -0.045);
    bootGeo.rotateY(-Math.PI / 2);
    const bootMesh = new THREE.Mesh(bootGeo, burnishedBronzeMat);
    bootMesh.position.set(side * 0.34, -0.43, 0.08);
    riderGroup.add(bootMesh);

    const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 5, 10), burnishedBronzeMat);
    stirrup.position.set(side * 0.34, -0.39, 0.1);
    stirrup.rotation.y = Math.PI / 2;
    riderGroup.add(stirrup);
  });

  // Sculpted Heroic Face & Head (Chiseled Jaw, Cheekbones, Nose Bridge, Brow, Ears — NO plain sphere!)
  const rNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.1, 0.14, 8), patinatedBronzeMat);
  rNeck.position.set(0, 1.12, 0.07);
  riderGroup.add(rNeck);

  const faceHeadShape = new THREE.Shape();
  faceHeadShape.moveTo(-0.08, 0.02); // back of skull base
  faceHeadShape.lineTo(0.06, 0.0); // strong square chin/jaw
  faceHeadShape.lineTo(0.115, 0.045); // lips / mustache
  faceHeadShape.lineTo(0.14, 0.088); // nose tip
  faceHeadShape.lineTo(0.115, 0.155); // brow ridge
  faceHeadShape.lineTo(0.06, 0.21); // forehead
  faceHeadShape.lineTo(-0.07, 0.2); // cranium
  faceHeadShape.lineTo(-0.1, 0.1); // occiput
  faceHeadShape.closePath();
  const faceHeadGeo = new THREE.ExtrudeGeometry(faceHeadShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  faceHeadGeo.translate(0, 0, -0.07);
  faceHeadGeo.rotateY(-Math.PI / 2);
  const sculptedHead = new THREE.Mesh(faceHeadGeo, patinatedBronzeMat);
  sculptedHead.position.set(0, 1.15, 0.09);
  sculptedHead.rotation.y = 0.14; // proud slight turn toward pointing right arm
  sculptedHead.castShadow = true;
  riderGroup.add(sculptedHead);

  // Front-view sculpted facial planes (brow ridge, nose bridge & Sukhbaatar mustache)
  const faceDetailGroup = new THREE.Group();
  faceDetailGroup.position.set(0, 1.15, 0.09);
  faceDetailGroup.rotation.y = 0.14;

  const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.026, 0.045), patinatedBronzeMat);
  browRidge.position.set(0, 0.145, 0.115);
  faceDetailGroup.add(browRidge);

  const noseRidge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.075, 0.045), patinatedBronzeMat);
  noseRidge.position.set(0, 0.105, 0.128);
  noseRidge.rotation.x = -0.22;
  faceDetailGroup.add(noseRidge);

  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.018, 0.032), burnishedBronzeMat);
  mustache.position.set(0, 0.056, 0.12);
  faceDetailGroup.add(mustache);

  riderGroup.add(faceDetailGroup);

  // Iconic Mongolian General's Cap (Жанжин малгай): Split upturned fur brim + ribbed 4-gore crown + finial
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 1.33, 0.09);
  capGroup.rotation.y = 0.14;

  const frontVisor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), patinatedBronzeMat);
  frontVisor.position.set(0, 0.04, 0.115);
  frontVisor.rotation.x = -0.18;
  capGroup.add(frontVisor);

  [-0.115, 0.115].forEach((ex) => {
    const earFlap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.2), patinatedBronzeMat);
    earFlap.position.set(ex, 0.03, -0.01);
    earFlap.rotation.z = Math.sign(ex) * 0.14;
    capGroup.add(earFlap);
  });

  const capCrown = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 6), patinatedBronzeMat);
  capCrown.position.set(0, 0.14, 0);
  capGroup.add(capCrown);

  const capKnot = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.075, 6), burnishedBronzeMat);
  capKnot.position.set(0, 0.26, 0);
  capGroup.add(capKnot);
  riderGroup.add(capGroup);

  // Left Arm gripping reins + Detailed Cavalry Sabre (Сэлэм) with Crossguard Hilt
  const leftArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.3, 0.94, 0.06),
    new THREE.Vector3(-0.39, 0.72, 0.16),
    new THREE.Vector3(-0.24, 0.54, 0.32),
  ]);
  riderGroup.add(
    new THREE.Mesh(
      createLoftedCurveGeometry(leftArmCurve, 12, 8, (t) => [0.095 - t * 0.025, 0.095 - t * 0.025]),
      patinatedBronzeMat,
    ),
  );
  const leftFist = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.09), burnishedBronzeMat);
  leftFist.position.set(-0.24, 0.54, 0.33);
  riderGroup.add(leftFist);

  const sabreCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.44, 0.08),
    new THREE.Vector3(-0.39, 0.1, -0.26),
    new THREE.Vector3(-0.42, -0.32, -0.68),
  ]);
  riderGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(sabreCurve, 12, 0.022, 6, false), burnishedBronzeMat),
  );
  const sabreGuard = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 5, 10, Math.PI), burnishedBronzeMat);
  sabreGuard.position.set(-0.34, 0.45, 0.09);
  sabreGuard.rotation.set(0.6, 0, Math.PI / 2);
  riderGroup.add(sabreGuard);

  // Right Arm raised high in iconic heroic salute with Flared Mongolian Cuff (Нударга) & Articulated Fingers
  const rightArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.3, 0.94, 0.06),
    new THREE.Vector3(0.42, 1.24, 0.28),
    new THREE.Vector3(0.47, 1.56, 0.48),
  ]);
  const rightArmMesh = new THREE.Mesh(
    createLoftedCurveGeometry(rightArmCurve, 14, 9, (t) => [
      0.095 - t * 0.015 + (t > 0.78 ? 0.032 : 0),
      0.095 - t * 0.015 + (t > 0.78 ? 0.032 : 0),
    ]),
    patinatedBronzeMat,
  );
  rightArmMesh.castShadow = true;
  riderGroup.add(rightArmMesh);

  // Sculpted Flared Deel Sleeve Cuff + Open Palm + 5 Articulated Fingers
  const cuffCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.1, 8), burnishedBronzeMat);
  cuffCollar.position.set(0.46, 1.54, 0.46);
  cuffCollar.rotation.set(0.55, 0, -0.16);
  riderGroup.add(cuffCollar);

  const handGroup = new THREE.Group();
  handGroup.position.set(0.48, 1.64, 0.53);
  handGroup.rotation.set(-0.48, 0.15, -0.14);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.038), burnishedBronzeMat);
  handGroup.add(palm);

  // 4 extended fingers + thumb
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.085, 0.022), burnishedBronzeMat);
    finger.position.set(-0.026 + f * 0.018, 0.085, 0);
    handGroup.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.06, 0.022), burnishedBronzeMat);
  thumb.position.set(-0.048, 0.02, 0.015);
  thumb.rotation.z = 0.45;
  handGroup.add(thumb);

  riderGroup.add(handGroup);
  statueGroup.add(riderGroup);
  group.add(statueGroup);

  // 8. Museum Gallery Uplights & Dramatic Hero Spotlights
  const uplightPositions: [number, number][] = [
    [-2.1, 3.0],
    [2.1, 3.0],
    [-2.1, -3.0],
    [2.1, -3.0],
  ];
  const uplightLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  uplightPositions.forEach(([ux, uz]) => {
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10),
      forgedChainMat,
    );
    housing.position.set(ux, 0.9, uz);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 10), uplightLampMat);
    lens.position.set(ux, 0.96, uz);
    group.add(housing, lens);
  });

  const monumentLight = new THREE.SpotLight(0xffe4b5, 26, 26, Math.PI / 4, 0.62, 1.35);
  monumentLight.position.set(3.8, 3.0, 5.6);
  monumentLight.target = statueGroup;
  group.add(monumentLight);

  const hitTarget = createHitBox(10.5, 10.5, 12, 'sukhbaatar-statue');
  hitTarget.position.set(0, 4.8, 0);
  group.add(hitTarget);

  let spotlightHigh = false;

  return {
    id: 'sukhbaatar-statue',
    group,
    hitTarget,
    triggerAction: () => {
      spotlightHigh = !spotlightHigh;
      soundFX.playHarmonicPulse();
    },
    update: (dt, elapsed) => {
      const targetSpot = spotlightHigh ? 52 : 26;
      monumentLight.intensity = THREE.MathUtils.damp(monumentLight.intensity, targetSpot, 3.5, dt);
      uplightLampMat.emissiveIntensity =
        (spotlightHigh ? 2.4 : 1.15) + Math.sin(elapsed * 2.0) * 0.12;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/**
 * 3. Соёлын Төв — Луврын Шилэн Пирамид ба Орчин Үеийн Урлагийн Музей
 * Sunken reflecting mirror basin framing an illuminated Louvre Glass Spaceframe Pyramid & side fountains,
 * backed by a refined limestone-and-slate Modern Art Museum with crisp pilasters, recessed multi-pane framed windows,
 * a cantilevered glass-and-bronze multi-door main entrance portal, side gallery doors, and a vaulted skylight roof.
 */
export function createStatePalace(maxAnisotropy: number, isSoftwareGl: boolean): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'state-palace';
  group.position.set(0, 0, -43);

  const stoneMaps = createArchitecturalPlinthMaps(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);

  const obsidianGraniteMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0x1a2230,
    roughness: 0.64,
    metalness: 0.2,
  });
  const limestoneWallMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0xe6dfd1,
    roughness: 0.72,
    metalness: 0.06,
  });
  const limestoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf1ece1,
    roughness: 0.58,
    metalness: 0.08,
  });
  const darkSlateMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.34,
    metalness: 0.78,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
  });
  const brushedBronzeMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xd4a34c,
    roughness: 0.24,
    metalness: 0.88,
    anisotropy: 0.75,
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.92,
  });
  const warmGalleryMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.72,
    roughness: 0.4,
  });
  const vestibuleDarkMat = new THREE.MeshStandardMaterial({
    color: 0x2b241d,
    emissive: 0xd97706,
    emissiveIntensity: 0.38,
    roughness: 0.55,
  });
  const cyberCyanMat = new THREE.MeshStandardMaterial({
    color: 0xe0f7ff,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.25,
    roughness: 0.18,
  });
  const pyramidGlassMat = createArchitecturalGlassMaterial('#67e8f9', isSoftwareGl, 0.42);
  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.07,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.96,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.94,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const { material: basinWaterMat, updateTime: updateWater } = createAnimatedRiverMaterial(
    isSoftwareGl,
    0.22,
  );

  // ============================================================================
  // 1. OBSIDIAN BASALT PLAZA, CEREMONIAL STEPS & SUNKEN REFLECTING BASIN
  // ============================================================================
  const plazaSlab = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.76, 16.2), obsidianGraniteMat);
  plazaSlab.position.set(0, 0.38, -0.8);
  plazaSlab.receiveShadow = true;
  group.add(plazaSlab);

  for (let s = 0; s < 4; s++) {
    const stair = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.18, 0.46), obsidianGraniteMat);
    stair.position.set(0, 0.09 + s * 0.19, 8.2 - s * 0.38);
    stair.receiveShadow = true;
    group.add(stair);
  }

  [-14.1, 14.1].forEach((px) => {
    const floorLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 15.8), cyberCyanMat);
    floorLed.position.set(px, 0.78, -0.8);
    group.add(floorLed);
  });

  // Central Sunken Reflecting Mirror Basin around the Louvre Pyramid (clear gap below water)
  const mirrorBasinFloor = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 7.6), obsidianGraniteMat);
  mirrorBasinFloor.position.set(0, 0.82, 3.35);
  group.add(mirrorBasinFloor);

  // 4 separate granite coping curbs framing the mirror basin
  [-3.65, 3.65].forEach((cz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 0.3), obsidianGraniteMat);
    curb.position.set(0, 0.94, 3.35 + cz);
    group.add(curb);
  });
  [-4.55, 4.55].forEach((cx) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 7.0), obsidianGraniteMat);
    curb.position.set(cx, 0.94, 3.35);
    group.add(curb);
  });

  const mirrorWater = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 7.0, 16, 12), basinWaterMat);
  mirrorWater.rotation.x = -Math.PI / 2;
  mirrorWater.position.set(0, 0.96, 3.35);
  group.add(mirrorWater);

  // South & North walkway bridges across mirror basin (leading to Pyramid & Museum Doors)
  const southBridge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.26, 2.2), obsidianGraniteMat);
  southBridge.position.set(0, 0.89, 6.25);
  group.add(southBridge);

  const northBridge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.26, 2.2), limestoneTrimMat);
  northBridge.position.set(0, 0.89, 0.15);
  group.add(northBridge);

  // ============================================================================
  // 2. MONUMENTAL LOUVRE ILLUMINATED GLASS SPACEFRAME PYRAMID (Center z = +3.35)
  // ============================================================================
  const pyrGroup = new THREE.Group();
  pyrGroup.position.set(0, 0.97, 3.35);
  group.add(pyrGroup);

  const pyrHeight = 4.65;
  const pyrRadius = 3.85;

  const pyrShell = new THREE.Mesh(
    new THREE.ConeGeometry(pyrRadius, pyrHeight, 4, 1, false),
    pyramidGlassMat,
  );
  pyrShell.rotation.y = Math.PI / 4;
  pyrShell.position.y = pyrHeight * 0.5;
  pyrShell.renderOrder = 2;
  pyrGroup.add(pyrShell);

  const innerCore = new THREE.Mesh(
    new THREE.ConeGeometry(pyrRadius * 0.44, pyrHeight * 0.5, 4),
    warmGalleryMat,
  );
  innerCore.rotation.y = Math.PI / 4;
  innerCore.position.y = pyrHeight * 0.25;
  pyrGroup.add(innerCore);

  const halfSide = pyrRadius * Math.SQRT1_2;
  const apex = new THREE.Vector3(0, pyrHeight, 0);
  const corners = [
    new THREE.Vector3(-halfSide, 0, halfSide),
    new THREE.Vector3(halfSide, 0, halfSide),
    new THREE.Vector3(halfSide, 0, -halfSide),
    new THREE.Vector3(-halfSide, 0, -halfSide),
  ];

  corners.forEach((c) => {
    const ridgeCurve = new THREE.LineCurve3(c, apex);
    const bronzeRidge = new THREE.Mesh(
      new THREE.TubeGeometry(ridgeCurve, 4, 0.068, 6, false),
      brushedBronzeMat,
    );
    pyrGroup.add(bronzeRidge);

    const outOffset = new THREE.Vector3(Math.sign(c.x) * 0.055, 0, Math.sign(c.z) * 0.055);
    const neonCurve = new THREE.LineCurve3(
      c.clone().add(outOffset),
      apex.clone().add(new THREE.Vector3(Math.sign(c.x) * 0.03, 0.02, Math.sign(c.z) * 0.03)),
    );
    const neonRidge = new THREE.Mesh(
      new THREE.TubeGeometry(neonCurve, 4, 0.024, 6, false),
      cyberCyanMat,
    );
    pyrGroup.add(neonRidge);
  });

  [0.24, 0.5, 0.74].forEach((frac) => {
    const s = halfSide * (1 - frac) * 2;
    const h = pyrHeight * frac;
    const frameRing = new THREE.Mesh(new THREE.BoxGeometry(s + 0.06, 0.055, s + 0.06), brushedBronzeMat);
    frameRing.position.y = h;
    pyrGroup.add(frameRing);
  });

  const strutGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
  const faceStruts: { p1: THREE.Vector3; p2: THREE.Vector3 }[] = [];
  for (let f = 0; f < 4; f++) {
    const cA = corners[f];
    const cB = corners[(f + 1) % 4];
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      const basePt = new THREE.Vector3().lerpVectors(cA, cB, t);
      const topPt = new THREE.Vector3().lerpVectors(apex, basePt, 0.25);
      faceStruts.push({ p1: basePt, p2: topPt });
    }
  }
  const strutInst = new THREE.InstancedMesh(strutGeo, brushedBronzeMat, faceStruts.length);
  const _upY = new THREE.Vector3(0, 1, 0);
  const _dir = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  faceStruts.forEach(({ p1, p2 }, idx) => {
    _dir.subVectors(p2, p1);
    const len = _dir.length();
    _mid.addVectors(p1, p2).multiplyScalar(0.5);
    _quat.setFromUnitVectors(_upY, _dir.normalize());
    _dummy.position.copy(_mid);
    _dummy.quaternion.copy(_quat);
    _dummy.scale.set(1, len, 1);
    _dummy.updateMatrix();
    strutInst.setMatrixAt(idx, _dummy.matrix);
  });
  strutInst.instanceMatrix.needsUpdate = true;
  strutInst.computeBoundingSphere();
  pyrGroup.add(strutInst);

  const portalArch = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.55, 0.22), warmGalleryMat);
  portalArch.position.set(0, 0.78, halfSide - 0.1);
  pyrGroup.add(portalArch);

  // Side Forecourt Fountain Pools — Multi-Tiered Animated Spraying Water Fountains
  const fountainTimeUniform = { value: 0 };
  const fountainBoostUniform = { value: 0 };

  const fountainPlumeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: fountainTimeUniform,
      uBoost: fountainBoostUniform,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        // Rising aerated foam streaks from nozzle (v=0) to crest (v=1)
        float streamA = sin(vUv.y * 16.0 - uTime * (10.0 + uBoost * 5.0) + vUv.x * 12.566) * 0.5 + 0.5;
        float streamB = sin(vUv.y * 28.0 - uTime * (16.0 + uBoost * 7.0) - vUv.x * 18.849) * 0.5 + 0.5;
        float foam = smoothstep(0.32, 0.92, streamA * 0.65 + streamB * 0.35);
        float verticalFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        vec3 baseTint = mix(vec3(0.28, 0.78, 0.98), vec3(0.65, 0.94, 1.0), uBoost * 0.65);
        vec3 col = mix(baseTint, vec3(0.95, 0.99, 1.0), foam * 0.85);
        float alpha = verticalFade * (0.28 + foam * 0.52) * (0.85 + uBoost * 0.25);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const fountainArcMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: fountainTimeUniform,
      uBoost: fountainBoostUniform,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        float flow = sin(vUv.x * 26.0 - uTime * (11.0 + uBoost * 5.0)) * 0.5 + 0.5;
        float shimmer = smoothstep(0.28, 0.92, flow);
        float endFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        vec3 col = mix(vec3(0.35, 0.85, 1.0), vec3(1.0, 1.0, 1.0), shimmer * 0.85);
        float alpha = endFade * (0.3 + shimmer * 0.58);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const rippleRingMat = new THREE.MeshBasicMaterial({
    color: 0xcffafe,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0xd8b372,
    roughness: 0.28,
    metalness: 0.88,
  });

  const fountainJets: { mesh: THREE.Mesh; baseH: number; phase: number }[] = [];
  const splashRings: { mesh: THREE.Mesh; phase: number }[] = [];
  const arcGroups: THREE.Group[] = [];
  const plumeGeo = new THREE.CylinderGeometry(0.18, 0.05, 1.0, 10, 1, true);
  plumeGeo.translate(0, 0.5, 0);
  const innerCoreGeo = new THREE.CylinderGeometry(0.055, 0.032, 1.0, 8, 1, true);
  innerCoreGeo.translate(0, 0.5, 0);
  const nozzleGeo = new THREE.CylinderGeometry(0.06, 0.14, 0.16, 10);
  const ringGeo = new THREE.RingGeometry(0.18, 0.28, 20);
  ringGeo.rotateX(-Math.PI / 2);

  // Collect all 6 fountain nozzle world-local coordinates for spraying water droplets
  const nozzlePositions: [number, number, number][] = [];

  [-9.1, 9.1].forEach((wx, pIdxSide) => {
    const fBasinFloor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.12, 3.6), obsidianGraniteMat);
    fBasinFloor.position.set(wx, 0.82, 3.2);
    group.add(fBasinFloor);

    [-1.67, 1.67].forEach((cz) => {
      const fCurb = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.14, 0.26), obsidianGraniteMat);
      fCurb.position.set(wx, 0.94, 3.2 + cz);
      group.add(fCurb);
    });
    [-2.97, 2.97].forEach((cx) => {
      const fCurb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 3.08), obsidianGraniteMat);
      fCurb.position.set(wx + cx, 0.94, 3.2);
      group.add(fCurb);
    });

    const fWater = new THREE.Mesh(new THREE.PlaneGeometry(5.68, 3.08, 10, 6), basinWaterMat);
    fWater.rotation.x = -Math.PI / 2;
    fWater.position.set(wx, 0.96, 3.2);
    group.add(fWater);

    for (let j = -1; j <= 1; j++) {
      const nx = wx + j * 1.48;
      const nz = 3.2;
      const isCenter = j === 0;
      nozzlePositions.push([nx, 1.04, nz]);

      // Sculpted bronze nozzle collar
      const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
      nozzle.position.set(nx, 0.98, nz);
      group.add(nozzle);

      // Multi-layered shimmering water plume (outer mist cone + tight bright inner jet)
      const jetBaseH = isCenter ? 2.45 : 1.75;
      const jetGroup = new THREE.Mesh(plumeGeo, fountainPlumeMat);
      jetGroup.position.set(nx, 1.02, nz);
      const jetCore = new THREE.Mesh(innerCoreGeo, fountainPlumeMat);
      jetGroup.add(jetCore);
      group.add(jetGroup);
      fountainJets.push({
        mesh: jetGroup,
        baseH: jetBaseH,
        phase: pIdxSide * 1.9 + j * 1.15,
      });

      // Expanding surface ripple ring around nozzle
      const ring = new THREE.Mesh(ringGeo, rippleRingMat);
      ring.position.set(nx, 0.985, nz);
      group.add(ring);
      splashRings.push({ mesh: ring, phase: (pIdxSide * 0.45 + (j + 1) * 0.33) % 1 });

      // Graceful parabolic spraying water arcs fanning symmetrically outward
      const arcHolder = new THREE.Group();
      arcHolder.position.set(nx, 1.04, nz);
      const arcCount = isCenter ? 6 : 4;
      const arcRadius = isCenter ? 1.18 : 0.92;
      const arcPeak = isCenter ? 1.38 : 0.95;
      for (let a = 0; a < arcCount; a++) {
        const ang = (a / arcCount) * Math.PI * 2 + (isCenter ? 0 : Math.PI / 4);
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const arcCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(dx * arcRadius * 0.52, arcPeak, dz * arcRadius * 0.52),
          new THREE.Vector3(dx * arcRadius, -0.06, dz * arcRadius),
        );
        const arcGeo = new THREE.TubeGeometry(arcCurve, 18, 0.032, 6, false);
        const arcMesh = new THREE.Mesh(arcGeo, fountainArcMat);
        arcHolder.add(arcMesh);
      }
      group.add(arcHolder);
      arcGroups.push(arcHolder);
    }
  });

  // Ballistic spraying water droplet particles rising & falling under gravity around all 6 nozzles
  const DROPLET_COUNT = 216;
  const dropletPos = new Float32Array(DROPLET_COUNT * 3);
  const dropletMeta: {
    ox: number;
    oy: number;
    oz: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    phase: number;
  }[] = [];
  for (let i = 0; i < DROPLET_COUNT; i++) {
    const src = nozzlePositions[i % nozzlePositions.length];
    const isCenter = i % 3 === 1;
    const ang = ((i * 2.39996) % (Math.PI * 2));
    const speedH = (0.35 + ((i * 73) % 100) / 100 * 0.95) * (isCenter ? 1.15 : 0.85);
    const vy = (2.6 + ((i * 41) % 100) / 100 * 1.4) * (isCenter ? 1.18 : 0.92);
    const life = 0.72 + ((i * 59) % 100) / 100 * 0.48;
    dropletMeta.push({
      ox: src[0],
      oy: src[1],
      oz: src[2],
      vx: Math.cos(ang) * speedH,
      vy,
      vz: Math.sin(ang) * speedH,
      life,
      phase: (i * 0.137) % life,
    });
    dropletPos[i * 3] = src[0];
    dropletPos[i * 3 + 1] = src[1];
    dropletPos[i * 3 + 2] = src[2];
  }
  const dropletGeo = new THREE.BufferGeometry();
  dropletGeo.setAttribute('position', new THREE.BufferAttribute(dropletPos, 3));
  const dropletMat = new THREE.PointsMaterial({
    color: 0xe0f2fe,
    size: 0.14,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const dropletPoints = new THREE.Points(dropletGeo, dropletMat);
  group.add(dropletPoints);

  // ============================================================================
  // 3. ARCHITECTURAL CULTURAL MUSEUM COMPLEX (Zero-Z-Fighting Modular Assembly)
  // ============================================================================
  const museumBaseY = 1.16;

  // Elevated museum building podium + non-overlapping grand front entry stairs
  const museumPlinth = new THREE.Mesh(new THREE.BoxGeometry(27.8, 0.4, 7.6), darkSlateMat);
  museumPlinth.position.set(0, 0.96, -4.7);
  museumPlinth.receiveShadow = true;
  group.add(museumPlinth);

  const entryStep1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.2, 0.48), limestoneTrimMat);
  entryStep1.position.set(0, 0.86, -0.46);
  entryStep1.receiveShadow = true;
  group.add(entryStep1);

  const entryStep2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 0.42), limestoneTrimMat);
  entryStep2.position.set(0, 1.06, -0.71);
  entryStep2.receiveShadow = true;
  group.add(entryStep2);

  // Helper to construct crisp multi-pane framed windows strictly outward from wallSurface (zero coplanar walls)
  const addFramedWindow = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY = 0,
  ) => {
    const winGrp = new THREE.Group();
    winGrp.position.set(x, y, z);
    winGrp.rotation.y = rotY;

    const frameDepth = 0.18;
    const frameThick = 0.09;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, frameThick, frameDepth), darkSlateMat);
    topBar.position.set(0, h * 0.5 + frameThick * 0.5, frameDepth * 0.5);
    const botSill = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.24, 0.11, frameDepth + 0.08),
      limestoneTrimMat,
    );
    botSill.position.set(0, -h * 0.5 - 0.055, (frameDepth + 0.08) * 0.5);
    const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, frameDepth), darkSlateMat);
    leftJamb.position.set(-w * 0.5 - frameThick * 0.5, 0, frameDepth * 0.5);
    const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, frameDepth), darkSlateMat);
    rightJamb.position.set(w * 0.5 + frameThick * 0.5, 0, frameDepth * 0.5);
    winGrp.add(topBar, botSill, leftJamb, rightJamb);

    // Warm interior backing plane clearly proud of wall surface (+0.05)
    const interior = new THREE.Mesh(new THREE.PlaneGeometry(w, h), warmGalleryMat);
    interior.position.z = 0.05;
    winGrp.add(interior);

    // Reflective glass pane cleanly in front of interior (+0.10)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), windowGlassMat);
    glass.position.z = 0.1;
    glass.renderOrder = 2;
    winGrp.add(glass);

    // Non-overlapping 4-pane window cross mullions (+0.135)
    const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.04), darkSlateMat);
    vMullion.position.z = 0.13;
    const hY = h * 0.16;
    const halfSeg = (w - 0.06) * 0.5;
    const hMullionL = new THREE.Mesh(new THREE.BoxGeometry(halfSeg, 0.05, 0.04), darkSlateMat);
    hMullionL.position.set(-w * 0.25 - 0.015, hY, 0.13);
    const hMullionR = new THREE.Mesh(new THREE.BoxGeometry(halfSeg, 0.05, 0.04), darkSlateMat);
    hMullionR.position.set(w * 0.25 + 0.015, hY, 0.13);
    winGrp.add(vMullion, hMullionL, hMullionR);

    parent.add(winGrp);
  };

  // Helper to construct crisp framed double glass doors strictly outward from surface (zero overlap)
  const addDoubleGlassDoor = (
    parent: THREE.Object3D,
    x: number,
    yBase: number,
    z: number,
    w: number,
    h: number,
    rotY = 0,
  ) => {
    const doorGrp = new THREE.Group();
    doorGrp.position.set(x, yBase, z);
    doorGrp.rotation.y = rotY;

    // Warm dark lobby backing clearly in front of the wall behind it (+0.045)
    const vestibule = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.12, h - 0.06, 0.04),
      vestibuleDarkMat,
    );
    vestibule.position.set(0, h * 0.5, 0.045);
    doorGrp.add(vestibule);

    const doorHeight = h * 0.78;
    const transomH = h - doorHeight;
    const jambGeo = new THREE.BoxGeometry(0.11, h, 0.2);
    const lJamb = new THREE.Mesh(jambGeo, brushedBronzeMat);
    lJamb.position.set(-w * 0.5, h * 0.5, 0.1);
    const rJamb = new THREE.Mesh(jambGeo, brushedBronzeMat);
    rJamb.position.set(w * 0.5, h * 0.5, 0.1);
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.11, 0.22), brushedBronzeMat);
    headerBar.position.set(0, h + 0.055, 0.1);
    const transomBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.11, 0.08, 0.14), darkSlateMat);
    transomBar.position.set(0, doorHeight, 0.11);
    const centerPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, doorHeight - 0.04, 0.14),
      brushedBronzeMat,
    );
    centerPost.position.set(0, (doorHeight - 0.04) * 0.5, 0.11);
    doorGrp.add(lJamb, rJamb, headerBar, transomBar, centerPost);

    // Transom glass above door leaves (+0.095)
    const transomGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.12, transomH - 0.08),
      windowGlassMat,
    );
    transomGlass.position.set(0, doorHeight + transomH * 0.5, 0.095);
    transomGlass.renderOrder = 2;
    doorGrp.add(transomGlass);

    // Left & Right framed glass door leaves + stainless push-bars
    const leafW = (w - 0.18) * 0.5;
    const kickH = 0.18;
    const topRailH = 0.09;
    const glassLeafH = doorHeight - 0.04 - kickH - topRailH;
    [-1, 1].forEach((side) => {
      const lx = side * (leafW * 0.5 + 0.032);
      const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(leafW, kickH, 0.05), darkSlateMat);
      kickPlate.position.set(lx, kickH * 0.5, 0.095);

      const leafGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(leafW - 0.02, glassLeafH),
        windowGlassMat,
      );
      leafGlass.position.set(lx, kickH + glassLeafH * 0.5, 0.095);
      leafGlass.renderOrder = 2;

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, topRailH, 0.05), darkSlateMat);
      topRail.position.set(lx, doorHeight - 0.04 - topRailH * 0.5, 0.095);

      const pushBar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, leafW * 0.68, 8),
        stainlessMat,
      );
      pushBar.rotation.z = Math.PI / 2;
      pushBar.position.set(lx, doorHeight * 0.47, 0.155);

      const pullHandle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8),
        stainlessMat,
      );
      pullHandle.position.set(lx - side * (leafW * 0.24), doorHeight * 0.47, 0.175);
      doorGrp.add(kickPlate, leafGlass, topRail, pushBar, pullHandle);
    });

    parent.add(doorGrp);
  };

  // --- A. LEFT & RIGHT TWO-STORY EXHIBITION WINGS (Stop cleanly at x = ±5.21) ---
  [-9.42, 9.42].forEach((wx) => {
    const sideSign = Math.sign(wx);
    const wingBody = new THREE.Mesh(new THREE.BoxGeometry(8.42, 6.0, 5.6), limestoneWallMat);
    wingBody.position.set(wx, museumBaseY + 3.0, -4.8);
    wingBody.castShadow = true;
    wingBody.receiveShadow = true;
    group.add(wingBody);

    // Mid-story horizontal cornice band (stops at x = ±5.21, no intersection with center piers)
    const midBand = new THREE.Mesh(new THREE.BoxGeometry(8.56, 0.22, 5.78), limestoneTrimMat);
    midBand.position.set(wx + sideSign * 0.07, museumBaseY + 2.98, -4.8);
    group.add(midBand);

    // Subtle crisp cyan accent strip strictly below wingBronzeFascia & outside wingBody
    const wingLed = new THREE.Mesh(new THREE.BoxGeometry(8.58, 0.06, 5.8), cyberCyanMat);
    wingLed.position.set(wx + sideSign * 0.08, museumBaseY + 5.93, -4.8);
    group.add(wingLed);

    // Brushed-Bronze Fascia sitting cleanly ON TOP of wingBody (y: +6.00 .. +6.10)
    const wingBronzeFascia = new THREE.Mesh(new THREE.BoxGeometry(8.7, 0.1, 6.08), brushedBronzeMat);
    wingBronzeFascia.position.set(wx + sideSign * 0.14, museumBaseY + 6.05, -4.8);
    group.add(wingBronzeFascia);

    // Dark Slate Overhanging Roof Cornice sitting cleanly ON TOP of bronze fascia (y: +6.10 .. +6.44)
    const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(8.66, 0.34, 6.02), darkSlateMat);
    wingRoof.position.set(wx + sideSign * 0.12, museumBaseY + 6.27, -4.8);
    wingRoof.castShadow = true;
    group.add(wingRoof);

    // Vertical Stone Pilasters along front & rear facades (proud of midBand & wingBody)
    for (let p = 0; p < 5; p++) {
      const px = wx - 3.8 + p * 1.9;
      const fPilaster = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.92, 0.26), limestoneTrimMat);
      fPilaster.position.set(px, museumBaseY + 2.98, -1.9);
      fPilaster.castShadow = true;
      group.add(fPilaster);

      const rPilaster = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.92, 0.26), limestoneTrimMat);
      rPilaster.position.set(px, museumBaseY + 2.98, -7.7);
      group.add(rPilaster);
    }

    // 4 Front Window Bays × 2 Floors + 4 Rear Window Bays (placed cleanly AT wall faces -2.0 / -7.6)
    for (let b = 0; b < 4; b++) {
      const bx = wx - 2.85 + b * 1.9;
      addFramedWindow(group, bx, museumBaseY + 1.52, -2.0, 1.32, 2.05, 0);
      addFramedWindow(group, bx, museumBaseY + 4.46, -2.0, 1.32, 2.05, 0);
      addFramedWindow(group, bx, museumBaseY + 4.46, -7.6, 1.32, 1.95, Math.PI);
    }

    // Outer End Wall (x = ±13.63): Framed Side Gallery Double Glass Door + Canopy + Side Windows
    const endWallX = wx + sideSign * 4.21;
    const sideRot = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;

    addDoubleGlassDoor(group, endWallX, museumBaseY, -4.8, 1.85, 2.55, sideRot);

    const sideCanopy = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 2.4), darkSlateMat);
    sideCanopy.position.set(endWallX + sideSign * 0.48, museumBaseY + 2.78, -4.8);
    group.add(sideCanopy);

    const sideStep = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.22, 2.3), limestoneTrimMat);
    sideStep.position.set(endWallX + sideSign * 0.4, 0.96, -4.8);
    group.add(sideStep);

    addFramedWindow(group, endWallX, museumBaseY + 1.52, -6.55, 1.15, 1.95, sideRot);
    addFramedWindow(group, endWallX, museumBaseY + 1.52, -3.05, 1.15, 1.95, sideRot);
    addFramedWindow(group, endWallX, museumBaseY + 4.46, -6.15, 1.35, 1.95, sideRot);
    addFramedWindow(group, endWallX, museumBaseY + 4.46, -3.45, 1.35, 1.95, sideRot);
  });

  // --- B. CENTRAL GRAND PAVILION, MULTI-DOOR ENTRANCE PORTAL & VAULTED SKYLIGHT ---
  const centerHall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 7.25, 6.4), limestoneWallMat);
  centerHall.position.set(0, museumBaseY + 3.625, -4.5);
  centerHall.castShadow = true;
  centerHall.receiveShadow = true;
  group.add(centerHall);

  // Corner structural limestone piers flanking the central pavilion (x: ±4.59 .. ±5.21)
  [-4.9, 4.9].forEach((px) => {
    const cornerPier = new THREE.Mesh(new THREE.BoxGeometry(0.62, 7.25, 6.66), limestoneTrimMat);
    cornerPier.position.set(px, museumBaseY + 3.625, -4.5);
    cornerPier.castShadow = true;
    group.add(cornerPier);
  });

  // 1) Projecting Grand Entrance Portal & 3 Pairs of Framed Glass Doors
  const portalSurround = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.24, 0.24), limestoneTrimMat);
  portalSurround.position.set(0, museumBaseY + 1.62, -1.18);
  portalSurround.castShadow = true;
  group.add(portalSurround);

  // Separate 3-piece bronze outer portal arch around portalSurround (zero overlap)
  [-3.38, 3.38].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.24, 0.28), brushedBronzeMat);
    pillar.position.set(px, museumBaseY + 1.62, -1.16);
    group.add(pillar);
  });
  const portalHeader = new THREE.Mesh(new THREE.BoxGeometry(6.92, 0.16, 0.28), brushedBronzeMat);
  portalHeader.position.set(0, museumBaseY + 3.32, -1.16);
  group.add(portalHeader);

  // 3 wide framed Double Glass Doors strictly in front of portalSurround (z = -1.06)
  [-1.88, 0, 1.88].forEach((dx) => {
    addDoubleGlassDoor(group, dx, museumBaseY, -1.06, 1.72, 2.86, 0);
  });

  // Open-Center Cantilevered Glass & Bronze Entrance Canopy Awning (4 perimeter beams around glass)
  const canopyY = museumBaseY + 3.44;
  const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(6.76, 0.05, 1.82), canopyGlassMat);
  canopyGlass.position.set(0, canopyY, -0.05);
  canopyGlass.renderOrder = 2;
  group.add(canopyGlass);

  const canopyFrontBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 0.18), darkSlateMat);
  canopyFrontBeam.position.set(0, canopyY, 0.95);
  canopyFrontBeam.castShadow = true;
  const canopyBackBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.14, 0.18), darkSlateMat);
  canopyBackBeam.position.set(0, canopyY, -1.05);
  group.add(canopyFrontBeam, canopyBackBeam);

  [-3.49, 3.49].forEach((cx) => {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 1.82), darkSlateMat);
    sideBeam.position.set(cx, canopyY, -0.05);
    group.add(sideBeam);

    const sideBronze = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 2.2), brushedBronzeMat);
    sideBronze.position.set(cx + Math.sign(cx) * 0.14, canopyY, -0.05);
    group.add(sideBronze);
  });

  const frontBronze = new THREE.Mesh(new THREE.BoxGeometry(7.28, 0.1, 0.06), brushedBronzeMat);
  frontBronze.position.set(0, canopyY, 1.07);
  group.add(frontBronze);

  const canopySoffitGlow = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.05, 0.24), warmGalleryMat);
  canopySoffitGlow.position.set(0, canopyY - 0.095, -0.92);
  group.add(canopySoffitGlow);

  [-2.85, 2.85].forEach((rx) => {
    const rodCurve = new THREE.LineCurve3(
      new THREE.Vector3(rx, canopyY + 0.07, 0.88),
      new THREE.Vector3(rx, museumBaseY + 4.55, -1.28),
    );
    const tieRod = new THREE.Mesh(new THREE.TubeGeometry(rodCurve, 2, 0.036, 6, false), brushedBronzeMat);
    group.add(tieRod);
  });

  // 2) Upper Central Curtain-Wall Atrium Window (clean depth separation from z = -1.30 wall)
  const upperAtriumBack = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 2.95), warmGalleryMat);
  upperAtriumBack.position.set(0, museumBaseY + 5.22, -1.23);
  group.add(upperAtriumBack);

  const upperAtriumGlass = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 2.95), windowGlassMat);
  upperAtriumGlass.position.set(0, museumBaseY + 5.22, -1.16);
  upperAtriumGlass.renderOrder = 2;
  group.add(upperAtriumGlass);

  for (let m = -3; m <= 3; m++) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.02, 0.08), brushedBronzeMat);
    vBar.position.set(m * 1.15, museumBaseY + 5.22, -1.11);
    group.add(vBar);
  }
  [-0.7, 0.35].forEach((hy) => {
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(8.16, 0.08, 0.05), darkSlateMat);
    hBar.position.set(0, museumBaseY + 5.22 + hy, -1.045);
    group.add(hBar);
  });

  // Rear North Facade Atrium Windows (at exact wall surface z = -7.70)
  for (let rb = -1; rb <= 1; rb++) {
    addFramedWindow(group, rb * 2.4, museumBaseY + 2.2, -7.7, 1.75, 2.55, Math.PI);
    addFramedWindow(group, rb * 2.4, museumBaseY + 5.2, -7.7, 1.75, 2.35, Math.PI);
  }

  // 3) Non-overlapping Stepped Classical-Modernist Parapet Cornice & Vaulted Glass Skylight
  const mainRoofTrimLed = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.06, 6.72), cyberCyanMat);
  mainRoofTrimLed.position.set(0, museumBaseY + 7.19, -4.5);
  group.add(mainRoofTrimLed);

  const mainBronzeCornice = new THREE.Mesh(new THREE.BoxGeometry(10.72, 0.12, 7.22), brushedBronzeMat);
  mainBronzeCornice.position.set(0, museumBaseY + 7.31, -4.5);
  group.add(mainBronzeCornice);

  const mainRoofCornice = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.42, 7.1), darkSlateMat);
  mainRoofCornice.position.set(0, museumBaseY + 7.58, -4.5);
  mainRoofCornice.castShadow = true;
  group.add(mainRoofCornice);

  const skylightBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.38, 4.4), limestoneTrimMat);
  skylightBase.position.set(0, museumBaseY + 7.98, -4.5);
  group.add(skylightBase);

  const archShape = new THREE.Shape();
  archShape.absarc(0, 0, 2.95, 0, Math.PI, false);
  archShape.closePath();

  const skylightVaultGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 3.9,
    bevelEnabled: false,
    curveSegments: 18,
  });
  skylightVaultGeo.translate(0, 0, -1.95);
  const skylightVault = new THREE.Mesh(skylightVaultGeo, canopyGlassMat);
  skylightVault.scale.set(1.0, 0.56, 1.0);
  skylightVault.position.set(0, museumBaseY + 8.17, -4.5);
  skylightVault.renderOrder = 2;
  group.add(skylightVault);

  const skylightCore = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.4, 3.1), warmGalleryMat);
  skylightCore.position.set(0, museumBaseY + 8.38, -4.5);
  group.add(skylightCore);

  for (let r = -2; r <= 2; r++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(2.98, 0.055, 6, 20, Math.PI),
      brushedBronzeMat,
    );
    rib.scale.set(1.0, 0.57, 1.0);
    rib.position.set(0, museumBaseY + 8.17, -4.5 + r * 0.92);
    group.add(rib);
  }

  // ============================================================================
  // 4. ARCHITECTURAL MUSEUM & PYRAMID LIGHTING
  // ============================================================================
  const museumLight = new THREE.PointLight(0x38bdf8, 7.2, 26, 1.35);
  museumLight.position.set(0, 4.6, 3.2);
  group.add(museumLight);

  const hitTarget = createHitBox(28.4, 12.5, 17.5, 'state-palace');
  hitTarget.position.set(0, 6.0, -0.6);
  group.add(hitTarget);

  let galaActive = false;

  return {
    id: 'state-palace',
    group,
    hitTarget,
    triggerAction: () => {
      galaActive = !galaActive;
      soundFX.playHarmonicPulse();
    },
    update: (dt, elapsed) => {
      updateWater(elapsed);

      museumLight.intensity = THREE.MathUtils.damp(
        museumLight.intensity,
        galaActive ? 15.0 : 7.2,
        3.2,
        dt,
      );

      cyberCyanMat.emissiveIntensity =
        (galaActive ? 2.2 : 1.2) + Math.sin(elapsed * 2.4) * 0.18;
      warmGalleryMat.emissiveIntensity =
        (galaActive ? 1.65 : 0.88) + Math.sin(elapsed * 1.6) * 0.08;

      // Multi-tiered animated water fountains (plumes, parabolic arcs, splash ripples & spray droplets)
      const boostTarget = galaActive ? 1.0 : 0.0;
      fountainBoostUniform.value = THREE.MathUtils.damp(
        fountainBoostUniform.value,
        boostTarget,
        3.0,
        dt,
      );
      fountainTimeUniform.value = elapsed;

      for (let j = 0; j < fountainJets.length; j++) {
        const fj = fountainJets[j];
        const wave = Math.sin(elapsed * 3.1 + fj.phase) * 0.22 + 0.92;
        const hScale = fj.baseH * wave * (galaActive ? 1.38 : 1.0);
        fj.mesh.scale.set(
          0.92 + Math.sin(elapsed * 4.5 + fj.phase) * 0.12,
          hScale,
          0.92 + Math.cos(elapsed * 4.5 + fj.phase) * 0.12,
        );
      }

      for (let a = 0; a < arcGroups.length; a++) {
        const arcWave = Math.sin(elapsed * 2.2 + a * 0.9) * 0.12 + 0.96;
        arcGroups[a].scale.set(
          galaActive ? 1.15 : 1.0,
          arcWave * (galaActive ? 1.32 : 1.0),
          galaActive ? 1.15 : 1.0,
        );
        arcGroups[a].rotation.y = Math.sin(elapsed * 0.55 + a) * 0.14;
      }

      for (let r = 0; r < splashRings.length; r++) {
        const sr = splashRings[r];
        const cycle = (elapsed * 0.72 + sr.phase) % 1;
        const rad = 0.65 + cycle * 3.1;
        sr.mesh.scale.set(rad, rad, 1);
      }

      const dAttr = dropletGeo.getAttribute('position') as THREE.BufferAttribute;
      const g = galaActive ? 7.6 : 8.4;
      const speedMul = galaActive ? 1.24 : 1.0;
      for (let i = 0; i < DROPLET_COUNT; i++) {
        const m = dropletMeta[i];
        const t = (elapsed * speedMul + m.phase) % m.life;
        const px = m.ox + m.vx * t * speedMul;
        const py = m.oy + m.vy * t * speedMul - 0.5 * g * t * t;
        const pz = m.oz + m.vz * t * speedMul;
        dAttr.setXYZ(i, px, Math.max(0.96, py), pz);
      }
      dAttr.needsUpdate = true;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

/** Creates a ruffled multi-lobed organic leaf cluster geometry for botanical tree canopies */
function createLeafClusterGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.56, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;
    const ruffle =
      1.0 +
      Math.sin(nx * 5.2 + ny * 3.1) * 0.16 +
      Math.cos(nz * 5.8 - nx * 2.4) * 0.14 +
      Math.sin(ny * 6.4 + nz * 4.2) * 0.1;
    pos.setXYZ(i, x * ruffle * 1.12, y * ruffle * 0.86, z * ruffle * 1.12);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a detailed multi-branched botanical urban tree inside a beveled granite & bronze planter */
function createPlazaOrnamentalTree(
  x: number,
  z: number,
  seed: number,
  graniteMat: THREE.Material,
  bronzeMat: THREE.Material,
  barkMat: THREE.Material,
  soilMat: THREE.Material,
  uplightMat: THREE.Material,
  leafGeo: THREE.BufferGeometry,
  leafMat: THREE.Material,
): { treeGroup: THREE.Group; canopyPivot: THREE.Group } {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, 0.28, z);

  const scaleVar = 0.94 + ((seed * 37) % 10) * 0.015;
  treeGroup.rotation.y = seed * 1.65;

  // 1. Octagonal Granite Tree Planter Box + Champagne-Bronze Trim Rim + Dark Mulch Bed
  const planterCurb = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.24, 0.44, 8),
    graniteMat,
  );
  planterCurb.position.y = 0.22;
  planterCurb.castShadow = true;
  planterCurb.receiveShadow = true;
  treeGroup.add(planterCurb);

  const bronzeTrim = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.045, 8, 8), bronzeMat);
  bronzeTrim.rotation.x = Math.PI / 2;
  bronzeTrim.rotation.z = Math.PI / 8;
  bronzeTrim.position.y = 0.45;
  treeGroup.add(bronzeTrim);

  const soilBed = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.06, 8), soilMat);
  soilBed.position.y = 0.43;
  soilBed.receiveShadow = true;
  treeGroup.add(soilBed);

  // Recessed landscape uplights nestled in the mulch bed
  [0.7, -0.7].forEach((ux, idx) => {
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 8), bronzeMat);
    canister.position.set(ux * 0.85, 0.48, (idx === 0 ? 1 : -1) * 0.35);
    treeGroup.add(canister);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.065, 8), uplightMat);
    lens.rotation.x = -Math.PI / 2;
    lens.position.set(ux * 0.85, 0.535, (idx === 0 ? 1 : -1) * 0.35);
    treeGroup.add(lens);
  });

  // 2. Sculpted Flared Root Buttresses + Tapered Sinuous Trunk
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + seed * 0.5;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.06, 0.72, Math.sin(a) * 0.06),
      new THREE.Vector3(Math.cos(a) * 0.22, 0.48, Math.sin(a) * 0.22),
      new THREE.Vector3(Math.cos(a) * 0.42, 0.41, Math.sin(a) * 0.42),
    ]);
    const rootMesh = new THREE.Mesh(
      new THREE.TubeGeometry(rootCurve, 8, 0.075, 6, false),
      barkMat,
    );
    treeGroup.add(rootMesh);
  }

  const trunkSwayX = Math.sin(seed * 2.1) * 0.18;
  const trunkSwayZ = Math.cos(seed * 1.7) * 0.14;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.42, 0),
    new THREE.Vector3(trunkSwayX * 0.5, 1.35 * scaleVar, trunkSwayZ * 0.5),
    new THREE.Vector3(trunkSwayX, 2.35 * scaleVar, trunkSwayZ),
    new THREE.Vector3(trunkSwayX * 0.4, 3.25 * scaleVar, -trunkSwayZ * 0.4),
  ]);
  // Tapered main trunk built from 2 overlapping curved segments for natural narrowing
  const lowerTrunk = new THREE.Mesh(
    new THREE.TubeGeometry(trunkCurve, 14, 0.155, 8, false),
    barkMat,
  );
  lowerTrunk.castShadow = true;
  lowerTrunk.receiveShadow = true;
  treeGroup.add(lowerTrunk);

  const trunkBaseCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.25, 0.85, 8),
    barkMat,
  );
  trunkBaseCollar.position.y = 0.82;
  trunkBaseCollar.castShadow = true;
  treeGroup.add(trunkBaseCollar);

  // 3. Structural Forked Branches & Secondary Twigs + Botanical Foliage Crown Pivot
  const canopyPivot = new THREE.Group();
  canopyPivot.position.set(trunkSwayX * 0.65, 2.15 * scaleVar, trunkSwayZ * 0.65);
  treeGroup.add(canopyPivot);

  const branchTips: THREE.Vector3[] = [];
  const branchCount = 6;
  for (let b = 0; b < branchCount; b++) {
    const angle = (b / branchCount) * Math.PI * 2 + seed * 0.9 + (b % 2) * 0.22;
    const tierY = (b % 2 === 0 ? 0.15 : 0.68) * scaleVar;
    const reach = (1.05 + (b % 3) * 0.22) * scaleVar;
    const endY = (1.35 + (b % 3) * 0.42) * scaleVar;

    const p0 = new THREE.Vector3(0, tierY, 0);
    const p1 = new THREE.Vector3(
      Math.cos(angle) * reach * 0.52,
      tierY + endY * 0.48,
      Math.sin(angle) * reach * 0.52,
    );
    const p2 = new THREE.Vector3(
      Math.cos(angle) * reach,
      tierY + endY,
      Math.sin(angle) * reach,
    );

    const bCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const bMesh = new THREE.Mesh(new THREE.TubeGeometry(bCurve, 8, 0.068, 6, false), barkMat);
    bMesh.castShadow = true;
    canopyPivot.add(bMesh);
    branchTips.push(p2);

    // Secondary forked sub-branch off every primary limb
    const subAngle = angle + (b % 2 === 0 ? 0.55 : -0.55);
    const subTip = new THREE.Vector3(
      p1.x + Math.cos(subAngle) * 0.68 * scaleVar,
      p1.y + 0.62 * scaleVar,
      p1.z + Math.sin(subAngle) * 0.68 * scaleVar,
    );
    const subCurve = new THREE.CatmullRomCurve3([p1, subTip]);
    const subMesh = new THREE.Mesh(new THREE.TubeGeometry(subCurve, 5, 0.04, 5, false), barkMat);
    subMesh.castShadow = true;
    canopyPivot.add(subMesh);
    branchTips.push(subTip);
  }

  // Central leader crown branch
  const leaderTip = new THREE.Vector3(0, 2.35 * scaleVar, 0);
  const leaderCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.85 * scaleVar, 0),
    new THREE.Vector3(trunkSwayX * 0.3, 1.65 * scaleVar, trunkSwayZ * 0.3),
    leaderTip,
  ]);
  canopyPivot.add(new THREE.Mesh(new THREE.TubeGeometry(leaderCurve, 6, 0.055, 6, false), barkMat));
  branchTips.push(leaderTip);

  // 4. Layered Instanced Leaf Clusters Anchored on Structural Branch Tips (26 clusters per tree)
  const clusterOffsets: [number, number, number, number][] = [];
  branchTips.forEach((tip, idx) => {
    clusterOffsets.push([tip.x, tip.y, tip.z, 0.92 + (idx % 3) * 0.14]);
    clusterOffsets.push([
      tip.x * 0.78 + Math.sin(idx + seed) * 0.32,
      tip.y + 0.38,
      tip.z * 0.78 + Math.cos(idx + seed) * 0.32,
      0.76 + (idx % 2) * 0.16,
    ]);
  });

  const foliageInst = new THREE.InstancedMesh(leafGeo, leafMat, clusterOffsets.length);
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;

  const palette = [
    new THREE.Color(0x1f543b), // deep forest shadow
    new THREE.Color(0x2d6e4c), // mid emerald
    new THREE.Color(0x3f8457), // lush woodland green
    new THREE.Color(0x5da05a), // sunlit upper sage-green
  ];

  clusterOffsets.forEach(([cx, cy, cz, s], idx) => {
    _dummy.position.set(cx, cy, cz);
    _dummy.rotation.set(
      Math.sin(idx * 1.9 + seed) * 0.45,
      idx * 1.15 + seed,
      Math.cos(idx * 1.3 + seed) * 0.4,
    );
    _dummy.scale.set(s * 1.08, s * 0.88, s * 1.05);
    _dummy.updateMatrix();
    foliageInst.setMatrixAt(idx, _dummy.matrix);

    const colIdx = cy > 1.85 ? 3 : cy > 1.35 ? 2 : cy > 0.9 ? 1 : 0;
    foliageInst.setColorAt(idx, palette[colIdx]);
  });
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  foliageInst.computeBoundingSphere();
  canopyPivot.add(foliageInst);

  return { treeGroup, canopyPivot };
}

/**
 * 4. Blue Sky × Avengers Цамхаг — Тэнгэрийн Гэрэлт Далбаа ба Квинжет Тавцан
 * 3-tiered stepped architectural glass podium with grand glazed entrance canopy,
 * sweeping Blue Sky sapphire curtain-wall sail, dark graphite-titanium curved spine with cantilevered Quinjet helipad deck,
 * brushed champagne-gold flank buttresses, glowing 3D 'A' crest emblem, and 4 articulated multi-branched plaza trees.
 */
export function createBlueSkyTower(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SceneModuleInstance {
  const group = new THREE.Group();
  group.name = 'blue-sky-tower';
  group.position.set(34, 0, -22);

  const curtainMaps = createCurtainWallMaps(maxAnisotropy);
  const bronzeMaps = createBrushedBronzeMaps(maxAnisotropy);
  const barkMaps = createBarkPBRMaps(maxAnisotropy);

  // Custom GLSL weather-mirror & Arc-Reactor energy reflection on Blue Sky Sapphire Curtain Wall
  const glassUniforms = {
    uTime: { value: 0 },
    uAuroraActive: { value: 0 },
  };

  const curtainGlassMat = new THREE.MeshPhysicalMaterial({
    map: curtainMaps.map,
    normalMap: curtainMaps.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughness: 0.09,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  curtainGlassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = glassUniforms.uTime;
    shader.uniforms.uAuroraActive = glassUniforms.uAuroraActive;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTowerPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTowerPos = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uAuroraActive;
        varying vec3 vTowerPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sweep = sin(vTowerPos.y * 0.36 - uTime * 1.55 + vTowerPos.x * 0.25) * 0.5 + 0.5;
        float arcPulse = pow(sin(vTowerPos.y * 0.72 - uTime * 3.1) * 0.5 + 0.5, 4.0);
        vec3 skySheen = mix(vec3(0.06, 0.38, 0.78), vec3(0.22, 0.88, 0.96), sweep);
        diffuseColor.rgb = mix(diffuseColor.rgb, skySheen, 0.22 + uAuroraActive * (0.34 * sweep + 0.22 * arcPulse));`,
      );
  };

  const podiumGraniteMat = new THREE.MeshStandardMaterial({
    color: 0x1b2433,
    roughness: 0.66,
    metalness: 0.2,
  });
  const titaniumSpineMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c3442,
    roughness: 0.32,
    metalness: 0.84,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    anisotropy: 0.65,
  });
  const brushedSilverMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.22,
    metalness: 0.92,
  });
  const champagneGoldMat = new THREE.MeshPhysicalMaterial({
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xd8b372,
    roughness: 0.24,
    metalness: 0.88,
    anisotropy: 0.78,
  });
  const lobbyGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.05,
    roughness: 0.3,
  });
  const arcReactorMat = new THREE.MeshStandardMaterial({
    color: 0xe0f7ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.55,
    roughness: 0.15,
  });
  const emberBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xf97316,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const glassCanopyMat = createArchitecturalGlassMaterial('#60a5fa', isSoftwareGl, 0.45);
  const helipadSurfaceMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.78,
    metalness: 0.24,
  });

  // Helper to rescale BoxGeometry / ExtrudeGeometry UVs cleanly to real architectural window scale
  const scaleGeometryUVs = (geo: THREE.BufferGeometry, tileW: number, tileH: number) => {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    if (!pos || !uv) return;
    for (let i = 0; i < pos.count; i++) {
      const nx = norm ? Math.abs(norm.getX(i)) : 0;
      const ny = norm ? Math.abs(norm.getY(i)) : 0;
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      if (nx > 0.6) {
        uv.setXY(i, pz / tileW, py / tileH);
      } else if (ny > 0.6) {
        uv.setXY(i, px / tileW, pz / tileW);
      } else {
        uv.setXY(i, px / tileW, py / tileH);
      }
    }
    uv.needsUpdate = true;
  };

  // ============================================================================
  // 1. EXPANDED GRANITE CIVIC PLAZA & 3-TIERED STEPPED AVENGERS PODIUM
  // ============================================================================
  const plazaApron = new THREE.Mesh(new THREE.BoxGeometry(21.8, 0.25, 15.8), podiumGraniteMat);
  plazaApron.position.y = 0.155; // bottom = 0.03 (clear of coreStage y=0)
  plazaApron.receiveShadow = true;
  group.add(plazaApron);

  // Subtle brass survey inlay border around plaza floor
  const plazaTrim = new THREE.Mesh(new THREE.BoxGeometry(21.95, 0.07, 15.95), champagneGoldMat);
  plazaTrim.position.y = 0.055; // bottom = 0.02
  group.add(plazaTrim);

  // Tier 1 (Lowest Wide Terrace: y = 0.28..2.28)
  const tier1Geo = new THREE.BoxGeometry(14.4, 1.88, 9.4);
  scaleGeometryUVs(tier1Geo, 5.2, 4.6);
  const tier1Glass = new THREE.Mesh(tier1Geo, curtainGlassMat);
  tier1Glass.position.y = 1.22;
  tier1Glass.castShadow = true;
  tier1Glass.receiveShadow = true;
  group.add(tier1Glass);

  const tier1Cap = new THREE.Mesh(new THREE.BoxGeometry(14.85, 0.22, 9.85), podiumGraniteMat);
  tier1Cap.position.y = 2.27;
  tier1Cap.castShadow = true;
  tier1Cap.receiveShadow = true;
  group.add(tier1Cap);

  // Tier 1 vertical aluminum architectural mullions (InstancedMesh)
  const pilasterGeo = new THREE.BoxGeometry(0.14, 1.92, 0.18);
  const pilasterInst = new THREE.InstancedMesh(pilasterGeo, brushedSilverMat, 22);
  let pIdx = 0;
  for (let i = -5; i <= 5; i++) {
    const px = i * 1.32;
    [-4.74, 4.74].forEach((pz) => {
      _dummy.position.set(px, 1.24, pz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      pilasterInst.setMatrixAt(pIdx++, _dummy.matrix);
    });
  }
  pilasterInst.instanceMatrix.needsUpdate = true;
  pilasterInst.computeBoundingSphere();
  group.add(pilasterInst);

  // Grand Projecting Entrance Portico & Steps (+Z Front)
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.2 - s * 0.2, 0.14, 0.46), podiumGraniteMat);
    step.position.set(0, 0.07 + s * 0.08, 5.95 - s * 0.34);
    step.receiveShadow = true;
    group.add(step);
  }
  const lobbyBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.75, 1.35), lobbyGlowMat);
  lobbyBox.position.set(0, 1.15, 5.15);
  group.add(lobbyBox);

  const porticoShape = new THREE.Shape();
  porticoShape.moveTo(-1.9, 0);
  porticoShape.lineTo(0, 0.45);
  porticoShape.lineTo(1.9, 0);
  porticoShape.lineTo(1.9, -0.14);
  porticoShape.lineTo(0, 0.3);
  porticoShape.lineTo(-1.9, -0.14);
  porticoShape.closePath();
  const porticoGeo = new THREE.ExtrudeGeometry(porticoShape, {
    depth: 1.85,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  const porticoRoof = new THREE.Mesh(porticoGeo, brushedSilverMat);
  porticoRoof.position.set(0, 2.05, 4.4);
  porticoRoof.castShadow = true;
  group.add(porticoRoof);

  [-1.72, 1.72].forEach((cx) => {
    const pCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 1.85, 8),
      brushedSilverMat,
    );
    pCol.position.set(cx, 1.15, 6.08);
    pCol.castShadow = true;
    group.add(pCol);
  });

  // Tier 2 (Middle Stepped-Back Terrace with projecting front pavilion: y = 2.38..4.26)
  const tier2Geo = new THREE.BoxGeometry(12.2, 1.68, 7.8);
  scaleGeometryUVs(tier2Geo, 5.2, 4.6);
  const tier2Glass = new THREE.Mesh(tier2Geo, curtainGlassMat);
  tier2Glass.position.y = 3.22;
  tier2Glass.castShadow = true;
  tier2Glass.receiveShadow = true;
  group.add(tier2Glass);

  const tier2BayGeo = new THREE.BoxGeometry(7.0, 1.66, 8.45);
  scaleGeometryUVs(tier2BayGeo, 5.2, 4.6);
  const tier2Bay = new THREE.Mesh(tier2BayGeo, curtainGlassMat);
  tier2Bay.position.y = 3.21;
  tier2Bay.castShadow = true;
  group.add(tier2Bay);

  const tier2Cap = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.22, 8.2), podiumGraniteMat);
  tier2Cap.position.y = 4.17;
  tier2Cap.castShadow = true;
  group.add(tier2Cap);

  // Proud bay cap (0.04u taller top/bottom so zero coplanar z-fighting against tier2Cap!)
  const tier2BayCap = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.26, 8.8), podiumGraniteMat);
  tier2BayCap.position.y = 4.19;
  group.add(tier2BayCap);

  // Subtle recessed cyan architectural strip along Tier 2 cornice
  const tier2Led = new THREE.Mesh(new THREE.BoxGeometry(12.35, 0.06, 8.05), arcReactorMat);
  tier2Led.position.y = 4.04;
  group.add(tier2Led);

  // Tier 3 (Upper Podium Sky-Deck: y = 4.28..6.48)
  const tier3Geo = new THREE.BoxGeometry(10.4, 1.92, 6.2);
  scaleGeometryUVs(tier3Geo, 5.2, 4.6);
  const tier3Glass = new THREE.Mesh(tier3Geo, curtainGlassMat);
  tier3Glass.position.y = 5.24;
  tier3Glass.castShadow = true;
  tier3Glass.receiveShadow = true;
  group.add(tier3Glass);

  const tier3Deck = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.28, 6.75), podiumGraniteMat);
  tier3Deck.position.y = 6.34;
  tier3Deck.castShadow = true;
  tier3Deck.receiveShadow = true;
  group.add(tier3Deck);

  const tier3Trim = new THREE.Mesh(new THREE.BoxGeometry(11.12, 0.08, 6.87), champagneGoldMat);
  tier3Trim.position.y = 6.24;
  group.add(tier3Trim);

  // ============================================================================
  // 2. SWEEPING BLUE SKY SAPPHIRE CURTAIN-WALL SAIL CORE (y = 6.48..27.4)
  // ============================================================================
  const sailShape = new THREE.Shape();
  sailShape.moveTo(-3.75, 0);
  sailShape.lineTo(4.15, 0);
  sailShape.quadraticCurveTo(3.45, 7.6, 1.55, 16.5);
  sailShape.lineTo(0.25, 21.0);
  sailShape.lineTo(-2.55, 21.0);
  sailShape.quadraticCurveTo(-3.15, 10.6, -3.75, 0);
  sailShape.closePath();

  const sailGeo = new THREE.ExtrudeGeometry(sailShape, {
    depth: 3.76,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 3,
    curveSegments: 24,
  });
  sailGeo.translate(0, 6.48, -1.88);
  // Crisp large-scale architectural glazing bays (~10 cols × 20 floors across 21u height)
  scaleGeometryUVs(sailGeo, 4.4, 6.8);

  const sailBody = new THREE.Mesh(sailGeo, curtainGlassMat);
  sailBody.castShadow = true;
  sailBody.receiveShadow = true;
  group.add(sailBody);

  // Slanted Stepped Central Glazed Atrium Spine (right-center angled fascia rising to upper pinnacle)
  const atriumShape = new THREE.Shape();
  atriumShape.moveTo(0.75, 0);
  atriumShape.lineTo(2.95, 0);
  atriumShape.quadraticCurveTo(2.55, 8.2, 0.55, 22.8);
  atriumShape.lineTo(-1.05, 23.6);
  atriumShape.quadraticCurveTo(-0.2, 11.4, 0.75, 0);
  atriumShape.closePath();

  const atriumGeo = new THREE.ExtrudeGeometry(atriumShape, {
    depth: 4.14,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 20,
  });
  atriumGeo.translate(0, 6.48, -2.07);
  scaleGeometryUVs(atriumGeo, 4.4, 6.8);

  const atriumSpine = new THREE.Mesh(atriumGeo, curtainGlassMat);
  atriumSpine.castShadow = true;
  group.add(atriumSpine);

  // ============================================================================
  // 3. SCULPTED DARK GRAPHITE-TITANIUM SPINE & CANTILEVERED QUINJET LANDING BOOM
  // ============================================================================
  const spineShape = new THREE.Shape();
  spineShape.moveTo(-4.25, 0);
  spineShape.lineTo(-2.7, 0);
  spineShape.lineTo(-2.55, 8.0);
  spineShape.quadraticCurveTo(-2.15, 14.3, 0.9, 15.65);
  spineShape.quadraticCurveTo(3.65, 16.3, 5.85, 16.58);
  spineShape.lineTo(5.96, 16.96);
  spineShape.lineTo(0.42, 17.18);
  spineShape.quadraticCurveTo(-1.12, 17.65, -1.25, 20.85);
  spineShape.lineTo(-0.65, 23.55);
  spineShape.lineTo(-1.95, 24.85);
  spineShape.lineTo(-3.15, 24.85);
  spineShape.lineTo(-3.46, 16.55);
  spineShape.quadraticCurveTo(-3.95, 8.4, -4.25, 0);
  spineShape.closePath();

  const spineGeo = new THREE.ExtrudeGeometry(spineShape, {
    depth: 4.46,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 3,
    curveSegments: 24,
  });
  spineGeo.translate(0, 6.48, -2.23);

  const titaniumSpine = new THREE.Mesh(spineGeo, titaniumSpineMat);
  titaniumSpine.castShadow = true;
  titaniumSpine.receiveShadow = true;
  group.add(titaniumSpine);

  // Vertical Fluted Titanium Rib Channels along the left spine face (Front & Back)
  const spineRibOffsets = [-0.28, -0.58, -0.88];
  spineRibOffsets.forEach((dx) => {
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.3 + dx, 6.55, 0),
      new THREE.Vector3(-3.0 + dx, 14.6, 0),
      new THREE.Vector3(-2.65 + dx, 23.5, 0),
      new THREE.Vector3(-2.45 + dx, 30.8, 0),
    ]);
    const ribGeo = new THREE.TubeGeometry(ribCurve, 26, 0.045, 6, false);
    [-2.4, 2.4].forEach((zFace) => {
      const rib = new THREE.Mesh(ribGeo, brushedSilverMat);
      rib.position.z = zFace;
      group.add(rib);
    });
  });

  // ============================================================================
  // 4. CANTILEVERED QUINJET LANDING PAD DECK, ARC-REACTOR RING & SAFETY GUARDRAIL
  // ============================================================================
  const padCenterX = 3.25;
  const padY = 23.56;

  const padPlatform = new THREE.Mesh(
    new THREE.CylinderGeometry(2.86, 2.52, 0.32, 36),
    helipadSurfaceMat,
  );
  padPlatform.scale.set(1.34, 1, 0.94);
  padPlatform.position.set(padCenterX, padY, 0);
  padPlatform.castShadow = true;
  padPlatform.receiveShadow = true;
  group.add(padPlatform);

  const padOuterRim = new THREE.Mesh(
    new THREE.TorusGeometry(2.84, 0.08, 8, 42),
    brushedSilverMat,
  );
  padOuterRim.rotation.x = Math.PI / 2;
  padOuterRim.scale.set(1.34, 0.94, 1);
  padOuterRim.position.set(padCenterX, padY + 0.08, 0);
  group.add(padOuterRim);

  // Luminous Stark Helipad Markings (elevated 0.045u above pad surface to prevent z-fighting)
  const padGlowRing = new THREE.Mesh(new THREE.RingGeometry(1.48, 1.66, 36), arcReactorMat);
  padGlowRing.rotation.x = -Math.PI / 2;
  padGlowRing.scale.set(1.25, 0.9, 1);
  padGlowRing.position.set(padCenterX, padY + 0.205, 0);
  group.add(padGlowRing);

  const padCoreDisc = new THREE.Mesh(new THREE.CircleGeometry(0.48, 24), arcReactorMat);
  padCoreDisc.rotation.x = -Math.PI / 2;
  padCoreDisc.position.set(padCenterX, padY + 0.205, 0);
  group.add(padCoreDisc);

  // Safety Guardrail Ring & 16 Stanchion Posts around cantilevered landing rim
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(2.84, 0.04, 8, 44), brushedSilverMat);
  railRing.rotation.x = Math.PI / 2;
  railRing.scale.set(1.34, 0.94, 1);
  railRing.position.set(padCenterX, padY + 0.56, 0);
  group.add(railRing);

  const stanchionGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.46, 6);
  const stanchionInst = new THREE.InstancedMesh(stanchionGeo, brushedSilverMat, 16);
  const beaconGeo = new THREE.SphereGeometry(0.075, 8, 8);
  const padBeacons: THREE.Mesh[] = [];

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rx = padCenterX + Math.cos(a) * 2.84 * 1.34;
    const rz = Math.sin(a) * 2.84 * 0.94;
    _dummy.position.set(rx, padY + 0.34, rz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    stanchionInst.setMatrixAt(i, _dummy.matrix);

    if (i % 2 === 0) {
      const beacon = new THREE.Mesh(
        beaconGeo,
        i % 4 === 0 ? arcReactorMat : emberBeaconMat,
      );
      beacon.position.set(rx, padY + 0.62, rz);
      group.add(beacon);
      padBeacons.push(beacon);
    }
  }
  stanchionInst.instanceMatrix.needsUpdate = true;
  stanchionInst.computeBoundingSphere();
  group.add(stanchionInst);

  // ============================================================================
  // 5. SWEPT CHAMPAGNE-GOLD / BRUSHED-BRONZE FLANK BUTTRESS FINS
  // ============================================================================
  const rightButtressShape = new THREE.Shape();
  rightButtressShape.moveTo(2.75, 0);
  rightButtressShape.lineTo(4.32, 0);
  rightButtressShape.quadraticCurveTo(3.55, 7.8, 1.72, 16.55);
  rightButtressShape.lineTo(1.18, 16.55);
  rightButtressShape.quadraticCurveTo(2.55, 8.4, 2.75, 0);
  rightButtressShape.closePath();

  const rightButtressGeo = new THREE.ExtrudeGeometry(rightButtressShape, {
    depth: 4.3,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 20,
  });
  rightButtressGeo.translate(0, 6.48, -2.15);

  const rightGoldButtress = new THREE.Mesh(rightButtressGeo, champagneGoldMat);
  rightGoldButtress.castShadow = true;
  group.add(rightGoldButtress);

  // Swept Champagne-Gold Arch Rib hugging the seam between the Glass Curtain & Titanium Spine
  const innerArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.65, 6.55, 0),
    new THREE.Vector3(-2.48, 14.3, 0),
    new THREE.Vector3(-1.35, 19.3, 0),
    new THREE.Vector3(0.85, 22.1, 0),
  ]);
  const upperAtriumCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.55, 6.55, 0),
    new THREE.Vector3(1.15, 15.2, 0),
    new THREE.Vector3(0.42, 23.6, 0),
    new THREE.Vector3(-0.62, 30.1, 0),
  ]);

  [-2.28, 2.28].forEach((zOff) => {
    const innerRib = new THREE.Mesh(
      new THREE.TubeGeometry(innerArchCurve, 26, 0.11, 8, false),
      champagneGoldMat,
    );
    innerRib.position.z = zOff;
    group.add(innerRib);

    const trackRib = new THREE.Mesh(
      new THREE.TubeGeometry(upperAtriumCurve, 26, 0.095, 8, false),
      champagneGoldMat,
    );
    trackRib.position.z = zOff;
    group.add(trackRib);
  });

  // ============================================================================
  // 6. ICONIC LUMINOUS 3D AVENGERS 'A' CREST EMBLEM (FRONT & REAR FACES)
  // ============================================================================
  const createAvengersCrest = () => {
    const crest = new THREE.Group();

    // Outer split brushed-silver ring
    const ringArc = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.105, 10, 42, Math.PI * 1.72),
      brushedSilverMat,
    );
    ringArc.rotation.z = 0.42;
    crest.add(ringArc);

    // Subtle recessed glowing cyan energy halo behind the ring
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.055, 8, 42),
      arcReactorMat,
    );
    haloRing.position.z = -0.04;
    crest.add(haloRing);

    // Stylized Sharp 'A' with swept left diagonal leg & horizontal arrow crossbar
    const leftLegShape = new THREE.Shape();
    leftLegShape.moveTo(-0.78, -1.32);
    leftLegShape.lineTo(-0.46, -1.32);
    leftLegShape.lineTo(0.28, 1.32);
    leftLegShape.lineTo(0.02, 1.32);
    leftLegShape.closePath();

    const rightStemShape = new THREE.Shape();
    rightStemShape.moveTo(0.04, 1.32);
    rightStemShape.lineTo(0.32, 1.32);
    rightStemShape.lineTo(0.46, -0.78);
    rightStemShape.lineTo(0.18, -0.78);
    rightStemShape.closePath();

    const arrowCrossbarShape = new THREE.Shape();
    arrowCrossbarShape.moveTo(-0.34, -0.26);
    arrowCrossbarShape.lineTo(0.62, -0.26);
    arrowCrossbarShape.lineTo(0.62, -0.44);
    arrowCrossbarShape.lineTo(1.02, -0.14); // dynamic right arrow tip
    arrowCrossbarShape.lineTo(0.62, 0.16);
    arrowCrossbarShape.lineTo(0.62, -0.02);
    arrowCrossbarShape.lineTo(-0.26, -0.02);
    arrowCrossbarShape.closePath();

    const crestExtrudeOpts = {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    };

    [leftLegShape, rightStemShape, arrowCrossbarShape].forEach((shape) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, crestExtrudeOpts), brushedSilverMat);
      m.position.z = -0.04;
      crest.add(m);
    });

    // Illuminated cyan accent arrow crossbar core
    const glowBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.16), arcReactorMat);
    glowBar.position.set(0.14, -0.14, 0.05);
    crest.add(glowBar);

    return crest;
  };

  const frontCrest = createAvengersCrest();
  frontCrest.scale.setScalar(1.16);
  frontCrest.position.set(-1.95, 22.05, 2.58);
  frontCrest.rotation.y = 0.05;
  group.add(frontCrest);

  const rearCrest = createAvengersCrest();
  rearCrest.scale.setScalar(1.16);
  rearCrest.position.set(-1.95, 22.05, -2.58);
  rearCrest.rotation.y = Math.PI - 0.05;
  group.add(rearCrest);

  // Crest backlight bathing the titanium spine & blue glass
  const crestLight = new THREE.PointLight(0x38bdf8, 4.2, 16, 1.5);
  crestLight.position.set(-1.5, 22.3, 4.2);
  group.add(crestLight);

  // ============================================================================
  // 7. UPPER PINNACLE ROOFTOP CROWN, SKYLIGHT VENTS & TWIN AVIATION SPIRES
  // ============================================================================
  const crownCap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 4.4), podiumGraniteMat);
  crownCap.position.set(-1.9, 31.35, 0);
  group.add(crownCap);

  // Glowing Arc-Reactor energy conduit column running vertically inside upper pinnacle
  const arcCoreColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 7.6, 12),
    arcReactorMat,
  );
  arcCoreColumn.position.set(-1.45, 27.3, 0);
  group.add(arcCoreColumn);

  const spire1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 2.9, 8), brushedSilverMat);
  spire1.position.set(-2.55, 32.85, 0.85);
  group.add(spire1);

  const spire2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.075, 2.2, 8), brushedSilverMat);
  spire2.position.set(-2.25, 32.5, -0.85);
  group.add(spire2);

  const aviationStrobe1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), arcReactorMat);
  aviationStrobe1.position.set(-2.55, 34.35, 0.85);
  group.add(aviationStrobe1);

  const aviationStrobe2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), emberBeaconMat);
  aviationStrobe2.position.set(-2.25, 33.65, -0.85);
  group.add(aviationStrobe2);

  // ============================================================================
  // 8. 4 HIGH-QUALITY SURROUNDING MULTI-BRANCHED BOTANICAL PLAZA TREES
  // ============================================================================
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkMaps.map,
    normalMap: barkMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.9,
    metalness: 0.02,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x261d17,
    roughness: 0.95,
    metalness: 0.0,
  });
  const leafGeo = createLeafClusterGeometry();
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // Tinted per cluster instance via setColorAt
    roughness: 0.78,
    metalness: 0.02,
  });

  const treeCorners: [number, number][] = [
    [-8.85, 5.85],
    [8.85, 5.85],
    [-8.85, -5.85],
    [8.85, -5.85],
  ];

  const treeCanopies: { pivot: THREE.Group; phase: number }[] = [];
  treeCorners.forEach(([tx, tz], idx) => {
    const { treeGroup, canopyPivot } = createPlazaOrnamentalTree(
      tx,
      tz,
      idx + 1,
      podiumGraniteMat,
      champagneGoldMat,
      barkMat,
      soilMat,
      arcReactorMat,
      leafGeo,
      leafMat,
    );
    group.add(treeGroup);
    treeCanopies.push({ pivot: canopyPivot, phase: idx * 1.45 });
  });

  // Ensure crisp glass canopy overhang accent on north/south podium side
  const sideWingCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 1.4), glassCanopyMat);
  sideWingCanopy.position.set(0, 6.58, 3.6);
  group.add(sideWingCanopy);

  const hitTarget = createHitBox(22, 36, 16, 'blue-sky-tower');
  hitTarget.position.set(0, 17.5, 0);
  group.add(hitTarget);

  let auroraMode = false;

  void _dummy;

  return {
    id: 'blue-sky-tower',
    group,
    hitTarget,
    triggerAction: () => {
      auroraMode = !auroraMode;
      soundFX.playPinChime(auroraMode ? 1.35 : 0.92);
    },
    update: (dt, elapsed) => {
      glassUniforms.uTime.value = elapsed;
      glassUniforms.uAuroraActive.value = THREE.MathUtils.damp(
        glassUniforms.uAuroraActive.value,
        auroraMode ? 1.0 : 0.0,
        2.8,
        dt,
      );

      const reactorTarget = auroraMode ? 2.65 : 1.35;
      arcReactorMat.emissiveIntensity =
        THREE.MathUtils.damp(arcReactorMat.emissiveIntensity, reactorTarget, 3.5, dt) +
        Math.sin(elapsed * 2.8) * 0.25;
      crestLight.intensity = THREE.MathUtils.damp(
        crestLight.intensity,
        auroraMode ? 9.5 : 4.0,
        3.2,
        dt,
      );

      // Gentle breeze sway across the 4 articulated tree canopies
      for (let i = 0; i < treeCanopies.length; i++) {
        const tc = treeCanopies[i];
        tc.pivot.rotation.z = Math.sin(elapsed * 1.25 + tc.phase) * 0.024;
        tc.pivot.rotation.x = Math.cos(elapsed * 0.95 + tc.phase * 1.3) * 0.018;
      }

      // Subtle alternating aviation beacon pulse on helipad & spires
      emberBeaconMat.emissiveIntensity = 1.0 + (Math.sin(elapsed * 3.4) * 0.5 + 0.5) * 1.1;
      void padBeacons;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}

