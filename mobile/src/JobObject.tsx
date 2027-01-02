import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {cleaningTime,jobPlace} from '../../lib/job-place';
import {recordSpan} from '../../lib/record-span';
import {C,type} from './styles';
import {T} from './tokens';
import {Photo} from './ListingMedia';
import {PhotoTap} from './PhotoGallery';
import {SwipeConfirm} from './SwipeConfirm';
import {cleanerKeys,clock,feeLabel} from './cleaner-map';

import type {Row} from './model';

// The object of an open cleaning, as the cleaner sees it before answering (thread «Продумать выбор заданий
// исполнителем», 2026-12-02): the owner's photos of the rooms across the top (a swipe leafs them, a tap opens them over
// the whole screen and they leaf on), then the kind and size, where, what to clean and how the keys are handed over.
// The money, the time and the one swipe stay pinned at the bottom. The exact address comes with the assignment.
// clash: the person's own cleaning at the same time; then there is no swipe, the card says why.
// error: why the last answer failed (offline, the job is taken): said over the swipe, the panel behind is hidden.
// offerUntil: a cleaning offered to this person with a time to answer: the swipe takes it at once (cleaner audit
// 2026-12-02: it opened as an open job, «владелец выбирает из откликов»).
export function JobObject({job,visible,busy,applied,clash,metres,error,offerUntil,offerTakes=false,onApply,onWithdraw,onClose,onMore}:{job:Row|null;visible:boolean;busy:boolean;applied:boolean;clash?:string;metres?:string;error?:string;offerUntil?:number;offerTakes?:boolean;onApply:()=>void;onWithdraw?:()=>void;onClose:()=>void;onMore:()=>void}){
 const insets=useSafeAreaInsets(),[width,setWidth]=useState(0),[page,setPage]=useState(0);
 if(!job)return null;
 const v=jobPlace(job),shown=v.photos.slice(0,12),title=job.title||v.kind;
 let details:Row={};try{details=typeof job.property_details==='string'?JSON.parse(job.property_details||'{}'):job.property_details||{};}catch{details={};}
 const keys=cleanerKeys(details.checkinMethod);
 const kind=job.booking_id?t('Уборка после гостя'):t('Уборка');
 const where=[v.street||v.where,v.floor].filter(Boolean).join(' · ');
 const onScroll=(e:NativeSyntheticEvent<NativeScrollEvent>)=>{if(width)setPage(Math.round(e.nativeEvent.contentOffset.x/width));};
 // Q-558: the time is an estimate, not the time left of the window.
 const usual=v.minutes?t('обычно {v}',{v:cleaningTime(v.minutes)}):'';
 const cells:{id:string;value:string;label:string;say?:string}[]=[...v.facts.filter(f=>f.id!=='area').map(f=>({id:f.id,value:f.value,label:f.label})),...(usual?[{id:'time',value:cleaningTime(v.minutes).replace('≈ ',''),label:t('обычно на уборку'),say:usual}]:[])].slice(0,4);
 const section=(label:string,text:string)=>text?<View style={o.section}><Text style={o.caption}>{label}</Text><Text style={o.text}>{text}</Text></View>:null;
 return <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
  <View style={o.root} accessibilityViewIsModal>
   <ScrollView contentContainerStyle={{paddingBottom:220+insets.bottom}}>
    <View style={o.gallery} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
     {shown.length>0&&width>0?<ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} onScroll={onScroll} scrollEventThrottle={64}>
      {shown.map((id,i)=><PhotoTap key={id} ids={shown} index={i} title={title} style={{width,height:'100%'}}><Photo id={id} fill alt={t('Фото жилья: {v}, {n} из {length}',{v:title,n:i+1,length:shown.length})}/></PhotoTap>)}
     </ScrollView>:shown.length===0?<View style={o.empty}><Text style={o.emptyText}>{t('Владелец ещё не добавил фото')}</Text></View>:null}
     <Pressable accessibilityRole="button" accessibilityLabel={t('Назад')} hitSlop={8} onPress={onClose} style={[o.back,{top:insets.top+12}]}><Text style={o.backText}>←</Text></Pressable>
     {shown.length>1&&<View pointerEvents="none" style={o.count}><Text style={o.countText}>{t('{n} из {total}',{n:page+1,total:shown.length})}</Text></View>}
     {shown.length>1&&<View pointerEvents="none" style={o.dots}>{shown.slice(0,8).map((id,i)=><View key={id} style={[o.dot,i===Math.min(page,7)&&o.dotOn]}/>)}</View>}
    </View>
    <View style={o.body}>
     <Text accessibilityRole="header" style={o.title}>{v.summary||title}</Text>
     <Text style={o.muted}>{[where,v.exact?'':t('точный адрес после назначения')].filter(Boolean).join(' · ')}</Text>
     {/* D-098 (designer 2027-01-01): the size is in the title, so the facts below are four cells, not a row of chips
        repeating it; what to do is a list with boxes; keys and the owner's things in one line. */}
     {cells.length>0&&<View style={o.cells}>{cells.map(c=><View key={c.id} accessibilityLabel={c.say||c.value+' '+c.label} style={o.cell}><Text style={o.cellValue}>{c.value}</Text><Text numberOfLines={2} style={o.cellLabel}>{c.label}</Text></View>)}</View>}
     <View style={o.section}><Text style={o.caption}>{t('Что сделать')}</Text>{(v.tasks.length?v.tasks:[kind]).map(task=><View key={task} style={o.task}><View style={o.box}/><Text style={o.text}>{task}</Text></View>)}</View>
     {section(t('Ключи и техника'),[keys,...v.kit.map(k=>t(k))].filter(Boolean).join(' · '))}
     <Pressable accessibilityRole="button" onPress={onMore} style={({pressed})=>[o.more,pressed&&o.dim]}><Text style={o.moreText}>{t('Все подробности задания')}</Text><Text style={o.muted}>›</Text></Pressable>
    </View>
   </ScrollView>
   <View style={[o.bar,{paddingBottom:Math.max(16,insets.bottom+8)}]}>
    <View style={o.barTop}><Text style={o.fee}>{feeLabel(job.fee)}</Text><Text style={o.muted}>{[recordSpan(job.start,job.end),metres].filter(Boolean).join(' · ')}</Text></View>
    {!!offerUntil&&<Text style={o.offer}>{t('Вам предлагают · ответ до {time}',{time:clock(offerUntil)})}</Text>}
    {/* Codex PR #427: a failed withdrawal says why too, so the error shows with one's own response as well. */}{!!error&&!clash&&<Text accessibilityRole="alert" style={o.error}>{error}</Text>}
    {clash?<Text accessibilityRole="alert" style={o.clash}>{clash}</Text>
     :offerUntil?<SwipeConfirm label={offerTakes?t('Проведите, чтобы взять'):t('Проведите, чтобы согласиться')} disabled={busy} onConfirm={onApply}/>
     // Q-870: one's own response is taken back here, with one swipe, not five steps through «Все подробности».
     // Q-1028: a response that assigned at once (the regular cleaner's) is the cleaning itself: no «Владелец выберет», no withdrawal.
     :applied&&job.status&&job.status!=='open'?<Text style={o.done}>{t('Вы назначены · {when}',{when:recordSpan(job.start,job.end)})}</Text>
     :applied?<><Text style={o.done}>{/* Q-953: with the owner's autopilot it picks, as the offers say. */Number(job?.owner_auto)?t('Отклик отправлен. Исполнителя выберет автопилот владельца, ответ придёт уведомлением.'):t('Отклик отправлен. Владелец выберет исполнителя.')}</Text>{!!onWithdraw&&<SwipeConfirm label={t('Проведите, чтобы отозвать отклик')} disabled={busy} onConfirm={onWithdraw}/>}</>
     :<SwipeConfirm label={t('Проведите, чтобы откликнуться')} disabled={busy} onConfirm={onApply}/>}
   </View>
  </View>
 </Modal>;
}

