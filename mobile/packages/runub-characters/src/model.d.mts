import * as THREE from 'three';
import type { AvatarConfig, Motion } from './characters.mjs';
export interface CharacterRig {
    root: THREE.Group;
    actor: THREE.Group;
    head: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    update: (delta: number, motion: Motion) => void;
    dispose: () => void;
}
export declare function buildCharacter(c: AvatarConfig): CharacterRig;
