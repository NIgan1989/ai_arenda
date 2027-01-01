import {dateText,forms,L,t as tr} from '../../lib/i18n';
import {prepayLabel} from '../../lib/prepay';
import {stayQuestions} from '../../lib/stay-path';
import type {HomeAsk} from '../../lib/home-ask';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Thinking} from './Thinking';
import {windowBadge} from '../../lib/window-badge';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {money,type Row} from './model';
import {useActivityClock} from './ActivityTimer';
import {stayFromInterval,defaultStay,settleStay,stayClock,stayDay,stayDays,stayInterval,stayLimits,stayModes,stayRate,stayStamp,stayTimes,stayUnit,type StayChoice,type StayMode} from '../../lib/stay-choice';
import {recordSpan} from '../../lib/record-span';
import {cleaningFits,cleaningStart,type CleaningGap} from '../../lib/cleaning-gap';
import {threadClock} from '../../lib/process-threads';
import {homeKinds,homeMinutes,homeAdvice,homeRooms,HOME_MAX_ROOMS,HOME_MAX_WINDOWS,HOME_MIN_FEE,HOME_FEE_STEP,type HomeKind,type HomeDeal} from '../../lib/home-cleaning';
import {SwipeConfirm} from './SwipeConfirm';
import {bedsLine,isAuto,isBanquet,isHourlyVenue} from '../../lib/listings';
import {venueHours,sessionLine,hhmm,type Session} from '../../lib/venue-hours';
import {CAR_CLASSES,hasClassPrices,minutesWords,servicePrice,servicesOf,type CarClass,type VenueService} from '../../lib/venue-services';
import {OCCASIONS,occasionTitle} from './ai-request';
import {AddressField} from './AddressSuggest';
import {LineRow,PopSheet,SheetPane,useInSheet} from './PopSheet';
// A stay request and a new cleaning on one screen each, built from the same parts as on the site:
// a tariff switch, a strip of days, a row of times and "how many" steppers. Nothing is typed as a date.
const words=(day:number,options:Intl.DateTimeFormatOptions)=>dateText(new Date((day+18000)*1000),{timeZone:'UTC',...options});
const guestsWord=(n:number)=>n+' '+forms(n,'гость','гостя','гостей');
// After «до» the word is always genitive (Q-060): «до 1 гостя», «до 2 гостей».
const modeTitle:Record<StayMode,string>=L({daily:'Сутки',hourly:'Часы',nightly:'Ночь'});
const long=(minutes:number)=>minutes<60?tr('{minutes} мин',{minutes}):tr('{h} ч',{h:String(minutes/60).replace('.',',')});
export const cleaningTasks=/* i18n */['Сменить бельё и полотенца','Убрать санузел и кухню','Помыть полы','Вынести мусор','Пополнить расходники'];
export function Days({label,value,now,disabled,onChange}:{label:string;value:number;now:number;disabled:boolean;onChange:(day:number)=>void}){
 const today=stayDay(now),days=stayDays(now,21),all=days.includes(value)?days:[value,...days];
 return <View style={p.field}><Text style={p.label}>{label}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={p.strip}>{all.map(day=>{const on=day===value;return <Pressable key={day} accessibilityRole="radio" accessibilityState={{selected:on,disabled}} accessibilityLabel={words(day,{weekday:'long',day:'numeric',month:'long'})} disabled={disabled} onPress={()=>onChange(day)} style={[p.day,on&&p.on]}><Text style={[p.daySmall,on&&p.onText]}>{day===today?tr('сегодня'):day===today+86400?tr('завтра'):words(day,{weekday:'short'})}</Text><Text style={[p.dayNumber,on&&p.onText]}>{words(day,{day:'numeric'})}</Text><Text style={[p.daySmall,on&&p.onText]}>{words(day,{month:'short'}).replace('.','')}</Text></Pressable>;})}</ScrollView></View>;
}
// earliest/latest (Q-745): the hours a cleaning at home may start in, so that it ends before the night (23:00–08:00).
export function Times({label,value,day,now,disabled,onChange,earliest=0,latest=24*60}:{label:string;value:number;day:number;now:number;disabled:boolean;onChange:(minutes:number)=>void;earliest?:number;latest?:number}){
 const times=stayTimes(day,now).filter(m=>m>=earliest&&m<=latest),all=times.includes(value)?times:[value,...times],scroll=useRef<ScrollView>(null),index=Math.max(0,all.indexOf(value));
 // The chosen time is brought into view once, when the row opens or the day changes.
 useEffect(()=>{const timer=setTimeout(()=>scroll.current?.scrollTo({x:Math.max(0,index-1)*80,animated:false}),0);return()=>clearTimeout(timer);},[day]);
 return <View style={p.field}><Text style={p.label}>{label}</Text><ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={p.strip}>{all.map(m=>{const on=m===value;return <Pressable key={m} accessibilityRole="radio" accessibilityState={{selected:on,disabled}} accessibilityLabel={stayClock(m)} disabled={disabled} onPress={()=>onChange(m)} style={[p.time,on&&p.on]}><Text style={[p.timeText,on&&p.onText]}>{stayClock(m)}</Text></Pressable>;})}</ScrollView></View>;
}
export function Stepper({label,value,min,max,step=1,disabled,format,onChange}:{label:string;value:number;min:number;max:number;step?:number;disabled:boolean;format:(n:number)=>string;onChange:(n:number)=>void}){
 const less=disabled||value-step<min,more=disabled||value+step>max;
 return <View style={p.field}><Text style={p.label}>{label}</Text><View style={p.stepper}><Pressable accessibilityRole="button" accessibilityLabel={tr('{label}: меньше',{label})} accessibilityState={{disabled:less}} disabled={less} onPress={()=>onChange(value-step)} style={[p.stepButton,less&&p.dim]}><Text style={p.stepSign}>−</Text></Pressable><Text accessibilityLiveRegion="polite" style={p.stepValue}>{format(value)}</Text><Pressable accessibilityRole="button" accessibilityLabel={tr('{label}: больше',{label})} accessibilityState={{disabled:more}} disabled={more} onPress={()=>onChange(value+step)} style={[p.stepButton,more&&p.dim]}><Text style={p.stepSign}>+</Text></Pressable></View></View>;
}
export function Segments<V extends string>({label,value,options,disabled,onChange}:{label:string;value:V;options:{id:V;title:string;note?:string}[];disabled:boolean;onChange:(value:V)=>void}){
 return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={p.segments}>{options.map(o=>{const on=o.id===value;return <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{selected:on,disabled}} disabled={disabled} onPress={()=>onChange(o.id)} style={[p.segment,on&&p.segmentOn]}><Text numberOfLines={1} style={[p.segmentTitle,on&&{color:C.accent}]}>{o.title}</Text>{!!o.note&&<Text numberOfLines={1} style={p.segmentNote}>{o.note}</Text>}</Pressable>;})}</View>;
}
export function Send({title,disabled,busy,onPress}:{title:string;disabled:boolean;busy:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[p.send,disabled&&p.sendOff,pressed&&p.dim]}>{busy?<Thinking color={C.onAccent}/>:<Text style={[p.sendText,disabled&&{color:C.muted}]}>{title}</Text>}</Pressable>;
}
const Closed=({text,note}:{text:string;note:string})=><View style={p.card}><Text style={p.closed}>{text}</Text><Text style={p.note}>{note}</Text></View>;
// «Когда» of a stay as one row: «27 ноября, 14:00 → 28 ноября, 14:00 ›». A tap opens its own sheet with the tariff, the
// strip of days, the row of times and how many. The same picker serves the request and a change of a booking
// (board «Экраны старой версии», rule 6: one choice of time everywhere). fixedStart: the guest is already in, only the
// length may change.
export function StayWhen({choice,modes,policy,now,disabled,onChange,rate,fixedStart=false,title=tr('Когда'),shown}:{choice:StayChoice;modes:StayMode[];policy:Row;now:number;disabled:boolean;onChange:(next:Partial<StayChoice>)=>void;rate?:(mode:StayMode)=>number;fixedStart?:boolean;title?:string;shown?:{start:number;end:number}}){
 const [open,setOpen]=useState(false),span=shown||stayInterval(choice,policy),limits=stayLimits(choice.mode,policy);
 return <>
  <LineRow title={title} value={recordSpan(span.start,span.end)} disabled={disabled} onPress={()=>setOpen(true)}/>
  <PopSheet visible={open} title={title} onClose={()=>setOpen(false)} footer={<Send title={tr('Готово')} disabled={false} busy={false} onPress={()=>setOpen(false)}/>}>
   {modes.length>1&&!fixedStart&&<Segments label={tr('Тариф')} value={choice.mode} disabled={disabled} onChange={mode=>onChange({mode})} options={modes.map(mode=>({id:mode,title:modeTitle[mode],note:rate?money(rate(mode)):undefined}))}/>}
   {fixedStart?<Text style={p.fixed}>{tr('Заезд: {v}',{v:recordSpan(span.start)})}</Text>:<><Days label={tr('Заезд')} value={choice.day} now={now} disabled={disabled} onChange={day=>onChange({day})}/>{choice.mode==='nightly'?<Text style={p.fixed}>{tr('Заезд в {from}, выезд в {to}',{from:stayClock(policy.checkin_minutes??840),to:stayClock(policy.checkout_minutes??720)})}</Text>:<Times label={tr('Время заезда')} value={choice.time} day={choice.day} now={now} disabled={disabled} onChange={time=>onChange({time})}/>}</>}
   <Stepper label={choice.mode==='hourly'?tr('Сколько часов'):choice.mode==='nightly'?tr('Сколько ночей'):tr('Сколько суток')} value={choice.count} min={limits.min} max={limits.max} disabled={disabled} format={n=>n+' '+stayUnit(choice.mode,n)} onChange={count=>onChange({count})}/>
   <Text style={p.note}>{tr('Выезд: {v}. Время Казахстана.',{v:recordSpan(span.end)})}</Text>
  </PopSheet>
 </>;
}
// «Гости · 2 гостя ›»: the count on its own small sheet, as «Кто?» in Airbnb.
export function GuestsRow({value,max,step=1,disabled,onChange}:{value:number;max:number;step?:number;disabled:boolean;onChange:(n:number)=>void}){
 const [open,setOpen]=useState(false);
 return <>
  <LineRow title={tr('Гости')} value={guestsWord(value)} disabled={disabled} onPress={()=>setOpen(true)}/>
  <PopSheet visible={open} title={tr('Гости')} onClose={()=>setOpen(false)} footer={<Send title={tr('Готово')} disabled={false} busy={false} onPress={()=>setOpen(false)}/>}>
   <Stepper label={tr('Сколько гостей')} value={value} min={1} max={max} step={1} disabled={disabled} format={guestsWord} onChange={onChange}/>{step>1&&<View style={p.tasks}>{[-step,step].map(d=>{const next=Math.min(max,Math.max(1,value+d)),off=disabled||next===value;return <Pressable key={d} accessibilityRole="button" accessibilityState={{disabled:off}} disabled={off} onPress={()=>onChange(next)} style={[p.task,off&&p.dim]}><Text style={p.taskText}>{(d>0?'+':'−')+step}</Text></Pressable>;})}</View>}
   <Text style={p.note}>{tr('Не больше {guests}.',{guests:guestsWord(max)})}</Text>
  </PopSheet>
 </>;
}
// The stay a request opens with: from the search the place was found by, or from a booking check being changed.
export type StayStart={mode?:StayMode;start?:number;end?:number;guests?:number;occasion?:string};
// A hall's own times of events (lib/venue-hours.ts): «Той 15:00–24:00», «Поминки, 1-й заход 12:00–13:30»…
// The first still ahead: a time that has begun today gives way to the next one, then to the next day's first.
function settleSession(day:number,idx:number,now:number,sessions:Session[]):{day:number;idx:number}{
 const ahead=(d:number,i:number)=>d+sessions[i].from*60>now;
 if(!sessions.length)return {day,idx:0};
 if(sessions[idx]&&ahead(day,idx))return {day,idx};
 const later=sessions.findIndex((_,i)=>ahead(day,i));if(later>=0)return {day,idx:later};
 return {day:Math.max(day+86400,stayDay(now)+86400),idx:0};
}
// A list of the hall's times, one per row: there can be more of them than fit a segmented row.
// Q-838: `taken` marks the times of the day already booked (with the break after them), grey with «занято».
export function HallTimes({label,value,sessions,day,now,disabled,onChange,taken=[]}:{label:string;value:number;sessions:Session[];day:number;now:number;disabled:boolean;onChange:(i:number)=>void;taken?:number[]}){
 return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={p.hallTimes}>{sessions.map((s,i)=>{const on=i===value,gone=day+s.from*60<=now||taken.includes(i);return <Pressable key={i} accessibilityRole="radio" accessibilityLabel={sessionLine(s)} accessibilityState={{selected:on,disabled:disabled||gone}} disabled={disabled||gone} onPress={()=>onChange(i)} style={[p.hallTime,on&&p.hallTimeOn,gone&&p.hallTimeGone]}><Text style={[p.hallTimeTitle,on&&p.hallTimeTitleOn]}>{tr(s.label)}</Text><Text style={[p.hallTimeNote,on&&p.hallTimeTitleOn]}>{taken.includes(i)?tr('занято'):hhmm(s.from)+'–'+hhmm(s.to)}</Text></Pressable>;})}</View>;
}
// A request without the chat (2026-11-27): a home by the tariff, days, times and guests; a bath by the hour; a hall or
// a cafe by one of its own times of events, with what it is taken for and how many come (server lib/service.ts kindMode).
export function StayRequest({property,initial,busy,done,result,onQuote,onSlots,onConfirm}:{property:Row;initial?:StayStart;busy:boolean;done?:boolean;result?:string;onQuote:(body:Row)=>Promise<Row>;onSlots?:(body:Row)=>Promise<Row>;onConfirm:(body:Row)=>void}){
 const policy=property.policy||{},type=String(property.details?.type||property.type||''),hall=isBanquet(type),bath=isHourlyVenue(type);
 const modes=useMemo<StayMode[]>(()=>bath?['hourly']:hall?['daily']:stayModes(property),[bath,hall,property.price,policy.hourly_price,policy.nightly_price]);
 const clock=useActivityClock(),[opened]=useState(()=>Math.floor(Date.now()/1000)),now=clock||opened;
 // A hostel bed or a room of a card of many alike: a company takes several of them at once (server bookingQuote «beds»).
 const one=Math.max(1,Number(property.capacity)||(hall?100:1)),many=!hall&&!bath?Math.max(1,Number(property.units?.total)||1):1;
 const cap=one*many,least=hall?Math.max(0,Number(policy.included_guests)||0):0;
 const [choice,setChoice]=useState<StayChoice>(()=>{
  const mode:StayMode=initial?.mode&&modes.includes(initial.mode)?initial.mode:modes[0];
  const from=initial?.start&&initial?.end&&initial.start>opened?stayFromInterval(mode,initial.start,initial.end,policy):defaultStay(mode,policy,opened);
  return settleStay({...from,mode},policy,opened);
 });
 // The stay of the search or of the booking being changed is kept as it was (a late arrival on a night too) until
 // the guest changes it: a choice of tariff, day and time cannot always say it (Codex, PR #284).
 const [kept,setKept]=useState<{start:number;end:number}|null>(()=>!hall&&initial?.start&&initial?.end&&initial.start>opened&&initial.end>initial.start?{start:initial.start,end:initial.end}:null);
 const sessions=useMemo(()=>hall?venueHours(type,policy.venue_hours)?.sessions||[]:[],[hall,type,policy.venue_hours]);
 // The search's time picks the hall's time that starts closest to it (a memorial meal at noon, a той in the evening).
 const [when,setWhen]=useState(()=>{const start=initial?.start&&initial.start>opened?initial.start:0,day=start?stayDay(start):stayDay(opened)+86400,minute=start?(start-day)/60:18*60;
  const idx=sessions.reduce((best,x,i)=>Math.abs(x.from-minute)<Math.abs((sessions[best]?.from??1e9)-minute)?i:best,0);return settleSession(day,idx,opened,sessions);});
 const [occasion,setOccasion]=useState(()=>OCCASIONS.some(([id])=>id===initial?.occasion)?String(initial!.occasion):'');
 const [guests,setGuests]=useState(()=>Math.min(cap,Math.max(1,Number(initial?.guests)||(hall?Math.min(cap,least||20):1))));
 const [quote,setQuote]=useState<Row|null>(null),[checking,setChecking]=useState(false),[error,setError]=useState(''),[sheet,setSheet]=useState<''|'price'|'risk'|'how'|'when'|'occasion'|'start'|'rules'|'service'>('');
 // A car place (2026-11-28): the guest picks a service, it takes its own minutes, and names the car and its number.
 const services=useMemo<VenueService[]>(()=>servicesOf(property.details),[property.details]);
 const [serviceIdx,setServiceIdx]=useState(0),[car,setCar]=useState(''),service=services[serviceIdx]||null;
 // «Цена по классу машины» and «очередь»: the class sets the price; only the free starts of the day are offered.
 const [carClass,setCarClass]=useState<CarClass>('car'),classed=hasClassPrices(services);
 const [slotDay,setSlotDay]=useState(0),[slots,setSlots]=useState<number[]|null>(null);
 const picked=sessions[when.idx],first=kept||stayInterval(choice,policy);
 const span=hall&&picked?{start:when.day+picked.from*60,end:when.day+picked.to*60}:service?{start:first.start,end:first.start+service.minutes*60}:first;
 const round=useRef(0),body=()=>({propertyId:property.id,start:stayStamp(span.start),end:stayStamp(span.end),guests,billingMode:hall?'daily':choice.mode,...(hall?{occasion:occasion||'other'}:{}),...(service?{service:service.name,car:car.trim(),carClass}:{})});
 const change=(next:Partial<StayChoice>)=>{setKept(null);const mode=next.mode||choice.mode,first=defaultStay(mode,policy,now);setChoice(settleStay(next.mode&&next.mode!==choice.mode?{...first,day:choice.day,...(mode==='hourly'&&choice.day!==first.day?{time:policy.checkin_minutes??840}:{})}:{...choice,...next},policy,now));};
 useEffect(()=>{
  if(done)return;const id=++round.current;setChecking(true);
  const timer=setTimeout(()=>{onQuote(body()).then(value=>{if(id===round.current){setQuote(value);setError('');}}).catch(e=>{if(id===round.current){setQuote(null);setError(e?.message||tr('Не удалось проверить это время.'));}}).finally(()=>{if(id===round.current)setChecking(false);});},350);
  return()=>clearTimeout(timer);
 },[choice.mode,choice.day,choice.time,choice.count,when.day,when.idx,occasion,guests,done,kept,serviceIdx,carClass]);
 // Q-838: which of the hall's times of the chosen day are already taken, asked once per day (a quote for each time):
 // the guest sees «занято» before the swipe, not «Этот интервал уже занят» after it.
 const [taken,setTaken]=useState<number[]>([]);
 useEffect(()=>{
  if(done||!hall||!sessions.length)return;let live=true;setTaken([]);
  Promise.all(sessions.map((x,i)=>when.day+x.from*60<=now?Promise.resolve(-1):onQuote({propertyId:property.id,start:stayStamp(when.day+x.from*60),end:stayStamp(when.day+x.to*60),guests,billingMode:'daily',occasion:occasion||'other'}).then(()=>-1).catch(e=>/занят/i.test(String(e?.ru||e?.message||''))?i:-1)))
   .then(list=>{if(live)setTaken(list.filter(i=>i>=0));});
  return()=>{live=false;};
 },[hall,when.day,sessions,done]); // eslint-disable-line react-hooks/exhaustive-deps
 // The free starts of the chosen day for the chosen service; a start that is taken moves to the first free one.
 const day=slotDay||stayDay(span.start);
 useEffect(()=>{
  if(done||!service||!onSlots)return;let live=true;setSlots(null);
  onSlots({propertyId:property.id,service:service.name,day}).then(v=>{if(!live)return;const starts:number[]=(v?.starts||[]).map(Number);setSlots(starts);
   if(starts.length&&!starts.includes(span.start))setKept({start:starts[0],end:starts[0]+service.minutes*60});}).catch(()=>{if(live)setSlots([]);});
  return()=>{live=false;};
 },[service?.name,day,done]);
 if(done)return <Closed text={result||tr('Заявка отправлена')} note={tr('Заявка и её статус доступны в «Мои брони».')}/>;
 // A car place books only a start the day's free times offer: a day with none, or still loading, cannot be sent (Codex, PR #292).
 const slotOk=!service||!onSlots||(!!slots&&slots.includes(span.start));
 // Q-368: the guest already holds this time in another place: said before the swipe, not as a 409 after it.
 const held=quote?.held?String(quote.held.title||''):'';
 const ready=!!quote&&!checking&&!busy&&slotOk&&!held,risky=!property.verified&&!property.demo_owner;
 // The price in one line, as Airbnb: «10 000 ₸ + депозит 5 000 ₸ ›»; what it is made of opens by a tap.
 const priceLine=quote?(Number(quote.beds)>1?tr(type==='hostel'?forms(Number(quote.beds),'{n} место','{n} места','{n} мест'):forms(Number(quote.beds),'{n} номер','{n} номера','{n} номеров'),{n:Number(quote.beds)})+' · ':'')+money(quote.amount)+(quote.policy?.deposit?' + '+tr('депозит {v}',{v:money(quote.policy.deposit)}):''):'';
 const perk=quote?.window?windowBadge(quote.window):quote?.repeat?tr('Скидка постоянного гостя −{n}%',{n:quote.repeat.percent}):'';
 const perGuest=Number(quote?.policy?.extra_guest_price)||0,guestStep=hall&&cap>=40?5:1;
 const dayWord=(day:number)=>day===stayDay(now)?tr('сегодня'):day===stayDay(now)+86400?tr('завтра'):words(day,{day:'numeric',month:'long'});
 return <View style={p.card}>
  <View style={p.head}><Text accessibilityRole="header" style={p.title}>{property.title}</Text><Text style={p.note}>{[property.city,property.district].filter(Boolean).join(', ')}{property.capacity&&!isAuto(type)?' · '+tr('до {guests}',{guests:cap+' '+forms(cap,'гостя','гостей','гостей')}):''}</Text></View>
  {risky&&<LineRow dot={C.warning} title={bath||hall?tr('Место не проверено'):tr('Жильё не проверено')} onPress={()=>setSheet('risk')}/>}
  {hall?<>
   <LineRow title={tr('Когда')} value={dayWord(when.day)+(picked?', '+sessionLine(picked):'')} disabled={busy} onPress={()=>setSheet('when')}/>
   <LineRow title={tr('Повод')} value={occasion?occasionTitle(occasion):tr('Выбрать')} disabled={busy} onPress={()=>setSheet('occasion')}/>
  </>:service?<>
   <LineRow title={tr('Услуга')} value={service.name+' · '+minutesWords(service.minutes)} disabled={busy} onPress={()=>setSheet('service')}/>
   {classed&&<View style={p.field}><Text style={p.label}>{tr('Класс машины')}</Text><View accessibilityRole="radiogroup" style={p.tasks}>{CAR_CLASSES.map(([id,title])=>{const on=id===carClass;return <Pressable key={id} accessibilityRole="radio" accessibilityState={{selected:on,disabled:busy}} disabled={busy} onPress={()=>setCarClass(id)} style={[p.task,on&&p.on]}><Text style={[p.taskText,on&&p.onText]}>{tr(title)}</Text></Pressable>;})}</View></View>}
   <LineRow title={tr('Когда')} value={slots&&!slots.length?tr('Нет свободного времени: выберите другой день'):recordSpan(span.start,span.end)} disabled={busy} onPress={()=>setSheet('start')}/>
   <View style={p.field}><Text style={p.label}>{tr('Машина и номер')}</Text><TextInput accessibilityLabel={tr('Машина и номер')} style={[p.input,p.line]} value={car} onChangeText={setCar} editable={!busy} maxLength={60} autoCapitalize="words" placeholder={tr('Например, Toyota Camry, 123 ABC 14')} placeholderTextColor={C.muted}/></View>
  </>:<StayWhen choice={choice} modes={modes} policy={policy} now={now} disabled={busy} onChange={change} rate={mode=>stayRate(property,mode)} shown={kept||undefined}/>}
  {cap>1&&<GuestsRow value={guests} max={cap} step={guestStep} disabled={busy} onChange={setGuests}/>}
  {/* D-012: the price written out, as Airbnb and Rover do: the days × the rate, the deposit, the total in bold. A tap opens the details. */}
  {quote&&!hall?<Pressable accessibilityRole="button" accessibilityLabel={tr('Цена')+', '+priceLine} disabled={checking} onPress={()=>setSheet('price')} style={({pressed})=>[p.bill,(pressed||checking)&&{opacity:.6}]}>
   <Text style={p.section}>{tr('Цена')}</Text>
   <View style={p.billRow}><Text style={p.billText}>{Number(quote.beds)>1?priceLine.split(' · ')[0]:quote.unitLabel==='начатый час'?tr('{n} ч × {price}',{n:quote.periods,price:money(quote.price)}):quote.periods+' '+tr(quote.unitLabel)+' × '+money(quote.price)}</Text><Text style={p.billText}>{money(quote.amount)}</Text></View>
   {Number(quote.policy?.deposit)>0&&<View style={p.billRow}><Text style={p.billText}>{tr('Депозит, вернётся после выезда')}</Text><Text style={p.billText}>{money(Number(quote.policy.deposit))}</Text></View>}
   <View style={[p.billRow,p.billTotal]}><Text style={p.billSum}>{Number(quote.policy?.deposit)>0?tr('Итого с депозитом'):tr('Итого')}</Text><Text style={p.billSum}>{money(quote.amount+(Number(quote.policy?.deposit)||0))}</Text></View>
  </Pressable>
  :quote?<LineRow title={tr('Цена')} value={priceLine} disabled={checking} onPress={()=>setSheet('price')}/>
   :error?<Text accessibilityRole="alert" style={p.error}>{error}</Text>
   :<View style={p.wait}><Thinking size="sm"/><Text style={p.fact}>{tr('Проверяем свободное время и цену…')}</Text></View>}
  {!!perk&&<Text style={p.note}>{perk}</Text>}
  {/* 2026-12-01: a guest must understand payment and keys before sending, without asking the chat. */}
  {!hall&&!bath&&<LineRow title={tr('Оплата')} value={tr('Перевод владельцу в Kaspi, карта не нужна')} onPress={()=>setSheet('how')}/>}
  {!!quote?.policy?.house_rules&&<LineRow title={bath||hall?tr('Правила места'):tr('Правила дома')} value={String(quote.policy.house_rules)} onPress={()=>setSheet('rules')}/>}
  {!hall&&<LineRow title={tr('Отмена')} value={tr('Бесплатно, пока владелец не подтвердил')} onPress={()=>setSheet('how')}/>}
  {/* Q-741: the price is for the least order of the hall, said in full where the guests are fewer. */}
  {hall&&guests<least&&<Text style={p.lead}>{tr('Цена за {least} гостей: это наименьший заказ зала. У вас {guests}.',{least,guests})}</Text>}
  {!!quote&&<Text style={p.lead}>{quote.policy?.auto_confirm?tr('Сейчас платить не нужно. Бронь подтвердится сразу.'):tr('Сейчас платить не нужно. Владелец ответит за 15 минут.')}</Text>}
  {!!held&&<Text accessibilityRole="alert" style={p.lead}>{tr('На эти даты у вас уже есть бронь «{v}». Чтобы взять другое, сначала отмените её в «Мои брони».',{v:held})}</Text>}
  <SwipeConfirm label={tr('Проведите: отправить заявку')} disabled={!ready} onConfirm={()=>{if(quote)onConfirm({...body(),expectedAmount:quote.amount,expectedPolicyVersion:quote.policy.version,acceptTerms:true});}}/>
  <Text style={[p.note,p.center]}>{(bath?tr('Проводя, вы соглашаетесь с временем, ценой, оплатой, депозитом и правилами места.'):tr('Проводя, вы соглашаетесь с датами, ценой, депозитом и правилами.'))}</Text>
  <PopSheet visible={sheet==='rules'&&!!quote?.policy?.house_rules} title={bath||hall?tr('Правила места'):tr('Правила дома')} onClose={()=>setSheet('')}><Text style={p.fact}>{String(quote?.policy?.house_rules||'')}</Text></PopSheet>
  <PopSheet visible={sheet==='when'} title={tr('Когда')} onClose={()=>setSheet('')} footer={<Send title={tr('Готово')} disabled={false} busy={false} onPress={()=>setSheet('')}/>}>
   <Days label={tr('Дата')} value={when.day} now={now} disabled={busy} onChange={day=>setWhen(settleSession(day,when.idx,now,sessions))}/>
   <HallTimes label={tr("Время")} value={when.idx} sessions={sessions} day={when.day} now={now} disabled={busy} taken={taken} onChange={idx=>setWhen(settleSession(when.day,idx,now,sessions))}/>
   <Text style={p.note}>{tr('Время Казахстана.')}</Text>
  </PopSheet>
  <PopSheet visible={sheet==='service'} title={tr('Услуга')} onClose={()=>setSheet('')}>
   <View style={p.tasks}>{services.map((x,i)=>{const on=i===serviceIdx;return <Pressable key={x.name} accessibilityRole="radio" accessibilityState={{selected:on}} onPress={()=>{setServiceIdx(i);setSheet('');}} style={[p.task,on&&p.on]}><Text style={[p.taskText,on&&p.onText]}>{x.name+' · '+minutesWords(x.minutes)+' · '+money(servicePrice(x,carClass))}</Text></Pressable>;})}</View>
  </PopSheet>
  <PopSheet visible={sheet==='start'} title={tr('Когда')} onClose={()=>setSheet('')} footer={<Send title={tr('Готово')} disabled={false} busy={false} onPress={()=>setSheet('')}/>}>
   {onSlots?<>
    <Days label={tr('Дата')} value={day} now={now} disabled={busy} onChange={setSlotDay}/>
    <View style={p.field}><Text style={p.label}>{tr('Свободное время')}</Text>
     {slots===null?<View style={p.wait}><Thinking size="sm"/><Text style={p.fact}>{tr('Смотрим свободное время…')}</Text></View>
     :slots.length?<View style={p.tasks}>{slots.map(t=>{const on=t===span.start;return <Pressable key={t} accessibilityRole="radio" accessibilityState={{selected:on,disabled:busy}} disabled={busy} onPress={()=>setKept({start:t,end:t+service!.minutes*60})} style={[p.task,on&&p.on]}><Text style={[p.taskText,on&&p.onText]}>{stayClock(Math.round((t-stayDay(t))/60))}</Text></Pressable>;})}</View>
     :<Text style={p.note}>{tr('В этот день всё занято. Выберите другой день.')}</Text>}
    </View>
   </>:<>
    <Days label={tr('Дата')} value={stayDay(span.start)} now={now} disabled={busy} onChange={day=>change({day,time:Math.round((span.start-stayDay(span.start))/60)})}/>
    <Times label={tr('Начало')} value={Math.round((span.start-stayDay(span.start))/60)} day={stayDay(span.start)} now={now} disabled={busy} onChange={time=>change({day:stayDay(span.start),time})}/>
   </>}
   {!!service&&<Text style={p.note}>{tr('Конец посчитается сам: {v}. Время Казахстана.',{v:minutesWords(service.minutes)})}</Text>}
  </PopSheet>
  <PopSheet visible={sheet==='occasion'} title={tr('Повод')} onClose={()=>setSheet('')}>
   <View style={p.tasks}>{OCCASIONS.map(([id,title])=>{const on=id===occasion;return <Pressable key={id} accessibilityRole="radio" accessibilityState={{selected:on}} onPress={()=>{setOccasion(id);setSheet('');}} style={[p.task,on&&p.on]}><Text style={[p.taskText,on&&p.onText]}>{title}</Text></Pressable>;})}</View>
  </PopSheet>
  <PopSheet visible={sheet==='risk'} title={bath||hall?tr('Место не проверено'):tr('Жильё не проверено')} onClose={()=>setSheet('')}><Text style={p.fact}>{tr('Сервис не сверял документ о праве владельца сдавать это жильё. Бронируя, вы принимаете этот риск.')}</Text><Text style={p.fact}>{tr('Платите только по реквизитам в карточке брони.')}</Text></PopSheet>
  <PopSheet visible={sheet==='how'} title={tr('Как проходит бронь')} onClose={()=>setSheet('')}>{stayQuestions(property).slice(0,4).map(item=><View key={item.q} style={p.how}><Text style={p.howQ}>{item.q}</Text><Text style={p.fact}>{item.a}</Text></View>)}</PopSheet>
  <PopSheet visible={sheet==='price'&&!!quote} title={tr('Цена')} onClose={()=>setSheet('')}>{!!quote&&<>
   <Text style={p.span}>{recordSpan(span.start,span.end)}</Text>
   <View style={p.sum}><Text style={p.amount}>{money(quote.amount)}</Text>{hall?(perGuest>0&&<Text style={p.sumNote}>{tr('{price} за гостя × {n}.',{price:money(perGuest),n:Math.max(guests,least)})}</Text>):<Text style={p.sumNote}>{quote.unitLabel==='начатый час'?tr('{n} ч × {price}',{n:quote.periods,price:money(quote.price)}):quote.periods+' × '+money(quote.price)+' · '+tr(quote.unitLabel)}</Text>}</View>
   {Number(quote.beds)>1&&<Text style={p.fact}>{bedsLine(type,Number(quote.beds),money(Math.round(quote.amount/Number(quote.beds))))}</Text>}
   {!!quote.window&&<Text style={p.fact}>{windowBadge(quote.window)}{' · '+tr('обычно {price}/час',{price:money(quote.window.regular)})}</Text>}
   {!!quote.repeat&&<Text style={p.fact}>{tr('Скидка постоянного гостя −{n}%',{n:quote.repeat.percent})}{' · '+tr('без неё {price}',{price:money(quote.repeat.regular*quote.periods)})}</Text>}
   {bath&&Number(quote.extraGuests)>0&&<Text style={p.fact}>{/* Q-194: the surcharge is already inside the sum above, said so it is not read as one more. */tr('В цену входят {included} гостя · за ещё {extra}: {sum}, уже в сумме.',{included:guests-Number(quote.extraGuests),extra:Number(quote.extraGuests),sum:money(Number(quote.guestSurcharge)*Number(quote.periods))})}</Text>}
   <Text style={p.fact}>{quote.policy.deposit?tr('Депозит: {v}, отдельно от проживания',{v:money(quote.policy.deposit)}):tr('Депозит: не нужен')}</Text>
   {!!quote.payment&&<Text style={p.fact}>{quote.payment.prepayPercent?tr('{label}: {sum} после подтверждения.',{label:prepayLabel(Number(quote.payment.prepayPercent),hall||bath),sum:money(quote.payment.prepay)}):tr('Оплата при заселении: владельцу, когда вы на месте.')}</Text>}
   <Text style={p.fact}>{quote.policy.auto_confirm?tr('Подтверждается сразу, по правилам владельца.'):tr('Владелец отвечает в течение 15 минут.')}</Text>
   {!!quote.policy.house_rules&&<Text style={p.fact}>{tr('Правила проживания: {v}',{v:quote.policy.house_rules})}</Text>}
  </>}</PopSheet>
 </View>;
}
export function CleaningRequest({property,gap,busy,done,result,onSubmit}:{property:Row;gap?:CleaningGap;busy:boolean;done?:boolean;result?:string;onSubmit:(body:Row)=>void}){
 const inSheet=useInSheet();
 const clock=useActivityClock(),[opened]=useState(()=>Math.floor(Date.now()/1000)),now=clock||opened;
 // Q-087: the form starts after the guest left and the time ends before the next one arrives.
 const [when,setWhen]=useState<StayChoice>(()=>{const base=defaultStay('hourly',{},opened);if(!gap?.after&&!gap?.before)return settleStay(base,{},opened);const at=cleaningStart(gap,opened),day=stayDay(at);return settleStay({...base,day,time:(at-day)/60},{},opened);});
 const [minutes,setMinutes]=useState(()=>{const wanted=Math.min(480,Math.max(30,Math.round((property.cleaning_minutes||120)/30)*30));return gap?cleaningFits(gap,cleaningStart(gap,opened),wanted):wanted;});
 const [fee,setFee]=useState(()=>property.policy?.cleaning_fee||4000),[tasks,setTasks]=useState<string[]>(()=>cleaningTasks.slice(0,4)),[extra,setExtra]=useState('');
 // Q-765: with a regular cleaner pinned to the place the order says who is asked first (lib/dispatch.ts).
 const regular=String(property.regular_cleaner_name||'').trim();
 if(done)return <Closed text={result||tr('Задание опубликовано')} note={tr('Задание и отклики доступны в «Уборки».')}/>;
 const start=when.day+when.time*60,end=start+minutes*60,description=[...tasks,extra.trim()].filter(Boolean).join('. '),change=(next:Partial<StayChoice>)=>setWhen(settleStay({...when,...next},{},now));
 return <SheetPane style={p.card} footer={<><SwipeConfirm label={tr('Проведите: опубликовать уборку')} disabled={busy||!description} onConfirm={()=>onSubmit({propertyId:property.id,start:stayStamp(start),end:stayStamp(end),fee,description})}/><Text style={p.note}>{regular?tr('Сначала предложим постоянному: {name}. Нет ответа — другим исполнителям. Время Казахстана.',{name:regular}):tr('Исполнители увидят район и условия, точный адрес — после назначения. Время Казахстана.')}</Text></>}><View style={p.form}><View style={p.head}>{!inSheet&&<Text style={p.eyebrow}>{tr('Новая уборка')}</Text>}<Text accessibilityRole="header" style={p.title}>{property.title}</Text><Text style={p.note}>{[property.city,property.district].filter(Boolean).join(', ')}</Text>{!!(gap?.after||gap?.before)&&<Text style={p.note}>{[gap.after?tr('Гость выехал {t}',{t:threadClock(gap.after)}):'',gap.before?tr('заезд {t}',{t:threadClock(gap.before)}):''].filter(Boolean).join(' · ')}</Text>}</View><Days label={tr('День')} value={when.day} now={now} disabled={busy} onChange={day=>change({day})}/><Times label={tr('Начало')} value={when.time} day={when.day} now={now} disabled={busy} onChange={time=>change({time})}/><View style={p.row}><View style={p.half}><Stepper label={tr('Сколько времени')} value={minutes} min={30} max={480} step={30} disabled={busy} format={long} onChange={setMinutes}/></View><View style={p.half}><Stepper label={tr('Оплата')} value={fee} min={500} max={100000} step={500} disabled={busy} format={money} onChange={setFee}/></View></View><View style={p.field}><Text style={p.label}>{tr('Что сделать')}</Text><View style={p.tasks}>{cleaningTasks.map(task=>{const on=tasks.includes(task);return <Pressable key={task} accessibilityRole="checkbox" accessibilityState={{checked:on,disabled:busy}} disabled={busy} onPress={()=>setTasks(on?tasks.filter(t=>t!==task):cleaningTasks.filter(t=>t===task||tasks.includes(t)))} style={[p.task,on&&p.taskOn]}><Text style={[p.taskText,on&&{color:C.accentPressed,fontWeight:'600'}]}>{tr(task)}</Text></Pressable>;})}</View><TextInput accessibilityLabel={tr('Что ещё важно')} style={p.input} value={extra} onChangeText={setExtra} editable={!busy} multiline maxLength={1500} placeholder={tr('Что ещё важно: где ключи, средства, особые просьбы')} placeholderTextColor={C.muted}/></View><View style={p.total}><Text style={p.span}>{recordSpan(start,end)}</Text><View style={p.sum}><Text style={p.amount}>{money(fee)}</Text><Text style={p.sumNote}>{tr('за выполнение')}</Text></View></View></View></SheetPane>;
}
// Уборка на дом: адрес, вид уборки, размер, время. Цену считает сервис (lib/home-cleaning.ts), заказ уходит одним свайпом.
// places — сохранённые частные адреса заказчика: с ними адрес второй раз не набирают.
export function HomeCleaningOrder({places,deals=[],city,propertyId,initial,busy,done,result,onSubmit}:{places:Row[];deals?:HomeDeal[];city:string;propertyId?:string;initial?:HomeAsk;busy:boolean;done?:boolean;result?:string;onSubmit:(body:Row)=>void}){
 const inSheet=useInSheet();
 const clock=useActivityClock(),[opened]=useState(()=>Math.floor(Date.now()/1000)),now=clock||opened;
 // initial: что ИИ понял из текста «Нового объекта» (lib/home-ask.ts). Новый адрес из текста важнее сохранённых.
 const [placeId,setPlaceId]=useState(()=>propertyId||(initial?.address?'':places[0]?.id)||''),place=places.find(x=>x.id===placeId),[address,setAddress]=useState(initial?.address||'');
 // Город и улица подсказываются из адресной книги Казахстана, как в «Новом объекте»; район приходит с домом.
 // Сделки города профиля годятся для совета ИИ только по этому городу; в другом городе совет по объёму работы.
 const [where,setWhere]=useState(city),[cityId,setCityId]=useState(''),[district,setDistrict]=useState('');
 const [kind,setKind]=useState<HomeKind>(initial?.kind||'regular'),[rooms,setRooms]=useState(()=>homeRooms(initial?.rooms||place?.rooms||2)),[windows,setWindows]=useState(initial?.windows||0),[wishes,setWishes]=useState(()=>String(place?.wishes||''));
 // Q-750: another saved address brings the wishes of its own last order (the customer may clear them).
 const [wishesOf,setWishesOf]=useState(placeId);if(wishesOf!==placeId){setWishesOf(placeId);setWishes(String(place?.wishes||''));}
 const [when,setWhen]=useState<StayChoice>(()=>settleStay(defaultStay('hourly',{},opened),{},opened));
 // Цену ставит заказчик: пока он её не тронул, в поле стоит совет ИИ и идёт за условиями заказа.
 const [asked,setAsked]=useState<number|null>(null);
 if(done)return <Closed text={result||tr('Заказ принят')} note={tr('Заказ, отклики исполнителей и ход уборки видны на карте.')}/>;
 const order={kind,rooms,windows},advice=homeAdvice(order,where.trim().toLowerCase()===city.trim().toLowerCase()?deals:[]),fee=asked??advice.fee,start=when.day+when.time*60,end=start+homeMinutes(order)*60,change=(next:Partial<StayChoice>)=>setWhen(settleStay({...when,...next},{},now));
 const ready=!!place||(address.trim().length>=5&&!!where.trim());
 return <SheetPane style={p.card} footer={<><SwipeConfirm label={tr('Проведите: заказать уборку')} disabled={busy||!ready} onConfirm={()=>onSubmit({...(place?{propertyId:place.id}:{address:address.trim(),city:where.trim(),...(cityId?{cityId}:{}),...(district?{district}:{})}),rooms,kind,windows,start:stayStamp(start),fee,wishes:wishes.trim()})}/><Text style={p.note}>{ready?tr('Исполнители увидят район и условия. Оплата пока тестовая, без списания. Время Казахстана.'):tr('Укажите адрес, и заказ можно будет отправить.')}</Text></>}><View style={p.form}><View style={p.head}>{!inSheet&&<Text style={p.eyebrow}>{tr('Уборка на дом')}</Text>}<Text accessibilityRole="header" style={p.title}>{tr('Что и когда убрать')}</Text><Text style={p.note}>{tr('Точный адрес увидит только назначенный исполнитель.')}</Text></View><View style={p.field}><Text style={p.label}>{tr('Адрес')}</Text>{places.length>0&&<View style={p.tasks}>{[...places,{id:'',address:tr('Другой адрес')} as Row].map(x=>{const on=x.id===placeId;return <Pressable key={x.id||'new'} accessibilityRole="radio" accessibilityState={{selected:on,disabled:busy}} disabled={busy} onPress={()=>{setPlaceId(x.id);if(x.id)setRooms(homeRooms(x.rooms));}} style={[p.task,on&&p.taskOn]}><Text numberOfLines={1} style={[p.taskText,on&&{color:C.accentPressed,fontWeight:'600'}]}>{x.address}</Text></Pressable>;})}</View>}{!place&&<View style={p.field}><AddressField kind="city" label={tr('Город или село')} labelStyle={p.sublabel} inputStyle={[p.input,p.line]} value={where} max={80} disabled={busy} placeholder={tr('Например, Павлодар')} onChange={v=>{setWhere(v);setCityId('');setDistrict('');}} onPick={c=>setCityId(c.id||'')}/><AddressField kind="street" label={tr('Улица, дом, квартира')} labelStyle={p.sublabel} inputStyle={[p.input,p.line]} value={address} city={where} place={cityId} max={300} disabled={busy} placeholder={tr('Например, Толстого, 5, кв. 12')} onChange={v=>{setAddress(v);setDistrict('');}} onPick={c=>setDistrict(c.district||'')}/></View>}</View><View style={p.field}><Text style={p.label}>{tr('Вид уборки')}</Text>{/* Three full names do not fit one row of a phone: they are chips that wrap, like the saved addresses. */}<View accessibilityRole="radiogroup" accessibilityLabel={tr('Вид уборки')} style={p.tasks}>{(Object.keys(homeKinds) as HomeKind[]).map(id=>{const on=id===kind;return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={tr(homeKinds[id].label)} accessibilityState={{selected:on,disabled:busy}} disabled={busy} onPress={()=>setKind(id)} style={[p.task,on&&p.taskOn]}><Text style={[p.taskText,on&&{color:C.accentPressed,fontWeight:'600'}]}>{tr(homeKinds[id].label)}</Text></Pressable>;})}</View><Text style={p.note}>{tr(homeKinds[kind].hint)}</Text></View><View style={p.row}><View style={p.half}><Stepper label={tr('Комнаты')} value={rooms} min={1} max={HOME_MAX_ROOMS} disabled={busy} format={String} onChange={setRooms}/></View><View style={p.half}><Stepper label={tr('Помыть окна')} value={windows} min={0} max={HOME_MAX_WINDOWS} disabled={busy} format={n=>n?String(n):tr('нет')} onChange={setWindows}/></View></View><Days label={tr('День')} value={when.day} now={now} disabled={busy} onChange={day=>change({day})}/><Times label={tr('Начало')} value={when.time} day={when.day} now={now} disabled={busy} earliest={8*60} latest={23*60-homeMinutes(order)} onChange={time=>change({time})}/><View style={p.field}><Text style={p.label}>{tr('Пожелания')}</Text><TextInput accessibilityLabel={tr('Пожелания к уборке')} style={p.input} value={wishes} onChangeText={setWishes} editable={!busy} multiline maxLength={600} placeholder={tr('Домофон, животные, на что обратить внимание')} placeholderTextColor={C.muted}/></View><View style={p.field}><Stepper label={tr('Ваша цена')} value={fee} min={HOME_MIN_FEE} max={1000000} step={HOME_FEE_STEP} disabled={busy} format={money} onChange={setAsked}/><View style={p.advice}><Text style={p.adviceText}>{tr('Совет ИИ: {sum}.',{sum:money(advice.fee)})+' '+(advice.market?tr('За столько исполнители берут такие уборки в городе.'):tr('Оценка по объёму работы: заказов в городе пока мало.'))+(fee<advice.fee?' '+tr('За меньшую цену исполнителя найти труднее.'):'')}</Text>{fee!==advice.fee&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Поставить цену по совету ИИ: {v}',{v:money(advice.fee)})} disabled={busy} onPress={()=>setAsked(null)} hitSlop={8}><Text style={p.adviceUse}>{tr('Поставить')}</Text></Pressable>}</View></View><View style={p.total}><Text style={p.span}>{recordSpan(start,end)}</Text><View style={p.sum}><Text style={p.amount}>{money(fee)}</Text><Text style={p.sumNote}>{tr('за всю уборку, средства и инвентарь исполнителя')}</Text></View></View></View></SheetPane>;
}
const R=T.radius,H=T.control;
const p=StyleSheet.create({
 bill:{gap:8,paddingVertical:12,borderTopWidth:StyleSheet.hairlineWidth,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:C.line},
 section:{...type.caption,color:C.muted,fontWeight:'600',textTransform:'uppercase',letterSpacing:.5},
 billRow:{flexDirection:'row',justifyContent:'space-between',gap:12},billText:{...type.body,color:C.ink},
 billTotal:{paddingTop:4},billSum:{...type.body,color:C.ink,fontWeight:'700'},
 lead:{...type.label,color:C.inkSoft,textAlign:'center'},center:{textAlign:'center'},
 unverified:{...type.caption,color:C.warning,backgroundColor:C.warningSoft,borderRadius:8,padding:8},
 window:{...type.label,marginTop:8,paddingHorizontal:12,paddingVertical:4,alignSelf:'flex-start',borderRadius:T.radius.full,overflow:'hidden',backgroundColor:C.surface,borderWidth:1,borderColor:C.accentLine,color:C.accent,fontWeight:'600'},
 form:{gap:16},
 card:{gap:16,marginTop:12,padding:16,borderRadius:R.xl,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 head:{gap:4},eyebrow:{...type.caption,color:C.accent,fontWeight:'600'},title:{...type.title,color:C.ink,fontWeight:'600',letterSpacing:-.3},note:{...type.caption,color:C.muted},closed:{...type.body,color:C.ink,fontWeight:'600'},
 field:{gap:8},label:{...type.label,color:C.inkSoft,fontWeight:'600'},sublabel:{...type.caption,color:C.muted,fontWeight:'600'},strip:{gap:8,paddingRight:8},
 day:{width:64,paddingVertical:8,alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:R.lg,backgroundColor:C.surface},daySmall:{...type.caption,color:C.muted},dayNumber:{...type.title,color:C.ink,fontWeight:'600'},
 // The chosen day or time is framed in black, not filled: a black block is the main button (board «Экраны старой версии»).
 on:{borderColor:C.ink,borderWidth:2,backgroundColor:C.surface},onText:{color:C.ink,fontWeight:'600'},
 time:{minWidth:72,minHeight:H.touch,paddingHorizontal:12,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:R.md,backgroundColor:C.surface},timeText:{...type.body,color:C.ink,fontWeight:'600'},
 row:{flexDirection:'row',gap:12},half:{flex:1},
 stepper:{flexDirection:'row',alignItems:'center',gap:4,height:H.field,paddingHorizontal:4,borderWidth:1,borderColor:C.line,borderRadius:R.md,backgroundColor:C.surface},stepButton:{width:40,height:40,borderRadius:R.sm,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},stepSign:{...type.title,color:C.ink},stepValue:{...type.label,flex:1,textAlign:'center',color:C.ink,fontWeight:'600'},
 hallTimes:{gap:8},hallTime:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:H.primary,paddingHorizontal:12,borderRadius:R.md,backgroundColor:C.surfaceAlt},hallTimeOn:{backgroundColor:C.ink},hallTimeGone:{opacity:0.4},hallTimeTitle:{...type.body,color:C.ink},hallTimeTitleOn:{color:C.surface},hallTimeNote:{...type.caption,color:C.muted},
 segments:{flexDirection:'row',gap:4,padding:4,borderRadius:R.lg,backgroundColor:C.surfaceAlt},segment:{flex:1,minHeight:H.primary,paddingHorizontal:4,borderRadius:R.md,alignItems:'center',justifyContent:'center'},segmentOn:{backgroundColor:C.surface},segmentTitle:{...type.label,color:C.inkSoft,fontWeight:'600'},segmentNote:{...type.caption,color:C.muted},
 fixed:{...type.label,color:C.inkSoft},
 total:{gap:8,padding:16,borderRadius:R.lg,backgroundColor:C.accentSoft},span:{...type.label,color:C.ink,fontWeight:'600'},sum:{flexDirection:'row',flexWrap:'wrap',alignItems:'baseline',columnGap:12,rowGap:4},amount:{...type.heading,color:C.ink,fontWeight:'600',letterSpacing:-.5},sumNote:{...type.caption,color:C.inkSoft},fact:{...type.label,color:C.inkSoft},how:{gap:2,paddingVertical:8},howQ:{...type.label,color:C.ink,fontWeight:'600'},error:{...type.label,color:C.danger},wait:{flexDirection:'row',alignItems:'center',gap:8},
 consent:{flexDirection:'row',alignItems:'flex-start',gap:12,minHeight:H.touch},box:{width:24,height:24,borderRadius:R.xs,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},boxOn:{backgroundColor:C.accent,borderColor:C.accent},tick:{...type.label,color:C.onAccent,fontWeight:'600'},consentText:{...type.label,color:C.ink,flex:1},
 send:{minHeight:H.primary,borderRadius:R.md,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:16},sendOff:{backgroundColor:C.surfaceAlt},sendText:{...type.body,color:C.onAccent,fontWeight:'600'},
 tasks:{flexDirection:'row',flexWrap:'wrap',gap:8},task:{minHeight:H.compact,paddingVertical:8,paddingHorizontal:12,borderWidth:1,borderColor:C.line,borderRadius:R.full,backgroundColor:C.surface,justifyContent:'center'},taskOn:{borderColor:C.accentLine,backgroundColor:C.accentSoft},taskText:{...type.label,color:C.inkSoft},
 line:{minHeight:T.control.field},
 advice:{flexDirection:'row',alignItems:'center',gap:12},adviceText:{...type.caption,color:C.inkSoft,flex:1},adviceUse:{...type.label,color:C.accent,fontWeight:'600'},
 input:{...type.body,minHeight:88,padding:12,borderWidth:1,borderColor:C.line,borderRadius:R.md,backgroundColor:C.surface,color:C.ink,textAlignVertical:'top'},dim:{opacity:.4},
});
