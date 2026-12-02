import {plural,t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useEventListener} from 'expo';
import {useVideoPlayer,VideoView} from 'expo-video';
import {API_URL} from './api';
import {Group,Row} from './AccountRows';
import {INTRO,introRoleName} from './intro-scenes';
import {ROLE_FILMS} from './role-films';
import {showRoleIntro,useOnIntroOpen} from './RoleIntro';
import {C,type} from './styles';
import {T} from './tokens';
import type {Role} from './model';

// The menu page «Как это работает» (the owner's ask of 2026-11-29): the film «Как работает AiQonaq» on top, then the
// short clips of each role (RoleIntro.tsx), the person's own role first. The film is 4:49 with music and no voice,
// 21 MB: too large for the app, so it streams from our site in six-second parts (HLS), which plays on the iPhone
// and on Android without the server having to answer byte ranges. It is the upright cut (720×1280, the owner's
// «подготовь вертикальную версию»): on a phone the screen of the app is read without turning it. The first,
// landscape cut stays at public/video/how-it-works/ for the builds made before this one.
// Below it the film of each role that has one (role-films.ts, the person's own role first), the same card; the roles
// still without a film keep their short clips.
// Nothing is loaded until «Смотреть»: the card is one row with a small poster. Then it opens to the film's own
// shape, and the player's own controls give the pause, the time and the full screen.
export const FILM_URL=API_URL+'/video/how-it-works-vertical/index.m3u8';
const poster=require('../assets/intro/film-poster.jpg');
const FILM_ASPECT=9/16;
const ROLES:Role[]=['guest','owner','cleaner'];

export function HowItWorks({role}:{role:Role}){
 // The person's own role first: its short film, then the detailed one. The common film and the other roles are folded
 // under one row (guest audit 2026-12-02: seven films in a row, the person's own was not first).
 const others=ROLES.filter(r=>r!==role),[more,setMore]=useState(false),own=ROLE_FILMS[role];
 const films=(r:Role)=>{const film=ROLE_FILMS[r];return film?[<Film key={r+':short'} url={film.short.url} poster={film.poster} title={t('Как это работает · {role}',{role:t(introRoleName[r])})} note={film.short.length+' · '+t(film.short.note)}/>,<Film key={r} url={film.url} poster={film.poster} title={t('Подробно · {role}',{role:t(introRoleName[r])})} note={film.length+' · '+t(film.note)}/>]:[<Group key={r} title={t('Короткие ролики')}><Row icon="play" title={t(introRoleName[r])} value={INTRO[r].length+' '+plural(INTRO[r].length,['ролик','ролика','роликов'],['clip','clips'],'ролик')} onPress={()=>showRoleIntro(r)}/></Group>];};
 return <View style={f.page}>
  {films(role)}
  {!own&&<Film url={FILM_URL} poster={poster} title={t('Как работает AiQonaq')} note={t('4:49 · бронь от поиска до расчёта глазами гостя, владельца и исполнителя')}/>}
  <Group><Row icon="play" open={more} title={more?t('Скрыть другие роли'):t('Другие роли и общий фильм')} onPress={()=>setMore(v=>!v)}/></Group>
  {more&&<>{!!own&&<Film url={FILM_URL} poster={poster} title={t('Как работает AiQonaq')} note={t('4:49 · бронь от поиска до расчёта глазами гостя, владельца и исполнителя')}/>}{others.flatMap(films)}</>}
 </View>;
}

function Film({url,poster:still,title,note}:{url:string;poster:number;title:string;note:string}){
 const player=useVideoPlayer(null,p=>{p.loop=false;});
 const [started,setStarted]=useState(false),[failed,setFailed]=useState(false),[width,setWidth]=useState(0);
 const {height:windowHeight}=useWindowDimensions();
 // Open: as tall as the film at the card's width, but no taller than the room under the head of the page.
 const openHeight=Math.round(Math.min(width/FILM_ASPECT,Math.max(240,windowHeight-220)));
 useEventListener(player,'statusChange',({status})=>{if(status==='error'){setFailed(true);setStarted(false);}});
 useOnIntroOpen(()=>player.pause());
 const stopMe=useRef(()=>{try{player.pause();}catch{/* released */}}).current;
 // One film plays at a time: when one starts, by the poster or by the player's own button, the others on the page stop.
 useEventListener(player,'playingChange',({isPlaying})=>{if(isPlaying)opened.forEach(stop=>stop!==stopMe&&stop());});
 const watch=async()=>{
  setFailed(false);setStarted(true);
  try{await player.replaceAsync({uri:url,contentType:'hls'});player.play();}catch{setFailed(true);setStarted(false);}
 };
 useEffect(()=>{opened.add(stopMe);return()=>{opened.delete(stopMe);};},[]);
 return <View style={[f.card,!started&&f.closed]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
  <View style={started?[f.screen,{height:openHeight}]:f.thumb}>
   <VideoView player={player} style={f.video} contentFit="contain" nativeControls={started} allowsPictureInPicture={false} fullscreenOptions={{enable:true,orientation:'portrait'}}/>
   {!started&&<Image source={still} style={f.poster} resizeMode="cover" accessibilityIgnoresInvertColors/>}
   {!started&&<View style={f.playWrap}><View style={f.play}><View style={f.playMark}/></View></View>}
  </View>
  <View style={started?f.words:f.wordsClosed}>
   <Text accessibilityRole="header" style={f.title}>{title}</Text>
   <Text style={failed?f.error:f.note}>{failed?t('Ролик не загрузился. Проверьте интернет и нажмите ещё раз.'):note}</Text>
  </View>
  {!started&&<Pressable accessibilityRole="button" accessibilityLabel={t('Смотреть ролик «{title}»',{title})} onPress={()=>void watch()} style={({pressed})=>[f.tap,pressed&&f.tapPressed]}/>}
 </View>;
}
const opened=new Set<()=>void>();

const f=StyleSheet.create({
 page:{gap:16,paddingTop:8},
 card:{borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,overflow:'hidden'},
 closed:{flexDirection:'row',alignItems:'center',gap:12,padding:12},
 thumb:{width:72,height:128,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt,overflow:'hidden'},
 // The film's own ground is light: beside it the card shows, not black bars.
 screen:{width:'100%',backgroundColor:C.surface},
 video:{width:'100%',height:'100%'},
 poster:{position:'absolute',top:0,right:0,bottom:0,left:0,width:'100%',height:'100%'},
 playWrap:{position:'absolute',top:0,right:0,bottom:0,left:0,alignItems:'center',justifyContent:'center'},
 play:{width:T.control.compact,height:T.control.compact,borderRadius:T.radius.full,backgroundColor:C.scrim,alignItems:'center',justifyContent:'center',paddingLeft:2},
 playMark:{width:0,height:0,borderLeftWidth:12,borderTopWidth:8,borderBottomWidth:8,borderLeftColor:C.surface,borderTopColor:'transparent',borderBottomColor:'transparent'},
 words:{padding:16,gap:4},
 wordsClosed:{flex:1,gap:4},
 title:{...type.body,color:C.ink,fontWeight:'600'},
 note:{...type.label,color:C.muted},
 error:{...type.label,color:C.danger},
 tap:{position:'absolute',top:0,right:0,bottom:0,left:0},
 tapPressed:{backgroundColor:C.ink,opacity:.06},
});
