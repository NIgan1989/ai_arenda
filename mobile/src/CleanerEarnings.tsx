import {forms,t} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {request} from './api';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {menuIcons} from './AccountRows';
import {Photo} from './ListingMedia';
import {C,type} from './styles';
import {T} from './tokens';

type Row=Record<string,any>;
const ZONE=5*3600,DAY=86400;
const dayOf=(at:number)=>Math.floor((at+ZONE)/DAY);
const tenge=(v:number)=>String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₸';
const clock=(at:number)=>{const d=new Date((at+ZONE)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const DAYS=['пн','вт','ср','чт','пт','сб','вс'];
const MONTHS=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];

// Q-821: hours of work are from the start to the report when both are known, not the whole window of the job.
export const worked=(j:Row)=>{const a=Number(j.started_at),b=Number(j.submitted_at);return a>0&&b>a?b-a:Math.max(0,Number(j.end)-Number(j.start));};
// Q-802: without Kaspi saved «Напомнить» opens «Реквизиты для оплаты» first: the reminder promises Kaspi in the job.
// Q-783: «Напомнить» opens the chat with the owner and this text waiting in its field: the sum, the day, where Kaspi is.
export function remindText(job:Row){const at=Number(job.end||job.start)||0,d=new Date((at+ZONE)*1000);
  return t('Напоминаю об оплате {sum} за уборку {date}. Мой Kaspi указан в задании.',{sum:tenge(Number(job.fee)||0),date:d.getUTCDate()+' '+t(MONTHS[d.getUTCMonth()])});}

// The week of a cleaner in numbers, from the jobs already on the phone: what the accepted cleanings of this week paid
// (Monday to Sunday, Kazakhstan time), by day. Pure, so the menu row and the screen say the same sum.
export function cleanerWeek(jobs:Row[],userId:string,now:number){
 const today=dayOf(now),monday=today-((today+3)%7),mine=jobs.filter(j=>j.assigned_to===userId);
 const done=mine.filter(j=>j.status==='completed'&&dayOf(Number(j.completed_at||j.end))>=monday&&dayOf(Number(j.completed_at||j.end))<monday+7);
 const days=DAYS.map((_,i)=>done.filter(j=>dayOf(Number(j.completed_at||j.end))===monday+i).reduce((s,j)=>s+(Number(j.fee)||0),0));
 const rated=done.filter(j=>Number(j.rating)>0),late=done.filter(j=>(Number(j.submitted_at)>Number(j.end)||Number(j.cleaner_late)>0)).length;
 const got=done.filter(j=>j.payment_received_at||j.guarantee==='paid').reduce((s,j)=>s+(Number(j.fee)||0),0);
 // The count goes with the amount beside it: this week's cleanings paid (Codex, PR #388).
 const paid=done.filter(j=>j.payment_received_at||j.guarantee==='paid').length,waiting=mine.filter(j=>j.status==='completed'&&Number(j.fee)>0&&!j.payment_received_at&&j.guarantee!=='paid').length;
 const tomorrow=mine.filter(j=>j.status==='assigned'&&dayOf(Number(j.start))===today+1).sort((a,b)=>a.start-b.start);
 const owed=mine.filter(j=>j.status==='completed'&&Number(j.fee)>0&&!j.payment_received_at&&j.guarantee!=='paid').reduce((s,j)=>s+(Number(j.fee)||0),0),hours=done.reduce((s,j)=>s+worked(j),0)/3600;
 // Q-1004: what this week's assigned cleanings not yet done will pay, as the screen's «ожидается» (D-094) says it.
 const ahead=mine.filter(j=>Number(j.fee)>0&&!['open','completed','cancelled','canceled','expired'].includes(String(j.status))&&dayOf(Number(j.start))>=today&&dayOf(Number(j.start))<monday+7).reduce((s,j)=>s+(Number(j.fee)||0),0);
 return {monday,owed,hours,ahead,sum:days.reduce((s,v)=>s+v,0),got,count:done.length,days,todayIndex:today-monday,rating:rated.length?rated.reduce((s,j)=>s+Number(j.rating),0)/rated.length:0,late,paid,waiting,tomorrow};
}

const MONTHS_SHORT=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
type Period='week'|'month'|'year';
// D-053: the same numbers for a month (bars by weeks) and a year (bars by months), from the jobs on the phone.
// Q-1032: `back` periods before the current one (1 = the last month or year), so December can be read on 1 January.
export function periodStats(jobs:Row[],userId:string,now:number,period:Period,back=0){
 const at=(d:number)=>new Date(d*DAY*1000),today=dayOf(now),t0=at(today),base=period==='month'?new Date(Date.UTC(t0.getUTCFullYear(),t0.getUTCMonth()-back,1)):new Date(Date.UTC(t0.getUTCFullYear()-back,0,1)),y=base.getUTCFullYear(),m=base.getUTCMonth();
 const startOf=(yy:number,mm:number)=>Math.round(Date.UTC(yy,mm,1)/1000/DAY);
 const first=period==='month'?startOf(y,m):startOf(y,0),last=period==='month'?startOf(y,m+1):startOf(y+1,0);
 const doneDay=(j:Row)=>dayOf(Number(j.completed_at||j.end));
 const done=jobs.filter(j=>j.assigned_to===userId&&j.status==='completed'&&doneDay(j)>=first&&doneDay(j)<last);
 const bars=period==='month'
  ?Array.from({length:Math.ceil((last-first)/7)},(_,i)=>{const a=first+i*7,b=Math.min(last,a+7);return {label:at(a).getUTCDate()+'–'+at(b-1).getUTCDate(),value:done.filter(j=>doneDay(j)>=a&&doneDay(j)<b).reduce((s,j)=>s+(Number(j.fee)||0),0),now:today>=a&&today<b};})
  :Array.from({length:12},(_,i)=>{const a=startOf(y,i),b=startOf(y,i+1);return {label:t(MONTHS_SHORT[i]),value:done.filter(j=>doneDay(j)>=a&&doneDay(j)<b).reduce((s,j)=>s+(Number(j.fee)||0),0),now:i===m};});
 const rated=done.filter(j=>Number(j.rating)>0);
 return {back,caption:period==='month'?t(['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'][m])+' '+y:String(y),
  sum:done.reduce((s,j)=>s+(Number(j.fee)||0),0),count:done.length,hours:done.reduce((s,j)=>s+worked(j),0)/3600,
  rating:rated.length?rated.reduce((s,j)=>s+Number(j.rating),0)/rated.length:0,late:done.filter(j=>(Number(j.submitted_at)>Number(j.end)||Number(j.cleaner_late)>0)).length,
  got:done.filter(j=>j.payment_received_at||j.guarantee==='paid').reduce((s,j)=>s+(Number(j.fee)||0),0),paid:done.filter(j=>j.payment_received_at||j.guarantee==='paid').length,bars};
}

// «Заработок» of the cleaner. D-053 (2026-12-24): Неделя / Месяц / Год; the sum large with how it went; the days as dark
// bars with their sums (Aave, Copilot), no mint fill; «Kaspi не указан» on top when the owners have nowhere to pay; what
// waits for payment cleaning by cleaning with «Напомнить» (Clubhouse's «pending»); «Завтра свободно» with «Задания».
export function CleanerEarnings({jobs,userId,now,onNear,kaspi,onKaspi,onRemind,onBilling,city}:{jobs:Row[];userId:string;now:number;city?:string;regular?:number;onNear?:()=>void;kaspi?:boolean;onKaspi?:()=>void;onRemind?:(jobId:string)=>void;onBilling?:()=>void}){
 const w=cleanerWeek(jobs,userId,now),[period,setPeriod]=useState<Period>('week'),[back,setBack]=useState(0);
 // Q-1032: «Месяц»/«Год» open on the previous one in the first days of a new one with nothing done yet, and ‹ › move.
 const pick=(id:Period)=>{setPeriod(id);setBack(id!=='week'&&!periodStats(jobs,userId,now,id).count&&periodStats(jobs,userId,now,id,1).count&&(id==='year'?new Date((now+ZONE)*1000).getUTCMonth()===0:new Date((now+ZONE)*1000).getUTCDate()<=7)?1:0);};
 // The service's own share is said here too (cleaner audit 2026-12-04: it was only in «Автопилот → Тариф»): free days first.
 const [freeUntil,setFreeUntil]=useState(0),[rate,setRate]=useState(0),[charging,setCharging]=useState(false);
 useEffect(()=>{let live=true;request('/api/operations/autopilot/state',undefined,undefined,undefined,'cleaner').then(v=>{if(live){setFreeUntil(Number(v?.billing?.freeUntil)||0);setRate(Number(v?.settings?.cleanerRate)||0);/* Codex (PR #439): no commission is charged while the launch is free or charging is off. */setCharging(!!v?.settings?.charge&&!v?.billing?.launchFree?.on);}}).catch(()=>{/* Without the answer the row says the rate only. */});return()=>{live=false;};},[]);
 const freeDate=freeUntil>now?new Date((freeUntil+ZONE)*1000):null;
 const fee=freeDate?t('Бесплатно до {d} {m}',{d:freeDate.getUTCDate(),m:t(MONTHS[freeDate.getUTCMonth()])}):t('{rate} с принятой уборки · раз в неделю с карты',{rate:String((rate||500)/100).replace('.',',')+'%'});
 const next=w.tomorrow.map(j=>clock(Number(j.start))).join(t(' и '));
 const from=new Date((w.monday*DAY)*1000),to=new Date(((w.monday+6)*DAY)*1000);
 const range=from.getUTCMonth()===to.getUTCMonth()?from.getUTCDate()+'–'+to.getUTCDate()+' '+t(MONTHS[to.getUTCMonth()]):from.getUTCDate()+' '+t(MONTHS[from.getUTCMonth()])+' – '+to.getUTCDate()+' '+t(MONTHS[to.getUTCMonth()]);
 // D-094 (Clubhouse «estimated», Wolt): the assigned cleanings of this week not yet done are «ожидается», each a row in
 // «Впереди»; an empty week with one of them is not «0 ₸ · 0 уборок» and «Первая уборка».
 const ahead=jobs.filter(j=>j.assigned_to===userId&&Number(j.fee)>0&&!['open','completed','cancelled','canceled','expired'].includes(String(j.status))&&dayOf(Number(j.start))>=dayOf(now)&&dayOf(Number(j.start))<w.monday+7).sort((a,b)=>Number(a.start)-Number(b.start));
 const aheadSum=ahead.reduce((s,j)=>s+(Number(j.fee)||0),0),planned=DAYS.map((_,i)=>ahead.filter(j=>dayOf(Number(j.start))===w.monday+i).reduce((s,j)=>s+(Number(j.fee)||0),0));
 const p=period==='week'?{caption:range,sum:w.sum,count:w.count,hours:w.hours,rating:w.rating,late:w.late,got:w.got,paid:w.paid,bars:w.days.map((v,i)=>({label:t(DAYS[i]),value:v,now:i===w.todayIndex,plan:planned[i]}))}:periodStats(jobs,userId,now,period,back);
 const expect=period==='week'&&!p.sum&&aheadSum>0;
 const facts=expect?t('получено {v}',{v:tenge(p.got)})+' · '+t(forms(ahead.length,'{n} уборка впереди','{n} уборки впереди','{n} уборок впереди'),{n:ahead.length}):[t(forms(p.count,'{n} уборка','{n} уборки','{n} уборок'),{n:p.count}),t('{v} ч работы',{v:String(Math.round(p.hours*10)/10).replace('.',',')}),p.rating?'★ '+p.rating.toFixed(1).replace('.',','):'',p.count?(p.late?t('опозданий: {n}',{n:p.late}):t('без опозданий')):''].filter(Boolean).join(' · ');
 // D-094: «Рядом N» counts the open jobs of the cleaner's city, as the map does (MapHome nearby), not of the whole country.
 const open=jobs.filter(j=>j.status==='open'&&Number(j.fee)>0&&(!city||String(j.city||'').toLocaleLowerCase('ru').includes(city.trim().toLocaleLowerCase('ru')))),cheapest=open.length?Math.min(...open.map(j=>Number(j.fee))):3000,top=Math.max(1,...p.bars.map(b=>b.value),...(period==='week'?planned:[]));
 // Waiting for the owners' money, newest first: each cleaning with its object, its date and «Напомнить».
 const owed=jobs.filter(j=>j.assigned_to===userId&&j.status==='completed'&&Number(j.fee)>0&&!j.payment_received_at&&j.guarantee!=='paid').sort((a,b)=>Number(b.completed_at||b.end)-Number(a.completed_at||a.end));
 const pic=(j:Row)=>{try{const v=Array.isArray(j.property_photos)?j.property_photos:JSON.parse(j.property_photos||'[]');return String(v[0]||'');}catch{return '';}};
 const dayName=(at:number)=>{const d=new Date((at+ZONE)*1000);return d.getUTCDate()+' '+t(MONTHS[d.getUTCMonth()]);};
 const row=(title:string,value:string,note?:string,right?:React.ReactNode,last=false)=><View style={[e.row,last&&e.rowLast]}><View style={e.grow}><Text style={e.rowTitle}>{title}</Text>{!!note&&<Text numberOfLines={1} style={e.note}>{note}</Text>}</View>{!!value&&<Text style={e.rowValue}>{value}</Text>}{right}</View>;
 return <View style={e.box}>
  <View accessibilityRole="tablist" style={e.seg}>{([['week',t('Неделя')],['month',t('Месяц')],['year',t('Год')]] as [Period,string][]).map(([id,title])=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:period===id}} onPress={()=>pick(id)} style={[e.segItem,period===id&&e.segOn]}><Text style={[e.segText,period===id&&e.segTextOn]}>{title}</Text></Pressable>)}</View>
  <View style={e.head}>{period==='week'?<Text style={e.caption}>{p.caption}</Text>:<View style={e.stepRow}>
   <Pressable accessibilityRole="button" accessibilityLabel={period==='month'?t('Прошлый месяц'):t('Прошлый год')} hitSlop={8} onPress={()=>setBack(back+1)} style={({pressed})=>[e.step,pressed&&{opacity:.6}]}><Text style={e.stepText}>‹</Text></Pressable>
   <Text style={e.caption}>{p.caption}</Text>
   {back>0&&<Pressable accessibilityRole="button" accessibilityLabel={period==='month'?t('Следующий месяц'):t('Следующий год')} hitSlop={8} onPress={()=>setBack(back-1)} style={({pressed})=>[e.step,pressed&&{opacity:.6}]}><Text style={e.stepText}>›</Text></Pressable>}</View>}<View style={e.sumRow}><Text accessibilityRole="header" style={e.sum}>{tenge(expect?aheadSum:p.sum)}</Text>{expect&&<Text style={e.facts}>{t('ожидается')}</Text>}</View><Text style={e.facts}>{facts}</Text></View>
  <View style={e.bars} accessibilityLabel={t('По дням: {v}',{v:p.bars.map(b=>b.label+' '+tenge(b.value)).join(', ')})}>
   {p.bars.map((b,i)=><View key={i} style={e.col}><View style={e.track}>{b.value>0&&<Text numberOfLines={1} style={e.barSum}>{String(Math.round(b.value)).replace(/\B(?=(\d{3})+(?!\d))/g,' ')}</Text>}{b.value>0?<View style={[e.bar,{height:Math.max(8,Math.round(64*b.value/top))}]}/>:Number((b as {plan?:number}).plan)>0?<View style={[e.barPlan,{height:Math.max(24,Math.round(64*Number((b as {plan?:number}).plan)/top))}]}/>:<View style={e.barZero}/>}</View><Text numberOfLines={1} style={[e.day,b.now&&e.dayNow]}>{b.label}</Text></View>)}
  </View>
  {kaspi===false&&<View style={e.warn}><Image source={menuIcons.alert} style={e.warnIcon} accessibilityIgnoresInvertColors/><View style={e.grow}><Text style={e.warnTitle}>{t('Kaspi не указан')}</Text><Text style={e.warnText}>{/* Q-1033: only what is owed now, not the cleanings still ahead. */w.owed?t('Владелец не сможет перевести {v}',{v:tenge(w.owed)}):t('Владельцам некуда перевести оплату за следующие уборки')}</Text></View>
   {!!onKaspi&&<Pressable accessibilityRole="button" accessibilityLabel={t('Указать Kaspi')} onPress={onKaspi} style={({pressed})=>[e.near,pressed&&{opacity:.7}]}><Text style={e.nearText}>{t('Указать')}</Text></Pressable>}</View>}
  {period==='week'&&ahead.length>0&&<View>
   <Text style={e.group}>{t('ВПЕРЕДИ · {v}',{v:tenge(aheadSum)})}</Text>
   {ahead.map(j=><View key={j.id} style={e.row}>
    <View style={e.when}><Text style={e.rowTitle}>{clock(Number(j.start))}</Text><Text numberOfLines={1} style={e.note}>{dayOf(Number(j.start))===dayOf(now)?t('сегодня'):dayOf(Number(j.start))===dayOf(now)+1?t('завтра'):dayName(Number(j.start))}</Text></View>
    <View style={e.grow}><Text numberOfLines={1} style={e.rowTitle}>{j.title}</Text>{!!j.status_label&&<Text numberOfLines={1} style={e.note}>{String(j.status_label)}</Text>}</View>
    <Text style={e.rowValue}>{tenge(Number(j.fee))}</Text>
   </View>)}
  </View>}
  {!p.sum&&!p.count&&!owed.length&&!ahead.length&&<View style={e.status}>
   <Text style={e.title}>{t('Первая уборка — от {v}',{v:tenge(cheapest)})}</Text>
   <Text style={e.statusText}>{open.length?t(forms(open.length,'Рядом {n} задание.','Рядом {n} задания.','Рядом {n} заданий.'),{n:open.length})+' ':''}{t('Владелец платит вам на Kaspi сразу после приёмки.')}</Text>
   {!!onNear&&<Pressable accessibilityRole="button" onPress={onNear} style={({pressed})=>[e.near,pressed&&{opacity:.7}]}><Text style={e.nearText}>{t('Задания рядом')}</Text></Pressable>}
  </View>}
  {owed.length>0&&<View>
   <Text style={e.group}>{t('ЖДЁТ ОПЛАТЫ · {v}',{v:tenge(w.owed)})}</Text>
   {owed.map(j=><View key={j.id} style={e.row}>
    <View style={e.thumb}>{!!pic(j)&&<Photo id={pic(j)} alt={t('{title}, фото',{title:String(j.title||'')})} fill/>}</View>
    <View style={e.grow}><Text numberOfLines={1} style={e.rowTitle}>{j.title}</Text><Text numberOfLines={1} style={e.note}>{dayName(Number(j.completed_at||j.end))+' · '+t('принята владельцем')}</Text></View>
    <View style={e.owedSide}><Text style={e.rowValue}>{tenge(Number(j.fee))}</Text>{!!onRemind&&<Pressable accessibilityRole="button" accessibilityLabel={t('Напомнить владельцу: {v}',{v:String(j.title||'')})} onPress={()=>kaspi===false&&onKaspi?onKaspi():onRemind(String(j.id))} hitSlop={6} style={({pressed})=>pressed&&{opacity:.6}}><Text style={e.remind}>{kaspi===false&&onKaspi?t('Сначала Kaspi'):t('Напомнить')}</Text></Pressable>}</View>
   </View>)}
  </View>}
  <View>
   {row(t('Получено от владельцев'),tenge(p.got),p.paid?t(forms(p.paid,'{n} уборка','{n} уборки','{n} уборок'),{n:p.paid}):undefined)}
   {/* Q-532: the commission of the period as a sum, and the row opens «Оплата услуг» with the charges. */}
   {(()=>{const cut=freeDate||!charging?0:Math.round(p.sum*(rate||500)/10000),body=row(t('Комиссия сервиса'),cut>0?tenge(cut):'',fee,onBilling?<Text style={e.chev}>›</Text>:undefined);return onBilling?<Pressable accessibilityRole="button" accessibilityLabel={t('Комиссия сервиса')+'. '+t('Оплата услуг')} onPress={onBilling} style={({pressed})=>pressed&&{opacity:.6}}>{body}</Pressable>:body;})()}
   {row(w.tomorrow.length?t('Завтра уборок: {n}',{n:w.tomorrow.length}):t('Завтра свободно'),'',next||t('Возьмите уборку на завтра'),!w.tomorrow.length&&!!onNear?<Pressable accessibilityRole="button" accessibilityLabel={t('Задания')} onPress={onNear} style={({pressed})=>[e.outline,pressed&&{opacity:.6}]}><Text style={e.outlineText}>{t('Задания')}</Text></Pressable>:undefined,true)}
  </View>
 </View>;
}

