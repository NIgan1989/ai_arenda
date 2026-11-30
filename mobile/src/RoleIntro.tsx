import {t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,BackHandler,Platform,Pressable,StyleSheet,Text,View,type LayoutChangeEvent} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import {useEventListener} from 'expo';
import {useVideoPlayer,VideoView} from 'expo-video';
import {INTRO,firstScenes,introKey,introRoleName} from './intro-scenes';
import {isEntryCovered} from './loading';
import {isPasskeyOfferOpen} from './PasskeyOffer';
import {useDesk} from './desk';
import {C,type} from './styles';
import {T} from './tokens';
import type {Role} from './model';

// «Как это работает» of each role (intro-scenes.ts): short silent clips of the real app, one per step, played one
// after another like stories. It opens by itself the first time a role's map is shown on this phone, and again from
// the menu row «Как это работает». A tap on the clip pauses it; «Далее» and «Назад» move between the steps. With
// «reduce motion» a clip does not start by itself and the next one does not follow: the person presses play.
const CLIPS:Record<string,number>={
 'guest-map':require('../assets/intro/guest-map.mp4'),'guest-request':require('../assets/intro/guest-request.mp4'),
 'guest-route':require('../assets/intro/guest-route.mp4'),'guest-pay':require('../assets/intro/guest-pay.mp4'),
 'guest-checkin':require('../assets/intro/guest-checkin.mp4'),'guest-checkout':require('../assets/intro/guest-checkout.mp4'),
 'owner-request':require('../assets/intro/owner-request.mp4'),'owner-payment':require('../assets/intro/owner-payment.mp4'),
 'owner-cleaner':require('../assets/intro/owner-cleaner.mp4'),'owner-acceptance':require('../assets/intro/owner-acceptance.mp4'),
 'owner-pay-cleaner':require('../assets/intro/owner-pay-cleaner.mp4'),'owner-autopilot':require('../assets/intro/owner-autopilot.mp4'),
 'owner-report':require('../assets/intro/owner-report.mp4'),
 'guest-page':require('../assets/intro/guest-page.mp4'),'guest-way':require('../assets/intro/guest-way.mp4'),
 'guest-return':require('../assets/intro/guest-return.mp4'),'guest-categories':require('../assets/intro/guest-categories.mp4'),
 'guest-bath':require('../assets/intro/guest-bath.mp4'),'guest-hall':require('../assets/intro/guest-hall.mp4'),
 'guest-roles':require('../assets/intro/guest-roles.mp4'),
 'owner-checkin':require('../assets/intro/owner-checkin.mp4'),'owner-checkout':require('../assets/intro/owner-checkout.mp4'),
 'owner-deposit':require('../assets/intro/owner-deposit.mp4'),'owner-rules':require('../assets/intro/owner-rules.mp4'),
 'guest-chat':require('../assets/intro/guest-chat.mp4'),'guest-ask':require('../assets/intro/guest-ask.mp4'),
 'owner-add':require('../assets/intro/owner-add.mp4'),'owner-publish':require('../assets/intro/owner-publish.mp4'),
 'owner-chat':require('../assets/intro/owner-chat.mp4'),'owner-ask':require('../assets/intro/owner-ask.mp4'),
 'cleaner-day':require('../assets/intro/cleaner-day.mp4'),'cleaner-earnings':require('../assets/intro/cleaner-earnings.mp4'),
 'cleaner-offer':require('../assets/intro/cleaner-offer.mp4'),'cleaner-start':require('../assets/intro/cleaner-start.mp4'),
 'cleaner-report':require('../assets/intro/cleaner-report.mp4'),
};
// The clips are 600×1298: the phone screen of the recording.
const ASPECT=600/1298;

const browserStore=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
async function seen(role:Role){const key=introKey(role);try{return (Platform.OS==='web'?browserStore()?.getItem(key):await SecureStore.getItemAsync(key))==='1';}catch{return true;}}
async function remember(role:Role){const key=introKey(role);try{if(Platform.OS==='web')browserStore()?.setItem(key,'1');else await SecureStore.setItemAsync(key,'1');}catch{/* Not kept: it may show once more. */}}

