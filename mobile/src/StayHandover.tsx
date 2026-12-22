import {t} from '../../lib/i18n';
import React,{useCallback,useEffect,useState} from 'react';
import {View,Text,TextInput,Pressable,Image,StyleSheet,Platform} from 'react-native';
import {menuIcons} from './AccountRows';
import {PopRow,PopSheet} from './PopSheet';
import {Thinking} from './Thinking';
import {request} from './api';
import {pickImages,jpegData} from './ListingMedia';
import {s,C} from './styles';
import {stayWords} from '../../lib/stay-words';
import {HANDOVER_ISSUES,STAY_PHOTO_LIMIT,handoverIssueText,type Handover} from '../../lib/stay-handover-text';

type Phase='checkin'|'handover';
const button=(title:string,onPress:()=>void,disabled:boolean,secondary=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,secondary&&s.secondary,disabled&&s.disabled,pressed&&!disabled&&h.pressed]}><Text style={[s.buttonText,secondary&&s.secondaryText]}>{title}</Text></Pressable>;

// Small previews of the photos of one stay and one phase, then «Снять фото» and «Из галереи».
// Each photo goes to the server as soon as it is taken (operations/stay-photo), so nothing is lost if the app closes.
// readOnly: only the previews, nothing when there are none (a finished stay, the other side's photos).
export function StayPhotos({bookingId,phase,role,disabled=false,readOnly=false,onCount}:{bookingId:string;phase:Phase;role:'guest'|'owner';disabled?:boolean;readOnly?:boolean;onCount?:(n:number)=>void}){
 const [photos,setPhotos]=useState<{id:string;uri:string}[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ask,setAsk]=useState(false);
 const fetchPhotos=useCallback(async()=>{
  const list=((await request('/api/operations/stay-photos/'+bookingId,undefined,undefined,undefined,role))?.photos||[]).filter((p:{phase:string})=>p.phase===phase);
  return Promise.all(list.map(async(p:{id:string})=>({id:p.id,uri:(await request('/api/operations/stay-photos/'+p.id+'/photo',undefined,undefined,undefined,role).catch(()=>null))?.data||''})));
 },[bookingId,phase,role]);
 const show=useCallback((shown:{id:string;uri:string}[])=>{setPhotos(shown);onCount?.(shown.length);},[onCount]);
 useEffect(()=>{let live=true;fetchPhotos().then(shown=>{if(live)show(shown);}).catch(()=>{});return()=>{live=false;};},[fetchPhotos,show]);
 async function add(camera:boolean){setBusy(true);setError('');try{
  const images=await pickImages(camera,camera?1:Math.max(1,STAY_PHOTO_LIMIT-photos.length));
  for(const image of images)await request('/api/operations/stay-photo',{bookingId,data:await jpegData(image)},undefined,undefined,role);
  if(images.length)show(await fetchPhotos());
 }catch(e){setError(e instanceof Error&&e.message?e.message:t('Не удалось добавить фото.'));}finally{setBusy(false);}}
 const full=photos.length>=STAY_PHOTO_LIMIT,off=busy||disabled||full;
 if(readOnly)return photos.length?<View style={h.grid}>{photos.map(p=>p.uri?<Image key={p.id} source={{uri:p.uri}} style={h.view} alt={t('Фото жилья')} accessibilityLabel={t('Фото жилья')}/>:<View key={p.id} style={[h.view,{backgroundColor:C.surfaceAlt}]}/>)}</View>:null;
 // As Turo's car photos: the shots in a row and one «+» tile after them; the tile asks «Снять фото» or «Из галереи».
 return <View style={{gap:8}}>
  <View style={h.grid}>{photos.map(p=>p.uri?<Image key={p.id} source={{uri:p.uri}} style={h.thumb} alt={t('Фото жилья')} accessibilityLabel={t('Фото жилья')}/>:<View key={p.id} style={[h.thumb,{backgroundColor:C.surfaceAlt}]}/>)}
   {!full&&<Pressable accessibilityRole="button" accessibilityLabel={photos.length?t('Добавить ещё фото'):t('Добавить фото')} accessibilityState={{disabled:off,busy}} disabled={off} onPress={()=>setAsk(true)} style={({pressed})=>[h.thumb,h.add,(pressed||off)&&h.pressed]}>{busy?<Thinking size="sm"/>:<><Image source={menuIcons.camera} style={h.addIcon}/><Text style={h.addText}>{photos.length?t('Ещё'):t('Добавить')}</Text></>}</Pressable>}
  </View>
  <Text style={s.meta}>{busy?t('Сохраняем фото…'):photos.length?t('Добавлено {length} из {STAY_PHOTO_LIMIT}.',{length:photos.length,STAY_PHOTO_LIMIT}):t('Пока нет фото.')}</Text>
  {!!error&&<Text accessibilityRole="alert" style={[s.meta,{color:C.danger}]}>{error}</Text>}
  <PopSheet visible={ask} title={t('Добавить фото')} onClose={()=>setAsk(false)}>
   <PopRow icon="camera" title={t('Снять фото')} onPress={()=>{setAsk(false);setTimeout(()=>void add(true),Platform.OS==='ios'?450:0);}}/>
   <PopRow icon="file" title={t('Из галереи')} last onPress={()=>{setAsk(false);setTimeout(()=>void add(false),Platform.OS==='ios'?450:0);}}/>
  </PopSheet>
 </View>;
}

