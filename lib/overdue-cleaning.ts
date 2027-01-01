import {epoch,uuid,q,rows,type OperationConfig} from './operation-core';
import {OVERDUE_ESCALATE} from './overdue-text';
import {ruleFor,minutesLabel,DECISION_RULES} from './decision-rules';
import {shortWindowNote} from './arrival-shift';
import {isQuiet,morningAfter} from './night-hours';
// The shortest wait an owner can choose: the sweep picks the job up then and checks the owner's own time.
const SILENT_MIN=Math.min(...DECISION_RULES.find(r=>r.key==='overdue_job')!.options)*60;
type Row=Record<string,any>;

const notice=(db:D1Database,user:string,body:string,dedupe:string,at:number)=>q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),user,body,dedupe,at);
const admins=(config:{PLATFORM_ADMIN_IDS?:string})=>typeof config.PLATFORM_ADMIN_IDS==='string'?config.PLATFORM_ADMIN_IDS.split(',').map(v=>v.trim()).filter(Boolean):[];

// The cleaning goes back to the search for a new cleaner: a fresh window of the same length, cut at the next confirmed
// arrival so the job never advertises time inside a stay; null when there is no room left before it or a later guest is
// already inside. The window never opens before the job's own planned time or, for a cleaning after a stay, before that
// guest's checkout (28.11, Торайгырова 64: a release at 11:10 moved the cleaning after the stay to the morning before the
// guest even arrived, the cleaner then waited for a checkout that could not come and the job went overdue).
export async function releaseWindow(db:D1Database,job:Row,at:number){
 // Another guest already lives there: a cleaning now would run into the stay.
 if(await q(db,"SELECT 1 FROM bookings WHERE property_id=? AND status='confirmed' AND start<=? AND id<>COALESCE(?,'')",job.property_id,at,job.booking_id).first())return null;
 const length=Math.max(3600,Number(job.end)-Number(job.start));
 // The stay this cleaning follows has not ended yet: its planned checkout is the earliest start.
 const own=job.booking_id?await q(db,"SELECT b.end FROM bookings b LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=? AND b.status IN ('requested','confirmed') AND t.actual_checkout IS NULL",job.booking_id).first<Row>():null;
 const from=Math.max(at,Number(job.start)||0,Number(own?.end)||0);
 const next=await q(db,"SELECT MIN(start) start FROM bookings WHERE property_id=? AND status='confirmed' AND start>=? AND id<>COALESCE(?,'')",job.property_id,from,job.booking_id).first<Row>();
 // A stay from an outside calendar (Airbnb, Booking…) ends the window the same way as ours.
 const outside=await q(db,'SELECT MIN(x.start) start FROM external_blocks x JOIN calendar_sources c ON c.id=x.source_id WHERE x.property_id=? AND c.enabled=1 AND x.end>?',job.property_id,from).first<Row>();
 if(outside?.start&&Number(outside.start)<=from)return null;
 const limits=[next?.start,outside?.start].filter(v=>v!=null&&v!==undefined).map(Number);
 // At night nobody comes: the new window opens in the morning when the next guest leaves room for it (lib/night-hours.ts).
 if(isQuiet(from)){const morning=morningAfter(from),late=limits.length?Math.min(morning+length,...limits):morning+length;if(late-morning>=Math.min(length,3600))return {start:morning,end:late};}
 const end=limits.length?Math.min(from+length,...limits):from+length;
 return end-from>=1800?{start:from,end}:null;
}
// The reserve returns (trigger), the previous cleaner's response is closed so the job leaves their list.
// `closed` is how the previous cleaner's response ends: 'released' when they gave the job up themselves (Q-040).
export function releaseStatements(db:D1Database,job:Row,window:{start:number;end:number},at:number,closed:'rejected'|'released'|'removed'='rejected'){
 return [
  q(db,"UPDATE cleaning_jobs SET status='open',assigned_to=NULL,started_at=NULL,start=?,end=?,overdue_step=0 WHERE id=? AND version=? AND status IN ('assigned','in_progress')",window.start,window.end,job.id,job.version),
  q(db,"UPDATE applications SET status=? WHERE job_id=? AND user_id=? AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND assigned_to IS NULL)",closed,job.id,job.assigned_to,job.id),
  q(db,"UPDATE property_operations SET readiness='awaiting_cleaning',version=version+1,updated_at=? WHERE property_id=? AND readiness='cleaning' AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND status IN ('in_progress','submitted'))",at,job.property_id,job.id,job.property_id)
 ];
}

