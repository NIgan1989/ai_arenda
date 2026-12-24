import {t as tr,tc} from '../../lib/i18n';
import React,{useState} from 'react';
import {Image,View,Text,ScrollView,Pressable,StyleSheet,LayoutAnimation,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {Photo} from './ListingMedia';

import {menuIcons} from './AccountRows';
import {PhotoTap} from './PhotoGallery';
import type {Row} from './model';
import {cleaningTime,jobPlace} from '../../lib/job-place';
const R=T.radius;

// The place to clean, as on the site (components/job-place.tsx): photos to swipe, the kind of housing, the area of
// the city with the address hidden until the assignment, its size and what to clean.
// compact: one row for a list of jobs, with the first photo and the short line.
// fold: the place in a job's card, high under its title: one row, and a tap opens the photos and all its details below it.
export function JobPlace({job,compact=false,fold=false,onRoute}:{job:Row;compact?:boolean;fold?:boolean;onRoute?:()=>void}){
 const v=jobPlace(job),alt=tr('Фото жилья: {v}',{v:job.title||v.kind}),[width,setWidth]=useState(0),[page,setPage]=useState(0),[open,setOpen]=useState(false);
 const row=(chevron:boolean)=><>
  <View style={p.thumb}><Photo id={v.photos[0]} fill alt={alt}/>{v.photos.length>1&&<Text style={p.thumbCount}>{v.photos.length}</Text>}</View>
  <View style={p.rowText}><Text numberOfLines={1} style={p.rowTitle}>{v.summary}</Text>{!!(v.address||v.street||v.where)&&<Text numberOfLines={v.address?3:1} style={p.rowNote}>{v.address||v.street||v.where}</Text>}{!!v.tasks.length&&!open&&<Text numberOfLines={1} style={p.rowNote}>{v.tasks.join(' · ')}</Text>}</View>
  {chevron&&<Text style={[p.chevron,open&&p.chevronUp]}>⌄</Text>}
 </>;
 if(compact)return <View style={p.row}>{row(false)}</View>;
 const shown=v.photos.slice(0,8),onScroll=(e:NativeSyntheticEvent<NativeScrollEvent>)=>{if(width)setPage(Math.round(e.nativeEvent.contentOffset.x/width));};
 const head=fold?<Pressable accessibilityRole="button" accessibilityLabel={tr('Жильё для уборки')+': '+v.summary} accessibilityHint={open?undefined:tr('Открыть подробности')} accessibilityState={{expanded:open}} onPress={()=>{LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);setOpen(x=>!x);}} style={({pressed})=>[p.row,p.foldRow,pressed&&p.pressed]}>{row(true)}</Pressable>:null;
 // D-016: in a job's card no frame in a frame and no half-screen tile: a strip of photos, then the address with «Маршрут»,
 // the size and the time as rows with line icons, and the lists of what to do and what is there.
 if(fold){
  // Q-647: after the report the list is what was done, not an empty to-do list.
  const done=['submitted','completed'].includes(String(job.status||''));
  const more=v.photos.length-3,span=Number(job.end)>Number(job.start)?clockOf(Number(job.start))+' — '+clockOf(Number(job.end)):'';
  const icon=(name:keyof typeof menuIcons)=><Image source={menuIcons[name]} style={p.lineIcon} accessibilityElementsHidden importantForAccessibility="no"/>;
  const rest=[v.facts.find(f=>f.id==='beds'),v.facts.find(f=>f.id==='bath')].filter(Boolean).map(f=>f!.value+' '+f!.label).join(' · ');
  // D-045: the time and the pay large on top, then the stages «Назначены → Выезд гостя → Уборка → Отчёт»: the cleaner
  // sees where the cleaning is and what comes next. The time is not repeated in a row below.
  const fee=Number(job.fee)||0;
  return <View style={p.flat}>
   {(!!span||fee>0)&&<View accessible accessibilityLabel={[span,fee>0?money(fee):''].filter(Boolean).join(', ')} style={p.head}><Text style={p.headText}>{[span.replace(' — ','–'),fee>0?money(fee):''].filter(Boolean).join(' · ')}</Text>{v.minutes>0&&<Text style={p.rowNote}>{tr('≈ {v} работы',{v:cleaningTime(v.minutes)})}</Text>}</View>}
   <JobStages job={job}/>
   {v.photos.length>0&&<View style={p.strip}>{v.photos.slice(0,3).map((id,i)=><PhotoTap key={id} ids={v.photos} index={i} title={job.title||v.kind} style={[p.stripTile,i===0&&p.stripBig]}><Photo id={id} fill alt={tr('Фото жилья: {v}, {n} из {length}',{v:job.title||v.kind,n:i+1,length:v.photos.length})}/>{i===2&&more>0&&<View style={p.stripMore}><Text style={p.stripMoreText}>+{more}</Text></View>}</PhotoTap>)}</View>}
   <View style={p.line}>{icon('pin')}<View style={p.rowText}><Text numberOfLines={2} style={p.lineTitle}>{v.address||v.street||v.where||tr('Район не указан')}</Text><Text numberOfLines={2} style={p.rowNote}>{[v.floor,v.address||v.street?v.where:'',!v.exact?(v.street?tr('Квартира и контакт откроются после назначения'):tr('Точный адрес откроется после назначения')):''].filter(Boolean).join(' · ')}</Text></View>
    {!!onRoute&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Маршрут')} onPress={onRoute} hitSlop={6} style={({pressed})=>[p.route,pressed&&p.pressed]}><Text style={p.routeText}>{tr('Маршрут')}</Text></Pressable>}</View>
   {!!v.summary&&<View style={p.line}>{icon('properties')}<View style={p.rowText}><Text style={p.lineTitle}>{v.summary}</Text>{!!rest&&<Text style={p.rowNote}>{rest}</Text>}</View></View>}
   {!span&&v.minutes>0&&<View style={p.line}>{icon('clock')}<View style={p.rowText}><Text style={p.lineTitle}>{tr('{v} работы',{v:cleaningTime(v.minutes)})}</Text></View></View>}
   {v.tasks.length>0&&<><Text style={p.group}>{done?tr('СДЕЛАНО'):tr('ЧТО СДЕЛАТЬ')}</Text>{v.tasks.map(x=><View key={x} style={p.todo}><View style={[p.ring,done&&p.ringDone]}>{done&&<Text style={p.tick}>✓</Text>}</View><Text style={p.taskText}>{x}</Text></View>)}</>}
   {v.kit.length>0&&<><Text style={p.group}>{tr('ЕСТЬ НА МЕСТЕ')}</Text><View style={p.kit}>{v.kit.map(k=><Text key={k} style={p.chip}>{k}</Text>)}</View></>}
  </View>;
 }
 return <View style={p.card} accessibilityLabel={fold?undefined:tr('Жильё для уборки')}>{head}
  {/* Without photos there is no empty half-screen: the kind of housing opens the first line instead (concept, Wolt). */}
  {shown.length>0&&<View style={p.gallery} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
   {width?<ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} onScroll={onScroll} scrollEventThrottle={64}>
     {shown.map((id,i)=><PhotoTap key={id} ids={shown} index={i} title={job.title||v.kind} style={{width,height:'100%'}}><Photo id={id} fill alt={shown.length>1?tr('Фото жилья: {v}, {n} из {length}',{v:job.title||v.kind,n:i+1,length:shown.length}):alt}/></PhotoTap>)}
    </ScrollView>
    :null}
   <Text style={p.kind}>{v.kind}</Text>
   {shown.length>1&&<View style={p.dots}>{shown.map((id,i)=><View key={id} style={[p.dot,i===page&&p.dotOn]}/>)}</View>}
  </View>}
  <View style={p.body}>
   <View style={{gap:2}}>{!shown.length&&<Text style={p.lock}>{v.kind} · {tr('Владелец ещё не добавил фото')}</Text>}<Text style={p.where}>{v.address||v.street||v.where||tr('Район не указан')}</Text>{(v.address||v.street?[v.where,v.floor]:[v.floor]).filter(Boolean).length>0&&<Text style={p.lock}>{(v.address||v.street?[v.where,v.floor]:[v.floor]).filter(Boolean).join(' · ')}</Text>}{!v.exact&&<Text style={p.lock}>{v.street?tr('Квартира и контакт откроются после назначения'):tr('Точный адрес откроется после назначения')}</Text>}</View>
   {v.facts.length>0&&<Text style={p.factLine}>{v.facts.map(f=>f.value+' '+f.label).join(' · ')}</Text>}
   {v.tasks.length>0&&<View style={{gap:8}}>
    <View style={p.todoHead}><Text style={p.todoTitle}>{tr('Что убрать')}</Text>{v.minutes>0&&<Text style={p.time}>{cleaningTime(v.minutes)}</Text>}</View>
    {v.tasks.map(t=><View key={t} style={p.task}><View style={p.check}><View style={p.checkMark}/></View><Text style={p.taskText}>{t}</Text></View>)}
   </View>}
   {v.kit.length>0&&<View style={p.kit}><Text style={p.kitLabel}>{tc('На месте','kit')}</Text>{v.kit.map(k=><Text key={k} style={p.chip}>{k}</Text>)}</View>}
  </View>
 </View>;
}

