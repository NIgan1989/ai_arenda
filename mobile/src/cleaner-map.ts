import {forms,t} from '../../lib/i18n';
// What the cleaner's live map says: the day's route in order, each stop's pin and how far the cleaning under way has gone.
// The way to a stop is led on our own map (navigation.ts, Navigator.tsx). Pure functions, covered by mobile/tests/cleaner-map.test.mjs.
// Times are Kazakhstan time (UTC+5), as everywhere on the map.
import type {MapLine,PinTone} from './map-motion';
import {soon} from './owner-map';

type Row=Record<string,any>;
type Point=[number,number];
const ZONE=5*3600;
const day=(at:number)=>Math.floor((at+ZONE)/86400);
const ok=(p:unknown):p is Point=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v));

// The day's route: the cleaning under way first, then the assigned ones that start today (or are already late), by time.
// A cleaning sent for acceptance is done for the cleaner; tomorrow's work is not on today's route.
export type Stop={id:string;order:number;start:number;end:number;status:string};
export function dayRoute(jobs:Row[],userId:string,now:number):Stop[]{
 return jobs.filter(j=>j.assigned_to===userId&&(j.status==='in_progress'||j.status==='assigned'&&day(Number(j.start))<=day(now)&&Number(j.end)>now))
  .sort((a,b)=>(a.status==='in_progress'?0:1)-(b.status==='in_progress'?0:1)||Number(a.start)-Number(b.start))
  .map((j,i)=>({id:String(j.id),order:i+1,start:Number(j.start),end:Number(j.end),status:String(j.status)}));
}

// How far a cleaning has gone, from its start to the end of its window (the next guest): 0 at the start, 1 at the deadline.
export function progress(startedAt:unknown,end:unknown,now:number){
 const a=Number(startedAt),b=Number(end);
 if(!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<=a)return undefined;
 return Math.max(0,Math.min(1,(now-a)/(b-a)));
}

// One job's pin. On the route a stop carries its number; the cleaning under way says until when and fills its strip.
export type CleanerPin={label:string;tone:PinTone;order?:number;progress?:number;plain?:boolean;rank?:number};
// «3 000 ₸»: an open job on the map says what it pays, as a price on the guest's map (concept of 2026-11-25).
export const feeLabel=(fee:unknown)=>String(Math.round(Number(fee)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₸';
export function cleanerPin(job:Row,stop:Stop|undefined,now:number,applied:boolean,noKaspi=false):CleanerPin{
 const status=String(job.status);
 // Past the deadline: the report is due now.
 if(status==='in_progress'&&Number(job.end)<=now)return {label:t('Срок вышел'),tone:'alert',order:stop?.order};
 if(status==='in_progress'){const until=soon(Number(job.end),now);return {label:until?t('Уборка до {until}',{until}):t('Уборка идёт'),tone:'active',order:stop?.order,progress:progress(job.startedAt??job.started_at,job.end,now)};}
 if(status==='submitted')return {label:t('На приёмке'),tone:'booking'};
 // Accepted: the pin waits for the owner's transfer, then says it is done (Q-596), never the open job's price again.
 if(status==='completed'){const paid=Number(job.settlement_paid)>=Number(job.fee)||!!job.settled_at||job.guarantee==='paid';// Q-663: the owner marked the transfer, the cleaner has not confirmed it: «Проверьте оплату», «Готово» after «получено».
 const check=paid&&!!job.settled_at&&!job.payment_received_at&&!job.guarantee&&Number(job.fee)>0;
 // Q-935: with no Kaspi the owner has nowhere to transfer: the pin asks for it instead of «Ждём перевод».
 return {label:check?t('Проверьте оплату'):paid?t('Готово'):noKaspi&&Number(job.fee)>0?t('Укажите Kaspi'):t('Ждём перевод'),tone:check?'pending':paid?'job':noKaspi&&Number(job.fee)>0?'pending':'booking'};}
 if(status==='assigned'){
  // Not started and the window is over: the day's route has dropped it, the pin still says so.
  if(Number(job.end)<=now)return {label:t('Срок вышел'),tone:'alert'};
  if(!stop)return {label:soon(Number(job.start),now)||t('Моё задание'),tone:'offer'};
  // A guest already gone: the flat is free, the cleaning can start now.
  const ready=job.checkout_confirmed===true||job.checkout_confirmed===1;
  // The flat is free and the start is a quarter of an hour late: the owner already sees «Исполнитель не начал».
  if(ready&&Number(job.start)+900<=now)return {label:t('Пора начинать'),tone:'alert',order:stop.order};
  return {label:Number(job.start)<=now?(ready?t('Начинайте'):t('Ждём выезда')):soon(Number(job.start),now)||t('Сегодня'),tone:'offer',order:stop.order};
 }
 // The better paid open job is the one shown when pins meet.
 return applied?{label:t('Отклик ✓'),tone:'job'}:{label:feeLabel(job.fee),tone:'home',plain:true,rank:Math.max(0,1e6-(Number(job.fee)||0))};
}

// The route as lines from one stop to the next, in order; stops without a point on the map are skipped.
export function routeLines(points:(Point|null|undefined)[]):MapLine[]{
 const shown=points.filter(ok);
 return shown.slice(1).map((to,i)=>({key:'route:'+i+':'+shown[i].join(',')+'>'+to.join(','),from:shown[i],to,tone:'route' as const}));
}

// Straight-line distance between the stops, in metres: the route's length as a crow flies, for the summary.
export function distance(a:Point,b:Point){
 const rad=Math.PI/180,dLat=(b[1]-a[1])*rad,dLon=(b[0]-a[0])*rad,h=Math.sin(dLat/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dLon/2)**2;
 return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));
}
// «3 уборки · 12 км · 13 500 ₸»: what the day holds, in one line.
export function routeSummary(stops:{fee?:number;point?:Point|null}[]){
 const n=stops.length;if(!n)return '';
 const pts=stops.map(s=>s.point).filter(ok),km=pts.slice(1).reduce((sum,p,i)=>sum+distance(pts[i],p),0)/1000;
 const fee=stops.reduce((sum,s)=>sum+(Number(s.fee)||0),0);
 return [t(forms(n,'{n} уборка','{n} уборки','{n} уборок'),{n}),pts.length>1?t('{v} км',{v:km<10?km.toFixed(1).replace('.',','):String(Math.round(km))}):'',fee>0?fee.toLocaleString('ru-RU').replace(/\s/g,' ')+' ₸':''].filter(Boolean).join(' · ');
}

