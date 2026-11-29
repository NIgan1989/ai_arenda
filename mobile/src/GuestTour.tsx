import {t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,Modal,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {C,type} from './styles';
import {T} from './tokens';
import {STILL_AT,TourStage} from './TourStage';

// «Как забронировать» (the tester's note of 2026-11-29: «как у Claude, при входе короткое видео, как пользоваться»):
// four short scenes, once on this phone, the first time the guest's map opens. Each scene plays like a short video of
// the app itself (TourStage.tsx: a finger goes through the real steps) while a line fills on top; «Далее» moves on,
// «Пропустить» closes it. With «reduce motion» nothing moves and each scene shows its clearest frame.
const KEY='aiqonaq-guest-tour-v1',SCENE_MS=7000;
const browserStore=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
async function seen(){try{return (Platform.OS==='web'?browserStore()?.getItem(KEY):await SecureStore.getItemAsync(KEY))==='1';}catch{return true;}}
async function remember(){try{if(Platform.OS==='web')browserStore()?.setItem(KEY,'1');else await SecureStore.setItemAsync(KEY,'1');}catch{/* Not kept: it may show once more. */}}

type Scene={title:string;text:string};
const scenes=():Scene[]=>[
 {title:t('Выберите жильё на карте'),text:t('Цены указаны прямо на карте. Листайте карточки, и карта покажет, где находится жильё.')},
 {title:t('Отправьте заявку'),text:t('Владелец отвечает в течение 15 минут. До подтверждения оплата не требуется.')},
 {title:t('Получите адрес и доступ'),text:t('После подтверждения в брони появятся адрес и маршрут. Инструкция по доступу придёт за час до заезда.')},
 {title:t('Оплатите и заселитесь'),text:t('Оплата владельцу только по реквизитам из брони. На месте проведите «Я заселился».')},
];

export function GuestTour(){
 const [open,setOpen]=useState(false),[at,setAt]=useState(0),[still,setStill]=useState(false);
 const fill=useRef(new Animated.Value(0)).current,enter=useRef(new Animated.Value(0)).current,play=useRef(new Animated.Value(0)).current;
 const list=scenes(),scene=list[at];
 useEffect(()=>{let on=true;void seen().then(done=>{if(on&&!done)setOpen(true);});AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(on)setStill(v);}).catch(()=>{});return()=>{on=false;};},[]);
 const close=()=>{setOpen(false);void remember();};
 const next=()=>{if(at<list.length-1)setAt(at+1);else close();};
 useEffect(()=>{
  if(!open)return;
  fill.setValue(0);enter.setValue(still?1:0);play.setValue(still?STILL_AT[at]??1:0);
  if(!still)Animated.timing(enter,{toValue:1,duration:T.motion.slow,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
  if(still)return;
  // The bar on top (layout, JS driver) and the imitation of the app (native driver) run side by side over the scene.
  const scene=Animated.timing(play,{toValue:1,duration:SCENE_MS,easing:Easing.linear,useNativeDriver:true});
  const run=Animated.timing(fill,{toValue:1,duration:SCENE_MS,easing:Easing.linear,useNativeDriver:false});
  scene.start();run.start(({finished})=>{if(finished)setAt(n=>n<list.length-1?n+1:n);});
  return()=>{run.stop();scene.stop();};
 },[open,at,still]);
 if(!open)return null;
 const last=at===list.length-1;
 return <Modal visible transparent animationType="fade" onRequestClose={close}><View style={g.backdrop}><View accessibilityViewIsModal style={g.card}>
  <View style={g.bars}>{list.map((_,i)=><View key={i} style={g.bar}>{i<at?<View style={[g.barFill,{width:'100%'}]}/>:i===at?<Animated.View style={[g.barFill,{width:still?'100%':fill.interpolate({inputRange:[0,1],outputRange:['0%','100%']})}]}/>:null}</View>)}</View>
  <Text style={g.kicker}>{t('Как забронировать · {n} из {total}',{n:at+1,total:list.length})}</Text>
  <TourStage scene={at} play={play}/>
  <Animated.View key={at} style={{opacity:enter,transform:[{translateY:enter.interpolate({inputRange:[0,1],outputRange:[12,0]})}]}}>
   <Text accessibilityRole="header" style={g.title}>{scene.title}</Text>
   <Text style={g.text}>{scene.text}</Text>
  </Animated.View>
  <View style={g.actions}><Pressable accessibilityRole="button" onPress={close} hitSlop={8} style={({pressed})=>[g.skip,pressed&&{opacity:.6}]}><Text style={g.skipText}>{t('Пропустить')}</Text></Pressable><Pressable accessibilityRole="button" onPress={next} style={({pressed})=>[g.next,pressed&&{opacity:.85}]}><Text style={g.nextText}>{last?t('Понятно'):t('Далее')}</Text></Pressable></View>
 </View></View></Modal>;
}

const g=StyleSheet.create({
 backdrop:{flex:1,backgroundColor:C.scrim,justifyContent:'flex-end',padding:16},
 card:{borderRadius:T.radius.xl,backgroundColor:C.surface,padding:20,paddingTop:12,gap:12,marginBottom:12},
 bars:{flexDirection:'row',gap:4},bar:{flex:1,height:3,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},barFill:{height:3,backgroundColor:C.ink},
 kicker:{...type.caption,color:C.muted,fontWeight:'600'},
 title:{...type.subtitle,color:C.ink,fontWeight:'600'},
 text:{...type.body,color:C.inkSoft,marginTop:4},
 actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:4},
 skip:{minHeight:T.control.touch,justifyContent:'center',paddingHorizontal:4},skipText:{...type.body,color:C.muted,fontWeight:'500'},
 next:{minHeight:48,paddingHorizontal:28,borderRadius:T.radius.full,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},nextText:{...type.body,color:C.onAccent,fontWeight:'600'},
});
