import { validateManifest, validateSelection, validateProceduralConfig, validateAssetRef } from '../../packages/runub-characters/src/catalog.mjs';

export const BRIDGE_VERSION = 1;
export const RUNNER_STORAGE_KEY = 'nudel.equipped-runner.v1';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const sessionId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{8,80}$/.test(value);
const requestId = value => Number.isSafeInteger(value) && value >= 0;

export function parseViewerCommand(raw, session) {
  if (typeof raw !== 'string' || raw.length > 65536) return null;
  try {
    const value = JSON.parse(raw);
    if (!record(value) || value.version !== BRIDGE_VERSION || value.session !== session || !sessionId(session) || !requestId(value.requestId)) return null;
    if (value.type === 'set') {
      validateManifest(value.manifest); validateSelection(value.selection, value.manifest); validateProceduralConfig(value.config);
      if (value.config.id !== value.selection.characterId || value.config.name !== value.manifest.name || value.manifest.engineProfile !== 'runub-procedural-v1') return null;
      return value;
    }
    if (value.type === 'activity' && typeof value.active === 'boolean' && typeof value.reducedMotion === 'boolean') return value;
    if (value.type === 'motion' && ['idle', 'walk', 'run', 'celebrate'].includes(value.animationId)) return value;
    if (value.type === 'dispose' || value.type === 'inspect') return value;
  } catch { /* Reject malformed transport data before touching the renderer. */ }
  return null;
}

export function parseViewerEvent(raw, session) {
  if (typeof raw !== 'string' || raw.length > 16384) return null;
  try {
    const value = JSON.parse(raw);
    if (!record(value) || value.version !== BRIDGE_VERSION || value.session !== session || !sessionId(session)) return null;
    if (value.type === 'ready' && value.profile === 'runub-procedural-v1') return value;
    if (value.type === 'applied' && requestId(value.requestId) && id(value.characterId) && id(value.outfitId) && Number.isFinite(value.durationMs)) return value;
    if (value.type === 'swipe' && [-1, 1].includes(value.direction)) return value;
    if (value.type === 'error' && typeof value.message === 'string' && value.message.length <= 200 && requestId(value.requestId)) return value;
    if (value.type === 'stats' && record(value.metrics)) return value;
  } catch { /* Native messages and iframe messages share the same validator. */ }
  return null;
}

/** Pinned data contract for persistence and the future map; no position/GPS fields. */
export function savedRunner(catalogVersion, selection, manifest) {
  if (!id(catalogVersion)) throw new TypeError('Invalid catalog version');
  validateSelection(selection, manifest);
  return { version: 1, catalogVersion, selection: { ...selection, animationId: 'idle' } };
}

export function parseSavedRunner(raw) {
  if (typeof raw !== 'string' || raw.length > 4096) return null;
  try {
    const value = JSON.parse(raw), selection = value?.selection;
    if (!record(value) || value.version !== 1 || !id(value.catalogVersion) || !record(selection) || selection.schemaVersion !== 2 ||
        !id(selection.characterId) || !id(selection.outfitId) || selection.animationId !== 'idle' || !/^[a-f0-9]{64}$/.test(selection.assetVersion)) return null;
    validateAssetRef(selection.manifest, 'application/json');
    return value;
  } catch { return null; }
}

export function isEquipped(saved, selection) {
  return !!saved && !!selection && ['characterId', 'outfitId', 'assetVersion'].every(key => saved.selection[key] === selection[key]) && saved.selection.manifest.sha256 === selection.manifest.sha256;
}
