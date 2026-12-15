import type { AvatarConfig, Costume, Motion } from './characters.mjs';
/** @deprecated Legacy Step 1 identities only. New discovery uses CatalogSelection.characterId. */
export type CharacterId = 'city' | 'starlight' | 'mint' | 'ninja' | 'sunny' | 'bunny' | 'fox' | 'robo' | 'cosmo' | 'pixel' | 'cloud' | 'captain';
export type OutfitId = Costume;
export type AnimationId = Motion;
export interface CharacterState {
  readonly schemaVersion: 1;
  readonly catalogVersion: 'runub-originals-v1';
  readonly characterId: CharacterId;
  readonly outfitId: OutfitId;
  readonly animation: AnimationId;
}
export const CATALOG_VERSION: CharacterState['catalogVersion'];
export const CHARACTER_IDS: readonly CharacterId[];
export const OUTFIT_IDS: readonly OutfitId[];
export const ANIMATION_IDS: readonly AnimationId[];
export const characters: readonly Readonly<{ characterId: CharacterId; name: string; defaultOutfitId: OutfitId; appearance: Readonly<AvatarConfig> }>[];
export function parseCharacterState(candidate: unknown): CharacterState | null;
export function createCharacterState(characterId: CharacterId, animation?: AnimationId, outfitId?: OutfitId): CharacterState;
export function resolveAppearance(candidate: unknown): AvatarConfig;
