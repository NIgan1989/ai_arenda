import {t as tr} from './i18n';
import {wordsOf} from './stay-words';
type Row=Record<string,any>;
export function duration(seconds:number){
 const n=Math.max(0,Math.floor(seconds)),days=Math.floor(n/86400),hours=Math.floor(n%86400/3600),minutes=Math.floor(n%3600/60),rest=n%60;
 return (days?tr('{days} д.',{days})+' ':'')+[hours,minutes,rest].map(v=>String(v).padStart(2,'0')).join(':');
}
// The agreed end remains the deadline; a late start never silently extends a stay or cleaning.
export function activity(kind:'booking'|'job',item:Row,t:number){
 const started=kind==='booking'?item.terms?.actual_checkin:item.started_at;
 const stopped=kind==='booking'?item.terms?.actual_checkout:item.submitted_at;
 const finished=kind==='booking'?item.status==='completed':['submitted','completed'].includes(item.status);
 if(['cancelled','expired','requested','open'].includes(item.status))return null;
 const w=wordsOf(kind==='booking'?item:null),deadline=Number(item.end),elapsed=started?Math.max(0,(stopped||t)-started):null;
 const phase=finished?'stopped':!started?'waiting':t>=deadline?'overdue':'running';
 // A stay past its end with a proposal to extend it still open is not «Просрочено»: the guest asked to stay and waits
 // for the answer (guest audit 2026-12-12, Q-264). The clock counts to the deadline of the answer.
 const asking=kind==='booking'&&phase==='overdue'?(item.changes||[]).find((c:Row)=>c.status==='pending'&&Number(c.expires_at)>t&&Number(c.end)>deadline):null;
 if(asking)return {kind,phase:'running' as const,started:started||null,stopped:null,deadline:Number(asking.expires_at),elapsed,seconds:Number(asking.expires_at)-t,label:tr('Ждём ответ о продлении'),progress:1};
 return {kind,phase,started:started||null,stopped:stopped||null,deadline,elapsed,
  seconds:phase==='stopped'?elapsed:Math.abs(deadline-t),
  label:phase==='stopped'?(kind==='booking'?w.done:item.status==='submitted'?tr('Отчёт на проверке'):/* Q-922: the money came, the deal is closed: the head says so. */item.payment_received_at?(Number(item.fee)>0?tr('Оплата получена · {v} ₸',{v:Number(item.fee).toLocaleString('ru-RU').replace(/\s/g,' ')}):tr('Оплата получена')):tr('Уборка принята')):phase==='waiting'?(kind==='booking'?w.waitArrive:item.status==='in_progress'?tr('Начало не зафиксировано'):tr('Ожидаем начала уборки')):phase==='overdue'?tr('Просрочено'):kind==='booking'?w.untilLeave:tr('До окончания уборки'),
  progress:started?Math.min(1,Math.max(0,((stopped||t)-started)/Math.max(1,deadline-started))):0};
}
