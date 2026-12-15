import { ComponentProps, memo, useEffect, useState } from 'react';
import { Image, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { type } from '@/theme/tokens';
import { useEquippedRunner } from '@/characters/equipped';

// Static requires let Metro bundle the supplied artwork on every platform.
const artwork = {
  home: require('../../../assets/ui/bottom-nav/home.png'),
  map: require('../../../assets/ui/bottom-nav/map.png'),
  social: require('../../../assets/ui/bottom-nav/social.png'),
} satisfies Record<string, ImageSourcePropType>;

const spring = { damping: 18, stiffness: 210, mass: 0.85, overshootClamping: true };
type DockItemProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    artworkName: keyof typeof artwork | 'character';
    label: string;
    reduced: boolean;
    portrait?: string;
  };

// Only Router's isFocused drives selection, including deep links and screen actions.
const DockItem = memo(function DockItem({
  isFocused = false, artworkName, label, reduced, portrait, onPressIn, onPressOut,
  onFocus, onBlur, ...props
}: DockItemProps) {
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const selection = useSharedValue(isFocused ? 1 : 0);
  const press = useSharedValue(1);

  useEffect(() => {
    selection.value = reduced ? Number(isFocused) : withSpring(Number(isFocused), spring);
  }, [isFocused, reduced, selection]);
  useEffect(() => { if (reduced) press.value = 1; }, [press, reduced]);

  const lift = useAnimatedStyle(() => ({
    transform: [
      { translateY: -12 * selection.value },
      { scaleX: (1 + 0.08 * selection.value) * press.value },
      { scaleY: (1 + 0.10 * selection.value) * press.value },
    ],
  }));
  const lighting = useAnimatedStyle(() => ({ opacity: selection.value }));
  // Combined with the whole plate's scale, artwork reaches ~1.21–1.23x.
  const iconScale = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.12 * selection.value }],
  }));

  return <Pressable
    {...props}
    testID={`bottom-nav-${artworkName}`}
    accessibilityRole="tab"
    accessibilityLabel={label}
    accessibilityHint={artworkName === 'home' ? 'Open your player home' : artworkName === 'character' ? 'Open your runner and customization hub' : undefined}
    accessibilityState={{ selected: isFocused }}
    aria-selected={isFocused}
    onPressIn={event => {
      press.value = reduced ? 1 : withSpring(0.95, { damping: 22, stiffness: 380 });
      onPressIn?.(event);
    }}
    onPressOut={event => {
      press.value = reduced ? 1 : withSpring(1, spring);
      onPressOut?.(event);
    }}
    onFocus={event => { setKeyboardFocused(true); onFocus?.(event); }}
    onBlur={event => { setKeyboardFocused(false); press.value = 1; onBlur?.(event); }}
    style={[styles.target, isFocused && styles.selectedTarget]}
  >
    <Animated.View pointerEvents="none" style={[styles.plate, lift]}>
      <Animated.View style={[styles.selectedFace, lighting]} />
      <View style={styles.edge} />
      <View style={styles.content}>
        <Animated.View style={[styles.iconWell, iconScale]}>
          {artworkName === 'character' ? portrait ? <Image testID="equipped-nav-portrait" source={{ uri: portrait }} resizeMode="contain" fadeDuration={0} accessible={false} style={styles.portrait} /> : <View style={styles.identity}><View style={styles.identityHead} /><View style={styles.identityBody} /></View> : <Image source={artwork[artworkName]} resizeMode="contain" fadeDuration={0}
            accessible={false} style={styles.icon} />}
        </Animated.View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2}
          style={[styles.label, isFocused && styles.selectedLabel]}>{label}</Text>
      </View>
      {keyboardFocused && <View style={styles.focusRing} />}
    </Animated.View>
  </Pressable>;
});