// Nobody took a cleaning before its end. Step 1: with the owner's autopilot on and the flat free, the AI gives the search
// one new window of the same length and tells the owner. Step 2: still nobody (or no window) — the owner decides, told once,
// with the reason when there is simply no other cleaner in the city.
async function sweepUnclaimed(db:D1Database,at:number,result:Row){
 const list=await rows(db,"SELECT j.*,p.title,p.city,COALESCE(r.auto_offers,0) auto_offers,(SELECT COUNT(*) FROM profiles c WHERE c.city=p.city AND c.id<>j.owner_id AND EXISTS(SELECT 1 FROM json_each(c.roles) WHERE value='cleaner')) cleaners FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id LEFT JOIN operation_rules r ON r.property_id=j.property_id WHERE j.status='open' AND j.assigned_to IS NULL AND j.overdue_step<2 AND j.end<=? ORDER BY j.end LIMIT 50",at);
 for(const j of list){
  const title=j.title||'жильё',step=Number(j.overdue_step)||0,vacant=!j.booking_id||await q(db,"SELECT 1 FROM bookings WHERE id=? AND status='completed'",j.booking_id).first();
  const window=step<1&&Number(j.auto_offers)&&vacant?await releaseWindow(db,j,at):null;
  const why=Number(j.cleaners)?'':' В городе '+(j.city||'')+' пока нет других исполнителей.';
  if(window){
   const until=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(window.end*1000));
   const r=await db.batch([
    q(db,"UPDATE cleaning_jobs SET start=?,end=?,overdue_step=1 WHERE id=? AND version=? AND status='open' AND assigned_to IS NULL AND overdue_step=0",window.start,window.end,j.id,j.version),
    // Answers to the old time do not count for the new one: cleaners answer again.
    q(db,"UPDATE applications SET status='rejected' WHERE job_id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND overdue_step=1 AND end=?)",j.id,j.id,window.end),
    q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND overdue_step=1 AND end=?)",uuid(),j.owner_id,(window.start>at+600?'ИИ-администратор: ночью уборку «'+title+'» никто не взял. Утром ищу исполнителя снова, уборка с '+new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(window.start*1000))+' до '+until+'.':'ИИ-администратор: никто не взял уборку «'+title+'» вовремя. Я продлил поиск до '+until+'.')+why,'owner:unclaimed-reposted:'+j.id+':'+j.end,at,j.id,window.end),
    q(db,"INSERT INTO audit_events SELECT ?,'ai-administrator',?,'job.unclaimed_reposted',? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND overdue_step=1 AND end=?)",uuid(),j.id,at,j.id,window.end)]);
   if(r[0].meta.changes)result.reposted++;continue;
  }
  const r=await db.batch([
   q(db,'UPDATE cleaning_jobs SET overdue_step=2 WHERE id=? AND overdue_step=? AND end=?',j.id,step,j.end),
   q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE changes()>0",uuid(),j.owner_id,'ИИ-администратор: срок уборки «'+title+'» прошёл, исполнителя нет.'+why+' Откройте уборку: искать на новое время, закрыть, если убрали сами, или отменить.','owner:unclaimed:'+j.id+':'+j.end,at)]);
  if(r[0].meta.changes)result.unclaimed++;
 }
}

// A cleaner who has not started when the flat is already free is noticed at the start, not at the end of the window:
// 15 minutes after the start the cleaner is asked «Вы в пути?» and the owner is told; 45 minutes after it, with no
// start and no «Опаздываю», the AI gives the cleaning to someone else (the owner can switch that off in
// «Автопилот: решения и сроки»). «Опаздываю» moves the start by half an hour, so the clock starts over by itself.
export const LATE_ASK=900,LATE_RELEASE=2700;
// The newest open appeal the assigned cleaner raised about this job (lib/service.ts issueWrite).
const HELD="(SELECT i.description FROM administrator_issues i WHERE i.entity_kind='job' AND i.entity_id=j.id AND i.opened_by=j.assigned_to AND i.status='open' ORDER BY i.created_at DESC LIMIT 1)";
const heldNotice=(db:D1Database,j:Row,title:string,start:number,at:number)=>notice(db,j.owner_id,j.issue
 ?'ИИ-администратор: исполнитель не может начать уборку «'+title+'»: '+String(j.issue).split('\n')[0].slice(0,300)+' Ответьте ему в карточке уборки. Снять исполнителя можете только вы.'
 :'ИИ-администратор: исполнитель на месте «'+title+'» с '+clockOf(Number(j.arrived_at))+', но уборку ещё не начал. Свяжитесь с ним в карточке уборки.','owner:late-held:'+j.id+':'+start,at);
