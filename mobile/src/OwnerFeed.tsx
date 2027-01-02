import React,{useEffect,useRef,useState} from 'react';
import {AppState,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {t as tr} from '../../lib/i18n';
import {SwipeRow,type SwipeAction} from './ChatSwipe';
import {C,type} from './styles';
import {T} from './tokens';

// «Лента дел» of the owner (concept of 2026-12-09): the sheet of the map is one feed. «Нужны вы» first, the day by the
// clock under it, what comes later at the end. One row is one thing: a tap opens it, a pull to the right does its main
// step, a pull to the left shows the rare ones (the chat, a refusal). A step done by a pull waits five seconds under
// «Отменить» before it is sent.
export type FeedTone='wait'|'alert'|'ok'|'calm'|'ai';
// D-005 (2026-12-21): no pastel tiles. A thin circle with the time or the sign; what waits for the owner has a dark ring,
// trouble a red one, the rest a grey one.
const TONE:Record<FeedTone,[string,string]>={wait:[C.ink,C.ink],alert:[C.danger,C.danger],ok:[C.lineStrong,C.ink],calm:[C.lineStrong,C.ink],ai:[C.lineStrong,C.ink]};

export type FeedItem={
 key:string;badge:string;tone:FeedTone;title:string;line?:string;meta?:string;
 /** How many lines the line may take (D-076: the step and the object whole, the group of cleanings under each other). */
 lines?:number;
 onPress?:()=>void;
 /** The main step, done by a pull to the right (after five seconds under «Отменить»). */
 main?:{label:string;said:string;run:()=>void|Promise<unknown>};
 /** The rare steps under a pull to the left. */
 rare?:SwipeAction[];
 /** D-096 (2027-01-02, agreed): a row without a main step still shows its button («Ответить», «Чат»), not only under a pull. */
 cta?:{label:string;run:()=>void};
};

function Face({item,onPress,onMain}:{item:FeedItem;onPress?:()=>void;onMain?:(item:FeedItem)=>void}){
 const [ring,ink]=TONE[item.tone];
 return <Pressable accessibilityRole="button" accessibilityLabel={[item.title,item.line,item.meta].filter(Boolean).join('. ')} onPress={onPress} style={({pressed})=>[f.row,pressed&&f.dim]}>
  <View style={[f.badge,{borderColor:ring},(item.tone==='wait'||item.tone==='alert')&&f.badgeStrong]}>{badgeParts(item.badge)?<View style={f.badgeTwo}><Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[f.badgeText,{color:ink}]}>{badgeParts(item.badge)![0]}</Text><Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[f.badgeUnit,{color:ink}]}>{badgeParts(item.badge)![1]}</Text></View>:<Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[f.badgeText,{color:ink}]}>{item.badge}</Text>}</View>
  <View style={f.words}><Text numberOfLines={1} style={f.title}>{item.title}</Text>{!!item.line&&<Text numberOfLines={item.lines||1} style={f.line}>{item.line}</Text>}</View>
  {/* One thing, one row, one button (D-005): the main step is a button in the row; a pull to the right still does it. */}
  {item.main&&onMain?<Pressable accessibilityRole="button" accessibilityLabel={item.main.label+': '+item.title} hitSlop={6} onPress={()=>onMain(item)} style={({pressed})=>[f.act,(item.tone==='wait'||item.tone==='alert')&&f.actDark,pressed&&f.dim]}><Text numberOfLines={1} style={[f.actText,(item.tone==='wait'||item.tone==='alert')&&f.actTextDark]}>{item.main.label}</Text></Pressable>
  :item.cta?<Pressable accessibilityRole="button" accessibilityLabel={item.cta.label+': '+item.title} hitSlop={6} onPress={item.cta.run} style={({pressed})=>[f.act,(item.tone==='wait'||item.tone==='alert')&&f.actDark,pressed&&f.dim]}><Text numberOfLines={1} style={[f.actText,(item.tone==='wait'||item.tone==='alert')&&f.actTextDark]}>{item.cta.label}</Text></Pressable>
  :!!item.meta&&<Text numberOfLines={1} style={[f.meta,item.tone==='alert'&&{color:C.danger}]}>{item.meta}</Text>}
 </Pressable>;
}

