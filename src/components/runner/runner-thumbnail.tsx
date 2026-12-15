import { memo, useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCharacterRepository } from '@/characters/catalog';
import { palette, type } from '@/theme/tokens';
import type { CharacterSummary } from '../../../packages/runub-characters/src/catalog.mjs';

export const RunnerThumbnail = memo(function RunnerThumbnail({ entry, selected, onPress }: { entry: CharacterSummary; selected: boolean; onPress: () => void }) {
  const [uri, setUri] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    getCharacterRepository().thumbnail(entry).then(value => { if (!cancelled) setUri(value); }).catch(() => {});
    return () => { cancelled = true; };
  }, [entry]);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Preview ${entry.name}`} accessibilityState={{ selected }} aria-pressed={selected} onPress={onPress}
    style={[styles.card, selected && styles.selected]}>
    {uri ? <Image source={{ uri }} contentFit="contain" style={styles.image} /> : <View style={styles.placeholder}><Text style={styles.initial}>{entry.name[0]}</Text></View>}
    <View style={[styles.dot, selected && { backgroundColor: palette.mint }]} />
  </Pressable>;
});
const styles = StyleSheet.create({
  card: { width: 62, height: 78, marginRight: 8, borderRadius: 18, backgroundColor: palette.nightSurface, borderWidth: 1.5, borderColor: palette.nightLine, overflow: 'hidden', alignItems: 'center' },
  selected: { borderColor: palette.mint, backgroundColor: '#24413F' }, image: { width: 52, height: 65 },
  placeholder: { width: 52, height: 65, alignItems: 'center', justifyContent: 'center' }, initial: { fontFamily: type.bold, color: palette.nightMuted, fontSize: 24 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'transparent', marginTop: 2 },
});
