import type { CharacterManifest, CatalogSelection } from '../../packages/runub-characters/src/catalog.mjs';
import type { AvatarConfig } from '../../packages/runub-characters/src/characters.mjs';
export const BRIDGE_VERSION: 1;
export const RUNNER_STORAGE_KEY: string;
export type SavedRunner = { version: 1; catalogVersion: string; selection: CatalogSelection };
export type ViewerCommand = { version: 1; session: string; requestId: number } & (
  { type: 'set'; manifest: CharacterManifest; selection: CatalogSelection; config: AvatarConfig } |
  { type: 'activity'; active: boolean; reducedMotion: boolean } |
  { type: 'motion'; animationId: string } | { type: 'dispose' | 'inspect' });
export type ViewerEvent = { version: 1; session: string } & (
  { type: 'ready'; profile: 'runub-procedural-v1' } |
  { type: 'applied'; requestId: number; characterId: string; outfitId: string; durationMs: number } |
  { type: 'swipe'; direction: -1 | 1 } | { type: 'error'; requestId: number; message: string } |
  { type: 'stats'; metrics: Record<string, unknown> });
export function parseViewerCommand(raw: unknown, session: string): ViewerCommand | null;
export function parseViewerEvent(raw: unknown, session: string): ViewerEvent | null;
export function savedRunner(catalogVersion: string, selection: CatalogSelection, manifest: CharacterManifest): SavedRunner;
export function parseSavedRunner(raw: unknown): SavedRunner | null;
export function isEquipped(saved: SavedRunner | null, selection: CatalogSelection | null): boolean;