const clockOf=(at:number)=>new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(at*1000));
async function sweepLateStart(db:D1Database,at:number,result:Row){
 // The clock runs from the latest of: the planned start, the guest's confirmed checkout, the last change of the job
 // (an assignment made after the start counts from the assignment, not from the start). A short cleaning stays on this
 // clock after its window ends, so the 45-minute promise holds; an hour past it the end-based sweep below takes over.
 const since="MAX(j.start,COALESCE((SELECT t.actual_checkout FROM booking_terms t WHERE t.booking_id=j.booking_id),0),COALESCE((SELECT MAX(a.created_at) FROM audit_events a WHERE a.entity_id=j.id),0))";
 const list=await rows(db,`SELECT j.*,p.title,p.cleaning_minutes,${since} since,${HELD} issue,EXISTS(SELECT 1 FROM audit_events a WHERE a.entity_id=j.id AND a.actor_id=j.assigned_to AND a.action='job.cleaner_late') warned FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.status='assigned' AND j.assigned_to IS NOT NULL AND ${since}>? AND j.start<=? AND ${since}<=? AND (j.booking_id IS NULL OR EXISTS(SELECT 1 FROM bookings b WHERE b.id=j.booking_id AND b.status='completed')) ORDER BY j.start LIMIT 50`,at-LATE_RELEASE-3600,at-LATE_ASK,at-LATE_ASK);
 for(const j of list){
  const title=j.title||'жильё',start=Number(j.since),rule=await ruleFor(db,j.owner_id,'overdue_job');
  // The cleaner is at the door or told what stops them («Не могу попасть в жильё…»): they have answered, so the AI
  // neither asks «Вы в пути?» nor takes the job away (Q-318). The owner hears what the cleaner said, once; only the owner
  // can give the job to someone else.
  if(j.issue||j.arrived_at){
   if((await db.batch([heldNotice(db,j,title,start,at)]))[0].meta.changes)result.held++;
   continue;
  }
  if(at>=start+LATE_RELEASE&&rule.on){
   const window=await releaseWindow(db,j,at);
   if(window){
    const r=await db.batch([...releaseStatements(db,j,window,at,'removed'),
     q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",uuid(),j.assigned_to,'ИИ-администратор снял вас с уборки «'+title+'»: '+(j.warned?'вы предупредили об опоздании, но не начали её к '+clockOf(Number(j.start))+'.':'вы не начали её и не ответили.'),'cleaner:late-released:'+j.id+':'+start,at,j.id),
     q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",uuid(),j.owner_id,'ИИ-администратор: '+(j.warned?'исполнитель предупредил об опоздании, но не начал уборку «'+title+'» к '+clockOf(Number(j.start))+'.':'исполнитель не пришёл на уборку «'+title+'» и не ответил.')+' Я вернул уборку в поиск до '+clockOf(window.end)+'.'+shortWindowNote(window,Number(j.cleaning_minutes)*60),'owner:late-released:'+j.id+':'+start,at,j.id),
     q(db,"INSERT INTO audit_events SELECT ?,'ai-administrator',?,'job.late_start_released',? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",uuid(),j.id,at,j.id)]);
    if(r[0].meta.changes){result.released++;continue;}
   }
  }
  const asked=await db.batch([
   notice(db,j.assigned_to,'ИИ-администратор: уборка «'+title+'» должна была начаться в '+clockOf(start)+'. Вы в пути? '+(j.warned?/* Q-427: «Опаздываю» was already used; a second one is refused, so it is not offered. */'На месте нажмите «Начать уборку». Об опоздании вы уже предупреждали: если не успеваете, откажитесь от задания.':'На месте нажмите «Начать уборку», если задерживаетесь — «Опаздываю».')+(rule.on?' Если не ответите до '+clockOf(start+LATE_RELEASE)+', уборку передадут другому исполнителю.':''),'cleaner:late-start:'+j.id+':'+start,at),
   notice(db,j.owner_id,'ИИ-администратор: исполнитель ещё не начал уборку «'+title+'». Я спросил, где он.'+(rule.on?' Если не ответит до '+clockOf(start+LATE_RELEASE)+', найду замену.':' Решение о замене за вами: в карточке уборки.'),'owner:late-start:'+j.id+':'+start,at)]);
  if(asked[0].meta.changes)result.reminded++;
 }
}
export async function sweepOverdueJobs(db:D1Database,config:OperationConfig&{PLATFORM_ADMIN_IDS?:string}={}){
 const at=epoch(),result={reminded:0,warned:0,released:0,escalated:0,reposted:0,unclaimed:0,held:0},list=admins(config);
 await sweepUnclaimed(db,at,result);
 await sweepLateStart(db,at,result);
 const late=await rows(db,"SELECT j.*,p.title,p.cleaning_minutes,"+HELD+" issue,(j.booking_id IS NULL OR EXISTS(SELECT 1 FROM bookings b WHERE b.id=j.booking_id AND b.status='completed')) vacant,(SELECT MIN(nb.start) FROM bookings nb WHERE nb.property_id=j.property_id AND nb.status='confirmed' AND nb.start>=j.start AND (j.booking_id IS NULL OR nb.id<>j.booking_id)) next_arrival FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.status IN ('assigned','in_progress') AND j.assigned_to IS NOT NULL AND (j.overdue_step=0 AND j.end<=? OR j.overdue_step=1 AND j.end<=? OR j.overdue_step=2 AND j.status='in_progress' AND j.end<=?) ORDER BY j.end LIMIT 50",at,at-SILENT_MIN,at-OVERDUE_ESCALATE);
 for(const j of late){
  // The next guest is due within half an hour or already here (Q-455/456): no «продлите срок», the time is said instead.
  const next=Number(j.next_arrival)||0,due=!!next&&next<=at+1800,guestText=due?(next<=at?' Следующий гость уже приехал ('+clockOf(next)+').':' Следующий гость в '+clockOf(next)+'.'):'';
  const title=j.title||'жильё',step=Number(j.overdue_step)||0,started=j.status==='in_progress',mark=(to:number)=>q(db,'UPDATE cleaning_jobs SET overdue_step=? WHERE id=? AND overdue_step=? AND end=?',to,j.id,step,j.end);
  if(step<1){
   await db.batch([mark(1),
    notice(db,j.assigned_to,'ИИ-администратор: срок уборки «'+title+'» истёк.'+guestText+' '+(due?(started?'Сдайте отчёт или напишите владельцу.':'Напишите владельцу в чате.'):started?'Отправьте отчёт или продлите срок в карточке задания.':'Начните уборку, продлите срок или откажитесь от задания в карточке.'),'cleaner:overdue-remind:'+j.id+':'+j.end,at),
    notice(db,j.owner_id,(due?'ИИ-администратор: гость приезжает в '+clockOf(next)+', а уборка «'+title+'» не закончена. Свяжитесь с исполнителем и гостем.':'ИИ-администратор: уборка «'+title+'» просрочена. Я напомнил исполнителю. В карточке уборки можно продлить срок или найти замену.'),'owner:overdue-remind:'+j.id+':'+j.end,at)]);
   result.reminded++;continue;
  }
  const rule=step<2?await ruleFor(db,j.owner_id,'overdue_job'):null;
  if(rule&&at-j.end>=rule.minutes*60){
   // The cleaner never started although the flat is free: the AI does not wait for the owner and looks for someone else,
   // unless the owner switched this off in «Автопилот: решения и сроки».
   const window=rule.on&&!started&&j.vacant&&!j.issue&&!j.arrived_at?await releaseWindow(db,j,at):null;
   if(window){
    const r=await db.batch([...releaseStatements(db,j,window,at,'removed'),
     q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",uuid(),j.assigned_to,'ИИ-администратор снял вас с уборки «'+title+'»: работа не начата в срок.','cleaner:overdue-released:'+j.id+':'+j.end,at,j.id),
     q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",uuid(),j.owner_id,'ИИ-администратор: исполнитель не начал уборку «'+title+'» и не ответил. Я вернул уборку в поиск, выберите нового исполнителя из откликов.'+shortWindowNote(window,Number(j.cleaning_minutes)*60),'owner:overdue-released:'+j.id+':'+j.end,at,j.id),
     q(db,"INSERT INTO audit_events SELECT ?,'ai-administrator',?,'job.overdue_released',? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",uuid(),j.id,at,j.id)]);
    if(r[0].meta.changes)result.released++;continue;
   }
   await db.batch([mark(2),notice(db,j.owner_id,'ИИ-администратор: исполнитель не ответил '+minutesLabel(rule.minutes)+' по уборке «'+title+'». '+(due?'Гость приезжает в '+clockOf(next)+': свяжитесь с исполнителем и гостем.':started?'Продлите срок, закройте уборку, если она сделана, или найдите другого исполнителя.':'Подтвердите выезд гостя или продлите срок.'),'owner:overdue-silent:'+j.id+':'+j.end,at)]);
   result.warned++;continue;
  }
  if(step===2&&started&&at-j.end>=OVERDUE_ESCALATE){
   await db.batch([mark(3),
    notice(db,j.owner_id,'ИИ-администратор передал задержку уборки «'+title+'» администратору сервиса. Вы по-прежнему можете продлить срок, закрыть уборку или найти замену.','owner:overdue-escalated:'+j.id+':'+j.end,at),
    notice(db,j.assigned_to,'ИИ-администратор: уборка «'+title+'» просрочена больше чем на 2 часа, ситуацию смотрит администратор сервиса. Отправьте отчёт или напишите владельцу в чате.','cleaner:overdue-escalated:'+j.id+':'+j.end,at),
    ...list.map(admin=>notice(db,admin,'Уборка «'+title+'» просрочена больше чем на 2 часа, отчёта нет. Свяжитесь с владельцем и исполнителем.','admin:overdue-job:'+j.id+':'+j.end+':'+admin,at))]);
   result.escalated++;
  }
 }
 return result;
}
