import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShowroom } from '@/characters/use-showroom';
import { RunnerViewer } from '@/components/runner/runner-viewer';
import { CollectionTile } from '@/components/runner/collection-tile';
import { CoinCounter, EquipAction, GameButton, GameHeading, OwnershipBadge } from '@/components/game/controls';
import { EconomyPreview } from '@/components/game/economy-preview';
import { InfoSheet } from '@/components/ui/info-sheet';
import { useScreenActive } from '@/hooks/use-screen-active';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { game, useGameTheme } from '@/theme/game';
import { type } from '@/theme/tokens';
import type { CharacterSummary } from '../../packages/runub-characters/src/catalog.mjs';

type Section = 'hub' | 'characters' | 'outfits' | 'animations' | 'collections';
type Tile = { key: string; name: string; entry: CharacterSummary; outfitId?: string };
const motions = [{ id: 'idle', name: 'Idle', mark: '◈', copy: 'Own your space', color: '#54E0CB' }, { id: 'walk', name: 'Walk', mark: '»', copy: 'Find your rhythm', color: '#D4F45C' }, { id: 'run', name: 'Run', mark: '↗', copy: 'Bring the energy', color: '#FFAD53' }, { id: 'celebrate', name: 'Celebrate', mark: '✦', copy: 'Make some noise', color: '#B4A1F5' }];
const sections = [{ id: 'characters', label: 'Characters', symbol: '01' }, { id: 'outfits', label: 'Outfits', symbol: '02' }, { id: 'animations', label: 'Animations', symbol: '03' }] as const;