const e=StyleSheet.create({
 chev:{...type.subtitle,color:C.lineStrong,marginLeft:8},
 stepRow:{flexDirection:'row',alignItems:'center',gap:12},step:{minWidth:32,minHeight:32,alignItems:'center',justifyContent:'center'},stepText:{...type.subtitle,color:C.ink},
 box:{gap:16},
 head:{gap:2},
 caption:{...type.label,color:C.muted},
 sum:{...type.display,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 facts:{...type.label,color:C.muted},
 bars:{flexDirection:'row',alignItems:'flex-end',gap:8},sumRow:{flexDirection:'row',alignItems:'baseline',gap:8},when:{width:64},barPlan:{width:'100%',borderRadius:T.radius.sm,borderWidth:1.5,borderStyle:'dashed',borderColor:C.ink},
 seg:{flexDirection:'row',padding:4,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt},segItem:{flex:1,minHeight:40,borderRadius:T.radius.sm,alignItems:'center',justifyContent:'center'},segOn:{backgroundColor:C.surface},segText:{...type.label,color:C.muted},segTextOn:{color:C.ink,fontWeight:'600'},
 barSum:{...type.caption,color:C.ink,fontWeight:'600',textAlign:'center',marginBottom:4,fontVariant:['tabular-nums']},barZero:{height:4,backgroundColor:C.line},
 warn:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},warnIcon:{width:20,height:20,tintColor:C.ink},warnTitle:{...type.label,color:C.ink,fontWeight:'600'},warnText:{...type.label,color:C.ink},
 thumb:{width:40,height:40,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},owedSide:{alignItems:'flex-end',gap:2},remind:{...type.caption,color:C.muted,fontWeight:'600'},
 outline:{minHeight:40,paddingHorizontal:16,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},outlineText:{...type.label,color:C.ink,fontWeight:'600'},
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginBottom:4},rowTitle:{...type.body,color:C.ink},rowValue:{...type.body,color:C.ink,fontVariant:['tabular-nums']},
 near:{alignSelf:'flex-start',minHeight:40,paddingHorizontal:16,borderRadius:T.radius.full,backgroundColor:C.ink,justifyContent:'center'},nearText:{...type.label,color:C.surface,fontWeight:'600'},
 col:{flex:1,alignItems:'center',gap:8},
 track:{height:88,width:'100%',justifyContent:'flex-end'},
 bar:{width:'100%',borderRadius:T.radius.sm,backgroundColor:C.ink},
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