// ── Choosing among many open jobs (thread «Продумать выбор заданий исполнителем», 2026-12-02). ──
const BUSY=['assigned','in_progress','submitted'];
// The person's own cleaning that a job would overlap: the server never assigns two at once (trigger cleaner_overlap in
// drizzle/0000), so such a job is not offered and the list says what it clashes with.
// A response or a «yes» to an offer still waiting for its owner holds its time as well (cleaner audit 2026-12-04: a «yes» at
// 08:53 and then jobs at 09:00 on the card); such a clash comes back with the job still «open».
export function clashOf(job:Row,jobs:Row[],userId:string,applied:(id:string)=>boolean=()=>false):Row|undefined{
 if(!userId)return undefined;
 return jobs.filter(j=>j.id!==job.id&&(j.assigned_to===userId&&BUSY.includes(j.status)||j.status==='open'&&applied(String(j.id)))&&Number(j.start)<Number(job.end)&&Number(j.end)>Number(job.start)).sort((a,b)=>a.start-b.start)[0];
}
// «800 м», «1,2 км», «14 км».
export function kmLabel(metres:number){
 if(!Number.isFinite(metres)||metres<0)return '';
 if(metres<950)return t('{v} м',{v:Math.max(100,Math.round(metres/100)*100)});
 const km=metres/1000;return t('{v} км',{v:km<10?km.toFixed(1).replace('.',','):String(Math.round(km))});
}
export type JobSort='near'|'fee'|'soon';
// The order of the list: nearest (by the straight line from the cleaner's point), dearest, or soonest. Without a known
// distance «Ближе» keeps the time order. Ties go by time.
export function sortJobs(list:Row[],by:JobSort,metres:(j:Row)=>number|null):Row[]{
 const far=(j:Row)=>{const m=metres(j);return m==null?Infinity:m;};
 return [...list].sort((a,b)=>by==='fee'?Number(b.fee)-Number(a.fee)||a.start-b.start:by==='near'?far(a)-far(b)||a.start-b.start:a.start-b.start||Number(b.fee)-Number(a.fee));
}
// The best job for the folded card: nothing that clashes, then the nearest and the soonest; the money breaks a tie.
// Distance counts in steps of 2 km, so a job 300 m closer does not beat one that starts hours earlier.
export function bestJob(list:Row[],metres:(j:Row)=>number|null):Row|undefined{
 const step=(j:Row)=>{const m=metres(j);return m==null?0:Math.floor(m/2000);};
 return [...list].sort((a,b)=>step(a)-step(b)||a.start-b.start||Number(b.fee)-Number(a.fee))[0];
}
// «Сегодня», «Завтра», «5 декабря»: the days of the list, in the order of the jobs given.
const MONTHS=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
export function dayTitle(at:number,now:number){
 const d=day(at)-day(now);if(d<=0)return t('Сегодня');if(d===1)return t('Завтра');
 const date=new Date((Number(at)+ZONE)*1000);return date.getUTCDate()+' '+t(MONTHS[date.getUTCMonth()]);
}
export function byDays(list:Row[],now:number):{title:string;jobs:Row[]}[]{
 const out:{title:string;jobs:Row[]}[]=[];
 for(const j of list){const title=dayTitle(j.start,now),group=out.find(g=>g.title===title);if(group)group.jobs.push(j);else out.push({title,jobs:[j]});}
 return out;
}
// Q-644: «Показать ещё» cuts after today, never inside it: today's jobs are all on the list, the later days `count` at a time.
export function shownJobs(sorted:Row[],now:number,count:number):{shown:Row[];hidden:number}{
 const today=dayTitle(now,now),isToday=(j:Row)=>Number(j.start)<=now||dayTitle(j.start,now)===today;
 const first=sorted.filter(isToday),later=sorted.filter(j=>!isToday(j)),rest=later.slice(0,Math.max(0,count-first.length));
 const keep=new Set([...first,...rest]);
 return {shown:sorted.filter(j=>keep.has(j)),hidden:later.length-rest.length};
}
// «14:00» of a job, Kazakhstan time.
export function clock(at:number){const d=new Date((Number(at)+ZONE)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');}

// How the cleaner gets in, in the cleaner's words (cleaner audit 2026-12-02: the guest's «Встреча с хозяином» said
// nothing to a cleaner). The owner's forms keep their own labels (lib/listings.ts checkinMethods).
const KEYS:Record<string,string>={meet:'Ключи у владельца',lockbox:'Ключи в сейфе',smartlock:'Умный замок',reception:'Ключи на стойке'};
export function cleanerKeys(method:unknown):string{const key=KEYS[String(method||'')];return key?t(key):'';}