export default function RunnerScreen() {
  const active=useScreenActive(), reduced=useReducedMotion(), theme=useGameTheme(), insets=useSafeAreaInsets();
  const {width}=useWindowDimensions();
  const showroom=useShowroom(active);
  const [section,setSection]=useState<Section>('hub'), [animation,setAnimationState]=useState('idle');
  const [query,setQuery]=useState(''), [filter,setFilter]=useState<'all'|'equipped'>('all');
  const [info,setInfo]=useState(false), [economy,setEconomy]=useState(false), [viewerVisible,setViewerVisible]=useState(true);
  const list=useRef<FlatList<Tile[]>>(null);
  function setAnimation(value: string) {
    setAnimationState(value);
    if (section === 'animations') list.current?.scrollToOffset({ offset: 0, animated: !reduced });
  }
  const selected=showroom.entries[showroom.index];
  const manifest=showroom.manifest?.characterId === selected?.characterId ? showroom.manifest : undefined;
  const columns=width >= 480 ? 4 : 3;
  const tiles=useMemo<Tile[]>(() => {
    if(section==='characters') return showroom.entries.filter(entry=>entry.name.toLowerCase().includes(query.toLowerCase()) && (filter==='all'||entry.characterId===showroom.saved?.selection.characterId)).map(entry=>({key:entry.characterId,name:entry.name,entry}));
    if(section==='outfits'&&selected&&manifest) return manifest.outfits.map(outfit=>({key:outfit.outfitId,name:outfit.name,entry:selected,outfitId:outfit.outfitId}));
    return [];
  },[section,showroom.entries,showroom.saved,query,filter,selected,manifest]);
  const rows=useMemo(()=>{const result:Tile[][]=[];for(let i=0;i<tiles.length;i+=columns)result.push(tiles.slice(i,i+columns));return result;},[tiles,columns]);
  function choose(index:number) { if(index!==showroom.index) {showroom.choose(index);setAnimation('idle');} }
  function step(direction:-1|1) { if(showroom.entries.length)choose((showroom.index+direction+showroom.entries.length)%showroom.entries.length); }
  function changeSection(next:Section) {
    if(next==='hub') {
      const index=showroom.entries.findIndex(entry=>entry.characterId===showroom.saved?.selection.characterId);
      if(index>=0)showroom.choose(index,showroom.saved!.selection.outfitId);
      setAnimation('idle');
    }
    setSection(next);list.current?.scrollToOffset({offset:0,animated:!reduced});
  }
  const header=<View>
    <View style={[styles.hero,{paddingTop:insets.top+12}]}>
      <Image source={require('../../assets/ui/game/urban-track.svg')} contentFit="cover" style={StyleSheet.absoluteFill} accessible={false} />
      {theme.dark&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#17325B33'}]} />}
      <View style={styles.top}>
        <View><Text style={styles.brand}>NUDEL<Text style={{color:game.blue}}> / </Text>ME</Text><Text style={styles.subBrand}>ULAANBAATAR · RUN YOUR WORLD</Text></View>
        <CoinCounter />
      </View>
      <View style={styles.playerRow}>
        <View style={styles.playerTag}><Text style={styles.playerName}>{section==='hub'?'YOUR RUNNING ALTER EGO':'THE ORIGINALS'}</Text><Text style={styles.playerDetail}>{section==='hub'?'Guest player · Local profile':`${String(showroom.index+1).padStart(2,'0')} / ${showroom.entries.length} runners`}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="About the runner collection" onPress={()=>setInfo(true)} style={styles.help}><Text style={styles.helpText}>?</Text></Pressable>
      </View>
      <View style={styles.viewport} testID="runner-viewport">
        {active&&!showroom.loading&&!!selected&&!showroom.error&&<RunnerViewer runner={showroom.runner} animation={animation} active={active&&viewerVisible&&!info&&!economy} reducedMotion={reduced} onApplied={showroom.setApplied} onSwipe={step} />}
        {showroom.loading&&<View style={styles.center}><ActivityIndicator color={game.blue}/><Text style={styles.status}>Opening your collection…</Text></View>}
        {!!showroom.error&&<View style={styles.center}><Text style={styles.status}>{showroom.error}</Text><GameButton onPress={showroom.retry}>Retry collection</GameButton></View>}
        {!showroom.loading&&!showroom.error&&!selected&&<View style={styles.center}><Text style={styles.status}>No runners are available yet.</Text><GameButton onPress={showroom.retry}>Refresh collection</GameButton></View>}
      </View>
      <View style={styles.identity}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous runner" disabled={!selected} onPress={()=>step(-1)} style={styles.arrow}><Text style={styles.arrowText}>‹</Text></Pressable>
        <View style={{flex:1,alignItems:'center',gap:4}}><Text accessibilityRole="header" style={styles.name}>{selected?.name??'Your next adventure'}</Text><Text style={styles.gesture}>SWIPE TO EXPLORE · DRAG TO ROTATE</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next runner" disabled={!selected} onPress={()=>step(1)} style={styles.arrow}><Text style={styles.arrowText}>›</Text></Pressable>
      </View>
      <View style={styles.heroFoot}><Text style={styles.outfitLabel}>{showroom.runner?.selection.outfitId??'…'} / ORIGINAL STYLE</Text><OwnershipBadge state={showroom.equipped?'equipped':'free'} development /></View>
    </View>
    <View style={styles.body}>
      <View style={styles.equipRow}><View style={{flex:1}}><EquipAction equipped={showroom.equipped} saving={showroom.saving} ready={showroom.canEquip} onPress={showroom.equip} /></View></View>
      {!!showroom.notice&&<Text accessibilityLiveRegion="polite" style={[styles.notice,{color:theme.muted}]}>{showroom.notice}</Text>}
      <Text style={[styles.accessNote,{color:theme.muted}]}>Original collection · Free development access</Text>
      <View style={styles.sections}>{sections.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{selected:section===item.id}} aria-pressed={section===item.id} onPress={()=>changeSection(item.id)} style={[styles.section,{backgroundColor:section===item.id?game.blue:theme.surface,borderColor:section===item.id?game.blueDeep:theme.line}]}><Text style={[styles.sectionNumber,{color:section===item.id?'#BFEAFF':theme.muted}]}>{item.symbol} /</Text><Text style={[styles.sectionLabel,{color:section===item.id?'white':theme.text}]}>{item.label}</Text></Pressable>)}</View>
      {section!=='hub'&&<Pressable accessibilityRole="button" accessibilityLabel="Back to ME" onPress={()=>changeSection('hub')} style={styles.back}><Text style={[styles.backText,{color:theme.muted}]}>‹  BACK TO ME</Text></Pressable>}
      {section==='hub'&&<>
        <View style={[styles.progress,{backgroundColor:theme.surface,borderColor:theme.line}]}><View style={styles.progressTop}><Text style={[styles.progressTitle,{color:theme.text}]}>Your city. Your story.</Text><Text style={[styles.level,{color:theme.muted}]}>LVL —</Text></View><View style={[styles.track,{backgroundColor:theme.soft}]} /><Text style={[styles.progressCopy,{color:theme.muted}]}>Progression preview · Earn XP from future verified runs.</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Collections" onPress={()=>changeSection('collections')} style={styles.collectionBanner}><View style={styles.collectionSeal}><Text style={styles.sealText}>✦</Text></View><View style={{flex:1}}><Text style={styles.bannerKicker}>THE CITY IS YOURS TO DISCOVER</Text><Text style={styles.bannerTitle}>Collect your moments.</Text><Text style={styles.bannerCopy}>Collections preview  →</Text></View></Pressable>
      </>}
      {section==='characters'&&<><GameHeading eyebrow="FIND YOUR ALTER EGO" title="The runner collection" aside={`${tiles.length} RUNNERS`} /><TextInput value={query} onChangeText={setQuery} placeholder="Find a runner…" placeholderTextColor={theme.muted} accessibilityLabel="Search characters" autoCorrect={false} style={[styles.search,{backgroundColor:theme.surface,color:theme.text,borderColor:theme.line}]} /><View style={styles.filters}>{(['all','equipped'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityLabel={value==='all'?'All characters':'Equipped characters'} aria-pressed={filter===value} onPress={()=>setFilter(value)} style={[styles.filter,{borderColor:filter===value?game.blue:theme.line,backgroundColor:theme.surface}]}><Text style={[styles.filterText,{color:theme.text}]}>{value==='all'?'ALL RUNNERS':'EQUIPPED'}</Text></Pressable>)}</View>{!tiles.length&&<Text style={[styles.empty,{color:theme.muted}]}>No matching runners. Try another search or filter.</Text>}</>}
      {section==='outfits'&&<><GameHeading eyebrow="MAKE IT YOURS" title="A whole new look." aside={`${manifest?.outfits.length??0} STYLES`} /><Text style={[styles.sectionCopy,{color:theme.muted}]}>Preview a look, then equip it. All original outfits are free during development.</Text></>}
      {section==='animations'&&<><GameHeading eyebrow="A LITTLE ATTITUDE" title="Move your way." /><View style={styles.motions}>{motions.map(motion=><Pressable key={motion.id} accessibilityRole="button" accessibilityLabel={`Preview ${motion.name} animation`} accessibilityState={{selected:animation===motion.id}} aria-pressed={animation===motion.id} onPress={()=>setAnimation(motion.id)} style={[styles.motion,{backgroundColor:theme.surface,borderColor:animation===motion.id?game.blue:theme.line}]}><View style={[styles.motionMark,{backgroundColor:motion.color}]}><Text style={styles.motionSymbol}>{motion.mark}</Text></View><Text style={[styles.motionName,{color:theme.text}]}>{motion.name}</Text><Text style={[styles.motionCopy,{color:theme.muted}]}>{motion.copy}</Text>{animation===motion.id&&<Text style={styles.playing}>{reduced?'POSE PREVIEW':'PLAYING'}</Text>}</Pressable>)}</View>{reduced&&<Text style={[styles.sectionCopy,{color:theme.muted}]}>Reduced motion is on. Preview poses without continuous animation.</Text>}</>}
      {section==='collections'&&<><GameHeading eyebrow="COLLECTIONS · PREVIEW" title="Small wins. Big stories." /><View style={styles.motions}>{[{name:'First stride',mark:'↗',color:game.orange},{name:'New ground',mark:'◇',color:game.mint},{name:'City explorer',mark:'✦',color:game.violet}].map(item=><View key={item.name} style={[styles.motion,{backgroundColor:theme.surface,borderColor:theme.line}]}><View style={[styles.motionMark,{backgroundColor:item.color}]}><Text style={styles.motionSymbol}>{item.mark}</Text></View><Text style={[styles.motionName,{color:theme.text}]}>{item.name}</Text><OwnershipBadge state="locked" /></View>)}</View><Text style={[styles.sectionCopy,{color:theme.muted}]}>Preview only. No achievements earned. Unlock rules will use verified activity when progression is connected.</Text><GameButton tone="orange" onPress={()=>setEconomy(true)}>Preview future coin shop</GameButton></>}
    </View>
  </View>;
  return <View style={{flex:1,backgroundColor:theme.background,paddingLeft:insets.left,paddingRight:insets.right}}>
    <FlatList ref={list} data={rows} keyExtractor={row=>row.map(item=>item.key).join('/')} ListHeaderComponent={header} removeClippedSubviews={false} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={5} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEventThrottle={100}
      onScroll={event=>{const visible=event.nativeEvent.contentOffset.y<390;setViewerVisible(current=>current===visible?current:visible);}}
      contentContainerStyle={{paddingBottom:24}} renderItem={({item:row})=><View style={styles.gridRow}>{row.map(tile=><CollectionTile key={tile.key} entry={tile.entry} outfitId={tile.outfitId} name={tile.name} assetVersion={manifest?.assetVersion} selected={tile.outfitId?showroom.runner?.selection.outfitId===tile.outfitId:selected?.characterId===tile.entry.characterId} equipped={showroom.saved?.selection.characterId===tile.entry.characterId&&(!tile.outfitId||showroom.saved.selection.outfitId===tile.outfitId)} onPress={()=>{if(tile.outfitId)showroom.chooseOutfit(tile.outfitId);else choose(showroom.entries.findIndex(entry=>entry.characterId===tile.entry.characterId));list.current?.scrollToOffset({offset:0,animated:!reduced});}} />)}{Array.from({length:columns-row.length},(_,i)=><View key={`space-${i}`} style={{flex:1}} />)}</View>} />
    <InfoSheet visible={info} onClose={()=>setInfo(false)} eyebrow="NUDEL / YOUR ALTER EGO" title="Make the city yours." body="Explore real Character Lab runners, try every original outfit and save your favorite. Your choice stays on this device. All originals are free during development; a wallet, ownership service and real progression are not connected. Map character placement comes later." />
    <EconomyPreview visible={economy} onClose={()=>setEconomy(false)} />
  </View>;
}

