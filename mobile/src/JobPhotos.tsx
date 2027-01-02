import {t,tIn} from '../../lib/i18n';
import React,{useCallback,useEffect,useState} from 'react';
import {View,Text,TextInput,Pressable,Image,StyleSheet} from 'react-native';
import {request} from './api';
import {pickImages,jpegData} from './ListingMedia';
import {SwipeConfirm} from './SwipeConfirm';
import {SheetPane} from './PopSheet';
import {PhotoSource} from './PhotoSource';
import {PhotoViewer} from './PhotoViewer';
import {T} from './tokens';
import {menuIcons} from './AccountRows';
import {s,C,type} from './styles';
import {DAMAGE_PHOTO_LIMIT} from '../../lib/home-cleaning';
import {kindCategory,roomKinds} from '../../lib/listings';

// Photos of one cleaning (operations/evidence): the performer's «до» and «после» of the report, and the photos of
// damage either side may add. Each photo goes to the server as soon as it is taken, so nothing is lost if the app closes.
type Phase='before'|'after'|'damage';
type Shot={id:string;uri:string};
export const JOB_PHOTO_LIMIT=6;
const button=(title:string,onPress:()=>void,disabled:boolean,secondary=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,p.grow,secondary&&s.secondary,disabled&&s.disabled,pressed&&!disabled&&p.pressed]}><Text style={[s.buttonText,secondary&&s.secondaryText]}>{title}</Text></Pressable>;

