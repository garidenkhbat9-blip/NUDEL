import { memo, useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CharacterSummary } from '../../../packages/runub-characters/src/catalog.mjs';
import { getCharacterRepository } from '@/characters/catalog';
import { Icon } from '@/components/ui/icon';
import { palette, type } from '@/theme/tokens';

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
 * One tile in the 3-column grid: a runner, an outfit or a motion.
 * Selected (previewing) has a mint edge; equipped has an ink edge and says so.
 * Nothing in the catalog is locked, so no tile shows a lock.
 */
export const RunnerCard = memo(function RunnerCard({ name, entry, outfitId, assetVersion, mark, selected, equipped, onPress, label }: {
  name: string;
  entry?: CharacterSummary;
  outfitId?: string;
  assetVersion?: string;
  /** A symbol shown instead of a portrait. */
  mark?: string;
  selected: boolean;
  equipped: boolean;
  onPress: () => void;
  label: string;
}) {
  const uri = usePortrait(mark ? undefined : entry, outfitId, assetVersion);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} aria-pressed={selected}
    onPress={onPress}
    style={({ pressed }) => [styles.card, selected && styles.selected, equipped && styles.equipped, pressed && { opacity: 0.75 }]}>
    <View style={styles.art}>
      {mark
        ? <Text style={styles.mark}>{mark}</Text>
        : uri
          ? <Image source={{ uri }} contentFit="contain" recyclingKey={`${entry?.characterId}/${outfitId ?? ''}`} cachePolicy="memory-disk" style={styles.image} />
          : <Text style={styles.initial}>{name.slice(0, 1)}</Text>}
    </View>
    <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{equipped ? 'Өмссөн' : name}</Text>
    {equipped && <View style={styles.check}><Icon name="check" size={12} color={palette.pearl} /></View>}
  </Pressable>;
});

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0, height: 96, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, padding: 8, alignItems: 'center', gap: 4 },
  selected: { borderWidth: 2, borderColor: palette.mint, padding: 7 },
  equipped: { borderWidth: 2, borderColor: palette.ink, padding: 7 },
  art: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  mark: { fontSize: 26, color: palette.ink },
  initial: { fontFamily: type.textBold, fontSize: 24, color: palette.muted },
  name: { fontFamily: type.textMedium, fontSize: 11, lineHeight: 14, color: palette.ink, maxWidth: '100%' },
  check: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
});
