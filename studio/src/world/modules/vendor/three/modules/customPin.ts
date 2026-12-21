import * as THREE from 'three';

export interface CustomPinInstance {
  id: string;
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Architectural Brass & Alabaster Gerege Beacon Pin placed interactively by the user
 */
export function createCustomPinMarker(
  id: string,
  position: [number, number, number],
): CustomPinInstance {
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);

  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.22,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99b38,
    roughness: 0.24,
    metalness: 0.9,
    clearcoat: 0.6,
  });
  const alabasterGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xd99b38,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });

  // 1. Stepped chamfered basalt pedestal (LatheGeometry)
  const plinthGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.88, 0),
      new THREE.Vector2(0.88, 0.16),
      new THREE.Vector2(0.68, 0.26),
      new THREE.Vector2(0.62, 0.42),
      new THREE.Vector2(0, 0.42),
    ],
    16,
  );
  const plinth = new THREE.Mesh(plinthGeo, basaltMat);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Tapered brass survey spire
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 2.25, 10), brassMat);
  mast.position.y = 1.45;
  group.add(mast);

  // 3. Sculpted Gerege tablet finial
  const tablet = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), alabasterGlowMat);
  tablet.scale.set(0.75, 1.35, 0.45);
  tablet.position.y = 2.85;
  group.add(tablet);

  // 4. Precision brass gimbal collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.035, 8, 28), brassMat);
  collar.position.y = 2.85;
  group.add(collar);

  // 5. Subtle ground survey ring
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 28), rippleMat);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.06;
  group.add(ripple);

  const phase = Math.random() * Math.PI * 2;

  return {
    id,
    group,
    update: (elapsed) => {
      tablet.position.y = 2.85 + Math.sin(elapsed * 2.2 + phase) * 0.18;
      tablet.rotation.y = elapsed * 1.05;
      collar.position.y = tablet.position.y;
      collar.rotation.x = Math.sin(elapsed * 1.2 + phase) * 0.55;
      collar.rotation.y = -elapsed * 0.75;

      const rCycle = (elapsed * 0.55 + phase * 0.2) % 1;
      ripple.scale.setScalar(1 + rCycle * 1.5);
      rippleMat.opacity = (1 - rCycle) * 0.55;
    },
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}