const money=(n:number)=>new Intl.NumberFormat('ru-RU').format(Math.round(n)).replace(/\s/g,' ')+' ₸';
/** Where a cleaning is (D-045): 0 assigned, 1 waiting for the guest to leave, 2 cleaning, 3 the report; `done` once accepted. */
const hasStay=(job:Row)=>job.booking_id!==null&&job.booking_id!==undefined&&job.booking_id!=='';
export function jobStage(job:Row):{at:number;done:boolean}{
 const st=String(job.status||'');
 if(st==='completed')return {at:3,done:true};
 if(st==='submitted')return {at:3,done:false};
 if(st==='in_progress')return {at:2,done:false};
 // Q-727: a cleaning with no guest stay before it has no «Выезд гостя»: the second step is «На месте», and «Уборка»
 // is current only once the cleaning has started.
 if(st==='assigned')return {at:hasStay(job)&&job.checkout_confirmed?2:1,done:false};
 return {at:0,done:false};
}
function JobStages({job}:{job:Row}){
 if(!['assigned','in_progress','submitted','completed'].includes(String(job.status||'')))return null;
 const {at,done}=jobStage(job),stages=[tr('Назначены'),hasStay(job)?tr('Выезд гостя'):tr('На месте'),tr('Уборка'),tr('Отчёт')];
 return <View accessible accessibilityLabel={tr('Этап: {v}',{v:stages[at]})+(done?', '+tr('принята'):'')} style={p.stages}>
  <View style={p.stageLine}/>
  {stages.map((label,i)=>{const past=i<at||done&&i===at,now=i===at&&!done;return <View key={label} style={p.stage}>
   <View style={[p.stageDot,past&&p.stageDotPast,now&&p.stageDotNow]}>{past&&<Text style={p.stageTick}>✓</Text>}</View>
   <Text numberOfLines={2} style={[p.stageText,now&&p.stageTextNow]}>{label}</Text></View>;})}
 </View>;
}
const clockOf=(at:number)=>{const d=new Date((at+5*3600)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const p=StyleSheet.create({
 flat:{gap:0},
 head:{paddingBottom:8,gap:2},headText:{...type.title,color:C.ink,fontWeight:'600'},
 stages:{flexDirection:'row',marginBottom:12,paddingTop:2},stageLine:{position:'absolute',left:'12.5%',right:'12.5%',top:11,height:2,backgroundColor:C.line},
 stage:{flex:1,alignItems:'center',gap:4},stageDot:{width:20,height:20,borderRadius:12,borderWidth:2,borderColor:C.lineStrong,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},
 stageDotPast:{backgroundColor:C.ink,borderColor:C.ink},stageDotNow:{borderColor:C.ink,borderWidth:5},stageTick:{color:C.surface,fontSize:12,lineHeight:12,fontWeight:'700'},
 stageText:{...type.caption,color:C.muted,textAlign:'center'},stageTextNow:{color:C.ink,fontWeight:'600'},
 strip:{flexDirection:'row',gap:8,height:112,marginBottom:8},stripTile:{flex:1,borderRadius:R.md,overflow:'hidden',backgroundColor:C.surfaceAlt},stripBig:{flex:2},
 stripMore:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'rgba(33,32,28,0.45)',alignItems:'center',justifyContent:'center'},stripMoreText:{...type.body,color:C.onAccent,fontWeight:'600'},
 line:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
 lineIcon:{width:20,height:20,tintColor:C.ink},lineTitle:{...type.body,color:C.ink},
 route:{minHeight:36,paddingHorizontal:12,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},routeText:{...type.label,color:C.ink,fontWeight:'600'},
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:16,marginBottom:4},
 todo:{flexDirection:'row',alignItems:'center',gap:12,minHeight:44,borderBottomWidth:1,borderBottomColor:C.line},ring:{width:14,height:14,borderRadius:8,borderWidth:1.5,borderColor:C.ink},ringDone:{backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},tick:{color:C.surface,fontSize:12,lineHeight:12,fontWeight:'700'},
 card:{overflow:'hidden',borderRadius:R.xl,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 gallery:{width:'100%',aspectRatio:1.6,backgroundColor:C.surfaceAlt},
 empty:{flex:1,alignItems:'center',justifyContent:'center',gap:8,backgroundColor:C.accentSoft},emptyIcon:{fontSize:36,lineHeight:40,color:C.accent},emptyText:{...type.caption,color:C.muted},
 kind:{position:'absolute',left:12,top:12,...type.caption,fontWeight:'600',color:C.ink,paddingHorizontal:12,paddingVertical:8,borderRadius:R.full,overflow:'hidden',backgroundColor:'rgba(255,255,255,0.9)'},
 dots:{position:'absolute',bottom:10,left:0,right:0,flexDirection:'row',justifyContent:'center',gap:8},dot:{width:6,height:6,borderRadius:4,backgroundColor:'rgba(255,255,255,0.6)'},dotOn:{width:18,backgroundColor:C.surface},
 body:{gap:16,padding:16},
 where:{...type.body,fontWeight:'600',color:C.ink},lock:{...type.caption,color:C.muted},
 facts:{flexDirection:'row',flexWrap:'wrap',gap:8},
 fact:{flexGrow:1,flexBasis:'40%',flexDirection:'row',alignItems:'baseline',gap:8,paddingVertical:12,paddingHorizontal:12,borderRadius:R.md,backgroundColor:C.surfaceAlt},
 factValue:{...type.body,fontWeight:'600',color:C.ink},factLine:{...type.label,color:C.inkSoft},factLabel:{...type.caption,color:C.muted},
 todoHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},todoTitle:{...type.label,fontWeight:'600',color:C.ink},
 time:{...type.caption,fontWeight:'600',color:C.muted},
 task:{flexDirection:'row',alignItems:'flex-start',gap:8},
 check:{width:18,height:18,marginTop:4,borderRadius:8,borderWidth:1.5,borderColor:C.ink,alignItems:'center',justifyContent:'center'},
 checkMark:{width:5,height:9,marginTop:-2,borderRightWidth:1.5,borderBottomWidth:1.5,borderColor:C.ink,transform:[{rotate:'45deg'}]},
 taskText:{...type.body,color:C.inkSoft,flex:1},
 kit:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},kitLabel:{...type.caption,color:C.muted,marginRight:4},
 chip:{...type.caption,color:C.inkSoft,paddingHorizontal:12,paddingVertical:4,borderRadius:R.full,borderWidth:1,borderColor:C.line,overflow:'hidden'},
 row:{flexDirection:'row',alignItems:'center',gap:12},foldRow:{padding:12},pressed:{opacity:0.7},
 chevron:{...type.label,color:C.muted},chevronUp:{transform:[{rotate:'180deg'}]},
 thumb:{width:64,height:64,borderRadius:R.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 thumbCount:{position:'absolute',right:4,bottom:4,minWidth:20,paddingHorizontal:8,borderRadius:R.full,overflow:'hidden',backgroundColor:'rgba(33,32,28,0.6)',color:C.onAccent,fontSize:12,lineHeight:20,textAlign:'center'},
 rowText:{flex:1,minWidth:0,gap:2},rowTitle:{...type.label,fontWeight:'600',color:C.ink},rowNote:{...type.caption,color:C.muted},
});
