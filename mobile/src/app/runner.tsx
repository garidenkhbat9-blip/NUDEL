import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShowroom } from '@/characters/use-showroom';
import { RunnerCard } from '@/components/runner/runner-card';
import { RunnerViewer } from '@/components/runner/runner-viewer';
import { Icon } from '@/components/ui/icon';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScreenActive } from '@/hooks/use-screen-active';
import { BAR_RISE, Button, Chip, ScreenHeader, Segment } from '@/components/ui/stride';
import { palette, stride, type } from '@/theme/tokens';

const STAGE = 320;
const EQUIP = 52;

type Section = 'characters' | 'outfits' | 'animations';
// The catalog groups looks only as runners, their outfits and their motions.
const sections: { id: Section; label: string }[] = [
  { id: 'characters', label: 'Дүрүүд' },
  { id: 'outfits', label: 'Хувцас' },
  { id: 'animations', label: 'Хөдөлгөөн' },
];
const motions = [
  { id: 'idle', name: 'Зогсох', mark: '◈' },
  { id: 'run', name: 'Гүйх', mark: '↗' },
  { id: 'celebrate', name: 'Баярлах', mark: '✦' },
];

// useShowroom reports in English; these are its messages in Mongolian.
const notices: Record<string, string> = {
  'Your saved runner could not be read. Choose one to equip again.': 'Хадгалсан дүрийг уншиж чадсангүй. Дахин сонгож өмсөнө үү.',
  'Saved choices are unavailable. You can still preview the collection.': 'Хадгалсан сонголт олдсонгүй. Дүрүүдийг үзэх боломжтой.',
  'Your saved runner has changed or left the collection. Choose one to equip again.': 'Хадгалсан дүр өөрчлөгдсөн байна. Дахин сонгож өмсөнө үү.',
  'Your choice was not saved. Please try again.': 'Сонголт хадгалагдсангүй. Дахин оролдоно уу.',
  'The runner collection could not be loaded. Please retry.': 'Дүрүүдийг ачаалж чадсангүй.',
  'This runner could not be loaded. Try again or choose another.': 'Энэ дүрийг ачаалж чадсангүй. Дахин оролдох эсвэл өөрийг сонгоно уу.',
};
const translate = (text: string) => notices[text] ?? (text.endsWith('is ready for your next adventure.') ? 'Дүр сонгогдлоо.' : text);

type Tile = { key: string; name: string; label: string; selected: boolean; equipped: boolean; onPress: () => void; entryIndex?: number; outfitId?: string; mark?: string };

