import type * as THREE from 'three';

export type ModuleLayer = 'imaginative' | 'landmarks' | 'sky' | 'ground';

export type AtmosphereMode = 'night' | 'golden' | 'day';

export type ModuleId =
  | 'walking-mecha'
  | 'alien-ufo'
  | 'zaisan-memorial'
  | 'sukhbaatar-statue'
  | 'state-palace'
  | 'blue-sky-tower'
  | 'shangri-la-centre'
  | 'new-mongol-kosen'
  | 'sky-gers'
  | 'aerial-tram'
  | 'holo-compass'
  | 'gerel-gudamj'
  | 'kinetic-boulevard'
  | 'river-bridge'
  | 'deer-trail';

export interface SceneModuleInstance {
  id: ModuleId;
  group: THREE.Group;
  hitTarget: THREE.Object3D;
  update: (dt: number, elapsed: number) => void;
  setAtmosphere?: (mode: AtmosphereMode) => void;
  setTrafficSpeed?: (speed: number) => void;
  setMechaSpeed?: (speed: number) => void;
  setPhaseTime?: (phaseTime: number) => void;
  /** Studio: length of one full show (arrive, act, leave), for modules that play one. */
  cycleSeconds?: number;
  triggerAction?: () => void;
  getRideTransform?: (outPos: THREE.Vector3, outLook: THREE.Vector3) => boolean;
  dispose: () => void;
}

export interface ModuleMetadata {
  id: ModuleId;
  nameMn: string;
  layer: ModuleLayer;
  layerLabelMn: string;
  shortDescMn: string;
  howItWorksMn: string;
  integrationTipMn: string;
  focusPosition: [number, number, number];
  cameraOffset: [number, number, number];
  actionLabelMn?: string;
  codeSnippet: string;
}

export interface CustomMapPin {
  id: string;
  label: string;
  position: [number, number, number];
}