// mine: only the photos this person added (true) or only the other side's (false); undefined shows all of the phase.
// readOnly: previews alone, nothing when there are none.
export function JobPhotos({jobId,phase,role,title,mine,readOnly=false,disabled=false,limit=JOB_PHOTO_LIMIT,onCount,cells=false}:{jobId:string;phase:Phase;role:'owner'|'cleaner';title?:string;mine?:boolean;readOnly?:boolean;disabled?:boolean;limit?:number;onCount?:(n:number)=>void;cells?:boolean}){
 const [photos,setPhotos]=useState<Shot[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const fetchPhotos=useCallback(async()=>{
  const list=((await request('/api/operations/evidence/'+jobId,undefined,undefined,undefined,role))?.photos||[]).filter((x:{phase:string;mine:number;mime:string})=>x.phase===phase&&x.mime==='image/jpeg'&&(mine===undefined||!!x.mine===mine));
  return Promise.all(list.map(async(x:{id:string})=>({id:x.id,uri:(await request('/api/operations/evidence/'+x.id+'/photo',undefined,undefined,undefined,role).catch(()=>null))?.data||''})));
 },[jobId,phase,role,mine]);
 const show=useCallback((shown:Shot[])=>{setPhotos(shown);onCount?.(shown.length);},[onCount]);
 useEffect(()=>{let live=true;fetchPhotos().then(shown=>{if(live)show(shown);}).catch(()=>{});return()=>{live=false;};},[fetchPhotos,show]);
 async function add(camera:boolean){setBusy(true);setError('');try{
  const images=await pickImages(camera,camera?1:Math.max(1,limit-photos.length));
  for(const image of images)await request('/api/operations/evidence',{jobId,phase,data:await jpegData(image)},undefined,undefined,role);
  if(images.length)show(await fetchPhotos());
 }catch(e){setError(e instanceof Error&&e.message?e.message:t('Не удалось добавить фото.'));}finally{setBusy(false);}}
 const grid=!!photos.length&&<View style={p.grid}>{photos.map(x=>x.uri?<Image key={x.id} source={{uri:x.uri}} style={readOnly?p.view:p.thumb} alt={title||t('Фото уборки')} accessibilityLabel={title||t('Фото уборки')}/>:<View key={x.id} style={[readOnly?p.view:p.thumb,{backgroundColor:C.surfaceAlt}]}/>)}</View>;
 if(readOnly)return photos.length?<View style={p.block}>{!!title&&<Text style={s.meta}>{title}</Text>}{grid}</View>:null;
 const full=photos.length>=limit,off=busy||disabled||full;
 // D-090 (Q-941, agreed 2026-12-30): a few photos of a problem as cells in one row (Muse): the free ones shoot, the last
 // one takes from the gallery; a filled cell is the photo itself.
 if(cells){const free=Math.max(0,limit-photos.length);return <View style={p.block}>
  {!!title&&<Text style={[s.text,{fontWeight:'600'}]}>{t('{title} · {n} из {limit}',{title,n:photos.length,limit})}</Text>}
  <View style={p.cells}>{photos.map(x=>x.uri?<Image key={x.id} source={{uri:x.uri}} style={p.cell} alt={title||t('Фото уборки')} accessibilityLabel={title||t('Фото уборки')}/>:<View key={x.id} style={[p.cell,{backgroundColor:C.surfaceAlt}]}/>)}
   {Array.from({length:free},(_,i)=>{const gallery=free>1&&i===free-1;const label=gallery?t('Галерея'):t('Снять');return <Pressable key={'free'+i} accessibilityRole="button" accessibilityLabel={gallery?t('Из галереи'):t('Снять фото')} disabled={off} onPress={()=>void add(!gallery)} style={({pressed})=>[p.cell,p.free,(pressed||off)&&{opacity:.6}]}>
    <Image source={menuIcons[gallery?'plus':'camera']} style={p.cellIcon} accessibilityElementsHidden importantForAccessibility="no"/><Text style={s.meta}>{busy?'…':label}</Text></Pressable>;})}</View>
  {/* Codex (PR #436): with one cell left the gallery stays, as a line under the cells. */}
  {free===1&&<Pressable accessibilityRole="button" disabled={off} onPress={()=>void add(false)} hitSlop={8} style={({pressed})=>(pressed||off)&&{opacity:.6}}><Text style={[s.meta,{textDecorationLine:'underline'}]}>{t('Из галереи')}</Text></Pressable>}
  {!!error&&<Text accessibilityRole="alert" style={[s.meta,{color:C.danger}]}>{error}</Text>}
 </View>;}
 return <View style={p.block}>
  {!!title&&<Text style={s.eventTitle}>{title}</Text>}
  {grid}
  <Text style={s.meta}>{busy?t('Сохраняем фото…'):photos.length?t('Добавлено {length} из {limit}.',{length:photos.length,limit}):t('Пока нет фото.')}</Text>
  {!full&&<View style={p.row}>{button(t('Снять фото'),()=>add(true),off)}{button(t('Из галереи'),()=>add(false),off,true)}</View>}
  {!!error&&<Text accessibilityRole="alert" style={[s.meta,{color:C.danger}]}>{error}</Text>}
 </View>;
}

// The report's «до» and «после» side by side (board «Экраны старой версии», 2026-11-26; Thumbtack): two big places,
// a tap opens «Снять фото / Выбрать из галереи», a filled place shows its photos and how many. readOnly is the owner's
// view of the same report: the places without a plus, a tap on a photo opens it over the whole screen.
// only: one of the two places, where the report asks for it (the photos before open the report, those after close it).
// D-046: the places to shoot of a home, by its rooms: «Комната 1–3, Кухня, Санузел, Прихожая», at most JOB_PHOTO_LIMIT.
// A hotel room is a room and its bathroom; a bath, a hall or a box keeps the free tiles (undefined).
// Codex, PR #408: a photo keeps its place in the language of the moment it was taken. A place is the same in every
// language: «Кухня» = «Ас үй» = «Kitchen», so a change of the app language does not make taken places missing.
const PLACE_KEYS:[string,Record<string,number>?][]=[['Номер'],['Санузел'],['Комната'],['Кухня'],['Прихожая'],...[1,2,3].map(n=>['Комната {n}',{n}] as [string,Record<string,number>])];
const LANGS=['ru','kk','en'] as const;
export function samePlace(note:string|undefined,label:string){
 if(!note)return false;if(note===label)return true;
 const key=PLACE_KEYS.find(([k,v])=>LANGS.some(l=>tIn(l,k,v)===label));
 return !!key&&LANGS.some(l=>tIn(l,key[0],key[1])===note);
}
export function photoPlaces(type:string,rooms:number):string[]|undefined{
 if(roomKinds.includes(type))return [t('Номер'),t('Санузел')];
 if(kindCategory(type)!=='stay')return undefined;
 const n=type==='room'||type==='studio'?1:Math.max(1,Math.min(3,Math.round(rooms)||1));
 return [...(n===1?[t('Комната')]:Array.from({length:n},(_,i)=>t('Комната {n}',{n:i+1}))),t('Кухня'),t('Санузел'),t('Прихожая')].slice(0,JOB_PHOTO_LIMIT);
}
export function JobPhotoPair({jobId,role,readOnly=false,disabled=false,limit=JOB_PHOTO_LIMIT,onBefore,onAfter,onAfterMissing,onBeforeMissing,only,tiles=false,places}:{jobId:string;role:'owner'|'cleaner';readOnly?:boolean;disabled?:boolean;limit?:number;onBefore?:(n:number)=>void;onAfter?:(n:number)=>void;onAfterMissing?:(places:string[])=>void;onBeforeMissing?:(places:string[])=>void;only?:'before'|'after';tiles?:boolean;places?:string[]}){
 const [counts,setCounts]=useState({before:-1,after:-1});
 const seen=(phase:'before'|'after',fn?:(n:number)=>void)=>(n:number)=>{setCounts(c=>({...c,[phase]:n}));fn?.(n);};
 const onB=useCallback(seen('before',onBefore),[onBefore]),onA=useCallback(seen('after',onAfter),[onAfter]); // eslint-disable-line react-hooks/exhaustive-deps
 if(readOnly&&counts.before===0&&counts.after===0)return null;
 return <View style={q.pair}>
  {only!=='after'&&<PhotoPlace jobId={jobId} role={role} phase="before" title={t('До уборки')} readOnly={readOnly} disabled={disabled} limit={limit} onCount={onB} onMissing={onBeforeMissing} tiles={tiles} places={places}/>}
  {only!=='before'&&<PhotoPlace jobId={jobId} role={role} phase="after" title={t('После уборки')} readOnly={readOnly} disabled={disabled} limit={limit} onCount={onA} onMissing={onAfterMissing} tiles={tiles} places={places}/>}
 </View>;
}
function PhotoPlace({jobId,role,phase,title,readOnly,disabled,limit,onCount,onMissing,tiles=false,places}:{jobId:string;role:'owner'|'cleaner';phase:'before'|'after';title:string;readOnly:boolean;disabled:boolean;limit:number;onCount:(n:number)=>void;onMissing?:(places:string[])=>void;tiles?:boolean;places?:string[]}){
 const [photos,setPhotos]=useState<(Shot&{note?:string})[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[asking,setAsking]=useState(false),[open,setOpen]=useState(-1);
 const fetchPhotos=useCallback(async()=>{
  const list=((await request('/api/operations/evidence/'+jobId,undefined,undefined,undefined,role))?.photos||[]).filter((x:{phase:string;mime:string})=>x.phase===phase&&x.mime==='image/jpeg');
  return Promise.all(list.map(async(x:{id:string;note?:string})=>({id:x.id,note:x.note||'',uri:(await request('/api/operations/evidence/'+x.id+'/photo',undefined,undefined,undefined,role).catch(()=>null))?.data||''})));
 },[jobId,phase,role]);
 // Q-725: the report waits for a photo «после» of every place; the places still without one go up to it.
 const placeKey=(places||[]).join('|');
 const show=useCallback((shown:(Shot&{note?:string})[])=>{setPhotos(shown);onCount(shown.length);onMissing?.(places?places.filter(label=>!shown.some(x=>samePlace(x.note,label))):[]);},[onCount,onMissing,placeKey]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{let live=true;fetchPhotos().then(shown=>{if(live)show(shown);}).catch(()=>{});return()=>{live=false;};},[fetchPhotos,show]);
 // D-046: each photo remembers its place («Кухня») in its note; the places are filled one after another.
 const placed=places?places.map(label=>({label,photo:photos.find(x=>samePlace(x.note,label))})):[];
 const loose=places?photos.filter(x=>!places.some(label=>samePlace(x.note,label))):photos;
 const nextPlace=placed.find(x=>!x.photo)?.label;
 async function add(camera:boolean,place?:string){setAsking(false);setBusy(true);setError('');try{
  const free=places?placed.filter(x=>!x.photo).map(x=>x.label):[];
  const first=place||free[0];
  const images=await pickImages(camera,camera?1:Math.max(1,Math.min(limit-photos.length,places&&!place?Math.max(1,free.length):limit)));
  for(const [i,image] of images.entries()){const note=place?(i?'':place):free[i]||'';await request('/api/operations/evidence',{jobId,phase,data:await jpegData(image),...(note||first&&!i?{note:note||first}:{})},undefined,undefined,role);}
  if(images.length)show(await fetchPhotos());
 }catch(e){setError(e instanceof Error&&e.message?e.message:t('Не удалось добавить фото.'));}finally{setBusy(false);}}
 // Q-093: a photo of the running report is removed by its ✕ and taken again.
 async function drop(id:string){setBusy(true);setError('');try{await request('/api/operations/evidence/remove',{id},undefined,undefined,role);show(await fetchPhotos());}catch(e){setError(e instanceof Error&&e.message?e.message:t('Не удалось убрать фото.'));}finally{setBusy(false);}}
 const full=photos.length>=limit,off=busy||disabled||full,cover=photos.slice(0,4);
 const mosaic=<View style={q.mosaic}>{cover.map((x,i)=><Pressable key={x.id} accessibilityRole="imagebutton" accessibilityLabel={t('Открыть фото: {title}',{title})} disabled={!readOnly||!x.uri} onPress={()=>setOpen(i)} style={cover.length===1?q.one:cover.length===2?q.half:q.quarter}>{x.uri?<Image source={{uri:x.uri}} style={q.img} alt={title}/>:<View style={[q.img,{backgroundColor:C.line}]}/>}{i===3&&photos.length>4&&<View style={q.more}><Text style={q.moreText}>+{photos.length-4}</Text></View>}</Pressable>)}</View>;
 const body=<>
  {photos.length?mosaic:<View style={q.empty}><View style={q.plus}><Image source={require('../assets/menu/camera.png')} style={q.plusIcon} accessibilityElementsHidden importantForAccessibility="no"/></View></View>}
  <View style={[q.caption,!!photos.length&&q.captionOver]}><Text numberOfLines={1} style={[q.captionText,!!photos.length&&{color:C.onAccent}]}>{busy?t('Сохраняем…'):title}</Text>{!!photos.length&&!busy&&<Text style={q.count}>{photos.length}</Text>}</View>
 </>;
 // D-017: the cleaner's report shows the photos as small tiles with «Камера» and «Галерея» right in the row,
 // not a half-screen frame that opens a second sheet.
 const shot=(x:Shot,label?:string)=><View key={x.id} style={q.placeCell}><View style={[q.tile,q.placeTile]}>{x.uri?<Image source={{uri:x.uri}} style={q.img} alt={label||title}/>:<View style={[q.img,{backgroundColor:C.line}]}/>}
  <Pressable accessibilityRole="button" accessibilityLabel={t('Убрать фото: {v}',{v:label||title})} disabled={busy||disabled} onPress={()=>void drop(x.id)} hitSlop={8} style={q.drop}><Text style={q.dropText}>✕</Text></Pressable></View>
  {!!label&&<Text numberOfLines={1} style={q.placeLabel}>{label} ✓</Text>}</View>;
 // D-064 (Q-810, agreed 2026-12-27): the grid takes the whole width of the sheet, three places in a row (inside the row of
 // JobPhotoPair it used to size to its content and the third column and «Галерея» went past the edge). The next place is
 // framed, the button names it («Снять: Комната 3»), «2 из 6» counts the places done.
 if(tiles&&!readOnly&&places)return <View style={q.whole}>
  <Text style={s.meta}>{phase==='before'?t('По одному фото каждого места — владелец сверит с фото после.'):t('Те же места, что и до уборки.')}{placed.length?' · '+t('{a} из {b}',{a:placed.filter(x=>x.photo).length,b:placed.length}):''}</Text>
  <View style={q.tiles}>
   {placed.map(({label,photo})=>photo?shot(photo,label):<View key={label} style={q.placeCell}><Pressable accessibilityRole="button" accessibilityLabel={t('{v}: снять камерой',{v:label})} disabled={off} onPress={()=>void add(true,label)} style={({pressed})=>[q.tile,q.placeTile,q.tileHint,label===nextPlace&&q.tileNext,(pressed||off)&&{opacity:.6}]}><Image source={require('../assets/menu/camera.png')} style={q.plusIcon} accessibilityElementsHidden importantForAccessibility="no"/></Pressable><Text numberOfLines={1} style={[q.placeLabel,label===nextPlace?{fontWeight:'600'}:{color:C.muted}]}>{label}</Text></View>)}
   {loose.map(x=>shot(x))}
  </View>
  {!full&&<View style={q.placeButtons}>
   <Pressable accessibilityRole="button" accessibilityLabel={nextPlace?t('Снять следующее: {v}',{v:nextPlace}):t('Снять ещё фото')} disabled={off} onPress={()=>void add(true,nextPlace)} style={({pressed})=>[q.placeButton,q.placeMain,{flex:2},(pressed||off)&&{opacity:.6}]}><Image source={require('../assets/menu/camera.png')} style={[q.buttonIcon,{tintColor:C.surface}]} accessibilityElementsHidden importantForAccessibility="no"/><Text numberOfLines={1} style={[q.placeButtonText,{color:C.surface,flexShrink:1}]}>{busy?t('Сохраняем…'):nextPlace?t('Снять: {v}',{v:nextPlace}):t('Снять ещё')}</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={t('{title}: выбрать из галереи',{title})} disabled={off} onPress={()=>void add(false)} style={({pressed})=>[q.placeButton,{flex:1},(pressed||off)&&{opacity:.6}]}><Text style={q.placeButtonText}>{t('Галерея')}</Text></Pressable>
  </View>}
  {!!error&&<Text accessibilityRole="alert" style={[s.meta,{color:C.danger}]}>{error}</Text>}
 </View>;
 if(tiles&&!readOnly)return <View style={{gap:4}}>
  <View style={q.tiles}>
   {photos.map(x=><View key={x.id} style={q.tile}>{x.uri?<Image source={{uri:x.uri}} style={q.img} alt={title}/>:<View style={[q.img,{backgroundColor:C.line}]}/>}<Pressable accessibilityRole="button" accessibilityLabel={t('Убрать фото: {v}',{v:title})} disabled={busy||disabled} onPress={()=>void drop(x.id)} hitSlop={8} style={q.drop}><Text style={q.dropText}>✕</Text></Pressable></View>)}
   {!full&&<>
    <Pressable accessibilityRole="button" accessibilityLabel={t('{title}: снять камерой',{title})} disabled={off} onPress={()=>void add(true)} style={({pressed})=>[q.tile,q.tileAdd,(pressed||off)&&{opacity:.6}]}><Image source={require('../assets/menu/camera.png')} style={q.plusIcon} accessibilityElementsHidden importantForAccessibility="no"/><Text style={q.tileText}>{busy?t('Сохраняем…'):t('Камера')}</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={t('{title}: выбрать из галереи',{title})} disabled={off} onPress={()=>void add(false)} style={({pressed})=>[q.tile,q.tileAdd,(pressed||off)&&{opacity:.6}]}><Text style={q.tilePlus}>＋</Text><Text style={q.tileText}>{t('Галерея')}</Text></Pressable>
   </>}
   {!photos.length&&<View style={[q.tile,q.tileHint]}><Text style={q.tileHintText}>{t('каждая комната')}</Text></View>}
  </View>
  {!!error&&<Text accessibilityRole="alert" style={[s.meta,{color:C.danger}]}>{error}</Text>}
 </View>;
 return <View style={q.place}>
  {readOnly?<View style={q.box}>{body}</View>:<Pressable accessibilityRole="button" accessibilityLabel={photos.length?t('{title}: {n} фото. Добавить ещё',{title,n:photos.length}):t('{title}: добавить фото',{title})} accessibilityState={{disabled:off}} disabled={off} onPress={()=>setAsking(true)} style={({pressed})=>[q.box,!photos.length&&q.boxEmpty,pressed&&{opacity:.8}]}>{body}</Pressable>}
  {!!error&&<Text accessibilityRole="alert" style={[s.meta,{color:C.danger}]}>{error}</Text>}
  {!readOnly&&<PhotoSource visible={asking} title={title} busy={busy} onClose={()=>setAsking(false)} onCamera={()=>void add(true)} onGallery={()=>void add(false)}/>}
  {/* Every photo of the phase opens in the viewer and leafs with «‹ ›», the cover shows only four (+N on the last). */}
  {readOnly&&<PhotoViewer uri={photos[open]?.uri||''} visible={open>=0&&!!photos[open]?.uri} title={t('{title} · {n} из {total}',{title,n:open+1,total:photos.length})} onClose={()=>setOpen(-1)} onPrev={open>0?()=>setOpen(open-1):undefined} onNext={open<photos.length-1?()=>setOpen(open+1):undefined}/>}
 </View>;
}
const q=StyleSheet.create({
 pair:{flexDirection:'row',gap:8},
 tiles:{flexDirection:'row',flexWrap:'wrap',gap:8},tile:{width:76,height:76,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 tileAdd:{borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',gap:4},tileText:{...type.caption,color:C.ink},tilePlus:{fontSize:22,lineHeight:24,color:C.ink},
 whole:{flex:1,minWidth:0,gap:8},tileNext:{borderStyle:'solid',borderWidth:2,borderColor:C.ink},placeMain:{backgroundColor:C.ink,borderColor:C.ink},
 placeCell:{width:'31%',gap:4},placeTile:{width:'100%',height:undefined,aspectRatio:1},placeLabel:{...type.caption,color:C.ink},
 drop:{position:'absolute',top:4,right:4,width:24,height:24,borderRadius:12,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},dropText:{...type.caption,color:C.ink,fontWeight:'600'},
 placeButtons:{flexDirection:'row',gap:8},placeButton:{minHeight:T.control.compact,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:12},
 placeButtonText:{...type.label,color:C.ink,fontWeight:'600'},buttonIcon:{width:18,height:18,tintColor:C.ink},
 tileHint:{borderWidth:1,borderColor:C.line,borderStyle:'dashed',backgroundColor:C.surface,alignItems:'center',justifyContent:'center',padding:4},tileHintText:{...type.caption,color:C.muted,textAlign:'center'},place:{flex:1,gap:4},
 box:{aspectRatio:4/3,borderRadius:T.radius.lg,overflow:'hidden',backgroundColor:C.surfaceAlt},boxEmpty:{borderWidth:1,borderColor:C.lineStrong,borderStyle:'dashed',backgroundColor:C.surface},
 empty:{flex:1,alignItems:'center',justifyContent:'center'},plus:{width:48,height:48,borderRadius:24,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},plusIcon:{width:22,height:22,tintColor:C.ink},
 mosaic:{flex:1,flexDirection:'row',flexWrap:'wrap',gap:2},one:{width:'100%',height:'100%'},half:{flex:1,height:'100%'},quarter:{width:'48.5%',height:'48.5%'},img:{width:'100%',height:'100%'},
 more:{position:'absolute',left:0,right:0,top:0,bottom:0,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(33,32,28,0.55)'},moreText:{...type.subtitle,color:C.onAccent,fontWeight:'600'},
 caption:{position:'absolute',left:0,right:0,bottom:0,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingVertical:8},captionOver:{backgroundColor:'rgba(33,32,28,0.55)'},
 captionText:{flex:1,...type.label,color:C.ink,fontWeight:'600'},count:{minWidth:24,height:24,borderRadius:12,paddingHorizontal:8,overflow:'hidden',backgroundColor:C.surface,color:C.ink,textAlign:'center',...type.caption,lineHeight:24,fontWeight:'600'},
});

// The customer rates the performer after the acceptance: five stars and an optional note.
const words=/* i18n */['Выберите оценку','Плохо','Так себе','Нормально','Хорошо','Отлично'];
export function JobRating({busy,onSubmit}:{busy:boolean;onSubmit:(rating:number,note:string)=>void}){
 const [rating,setRating]=useState(0),[note,setNote]=useState('');
 return <SheetPane style={[s.card,p.block]} footer={<SwipeConfirm label={t('Проведите: отправить оценку')} disabled={busy||!rating} onConfirm={()=>onSubmit(rating,note.trim())}/>}>
  <Text style={s.eventTitle}>{t('Как прошла уборка?')}</Text>
  <View accessibilityRole="radiogroup" accessibilityLabel={t('Оценка исполнителя')} style={p.stars}>
   {[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={t('{n} из 5',{n})} accessibilityState={{checked:rating===n,disabled:busy}} disabled={busy} onPress={()=>setRating(n)} hitSlop={4} style={p.star}><Text style={[p.starText,{color:n<=rating?C.accent:C.lineStrong}]}>★</Text></Pressable>)}
  </View>
  <Text style={s.meta}>{t('{word}. Оценку увидят другие владельцы.',{word:t(words[rating])})}</Text>
  <TextInput accessibilityLabel={t('Отзыв для исполнителя')} placeholder={t('Что понравилось или что улучшить (необязательно)')} placeholderTextColor={C.muted} value={note} onChangeText={setNote} maxLength={1000} multiline style={s.field} editable={!busy}/>
 </SheetPane>;
}

// A complaint about damage: photos first (they are the proof), then what happened in a line.
export function DamageClaim({jobId,busy,onSubmit}:{jobId:string;busy:boolean;onSubmit:(text:string)=>void}){
 const [count,setCount]=useState(0),[text,setText]=useState('');
 return <SheetPane style={[s.card,p.block]} footer={<SwipeConfirm label={t('Проведите: отправить жалобу')} disabled={busy||!count||!text.trim()} onConfirm={()=>onSubmit(text.trim())}/>}>
  <JobPhotos jobId={jobId} phase="damage" role="owner" mine title={t('Фото повреждения')} limit={DAMAGE_PHOTO_LIMIT} disabled={busy} onCount={setCount}/>
  <TextInput accessibilityLabel={t('Что повреждено')} placeholder={t('Что повреждено и где')} placeholderTextColor={C.muted} value={text} onChangeText={setText} maxLength={1500} multiline style={s.field} editable={!busy}/>
  <Text style={s.meta}>{t('Жалобу и фото увидит исполнитель. Если не договоритесь, подключится администратор сервиса.')}</Text>
 </SheetPane>;
}

const p=StyleSheet.create({
 cells:{flexDirection:'row',gap:8},cell:{flex:1,height:96,borderRadius:T.radius.md},free:{borderWidth:1,borderStyle:'dashed',borderColor:C.lineStrong,alignItems:'center',justifyContent:'center',gap:8},cellIcon:{width:22,height:22,tintColor:C.ink},
 block:{gap:8},row:{flexDirection:'row',gap:8},grow:{flex:1},pressed:{opacity:.85},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},thumb:{width:72,height:72,borderRadius:12},view:{width:104,height:104,borderRadius:12},
 stars:{flexDirection:'row',gap:4},star:{padding:4},starText:{fontSize:36,lineHeight:40},
});