export default function RunnerScreen() {
  const active = useScreenActive(), reduced = useReducedMotion(), insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const showroom = useShowroom(active);
  const [section, setSection] = useState<Section>('characters');
  const [animation, setAnimation] = useState('idle');
  const [stageVisible, setStageVisible] = useState(true);
  const columns = width >= 480 ? 4 : 3;

  const selected = showroom.entries[showroom.index];
  const manifest = showroom.manifest?.characterId === selected?.characterId ? showroom.manifest : undefined;
  const saved = showroom.saved?.selection;

  function choose(index: number) {
    if (index !== showroom.index) { showroom.choose(index); setAnimation('idle'); }
  }
  function step(direction: -1 | 1) {
    if (showroom.entries.length) choose((showroom.index + direction + showroom.entries.length) % showroom.entries.length);
  }

  const tiles = useMemo<Tile[]>(() => {
    if (section === 'characters') return showroom.entries.map((entry, index) => ({
      key: entry.characterId, name: entry.name, label: `${entry.name} дүрийг үзэх`, entryIndex: index,
      selected: index === showroom.index,
      equipped: saved?.characterId === entry.characterId,
      onPress: () => choose(index),
    }));
    if (section === 'outfits') return (manifest?.outfits ?? []).map(outfit => ({
      key: outfit.outfitId, name: outfit.name, label: `${outfit.name} хувцсыг үзэх`, entryIndex: showroom.index, outfitId: outfit.outfitId,
      selected: showroom.runner?.selection.outfitId === outfit.outfitId,
      equipped: saved?.characterId === selected?.characterId && saved?.outfitId === outfit.outfitId,
      onPress: () => showroom.chooseOutfit(outfit.outfitId),
    }));
    return motions.map(motion => ({
      key: motion.id, name: motion.name, label: `${motion.name} хөдөлгөөнийг үзэх`, mark: motion.mark,
      selected: animation === motion.id, equipped: false, onPress: () => setAnimation(motion.id),
    }));
    // choose closes over showroom; listing showroom's parts keeps this in step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, showroom.entries, showroom.index, showroom.runner, showroom.chooseOutfit, manifest, saved, selected, animation]);

  const rows = useMemo(() => {
    const result: Tile[][] = [];
    for (let index = 0; index < tiles.length; index += columns) result.push(tiles.slice(index, index + columns));
    return result;
  }, [tiles, columns]);

  const equipLabel = showroom.equipped ? 'СОНГОСОН' : showroom.saving ? 'ХАДГАЛЖ БАЙНА…' : 'СОНГОХ';
  const equipDisabled = showroom.equipped || !showroom.canEquip;

  return <View style={styles.screen}>
    <ScrollView
      contentContainerStyle={[styles.content, {
        paddingTop: insets.top + 6, paddingBottom: EQUIP + BAR_RISE + 36,
        paddingLeft: insets.left + 16, paddingRight: insets.right + 16,
      }]}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={100}
      onScroll={event => {
        const visible = event.nativeEvent.contentOffset.y < STAGE + 40;
        setStageVisible(current => (current === visible ? current : visible));
      }}
    >
      <ScreenHeader title="ДҮР СОНГОЛТ" right={showroom.entries.length > 0 && <Chip label={`${showroom.index + 1}/${showroom.entries.length}`} style={{ alignSelf: 'flex-end' }} />} />

      <View style={styles.stage} testID="runner-viewport">
        {active && !showroom.loading && !!selected && !showroom.error && <RunnerViewer
          runner={showroom.runner} animation={animation} active={active && stageVisible} reducedMotion={reduced}
          onApplied={showroom.setApplied} onSwipe={step} />}
        {showroom.loading && <View style={styles.center}><ActivityIndicator color={palette.mint} /><Text style={styles.status}>Дүрүүдийг нээж байна…</Text></View>}
        {!!showroom.error && <View style={styles.center}>
          <Text style={styles.status}>{translate(showroom.error)}</Text>
          <Pressable onPress={showroom.retry} accessibilityRole="button" style={styles.retry}><Text style={styles.retryText}>Дахин оролдох</Text></Pressable>
        </View>}
        {!showroom.loading && !showroom.error && !selected && <View style={styles.center}><Text style={styles.status}>Одоогоор дүр алга.</Text></View>}
        {!!selected && <View pointerEvents="none" style={styles.stageName}><Text style={styles.stageNameText} numberOfLines={1}>{manifest?.name ?? selected.name}</Text></View>}
        {!!showroom.runner && !showroom.error && <View pointerEvents="none" style={styles.turn}><Chip icon="turn" label="Чирж эргүүл" style={{ backgroundColor: stride.card }} /></View>}
        {showroom.entries.length > 1 && <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Дараагийн дүр"
          style={({ pressed }) => [styles.next, pressed && { opacity: 0.7 }]}>
          <Icon name="arrow" size={20} color={stride.ink} />
        </Pressable>}
      </View>

      <Segment items={sections} value={section} onChange={setSection} />

      {!!showroom.notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{translate(showroom.notice)}</Text>}

      {rows.map(row => <View key={row.map(tile => tile.key).join('/')} style={styles.row}>
        {row.map(tile => <RunnerCard key={tile.key} name={tile.name} label={tile.label} mark={tile.mark}
          entry={tile.entryIndex !== undefined ? showroom.entries[tile.entryIndex] : undefined}
          outfitId={tile.outfitId} assetVersion={manifest?.assetVersion}
          selected={tile.selected} equipped={tile.equipped} onPress={tile.onPress} />)}
        {Array.from({ length: columns - row.length }, (_, index) => <View key={`space-${index}`} style={{ flex: 1 }} />)}
      </View>)}
      {section === 'animations' && reduced && <Text style={styles.notice}>Хөдөлгөөн багасгах тохиргоо асаалттай тул зөвхөн байрлалыг харуулна.</Text>}
    </ScrollView>

    <Button label={equipLabel} icon="check" onPress={() => void showroom.equip()} disabled={equipDisabled} busy={showroom.saving}
      style={[styles.equip, { left: insets.left + 16, right: insets.right + 16 }, showroom.equipped && styles.equipped]} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stride.canvas },
  content: { gap: 12 },

  stage: { height: STAGE, borderRadius: 20, backgroundColor: palette.midnight, overflow: 'hidden' },
  // The stage shows a bright map scene, so the name carries its own dark plate.
  stageName: { position: 'absolute', top: 12, left: 12, maxWidth: '75%', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: stride.ink },
  stageNameText: { fontFamily: type.display, fontSize: 18, lineHeight: 26, color: stride.card, textTransform: 'uppercase' },
  turn: { position: 'absolute', left: 12, bottom: 12 },
  next: { position: 'absolute', right: 12, bottom: 12, width: 48, height: 48, borderRadius: 24, backgroundColor: stride.card, alignItems: 'center', justifyContent: 'center' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  status: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 19, color: palette.pearl, textAlign: 'center' },
  retry: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24, backgroundColor: stride.blue, justifyContent: 'center' },
  retryText: { fontFamily: type.textBold, fontSize: 14, color: stride.card },

  notice: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 17, color: stride.muted },
  row: { flexDirection: 'row', gap: 10 },

  equip: { position: 'absolute', bottom: BAR_RISE + 10, minHeight: EQUIP },
  equipped: { opacity: 1, backgroundColor: stride.ink },
});
