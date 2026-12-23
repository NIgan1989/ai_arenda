import {isLegalOpen} from './LegalAccept';
import {plural,t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,BackHandler,Easing,Image,Platform,Pressable,StyleSheet,Text,View,type LayoutChangeEvent} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import {useEventListener} from 'expo';
import {useVideoPlayer,VideoView} from 'expo-video';
import {INTRO,firstScenes,introKey,introRoleName} from './intro-scenes';
import {ROLE_FILMS} from './role-films';
import {isEntryCovered} from './loading';
import {isPasskeyOfferOpen} from './PasskeyOffer';
import {useDesk} from './desk';
import {C,type} from './styles';
import {T} from './tokens';
import type {Role} from './model';

// «Как это работает» of each role (intro-scenes.ts): short silent clips of the real app, one per step, played one
// after another like stories. They never open by themselves (the owner's ask of 2026-11-30: «не навязчиво, в виде
// уведомления»): the first time a role's map is shown on this phone a small card over the map offers them, with
// «Смотреть» and «Позже»; either answer is kept, and the clips stay on the menu page «Как это работает». A tap on the clip pauses it; «Далее» and «Назад» move between the steps. With
// «reduce motion» a clip does not start by itself and the next one does not follow: the person presses play.
// A role with a film of its own (role-films.ts) is offered the film instead: it opens over the app with the player's
// own controls.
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

let open:((role:Role,all:boolean)=>void)|null=null,offer:((role:Role)=>void)|null=null,withdraw:((role:Role)=>void)|null=null,current:Role|null=null;
const opening=new Set<()=>void>();
// The menu over the map hides the card (Q-670): it waited over the avatar and «Изменить». It comes back with the map.
let cover:((on:boolean)=>void)|null=null,covered=false;
export function setIntroCovered(on:boolean){covered=on;cover?.(on);}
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
// passkey, so that the card does not come under another sheet. It is kept as answered only on «Смотреть», «Позже» or
// ✕: an app closed before that offers it once more.
// The guest's card comes after the first answer is on the map, not over the empty map at the entry (guest audit 2026-12-02).
let answered=false;
export function noteFirstAnswer(){answered=true;}
export function useFirstIntro(role:Role|null,hold:boolean){
 useEffect(()=>{
  if(!role||hold)return;
  let on=true,timer:ReturnType<typeof setTimeout>|undefined;
  const tryOpen=async()=>{
   if(!on)return;
   if(isEntryCovered()||isPasskeyOfferOpen()||isLegalOpen()||current||(role==='guest'&&!answered)){timer=setTimeout(()=>void tryOpen(),1500);return;}
   if(await seen(role)||!on)return;
   offer?.(role);
  };
  void seen(role).then(done=>{if(on&&!done)timer=setTimeout(()=>void tryOpen(),1200);});
  // A role left before the card is answered takes its card away, unanswered: it is offered again next time.
  return()=>{on=false;if(timer)clearTimeout(timer);withdraw?.(role);};
 },[role,hold]);
}

export function RoleIntroHost(){
 const [shown,setShown]=useState<{role:Role;all:boolean}|null>(null),[offered,setOffered]=useState<Role|null>(null),[film,setFilm]=useState<Role|null>(null),[hidden,setHidden]=useState(covered);
 useEffect(()=>{cover=setHidden;setHidden(covered);return()=>{cover=null;};},[]);
 // An offer answered with «Позже»/✕ is done: the menu opened during its 3.5 s hint takes it away for good, so it does
 // not come back in full when the menu closes (Codex, PR #399).
 const dismissed=useRef(false);
 useEffect(()=>{dismissed.current=false;},[offered]);
 useEffect(()=>{if(hidden&&dismissed.current)setOffered(null);},[hidden]);
 useEffect(()=>{
  open=(role,all)=>{opening.forEach(stop=>stop());setOffered(null);setShown({role,all});};
  offer=role=>setOffered(role);
  withdraw=role=>setOffered(was=>was===role?null:was);
  return()=>{open=null;offer=null;withdraw=null;};
 },[]);
 useEffect(()=>{current=shown?.role||film||offered||null;},[shown,film,offered]);
 const watch=(role:Role)=>{void remember(role);if(ROLE_FILMS[role]){opening.forEach(stop=>stop());setFilm(role);}else open?.(role,false);};
 return <>
  {!!offered&&!shown&&!film&&!hidden&&<IntroOffer key={offered} role={offered} onWatch={()=>watch(offered)} onLater={()=>{dismissed.current=true;void remember(offered);}} onDone={()=>setOffered(null)}/>}
  {!!film&&!shown&&<FilmLayer key={film} role={film} onClose={()=>setFilm(null)}/>}
  {!!shown&&<IntroPlayer key={shown.role+(shown.all?':all':'')} role={shown.role} all={shown.all} onClose={()=>setShown(null)}/>}
 </>;
}

