import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GameButton, OwnershipBadge, PriceDisplay, PurchaseAction } from './controls';
import { game, useGameTheme } from '@/theme/game';
import { type } from '@/theme/tokens';

export function EconomyPreview({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useGameTheme();
  const [stage, setStage] = useState<'confirm' | 'insufficient' | 'unlock'>('confirm');
  return <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
    <View style={styles.scrim}><ScrollView accessibilityViewIsModal style={[styles.dialog, { backgroundColor: theme.surface }]} contentContainerStyle={{padding:22}}>
      <Text style={[styles.kicker, { color: theme.muted }]}>ECONOMY DESIGN PREVIEW · FIXTURE</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{stage === 'confirm' ? 'A future find.' : stage === 'insufficient' ? 'Keep your momentum.' : 'New possibilities!'}</Text>
      <View style={styles.emblem}><Text style={styles.symbol}>{stage === 'unlock' ? '✦' : 'N'}</Text></View>
      <Text style={[styles.copy, { color: theme.muted }]}>{stage === 'confirm' ? 'Purchase confirmation preview. Example price only; no wallet is connected.' : stage === 'insufficient' ? 'Insufficient balance preview. Future coins may come from verified runs, milestones and challenges.' : 'Unlock celebration preview. No item was purchased, earned or added to your collection.'}</Text>
      {stage !== 'unlock' && <PriceDisplay amount={500} />}
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginVertical: 16 }}>
        <OwnershipBadge state="free" /><OwnershipBadge state="owned" /><OwnershipBadge state="locked" />
      </View>
      <PurchaseAction price={500} wallet={{balance:null,connected:false,fixture:true}} />
      <View style={styles.states}>{(['confirm','insufficient','unlock'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Preview ${value} state`} onPress={() => setStage(value)} style={[styles.state,{ borderColor: theme.line }]}><Text style={[styles.stateText, { color: theme.text }]}>{value === 'confirm' ? 'Confirm' : value === 'insufficient' ? 'Low balance' : 'Unlock'}</Text></Pressable>)}</View>
      <GameButton tone="blue" onPress={onClose}>Back to ME</GameButton>
    </ScrollView></View>
  </Modal>;
}
const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: '#071629B8', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 400, maxHeight: '90%', flexGrow: 0, borderRadius: 20, borderTopWidth: 5, borderTopColor: game.lime },
  kicker: { fontFamily: type.bold, fontSize: 9, letterSpacing: 1 }, title: { fontFamily: type.bold, fontSize: 27, marginTop: 10 },
  copy: { fontFamily: type.regular, fontSize: 13, lineHeight: 20, marginBottom: 16 }, emblem: { width: 60, height: 60, borderRadius: 18, backgroundColor: game.lime, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginVertical: 20, borderBottomWidth: 5, borderColor: '#8AA83A' }, symbol: { color: game.ink, fontFamily: type.bold, fontSize: 30 },
  states: { flexDirection: 'row', gap: 5, marginVertical: 14 }, state: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, stateText: { fontFamily: type.medium, fontSize: 11 },
});
