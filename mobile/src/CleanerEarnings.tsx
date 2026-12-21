import {forms,t} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {request} from './api';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {RowIcon} from './AccountRows';
import {C,type} from './styles';
import {T} from './tokens';

type Row=Record<string,any>;
const ZONE=5*3600,DAY=86400;
const dayOf=(at:number)=>Math.floor((at+ZONE)/DAY);
const tenge=(v:number)=>String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₸';
const clock=(at:number)=>{const d=new Date((at+ZONE)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const DAYS=['пн','вт','ср','чт','пт','сб','вс'];
const MONTHS=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];

// The week of a cleaner in numbers, from the jobs already on the phone: what the accepted cleanings of this week paid
// (Monday to Sunday, Kazakhstan time), by day. Pure, so the menu row and the screen say the same sum.
export function cleanerWeek(jobs:Row[],userId:string,now:number){
 const today=dayOf(now),monday=today-((today+3)%7),mine=jobs.filter(j=>j.assigned_to===userId);
 const done=mine.filter(j=>j.status==='completed'&&dayOf(Number(j.completed_at||j.end))>=monday&&dayOf(Number(j.completed_at||j.end))<monday+7);
 const days=DAYS.map((_,i)=>done.filter(j=>dayOf(Number(j.completed_at||j.end))===monday+i).reduce((s,j)=>s+(Number(j.fee)||0),0));
 const rated=done.filter(j=>Number(j.rating)>0),late=done.filter(j=>Number(j.submitted_at)>Number(j.end)).length;
 const got=done.filter(j=>j.payment_received_at||j.guarantee==='paid').reduce((s,j)=>s+(Number(j.fee)||0),0);
 // The count goes with the amount beside it: this week's cleanings paid (Codex, PR #388).
 const paid=done.filter(j=>j.payment_received_at||j.guarantee==='paid').length,waiting=mine.filter(j=>j.status==='completed'&&Number(j.fee)>0&&!j.payment_received_at&&j.guarantee!=='paid').length;
 const tomorrow=mine.filter(j=>j.status==='assigned'&&dayOf(Number(j.start))===today+1).sort((a,b)=>a.start-b.start);
 const owed=mine.filter(j=>j.status==='completed'&&Number(j.fee)>0&&!j.payment_received_at&&j.guarantee!=='paid').reduce((s,j)=>s+(Number(j.fee)||0),0),hours=done.reduce((s,j)=>s+Math.max(0,Number(j.end)-Number(j.start)),0)/3600;
 return {monday,owed,hours,sum:days.reduce((s,v)=>s+v,0),got,count:done.length,days,todayIndex:today-monday,rating:rated.length?rated.reduce((s,j)=>s+Number(j.rating),0)/rated.length:0,late,paid,waiting,tomorrow};
}

// «Заработок» of the cleaner (concept of 2026-11-25): the week's money large with how it went, the days as bars,
// the «Постоянный исполнитель» card (a status as in OpenTable: the owner pins the cleaner to a home, there is no
// counter to reach it), then two rows: what tomorrow holds and how the owners pay. No tiles, no advice: one look.
export function CleanerEarnings({jobs,userId,now,regular=0,onNear}:{jobs:Row[];userId:string;now:number;regular?:number;onNear?:()=>void}){
 const w=cleanerWeek(jobs,userId,now),top=Math.max(1,...w.days);
 // The service's own share is said here too (cleaner audit 2026-12-04: it was only in «Автопилот → Тариф»): free days first.
 const [freeUntil,setFreeUntil]=useState(0),[rate,setRate]=useState(0);
 useEffect(()=>{let live=true;request('/api/operations/autopilot/state',undefined,undefined,undefined,'cleaner').then(v=>{if(live){setFreeUntil(Number(v?.billing?.freeUntil)||0);setRate(Number(v?.settings?.cleanerRate)||0);}}).catch(()=>{/* Without the answer the row says the rate only. */});return()=>{live=false;};},[]);
 const freeDate=freeUntil>now?new Date((freeUntil+ZONE)*1000):null;
 const fee=freeDate?t('Бесплатно до {d} {m}',{d:freeDate.getUTCDate(),m:t(MONTHS[freeDate.getUTCMonth()])}):t('{rate} с каждой принятой уборки · раз в неделю с привязанной карты',{rate:String((rate||500)/100).replace('.',',')+'%'});
 // What came already is said next to the sum (cleaner audit 2026-12-02: «3 000 ₸» with «0 оплачено» below).
 const next=w.tomorrow.map(j=>clock(Number(j.start))).join(t(' и '));
 // D-028: the week large with its dates and hours, the days as one thin strip, a first-cleaning card at zero, money as rows.
 const from=new Date((w.monday*DAY)*1000),to=new Date(((w.monday+6)*DAY)*1000);
 const range=from.getUTCMonth()===to.getUTCMonth()?from.getUTCDate()+'–'+to.getUTCDate()+' '+t(MONTHS[to.getUTCMonth()]):from.getUTCDate()+' '+t(MONTHS[from.getUTCMonth()])+' – '+to.getUTCDate()+' '+t(MONTHS[to.getUTCMonth()]);
 const facts=[t(forms(w.count,'{n} уборка','{n} уборки','{n} уборок'),{n:w.count}),t('{v} ч работы',{v:String(Math.round(w.hours*10)/10).replace('.',',')}),w.rating?'★ '+w.rating.toFixed(1).replace('.',','):'',w.count?(w.late?t('опозданий: {n}',{n:w.late}):t('без опозданий')):''].filter(Boolean).join(' · ');
 const open=jobs.filter(j=>j.status==='open'&&Number(j.fee)>0),cheapest=open.length?Math.min(...open.map(j=>Number(j.fee))):3000;
 const row=(title:string,value:string,note?:string,last=false)=><View style={[e.row,last&&e.rowLast]}><View style={e.grow}><Text style={e.rowTitle}>{title}</Text>{!!note&&<Text numberOfLines={1} style={e.note}>{note}</Text>}</View>{!!value&&<Text style={e.rowValue}>{value}</Text>}</View>;
 return <View style={e.box}>
  <View style={e.head}><Text style={e.caption}>{range}</Text><Text accessibilityRole="header" style={e.sum}>{tenge(w.sum)}</Text><Text style={e.facts}>{facts}</Text></View>
  <View style={e.bars} accessibilityLabel={t('По дням: {v}',{v:w.days.map((v,i)=>t(DAYS[i])+' '+tenge(v)).join(', ')})}>
   {w.days.map((v,i)=><View key={i} style={e.col}><View style={e.track}><View style={[e.bar,{height:Math.max(4,Math.round(28*v/top))},i===w.todayIndex?e.barNow:v?e.barDone:null]}/></View><Text style={[e.day,i===w.todayIndex&&e.dayNow]}>{t(DAYS[i])}</Text></View>)}
  </View>
  {!w.sum&&!w.count&&<View style={e.status}>
   <Text style={e.title}>{t('Первая уборка — от {v}',{v:tenge(cheapest)})}</Text>
   <Text style={e.statusText}>{open.length?t(forms(open.length,'Рядом {n} задание.','Рядом {n} задания.','Рядом {n} заданий.'),{n:open.length})+' ':''}{t('Владелец платит вам на Kaspi сразу после приёмки.')}</Text>
   {!!onNear&&<Pressable accessibilityRole="button" onPress={onNear} style={({pressed})=>[e.near,pressed&&{opacity:.7}]}><Text style={e.nearText}>{t('Задания рядом')}</Text></Pressable>}
  </View>}
  <View>
   <Text style={e.group}>{t('ДЕНЬГИ')}</Text>
   {row(t('Получено от владельцев'),tenge(w.got),w.paid?t(forms(w.paid,'{n} уборка','{n} уборки','{n} уборок'),{n:w.paid}):undefined)}
   {row(t('Ждёт оплаты'),tenge(w.owed),w.waiting?t(forms(w.waiting,'{n} уборка','{n} уборки','{n} уборок'),{n:w.waiting}):undefined)}
   {row(t('Комиссия сервиса'),'',fee)}
   {row(t('Постоянный исполнитель'),regular?t(forms(regular,'{n} объект','{n} объекта','{n} объектов'),{n:regular}):'',regular?t('Уборки этих владельцев приходят вам первыми.'):t('Владелец закрепит вас после хороших уборок.'))}
   {row(w.tomorrow.length?t('Завтра уборок: {n}',{n:w.tomorrow.length}):t('Завтра свободно'),'',next||undefined,true)}
  </View>
 </View>;
}

const e=StyleSheet.create({
 box:{gap:16},
 head:{gap:2},
 caption:{...type.label,color:C.muted},
 sum:{...type.display,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 facts:{...type.label,color:C.muted},
 bars:{flexDirection:'row',alignItems:'flex-end',gap:8,height:56},
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginBottom:4},rowTitle:{...type.body,color:C.ink},rowValue:{...type.body,color:C.ink,fontVariant:['tabular-nums']},
 near:{alignSelf:'flex-start',minHeight:40,paddingHorizontal:16,borderRadius:T.radius.full,backgroundColor:C.ink,justifyContent:'center'},nearText:{...type.label,color:C.surface,fontWeight:'600'},
 col:{flex:1,alignItems:'center',gap:8},
 track:{height:28,width:'100%',justifyContent:'flex-end'},
 bar:{width:'100%',borderRadius:T.radius.sm,backgroundColor:C.surfaceAlt},
 barDone:{backgroundColor:C.successSoft},
 barNow:{backgroundColor:C.success},
 day:{...type.caption,color:C.muted},
 dayNow:{color:C.ink,fontWeight:'600'},
 status:{gap:8,padding:16,borderRadius:T.radius.lg,backgroundColor:C.surface,borderWidth:1,borderColor:C.line},
 statusHead:{flexDirection:'row',alignItems:'center',gap:8},
 statusTag:{...type.caption,color:C.ink,fontWeight:'600',marginLeft:'auto',paddingHorizontal:8,paddingVertical:4,borderRadius:T.radius.full,backgroundColor:C.surfaceAlt,overflow:'hidden'},
 statusText:{...type.label,color:C.inkSoft},
 rowsOld:{borderRadius:T.radius.lg,backgroundColor:C.surface,borderWidth:1,borderColor:C.line,paddingHorizontal:16},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
 rowLast:{borderBottomWidth:0},
 grow:{flex:1,minWidth:0,gap:2},
 title:{...type.body,color:C.ink,fontWeight:'600'},
 note:{...type.caption,color:C.muted},
});
