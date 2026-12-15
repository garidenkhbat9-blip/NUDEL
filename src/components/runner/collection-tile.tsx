import { memo, useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CharacterSummary } from '../../../packages/runub-characters/src/catalog.mjs';
import { getCharacterRepository } from '@/characters/catalog';
import { OwnershipBadge } from '@/components/game/controls';
import { game, useGameTheme } from '@/theme/game';
import { type } from '@/theme/tokens';

export const CollectionTile = memo(function CollectionTile({ entry, outfitId, name, assetVersion, selected, equipped, onPress }: {
  entry: CharacterSummary; outfitId?: string; name: string; assetVersion?: string; selected: boolean; equipped: boolean; onPress: () => void;
}) {
  const theme = useGameTheme();
  const [uri,setUri] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    if (outfitId && assetVersion) {
      const images = require('../../../assets/characters/outfits.json') as Record<string,string>;
      const image = images[`${assetVersion}/${outfitId}`];
      if (image) { setUri(image); return; }
    }
    getCharacterRepository().thumbnail(entry).then(value => { if(!cancelled) setUri(value); }).catch(() => { if(!cancelled) setUri(undefined); });
    return () => { cancelled = true; };
  },[entry,outfitId,assetVersion]);
  return <Pressable accessibilityRole="button" accessibilityLabel={outfitId ? `Wear ${name}` : `Preview ${name}`} accessibilityState={{ selected }} aria-pressed={selected} onPress={onPress}
    style={[styles.tile,{backgroundColor:theme.surface,borderColor:selected ? game.blue : theme.line},selected && styles.selected]}>
    <View style={[styles.portraitWell,{backgroundColor:selected ? '#DBECFF' : theme.soft}]}>
      {uri ? <Image source={{uri}} contentFit="contain" recyclingKey={`${entry.characterId}/${outfitId ?? ''}`} style={styles.portrait} cachePolicy="memory-disk" /> : <Text style={{color:theme.text,fontFamily:type.bold,fontSize:28}}>{name.slice(0,1)}</Text>}
      {selected && <View style={styles.check}><Text style={styles.checkText}>✓</Text></View>}
    </View>
    <Text numberOfLines={1} style={[styles.name,{color:theme.text}]}>{name}</Text>
    <OwnershipBadge state={equipped ? 'equipped' : 'free'} development />
  </Pressable>;
});
const styles=StyleSheet.create({
  tile:{flex:1,minWidth:0,borderRadius:12,borderTopLeftRadius:4,borderWidth:1.5,borderBottomWidth:4,padding:6,gap:6},selected:{borderBottomColor:game.blueDeep},
  portraitWell:{height:112,borderRadius:6,alignItems:'center',justifyContent:'center',overflow:'hidden'},portrait:{width:'100%',height:'100%'},
  name:{fontFamily:type.bold,fontSize:11,textTransform:'capitalize'},check:{position:'absolute',top:4,right:4,width:18,height:18,borderRadius:5,backgroundColor:game.blue,alignItems:'center',justifyContent:'center'},checkText:{color:'white',fontSize:12,fontFamily:type.bold},
});
