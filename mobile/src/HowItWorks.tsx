import {plural,t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {useEventListener} from 'expo';
import {useVideoPlayer,VideoView} from 'expo-video';
import {API_URL} from './api';
import {Group,Row} from './AccountRows';
import {INTRO,introRoleName} from './intro-scenes';
import {showRoleIntro,useOnIntroOpen} from './RoleIntro';
import {C,type} from './styles';
import {T} from './tokens';
import type {Role} from './model';

// The menu page «Как это работает» (the owner's ask of 2026-11-29): the film «Как работает AiQonaq» on top, then the
// short clips of each role (RoleIntro.tsx), the person's own role first. The film is 4:49 with music and no voice,
// 20 MB: too large for the app, so it streams from our site in six-second parts (public/video/how-it-works/, HLS),
// which plays on the iPhone and on Android without the server having to answer byte ranges. Nothing is loaded
// until «Смотреть»; the player's own controls then give the pause, the time and the full screen.
export const FILM_URL=API_URL+'/video/how-it-works/index.m3u8';
const poster=require('../assets/intro/film-poster.jpg');
const ROLES:Role[]=['guest','owner','cleaner'];

export function HowItWorks({role}:{role:Role}){
 return <View style={f.page}>
  <Film/>
  <Group title={t('Короткие ролики')}>{[role,...ROLES.filter(r=>r!==role)].map(r=>{const n=INTRO[r].length;return <Row key={r} icon="play" title={t(introRoleName[r])} value={n+' '+plural(n,['ролик','ролика','роликов'],['clip','clips'],'ролик')} onPress={()=>showRoleIntro(r)}/>;})}</Group>
 </View>;
}

function Film(){
 const player=useVideoPlayer(null,p=>{p.loop=false;});
 const [started,setStarted]=useState(false),[failed,setFailed]=useState(false);
 useEventListener(player,'statusChange',({status})=>{if(status==='error'){setFailed(true);setStarted(false);}});
 useOnIntroOpen(()=>player.pause());
 const watch=async()=>{
  setFailed(false);setStarted(true);
  try{await player.replaceAsync({uri:FILM_URL,contentType:'hls'});player.play();}catch{setFailed(true);setStarted(false);}
 };
 return <View style={f.card}>
  <View style={f.screen}>
   <VideoView player={player} style={f.video} contentFit="contain" nativeControls={started} allowsPictureInPicture={false} fullscreenOptions={{enable:true,orientation:'landscape'}}/>
   {!started&&<Pressable accessibilityRole="button" accessibilityLabel={t('Смотреть ролик «Как работает AiQonaq»')} onPress={()=>void watch()} style={({pressed})=>[f.cover,pressed&&{opacity:.9}]}>
    <Image source={poster} style={f.poster} resizeMode="cover" accessibilityIgnoresInvertColors/>
    <View style={f.play}><View style={f.playMark}/></View>
   </Pressable>}
  </View>
  <View style={f.words}>
   <Text accessibilityRole="header" style={f.title}>{t('Как работает AiQonaq')}</Text>
   <Text style={failed?f.error:f.note}>{failed?t('Ролик не загрузился. Проверьте интернет и нажмите ещё раз.'):t('4:49 · бронь от поиска до расчёта глазами гостя, владельца и исполнителя')}</Text>
  </View>
 </View>;
}

const f=StyleSheet.create({
 page:{gap:16,paddingTop:8},
 card:{borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,overflow:'hidden'},
 screen:{width:'100%',aspectRatio:16/9,backgroundColor:C.ink},
 video:{width:'100%',height:'100%'},
 cover:{position:'absolute',top:0,right:0,bottom:0,left:0,alignItems:'center',justifyContent:'center'},
 poster:{position:'absolute',top:0,right:0,bottom:0,left:0,width:'100%',height:'100%'},
 play:{width:T.control.primary,height:T.control.primary,borderRadius:T.radius.full,backgroundColor:C.scrim,alignItems:'center',justifyContent:'center',paddingLeft:4},
 playMark:{width:0,height:0,borderLeftWidth:18,borderTopWidth:11,borderBottomWidth:11,borderLeftColor:C.surface,borderTopColor:'transparent',borderBottomColor:'transparent'},
 words:{padding:16,gap:4},
 title:{...type.body,color:C.ink,fontWeight:'600'},
 note:{...type.label,color:C.muted},
 error:{...type.label,color:C.danger},
});
