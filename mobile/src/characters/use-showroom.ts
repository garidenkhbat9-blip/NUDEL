import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCharacterRepository } from './catalog';
import { isEquipped, parseSavedRunner, RUNNER_STORAGE_KEY, savedRunner, type SavedRunner } from './contracts.mjs';
import type { LoadedRunner } from './repository.mjs';
import type { CharacterSummary } from '../../packages/runub-characters/src/catalog.mjs';
import { publishEquipped, useEquippedRunner } from './equipped';
import { progressNow } from '@/progress/store';

export function useShowroom(active: boolean) {
  const [revision, setRevision] = useState(0);
  const [entries, setEntries] = useState<CharacterSummary[]>([]);
  const [catalogVersion, setCatalogVersion] = useState('');
  const [index, setIndex] = useState(0), [outfit, setOutfit] = useState<string>();
  const [runner, setRunner] = useState<LoadedRunner | null>(null);
  const [manifest, setManifest] = useState<LoadedRunner['manifest']>();
  const [applied, setApplied] = useState<LoadedRunner | null>(null);
  const [saved, setSaved] = useState<SavedRunner | null>(null);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const savingRef = useRef(false), mounted = useRef(true);
  // A runner put on elsewhere (the starter, an unlock) is the one worn here too.
  const worn = useEquippedRunner().saved, [seen, setSeen] = useState(worn);
  if (worn !== seen) { setSeen(worn); if (worn) setSaved(worn); }
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!active || entries.length) return;
    let cancelled = false;
    (async () => {
      const repository = getCharacterRepository();
      const { snapshot, entries: found } = await repository.discover();
      // In the order they unlock, so the next one to earn stands right after the open ones.
      const { rules } = progressNow().content, need = (id: string) => rules[id]?.[0] ?? 0;
      const discovered = [...found].sort((a, b) => need(a.characterId) - need(b.characterId));
      let restored: SavedRunner | null = null, message = '';
      try {
        const raw = await AsyncStorage.getItem(RUNNER_STORAGE_KEY);
        restored = parseSavedRunner(raw);
        if (raw && !restored) message = 'Your saved runner could not be read. Choose one to equip again.';
      } catch { message = 'Saved choices are unavailable. You can still preview the collection.'; }
      if (restored) {
        try { await repository.restore(restored, discovered); }
        catch { restored = null; message = 'Your saved runner has changed or left the collection. Choose one to equip again.'; }
      }
      if (cancelled) return;
      setEntries(discovered); setCatalogVersion(snapshot.catalog.releaseId); setSaved(restored);
      setIndex(restored ? discovered.findIndex(entry => entry.characterId === restored.selection.characterId) : 0);
      setOutfit(restored?.selection.outfitId); setNotice(message); setLoading(false);
    })().catch(() => { if (!cancelled) { setError('The runner collection could not be loaded. Please retry.'); setLoading(false); } });
    return () => { cancelled = true; };
  }, [active, revision, entries.length]);
  const entry = entries[index];
  useEffect(() => {
    if (!entry || loading) return;
    let cancelled = false;
    getCharacterRepository().load(entry, outfit).then(value => {
      if (!cancelled) { setRunner(value); setManifest(value.manifest); }
    }).catch(() => { if (!cancelled) setError('This runner could not be loaded. Try again or choose another.'); });
    return () => { cancelled = true; };
  }, [entry, outfit, loading, revision]);
  const choose = useCallback((next: number, nextOutfit?: string) => {
    if (!entries.length) return;
    const nextIndex = (next + entries.length) % entries.length;
    if (nextIndex === index && nextOutfit === outfit) return;
    setIndex(nextIndex); setOutfit(nextOutfit); setRunner(null); setApplied(null); setError('');
  }, [entries.length, index, outfit]);
  const chooseOutfit = useCallback((value: string) => {
    if (value === runner?.selection.outfitId) return;
    setOutfit(value); setRunner(null); setApplied(null);
  }, [runner]);
  const equip = useCallback(async () => {
    if (!runner || applied !== runner || savingRef.current) return;
    savingRef.current = true; setSaving(true); setNotice('');
    try {
      const next = savedRunner(catalogVersion, runner.selection, runner.manifest);
      await AsyncStorage.setItem(RUNNER_STORAGE_KEY, JSON.stringify(next));
      void publishEquipped(next).catch(() => {});
      if (mounted.current) { setSaved(next); setNotice(`${runner.manifest.name} is ready for your next adventure.`); }
    } catch { if (mounted.current) setNotice('Your choice was not saved. Please try again.'); }
    finally { savingRef.current = false; if (mounted.current) setSaving(false); }
  }, [runner, applied, catalogVersion]);
  return { entries, index, runner, manifest, saved, loading, saving, error, notice, choose, chooseOutfit, equip, setApplied,
    equipped: isEquipped(saved, runner?.selection ?? null), canEquip: !!runner && applied === runner && !saving,
    retry: () => { setLoading(true); setError(''); setRunner(null); setApplied(null); setEntries([]); setRevision(value => value + 1); } };
}