let open:((role:Role,all:boolean)=>void)|null=null,current:Role|null=null;
const opening=new Set<()=>void>();
// The menu page «Как это работает» (HowItWorks.tsx): every clip of the role.
export function showRoleIntro(role:Role){open?.(role,true);}
// The sheet of the paid start (PaidStart.tsx) waits while the clips play.
export const isRoleIntroOpen=()=>current!==null;
// Whatever plays under the clips stops when they open: the full film of the menu page keeps its place.
export function useOnIntroOpen(listener:()=>void){
 const latest=useRef(listener);latest.current=listener;
 useEffect(()=>{const call=()=>latest.current();opening.add(call);return()=>{opening.delete(call);};},[]);
}

// The first time a role's map is shown on this phone: after the splash, the terms of the service and the offer of a
// passkey, so that the first clip is not played under another sheet.
export function useFirstIntro(role:Role|null,hold:boolean){
 useEffect(()=>{
  if(!role||hold)return;
  let on=true,timer:ReturnType<typeof setTimeout>|undefined;
  const tryOpen=async()=>{
   if(!on)return;
   if(isEntryCovered()||isPasskeyOfferOpen()||current){timer=setTimeout(()=>void tryOpen(),1500);return;}
   if(await seen(role)||!on)return;
   await remember(role);
   if(on)open?.(role,false);
  };
  void seen(role).then(done=>{if(on&&!done)timer=setTimeout(()=>void tryOpen(),1200);});
  return()=>{on=false;if(timer)clearTimeout(timer);};
 },[role,hold]);
}

export function RoleIntroHost(){
 const [shown,setShown]=useState<{role:Role;all:boolean}|null>(null);
 useEffect(()=>{open=(role,all)=>{opening.forEach(stop=>stop());setShown({role,all});};return()=>{open=null;};},[]);
 useEffect(()=>{current=shown?.role||null;},[shown]);
 if(!shown)return null;
 return <IntroPlayer key={shown.role+(shown.all?':all':'')} role={shown.role} all={shown.all} onClose={()=>setShown(null)}/>;
}

function IntroPlayer({role,all,onClose}:{role:Role;all:boolean;onClose:()=>void}){
 const list=all?INTRO[role]:firstScenes(role),insets=useSafeAreaInsets(),desk=useDesk();
 const [at,setAt]=useState(0),[still,setStill]=useState<boolean|null>(null),[progress,setProgress]=useState(0),[box,setBox]=useState({w:0,h:0});
 useEffect(()=>{let on=true;AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(on)setStill(v);}).catch(()=>{if(on)setStill(false);});return()=>{on=false;};},[]);
 useEffect(()=>{if(Platform.OS!=='android')return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>back.remove();},[onClose]);
 const last=at===list.length-1,scene=list[at];
 const go=(n:number)=>{setProgress(0);setAt(n);};
 const next=()=>{if(last)onClose();else go(at+1);};
 const onBox=(e:LayoutChangeEvent)=>{const {width,height}=e.nativeEvent.layout;setBox({w:width,h:height});};
 // The clip takes the room left between the head and the words, as tall as it fits.
 const frameH=Math.max(0,Math.min(box.h,box.w/ASPECT)),frameW=frameH*ASPECT;
 return <View style={[o.layer,{paddingTop:insets.top+8,paddingBottom:insets.bottom+12}]} accessibilityViewIsModal>
  <View style={[o.column,desk&&o.columnDesk]}>
   <View style={o.bars} accessible accessibilityLabel={t('Шаг {n} из {total}',{n:at+1,total:list.length})}>{list.map((_,i)=><View key={i} style={o.bar}><View style={[o.barFill,{width:`${i<at?100:i===at?Math.round(progress*100):0}%`}]}/></View>)}</View>
   <View style={o.head}>
    <Text style={o.kicker} numberOfLines={1}>{t('Как это работает · {role}',{role:t(introRoleName[role])})}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Закрыть')} onPress={onClose} hitSlop={8} style={({pressed})=>[o.close,pressed&&{opacity:.6}]}><Text style={o.closeText}>✕</Text></Pressable>
   </View>
   <View style={o.stage} onLayout={onBox}>
    {frameH>0&&still!==null&&<Clip key={at} source={CLIPS[scene.clip]} play={!still} width={frameW} height={frameH} onProgress={setProgress} onEnd={()=>{if(!still&&!last)go(at+1);}}/>}
   </View>
   <View style={o.words}>
    <Text accessibilityRole="header" style={o.title}>{t(scene.title)}</Text>
    <Text style={o.text}>{t(scene.text)}</Text>
   </View>
   <View style={o.actions}>
    {at>0?<Pressable accessibilityRole="button" onPress={()=>go(at-1)} style={({pressed})=>[o.back,pressed&&{opacity:.7}]}><Text style={o.backText}>{t('Назад')}</Text></Pressable>:<View style={o.back}/>}
    <Pressable accessibilityRole="button" onPress={next} style={({pressed})=>[o.next,pressed&&{opacity:.85}]}><Text style={o.nextText}>{last?t('Понятно'):t('Далее')}</Text></Pressable>
   </View>
  </View>
 </View>;
}

