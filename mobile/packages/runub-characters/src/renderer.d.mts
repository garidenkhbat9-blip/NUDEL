import type { Group } from 'three';
import type { CharacterState, AnimationId } from './index.mjs';
export interface CharacterInstance {
  root: Group;
  update(deltaSeconds: number, animation: AnimationId): void;
  dispose(): void;
}
export function createCharacter(candidate: CharacterState): CharacterInstance;