/** A step waiting under «Отменить»: sent when the five seconds pass, when another one comes, or when the feed is closed. */
export function useDeferred(){
 const [held,setHeld]=useState<{key:string;said:string}|null>(null),job=useRef<{timer:ReturnType<typeof setTimeout>;run:()=>void|Promise<unknown>}|null>(null);
 const flush=()=>{const j=job.current;if(!j)return;clearTimeout(j.timer);job.current=null;setHeld(null);void j.run();};
 const hold=(key:string,said:string,run:()=>void|Promise<unknown>)=>{flush();job.current={run,timer:setTimeout(flush,5000)};setHeld({key,said});};
 const undo=()=>{const j=job.current;if(j)clearTimeout(j.timer);job.current=null;setHeld(null);};
 useEffect(()=>()=>{const j=job.current;if(j){clearTimeout(j.timer);job.current=null;void j.run();}},[]);
 // Q-638: the app put away or the tab closed within the five seconds still sends the step: timers sleep in the background.
 const flushRef=useRef(flush);flushRef.current=flush;
 useEffect(()=>{
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')flushRef.current();});
  const web=Platform.OS==='web'&&typeof document!=='undefined'&&typeof window!=='undefined';
  const hidden=()=>{if(document.visibilityState==='hidden')flushRef.current();},gone=()=>flushRef.current();
  if(web){document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',gone);}
  return ()=>{sub.remove();if(web){document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',gone);}};
 },[]);
 return {held,hold,undo};
}

// Q-610: «14 мин» does not fit the ring in one line: the number above, the unit small under it («1 ч 5 мин» stays one line).
const badgeParts=(badge:string)=>{const m=/^(\d+)\s(\S+)$/.exec(badge);return m?[m[1],m[2]] as [string,string]:null;};
export function FeedHead({title}:{title:string}){return <Text accessibilityRole="header" style={f.head}>{title}</Text>;}

export function FeedRow({item,open,onOpen,onMain}:{item:FeedItem;open:string;onOpen:(id:string)=>void;onMain?:(item:FeedItem)=>void}){
 const main=item.main&&onMain?[{key:'main',label:item.main.label,icon:'check' as const,tone:'ok' as const,onPress:()=>onMain(item)}]:[];
 if(!main.length&&!item.rare?.length)return <View style={f.wrap}><Face item={item} onPress={item.onPress}/></View>;
 return <View style={f.wrap}><SwipeRow id={item.key} open={open} onOpen={onOpen} bg={C.surface} size={88} full left={main} right={item.rare||[]}><Face item={item} onPress={item.onPress} onMain={onMain}/></SwipeRow></View>;
}

export function UndoBar({said,onUndo}:{said:string;onUndo:()=>void}){
 return <View accessibilityLiveRegion="polite" style={f.undo}><Text numberOfLines={2} style={f.undoText}>{said}</Text><Pressable accessibilityRole="button" accessibilityLabel={tr('Отменить')} onPress={onUndo} hitSlop={12} style={({pressed})=>[f.undoButton,pressed&&f.dim]}><Text style={f.undoWord}>{tr('Отменить')}</Text></Pressable></View>;
}

const f=StyleSheet.create({
 wrap:{marginHorizontal:-16,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingHorizontal:16,paddingVertical:8,backgroundColor:C.surface},dim:{opacity:.6},
 badge:{width:44,height:44,borderRadius:24,borderWidth:1,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},badgeStrong:{borderWidth:2},badgeText:{...type.caption,fontWeight:'700'},badgeTwo:{alignItems:'center'},badgeUnit:{...type.caption},
 act:{minHeight:36,paddingHorizontal:12,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center',backgroundColor:C.surface},actDark:{backgroundColor:C.ink,borderColor:C.ink},actText:{...type.label,color:C.ink,fontWeight:'600'},actTextDark:{color:C.surface},
 words:{flex:1,minWidth:0,gap:2},title:{...type.body,color:C.ink,fontWeight:'600'},line:{...type.caption,color:C.muted},
 meta:{...type.caption,color:C.muted,fontWeight:'600'},
 head:{...type.caption,color:C.muted,fontWeight:'600',textTransform:'uppercase',letterSpacing:.5,marginTop:12,marginBottom:4},
 undo:{flexDirection:'row',alignItems:'center',gap:12,minHeight:48,paddingHorizontal:16,paddingVertical:8,borderRadius:T.radius.md,backgroundColor:C.ink,marginTop:8},
 undoText:{...type.label,color:C.surface,flex:1},undoButton:{minHeight:32,justifyContent:'center'},undoWord:{...type.label,color:C.gold,fontWeight:'700'},
});
