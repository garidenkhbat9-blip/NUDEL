import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShowroom } from '@/characters/use-showroom';
import { RunnerCard } from '@/components/runner/runner-card';
import { RunnerViewer } from '@/components/runner/runner-viewer';
import { Icon } from '@/components/ui/icon';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScreenActive } from '@/hooks/use-screen-active';
import { BAR_RISE, Button, Chip, LargeTitle, Press, Segment } from '@/components/ui/stride';
import { lookOf, outfitOf, RUNNERS } from '@/progress/content';
import { isLookOpen, isRunnerOpen } from '@/progress/progress';
import { useProgress } from '@/progress/store';
import { Bar, kmText } from '@/components/progress/progress-cards';
import { elevation, palette, radii, space, stride, type } from '@/theme/tokens';

/** Cards in the rail; the fourth one is cut by the edge, so it reads as a row that goes on. */
const CARD = 100, GAP = 10;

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
  'Your saved runner could not be read. Choose one to equip again.': 'Хадгалсан дүрийг уншиж чадсангүй. Дахин сонгоно уу.',
  'Saved choices are unavailable. You can still preview the collection.': 'Хадгалсан сонголт олдсонгүй. Дүрүүдийг үзэх боломжтой.',
  'Your saved runner has changed or left the collection. Choose one to equip again.': 'Хадгалсан дүр өөрчлөгдсөн байна. Дахин сонгоно уу.',
  'Your choice was not saved. Please try again.': 'Сонголт хадгалагдсангүй. Дахин оролдоно уу.',
  'The runner collection could not be loaded. Please retry.': 'Дүрүүдийг ачаалж чадсангүй.',
  'This runner could not be loaded. Try again or choose another.': 'Энэ дүрийг ачаалж чадсангүй. Дахин оролдох эсвэл өөрийг сонгоно уу.',
};
const translate = (text: string) => notices[text] ?? (text.endsWith('is ready for your next adventure.') ? 'Дүр сонгогдлоо.' : text);

type Tile = { key: string; name: string; label: string; selected: boolean; equipped: boolean; lockedAt?: number; onPress: () => void; entryIndex?: number; outfitId?: string; mark?: string };

