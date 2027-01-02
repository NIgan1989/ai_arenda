import {t,dateText} from '../../lib/i18n';
// What the owner's live map says about each of his objects, in one short label on its pin.
// Pure functions, covered by mobile/tests/owner-map.test.mjs. Times are Kazakhstan time (UTC+5).
import type {PinTone} from './map-motion';
import {isHome,isHourlyKind} from '../../lib/stay-words';

type Row=Record<string,any>;
export type OwnerPin={label:string;tone:PinTone;best?:boolean;progress?:number};
const ZONE=5*3600;
const clock=(at:number)=>{const d=new Date((at+ZONE)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const day=(at:number)=>Math.floor((at+ZONE)/86400);
// «17 дек.»: a day later than tomorrow, where the clock alone would read as today (Q-375).
export function dateShort(at:number){return dateText(at*1000,{timeZone:'Asia/Almaty',day:'numeric',month:'short'});}
// «14:00» today, «завтра 12:00» tomorrow; anything later is not a status of now.
export function soon(at:number,now:number){const d=day(at)-day(now);return d===0?clock(at):d===1?t('завтра {time}',{time:clock(at)}):'';}
// 11 000 → «11 тыс.», 9 500 → «9 500 ₸»; a price change reads «11 → 13 тыс.».
export function thousands(amount:number){return amount>=10000?t('{v} тыс.',{v:Math.round(amount/1000)}):amount.toLocaleString('ru-RU').replace(/\s/g,' ')+' ₸';}
export function priceChange(from:number,to:number){return from>=10000&&to>=10000?t('{from} → {to} тыс.',{from:Math.round(from/1000),to:Math.round(to/1000)}):thousands(from)+' → '+thousands(to);}

// The most urgent thing about the object wins: cleaning under way, a departure not confirmed, a guest inside, a report to accept, a request,
// an arrival or a cleaning within a day; otherwise its price, or the AI's price advice with the AI ring.
export function ownerPin(property:Row,processes:Row[],now:number,advice?:{from:number;to:number}|null):OwnerPin{
 // A bath, a loft or a car wash is not moved into: its pin says «Бронь», not «Заезд».
 const venue=!!(property.details||{}).type&&!isHome({property_type:(property.details||{}).type});
 const mine=processes.filter(p=>p.propertyId===property.id),of=(kind:string,...status:string[])=>mine.filter(p=>p.kind===kind&&status.includes(p.status)).sort((a,b)=>Number(a.start)-Number(b.start));
 // Trouble first, in red: a cleaning past its deadline, then an arrival within the hour (or already due) while a cleaning that began before it is not accepted.
 // The same rules the AI administrator uses for its reminders (lib/administrator.ts).
 if(of('job','open','assigned','in_progress').some(j=>Number(j.end)<=now))return {label:t('Уборка просрочена'),tone:'alert'};
 const unfinished=of('job','open','assigned','in_progress','submitted'),risky=unfinished.length?of('booking','confirmed').find(b=>Number(b.end)>now&&Number(b.start)<=now+3600&&unfinished.some(j=>Number(j.start)<Number(b.start))):undefined;
 if(risky)return {label:venue?t('Бронь под угрозой'):t('Заезд под угрозой'),tone:'alert'};
 // Cleaning under way fills a strip on the pin, from its start to the end of its window (see cleaner-map.ts).
 // A report returned for rework is in progress again (Q-120): «Доработка · до 11:59», not «Уборка на приёмке».
 const working=of('job','in_progress')[0];if(working){const a=Number(working.startedAt),b=Number(working.end);if(working.rework)return {label:t('Доработка · до {time}',{time:clock(b)}),tone:'active'};return {label:t('Уборка идёт'),tone:'active',...(a>0&&b>a?{progress:Math.max(0,Math.min(1,(now-a)/(b-a)))}:{})};}
 // A stay past its end without a confirmed departure still needs the owner: the map keeps it until the checkout is confirmed.
 // A guest who never checked in is not «Выезд не подтверждён» (Q-062): the owner marks «Гость не приехал».
 const over=of('booking','confirmed').filter(b=>Number(b.start)<=now&&now>=Number(b.end));
 if(over.some(b=>b.checkedIn!==false))return {label:venue?t('Уход не подтверждён'):t('Выезд не подтверждён'),tone:'pending'};
 // Q-966: short, so «№3 · Не приехал?» fits the pin.
 if(over.length)return {label:t('Не приехал?'),tone:'pending'};
 // A home not marked ready with guests arriving within 6 hours is not a calm «Заезд 14:00» (Q-019): the pin is yellow
 // until a cleaner is on a cleaning before the arrival (the report then makes it ready) or the owner marks it ready.
 const code=String((property.display_status||{}).code||'');
 if(!venue&&(code==='inspection'||code==='awaiting_cleaning')){
  const near=of('booking','confirmed').find(b=>b.checkedIn!==true&&Number(b.start)+3600>now&&Number(b.start)-now<=6*3600&&now<Number(b.end));
  if(near&&!of('job','assigned','in_progress','submitted').some(j=>Number(j.start)<Number(near.start)))return {label:t('Не готово · заезд {time}',{time:clock(Number(near.start))}),tone:'pending'};
 }
 // A guest who checked in early (the arrival is allowed 15 minutes before) is inside before the start (Q-309).
 const inside=of('booking','confirmed').find(b=>(Number(b.start)<=now||b.checkedIn===true)&&now<Number(b.end));// Its time has come but nobody marked the arrival (no payment yet, the guest is late): not «Гость до» (audit 2026-12-02).
 if(inside&&inside.checkedIn===false)return {label:venue?t('Ждём гостя'):t('Ждём заезд'),tone:'pending'};
 if(inside)return {label:t('Гость до {when}',{when:soon(Number(inside.end),now)||dateShort(Number(inside.end))}),tone:'booking'};
 if(of('job','submitted')[0])return {label:t('Уборка на приёмке'),tone:'job'};
 // Assigned, the time has come a quarter of an hour ago, and nobody has started.
 if(of('job','assigned').some(j=>Number(j.start)+900<=now))return {label:t('Исполнитель не начал'),tone:'alert'};
 if(of('booking','requested')[0])return {label:t('Заявка'),tone:'pending'};
 const arrival=of('booking','confirmed').find(b=>Number(b.start)>now&&soon(Number(b.start),now));if(arrival){const when=soon(Number(arrival.start),now);/* Q-868: «Заезд завтра 16:25» did not fit the pin; a day word goes first alone: «Завтра 16:25». */return {label:/\s/.test(when)?when.charAt(0).toLocaleUpperCase('ru')+when.slice(1):venue?t('Бронь {when}',{when}):t('Заезд {when}',{when}),tone:'booking'};}
 const cleaning=of('job','open','assigned').find(j=>soon(Number(j.start),now));if(cleaning)return {label:t('Уборка {when}',{when:soon(Number(cleaning.start),now)}),tone:'job'};
 // A place taken by the hour shows its hour or its cheapest service, never the technical day price (simulation of 2026-11-28).
 // What a guest pays (as lib/place-words.ts ownerPrice): the cheapest service of a car place, the hour of an hourly place,
 // never the hidden day price of twelve hours.
 const d=property.details||{},services:Row[]=Array.isArray(d.services)?d.services:[],hour=Number(property.policy?.hourly_price)||0;
 const price=services.length?Math.min(...services.map(s=>Number(s.price)||0)):isHourlyKind(d.type)&&hour?hour:Number(property.price)||0;
 // Q-1012: a place the owner hid has no price for guests: its calm pin says «Скрыто», not «14 тыс.» as a live one.
 if(Number(property.published)===0)return {label:t('Скрыто'),tone:'home'};
 if(advice&&advice.from>0&&advice.to>0&&advice.from!==advice.to)return {label:priceChange(advice.from,advice.to),tone:'home',best:true};
 return {label:price>0?thousands(price):t('Объект'),tone:'home'};
}

// What the AI has just finished shows as a result for a while: a cleaning it accepted makes the calm pin say «Готово к заезду» in green.
export function withAiResult(pin:OwnerPin,move?:string):OwnerPin{return move==='accepted'&&pin.tone==='home'?{label:t('Готово к заезду'),tone:'booked'}:pin;}

// The people on their way, as the server shares them: only with a fresh point.
export function travellers(journeys:Row[]):{key:string;point:[number,number];label:string}[]{
 return journeys.flatMap(j=>typeof j.longitude==='number'&&typeof j.latitude==='number'&&Number.isFinite(j.longitude)&&Number.isFinite(j.latitude)?[{key:'journey:'+j.id,point:[Number(j.longitude),Number(j.latitude)] as [number,number],label:j.kind==='job'?t('Исполнитель в пути'):t('Гость в пути')}]:[]);
}