const o=StyleSheet.create({
 root:{flex:1,backgroundColor:C.bg},
 gallery:{height:230,backgroundColor:C.surfaceAlt},
 empty:{flex:1,alignItems:'center',justifyContent:'center'},
 emptyText:{...type.label,color:C.muted},
 back:{position:'absolute',left:16,width:44,height:44,borderRadius:T.radius.full,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},
 backText:{...type.subtitle,color:C.ink,fontWeight:'600'},
 count:{position:'absolute',right:16,bottom:16,paddingHorizontal:8,paddingVertical:2,borderRadius:T.radius.sm,backgroundColor:'rgba(0,0,0,0.55)'},
 countText:{...type.caption,color:C.surface,fontWeight:'600'},
 dots:{position:'absolute',left:0,right:0,bottom:20,flexDirection:'row',justifyContent:'center',gap:4},
 dot:{width:8,height:8,borderRadius:T.radius.full,backgroundColor:'rgba(255,255,255,0.55)'},
 dotOn:{backgroundColor:C.surface},
 body:{padding:16,gap:4},
 title:{...type.title,color:C.ink,fontWeight:'600'},
 muted:{...type.label,color:C.muted},
 cells:{flexDirection:'row',gap:8,marginTop:12},
 cell:{flex:1,minHeight:64,padding:8,gap:2,borderRadius:T.radius.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 cellValue:{...type.subtitle,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 cellLabel:{...type.caption,color:C.muted},
 task:{flexDirection:'row',alignItems:'center',gap:12,minHeight:28},
 box:{width:16,height:16,borderRadius:4,borderWidth:1.5,borderColor:C.lineStrong},
 section:{marginTop:12,paddingTop:12,borderTopWidth:1,borderTopColor:C.line,gap:2},
 caption:{...type.caption,color:C.muted},
 text:{...type.body,color:C.ink},
 more:{marginTop:16,minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderTopColor:C.line},
 moreText:{...type.label,color:C.ink,fontWeight:'600'},
 bar:{position:'absolute',left:0,right:0,bottom:0,paddingTop:12,paddingHorizontal:16,gap:8,backgroundColor:C.surface,borderTopWidth:1,borderTopColor:C.line},
 barTop:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:12},
 fee:{...type.title,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 clash:{...type.label,color:C.warning,paddingVertical:12},
 done:{...type.label,color:C.success,paddingVertical:12},
 offer:{...type.label,color:C.accent,fontWeight:'600'},
 error:{...type.label,color:C.danger},
 dim:{opacity:.6},
});
