import React,{useCallback,useEffect,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {t} from '../../lib/i18n';
import {pickImages,jpegData} from './ListingMedia';
import {request} from './api';
import {h} from './SheetParts';
import {Btn} from './AccountRows';
import {C,type} from './styles';
import {T} from './tokens';

// «Удостоверение личности» (lib/identity-docs.ts): every participant attaches a photo of the ID card once.
// Optional for every role: a person at the platform compares it with the profile, then the photo is deleted, and the
// others see «Личность подтверждена» instead of «Личность не подтверждена».
// Three photos, each taken with the app's camera only (2026-12-01, the administrator once got a card with hieroglyphs
// and a boot): the front, the back, and a selfie with the ID in the hand, so the administrator sees it is the person's own.
type Side='front'|'back'|'selfie';
type Doc={id:string;uri:string;checked_at:number|null;side?:Side|''};
const STEPS:{side:Side;title:string;hint:string}[]=[
 {side:'front',title:'Лицевая сторона',hint:'Положите удостоверение на стол, чтобы в кадр попал весь документ без бликов.'},
 {side:'back',title:'Обратная сторона',hint:'Так же целиком, текст должен читаться.'},
 {side:'selfie',title:'Селфи с удостоверением',hint:'Держите удостоверение рядом с лицом, фото в документе к камере.'},
];

export function IdentityDocs({role}:{role:'guest'|'owner'|'cleaner'}){
 const [docs,setDocs]=useState<Doc[]>([]),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[said,setSaid]=useState<{text:string;error:boolean}|null>(null);
 const fetchDocs=useCallback(async()=>{
  const v=await request('/api/operations/identity',undefined,undefined,undefined,role);
  return {checked:!!v?.checked,docs:await Promise.all((v?.docs||[]).filter((d:Doc)=>!d.checked_at).map(async(d:Doc)=>({...d,uri:(await request('/api/operations/identity/'+d.id+'/photo',undefined,undefined,undefined,role).catch(()=>null))?.data||''}))) as Doc[]};
 },[role]);
 const load=async()=>{const v=await fetchDocs();setChecked(v.checked);setDocs(v.docs);};
 useEffect(()=>{let live=true;fetchDocs().then(v=>{if(live){setChecked(v.checked);setDocs(v.docs);}}).catch(()=>{});return()=>{live=false;};},[fetchDocs]);
 async function add(side:Side){setBusy(true);setSaid(null);try{
  const images=await pickImages(true,1,{selfie:side==='selfie',noGallery:true});
  for(const image of images){const v=await request('/api/operations/identity/save',{data:await jpegData(image),side,source:'camera'},undefined,undefined,role);setSaid({text:v.message,error:false});}
  if(images.length)await load();
 }catch(e){setSaid({text:e instanceof Error&&e.message?e.message:t('Не удалось приложить фото.'),error:true});}finally{setBusy(false);}}
 async function remove(id:string){setBusy(true);setSaid(null);try{
  const v=await request('/api/operations/identity/remove',{id},undefined,undefined,role);setSaid({text:v.message,error:false});await load();
 }catch(e){setSaid({text:e instanceof Error&&e.message?e.message:t('Не удалось убрать фото.'),error:true});}finally{setBusy(false);}}
 const placed:Partial<Record<Side,Doc>>={};
 for(const d of docs)if(d.side)placed[d.side]=d;
 for(const d of docs)if(!d.side){const free=STEPS.find(x=>x.side!=='selfie'&&!placed[x.side]);if(free)placed[free.side]=d;}
 const all=STEPS.every(x=>!!placed[x.side]);
 const why=role==='guest'?t('По желанию. После проверки владельцы видят «Личность подтверждена» и охотнее принимают заявку.'):role==='owner'?t('По желанию. После проверки гости видят «Личность подтверждена» и больше доверяют жилью.'):t('По желанию. После проверки владельцы видят «Личность подтверждена» и охотнее выбирают исполнителя.');
 return <View style={u.card}>
  <Text accessibilityRole="header" style={u.title}>{t('Удостоверение личности')}</Text>
  {/* Whether the identity is confirmed is the line above this card in the profile (AccountControl.tsx). */}
  <Text style={h.note}>{checked?t('Личность подтверждена администратором. Фото удалено после проверки.'):docs.length?(placed.selfie?t('Фото увидит только администратор, после проверки они удалятся.'):t('Осталось сфотографировать по шагам ниже. Администратор сверит фото с профилем, затем они удалятся.')):why}</Text>
  {/* One line per photo: taken (with «Убрать»), or the next one to take with the camera. Old photos without a side
      fill the front and the back. */}
  {!checked&&STEPS.map((step,i)=>{const d=placed[step.side],next=!d&&STEPS.find(x=>!placed[x.side])?.side===step.side;
   return <View key={step.side} style={u.step}>
    {d?.uri?<Image source={{uri:d.uri}} style={u.thumb} alt={t(step.title)}/>:<View style={[u.thumb,u.empty]}><Text style={u.num}>{i+1}</Text></View>}
    <View style={{flex:1,gap:4}}>
     <Text style={u.stepTitle}>{t(step.title)}</Text>
     {d?<Pressable accessibilityRole="button" accessibilityLabel={t('Убрать фото: {v}',{v:t(step.title)})} disabled={busy} hitSlop={8} onPress={()=>void remove(d.id)}><Text style={u.remove}>{t('Убрать и снять заново')}</Text></Pressable>
      :<><Text style={h.note}>{t(step.hint)}</Text>{next&&<Btn title={busy?t('Прикладываем…'):step.side==='selfie'?t('Сделать селфи'):t('Сфотографировать')} disabled={busy} onPress={()=>void add(step.side)}/>}</>}
    </View>
   </View>;})}
  {/* Q-854: with every photo taken the line above says it once; the answer of the upload and «Только камерой» are for
      while photos are still to take. */}
  {!!said&&(said.error||!all)&&<Text accessibilityLiveRegion="polite" style={said.error?h.error:h.note}>{said.text}</Text>}
  {!checked&&!all&&<Text style={u.privacy}>{t('Только камерой приложения. Фото видит только администратор сервиса')}</Text>}
 </View>;
}

const R=T.radius;
const u=StyleSheet.create({
 card:{gap:8,padding:16,marginTop:8,borderRadius:R.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 title:{...type.label,color:C.ink,fontWeight:'600'},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},
 thumb:{width:96,height:64,borderRadius:R.md},
 empty:{backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
 num:{...type.label,color:C.muted},
 step:{flexDirection:'row',gap:12,alignItems:'flex-start',paddingVertical:4},
 stepTitle:{...type.label,color:C.ink,fontWeight:'600'},
 remove:{...type.caption,color:C.danger},
 privacy:{...type.caption,color:C.muted},
});
