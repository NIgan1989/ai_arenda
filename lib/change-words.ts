import {recordSpan} from './record-span';
import {dateText} from './i18n';
// A proposed change of a booking said the same way in the notices, the owner's feed and the decision sheet (guest audit
// 2026-12-12, Q-262…Q-268): what was, what it becomes, how many hours more or less, and the money it adds.
// Rows of the database or of the app's state: only these fields are read, each through Number() or String().
type Stay=Record<string,unknown>;
type Change=Record<string,unknown>;
const tenge=(n:number)=>Math.abs(n).toLocaleString('ru-RU').replace(/ | /g,' ')+' ₸';
export const clock=(v:number)=>dateText(v*1000,{timeZone:'Asia/Almaty',hour:'2-digit',minute:'2-digit'});
const dayKey=(v:number)=>new Date((v+5*3600)*1000).toISOString().slice(0,10);
/** The new checkout: the time alone when it stays on the old checkout's day, «18 дек., 10:39» when the day moves (Q-372). */
export const until=(old:number,v:number)=>dayKey(old)===dayKey(v)?clock(v):dateText(v*1000,{timeZone:'Asia/Almaty',day:'numeric',month:'short'}).replace(/\.$/,'')+'., '+clock(v);
/** An extension keeps the arrival and moves only the checkout later. */
export const isExtension=(b:Stay,c:Change)=>Number(c.start)===Number(b.start)&&Number(c.end)>Number(b.end);
/** «+1 ч», «−2 ч», «+1 сут.», or '' when the length of the stay stays. */
export function lengthDelta(b:Stay,c:Change){
 const d=(Number(c.end)-Number(c.start))-(Number(b.end)-Number(b.start));if(!d)return '';
 const sign=d>0?'+':'−',a=Math.abs(d);
 return a%86400===0?sign+a/86400+' сут.':sign+Math.round(a/3600*10)/10+' ч';
}
/** «+1 750 ₸», «−3 500 ₸» or '' when the price stays. */
export function moneyDelta(b:Stay,c:Change){const d=Number(c.amount)-(Number(b.amount)||0);return d?(d>0?'+':'−')+tenge(d):'';}
/** The facts of the owner's (or guest's) decision: before, after, the difference in money. */
export function changeFacts(b:Stay&{paid?:number},c:Change):[string,string][]{
 const length=lengthDelta(b,c),diff=moneyDelta(b,c);
 return [['Было',recordSpan(Number(b.start),Number(b.end))],['Стало',recordSpan(Number(c.start),Number(c.end))+(length?' ('+length+')':'')],['Стоимость',tenge(Number(c.amount))+(diff?' ('+diff+')':'')],...(Number(b.paid)>0?[['Оплачено',tenge(Number(b.paid))] as [string,string]]:[])];
}
/** The feed row and the notice to the side that answers. */
export function changeAsk(b:Stay,c:Change,proposer:string){
 const who=proposer==='owner'?'Владелец':'Гость',title='«'+String(b.title||'жильё')+'»',diff=moneyDelta(b,c),answer=c.expires_at?' Ответьте до '+clock(Number(c.expires_at))+'.':'';
 if(isExtension(b,c))return who+' просит продлить '+title+' до '+until(Number(b.end),Number(c.end))+(diff?', '+diff:'')+'.'+answer;
 return who+' предлагает изменить '+title+': '+recordSpan(Number(c.start),Number(c.end))+', '+tenge(Number(c.amount))+'.'+answer;
}
/** The short title of the feed row: «Продление» or «Изменение брони». */
export const changeTitle=(b:Stay,c:Change)=>isExtension(b,c)?'Продление':'Изменение брони';
/** The proposer hears the answer: «Владелец согласился: «Студия» до 12:30, доплата 1 750 ₸.» */
export function changeAnswered(b:Stay,c:Change,decider:string,accepted:boolean){
 const who=decider==='owner'?'Владелец':'Гость',title='«'+String(b.title||'жильё')+'»',extra=Number(c.amount)-(Number(b.amount)||0);
 if(!accepted)return who+(isExtension(b,c)?' отказал в продлении '+title+'. Выезд в '+clock(Number(b.end))+'.':' отказал в изменении '+title+'. Остаётся '+recordSpan(Number(b.start),Number(b.end))+'.');
 return who+' согласился: '+title+(isExtension(b,c)?' до '+until(Number(b.end),Number(c.end)):', '+recordSpan(Number(c.start),Number(c.end)))+(extra>0?', доплата '+tenge(extra):extra<0?', стоимость '+tenge(Number(c.amount)):'')+'.';
}
