import type { AvatarConfig } from './characters.mjs';
import type { CharacterManifest, CatalogSelection } from './catalog.mjs';
import type { CharacterInstance } from './renderer.mjs';
export function createCatalogCharacter(manifest: CharacterManifest, selection: CatalogSelection, config: AvatarConfig): CharacterInstance;