export const PremiumBottomBar = memo(function PremiumBottomBar({ surfaceColor }: { surfaceColor: string }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const equipped = useEquippedRunner();
  return <View pointerEvents="box-none" testID="bottom-nav"
    style={[styles.safeArea, {
      backgroundColor: surfaceColor,
      paddingBottom: Math.max(insets.bottom, 8),
      paddingLeft: Math.max(insets.left, 8),
      paddingRight: Math.max(insets.right, 8),
    }]}>
    <View pointerEvents="box-none" style={styles.dock}>
      <View pointerEvents="none" style={styles.chassis} />
      <View accessibilityRole="tablist" accessibilityLabel="Main navigation" style={styles.row}>
        <TabTrigger name="profile" asChild><DockItem artworkName="home" label="Home" reduced={reduced} /></TabTrigger>
        <TabTrigger name="world" asChild><DockItem artworkName="map" label="Map" reduced={reduced} /></TabTrigger>
        <TabTrigger name="runner" asChild><DockItem artworkName="character" label="ME" reduced={reduced} portrait={equipped.portrait} /></TabTrigger>
        <TabTrigger name="social" asChild><DockItem artworkName="social" label="Social" reduced={reduced} /></TabTrigger>
      </View>
    </View>
  </View>;
});

const styles = StyleSheet.create({
  // Raised plates stay inside the 92dp target row, including on Android.
  // No absolute overlay or hitSlop extends over the map's touch surface.
  safeArea: { flexShrink: 0, paddingTop: 2 },
  dock: { height: 86, maxWidth: 520, width: '100%', alignSelf: 'center', overflow: 'visible' },
  chassis: {
    position: 'absolute', top: 20, bottom: 0, left: 0, right: 0,
    borderRadius: 8, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: '#122843',
    borderTopWidth: 2, borderTopColor: '#577798', borderBottomWidth: 4, borderBottomColor: '#08192F',
  },
  row: { flex: 1, flexDirection: 'row', paddingHorizontal: 5, overflow: 'visible' },
  target: { flex: 1, minWidth: 44, height: 86, paddingTop: 19, paddingBottom: 6, paddingHorizontal: 4, justifyContent: 'flex-end' },
  selectedTarget: { zIndex: 2 },
  plate: {
    height: 61, width: '100%', borderRadius: 10, borderTopLeftRadius: 3, borderBottomRightRadius: 3, overflow: 'visible', backgroundColor: '#304D72', borderBottomWidth: 4, borderBottomColor: '#0C203B', borderTopWidth: 1, borderTopColor: '#6F8CAA',
  },
  selectedFace: {
    ...StyleSheet.absoluteFill, borderRadius: 9, borderTopLeftRadius: 3, borderBottomRightRadius: 3,
    backgroundColor: '#276BC0', borderWidth: 1.5, borderColor: '#8DF1D8',
  },
  content: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 5 },
  iconWell: { height: 39, width: '100%', alignItems: 'center', justifyContent: 'center' },
  icon: { width: 39, height: 39, maxWidth: '100%' },
  label: { fontFamily: type.bold, fontSize: 9, lineHeight: 12, color: '#DCE7F5', textAlign: 'center', paddingHorizontal: 1, textTransform: 'uppercase', letterSpacing: .6 },
  selectedLabel: { fontFamily: type.bold, color: '#DEFFF1' },
  focusRing: { ...StyleSheet.absoluteFill, margin: -2, borderWidth: 2, borderColor: '#B2EBDC', borderRadius: 10 },
  edge: { position: 'absolute', top: 2, left: 8, right: 8, height: 2, backgroundColor: '#92AECB', opacity: .6 },
  portrait: { width: 34, height: 39, borderRadius: 5 },
  identity: { width: 28, height: 32, alignItems: 'center', justifyContent: 'flex-end' },
  identityHead: { width: 13, height: 13, backgroundColor: '#D4F45C', borderRadius: 4, marginBottom: 2, borderBottomWidth: 2, borderColor: '#86AA38' },
  identityBody: { width: 25, height: 14, backgroundColor: '#54E0CB', borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomWidth: 3, borderColor: '#257B84' },
});
