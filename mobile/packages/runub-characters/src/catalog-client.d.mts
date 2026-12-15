import type { AssetRef, Channel, Catalog, CatalogPage, CharacterSummary, CharacterManifest, CatalogSelection } from './catalog.mjs';
export interface CatalogSnapshot { pointer: Channel; catalog: Catalog; stale: boolean; error?: string }
export interface CatalogClientOptions {
  read(path: string, options: { maxBytes: number; cache: 'no-store' | 'immutable' }): Promise<Uint8Array>;
  sha256(bytes: Uint8Array): Promise<string> | string;
  decodeJson?(bytes: Uint8Array): unknown;
  cache?: { get(path: string): Promise<Uint8Array | undefined>; put(path: string, bytes: Uint8Array): Promise<void> };
  supportedProfiles: readonly string[];
}
export function createCatalogClient(options: CatalogClientOptions): {
  refresh(channel?: Channel['channel']): Promise<CatalogSnapshot>;
  restore(pointer: Channel): Promise<CatalogSnapshot>;
  page(catalog: Catalog, index: number): Promise<CatalogPage>;
  manifest(entry: CharacterSummary): Promise<CharacterManifest>;
  selection(selection: CatalogSelection): Promise<{ manifest: CharacterManifest; modelBytes: Uint8Array }>;
  asset(ref: AssetRef): Promise<Uint8Array>;
};
