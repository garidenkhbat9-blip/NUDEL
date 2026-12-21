import * as THREE from 'three';

export type SupercarVariant = 'hyper-wedge' | 'aero-gt' | 'bugatti-speedster';

export interface SupercarOptions {
  /** Primary clearcoat body paint color (hex string or number) */
  color?: THREE.ColorRepresentation;
  /** Secondary trim / racing stripe / C-line accent color */
  accentColor?: THREE.ColorRepresentation;
  /** Brake caliper accent color */
  caliperColor?: THREE.ColorRepresentation;
  /** Alloy rim metallic finish */
  rimColor?: THREE.ColorRepresentation;
  /** Body silhouette archetype */
  variant?: SupercarVariant;
  /** Uniform scale multiplier (default 1.0 -> ~3.18m long in scene scale) */
  scale?: number;
  /** Initial headlight intensity (0 = day off, 1 = night full beams) */
  initialLightIntensity?: number;
  /** Optional shared headlight ground projection texture */
  beamTexture?: THREE.Texture;
  /** Optional shared taillight glow texture */
  tailGlowTexture?: THREE.Texture;
  /** Reduces physical glass transmission overhead on SoftwareGL */
  isSoftwareGl?: boolean;
}

export interface SupercarInstance {
  group: THREE.Group;
  /** Call every frame with travel distance delta (speed * dt) to spin wheels accurately */
  spinWheels: (distanceDelta: number) => void;
  /** Sets headlight beams, DRLs, and taillights (0 = day, 0.55 = dusk, 1 = night) */
  setLightIntensity: (intensity: number) => void;
  /** Tire outer radius in local (unscaled) coordinates */
  wheelRadius: number;
}

export interface SupercarPreset {
  variant: SupercarVariant;
  color: string;
  accentColor: string;
  caliperColor: string;
  rimColor: string;
  label: string;
}

export const SUPERCAR_PRESETS: SupercarPreset[] = [
  {
    variant: 'hyper-wedge',
    color: '#ff5500',
    accentColor: '#111827',
    caliperColor: '#ff5500',
    rimColor: '#cbd5e1',
    label: 'Arancio Orange',
  },
  {
    variant: 'aero-gt',
    color: '#0ea5e9',
    accentColor: '#0f172a',
    caliperColor: '#facc15',
    rimColor: '#e2e8f0',
    label: 'Electric Cyan',
  },
  {
    variant: 'hyper-wedge',
    color: '#dc2626',
    accentColor: '#18181b',
    caliperColor: '#facc15',
    rimColor: '#cbd5e1',
    label: 'Rosso Corsa',
  },
  {
    variant: 'bugatti-speedster',
    color: '#1e293b',
    accentColor: '#f97316',
    caliperColor: '#f97316',
    rimColor: '#94a3b8',
    label: 'Stealth Carbon Amber',
  },
  {
    variant: 'aero-gt',
    color: '#eab308',
    accentColor: '#111827',
    caliperColor: '#ef4444',
    rimColor: '#1e293b',
    label: 'Giallo Yellow',
  },
  {
    variant: 'bugatti-speedster',
    color: '#f1f5f9',
    accentColor: '#2563eb',
    caliperColor: '#2563eb',
    rimColor: '#e2e8f0',
    label: 'Pearl White & Cobalt',
  },
  {
    variant: 'hyper-wedge',
    color: '#059669',
    accentColor: '#0f172a',
    caliperColor: '#eab308',
    rimColor: '#d4af37',
    label: 'Emerald Gold',
  },
  {
    variant: 'aero-gt',
    color: '#9333ea',
    accentColor: '#1e1b4b',
    caliperColor: '#38bdf8',
    rimColor: '#cbd5e1',
    label: 'Ultraviolet',
  },
];

const _geoCache = new Map<string, THREE.BufferGeometry>();
const _matCache = new Map<string, THREE.Material>();
let _sharedBeamTex: THREE.CanvasTexture | null = null;
let _sharedTailTex: THREE.CanvasTexture | null = null;

function getSharedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = _geoCache.get(key);
  if (existing) return existing as T;
  const g = factory();
  g.userData.shared = true;
  _geoCache.set(key, g);
  return g;
}

function getSharedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = _matCache.get(key);
  if (existing) return existing as T;
  const m = factory();
  m.userData.shared = true;
  _matCache.set(key, m);
  return m;
}

/**
 * Generates a dual-projector xenon headlight beam texture projected onto asphalt.
 * Uses layered soft gradients instead of ctx.filter blur for fast cross-browser load.
 */
