import {t} from '../../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,Text,Image,Pressable,ScrollView,StyleSheet,useWindowDimensions} from 'react-native';
import {request} from '../api';
import {a} from '../AccountRows';
import {C,type} from '../styles';
import {T} from '../tokens';
import {Check,type Row} from './kit';

// The place itself, as the guest will see it (audit 2026-12-02: the administrator approved by the number of photos
// alone): the photos to swipe through, a tap opens one large; the price in the words of its kind; the text; and for a
// hidden place what still keeps it off the map. Loaded from /api/admin/property, the photos one by one.
export function usePlace(id?:string){
 const [v,setV]=useState<Row|null>(null),[error,setError]=useState('');
 useEffect(()=>{if(!id)return;let live=true;request('/api/admin/property?id='+encodeURIComponent(id)).then(r=>{if(live)setV(r);},e=>{if(live)setError(e instanceof Error?e.message:t('Не получилось.'));});return()=>{live=false;};},[id]);
 return {place:v,error};
}

function One({propertyId,id,size,onOpen}:{propertyId:string;id:string;size:{width:number;height:number};onOpen:(uri:string)=>void}){
 const [uri,setUri]=useState('');
 useEffect(()=>{let live=true;request('/api/admin/property/photo?'+new URLSearchParams({propertyId,id}).toString()).then(r=>{if(live)setUri(String(r?.data||''));},()=>undefined);return()=>{live=false;};},[propertyId,id]);
 return uri?<Pressable accessibilityRole="imagebutton" accessibilityLabel={t('Открыть фото крупно')} onPress={()=>onOpen(uri)}><Image source={{uri}} style={[p.photo,size]} resizeMode="cover" alt={t('Фото объекта')}/></Pressable>:<View style={[p.photo,size]}/>;
}

export function PlaceView({place:v,error,compact=false}:{place:Row|null;error?:string;compact?:boolean}){
 const {width}=useWindowDimensions(),[big,setBig]=useState(''),[more,setMore]=useState(false);
 // D-009: in a review the photos are a strip of small tiles with empty places up to three, the text one row that opens.
 if(compact&&v){const photos:string[]=v.photos||[],text=String(v.description||'').trim(),tile={width:64,height:64};
  return <View style={p.box}>
   <Text style={p.group}>{t('ПРОВЕРИТЬ')}</Text>
   {/* Every photo stays reachable: the strip scrolls (a listing has up to 8 photos, Codex PR #389). */}<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={p.strip}>{photos.map(id=><One key={id} propertyId={v.id} id={id} size={tile} onOpen={setBig}/>)}{Array.from({length:Math.max(0,3-photos.length)},(_,i)=><View key={'e'+i} style={[p.empty,tile]}/>)}</ScrollView>
   {photos.length>0&&<Text style={a.note}>{t('Фото: {n} · нажмите, чтобы открыть крупно',{n:photos.length})}</Text>}
   {!!big&&<Pressable accessibilityRole="imagebutton" accessibilityLabel={t('Свернуть фото')} onPress={()=>setBig('')}><Image source={{uri:big}} style={p.big} resizeMode="contain" alt={t('Фото объекта')}/></Pressable>}
   {!!v.address&&<Text style={p.text}>{v.address}</Text>}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:more}} disabled={!text} onPress={()=>setMore(m=>!m)} style={({pressed})=>[p.row,pressed&&{opacity:.6}]}><View style={{flex:1,gap:2}}><Text style={p.rowTitle}>{t('Описание')}</Text><Text style={a.note} numberOfLines={more?undefined:1}>{text||t('Описания нет')}</Text></View>{!!text&&<Text style={p.chev}>{more?'⌃':'›'}</Text>}</Pressable>
  </View>;}
 if(!v)return error?<Text style={[a.note,{marginBottom:8}]}>{error}</Text>:<View style={[p.photo,{height:180,marginBottom:8}]}/>;
 const photos:string[]=v.photos||[],w=Math.min(width-48,420),size={width:photos.length>1?w*.86:w,height:Math.round(w*.62)};
 const text=String(v.description||'').trim(),long=text.length>220;
 return <View style={p.box}>
  {photos.length?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}} style={{marginHorizontal:-16}} snapToInterval={size.width+8} decelerationRate="fast"><View style={{width:8}}/>{photos.map(id=><One key={id} propertyId={v.id} id={id} size={size} onOpen={setBig}/>)}<View style={{width:8}}/></ScrollView>:<Text style={a.note}>{t('Фото нет')}</Text>}
  {!!photos.length&&<Text style={a.note}>{t('Фото: {n} · нажмите, чтобы открыть крупно',{n:photos.length})}</Text>}
  {!!big&&<Pressable accessibilityRole="imagebutton" accessibilityLabel={t('Свернуть фото')} onPress={()=>setBig('')}><Image source={{uri:big}} style={p.big} resizeMode="contain" alt={t('Фото объекта')}/></Pressable>}
  {!!v.address&&<Text style={p.text}>{v.address}</Text>}
  {text?<Pressable accessibilityRole="button" disabled={!long} onPress={()=>setMore(m=>!m)}><Text style={p.text} numberOfLines={long&&!more?5:undefined}>{text}</Text>{long&&<Text style={p.more}>{more?t('Свернуть'):t('Весь текст')}</Text>}</Pressable>:<Text style={a.note}>{t('Описания нет')}</Text>}
 </View>;
}

/** What keeps a hidden place off the map (lib/show-waiting.ts), or that the owner switched the showing off. */
export function Blocking({place:v,count=false}:{place:Row|null;count?:boolean}){
 if(!v||v.published)return null;
 const missing:string[]=v.missing||[];
 return <View style={p.box}>
  <Text style={count?p.group:p.head}>{count&&missing.length?t('МЕШАЕТ ПОКАЗУ · {n}',{n:missing.length}):t('Что мешает показу')}</Text>
  {missing.length?missing.map(m=><Check key={m} ok={false} text={t('Владельцу: {v}',{v:m})}/>):<Check ok={false} text={v.review_status==='rejected'?t('Снято с проверки или с показа. Одобрите, чтобы вернуть на карту.'):v.review_status==='approved'?t('Всё заполнено: владелец сам выключил показ'):t('Ждёт одобрения')}/>}
 </View>;
}

const p=StyleSheet.create({
 box:{gap:8,marginBottom:8},
 photo:{borderRadius:T.radius.md,backgroundColor:C.surfaceAlt},
 big:{width:'100%',height:420,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt},
 text:{...type.body,color:C.ink},more:{...type.label,color:C.ink,fontWeight:'600',marginTop:4},
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:8},strip:{flexDirection:'row',gap:8},empty:{borderRadius:T.radius.md,borderWidth:1,borderStyle:'dashed',borderColor:C.lineStrong},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,borderBottomWidth:1,borderBottomColor:C.line},rowTitle:{...type.body,color:C.ink},chev:{...type.body,color:C.muted},
 head:{...type.label,color:C.ink,fontWeight:'600',marginTop:4},
});
