import type { CharacterSummary, CharacterManifest, CatalogSelection, Channel } from '../../packages/runub-characters/src/catalog.mjs';
import type { AvatarConfig } from '../../packages/runub-characters/src/characters.mjs';
import type { CatalogClientOptions, CatalogSnapshot, createCatalogClient } from '../../packages/runub-characters/src/catalog-client.mjs';
import type { SavedRunner } from './contracts.mjs';
export interface LoadedRunner { manifest: CharacterManifest; selection: CatalogSelection; config: AvatarConfig }
export interface PackagedSnapshot { pointer: Channel; objects: Record<string, { encoding: string; data: string }> }
export function createByteCache(limit?: number): NonNullable<CatalogClientOptions['cache']> & { readonly byteLength: number };
export function packagedTransport(snapshot: PackagedSnapshot): CatalogClientOptions['read'];
export function createShowroomRepository(options: Pick<CatalogClientOptions, 'read' | 'sha256' | 'cache'>): {
  client: ReturnType<typeof createCatalogClient>;
  discover(): Promise<{ snapshot: CatalogSnapshot; entries: CharacterSummary[] }>;
  load(entry: CharacterSummary, outfitId?: string): Promise<LoadedRunner>;
  restore(saved: SavedRunner, entries: CharacterSummary[]): Promise<LoadedRunner>;
  thumbnail(entry: CharacterSummary): Promise<string>;
};