export function createHeadlightBeamTexture(): THREE.CanvasTexture {
  if (_sharedBeamTex) return _sharedBeamTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);

  // Soft outer fan + layered inner beam (avoids expensive Canvas 2D blur filter)
  const drawCone = (centerY: number, spreadY: number) => {
    const layers = [
      { spread: 1.08, startY: 16, endX: 252, alpha0: 0.28, alpha1: 0.16, alpha2: 0.06 },
      { spread: 0.82, startY: 11, endX: 235, alpha0: 0.56, alpha1: 0.34, alpha2: 0.12 },
      { spread: 0.42, startY: 5, endX: 185, alpha0: 0.88, alpha1: 0.42, alpha2: 0.08 },
    ];
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const s = spreadY * l.spread;
      const grad = ctx.createLinearGradient(6, centerY, l.endX, centerY);
      grad.addColorStop(0.0, `rgba(255, 252, 238, ${l.alpha0})`);
      grad.addColorStop(0.22, `rgba(224, 244, 255, ${l.alpha1})`);
      grad.addColorStop(0.62, `rgba(186, 230, 253, ${l.alpha2})`);
      grad.addColorStop(1.0, 'rgba(147, 197, 253, 0.0)');

      ctx.beginPath();
      ctx.moveTo(6, centerY - l.startY);
      ctx.quadraticCurveTo(l.endX * 0.5, centerY - s * 0.65, l.endX, centerY - s);
      ctx.lineTo(l.endX, centerY + s);
      ctx.quadraticCurveTo(l.endX * 0.5, centerY + s * 0.65, 6, centerY + l.startY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
  };

  drawCone(82, 54);
  drawCone(174, 54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  _sharedBeamTex = tex;
  return tex;
}

/**
 * Generates a soft crimson taillight ground-reflection aura texture.
 */
export function createTaillightGlowTexture(): THREE.CanvasTexture {
  if (_sharedTailTex) return _sharedTailTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(255, 45, 70, 0.88)');
  grad.addColorStop(0.45, 'rgba(239, 35, 60, 0.35)');
  grad.addColorStop(1.0, 'rgba(220, 20, 40, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  _sharedTailTex = tex;
  return tex;
}

function createBodyProfileGeometry(variant: SupercarVariant): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();

  if (variant === 'hyper-wedge') {
    // Low razor-sharp Lamborghini/Koenigsegg wedge (+X is forward)
    shape.moveTo(-1.42, 0.14);
    shape.lineTo(1.48, 0.12); // flat undertray
    shape.lineTo(1.56, 0.2); // nose tip
    shape.quadraticCurveTo(1.36, 0.36, 0.84, 0.43); // aggressive hood slope
    shape.lineTo(0.24, 0.69); // steep raked windshield
    shape.quadraticCurveTo(-0.18, 0.74, -0.58, 0.64); // coupe roof crest
    shape.lineTo(-1.34, 0.5); // fastback engine deck
    shape.lineTo(-1.48, 0.44); // tail lip
    shape.lineTo(-1.42, 0.14);
  } else if (variant === 'bugatti-speedster') {
    // Sculpted Chiron/Mistral grand-tourer hypercar silhouette
    shape.moveTo(-1.42, 0.14);
    shape.lineTo(1.48, 0.13);
    shape.quadraticCurveTo(1.58, 0.24, 1.46, 0.34); // horseshoe nose bluff
    shape.quadraticCurveTo(1.18, 0.43, 0.76, 0.46); // muscular front deck
    shape.quadraticCurveTo(0.42, 0.66, 0.15, 0.73); // curved windscreen
    shape.quadraticCurveTo(-0.24, 0.76, -0.68, 0.66); // teardrop roofline
    shape.quadraticCurveTo(-1.12, 0.56, -1.44, 0.46); // sweeping tail
    shape.lineTo(-1.42, 0.14);
  } else {
    // 'aero-gt' — McLaren / Ferrari fluid aero teardrop
    shape.moveTo(-1.4, 0.14);
    shape.lineTo(1.48, 0.12);
    shape.quadraticCurveTo(1.58, 0.19, 1.44, 0.31); // curved splitter nose
    shape.bezierCurveTo(1.16, 0.4, 0.92, 0.41, 0.72, 0.45); // sculpted front clamshell
    shape.quadraticCurveTo(0.45, 0.64, 0.16, 0.71); // bubble canopy rake
    shape.quadraticCurveTo(-0.22, 0.74, -0.64, 0.63); // arched canopy rear
    shape.bezierCurveTo(-0.96, 0.54, -1.24, 0.5, -1.44, 0.46); // flared ducktail
    shape.lineTo(-1.4, 0.14);
  }

  const depth = 1.04;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.065,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function createFenderFlareGeometry(): THREE.ExtrudeGeometry {
  // Muscular sculpted arch wrapping top of wheel well
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.335, 0.05, Math.PI - 0.05, false);
  shape.absarc(0, 0, 0.255, Math.PI - 0.05, 0.05, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.07);
  return geo;
}

function createLowProfileTireGeometry(radius: number, width: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const innerR = radius * 0.68;
  const pts = [
    new THREE.Vector2(innerR, -hw * 0.85),
    new THREE.Vector2(radius * 0.92, -hw),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(radius * 0.92, hw),
    new THREE.Vector2(innerR, hw * 0.85),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  // Rotate so wheel axis lies along Z
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createCanopyGeometry(variant: SupercarVariant): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  if (variant === 'hyper-wedge') {
    shape.moveTo(-0.78, 0.44);
    shape.lineTo(0.8, 0.42);
    shape.lineTo(0.24, 0.71);
    shape.quadraticCurveTo(-0.18, 0.76, -0.62, 0.65);
    shape.closePath();
  } else {
    shape.moveTo(-0.82, 0.44);
    shape.lineTo(0.76, 0.44);
    shape.quadraticCurveTo(0.42, 0.66, 0.14, 0.73);
    shape.quadraticCurveTo(-0.24, 0.76, -0.68, 0.65);
    shape.closePath();
  }

  const depth = 0.74;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Builds a complete, sculpted, studio-grade 3D supercar (+X forward, tires grounded at y = 0).
 * Self-contained and ready to drop into any Three.js city map.
 */
export function createSupercar(options: SupercarOptions = {}): SupercarInstance {
  const variant: SupercarVariant = options.variant ?? 'hyper-wedge';
  const scale = options.scale ?? 1.0;
  const wheelRadius = 0.24;

  const group = new THREE.Group();
  group.name = `supercar-${variant}`;

  const modelRoot = new THREE.Group();
  if (scale !== 1.0) modelRoot.scale.setScalar(scale);
  group.add(modelRoot);

  // Materials
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.color ?? '#ff5500'),
    roughness: 0.18,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.accentColor ?? '#111827'),
    roughness: 0.26,
    metalness: 0.48,
    clearcoat: 0.8,
  });

  const carbonMat = getSharedMat(
    'carbon',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0x11151d,
        roughness: 0.34,
        metalness: 0.42,
      }),
  );

  const canopyMat = getSharedMat(options.isSoftwareGl ? 'canopy-sw' : 'canopy-hw', () =>
    options.isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0x0b1628,
          roughness: 0.08,
          metalness: 0.88,
          envMapIntensity: 1.4,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x091322,
          roughness: 0.05,
          metalness: 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          ior: 1.5,
          reflectivity: 0.95,
          envMapIntensity: 1.65,
        }),
  );

  const tireMat = getSharedMat(
    'tire',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0x0c1017,
        roughness: 0.86,
        metalness: 0.05,
      }),
  );

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.rimColor ?? '#cbd5e1'),
    roughness: 0.2,
    metalness: 0.92,
  });

  const discMat = getSharedMat(
    'disc',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.35,
        metalness: 0.85,
      }),
  );

  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.caliperColor ?? '#ff5500'),
    roughness: 0.28,
    metalness: 0.45,
  });

  const titaniumMat = getSharedMat(
    'titanium',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.22,
        metalness: 0.95,
      }),
  );

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 3.4,
    roughness: 0.1,
  });

  const drlAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xbae6fd,
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff99a8,
    emissive: 0xff1e38,
    emissiveIntensity: 2.8,
    roughness: 0.12,
  });

  // 1. Main Sculpted Lower Chassis (cached per variant)
  const bodyGeo = getSharedGeo(`body:${variant}`, () => createBodyProfileGeometry(variant));
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  modelRoot.add(bodyMesh);

  // Dark inner underbody chassis floor & wheel wells (prevents see-through gaps)
  const underbodyGeo = getSharedGeo('underbody', () => new THREE.BoxGeometry(2.85, 0.14, 1.06));
  const underbody = new THREE.Mesh(underbodyGeo, carbonMat);
  underbody.position.set(0.02, 0.18, 0);
  modelRoot.add(underbody);

  // 2. Sculpted Teardrop Glass Canopy + Dark Cabin Core (cached per variant)
  const canopyGeo = getSharedGeo(`canopy:${variant}`, () => createCanopyGeometry(variant));
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0.03, 0.02, 0);
  modelRoot.add(canopyMesh);

  // Variant-specific upper bodywork details
  if (variant === 'bugatti-speedster') {
    // Iconic contrasting central racing spine + sweeping C-line air-intake hoops
    const spine = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.035, 0.22), accentMat);
    spine.position.set(0.02, 0.52, 0);
    // Tilt front spine along hood and keep roof strip sleek
    spine.visible = false; // Replaced by sculpted hood + rear spine strips below
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 0.22), accentMat);
    hoodStripe.position.set(1.08, 0.37, 0);
    hoodStripe.rotation.z = -0.23;
    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.025, 0.22), accentMat);
    roofStripe.position.set(-0.22, 0.775, 0);
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.025, 0.22), accentMat);
    rearStripe.position.set(-1.02, 0.59, 0);
    rearStripe.rotation.z = 0.2;
    modelRoot.add(hoodStripe, roofStripe, rearStripe);

    [-0.59, 0.59].forEach((sz) => {
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.18, 0.68, sz),
        new THREE.Vector3(-0.32, 0.62, sz * 1.04),
        new THREE.Vector3(-0.48, 0.39, sz * 1.05),
        new THREE.Vector3(-0.18, 0.22, sz),
      ]);
      const cHoop = new THREE.Mesh(new THREE.TubeGeometry(cCurve, 18, 0.028, 8, false), accentMat);
      modelRoot.add(cHoop);
    });
  } else if (variant === 'hyper-wedge') {
    // Transparent louvered engine bay cover with subtle twin-turbo block glow inside
    const engineBay = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 0.56), accentMat);
    engineBay.position.set(-0.92, 0.54, 0);
    engineBay.rotation.z = 0.19;
    modelRoot.add(engineBay);

    for (let l = 0; l < 4; l++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.52), carbonMat);
      louver.position.set(-0.72 - l * 0.14, 0.61 - l * 0.026, 0);
      louver.rotation.z = 0.28;
      modelRoot.add(louver);
    }
  } else {
    // 'aero-gt' — Roof snorkel air-scoop & twin hood extractor vents
    const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.18), accentMat);
    roofScoop.position.set(-0.28, 0.76, 0);
    modelRoot.add(roofScoop);

    [-0.24, 0.24].forEach((vz) => {
      const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.18), carbonMat);
      hoodVent.position.set(1.02, 0.39, vz);
      hoodVent.rotation.z = -0.22;
      modelRoot.add(hoodVent);
    });
  }

  // 3. Widebody Sculpted Fender Flares + Side Air-Intake Scoops (cached)
  const fenderGeo = getSharedGeo('fender', () => createFenderFlareGeometry());
  const axleFrontX = 0.94;
  const axleRearX = -0.88;
  const trackHalfZ = 0.56;

  [axleFrontX, axleRearX].forEach((ax, idx) => {
    [-1, 1].forEach((side) => {
      const flare = new THREE.Mesh(fenderGeo, bodyPaintMat);
      flare.position.set(ax, wheelRadius + 0.01, side * (trackHalfZ + 0.015));
      if (idx === 1) flare.scale.set(1.08, 1.06, 1.15); // wider muscular rear haunches
      modelRoot.add(flare);
    });
  });

  // Side intake scoops & sculpted carbon side skirts
  [-1, 1].forEach((side) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 0.13), carbonMat);
    skirt.position.set(0.02, 0.135, side * 0.57);
    modelRoot.add(skirt);

    const intakeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.09), carbonMat);
    intakeFrame.position.set(-0.34, 0.34, side * 0.565);
    intakeFrame.rotation.y = side * -0.14;
    modelRoot.add(intakeFrame);

    const intakeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.035), accentMat);
    intakeBlade.position.set(-0.36, 0.35, side * 0.6);
    intakeBlade.rotation.y = side * -0.18;
    modelRoot.add(intakeBlade);

    // Side wing mirrors on angled stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.13), carbonMat);
    stalk.position.set(0.36, 0.51, side * 0.55);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.1), bodyPaintMat);
    mirrorCap.position.set(0.35, 0.53, side * 0.62);
    modelRoot.add(stalk, mirrorCap);
  });

  // 4. Front Carbon Aero Splitter, Canards & Rear 4-Fin Diffuser + Quad Exhausts
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.038, 1.24), carbonMat);
  frontSplitter.position.set(1.52, 0.115, 0);
  modelRoot.add(frontSplitter);

  [-0.61, 0.61].forEach((cz) => {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.025), carbonMat);
    canard.position.set(1.48, 0.16, cz);
    modelRoot.add(canard);
  });

  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 1.18), carbonMat);
  rearDiffuser.position.set(-1.45, 0.17, 0);
  modelRoot.add(rearDiffuser);

  [-0.38, -0.14, 0.14, 0.38].forEach((fz) => {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.024), carbonMat);
    strake.position.set(-1.52, 0.155, fz);
    modelRoot.add(strake);
  });

  // Quad titanium exhaust tips
  const exhaustGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.1, 10);
  exhaustGeo.rotateZ(Math.PI / 2);
  [-0.24, -0.14, 0.14, 0.24].forEach((ez) => {
    const pipe = new THREE.Mesh(exhaustGeo, titaniumMat);
    pipe.position.set(-1.53, 0.27, ez);
    modelRoot.add(pipe);
  });

  // 5. Rear Aerodynamic GT Wing (variant-specific styling)
  if (variant === 'hyper-wedge' || variant === 'aero-gt') {
    const wingY = variant === 'hyper-wedge' ? 0.78 : 0.72;
    const wingDeck = new THREE.Mesh(
      getSharedGeo('wingDeck', () => new THREE.BoxGeometry(0.26, 0.032, 1.26)),
      carbonMat,
    );
    wingDeck.position.set(-1.42, wingY, 0);
    wingDeck.rotation.z = -0.12;
    modelRoot.add(wingDeck);

    // Painted accent trim along rear wing trailing lip
    const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 1.24), bodyPaintMat);
    wingEdge.position.set(-1.53, wingY + 0.015, 0);
    modelRoot.add(wingEdge);

    // Swan-neck pylons & endplates
    [-0.24, 0.24].forEach((pz) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.028), carbonMat);
      pylon.position.set(-1.33, wingY - 0.12, pz);
      pylon.rotation.z = 0.22;
      modelRoot.add(pylon);
    });
    [-0.63, 0.63].forEach((ez) => {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.024), bodyPaintMat);
      endplate.position.set(-1.42, wingY - 0.01, ez);
      modelRoot.add(endplate);
    });
  } else {
    // Bugatti clean active speedster ducktail lip
    const activeLip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 1.06), accentMat);
    activeLip.position.set(-1.42, 0.56, 0);
    activeLip.rotation.z = -0.24;
    modelRoot.add(activeLip);
  }

  // 6. Detailed 4-Wheel Assemblies (shared wheel geometries across all cars)
  const tireGeo = getSharedGeo('tire', () => createLowProfileTireGeometry(wheelRadius, 0.21));
  const rimRingGeo = getSharedGeo(
    'rimRing',
    () => new THREE.TorusGeometry(wheelRadius * 0.68, 0.018, 8, 20),
  );
  const hubGeo = getSharedGeo('hub', () => {
    const g = new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const discGeo = getSharedGeo('disc', () => {
    const g = new THREE.CylinderGeometry(0.145, 0.145, 0.03, 14);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const spokeGeo = getSharedGeo(
    'spoke',
    () => new THREE.BoxGeometry(0.022, wheelRadius * 0.65, 0.02),
  );
  const caliperGeo = getSharedGeo('caliper', () => new THREE.BoxGeometry(0.085, 0.11, 0.055));

  const spinningWheels: THREE.Group[] = [];

  [axleFrontX, axleRearX].forEach((ax) => {
    [-1, 1].forEach((side) => {
      const wheelHub = new THREE.Group();
      wheelHub.position.set(ax, wheelRadius, side * trackHalfZ);
      modelRoot.add(wheelHub);

      // Non-spinning brake rotor + bright painted brake caliper
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.z = -side * 0.02;
      wheelHub.add(disc);

      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(-0.08, 0.04, side * 0.015);
      wheelHub.add(caliper);

      // Spinning assembly
      const spinGroup = new THREE.Group();
      wheelHub.add(spinGroup);
      spinningWheels.push(spinGroup);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      spinGroup.add(tire);

      const rimRing = new THREE.Mesh(rimRingGeo, rimMat);
      rimRing.position.z = side * 0.075;
      spinGroup.add(rimRing);

      const centerCap = new THREE.Mesh(hubGeo, rimMat);
      centerCap.position.z = side * 0.025;
      spinGroup.add(centerCap);

      // 5 twin-angled alloy spokes
      for (let s = 0; s < 5; s++) {
        const ang = (s / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.position.set(Math.cos(ang) * 0.082, Math.sin(ang) * 0.082, side * 0.068);
        spoke.rotation.z = ang - Math.PI / 2;
        spinGroup.add(spoke);
      }
    });
  });

  // 7. LED Projectors, Signature DRLs, Rear Lightbar & Night Headlight Ground Cones
  [-0.43, 0.43].forEach((hz) => {
    // Dark recessed housing
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.2), carbonMat);
    bezel.position.set(1.44, 0.295, hz);
    bezel.rotation.y = hz > 0 ? -0.25 : 0.25;
    modelRoot.add(bezel);

    // Twin crystal projector eyes
    [-0.04, 0.04].forEach((off) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.042, 0.055), headlightMat);
      eye.position.set(1.48, 0.295, hz + off);
      modelRoot.add(eye);
    });

    // Sharp Lambo / McLaren signature DRL blade
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.03), drlAccentMat);
    drl.position.set(1.37, 0.34, hz * 1.06);
    drl.rotation.z = -0.28;
    drl.rotation.y = hz > 0 ? -0.18 : 0.18;
    modelRoot.add(drl);
  });

  // Rear full-width or twin-pod glowing crimson LED taillights
  if (variant === 'aero-gt') {
    // Ferrari / Pagani iconic twin round LED tail rings
    [-0.46, -0.31, 0.31, 0.46].forEach((tz) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.015, 8, 16), taillightMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-1.47, 0.39, tz);
      modelRoot.add(ring);
    });
  } else {
    // Aggressive full-width razor LED taillight bar + side fangs
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 1.08), taillightMat);
    bar.position.set(-1.46, 0.39, 0);
    modelRoot.add(bar);

    [-0.48, 0.48].forEach((fz) => {
      const fang = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.14), taillightMat);
      fang.position.set(-1.45, 0.37, fz);
      modelRoot.add(fang);
    });
  }

  // Night Headlight Projection Cone (ground pool + tilted soft air haze)
  const ownBeamTex = options.beamTexture ?? createHeadlightBeamTexture();
  const ownTailTex = options.tailGlowTexture ?? createTaillightGlowTexture();

  const groundBeamMat = new THREE.MeshBasicMaterial({
    map: ownBeamTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  });

  const groundBeam = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.95), groundBeamMat);
  groundBeam.rotation.x = -Math.PI / 2;
  // Center plane ahead of front bumper (+X)
  groundBeam.position.set(1.48 + 2.35, 0.022, 0);
  modelRoot.add(groundBeam);

  // Subtle volumetric air-beam projection cone angling downward from headlights
  const airBeamMat = new THREE.MeshBasicMaterial({
    map: ownBeamTex,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const airBeam = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.35), airBeamMat);
  airBeam.rotation.set(-Math.PI / 2, 0.06, 0);
  airBeam.position.set(1.48 + 1.68, 0.19, 0);
  modelRoot.add(airBeam);

  // Soft crimson rear asphalt glow under taillights at night
  const tailGlowMat = new THREE.MeshBasicMaterial({
    map: ownTailTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  });
  const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.4), tailGlowMat);
  tailGlow.rotation.x = -Math.PI / 2;
  tailGlow.position.set(-1.66, 0.02, 0);
  modelRoot.add(tailGlow);

  const setLightIntensity = (rawIntensity: number) => {
    const k = THREE.MathUtils.clamp(rawIntensity, 0, 1);
    const active = k > 0.04;

    groundBeam.visible = active;
    airBeam.visible = active;
    tailGlow.visible = active;

    groundBeamMat.opacity = k * 0.64;
    airBeamMat.opacity = k * 0.16;
    tailGlowMat.opacity = k * 0.44;

    headlightMat.emissiveIntensity = 0.2 + k * 3.4;
    drlAccentMat.emissiveIntensity = 0.25 + k * 2.55;
    taillightMat.emissiveIntensity = 0.35 + k * 2.65;
  };

  setLightIntensity(options.initialLightIntensity ?? 1.0);

  return {
    group,
    wheelRadius: wheelRadius * scale,
    spinWheels: (distanceDelta: number) => {
      // Car moves forward along +X -> wheel spins negatively around local Z
      const angleDelta = -(distanceDelta / (wheelRadius * scale));
      for (let i = 0; i < spinningWheels.length; i++) {
        spinningWheels[i].rotation.z += angleDelta;
      }
    },
    setLightIntensity,
  };
}
