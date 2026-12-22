export const CATALOG_SCHEMA_VERSION: 2;
export const PROCEDURAL_PROFILE: 'runub-procedural-v1';
export const GLB_PROFILE: 'gltf2-animation-v1';
export const VOXEL_PROFILE: 'nudel-voxel-v1';
export interface VoxelConfig { id: string; name: string; look: number }
export interface AssetRef { path: string; sha256: string; bytes: number; mediaType: 'application/json' | 'image/png' | 'model/gltf-binary' }
export interface Channel { schemaVersion: 2; channel: 'stable' | 'preview'; generation: number; catalog: AssetRef }
export interface Catalog { schemaVersion: 2; releaseId: string; characterCount: number; pages: AssetRef[] }
export interface CharacterSummary { characterId: string; name: string; assetVersion: string; thumbnail: AssetRef; manifest: AssetRef }
export interface CatalogPage { schemaVersion: 2; characters: CharacterSummary[] }
export interface CatalogAnimation { animationId: string; clip: string | null; loop: boolean }
export interface CatalogOutfit { outfitId: string; name: string; model: AssetRef; staticPreview?: AssetRef; animations: CatalogAnimation[] }
export interface CharacterManifest {
  schemaVersion: 2; characterId: string; name: string; assetVersion: string; thumbnail: AssetRef;
  engineProfile: 'runub-procedural-v1' | 'gltf2-animation-v1' | 'nudel-voxel-v1'; defaultOutfitId: string; outfits: CatalogOutfit[];
}
export interface CatalogSelection { schemaVersion: 2; characterId: string; assetVersion: string; manifest: AssetRef; outfitId: string; animationId: string }
export function validateAssetRef(value: unknown, mediaType?: AssetRef['mediaType']): AssetRef;
export function validateChannel(value: unknown): Channel;
export function validateCatalog(value: unknown): Catalog;
export function validatePage(value: unknown): CatalogPage;
export function validateManifest(value: unknown): CharacterManifest;
export function validateSelection(value: unknown, manifest: CharacterManifest): CatalogSelection;
export function createCatalogSelection(entry: CharacterSummary, manifest: CharacterManifest, outfitId?: string, animationId?: string): CatalogSelection;
export function validateProceduralConfig(value: unknown): import('./characters.mjs').AvatarConfig;
export function validateVoxelConfig(value: unknown): VoxelConfig;
export function validateModelConfig(value: unknown, engineProfile: 'nudel-voxel-v1'): VoxelConfig;
export function validateModelConfig(value: unknown, engineProfile: CharacterManifest['engineProfile']): VoxelConfig | import('./characters.mjs').AvatarConfig;