const styles=StyleSheet.create({
  hero:{backgroundColor:'#B4D9E7',overflow:'hidden',paddingBottom:13},top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:20,gap:10},brand:{fontFamily:type.bold,fontSize:27,letterSpacing:-1.6,color:game.ink},subBrand:{fontFamily:type.bold,fontSize:7,letterSpacing:1.1,color:'#355775',marginTop:3},
  playerRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:20,marginTop:16},playerTag:{paddingVertical:8,paddingHorizontal:10,backgroundColor:'#F0FAF3CC',borderLeftWidth:3,borderLeftColor:game.blue},playerName:{fontFamily:type.bold,fontSize:9,color:game.ink,letterSpacing:.7},playerDetail:{fontFamily:type.medium,fontSize:10,color:'#3C5E78',marginTop:3},help:{width:44,height:44,alignItems:'center',justifyContent:'center'},helpText:{fontFamily:type.bold,fontSize:16,color:game.ink,borderWidth:1.5,borderColor:'#416581',width:24,height:24,borderRadius:12,textAlign:'center'},
  viewport:{height:260},center:{...StyleSheet.absoluteFill,alignItems:'center',justifyContent:'center',gap:12,padding:24},status:{fontFamily:type.medium,fontSize:13,color:game.ink,textAlign:'center'},
  identity:{flexDirection:'row',gap:10,alignItems:'center',paddingHorizontal:20,marginTop:-7},arrow:{width:44,height:44,borderRadius:10,borderTopLeftRadius:3,backgroundColor:'#EFF8F1',borderBottomWidth:3,borderColor:'#7198AD',alignItems:'center',justifyContent:'center'},arrowText:{fontSize:31,lineHeight:34,color:game.ink},name:{fontFamily:type.bold,fontSize:28,letterSpacing:-1.1,textAlign:'center',color:game.ink},gesture:{fontFamily:type.bold,fontSize:7,letterSpacing:.7,color:'#3C5871'},heroFoot:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:10,marginTop:10},outfitLabel:{fontFamily:type.bold,fontSize:8,color:'#3C5871',textTransform:'uppercase',letterSpacing:.5},
  body:{paddingHorizontal:18},equipRow:{marginTop:14},notice:{fontFamily:type.medium,fontSize:11,textAlign:'center',marginTop:8},accessNote:{fontFamily:type.medium,fontSize:10,textAlign:'center',marginTop:8,marginBottom:16},sections:{flexDirection:'row',gap:8,marginBottom:16},section:{flex:1,minHeight:67,padding:11,borderRadius:11,borderTopLeftRadius:3,borderBottomWidth:4,borderWidth:1},sectionNumber:{fontFamily:type.bold,fontSize:10,marginBottom:6},sectionLabel:{fontFamily:type.bold,fontSize:12},
  back:{minHeight:44,justifyContent:'center',marginTop:-7,marginBottom:7},backText:{fontFamily:type.bold,fontSize:10,letterSpacing:1},progress:{borderWidth:1,borderRadius:12,padding:15,marginBottom:15},progressTop:{flexDirection:'row',justifyContent:'space-between',gap:12},progressTitle:{fontFamily:type.bold,fontSize:16},level:{fontFamily:type.bold,fontSize:12},track:{height:6,borderRadius:2,marginVertical:12},progressCopy:{fontFamily:type.regular,fontSize:11,lineHeight:17},
  collectionBanner:{flexDirection:'row',gap:15,backgroundColor:game.blue,padding:18,borderRadius:12,borderBottomWidth:5,borderColor:game.blueDeep,alignItems:'center'},collectionSeal:{width:52,height:58,backgroundColor:game.lime,borderRadius:12,borderBottomWidth:5,borderColor:'#A1BE43',alignItems:'center',justifyContent:'center',transform:[{rotate:'-8deg'}]},sealText:{color:game.blueDeep,fontSize:35},bannerKicker:{fontFamily:type.bold,fontSize:7,letterSpacing:.7,color:'#BFE1FF'},bannerTitle:{fontFamily:type.bold,fontSize:18,color:'white',marginVertical:6},bannerCopy:{fontFamily:type.medium,fontSize:11,color:'#E1F7FF'},
  search:{borderWidth:1,borderRadius:10,minHeight:46,paddingHorizontal:14,fontFamily:type.medium,fontSize:13,marginBottom:10},filters:{flexDirection:'row',gap:8,marginBottom:16},filter:{minHeight:44,borderRadius:8,borderWidth:1.5,paddingHorizontal:14,justifyContent:'center'},filterText:{fontFamily:type.bold,fontSize:9,letterSpacing:.6},gridRow:{flexDirection:'row',paddingHorizontal:18,gap:9,marginBottom:10},empty:{fontFamily:type.medium,fontSize:13,paddingVertical:20},sectionCopy:{fontFamily:type.regular,fontSize:12,lineHeight:19,marginBottom:16},
  motions:{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:16},motion:{width:'48%',minHeight:155,borderWidth:1.5,borderBottomWidth:4,borderRadius:12,padding:14,gap:7},motionMark:{width:48,height:44,borderRadius:9,borderTopLeftRadius:3,alignItems:'center',justifyContent:'center'},motionSymbol:{fontFamily:type.bold,fontSize:28,color:game.ink},motionName:{fontFamily:type.bold,fontSize:15},motionCopy:{fontFamily:type.regular,fontSize:10},playing:{fontFamily:type.bold,fontSize:8,color:game.blue,letterSpacing:1},
});
