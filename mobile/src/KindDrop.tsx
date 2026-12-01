import React,{useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {CATEGORIES,categoryKinds,type Category} from './ai-request';
import {KindIcon} from './KindIcon';
import {h} from './SheetParts';
import {C,type} from './styles';
import {T} from './tokens';

// The choice of what to look for, dropped under the guest's plate by its first button (2026-12-01): the categories in
// one row, the types of the opened one under them. A tap on a type chooses it and closes the card.
export function KindDrop({category,kind,busy,onPick}:{category:Category;kind:string;busy:boolean;onPick:(category:Category,kind:string|null)=>void}){
 const [opened,setOpened]=useState<Category>(category),group=CATEGORIES.find(c=>c.id===opened)||CATEGORIES[0];
 return <View style={[h.cityList,k.card]}>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="tablist" contentContainerStyle={k.tabs}>{CATEGORIES.map(c=>{const on=c.id===opened;return <Pressable key={c.id} accessibilityRole="tab" accessibilityLabel={c.title} accessibilityState={{selected:on}} onPress={()=>setOpened(c.id)} style={({pressed})=>[k.tab,on&&k.tabOn,pressed&&h.dim]}><KindIcon id={c.id} size={20} color={on?C.surface:C.ink}/><Text maxFontSizeMultiplier={1.25} style={[k.tabText,on&&k.onText]}>{c.title}</Text></Pressable>;})}</ScrollView>
  <View accessibilityRole="radiogroup" accessibilityLabel={group.title} style={k.kinds}>{[['',group.any] as [string,string],...categoryKinds(opened)].map(([id,title])=>{const on=opened===category&&id===kind;return <Pressable key={id||'any'} accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{checked:on,disabled:busy}} disabled={busy} onPress={()=>onPick(opened,id||null)} style={({pressed})=>[k.kind,on&&k.kindOn,pressed&&h.dim]}><KindIcon id={id||'any'} size={18} color={on?C.surface:C.inkSoft}/><Text maxFontSizeMultiplier={1.25} style={[k.kindText,on&&k.onText]}>{title}</Text></Pressable>;})}</View>
 </View>;
}

const R=T.radius;
const k=StyleSheet.create({
 card:{maxHeight:480,paddingVertical:12,gap:12},
 tabs:{paddingHorizontal:16,gap:8},
 tab:{minHeight:64,minWidth:72,paddingHorizontal:8,borderRadius:R.md,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center',gap:4},tabOn:{backgroundColor:C.ink},
 tabText:{...type.caption,color:C.ink,fontWeight:'600'},onText:{color:C.surface},
 kinds:{flexDirection:'row',flexWrap:'wrap',gap:8,paddingHorizontal:16},
 kind:{minHeight:40,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderRadius:R.full,backgroundColor:C.surfaceAlt},kindOn:{backgroundColor:C.ink},
 kindText:{...type.label,color:C.ink},
});
