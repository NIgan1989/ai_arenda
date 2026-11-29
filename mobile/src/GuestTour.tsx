import {t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,Modal,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {C,type} from './styles';
import {T} from './tokens';

// «Как забронировать» (the tester's note of 2026-11-29: «как у Claude, при входе короткое видео, как пользоваться»):
// four short scenes, once on this phone, the first time the guest's map opens. Each scene plays by itself like a
// story (a line fills on top), «Далее» moves on, «Пропустить» closes it. With «reduce motion» nothing moves.
const KEY='aiqonaq-guest-tour-v1',SCENE_MS=5000;
const browserStore=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
async function seen(){try{return (Platform.OS==='web'?browserStore()?.getItem(KEY):await SecureStore.getItemAsync(KEY))==='1';}catch{return true;}}
async function remember(){try{if(Platform.OS==='web')browserStore()?.setItem(KEY,'1');else await SecureStore.setItemAsync(KEY,'1');}catch{/* Not kept: it may show once more. */}}

type Scene={title:string;text:string;chips:string[];lit:number};
const scenes=():Scene[]=>[
 {title:t('Выберите на карте'),text:t('Цены стоят прямо на карте. Листайте карточки внизу — карта покажет, где это жильё.'),chips:[t('9 500 ₸'),t('13 000 ₸'),t('19 000 ₸')],lit:1},
 {title:t('Отправьте заявку'),text:t('Владелец ответит в течение 15 минут. Пока он не подтвердил, платить ничего не нужно.'),chips:[t('Заявка'),t('до 15 мин'),t('✓ Подтверждена')],lit:2},
 {title:t('Адрес и инструкция'),text:t('После подтверждения в карточке брони появятся адрес и маршрут. Инструкция по заселению придёт за час до заезда.'),chips:[t('Адрес'),t('Маршрут'),t('Инструкция')],lit:0},
 {title:t('Оплата и ключи'),text:t('Платите владельцу напрямую, только по реквизитам из карточки брони, обычно при заселении. Войдите по инструкции и нажмите «Я заселился».'),chips:[t('Я оплатил'),t('Ключи'),t('Я заселился')],lit:2},
];

export function GuestTour(){
 const [open,setOpen]=useState(false),[at,setAt]=useState(0),[still,setStill]=useState(false);
 const fill=useRef(new Animated.Value(0)).current,enter=useRef(new Animated.Value(0)).current;
 const list=scenes(),scene=list[at];
 useEffect(()=>{let on=true;void seen().then(done=>{if(on&&!done)setOpen(true);});AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(on)setStill(v);}).catch(()=>{});return()=>{on=false;};},[]);
 const close=()=>{setOpen(false);void remember();};
 const next=()=>{if(at<list.length-1)setAt(at+1);else close();};
 useEffect(()=>{
  if(!open)return;
  fill.setValue(0);enter.setValue(still?1:0);
  if(!still)Animated.timing(enter,{toValue:1,duration:T.motion.slow,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
  if(still)return;
  const run=Animated.timing(fill,{toValue:1,duration:SCENE_MS,easing:Easing.linear,useNativeDriver:false});
  run.start(({finished})=>{if(finished)setAt(n=>n<list.length-1?n+1:n);});
  return()=>run.stop();
 },[open,at,still]);
 if(!open)return null;
 const last=at===list.length-1;
 return <Modal visible transparent animationType="fade" onRequestClose={close}><View style={g.backdrop}><View accessibilityViewIsModal style={g.card}>
  <View style={g.bars}>{list.map((_,i)=><View key={i} style={g.bar}>{i<at?<View style={[g.barFill,{width:'100%'}]}/>:i===at?<Animated.View style={[g.barFill,{width:still?'100%':fill.interpolate({inputRange:[0,1],outputRange:['0%','100%']})}]}/>:null}</View>)}</View>
  <Text style={g.kicker}>{t('Как забронировать · {n} из {total}',{n:at+1,total:list.length})}</Text>
  <Animated.View key={at} style={{opacity:enter,transform:[{translateY:enter.interpolate({inputRange:[0,1],outputRange:[12,0]})}]}}>
   <View style={g.stage}>{scene.chips.map((chip,i)=><Chip key={chip} text={chip} lit={i===scene.lit} delay={still?0:200+i*350} still={still}/>)}</View>
   <Text accessibilityRole="header" style={g.title}>{scene.title}</Text>
   <Text style={g.text}>{scene.text}</Text>
  </Animated.View>
  <View style={g.actions}><Pressable accessibilityRole="button" onPress={close} hitSlop={8} style={({pressed})=>[g.skip,pressed&&{opacity:.6}]}><Text style={g.skipText}>{t('Пропустить')}</Text></Pressable><Pressable accessibilityRole="button" onPress={next} style={({pressed})=>[g.next,pressed&&{opacity:.85}]}><Text style={g.nextText}>{last?t('Понятно'):t('Далее')}</Text></Pressable></View>
 </View></View></Modal>;
}

// One step of a scene: it comes in after the one before it; the step the scene is about is dark and pulses once.
function Chip({text,lit,delay,still}:{text:string;lit:boolean;delay:number;still:boolean}){
 const a=useRef(new Animated.Value(still?1:0)).current;
 useEffect(()=>{if(still)return;const run=Animated.sequence([Animated.delay(delay),Animated.spring(a,{toValue:1,friction:6,tension:90,useNativeDriver:true})]);run.start();return()=>run.stop();},[]);
 return <Animated.View style={[g.chip,lit&&g.chipLit,{opacity:a,transform:[{scale:a.interpolate({inputRange:[0,1],outputRange:[.7,lit?1.04:1]})}]}]}><Text style={[g.chipText,lit&&g.chipTextLit]}>{text}</Text></Animated.View>;
}

const g=StyleSheet.create({
 backdrop:{flex:1,backgroundColor:C.scrim,justifyContent:'flex-end',padding:16},
 card:{borderRadius:T.radius.xl,backgroundColor:C.surface,padding:20,paddingTop:14,gap:12,marginBottom:12},
 bars:{flexDirection:'row',gap:4},bar:{flex:1,height:3,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},barFill:{height:3,backgroundColor:C.ink},
 kicker:{...type.caption,color:C.muted,fontWeight:'600'},
 stage:{minHeight:96,borderRadius:T.radius.lg,backgroundColor:C.surfaceAlt,flexDirection:'row',flexWrap:'wrap',alignItems:'center',alignContent:'center',justifyContent:'center',gap:6,padding:12,marginBottom:12},
 chip:{paddingHorizontal:10,minHeight:32,borderRadius:T.radius.full,backgroundColor:C.surface,borderWidth:1,borderColor:C.line,justifyContent:'center'},
 chipLit:{backgroundColor:C.accent,borderColor:C.accent},
 chipText:{...type.label,color:C.ink,fontWeight:'600'},chipTextLit:{color:C.onAccent},
 title:{...type.subtitle,color:C.ink,fontWeight:'600'},
 text:{...type.body,color:C.inkSoft,marginTop:4},
 actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:4},
 skip:{minHeight:T.control.touch,justifyContent:'center',paddingHorizontal:4},skipText:{...type.body,color:C.muted,fontWeight:'500'},
 next:{minHeight:48,paddingHorizontal:28,borderRadius:T.radius.full,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},nextText:{...type.body,color:C.onAccent,fontWeight:'600'},
});