// The guest, right after moving in: a few photos protect the deposit from damage that was already there.
export function CheckinPhotos({bookingId,count,venue=false}:{bookingId:string;count:number;venue?:boolean}){
 return <View style={[s.card,{gap:8}]}>
  <Text style={s.eventTitle}>{count?(venue?t('Фото в начале'):t('Фото при заселении')):venue?t('Сфотографируйте помещение'):t('Сфотографируйте жильё')}</Text>
  {!count&&<Text style={s.meta}>{venue?t('3–5 снимков: что уже сломано, на вас не запишут. Видите только вы и владелец.'):t('3–5 снимков комнат: что уже сломано, на вас не запишут. Видите только вы и владелец.')}</Text>}
  <StayPhotos bookingId={bookingId} phase="checkin" role="guest"/>
 </View>;
}

// The owner after checkout: «Всё хорошо» in one tap, or what was wrong with photos.
// The executor's photos taken before cleaning are counted in by themselves; damage they photographed opens the issues at once.
// Q-319: what the cleaner said about this home after the stay (their appeal or the remark in the report) is read here,
// where the deposit is decided; damage they named opens the issues the same way as their photos of it.
export const DAMAGE_WORDS=/полом|слома|сломан|разбит|трещин|ущерб|поврежд|течёт|течет|протека|пятн|порва|прожж|пропал/i;
export function StayHandover({bookingId,kind,cleanerPhotos,cleanerDamage,cleanerNote='',checkinPhotos,busy,onSubmit}:{bookingId:string;kind?:string;cleanerPhotos:number;cleanerDamage:number;cleanerNote?:string;checkinPhotos:number;busy:boolean;onSubmit:(body:{verdict:'ok'|'issues';issues?:string[];note?:string})=>void}){
 const damaged=cleanerDamage>0||DAMAGE_WORDS.test(cleanerNote);
 const [issuesOpen,setIssuesOpen]=useState(damaged),[picked,setPicked]=useState<string[]>(damaged?['damage']:[]),[note,setNote]=useState(''),[photos,setPhotos]=useState(0);
 const flip=(code:string)=>setPicked(list=>list.includes(code)?list.filter(c=>c!==code):[...list,code]);
 const ready=picked.length>0&&(!!note.trim()||photos>0||cleanerPhotos>0),w=stayWords(kind),venue=w!==stayWords();
 return <View style={[s.card,{gap:12}]}>
  <Text style={s.eventTitle}>{venue?(w===stayWords('banya')?t('Как гости оставили баню?'):w===stayWords('banquet')?t('Как гости оставили зал?'):t('Как гости оставили место?')):t('Как гость оставил жильё?')}</Text>
  {checkinPhotos>0&&<StayPhotos bookingId={bookingId} phase="checkin" role="owner" readOnly/>}
  {!!cleanerNote&&<View style={h.said}><Text style={[s.meta,{fontWeight:'600',color:damaged?C.danger:C.ink}]}>{t('Исполнитель сообщил')}</Text><Text style={s.text}>{cleanerNote.split('\n')[0].slice(0,300)}</Text></View>}
  <Text style={s.meta}>{[cleanerPhotos?t('Фото исполнителя до уборки: {cleanerPhotos}, приложатся сами',{cleanerPhotos}):'',cleanerDamage?t('исполнитель снял повреждения'):'',checkinPhotos?(venue?t('гость снял помещение в начале: '):t('гость снял жильё при заселении: '))+checkinPhotos:''].filter(Boolean).join(' · ')||(venue?t('Не отметите за двое суток, бронь засчитается без замечаний.'):t('Не отметите за двое суток — проживание засчитается без замечаний.'))}</Text>
  {!issuesOpen&&<View style={{gap:8}}>{button(t('Всё хорошо'),()=>onSubmit({verdict:'ok'}),busy)}{button(t('Есть замечания'),()=>setIssuesOpen(true),busy,true)}</View>}
  {issuesOpen&&<>
   <Text style={s.text}>{t('Что было не так?')}</Text>
   <View accessibilityRole="list" style={h.chips}>{Object.keys(HANDOVER_ISSUES).map(code=>{const on=picked.includes(code);return <Pressable key={code} accessibilityRole="checkbox" accessibilityState={{checked:on,disabled:busy}} disabled={busy} onPress={()=>flip(code)} style={[s.chip,h.chip,on&&h.chipOn]}><Text style={[s.chipText,on&&h.chipTextOn]}>{handoverIssueText(code,venue)}</Text></Pressable>;})}</View>
   <TextInput accessibilityLabel={t('Пояснение для гостя')} placeholder={t('Коротко, что именно (необязательно, если есть фото)')} placeholderTextColor={C.muted} value={note} onChangeText={setNote} maxLength={500} multiline style={s.input} editable={!busy}/>
   <StayPhotos bookingId={bookingId} phase="handover" role="owner" disabled={busy} onCount={setPhotos}/>
   <Text style={s.meta}>{t('Гость увидит замечания и фото и сможет ответить через «Есть проблема». Другим владельцам они пока не видны.')}</Text>
   {button(t('Отправить замечания'),()=>onSubmit({verdict:'issues',issues:picked,note:note.trim()}),busy||!ready)}
   {button(t('Назад'),()=>{setIssuesOpen(false);setPicked([]);},busy,true)}
  </>}
 </View>;
}

