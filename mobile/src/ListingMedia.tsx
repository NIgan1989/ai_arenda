import {t} from '../../lib/i18n';
import {avatarInitials} from '../../lib/avatar';
import React,{useEffect,useState} from 'react';
import {Image,View,Text,Pressable,StyleSheet} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import {request,ApiError} from './api';
import {C,s} from './styles';
// Photos already fetched, so a card, its page and the full screen viewer share one download. Kept small: a few dozen.
const shown=new Map<string,string>(),coming=new Map<string,Promise<string>>();
let publicFirst=false;
// The guest and the visitor see others' homes: their photos are asked at the public address first (Q-017).
export function preferPublicMedia(on:boolean){publicFirst=on;}
export function loadMedia(id:string,avatar=false):Promise<string>{
 const ready=shown.get(id);if(ready)return Promise.resolve(ready);
 const wait=coming.get(id);if(wait)return wait;
 // Audit 2026-12-06 (15): the photos of others' homes are refused at /api/media (401/403) and then come from the public
 // address. Once that happened, other photos are asked there first, and the private address is the way back: one
 // refusal a session instead of one for every photo.
 const own=()=>request('/api/media/'+id),open=()=>request('/api/public/media/'+id),refused=(error:unknown)=>error instanceof ApiError&&[401,403,404].includes(error.status);
 const p=(!avatar&&publicFirst?open().catch(error=>{if(!refused(error))throw error;return own();})
  :own().catch(error=>{if(avatar||!(error instanceof ApiError)||![401,403].includes(error.status))throw error;return open().then(r=>{publicFirst=true;return r;});}))
  .then(r=>{const data=String(r.data||'');if(!data)throw Error('empty');if(shown.size>=40)shown.delete(shown.keys().next().value!);shown.set(id,data);return data;})
  .finally(()=>coming.delete(id));
 coming.set(id,p);return p;
}
export function useMedia(id?:string|null){
 const [loaded,setLoaded]=useState<{id:string;uri:string;failed?:boolean}|null>(()=>id&&shown.get(id)?{id,uri:shown.get(id)!}:null);
 useEffect(()=>{if(!id)return;let live=true;loadMedia(id).then(uri=>{if(live)setLoaded({id,uri});},()=>{if(live)setLoaded({id,uri:'',failed:true});});return()=>{live=false;};},[id]);
 return loaded&&loaded.id===id?loaded:null;
}
// name: an avatar without a photo shows the person's initials, as on the site (lib/avatar.ts); solid paints them on the role's colour.
export function Photo({id,avatar=false,alt,size=48,fill=false,name,solid}:{id?:string|null;avatar?:boolean;alt:string;size?:number;fill?:boolean;name?:string;solid?:string}){
 // Without signing in (the map without login) a published home's photo comes from the public address.
 // The loaded picture is kept with its id, so a new id shows the placeholder at once and the effect never sets state while it runs.
 const [loaded,setLoaded]=useState<{id:string;uri:string}|null>(()=>id&&shown.get(id)?{id,uri:shown.get(id)!}:null),uri=loaded&&loaded.id===id?loaded.uri:'';
 useEffect(()=>{if(!id)return;let live=true;loadMedia(id,avatar).then(data=>{if(live)setLoaded({id,uri:data});}).catch(()=>{});return()=>{live=false;};},[id,avatar]);
 const avatarSize={width:size,height:size,borderRadius:size/2};
 return uri?<Image source={{uri}} accessibilityLabel={alt} style={avatar?[m.avatar,avatarSize]:fill?m.fill:m.photo} resizeMode="cover" onError={()=>setLoaded(null)}/>:<View accessibilityRole="image" accessibilityLabel={alt} style={avatar?[m.avatarPlaceholder,avatarSize,!!(name?.trim()&&solid)&&{backgroundColor:solid}]:fill?[m.placeholder,m.fill]:m.placeholder}>{avatar?(name?.trim()?<Text style={{fontSize:Math.round(size*.36),lineHeight:Math.round(size*.44),fontWeight:'600',color:solid?C.onAccent:C.inkSoft}}>{avatarInitials(name)}</Text>:<Image source={require('../assets/navigation/account.png')} style={{width:26,height:26,tintColor:C.accent}}/>):<Image source={require('../assets/navigation/properties.png')} style={{width:28,height:28,tintColor:C.accent}}/>}</View>;
}
// Picks photos from the library (several at once when limit>1) or takes one with the camera; empty when cancelled.
// selfie: the front camera (a selfie with the ID in the hand); noGallery: the camera is the only way (documents).
export async function pickImages(camera=false,limit=1,{selfie=false,noGallery=false}:{selfie?:boolean;noGallery?:boolean}={}):Promise<ImagePicker.ImagePickerAsset[]>{
 if(camera){const permission=await ImagePicker.requestCameraPermissionsAsync();if(!permission.granted)throw Error(noGallery?t('Разрешите доступ к камере в настройках телефона: документ снимается только камерой приложения.'):t('Доступ к камере не разрешён. Можно выбрать готовое фото.'));}
 const result=camera?await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:1,exif:false,...(selfie?{cameraType:ImagePicker.CameraType.front}:{})}):await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:1,exif:false,allowsMultipleSelection:limit>1,selectionLimit:Math.max(1,limit),orderedSelection:true});
 return result.canceled?[]:result.assets.slice(0,Math.max(1,limit));
}
// Shrinks one picked photo and saves it; returns the stored photo id.
export async function uploadImage(image:ImagePicker.ImagePickerAsset,kind:'property'|'avatar'):Promise<string>{
 return (await request('/api/media',{kind,data:await jpegData(image,kind)})).id;
}
// Shrinks one picked photo to a JPEG data URL the server accepts (lib/listings.ts jpegInput).
export async function jpegData(image:ImagePicker.ImagePickerAsset,kind:'property'|'avatar'='property'):Promise<string>{
 const limit=kind==='avatar'?105000:475000,sides=kind==='avatar'?[512,400,320]:[1600,1280,1024,800,640];let data='';
 // Large phone shots: if the best quality is still too heavy, try a smaller side before giving up.
 for(const side of sides){const context=ImageManipulator.manipulate(image.uri);
  if(image.width>side||image.height>side)context.resize(image.width>=image.height?{width:side}:{height:side});
  const resized=await context.renderAsync();
  for(const compress of [.82,.7,.56,.42]){const r=await resized.saveAsync({format:SaveFormat.JPEG,compress,base64:true});data='data:image/jpeg;base64,'+r.base64;if(data.length<limit)break;}
  if(data.length<limit)break;}
 if(data.length>=limit)throw new Error(t('Не удалось подготовить фото. Снимите ещё раз или выберите другой снимок.'));
 return data;
}
export function PhotoUpload({kind,onAdd,disabled=false,onBusy}:{onBusy?:(v:boolean)=>void;kind:'property'|'avatar';onAdd:(id:string)=>void;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function pick(camera=false){setBusy(true);onBusy?.(true);setError('');try{
  const [image]=await pickImages(camera,1);if(!image)return;onAdd(await uploadImage(image,kind));
 }catch(e:any){setError(e.message||t('Не удалось загрузить фото.'));}finally{setBusy(false);onBusy?.(false);}}
 return <View><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={()=>pick(false)} style={[s.button,s.secondary,(busy||disabled)&&s.disabled]}><Text style={[s.buttonText,s.secondaryText]}>{busy?t('Загружаем…'):kind==='avatar'?t('Загрузить фото профиля'):t('Добавить фотографию')}</Text></Pressable><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={()=>pick(true)} style={[s.button,s.secondary,(busy||disabled)&&s.disabled]}><Text style={[s.buttonText,s.secondaryText]}>{t('Снять фото камерой')}</Text></Pressable>{!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}</View>;
}
export const m=StyleSheet.create({photo:{width:'100%',aspectRatio:1.5,borderRadius:16},fill:{width:'100%',height:'100%',aspectRatio:undefined,borderRadius:0},placeholder:{width:'100%',aspectRatio:1.5,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center',gap:12,borderRadius:16},avatar:{width:48,height:48,borderRadius:24},avatarPlaceholder:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:C.surfaceAlt},heading:{flexDirection:'row',alignItems:'center',gap:12},badge:{borderRadius:8,paddingHorizontal:8,paddingVertical:4,alignSelf:'flex-start',fontSize:12,lineHeight:16,color:C.ink,backgroundColor:C.surfaceAlt,overflow:'hidden'},good:{backgroundColor:C.successSoft,color:C.success},warning:{backgroundColor:C.warningSoft,color:C.warning},danger:{backgroundColor:C.dangerSoft,color:C.danger},divider:{height:1,backgroundColor:C.line,marginVertical:16},wrap:{flexDirection:'row',flexWrap:'wrap',gap:8},photoActions:{flexDirection:'row',gap:8,justifyContent:'space-between'},group:{gap:8,marginVertical:12}});
