import { ComponentRef, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Action, Body, Heading, Label, Page, PageTop, Reveal } from '@/components/ui/primitives';
import { Selection } from '@/components/ui/selection';
import { Icon, IconName } from '@/components/ui/icon';
import { CommunityScene } from '@/components/social/community-scene';
import { palette, type } from '@/theme/tokens';
import { SocialSection } from '@/types/experience';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

const sections: readonly { value: SocialSection; label: string }[] = [
  { value: 'activity', label: 'Stories' }, { value: 'friends', label: 'Friends' }, { value: 'crews', label: 'Crews' },
  { value: 'chat', label: 'Chat' }, { value: 'challenges', label: 'Challenges' }, { value: 'events', label: 'Events' }, { value: 'territory', label: 'Territory' },
];
const stories: Record<SocialSection, { eyebrow: string; title: string; body: string; icon: IconName; status: string; action: string }> = {
  activity: { eyebrow: 'THE ADVENTURE JOURNAL', title: 'The best stories\nstart outside.', body: 'A place for shared runs, small victories, and the people who were there. The first page is still unwritten.', icon: 'spark', status: 'No shared runs yet', action: 'Share a run · Coming soon' },
  friends: { eyebrow: 'FAMILIAR FACES. NEW ROUTES.', title: 'Different paces.\nSame good feeling.', body: 'Your running circle will live here. Invite a friend, find a rhythm, and make an ordinary route your own.', icon: 'social', status: 'No friends connected', action: 'Invite friends · Coming soon' },
  crews: { eyebrow: 'A LITTLE COLLECTIVE ENERGY', title: 'Find your people.\nFly your flag.', body: 'A crew identity to call your own. Shared adventures and milestones will bring your group together.', icon: 'flag', status: 'No crew joined', action: 'Create a crew · Coming soon' },
  chat: { eyebrow: 'THE CONVERSATION CONTINUES', title: 'See you at\nthe starting line.', body: 'Future crew conversations will have a place here. Group chat requires accounts and messaging; neither is connected yet.', icon: 'social', status: 'No conversations', action: 'Open group chat · Coming soon' },
  challenges: { eyebrow: 'WEEKLY POSSIBILITIES', title: 'Small steps.\nSomething shared.', body: 'Choose future community goals at your own pace. No streak pressure, no falling behind. Just a good reason to get outside.', icon: 'trophy', status: 'No challenges available', action: 'Browse challenges · Coming soon' },
  events: { eyebrow: 'MAKE TIME. MAKE A MEMORY.', title: 'A place to meet.\nA reason to move.', body: 'Easy mornings, group adventures, and local meetups will appear here when real events are available.', icon: 'clock', status: 'No events scheduled', action: 'Find an event · Coming soon' },
  territory: { eyebrow: 'A SHARED SENSE OF PLACE', title: 'A city full\nof possibility.', body: 'Future crew territory will reflect verified runs. There are no captured zones, opponents, or live player locations here.', icon: 'world', status: 'Territory play is not connected', action: 'Crew territory · Coming soon' },
};

export default function SocialScreen() {
  const [section, setSection] = useState<SocialSection>('activity');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionY = useRef(0);
  const reduced = useReducedMotion();
  function exploreSection(next: SocialSection) {
    setSection(next);
    scroll.current?.scrollTo({ y: sectionY.current, animated: !reduced });
  }
  const story = stories[section];
  return <Page scrollRef={scroll}>
    <PageTop chapter="NUDEL / SOCIAL" title="The clubhouse" right={<Label>COMING SOON</Label>} />
    <Heading>Your people.{'\n'}<Text style={{ color: palette.violetInk }}>Your pace.</Text></Heading>
    <CommunityScene />
    <View onLayout={event => { sectionY.current = event.nativeEvent.layout.y; }}>
      <Selection options={sections} value={section} onChange={setSection} label="Community sections" />
    </View>
    <Reveal key={section} style={styles.story}>
      <View style={styles.storyTop}><Label style={{ color: palette.violetInk, flex: 1 }}>{story.eyebrow}</Label><Icon name={story.icon} color={palette.violetInk} size={20} /></View>
      <Text accessibilityRole="header" style={styles.storyTitle}>{story.title}</Text>
      <Body>{story.body}</Body>
      <View style={styles.status}><View style={styles.dot} /><Label style={{ letterSpacing: 0.3, flex: 1 }}>{story.status}</Label></View>
      <Action disabled tone="outline" icon="lock">{story.action}</Action>
    </Reveal>
    <View style={styles.discover}>
      <Pressable accessibilityRole="button" accessibilityLabel="Explore future crew features" onPress={() => exploreSection('crews')} style={({ pressed }) => [styles.entry, { backgroundColor: palette.sage, opacity: pressed ? 0.75 : 1 }]}>
        <Icon name="flag" color={palette.greenInk} size={25} /><Text style={styles.entryTitle}>A little{'\n'}crew energy.</Text><Label style={{ color: palette.greenInk }}>EXPLORE CREWS ↗</Label>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Explore future weekly challenges" onPress={() => exploreSection('challenges')} style={({ pressed }) => [styles.entry, { backgroundColor: palette.sand, marginTop: 22, opacity: pressed ? 0.75 : 1 }]}>
        <Icon name="trophy" color={palette.coralInk} size={25} /><Text style={styles.entryTitle}>Something{'\n'}to run toward.</Text><Label style={{ color: palette.coralInk }}>CHALLENGES ↗</Label>
      </Pressable>
    </View>
    <View style={styles.privacy}><Icon name="lock" size={18} color={palette.muted} /><Body style={{ flex: 1, fontSize: 12 }}>Your routes, your choice. Future sharing will ask who can see them; live location stays off by default.</Body></View>
    <Action onPress={() => router.navigate('/')} icon="diagonal">Meanwhile, there’s a whole city.</Action>
  </Page>;
}

const styles = StyleSheet.create({
  story: { paddingTop: 24, paddingBottom: 26 },
  storyTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  storyTitle: { fontFamily: type.bold, color: palette.ink, fontSize: 30, lineHeight: 33, letterSpacing: -1.3, marginTop: 18, marginBottom: 14 },
  status: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 20, marginBottom: 16 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: palette.violetInk },
  discover: { flexDirection: 'row', gap: 12, borderTopWidth: 1, borderColor: palette.line, paddingTop: 24 },
  entry: { flex: 1, borderRadius: 20, padding: 16, gap: 16, alignSelf: 'flex-start' },
  entryTitle: { fontFamily: type.bold, color: palette.ink, fontSize: 20, lineHeight: 23, letterSpacing: -0.7 },
  privacy: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 26 },
});
