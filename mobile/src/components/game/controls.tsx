import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { game, useGameTheme } from '@/theme/game';
import { type } from '@/theme/tokens';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { purchaseReadiness, type OwnershipState, type Wallet } from '@/economy/contracts.mjs';

export function GameButton({ children, onPress, disabled = false, tone = 'lime', label }: PropsWithChildren<{ onPress?: () => void; disabled?: boolean; tone?: 'lime' | 'orange' | 'blue'; label?: string }>) {
  const reduced = useReducedMotion();
  const color = tone === 'orange' ? game.orange : tone === 'blue' ? game.blue : game.lime;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, { backgroundColor: color, borderBottomColor: tone === 'orange' ? game.orangeEdge : tone === 'blue' ? game.blueDeep : '#7D9C2D', opacity: disabled ? .62 : 1 }, pressed && !reduced && { transform: [{ translateY: 2 }], borderBottomWidth: 2 }]}>
    <Text style={[styles.actionText, tone === 'blue' && { color: 'white' }]}>{children}</Text>
  </Pressable>;
}
export function OwnershipBadge({ state, development = false }: { state: OwnershipState; development?: boolean }) {
  const labels = { free: 'FREE', owned: 'OWNED', equipped: 'EQUIPPED', buy: 'COINS', locked: 'LOCKED' };
  return <View style={[styles.badge, { backgroundColor: state === 'equipped' ? game.lime : '#E7EDFA' }]}><Text style={styles.badgeText}>{labels[state]}{development && state === 'free' ? ' · DEV' : ''}</Text></View>;
}
export function CoinCounter() {
  return <View accessibilityLabel="Coin balance unavailable. Wallet not connected." style={styles.wallet}>
    <View style={styles.coin}><Text style={styles.coinLetter}>N</Text></View><View><Text style={styles.balance}>—</Text><Text style={styles.walletHint}>COINS · SOON</Text></View>
  </View>;
}
export function PriceDisplay({ amount }: { amount: number | null }) {
  const theme = useGameTheme();
  return <Text style={{ fontFamily: type.bold, color: theme.text }}>{amount === null ? 'Price unavailable' : `${amount.toLocaleString()} coins`}</Text>;
}
export function GameHeading({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: string }) {
  const theme = useGameTheme();
  return <View style={styles.heading}><View style={{ flex: 1 }}><Text style={[styles.eyebrow, { color: theme.muted }]}>{eyebrow}</Text><Text style={[styles.title, { color: theme.text }]}>{title}</Text></View>{aside && <Text style={[styles.eyebrow, { color: theme.muted }]}>{aside}</Text>}</View>;
}
export function PurchaseAction({ price, wallet }: { price: number | null; wallet: Wallet }) {
  const decision = purchaseReadiness({ price, ...wallet });
  // No transaction handler exists in Step 4.1, including for a funded fixture.
  return <GameButton disabled tone="orange" label="Purchases unavailable">{decision === 'insufficient' ? 'Insufficient coins' : 'Buy with coins · Soon'}</GameButton>;
}
export function EquipAction({ equipped, saving, ready, onPress }: { equipped: boolean; saving: boolean; ready: boolean; onPress: () => void }) {
  return <GameButton label={equipped ? '✓ Equipped' : 'Use this runner'} disabled={!ready || equipped} onPress={onPress} tone={equipped ? 'blue' : 'lime'}>{saving ? 'Saving…' : equipped ? '✓ Equipped' : 'EQUIP RUNNER  ↗'}</GameButton>;
}
const styles = StyleSheet.create({
  action: { minHeight: 52, paddingHorizontal: 18, paddingVertical: 13, borderRadius: 12, borderTopLeftRadius: 4, borderBottomRightRadius: 4, borderTopWidth: 1, borderTopColor: '#FFFFFFA0', borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: type.bold, fontSize: 16, color: game.ink, textAlign: 'center', letterSpacing: .3 },
  badge: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4, alignSelf: 'flex-start' }, badgeText: { fontFamily: type.bold, fontSize: 9, color: game.ink, letterSpacing: .3 },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#183458', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderBottomWidth: 3, borderColor: '#0D203B' },
  coin: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFD371', borderWidth: 3, borderColor: '#E7A138', alignItems: 'center', justifyContent: 'center' }, coinLetter: { color: '#82501B', fontFamily: type.bold, fontSize: 14 },
  balance: { color: 'white', fontFamily: type.bold, fontSize: 18, lineHeight: 20 }, walletHint: { color: '#D9E3F2', fontFamily: type.medium, fontSize: 7, letterSpacing: .6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }, eyebrow: { fontFamily: type.bold, fontSize: 9, letterSpacing: 1.4 }, title: { fontFamily: type.bold, fontSize: 25, letterSpacing: -.8, marginTop: 4 },
});
