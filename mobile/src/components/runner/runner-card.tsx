import { memo, useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import type { CharacterSummary } from '../../../packages/runub-characters/src/catalog.mjs';
import { getCharacterRepository } from '@/characters/catalog';
import { Icon } from '@/components/ui/icon';
import { Press } from '@/components/ui/stride';
import { elevation, radii, stride, type } from '@/theme/tokens';

/** Portrait of a runner, or of one of its outfits when a prepared outfit image exists. */
function usePortrait(entry: CharacterSummary | undefined, outfitId?: string, assetVersion?: string) {
  const prepared = useMemo(() => {
    if (!entry || !outfitId || !assetVersion) return undefined;
    const images = require('../../../assets/characters/outfits.json') as Record<string, string>;
    return images[`${assetVersion}/${outfitId}`];
  }, [entry, outfitId, assetVersion]);
  const [fetched, setFetched] = useState<{ key: CharacterSummary; uri?: string }>();
  useEffect(() => {
    if (!entry || prepared) return;
    let cancelled = false;
    getCharacterRepository().thumbnail(entry)
      .then(uri => { if (!cancelled) setFetched({ key: entry, uri }); })
      .catch(() => { if (!cancelled) setFetched({ key: entry }); });
    return () => { cancelled = true; };
  }, [entry, prepared]);
  return prepared ?? (fetched && fetched.key === entry ? fetched.uri : undefined);
}

/**
 * One tile in the grid: a runner, an outfit or a motion.
 * Selected (previewing) has a blue edge; equipped has an ink edge and says so.
 * A locked look is dimmed and says at how many kilometres it opens; it can still be looked at.
 */
export const RunnerCard = memo(function RunnerCard({ name, entry, outfitId, assetVersion, mark, selected, equipped, lockedAt, onPress, label }: {
  name: string;
  entry?: CharacterSummary;
  outfitId?: string;
  assetVersion?: string;
  /** A symbol shown instead of a portrait. */
  mark?: string;
  selected: boolean;
  equipped: boolean;
  /** Kilometres that open it; undefined when it is open. */
  lockedAt?: number;
  onPress: () => void;
  label: string;
}) {
  const uri = usePortrait(mark ? undefined : entry, outfitId, assetVersion);
  return <Press accessibilityRole="button" accessibilityLabel={lockedAt === undefined ? label : `${label}. Түгжээтэй, ${lockedAt} км-т нээгдэнэ`} accessibilityState={{ selected }} aria-pressed={selected}
    onPress={onPress}
    style={[styles.card, equipped && styles.equipped, selected && styles.selected]}>
    <View style={[styles.art, lockedAt !== undefined && { opacity: 0.45 }]}>
      {mark
        ? <Text style={styles.mark}>{mark}</Text>
        : uri
          ? <Image source={{ uri }} contentFit="contain" recyclingKey={`${entry?.characterId}/${outfitId ?? ''}`} cachePolicy="memory-disk" style={styles.image} />
          : <Text style={styles.initial}>{name.slice(0, 1)}</Text>}
    </View>
    <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{equipped ? 'Сонгосон' : lockedAt !== undefined ? `${lockedAt} км` : name}</Text>
    {lockedAt !== undefined && <View style={styles.check}><Icon name="lock" size={11} color={stride.card} /></View>}
    {equipped && <View style={styles.check}><Icon name="check" size={12} color={stride.card} /></View>}
  </Press>;
});

const styles = StyleSheet.create({
  card: { height: 116, borderRadius: radii.md, backgroundColor: stride.card, borderWidth: 2, borderColor: stride.card, padding: 7, alignItems: 'center', gap: 4, ...elevation.low },
  selected: { borderColor: stride.blue },
  equipped: { borderColor: stride.ink },
  art: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  mark: { fontSize: 26, color: stride.ink },
  initial: { fontFamily: type.textBold, fontSize: 24, color: stride.muted },
  name: { fontFamily: type.textSemibold, fontSize: 11, lineHeight: 14, color: stride.ink, maxWidth: '100%' },
  check: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: stride.ink, alignItems: 'center', justifyContent: 'center' },
});