// After the stay both sides see the photos of both moments: how the guest found the home and what the owner noted.
export function StayEvidence({bookingId,kind,role,checkin,handover}:{bookingId:string;kind?:string;role:'guest'|'owner';checkin:boolean;handover:boolean}){
 return <View style={{gap:8}}>
  {checkin&&<><Text style={s.meta}>{role==='guest'?(stayWords(kind)===stayWords()?t('Ваши фото при заселении'):t('Ваши фото в начале')):stayWords(kind)===stayWords()?t('Гость при заселении'):t('Гость в начале')}</Text><StayPhotos bookingId={bookingId} phase="checkin" role={role} readOnly/></>}
  {handover&&<><Text style={s.meta}>{t('Владелец {afterLeave}',{afterLeave:stayWords(kind).afterLeave})}</Text><StayPhotos bookingId={bookingId} phase="handover" role={role} readOnly/></>}
 </View>;
}

// One line about a finished handover: the owner reads it about the guest, the guest about themselves.
export function handoverLine(h:Handover|null|undefined,silent:boolean,guest=false,kind?:string){
 const w=stayWords(kind),venue=w!==stayWords(),head=guest?t('Владелец {afterLeave}',{afterLeave:w.afterLeave}):venue?t('После гостей'):t('Жильё после гостя');
 if(!h)return silent?t('{head}: без замечаний.',{head}):'';
 if(h.verdict==='ok')return t('{head}: всё хорошо.',{head});
 // «…порча. «Разбит плафон». Не согласны…»: the person's own full stop is not doubled after the quote (Q-114).
 const what=h.issues.map(code=>handoverIssueText(code,venue)).join(', ').toLowerCase()+(h.note?'. «'+h.note.replace(/\.+$/,'')+'»':'')+'.';
 return guest?t('Владелец отметил {afterLeave}: {what} Не согласны — «Есть проблема» в «Ещё».',{afterLeave:w.afterLeave,what}):head+': '+what;
}

const h=StyleSheet.create({
 said:{gap:2,padding:12,borderRadius:12,backgroundColor:C.surfaceAlt},
 row:{flexDirection:'row',gap:8},grow:{flex:1},pressed:{opacity:.85},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},thumb:{width:72,height:72,borderRadius:12},
 add:{borderWidth:1,borderStyle:'dashed',borderColor:C.lineStrong,alignItems:'center',justifyContent:'center',gap:2},addIcon:{width:20,height:20,tintColor:C.ink},addText:{fontSize:12,lineHeight:16,color:C.ink,fontWeight:'600'},view:{width:104,height:104,borderRadius:12},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8},chip:{minHeight:40,paddingVertical:8,paddingHorizontal:12},
 chipOn:{backgroundColor:C.accent,borderColor:C.accent},chipTextOn:{color:C.onAccent},
});
