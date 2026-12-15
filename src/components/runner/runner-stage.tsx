import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Orbit } from '@/components/ui/orbit';
import { Body, Label } from '@/components/ui/primitives';
import { palette, type } from '@/theme/tokens';

export type RunnerStageProps = {
  /** Only the genuine Character Lab adapter belongs in this persistent slot. */
  preview?: ReactNode;
  runnerName?: string;
  accent?: string;
};

export function RunnerStage({ preview, runnerName, accent = palette.sage }: RunnerStageProps) {
  return <View style={[styles.stage, { backgroundColor: accent }]}>
    <View style={styles.top}><Label>THE ORIGINALS</Label><View style={styles.statusDot} /><Label>{preview ? 'CONNECTED' : 'NOT CONNECTED'}</Label></View>
    <View pointerEvents="none" style={styles.backdrop}><Text style={styles.edition}>R /</Text></View>
    {preview ? <View accessibilityLabel={runnerName ?? 'Runner preview'} style={styles.preview}>{preview}</View> : <>
      <Orbit variant="stage" style={{ height: 264 }} />
      <View style={styles.caption}>
        <Text style={styles.title}>A place for your other you.</Text>
        <Body style={{ textAlign: 'center', fontSize: 12 }}>The stage is ready. Your character isn’t connected yet.</Body>
      </View>
    </>}
    <View style={styles.base}><View style={styles.baseLine} /><Label style={{ fontSize: 9 }}>CHARACTER SHOWROOM</Label><View style={styles.baseLine} /></View>
  </View>;
}

const styles = StyleSheet.create({
  stage: { paddingTop: 18, paddingBottom: 20, marginTop: 24, marginBottom: 22, borderTopLeftRadius: 64, borderTopRightRadius: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 64, overflow: 'hidden' },
  top: { flexDirection: 'row', paddingHorizontal: 24, alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  statusDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: palette.muted, marginLeft: 'auto' },
  backdrop: { position: 'absolute', top: 35, left: 26, opacity: 0.07 },
  edition: { color: palette.ink, fontFamily: type.bold, fontSize: 150, letterSpacing: -14 },
  caption: { paddingHorizontal: 24, alignItems: 'center', gap: 7, marginTop: -14 },
  title: { fontFamily: type.bold, color: palette.ink, fontSize: 18, letterSpacing: -0.6, textAlign: 'center' },
  preview: { height: 320, overflow: 'hidden' },
  base: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, paddingHorizontal: 24 },
  baseLine: { flex: 1, height: 1, backgroundColor: '#BDCEC0' },
});
