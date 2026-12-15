import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Action, Body, Divider, IconButton, Label, Page, PageTop, Reveal, SectionRow } from '@/components/ui/primitives';
import { CollectionSeal } from '@/components/profile/collection-seal';
import { GameMarkKind } from '@/components/ui/game-mark';
import { Icon } from '@/components/ui/icon';
import { InfoSheet } from '@/components/ui/info-sheet';
import { palette, type } from '@/theme/tokens';
import { useEquippedRunner } from '@/characters/equipped';

const collection: { title: string; kind: GameMarkKind; color: string; body: string }[] = [
  { title: 'First stride', kind: 'stride', color: palette.mint, body: 'A future collectible for the beginning of your running story. No achievement has been earned. Eligibility will come from verified run records.' },
  { title: 'New ground', kind: 'territory', color: palette.gold, body: 'A future territory collectible. H3 capture is not implemented and no zones have been claimed. This is a preview of the collection’s visual language.' },
  { title: 'Good company', kind: 'crew', color: palette.violet, body: 'A future celebration of shared adventures. No crew milestone has been earned; crews and verified community activity come later.' },
];
const about = { title: 'Your story starts with you.', body: 'No account or athlete identity is connected. Totals are zero, and progression is unavailable. Real history, personal records, seasons, and a chosen runner will arrive with their respective integrations.' };

export default function ProfileScreen() {
  const equipped = useEquippedRunner();
  const [sheet, setSheet] = useState<{ title: string; body: string } | null>(null);
  return <Page>
    <PageTop chapter="NUDEL / HOME" title="Your starting line" right={<IconButton name="help" label="About your player identity" onPress={() => setSheet(about)} />} />
    <Reveal>
      <View style={styles.pass}>
        <View style={styles.passTop}><Label style={{ color: palette.greenInk }}>EXPLORER EDITION</Label><Icon name="world" size={21} color={palette.greenInk} /></View>
        <Text style={styles.you} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>YOU<Text style={{ color: palette.greenInk }}>.</Text></Text>
        <View style={styles.passBottom}><View style={{ flex: 1, gap: 5 }}><Text style={styles.passTitle}>A world of potential.</Text><Label style={{ color: palette.greenInk }}>PLAYER ID · NOT CREATED</Label></View><View style={styles.passStamp}><Icon name="runner" size={29} color={palette.greenInk} /></View></View>
        <View style={styles.perforation} /><Label style={styles.passFoot}>NO ACCOUNT CONNECTED / YOUR STORY IS UNWRITTEN</Label>
      </View>

      <View style={styles.totals}>
        <View style={styles.distanceBlock}><Text style={styles.distance} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>0.00</Text><Label>KILOMETRES / ALL TIME</Label></View>
        <View style={styles.smallTotals}>
          <View style={styles.smallTotal}><Text style={styles.number}>0</Text><Label>RUNS</Label></View>
          <View style={styles.smallTotal}><Text style={styles.number}>0</Text><Label>HEXAGONS</Label></View>
        </View>
      </View>
      <Body style={{ fontSize: 12 }}>Real movement. Real progress. Your totals begin with your first recorded run.</Body>
      <Divider />

      <View style={styles.sectionTitle}><Text style={styles.subtitle}>A work in progress.</Text><Label>LEVEL —</Label></View>
      <View style={styles.progressTrack} />
      <View style={styles.progressCaption}><Label>XP UNAVAILABLE</Label><Label>NO SEASON JOINED</Label></View>
      <SectionRow title="Your other you" detail={equipped.name ? `${equipped.name} equipped · Open ME` : 'Find your runner · Open ME'} icon="runner" onPress={() => router.navigate('/runner')} />

      <Divider />
      <View style={styles.sectionTitle}><Text style={styles.subtitle}>Small wins. Kept forever.</Text><Label>COLLECTION PREVIEW</Label></View>
      <View style={styles.collection}>{collection.map(item => <CollectionSeal key={item.kind} {...item} onPress={() => setSheet(item)} />)}</View>
      <Body style={{ fontSize: 12 }}>No collectibles earned. Tap an emblem to explore what’s ahead.</Body>
      <Divider />

      <View style={styles.sectionTitle}><Text style={styles.subtitle}>The adventure journal.</Text><Label>HISTORY</Label></View>
      <View style={styles.timeline}>
        <View style={styles.timelineRail}><View style={styles.timelineDot} /><View style={styles.timelineLine} /></View>
        <View style={{ flex: 1, gap: 10 }}><Label>THE FIRST PAGE</Label><Text style={styles.journalTitle}>Nothing behind you.{'\n'}Everything ahead.</Text><Body style={{ fontSize: 13 }}>No runs recorded. Your routes, personal bests, and weekly or monthly trends will begin here.</Body></View>
      </View>
      <SectionRow title="Personal bests & favourite routes" detail="Waiting for real run history" icon="flag" />
      <Action tone="dark" onPress={() => router.navigate('/run')}>Visit the launchpad</Action>
    </Reveal>
    <InfoSheet visible={sheet !== null} onClose={() => setSheet(null)} eyebrow="PLAYER / FUTURE EXPERIENCE" title={sheet?.title ?? ''} body={sheet?.body ?? ''} />
  </Page>;
}

const styles = StyleSheet.create({
  pass: { padding: 24, backgroundColor: palette.mint, borderRadius: 24, borderTopRightRadius: 56, marginBottom: 24 },
  passTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  you: { fontFamily: type.bold, color: palette.ink, fontSize: 80, lineHeight: 94, letterSpacing: -5, marginTop: 12 },
  passBottom: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 22 },
  passTitle: { fontFamily: type.bold, color: palette.ink, fontSize: 19, letterSpacing: -0.7 },
  passStamp: { width: 54, height: 54, borderWidth: 1, borderColor: '#3B9C83', borderRadius: 18, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '8deg' }] },
  perforation: { borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#3B9C83', marginHorizontal: -24 },
  passFoot: { fontSize: 9, letterSpacing: 0.7, color: '#275E4F', marginTop: 14 },
  totals: { flexDirection: 'row', gap: 20, marginBottom: 18 },
  distanceBlock: { flex: 1.6, justifyContent: 'center' },
  distance: { color: palette.ink, fontFamily: type.medium, fontSize: 60, lineHeight: 70, letterSpacing: -3.5 },
  smallTotals: { flex: 1, gap: 12, borderLeftWidth: 1, borderColor: palette.line, paddingLeft: 18 },
  smallTotal: { gap: 2 },
  number: { fontFamily: type.medium, color: palette.ink, fontSize: 26, lineHeight: 29 },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  subtitle: { fontFamily: type.bold, fontSize: 22, lineHeight: 26, color: palette.ink, letterSpacing: -0.9 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: palette.line, marginTop: 22, marginBottom: 12 },
  progressCaption: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  collection: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20, marginBottom: 16 },
  timeline: { flexDirection: 'row', gap: 18, marginTop: 26 },
  timelineRail: { alignItems: 'center', width: 12 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: palette.greenInk, marginTop: 3 },
  timelineLine: { width: 1, flex: 1, minHeight: 100, backgroundColor: palette.line, marginTop: 6 },
  journalTitle: { fontFamily: type.bold, color: palette.ink, fontSize: 24, lineHeight: 28, letterSpacing: -0.7 },
});
