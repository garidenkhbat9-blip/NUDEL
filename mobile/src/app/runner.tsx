import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShowroom } from '@/characters/use-showroom';
import { RunnerCard } from '@/components/runner/runner-card';
import { RunnerViewer } from '@/components/runner/runner-viewer';
import { Icon } from '@/components/ui/icon';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScreenActive } from '@/hooks/use-screen-active';
import { palette, type } from '@/theme/tokens';

/** The bottom bar's Start hexagon rises this far over the screen. */
const BAR_RISE = 30;
const STAGE = 300;
const EQUIP = 52;

type Section = 'characters' | 'outfits' | 'animations';
// The catalog groups looks only as runners, their outfits and their motions.
const sections: { id: Section; label: string }[] = [
  { id: 'outfits', label: 'Хувцас' },
  { id: 'characters', label: 'Дүрүүд' },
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
const translate = (text: string) => notices[text] ?? (text.endsWith('is ready for your next adventure.') ? 'Дүр өмсөгдлөө.' : text);

type Tile = { key: string; name: string; label: string; selected: boolean; equipped: boolean; onPress: () => void; entryIndex?: number; outfitId?: string; mark?: string };

export default function RunnerScreen() {
  const active = useScreenActive(), reduced = useReducedMotion(), insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const showroom = useShowroom(active);
  const [section, setSection] = useState<Section>('outfits');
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

  const equipLabel = showroom.equipped ? 'Өмссөн' : showroom.saving ? 'Хадгалж байна…' : 'Өмсөх';
  const equipDisabled = showroom.equipped || !showroom.canEquip;

  return <View style={styles.screen}>
    <ScrollView
      contentContainerStyle={[styles.content, {
        paddingTop: insets.top + 24, paddingBottom: EQUIP + BAR_RISE + 32,
        paddingLeft: insets.left + 20, paddingRight: insets.right + 20,
      }]}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={100}
      onScroll={event => {
        const visible = event.nativeEvent.contentOffset.y < STAGE + 40;
        setStageVisible(current => (current === visible ? current : visible));
      }}
    >
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">Дүр</Text>
        {!!showroom.entries.length && <Text style={styles.count}>{showroom.entries.length} дүрээс {showroom.index + 1}</Text>}
      </View>

      <View style={styles.stage} testID="runner-viewport">
        <View pointerEvents="none" style={styles.shadow} />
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
        {showroom.entries.length > 1 && <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Дараагийн дүр"
          style={({ pressed }) => [styles.next, pressed && { opacity: 0.7 }]}>
          <Icon name="arrow" size={20} color={palette.pearl} />
        </Pressable>}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        {sections.map(item => {
          const on = item.id === section;
          return <Pressable key={item.id} onPress={() => setSection(item.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[styles.pill, on && styles.pillOn]}>
            <Text style={[styles.pillText, on && styles.pillTextOn]}>{item.label}</Text>
          </Pressable>;
        })}
      </ScrollView>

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

    <Pressable onPress={showroom.equip} disabled={equipDisabled} accessibilityRole="button"
      accessibilityState={{ disabled: equipDisabled, busy: showroom.saving }}
      style={({ pressed }) => [styles.equip, { left: insets.left + 20, right: insets.right + 20 },
        equipDisabled && !showroom.equipped && { opacity: 0.55 }, pressed && { opacity: 0.8 }]}>
      {showroom.equipped && <Icon name="check" size={18} color={palette.ink} />}
      <Text style={styles.equipText}>{equipLabel}</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.pearl },
  content: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontFamily: type.textBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: palette.ink },
  count: { fontFamily: type.textMedium, fontSize: 13, color: palette.muted },

  stage: { height: STAGE, borderRadius: 28, backgroundColor: palette.midnight, overflow: 'hidden' },
  shadow: { position: 'absolute', bottom: 30, alignSelf: 'center', width: 150, height: 28, borderRadius: 75, backgroundColor: palette.nightSurface, transform: [{ scaleY: 0.8 }] },
  // The stage shows a bright map scene, so the name carries its own dark plate.
  stageName: { position: 'absolute', top: 14, left: 14, maxWidth: '75%', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, backgroundColor: palette.midnight },
  stageNameText: { fontFamily: type.textBold, fontSize: 18, lineHeight: 24, color: palette.pearl },
  next: { position: 'absolute', right: 14, bottom: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: palette.nightSurface, borderWidth: 1, borderColor: palette.nightLine, alignItems: 'center', justifyContent: 'center' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  status: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 19, color: palette.pearl, textAlign: 'center' },
  retry: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: palette.mint, justifyContent: 'center' },
  retryText: { fontFamily: type.textBold, fontSize: 14, color: palette.ink },

  pills: { gap: 8 },
  pill: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, justifyContent: 'center' },
  pillOn: { backgroundColor: palette.ink, borderColor: palette.ink },
  pillText: { fontFamily: type.textMedium, fontSize: 14, color: palette.ink },
  pillTextOn: { fontFamily: type.textSemibold, color: palette.pearl },

  notice: { fontFamily: type.textRegular, fontSize: 12, lineHeight: 17, color: palette.muted },
  row: { flexDirection: 'row', gap: 10 },

  equip: { position: 'absolute', bottom: BAR_RISE + 8, height: EQUIP, borderRadius: 26, backgroundColor: palette.mint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  equipText: { fontFamily: type.textBold, fontSize: 16, color: palette.ink },
});
