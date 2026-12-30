import {t} from '../../lib/i18n';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {s,C,type} from './styles';
import {money,uid,type Row} from './model';
import {isHourlyVenue,isBanquet} from '../../lib/listings';
import {recordSpan} from '../../lib/record-span';
import {clock as hm,lengthDelta,moneyDelta} from '../../lib/change-words';
import {settleStay,stayFromInterval,stayInterval,stayLimits,stayStamp,type StayChoice,type StayMode} from '../../lib/stay-choice';
import {useActivityClock} from './ActivityTimer';
import {Days,GuestsRow,HallTimes,Stepper,StayWhen} from './StayRequest';
import {venueHours} from '../../lib/venue-hours';
import {PopSheet} from './PopSheet';
import {SwipeConfirm} from './SwipeConfirm';
import {Thinking} from './Thinking';
// The kind decides what may change (audit of 2026-11-22, lib/service.ts kindMode): a bath stays by the hour, a hall
// moves only to another of its own times of events (lib/venue-hours.ts) on another day.
const minutesOf=(at:number)=>Math.round(((at+18000)%86400)/60);
// «Изменить бронь» on its own sheet (board «Экраны старой версии», 2026-11-26, as the change of a trip in Airbnb): the same
// choice of days and hours as in the request, the guests, the new price in one line, and «Проведите» at the bottom.
// The tariff stays the booking's own; nothing is typed as a date. The reason the server keeps is written from the choice.
export function BookingChanges({booking:b,capacity=0,role,busy,editing,extend=false,onEditing,onQuote,onPropose,onDecide,onReview}:{booking:Row;capacity?:number;role:string;extend?:boolean;busy:boolean;editing:boolean;onEditing:(open:boolean)=>void;onQuote:(body:Row)=>Promise<Row>;onPropose:(body:Row)=>void;onDecide:(id:string,action:string)=>void;onReview?:(id:string)=>void}){
 const bath=isHourlyVenue(b.property_type),hall=isBanquet(b.property_type),inside=!!b.terms?.actual_checkin;
 const mode:StayMode=bath?'hourly':hall?'daily':b.terms?.billing_mode==='legacy'?'daily':(b.terms?.billing_mode||'daily');
 // The booking's own hours stand for the owner's check-in and check-out: a night keeps them.
 const policy={checkin_minutes:minutesOf(b.start),checkout_minutes:minutesOf(b.end),min_hours:1};
 const clock=useActivityClock(),now=clock||Math.floor(Date.now()/1000);
 const first=()=>stayFromInterval(mode,b.start,b.end,policy),base=first();
 const [choice,setChoice]=useState<StayChoice>(first),[guests,setGuests]=useState(Number(b.guests)||1),[discount,setDiscount]=useState(Number(b.terms?.discount_percent)||0);
 // A hall moves to another of its own times (lib/venue-hours.ts); the booked time is always one of the choices.
 const sessions=useMemo(()=>{if(!hall)return [];const list=venueHours(b.property_type,b.policy?.venue_hours??b.venue_hours)?.sessions||[],from=Math.floor(((b.start+18000)%86400)/60),to=from+Math.round((b.end-b.start)/60);
  return list.some(x=>x.from===from&&x.to===to)?list:[{label:t('Как сейчас'),from,to},...list];},[hall,b.start,b.end,b.property_type]);
 const [slot,setSlot]=useState(()=>{const from=Math.floor(((b.start+18000)%86400)/60);return Math.max(0,sessions.findIndex(x=>x.from===from&&x.to-x.from===Math.round((b.end-b.start)/60)));});
 const [q,setQuote]=useState<Row|null>(null),[error,setError]=useState(''),[checking,setChecking]=useState(false),[key,setKey]=useState(uid),[touched,setTouched]=useState(false),[late,setLate]=useState(0),round=useRef(0);
 // Q-846: «Продлить» after the checkout time opens with one more hour (one more day) already chosen and priced, so the
 // guest still inside only swipes it to the owner.
 useEffect(()=>{if(editing){const f=first(),more=extend&&inside;setChoice(more?{...f,count:Math.min(stayLimits(mode,policy).max,f.count+1)}:f);setTouched(more);setLate(0);setGuests(Number(b.guests)||1);setQuote(null);setError('');setKey(uid());}},[editing]);
 const change=(next:Partial<StayChoice>)=>{
  setTouched(true);
  if(inside){const limits=stayLimits(mode,policy);setChoice({...choice,count:Math.min(limits.max,Math.max(limits.min,next.count??choice.count))});return;}
  setChoice(settleStay({...choice,...next,mode},policy,now));
 };
 // Until the guest moves something, the booking keeps its own minutes (the strip of times goes by half-hours).
 const span=()=>{
  if(!touched)return {start:b.start,end:b.end};
  if(hall){const x=sessions[slot]||sessions[0];return {start:choice.day+x.from*60,end:choice.day+x.to*60};}
  // A night moves from the booking's own dates: an arrival after midnight belongs to the night before (lib/rental-policy.ts
  // nightOf), so the nights are counted from the booked checkout, and a late checkout adds hours priced as extra hours.
  if(mode==='nightly'){const shift=inside?0:choice.day-base.day,more=(choice.count-base.count)*86400+late*3600;return {start:b.start+shift,end:b.end+shift+more};}
  // Extended from the booked checkout, not from the arrival (Q-367): a day booked 10:39 to 08:39 the day after gained
  // 26 hours for one day's price, right into the next guest's arrival.
  if(inside){const unit=mode==='hourly'?3600:86400;return {start:b.start,end:b.end+(choice.count-base.count)*unit};}
  return stayInterval(choice,policy);
 };
 const {start,end}=span(),same=start===b.start&&end===b.end&&guests===(Number(b.guests)||1)&&discount===(Number(b.terms?.discount_percent)||0);
 const reason=(role==='owner'?t('Владелец предлагает'):t('Гость предлагает'))+': '+recordSpan(start,end)+(guests!==(Number(b.guests)||1)?', '+t('гостей: {n}',{n:guests}):'')+'.';
 const body=()=>({start:stayStamp(start),end:stayStamp(end),billingMode:mode,guests,discountPercent:discount,reason});
 // The new price comes by itself, as in the request: a moment after the last change.
 useEffect(()=>{
  if(!editing||same){setQuote(null);setError('');return;}
  const id=++round.current;setChecking(true);
  const timer=setTimeout(()=>{onQuote(body()).then(v=>{if(id===round.current){setQuote(v);setError('');}}).catch((e:any)=>{if(id===round.current){setQuote(null);setError(e?.message||t('Не удалось рассчитать это время.'));}}).finally(()=>{if(id===round.current)setChecking(false);});},350);
  return()=>clearTimeout(timer);
 },[editing,start,end,guests,discount]);
 const button=(title:string,fn:()=>void,disabled=busy)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={[s.button,s.secondary,disabled&&s.disabled]}><Text style={[s.buttonText,s.secondaryText]}>{title}</Text></Pressable>;
 const other=role==='owner'?t('гостю'):t('владельцу');
 const pending=(b.changes||[]).filter((c:Row)=>c.status==='pending');
 return <>
  {/* Guest audit 2026-12-12 (Q-266, Q-268): one line of what is asked, with the difference, the price and the deadline;
     the owner answers in the decision sheet («Ответить»), which shows «Было» and «Стало». */}
  {pending.length>0&&<View style={{gap:12}}>{pending.map((c:Row)=>{const mine=c.proposer_role===role,length=lengthDelta(b as any,c as any),diff=moneyDelta(b as any,c as any);
   return <View key={c.id} style={s.card}><Text style={s.eventTitle}>{mine?t('Вы просите'):c.proposer_role==='owner'?t('Владелец просит'):t('Гость просит')}</Text><Text style={s.meta}>{recordSpan(c.start,c.end)}{length?' ('+length+')':''} · {money(c.amount)}{diff?' ('+diff+')':''}{c.guests!=null&&Number(c.guests)!==Number(b.guests)?' · '+t('гостей: {from} → {to}',{from:b.guests,to:c.guests}):''}{c.discount_percent?' · '+t('скидка {percent}%',{percent:c.discount_percent}):''}{'\n'}{mine?t('Ждём ответ {who} до {time}. До ответа действует прежнее время.',{who:role==='owner'?t('гостя'):t('владельца'),time:hm(c.expires_at)}):t('Ответьте до {time}. До ответа действует прежнее время.',{time:hm(c.expires_at)})}</Text>{!mine&&onReview?button(t('Ответить'),()=>onReview(c.id)):!mine?<>{button(t('Принимаю даты и стоимость'),()=>onDecide(c.id,'accept'))}{button(t('Отклонить'),()=>onDecide(c.id,'reject'))}</>:null}</View>;})}</View>}
  <PopSheet visible={editing} title={t('Изменить бронь')} onClose={()=>onEditing(false)} footer={<>
   <SwipeConfirm key={key} label={t('Проведите: предложить {who}',{who:other})} disabled={busy||checking||!q||same} onConfirm={()=>{if(q)onPropose({...body(),requestKey:key,expectedAmount:q.amount,baseVersion:q.baseVersion,policyVersion:q.policyVersion,acceptTerms:true});}}/>
   <Text style={c.note}>{q?.automatic?t('Продление примут сразу, по разрешению владельца.'):(role==='owner'?t('Гость ответит в течение 15 минут. Деньги не списываются.'):t('Владелец ответит в течение 15 минут. Деньги не списываются.'))}</Text>
  </>}>
   <Text style={c.now}>{t('Сейчас: {v}',{v:recordSpan(b.start,b.end)})}</Text>
   {hall?<><Days label={t('День мероприятия')} value={choice.day} now={now} disabled={busy} onChange={day=>{setTouched(true);setChoice({...choice,day});}}/><HallTimes label={t('Время')} value={slot} sessions={sessions} day={choice.day} now={now} disabled={busy} onChange={v=>{setTouched(true);setSlot(v);}}/></>
    :<StayWhen title={inside?t('Выезд'):t('Когда')} choice={choice} modes={[mode]} policy={policy} now={now} disabled={busy} fixedStart={inside} shown={{start,end}} onChange={change}/>}
   <GuestsRow value={guests} max={Math.max(guests,capacity||20)} disabled={busy} onChange={setGuests}/>
   {mode==='nightly'&&<Stepper label={t('Поздний выезд')} value={late} min={0} max={12} disabled={busy} format={n=>n?t('+{n} ч',{n}):t('нет')} onChange={n=>{setTouched(true);setLate(n);}}/>}
   {role==='owner'&&<Stepper label={t('Скидка')} value={discount} min={0} max={90} step={5} disabled={busy} format={n=>n+'%'} onChange={setDiscount}/>}
   {same?<Text style={c.note}>{t('Выберите новое время или число гостей.')}</Text>
    :checking&&!q?<View style={c.wait}><Thinking size="sm"/><Text style={c.note}>{t('Считаем новую цену…')}</Text></View>
    :error?<Text accessibilityRole="alert" style={c.error}>{error}</Text>
    :q?<View style={[c.price,checking&&{opacity:.5}]}><Text style={c.sum}>{money(q.amount)}</Text><Text style={c.note}>{q.amountDue>0?t('Останется оплатить {due}',{due:money(q.amountDue)}):t('Доплаты нет')}{q.extraHours>0?' · '+t('сверх ночи {hours} ч × {rate}',{hours:q.extraHours,rate:money(q.extraRate)}):''}</Text>{q.cleanerReconfirmation&&<Text style={c.note}>{t('Исполнителю уборки нужно заново согласовать время.')}</Text>}</View>:null}
  </PopSheet>
 </>;
}
const c=StyleSheet.create({
 now:{...type.label,color:C.muted},note:{...type.caption,color:C.muted},error:{...type.label,color:C.danger},
 wait:{flexDirection:'row',alignItems:'center',gap:8},
 price:{gap:4,paddingVertical:12,borderTopWidth:1,borderTopColor:C.line},sum:{...type.title,color:C.ink,fontWeight:'600'},
});
