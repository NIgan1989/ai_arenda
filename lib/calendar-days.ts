import {t as tr} from './i18n';
import {isHome,wordsOf} from './stay-words';
// Q-404: a bath, a hall or a field speaks its own words («Гости ушли», «Гости на месте»), not those of a home.
// The calendar of one account as days: what happens on each day, said the way a person reads a diary.
// Kazakhstan keeps one time all year (UTC+5), so a day is cut by a fixed shift and no time zone table is needed.
type Row=Record<string,any>;
const SHIFT=18000,DAY=86400;
export type CalendarTone='stay'|'request'|'cleaning'|'done'|'late';
export type CalendarEntry={key:string;kind:'booking'|'job';id:string;title:string;start:number;end:number;planned:number;tone:CalendarTone;status:string;waiting?:boolean};
export const dayStart=(t:number)=>Math.floor((t+SHIFT)/DAY)*DAY-SHIFT;
const clock=(t:number)=>{const m=Math.floor(((t+SHIFT)%DAY)/60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
// A confirmed stay whose checkout nobody confirmed and a cleaning nobody accepted still occupy the flat,
// so they run on until now and never silently end at the planned time.
// An open cleaning that cleaners answered waits for the owner, like a guest's request: it says how many answered.
function jobAnswers(j:Row,applications:Row[]|undefined,now:number):{status:string;waiting?:boolean;late?:boolean}{
 const count=j.status==='open'&&!j.assigned_to&&j.end>now?(applications||[]).filter((a:Row)=>a.job_id===j.id&&a.status==='pending').length:0;
 if(count)return {status:count===1?tr('Откликнулся исполнитель'):tr('Откликов: {count}',{count}),waiting:true};
 // Past its end without a result: the flat card says so first, not «Нужен исполнитель».
 if(['open','assigned','in_progress'].includes(j.status)&&j.end<=now)return {status:tr('Уборка просрочена'),late:true};
 return {status:j.status==='completed'?tr('Уборка принята'):j.status==='submitted'?tr('Ждёт приёмки'):j.status==='in_progress'?tr('Уборка идёт'):j.assigned_to?tr('Исполнитель назначен'):tr('Нужен исполнитель')};
}
export function calendarEntries(data:Row,role:string,property:string,now:number):CalendarEntry[]{
 const stays:CalendarEntry[]=(data.bookings||[]).filter((b:Row)=>['confirmed','requested','completed'].includes(b.status)&&(!property||b.property_id===property)).map((b:Row)=>{const late=b.status==='confirmed'&&!b.terms?.actual_checkout&&b.end<=now;return {key:'booking:'+b.id,kind:'booking' as const,id:b.id,title:b.title,start:b.start,planned:b.terms?.actual_checkout||b.end,end:b.terms?.actual_checkout||(b.status==='confirmed'?Math.max(b.end,now+1):b.end),tone:late?'late' as const:b.status==='requested'?'request' as const:b.status==='completed'?'done' as const:'stay' as const,status:late?(isHome(b)?tr('Выезд не подтверждён'):wordsOf(b).leaveNotOk):b.status==='requested'?tr('Заявка ждёт ответа'):b.status==='completed'?(isHome(b)?tr('Выезд подтверждён'):wordsOf(b).leaveOk):b.terms?.actual_checkin?(isHome(b)?tr('Гость заселён'):wordsOf(b).guestIn):tr('Бронь подтверждена')};});
 const jobs:CalendarEntry[]=(role==='guest'?[]:data.jobs||[]).filter((j:Row)=>j.status!=='cancelled'&&(!property||j.property_id===property)&&(role!=='cleaner'||j.assigned_to===data.user?.id)).map((j:Row)=>({key:'job:'+j.id,kind:'job' as const,id:j.id,title:j.title,start:j.start,planned:j.end,end:j.status==='completed'?j.end:Math.max(j.end,now+1),...(({late,...answer})=>({tone:late?'late' as const:j.status==='completed'?'done' as const:'cleaning' as const,...answer}))(jobAnswers(j,data.applications,now))}));
 return [...stays,...jobs].sort((a,b)=>a.start-b.start||a.key.localeCompare(b.key));
}
export const entriesOn=(entries:CalendarEntry[],day:number)=>entries.filter(e=>e.start<day+DAY&&e.end>day);
// Six weeks from the Monday on or before the first of the month that holds `day`.
export function monthGrid(day:number){
 const d=new Date((day+SHIFT)*1000),first=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)/1000-SHIFT,weekday=(new Date((first+SHIFT)*1000).getUTCDay()+6)%7;
 return Array.from({length:42},(_,i)=>first+(i-weekday)*DAY);
}
export function shiftMonth(day:number,by:number){const d=new Date((day+SHIFT)*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+by,1)/1000-SHIFT;}
export const sameMonth=(a:number,b:number)=>{const x=new Date((a+SHIFT)*1000),y=new Date((b+SHIFT)*1000);return x.getUTCFullYear()===y.getUTCFullYear()&&x.getUTCMonth()===y.getUTCMonth();};
export const dayNumber=(day:number)=>new Date((day+SHIFT)*1000).getUTCDate();
// What this entry means on this particular day: «Заезд в 14:00», «Выезд до 12:00», «Весь день», «05:05–06:35».
// The planned end is shown on its own day; a stay or a cleaning that runs over it simply takes the following days whole.
export function dayLine(entry:CalendarEntry,day:number){
 const begins=entry.start>=day,ends=entry.planned>day&&entry.planned<=day+DAY;
 if(begins&&ends)return clock(entry.start)+'–'+clock(entry.planned);
 if(entry.kind==='job')return begins?tr('С {time}',{time:clock(entry.start)}):ends?tr('До {time}',{time:clock(entry.planned)}):tr('Весь день');
 return begins?tr('Заезд в {time}',{time:clock(entry.start)}):ends?tr('Выезд до {time}',{time:clock(entry.planned)}):tr('Весь день');
}