// One step: its own player, made when the step opens and released when it closes. A player per clip starts the
// same way on every platform; changing the source of a playing one left the web player stopped on its first frame.
function Clip({source,play,width,height,onProgress,onEnd}:{source:number;play:boolean;width:number;height:number;onProgress:(share:number)=>void;onEnd:()=>void}){
 const player=useVideoPlayer(source,p=>{p.muted=true;p.loop=false;p.timeUpdateEventInterval=.1;});
 const [playing,setPlaying]=useState(false),ended=useRef(false);
 // After the view is mounted (its own effect runs first): the web player plays only the videos on screen.
 useEffect(()=>{if(play)player.play();},[]);
 useEventListener(player,'timeUpdate',({currentTime})=>{const d=player.duration;if(d>0)onProgress(Math.min(1,currentTime/d));});
 useEventListener(player,'playingChange',({isPlaying})=>setPlaying(isPlaying));
 useEventListener(player,'playToEnd',()=>{ended.current=true;setPlaying(false);onProgress(1);onEnd();});
 const toggle=()=>{if(player.playing){player.pause();return;}if(ended.current){ended.current=false;player.currentTime=0;}player.play();};
 return <Pressable accessibilityRole="button" accessibilityLabel={playing?t('Пауза'):t('Смотреть')} onPress={toggle} style={[o.frame,{width,height}]}>
  <VideoView player={player} style={o.video} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} fullscreenOptions={{enable:false}}/>
  {!playing&&<View style={o.playWrap} pointerEvents="none"><View style={o.play}><View style={o.playMark}/></View></View>}
 </Pressable>;
}

const o=StyleSheet.create({
 layer:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:60,elevation:24,backgroundColor:C.bg},
 column:{flex:1,paddingHorizontal:16,gap:12},columnDesk:{width:'100%',maxWidth:480,alignSelf:'center'},
 bars:{flexDirection:'row',gap:4},bar:{flex:1,height:3,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},barFill:{height:3,backgroundColor:C.ink},
 head:{flexDirection:'row',alignItems:'center',gap:8},
 kicker:{...type.label,flex:1,color:C.muted,fontWeight:'600'},
 close:{width:T.control.compact,height:T.control.compact,borderRadius:T.radius.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},closeText:{...type.label,color:C.ink,fontWeight:'600'},
 stage:{flex:1,minHeight:0,alignItems:'center',justifyContent:'center'},
 frame:{borderRadius:T.radius.xl,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,overflow:'hidden'},
 video:{width:'100%',height:'100%'},
 playWrap:{position:'absolute',top:0,right:0,bottom:0,left:0,alignItems:'center',justifyContent:'center'},
 play:{width:T.control.primary,height:T.control.primary,borderRadius:T.radius.full,backgroundColor:C.scrim,alignItems:'center',justifyContent:'center',paddingLeft:4},
 playMark:{width:0,height:0,borderLeftWidth:18,borderTopWidth:11,borderBottomWidth:11,borderLeftColor:C.surface,borderTopColor:'transparent',borderBottomColor:'transparent'},
 words:{minHeight:104,gap:4},
 title:{...type.subtitle,color:C.ink,fontWeight:'600'},
 text:{...type.body,color:C.inkSoft},
 actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 back:{minHeight:T.control.field,minWidth:88,justifyContent:'center'},backText:{...type.body,color:C.ink,fontWeight:'500'},
 next:{minHeight:T.control.field,paddingHorizontal:32,borderRadius:T.radius.full,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},nextText:{...type.body,color:C.onAccent,fontWeight:'600'},
});
