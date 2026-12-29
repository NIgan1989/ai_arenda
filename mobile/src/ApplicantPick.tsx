import {t as tr} from '../../lib/i18n';
import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {Photo} from './ListingMedia';
import {Badge} from './PropertyListing';
import type {Row} from './model';
import {cleanerNext} from '../../lib/cleaner-next';
import {ReliabilityBadge} from './Reliability';
// Same words as the site: assignment waits for the platform check of the cleaner, and the row says so up front.
const admissionNotes:Record<string,string>=/* i18n */{none:'Анкета исполнителя ещё не отправлена на проверку платформы. Назначить можно после проверки.',pending:'Анкету исполнителя проверяет администратор платформы. Назначить можно сразу после проверки, мы пришлём уведомление.',expired:'Срок проверки исполнителя истёк. Назначить можно после новой проверки.',rejected:'Исполнитель не прошёл проверку платформы. Назначить его нельзя.'};
// Same as components/applicant-pick.tsx on the site: one row per cleaner, and the owner's decision on the row itself,
// right under the step, instead of a second card further down the screen.
export function WorkerRow({worker:w,label}:{worker:Row;label?:string}){
 const tags=[w.experience&&tr('Опыт: {experience}',{experience:w.experience}),w.availability&&tr('График: {availability}',{availability:w.availability})].filter(Boolean) as string[];
 return <View style={a.row}>
  <View style={a.who}><Photo id={w.avatar_id} avatar alt={tr('Фото: {v}',{v:(w.name||tr('исполнитель'))})} size={48}/><View style={{flex:1,gap:2}}>{!!label&&<Text style={a.label}>{label.toUpperCase()}</Text>}<Text numberOfLines={1} style={a.name}>{w.name||tr('Исполнитель')}</Text><Text style={a.where}>{[w.city,w.districts].filter(Boolean).join(' · ')||tr('Город не указан')}</Text></View></View>
  {(tags.length>0||!label&&!!w.display_status)&&<View style={a.tags}>{!label&&<Badge status={w.display_status}/>}{tags.map(t=><Text key={t} style={a.tag}>{t}</Text>)}</View>}
 </View>;
}
// Q-654: the button names the person by the first word: «Назначить Арман», never a line cut at the city.
// Q-915: «ТЕСТ · Павлодар · Исполнитель 3» names the person by its last part, as «Закрепить: …» does; a plain name by its first word.
export const firstName=(name:string)=>{const v=String(name||'').trim();return v.includes(' · ')?v.split(' · ').pop()!.trim():v.split(/[\s,]+/).filter(Boolean)[0]||'';};
// bare: inside another card (the owner's «Заявки»), without its own frame and title.
// waiting (Q-778): who was asked first while nobody responded, instead of «Откликов пока нет».
export function ApplicantPick({applications,approvals,busy,onDecide,bare=false,waiting}:{applications:Row[];approvals:Row[];busy:boolean;onDecide:(body:Row)=>void;bare?:boolean;waiting?:string}){
 const [open,setOpen]=useState(''),[chosen,setChosen]=useState('');
 if(!applications.length&&waiting)return <View style={[a.box,a.empty]}><Text style={a.emptyTitle}>{waiting}</Text><Text style={a.note}>{tr('Если откажется, ИИ предложит уборку другим.')}</Text></View>;
 if(!applications.length)return <View style={[a.box,a.empty]}><Text style={a.emptyTitle}>{tr('Откликов пока нет')}</Text><Text style={a.note}>{tr('Исполнитель появится здесь, как только откликнется. Назначить можно одной кнопкой.')}</Text></View>;
 // D-038 (2026-12-22, agreed): the best by rating first, marked «Рекомендуем» (then more cleanings, then nearer); a circle
 // chooses, one dark «Назначить исполнителя» at the end says whom. Three «Выбрать» buttons assigned by a slip of the finger.
 const view=applications.map(x=>{const card=approvals.find(c=>c.id==='application:'+x.id),admission=x.admission??x.worker?.admission,blocked=!!admission&&admission in admissionNotes,rel=x.worker?.reliability,km=Number(x.distance_km??x.worker?.distance_km??NaN);
  const done=Number(String((rel?.facts||[]).find((f:string)=>/уборк/.test(f))||'').replace(/\D+/g,' ').trim().split(' ')[0])||0;
  return {x,card,admission,blocked,rel,km,done,score:rel?.score!=null?Number(rel.score):-1,name:x.worker?.name||x.name||tr('исполнитель')};})
  .sort((p,q)=>q.score-p.score||q.done-p.done||(Number.isFinite(p.km)?p.km:1e9)-(Number.isFinite(q.km)?q.km:1e9));
 const free=view.filter(v=>v.card&&!v.blocked),pick=view.find(v=>v.x.id===chosen&&v.card&&!v.blocked)||free[0];
 const decide=(v:typeof view[number]|undefined,action:string)=>v?.card&&onDecide({id:v.card.id,revision:v.card.revision,action});
 return <View style={[a.box,bare&&a.bare]} accessibilityLabel={tr('Отклики исполнителей')}>
  {<Text accessibilityRole="header" style={a.title}>{applications.length===1?tr('Откликнулся исполнитель'):tr('Откликнулись · {length}',{length:applications.length})}</Text>}
  {view.map((v,i)=>{const {x,card,admission,blocked,rel,km,name}=v,off=busy||!card,on=pick?.x.id===x.id,w={...x,...(x.worker||{}),experience:x.worker?.experience||x.experience};
   const cleanings=(rel?.facts||[]).filter((f:string)=>/уборк/.test(f)).slice(0,1);
   // Q-654: a newcomer says so with «0 уборок», not with a gap. Q-683: next to one with km, one without says it is not known
   // (no home point in «Условия»; the live position of a cleaner is not kept on the server).
   const facts=[rel?.score!=null?'★ '+Number(rel.score).toFixed(1).replace('.',','):tr('Новый'),...(cleanings.length?cleanings:[tr('0 уборок')]),Number.isFinite(km)?km.toFixed(1).replace('.',',')+' '+tr('км'):view.some(o=>Number.isFinite(o.km))?tr('расстояние неизвестно'):''].filter(Boolean).join(' · ');
   const id=rel?.identity??x.worker?.identity_checked;
   return <View key={x.id} style={[a.choice,on&&a.choiceOn]}>
    <View style={a.line}><Pressable accessibilityRole="button" accessibilityState={{expanded:open===x.id}} accessibilityLabel={tr('Анкета: {name}',{name})} onPress={()=>setOpen(open===x.id?'':x.id)} style={({pressed})=>[a.lineWho,pressed&&a.dim]}>
     <Photo id={w.avatar_id} avatar alt={tr('Фото: {v}',{v:name})} size={44}/>
     <View style={{flex:1,minWidth:0,gap:1}}>{i===0&&view.length>1&&v.score>=0&&<Text style={a.label}>{tr('Рекомендуем').toUpperCase()}</Text>}<Text numberOfLines={2} style={a.name}>{w.name||tr('Исполнитель')}</Text><Text numberOfLines={1} style={a.where}>{facts}</Text>{id!==undefined&&<Text numberOfLines={1} style={[a.where,{color:id?C.success:C.warning}]}>{id?'✓ '+tr('Личность подтверждена'):tr('Личность не подтверждена')}</Text>}</View>
    </Pressable>
    <Pressable accessibilityRole="radio" accessibilityState={{checked:on,disabled:off||blocked}} accessibilityLabel={tr('Выбрать: {name}',{name})} disabled={off||blocked} hitSlop={8} onPress={()=>setChosen(x.id)} style={({pressed})=>[a.radio,on&&a.radioOn,(pressed||off||blocked)&&a.dim]}>{on&&<View style={a.radioDot}/>}</Pressable></View>
    {open===x.id&&<><WorkerRow worker={w}/>{!!rel&&<ReliabilityBadge value={rel} title={tr('Исполнитель')}/>}
     <Pressable accessibilityRole="button" accessibilityLabel={tr('Отклонить отклик: {name}',{name})} disabled={off} onPress={()=>decide(v,'reject')} hitSlop={8} style={({pressed})=>[a.reject,(pressed||off)&&a.dim]}><Text style={a.rejectText}>{tr('Отклонить')}</Text></Pressable></>}
    {blocked&&<Text style={[a.admission,admission==='rejected'&&a.admissionBad]}>{tr(admissionNotes[admission])}</Text>}
    {!card&&!blocked&&<Text style={[a.note,{color:C.danger}]}>{tr('Срок ответа истёк. Обновите данные.')}</Text>}
   </View>;})}
  <Text style={a.note}>{tr('Нажмите на карточку, чтобы открыть анкету и отзывы.')}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={pick?tr('Назначить исполнителя: {name}',{name:pick.name}):tr('Назначить исполнителя')} disabled={busy||!pick} onPress={()=>decide(pick,'accept')} style={({pressed})=>[a.assign,(pressed||busy||!pick)&&a.dim]}><Text numberOfLines={1} style={a.assignText}>{pick?tr('Назначить {name}',{name:firstName(pick.name)}):tr('Назначить исполнителя')}</Text></Pressable>
  {applications.length>1&&<Text style={[a.note,{textAlign:'center'}]}>{tr('Остальным откликнувшимся придёт отказ')}</Text>}
 </View>;
}
// The cleaner's own card: what happens next with the response, said once.
export function CleanerNextBox({job,application,admission,userId,busy,onRequestReview}:{job:Row;application?:Row;admission?:string;userId:string;busy:boolean;onRequestReview:()=>void}){
 const next=cleanerNext(job,application,admission,userId);if(!next)return null;
 return <View accessibilityRole="summary" style={[a.next,next.tone==='warning'&&a.nextWarn,next.tone==='danger'&&a.nextBad]}>
  <Text style={a.nextTitle}>{next.title}</Text><Text style={a.nextText}>{next.text}</Text>
  {next.action==='request-review'&&<Pressable accessibilityRole="button" disabled={busy} onPress={onRequestReview} style={({pressed})=>[a.btn,a.accept,(pressed||busy)&&a.dim]}><Text style={a.acceptText}>{tr('Отправить анкету на проверку')}</Text></Pressable>}
 </View>;
}
const R=T.radius,H=T.control;
const a=StyleSheet.create({
 row:{gap:12},who:{flexDirection:'row',alignItems:'center',gap:12},
 label:{...type.caption,color:C.muted,fontWeight:'600'},name:{...type.body,color:C.ink,fontWeight:'600'},where:{...type.caption,color:C.muted},
 tags:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},tag:{...type.caption,color:C.inkSoft,backgroundColor:C.surfaceAlt,paddingHorizontal:12,paddingVertical:4,borderRadius:R.full,overflow:'hidden'},
 box:{gap:12,padding:16,borderRadius:R.xl,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},bare:{borderWidth:0,borderRadius:0},
 empty:{borderStyle:'dashed',borderColor:C.line,backgroundColor:C.surfaceAlt,gap:4},emptyTitle:{...type.label,color:C.ink,fontWeight:'600'},
 title:{...type.body,color:C.ink,fontWeight:'600'},
 option:{gap:12},optionLine:{paddingTop:12,borderTopWidth:1,borderTopColor:C.line},
 choice:{gap:12,padding:12,borderRadius:R.lg,borderWidth:1,borderColor:C.line},choiceOn:{borderWidth:2,borderColor:C.ink},
 radio:{width:24,height:24,borderRadius:R.full,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},radioOn:{borderColor:C.ink},radioDot:{width:12,height:12,borderRadius:R.full,backgroundColor:C.ink},
 assign:{minHeight:H.primary,borderRadius:R.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center',paddingHorizontal:16},assignText:{...type.body,color:C.surface,fontWeight:'600'},
 decide:{flexDirection:'row',alignItems:'center',gap:16},btn:{minHeight:H.primary,borderRadius:R.md,alignItems:'center',justifyContent:'center',paddingHorizontal:12},
 accept:{flex:1,borderRadius:R.full,backgroundColor:C.accent},acceptText:{...type.body,fontWeight:'600',color:C.onAccent},
 reject:{minHeight:H.primary,justifyContent:'center',paddingHorizontal:4},rejectText:{...type.body,fontWeight:'600',color:C.ink,textDecorationLine:'underline'},
 line:{flexDirection:'row',alignItems:'center',gap:12},lineWho:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:12},
 pick:{minHeight:40,paddingHorizontal:16,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},pickFirst:{backgroundColor:C.ink,borderColor:C.ink},pickText:{...type.label,color:C.ink,fontWeight:'600'},pickTextFirst:{color:C.surface},
 dim:{opacity:.55},note:{...type.caption,color:C.muted},
 admission:{...type.label,color:C.ink,padding:12,borderRadius:R.md,borderWidth:1,borderColor:C.warningLine,backgroundColor:C.warningSoft,overflow:'hidden'},admissionBad:{borderColor:C.danger,backgroundColor:C.dangerSoft},
 next:{gap:4,padding:16,borderRadius:R.lg,borderWidth:1,borderColor:C.infoLine,backgroundColor:C.infoSoft,marginTop:8},nextWarn:{borderColor:C.warningLine,backgroundColor:C.warningSoft},nextBad:{borderColor:C.danger,backgroundColor:C.dangerSoft},nextTitle:{...type.label,color:C.ink,fontWeight:'600'},nextText:{...type.label,color:C.inkSoft,marginBottom:4},
 assigned:{padding:16,borderRadius:R.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
});
export const applicantStyles=a;