export default function RunnerScreen() {
  const active = useScreenActive(), reduced = useReducedMotion(), insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const rail = useRef<ComponentRef<typeof ScrollView>>(null);
  const showroom = useShowroom(active);
  const [section, setSection] = useState<Section>('characters');
  const [animation, setAnimation] = useState('idle');

  const selected = showroom.entries[showroom.index];
  const manifest = showroom.manifest?.characterId === selected?.characterId ? showroom.manifest : undefined;
  const saved = showroom.saved?.selection;
  const { progress, content, km, ready } = useProgress();
  // Whoever is worn is open, whatever the kilometres say.
  const lookOpen = (id: string, look: number) => !ready || isLookOpen(progress, id, look) || (saved?.characterId === id && saved.outfitId === outfitOf(look));
  const need = (id: string, look: number) => content.rules[id]?.[look] ?? 0;
  const shown = selected && showroom.runner ? { id: selected.characterId, look: lookOf(showroom.runner.selection.outfitId) } : null;
  const locked = !!shown && !lookOpen(shown.id, shown.look);
  const openCount = RUNNERS.filter(runner => isRunnerOpen(progress, runner.id)).length;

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
      lockedAt: !ready || saved?.characterId === entry.characterId || isRunnerOpen(progress, entry.characterId) ? undefined : need(entry.characterId, 0),
      onPress: () => choose(index),
    }));
    if (section === 'outfits') return (manifest?.outfits ?? []).map(outfit => ({
      key: outfit.outfitId, name: outfit.name, label: `${outfit.name} хувцсыг үзэх`, entryIndex: showroom.index, outfitId: outfit.outfitId,
      selected: showroom.runner?.selection.outfitId === outfit.outfitId,
      equipped: saved?.characterId === selected?.characterId && saved?.outfitId === outfit.outfitId,
      lockedAt: selected && !lookOpen(selected.characterId, lookOf(outfit.outfitId)) ? need(selected.characterId, lookOf(outfit.outfitId)) : undefined,
      onPress: () => showroom.chooseOutfit(outfit.outfitId),
    }));
    return motions.map(motion => ({
      key: motion.id, name: motion.name, label: `${motion.name} хөдөлгөөнийг үзэх`, mark: motion.mark,
      selected: animation === motion.id, equipped: false, onPress: () => setAnimation(motion.id),
    }));
    // choose closes over showroom; listing showroom's parts keeps this in step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, showroom.entries, showroom.index, showroom.runner, showroom.chooseOutfit, manifest, saved, selected, animation, progress, content, ready]);

  // Swiping the stage or tapping the arrow keeps the chosen card in view.
  const place = section === 'characters' ? showroom.index : 0;
  useEffect(() => {
    rail.current?.scrollTo({ x: Math.max(0, place * (CARD + GAP) - (width - CARD) / 2 + space.md), animated: !reduced });
  }, [place, section, width, reduced]);

  const equipLabel = showroom.equipped ? 'СОНГОСОН' : showroom.saving ? 'ХАДГАЛЖ БАЙНА…' : 'СОНГОХ';
  const equipDisabled = showroom.equipped || locked || !showroom.canEquip;

  // Nothing here scrolls away: the stage, the choices and the button are always in reach.
  return <View style={[styles.screen, { paddingTop: insets.top + space.sm }]}>
    <View style={{ paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }}>
      <LargeTitle title="ДҮР СОНГОЛТ" right={showroom.entries.length > 0 && <Text style={styles.count}>{openCount}/{showroom.entries.length} нээлттэй</Text>} />
    </View>

    <View style={[styles.stageShadow, { marginLeft: insets.left + space.md, marginRight: insets.right + space.md }]}>
      <View style={styles.stage} testID="runner-viewport">
        {active && !showroom.loading && !!selected && !showroom.error && <RunnerViewer
          runner={showroom.runner} animation={animation} active={active} reducedMotion={reduced}
          onApplied={showroom.setApplied} onSwipe={step} />}
        {showroom.loading && <View style={styles.center}><ActivityIndicator color={palette.pearl} /><Text style={styles.status}>Дүрүүдийг нээж байна…</Text></View>}
        {!!showroom.error && <View style={styles.center}>
          <Text style={styles.status}>{translate(showroom.error)}</Text>
          <Button label="Дахин оролдох" icon="refresh" onPress={showroom.retry} />
        </View>}
        {!showroom.loading && !showroom.error && !selected && <View style={styles.center}><Text style={styles.status}>Одоогоор дүр алга.</Text></View>}
        {!!selected && <View pointerEvents="none" style={styles.stageName}><Text style={styles.stageNameText} numberOfLines={1}>{manifest?.name ?? selected.name}</Text></View>}
        {!!showroom.runner && !showroom.error && <View pointerEvents="none" style={styles.turn}><Chip icon="turn" label="Чирж эргүүл" style={{ backgroundColor: stride.card }} /></View>}
        {showroom.entries.length > 1 && <Press onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="Дараагийн дүр" style={styles.next}>
          <Icon name="arrow" size={20} color={stride.ink} />
        </Press>}
      </View>
    </View>

    <View style={{ paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }}>
      <Segment items={sections} value={section} onChange={setSection} />
    </View>

    <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} style={styles.rail}
      contentContainerStyle={[styles.railContent, { paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }]}>
      {tiles.map(tile => <View key={`${section}/${tile.key}`} style={{ width: section === 'characters' ? CARD : 112 }}>
        <RunnerCard name={tile.name} label={tile.label} mark={tile.mark}
          entry={tile.entryIndex !== undefined ? showroom.entries[tile.entryIndex] : undefined}
          outfitId={tile.outfitId} assetVersion={manifest?.assetVersion}
          selected={tile.selected} equipped={tile.equipped} lockedAt={tile.lockedAt} onPress={tile.onPress} />
      </View>)}
    </ScrollView>

    <View style={{ gap: space.sm, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }}>
      {!!showroom.notice && !showroom.equipped && <Text accessibilityLiveRegion="polite" style={styles.notice} numberOfLines={2}>{translate(showroom.notice)}</Text>}
      {section === 'animations' && reduced && <Text style={styles.notice}>Хөдөлгөөн багасгах тохиргоо асаалттай тул зөвхөн байрлалыг харуулна.</Text>}
      {locked && shown
        ? <View style={styles.locked} accessible accessibilityLabel={`Түгжээтэй. ${kmText(need(shown.id, shown.look))} км-т нээгдэнэ, одоо ${kmText(km)} км`}>
          <View style={styles.lockedRow}>
            <Icon name="lock" size={18} color={stride.ink} />
            <Text style={styles.lockedText} numberOfLines={1}>{kmText(need(shown.id, shown.look))} км-т нээгдэнэ</Text>
            <Text style={styles.notice}>{kmText(km)} км</Text>
          </View>
          <Bar done={Math.min(1, km / Math.max(0.001, need(shown.id, shown.look)))} />
        </View>
        : <Button label={equipLabel} icon={showroom.equipped ? 'check' : undefined} onPress={() => void showroom.equip()} disabled={equipDisabled} busy={showroom.saving}
        style={showroom.equipped && styles.equipped} />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  // The gap below clears the bar's raised run button.
  screen: { flex: 1, backgroundColor: stride.wash, gap: 12, paddingBottom: BAR_RISE + 12 },
  count: { fontFamily: type.textSemibold, fontSize: 14, lineHeight: 20, color: stride.muted },

  stageShadow: { flex: 1, minHeight: 180, borderRadius: radii.lg, backgroundColor: palette.midnight, ...elevation.high },
  stage: { flex: 1, borderRadius: radii.lg, overflow: 'hidden' },
  // The stage shows a bright map scene, so the name carries its own dark plate.
  stageName: { position: 'absolute', top: 14, left: 14, maxWidth: '75%', paddingHorizontal: 12, paddingVertical: 4, borderRadius: radii.sm, backgroundColor: stride.ink },
  stageNameText: { fontFamily: type.display, fontSize: 20, lineHeight: 28, color: stride.card, textTransform: 'uppercase' },
  turn: { position: 'absolute', left: 14, bottom: 14 },
  next: { position: 'absolute', right: 14, bottom: 14, width: 48, height: 48, borderRadius: radii.pill, backgroundColor: stride.card, alignItems: 'center', justifyContent: 'center' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12, padding: space.lg },
  status: { fontFamily: type.textMedium, fontSize: 13, lineHeight: 19, color: palette.pearl, textAlign: 'center' },

  // Room above and below keeps the cards' shadows from being cut.
  rail: { flexGrow: 0, flexShrink: 0, marginVertical: -space.xs },
  railContent: { gap: GAP, paddingVertical: space.sm },
  notice: { fontFamily: type.textRegular, fontSize: 13, lineHeight: 18, color: stride.muted, textAlign: 'center' },
  equipped: { opacity: 1, backgroundColor: palette.ink },
  // As tall as the button it replaces, so nothing moves while swiping.
  locked: { minHeight: 52, justifyContent: 'center', gap: 8 },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lockedText: { flex: 1, fontFamily: type.textBold, fontSize: 15, lineHeight: 20, color: stride.ink },
});