// The card over the map, as the tips of Tolan and Citi Bike: a still of the clips, one title, one grey line, the dark
// «Смотреть» and the quiet «Позже». After «Позже» it says for a moment where the clips are, then goes.
const thumb=require('../assets/intro/film-poster.jpg');
function IntroOffer({role,onWatch,onLater,onDone}:{role:Role;onWatch:()=>void;onLater:()=>void;onDone:()=>void}){
 const insets=useSafeAreaInsets(),desk=useDesk(),n=firstScenes(role).length,film=ROLE_FILMS[role];
 const shown=useRef(new Animated.Value(0)).current,[later,setLater]=useState(false),calm=useRef(false);
 const move=(to:number,then?:()=>void)=>{if(calm.current){shown.setValue(to);then?.();return;}Animated.timing(shown,{toValue:to,duration:to?320:220,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start(()=>then?.());};
 useEffect(()=>{let on=true;AccessibilityInfo.isReduceMotionEnabled().catch(()=>false).then(v=>{if(!on)return;calm.current=v;move(1);});return()=>{on=false;};},[]);
 useEffect(()=>{if(!later)return;AccessibilityInfo.announceForAccessibility?.(t('Ролики в меню, раздел «Как это работает».'));const timer=setTimeout(()=>move(0,onDone),3500);return()=>clearTimeout(timer);},[later]);
 const watch=()=>{onWatch();onDone();};
 const skip=()=>{onLater();setLater(true);};
 return <Animated.View style={[q.card,desk&&q.cardDesk,/* After «Позже» the hint stays where the card was, under the top plate: the open menu hides it (Q-447, Q-670) and the panel with «Нужны вы» stays clear (Q-671). */{top:insets.top+132},{opacity:shown,transform:[{translateY:shown.interpolate({inputRange:[0,1],outputRange:[-12,0]})}]}]} accessibilityLiveRegion="polite">
  {later?<Pressable accessibilityRole="button" accessibilityLabel={t('Скрыть')} onPress={()=>move(0,onDone)} style={q.laterRow}>
   <Text style={q.laterText}>{t('Ролики в меню, раздел «Как это работает».')}</Text>
  </Pressable>:<>
   <View style={q.top}>
    <Image source={film?.poster??thumb} style={q.thumb} accessibilityIgnoresInvertColors/>
    <View style={q.words}>
     <Text accessibilityRole="header" style={q.title}>{t('Как это работает · {role}',{role:t(introRoleName[role])})}</Text>
     <Text style={q.text}>{film?film.short.length+' · '+t(film.short.note):n+' '+plural(n,['короткий ролик','коротких ролика','коротких роликов'],['short clip','short clips'],'қысқа ролик')+', '+t('около минуты, без звука.')}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Закрыть')} hitSlop={8} onPress={skip} style={q.close}><Text style={q.closeText}>✕</Text></Pressable>
   </View>
   <View style={q.actions}>
    <Pressable accessibilityRole="button" onPress={skip} style={({pressed})=>[q.later,pressed&&{opacity:.6}]}><Text style={q.laterBtn}>{t('Позже')}</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={watch} style={({pressed})=>[q.watch,pressed&&{opacity:.85}]}><View style={q.watchMark}/><Text style={q.watchText}>{t('Смотреть')}</Text></Pressable>
   </View>
  </>}
 </Animated.View>;
}

// The film of a role over the app: the head, the upright film as large as it fits, the player's own controls.
function FilmLayer({role,onClose}:{role:Role;onClose:()=>void}){
 const film=ROLE_FILMS[role]!,insets=useSafeAreaInsets(),desk=useDesk();
 const player=useVideoPlayer(null,p=>{p.loop=false;});
 const [failed,setFailed]=useState(false),[box,setBox]=useState({w:0,h:0});
 useEffect(()=>{if(Platform.OS!=='android')return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>back.remove();},[onClose]);
 useEventListener(player,'statusChange',({status})=>{if(status==='error')setFailed(true);});
 const load=async()=>{setFailed(false);try{await player.replaceAsync({uri:film.short.url,contentType:'hls'});player.play();}catch{setFailed(true);}};
 const frameH=Math.max(0,Math.min(box.h,box.w/FILM_ASPECT)),frameW=frameH*FILM_ASPECT,ready=frameH>0;
 // Once the view is mounted (it waits for the size of the stage): the web player plays only the videos on screen.
 useEffect(()=>{if(ready)void load();},[ready]);
 return <View style={[o.layer,{paddingTop:insets.top+8,paddingBottom:insets.bottom+12}]} accessibilityViewIsModal>
  <View style={[o.column,desk&&o.columnDesk]}>
   <View style={o.head}>
    <Text style={o.kicker} numberOfLines={1}>{t('Как это работает · {role}',{role:t(introRoleName[role])})}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Закрыть')} onPress={onClose} hitSlop={8} style={({pressed})=>[o.close,pressed&&{opacity:.6}]}><Text style={o.closeText}>✕</Text></Pressable>
   </View>
   <View style={o.stage} onLayout={e=>{const {width,height}=e.nativeEvent.layout;setBox({w:width,h:height});}}>
    {frameH>0&&<View style={[o.frame,{width:frameW,height:frameH}]}>
     <VideoView player={player} style={o.video} contentFit="contain" nativeControls allowsPictureInPicture={false} fullscreenOptions={{enable:true,orientation:'portrait'}}/>
    </View>}
   </View>
   {failed&&<Pressable accessibilityRole="button" onPress={()=>void load()} style={o.retry}><Text style={o.retryText}>{t('Ролик не загрузился. Проверьте интернет и нажмите ещё раз.')}</Text></Pressable>}
  </View>
 </View>;
}
// The films are upright 720×1280.
const FILM_ASPECT=9/16;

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

const q=StyleSheet.create({
 card:{position:'absolute',left:12,right:12,zIndex:110,elevation:10,padding:12,gap:12,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.accentLine,backgroundColor:C.surface,shadowColor:C.ink,shadowOffset:{width:0,height:8},shadowOpacity:.16,shadowRadius:24},
 cardDesk:{left:'50%',right:undefined,width:416,marginLeft:-208},
 top:{flexDirection:'row',alignItems:'center',gap:12},
 thumb:{width:44,height:56,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt},
 words:{flex:1,minWidth:0,gap:2},
 title:{...type.label,color:C.ink,fontWeight:'600'},
 text:{...type.caption,color:C.muted},
 close:{width:T.control.compact,height:T.control.compact,alignItems:'center',justifyContent:'center',alignSelf:'flex-start',marginTop:-8,marginRight:-8},closeText:{...type.label,color:C.muted},
 actions:{flexDirection:'row',justifyContent:'flex-end',alignItems:'center',gap:8},
 later:{minHeight:T.control.compact,paddingHorizontal:16,justifyContent:'center'},laterBtn:{...type.label,color:C.ink,fontWeight:'600'},
 watch:{minHeight:T.control.compact,paddingHorizontal:16,borderRadius:T.radius.full,backgroundColor:C.accent,flexDirection:'row',alignItems:'center',gap:8},watchText:{...type.label,color:C.onAccent,fontWeight:'600'},
 watchMark:{width:0,height:0,borderLeftWidth:9,borderTopWidth:6,borderBottomWidth:6,borderLeftColor:C.onAccent,borderTopColor:'transparent',borderBottomColor:'transparent'},
 laterRow:{minHeight:T.control.compact,justifyContent:'center',paddingHorizontal:4},laterText:{...type.label,color:C.ink},
});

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
 retry:{minHeight:T.control.compact,justifyContent:'center'},retryText:{...type.label,color:C.danger,textAlign:'center'},
 title:{...type.subtitle,color:C.ink,fontWeight:'600'},
 text:{...type.body,color:C.inkSoft},
 actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 back:{minHeight:T.control.field,minWidth:88,justifyContent:'center'},backText:{...type.body,color:C.ink,fontWeight:'500'},
 next:{minHeight:T.control.field,paddingHorizontal:32,borderRadius:T.radius.full,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},nextText:{...type.body,color:C.onAccent,fontWeight:'600'},
});
