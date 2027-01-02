import {stayWords,wordsOf,venueOr,TYPE_SQL} from './stay-words';
import {epoch,uuid,q,rows,type OperationConfig} from './operation-core';
import {RentalService} from './service';
import {DomainError} from './domain';
import {REFUND_HOLD_BY} from './account-restrictions';
import {reviewCleaning} from './cleaning-review';
import {ruleFor,minutesLabel} from './decision-rules';
type Row=Record<string,any>; // eslint-disable-line @typescript-eslint/no-explicit-any

// Nobody waits forever for an owner who is silent, with the autopilot or without it. Three places where a
// process used to stop for good: the guest at the door, the guest who left, the cleaner's report, the cleaner's pay,
// the guest's deposit and the refund after a cancellation. Each has a
// time after which the AI administrator acts by itself or calls the service administrator; each notice is said once.
export const CHECKIN_WAIT=600,CHECKIN_HANDOVER=1800,ACCEPT_WAIT=24*3600,PAY_TELL=24*3600,PAY_HANDOVER=72*3600,
 CHECKOUT_WAIT=1800,CHECKOUT_HANDOVER=7200,GUEST_LEFT_MIN=900,DOOR_REMIND=900,DOOR_HANDOVER=1800,MONEY_TELL=24*3600,MONEY_HANDOVER=5*86400;
const admins=(config:{PLATFORM_ADMIN_IDS?:string})=>typeof config.PLATFORM_ADMIN_IDS==='string'?config.PLATFORM_ADMIN_IDS.split(',').map(v=>v.trim()).filter(Boolean):[];
const notice=(db:D1Database,user:string,body:string,dedupe:string,at:number)=>q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),user,body,dedupe,at);
const tenge=(n:number)=>Number(n).toLocaleString('ru-RU').replace(/ | /g,' ')+' ₸';
const said=(r:D1Result[])=>r.some(x=>!!x?.meta?.changes);

// The guest paid, came and said so. The guest's word is enough (2026-12-02): the check-in is confirmed at once, as soon
// as the money and the home are there, whichever came last. A home that is not
// marked ready is the owner's to answer at once; half an hour after the guest's word the service administrator is called.
async function arrivals(db:D1Database,at:number,result:Row,admin:string[]){
 // Arrivals already asked about (the home is not ready) go after the ones not tried yet and take turns among
 // themselves, so fifty blocked homes never keep a ready home or a new guest out of the batch.
 const list=await rows(db,`SELECT b.id,b.guest_id,p.owner_id,p.title,${TYPE_SQL},t.checkin_reported_at reported,EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=b.guest_id AND n.dedupe='guest:silence-checkin-ask:'||b.id) asked FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE b.status='confirmed' AND b.end>? AND t.checkin_reported_at IS NOT NULL AND t.checkin_reported_at<=? AND t.actual_checkin IS NULL AND b.payment_status='owner_verified' AND t.deposit_status<>'pending' ORDER BY asked,CASE asked WHEN 0 THEN t.checkin_reported_at ELSE RANDOM() END LIMIT 50`,at,at);
 for(const b of list){
  const title=b.title||'жильё';
  try{
   await new RentalService(db,b.owner_id).bookingAction(b.id,{action:'checkin'});
   await db.batch([notice(db,b.owner_id,venueOr(b,'ИИ-администратор подтвердил заселение гостя в «'+title+'»: гость оплатил и сообщил, что он на месте.','ИИ-администратор отметил: '+wordsOf(b).guestIn.toLowerCase()+' в «'+title+'». Гость оплатил и сообщил, что он на месте.'),'owner:silence-checkin-done:'+b.id,at),
    notice(db,b.guest_id,venueOr(b,'ИИ-администратор подтвердил ваше заселение в «'+title+'». Хорошего отдыха!','ИИ-администратор подтвердил: '+wordsOf(b).youIn.toLowerCase()+' в «'+title+'».'+(wordsOf(b)===stayWords('banya')?' Хорошего отдыха!':'')),'guest:silence-checkin-done:'+b.id,at)]);
   result.checkedIn++;continue;
  }catch(error){if(!(error instanceof DomainError))throw error;}
  await db.batch([notice(db,b.owner_id,venueOr(b,'ИИ-администратор: гость оплатил и ждёт у «'+title+'», а жильё не отмечено готовым. Нажмите «Жильё готово» в карточке жилья, и заселение подтвердится само.','ИИ-администратор: гость оплатил и ждёт у «'+title+'», а готовность не отмечена. Нажмите «'+wordsOf(b).ready+'» в карточке брони, и всё подтвердится само.'),'owner:silence-checkin-ask:'+b.id,at),
   notice(db,b.guest_id,'ИИ-администратор: оплата получена. Ждём, когда владелец подтвердит, что «'+title+'» готово. Если он не ответит, подключится администратор сервиса.','guest:silence-checkin-ask:'+b.id,at)]);
  if(b.reported>at-CHECKIN_HANDOVER||!admin.length)continue;
  if(said(await db.batch(admin.map(a=>notice(db,a,venueOr(b,'Гость оплатил и больше получаса ждёт заселения в «'+title+'»: владелец не подтвердил готовность жилья. Свяжитесь с владельцем и гостем.','Гость оплатил и больше получаса ждёт у «'+title+'»: владелец не подтвердил готовность. Свяжитесь с владельцем и гостем.'),'admin:silence-checkin:'+b.id+':'+a,at))))){
   await notice(db,b.guest_id,venueOr(b,'ИИ-администратор передал ваше заселение в «'+title+'» администратору сервиса. С вами свяжутся.','ИИ-администратор передал вашу бронь «'+title+'» администратору сервиса. С вами свяжутся.'),'guest:silence-checkin-escalated:'+b.id,at).run();
   result.escalated++;
  }
 }
}

// The guest is at the door and said «Я оплатил», but the owner has not checked the transfer. Ten minutes later the
// owner is asked to look at the bank; half an hour after the guest's word the service administrator is called. The
// access stays closed: only the owner's «Деньги получены» opens it (audit «Запуск», point 1).
async function transfers(db:D1Database,at:number,result:Row,admin:string[]){
 const list=await rows(db,`SELECT b.id,b.guest_id,p.owner_id,p.title,${TYPE_SQL},t.checkin_reported_at reported,COALESCE(t.payment_reported_amount,0)+COALESCE(t.deposit_reported_amount,0) sum FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE b.status='confirmed' AND b.end>?1 AND t.checkin_reported_at IS NOT NULL AND t.checkin_reported_at<=?2 AND t.actual_checkin IS NULL
  AND (b.payment_status<>'owner_verified' OR t.deposit_status='pending') AND (t.payment_reported_at IS NOT NULL OR t.deposit_reported_at IS NOT NULL)
  AND (b.payment_status='owner_verified' OR t.payment_reported_at IS NOT NULL) AND (t.deposit_status<>'pending' OR t.deposit_reported_at IS NOT NULL)
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=b.guest_id AND n.dedupe='guest:silence-transfer-escalated:'||b.id)
  AND (?3=1 OR NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=p.owner_id AND n.dedupe='owner:silence-transfer-ask:'||b.id))
  ORDER BY EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=p.owner_id AND n.dedupe='owner:silence-transfer-ask:'||b.id),t.checkin_reported_at LIMIT 50`,at,at-CHECKIN_WAIT,admin.length?1:0);
 for(const b of list){
  const title=b.title||'жильё';
  await db.batch([notice(db,b.owner_id,'ИИ-администратор: гость ждёт у «'+title+'» и сообщил о переводе '+tenge(b.sum)+'. Проверьте банк и нажмите в брони «Деньги получены» или «Перевод не пришёл».','owner:silence-transfer-ask:'+b.id,at),
   notice(db,b.guest_id,'ИИ-администратор: ваш перевод на проверке, платить заново не нужно. Я напомнил владельцу. Если он не ответит, подключится администратор сервиса.','guest:silence-transfer-ask:'+b.id,at)]);
  if(b.reported>at-CHECKIN_HANDOVER||!admin.length)continue;
  if(said(await db.batch(admin.map(a=>notice(db,a,'Гость больше получаса ждёт у «'+title+'»: сообщил о переводе '+tenge(b.sum)+', владелец не проверил деньги. Свяжитесь с владельцем и гостем.','admin:silence-transfer:'+b.id+':'+a,at))))){
   await notice(db,b.guest_id,'ИИ-администратор передал вашу бронь «'+title+'» администратору сервиса: владелец не проверил перевод. С вами свяжутся.','guest:silence-transfer-escalated:'+b.id,at).run();
   result.escalated++;
  }
 }
}

// A cleaning report nobody looked at for a day: a clean one is accepted for the owner, so the cleaner's work is
// closed and the home is ready; one with remarks goes to the service administrator, and the cleaner is told.
// A report already handed over leaves the list, so it never takes the place of the next ones.
async function reports(db:D1Database,at:number,result:Row,admin:string[]){
 const list=await rows(db,"SELECT j.*,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.status='submitted' AND j.assigned_to IS NOT NULL AND COALESCE(j.submitted_at,j.end)<=? AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.assigned_to AND n.dedupe=?||j.id||':'||j.version) ORDER BY j.end LIMIT 50",at-ACCEPT_WAIT,admin.length?'cleaner:silence-report:':'cleaner:silence-report-wait:');
 for(const job of list){
  const title=job.title||'жильё',review=await reviewCleaning(db,job);
  if(review.ok){
   try{
    const svc=new RentalService(db,job.owner_id);svc.silentAccept=true;
    await svc.jobAction(job.id,{action:'approve',expectedVersion:job.version});
    await notice(db,job.owner_id,'ИИ-администратор принял уборку «'+title+'»: отчёт сутки ждал вашего ответа, фото и чек-лист в порядке. Жильё готово к заселению.','owner:silence-accepted:'+job.id,at).run();
    result.accepted++;continue;
   }catch(error){if(!(error instanceof DomainError))throw error;}
  }
  // Nobody to hand it to: the cleaner hears the truth under a key of its own, so the report is handed over
  // as soon as a service administrator is set.
  if(!admin.length){await notice(db,job.assigned_to,'ИИ-администратор: владелец больше суток не отвечает на ваш отчёт об уборке «'+title+'». Я напомнил ему. Если ответа нет, нажмите «Есть проблема» в задании.','cleaner:silence-report-wait:'+job.id+':'+job.version,at).run();
   await notice(db,job.owner_id,'ИИ-администратор: отчёт об уборке «'+title+'» ждёт вашего ответа больше суток. Примите уборку или напишите, что переделать.','owner:silence-report-wait:'+job.id+':'+job.version,at).run();continue;}
  // Q-700: the owner did answer, with a complaint about the cleaning: «не отвечает» would be untrue to the cleaner.
  const disputed=!!(await rows(db,"SELECT 1 x FROM administrator_issues WHERE entity_kind='job' AND entity_id=? AND status='open' AND opened_by=? LIMIT 1",job.id,job.owner_id)).length;
  const toCleaner=disputed?'ИИ-администратор: отчёт об уборке «'+title+'» и жалоба владельца переданы администратору сервиса. Он свяжется с вами.':'ИИ-администратор: владелец больше суток не отвечает на ваш отчёт об уборке «'+title+'». Вопрос передан администратору сервиса.';
  // Q-957: the cleaner's own open issue on this job («Поломка или ущерб» in the report) now waits for the administrator:
  // the card says so instead of «ждём ответа» (lib/administrator.ts with_admin).
  const mine=await rows(db,"SELECT i.id FROM administrator_issues i JOIN operator_tickets t ON t.issue_id=i.id WHERE i.entity_kind='job' AND i.entity_id=? AND i.status='open' AND i.opened_by=? LIMIT 1",job.id,job.assigned_to);
  const r=await db.batch([notice(db,job.assigned_to,toCleaner,'cleaner:silence-report:'+job.id+':'+job.version,at),
   ...mine.map(i=>q(db,"INSERT OR IGNORE INTO operator_history(id,issue_id,actor_id,actor_role,action,body,visibility,created_at) VALUES (?,?,'ai-administrator','system','escalated',?,'participants',?)",'silence-admin:'+i.id,i.id,'Владелец больше суток не отвечает: вопрос передан администратору сервиса.',at)),
   ...admin.map(a=>notice(db,a,'Отчёт об уборке «'+title+'» больше суток ждёт владельца'+(review.ok?'':'. Замечания ИИ: '+review.findings.join('; '))+'. Свяжитесь с владельцем.','admin:silence-report:'+job.id+':'+job.version+':'+a,at))]);
  if(said(r))result.escalated++;
 }
}

// An accepted cleaning the owner has not marked as paid: after a day the cleaner hears what to do, after three
// the service administrator is called. Pay reserved on the owner's balance goes through the service and is not asked here.
async function pay(db:D1Database,at:number,result:Row,admin:string[]){
 // What is still owed: the fee less the payments the owner already recorded. A cleaning already told about waits
 // for the handover time outside the list, and one handed over leaves it for good.
 const PAID="COALESCE((SELECT SUM(f.amount) FROM finance_entries f WHERE f.job_id=j.id AND f.kind='job_payment'),0)";
 // The day is counted from the moment the cleaner's Kaspi is known: before it the owner has nowhere to pay, so the
 // cleaner hears «укажите Kaspi» instead of «нажмите «Не получил оплату»», and nobody blames the owner (Q-143).
 const KASPI="(SELECT x.updated_at FROM payout_details x WHERE x.user_id=j.assigned_to AND x.phone<>'')",DONE=`MAX(COALESCE(j.completed_at,j.end),${KASPI})`;
 const OPEN=`j.status='completed' AND j.assigned_to IS NOT NULL AND j.assigned_to<>j.owner_id AND j.settled_at IS NULL AND j.fee-${PAID}>0
  AND NOT EXISTS(SELECT 1 FROM cleaning_holds h WHERE h.job_id=j.id AND h.status IN ('held','due','paid'))`;
 const missing=await rows(db,`SELECT j.id,j.assigned_to,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE ${OPEN} AND ${KASPI} IS NULL
  AND COALESCE(j.completed_at,j.end)<=?1 AND COALESCE(j.completed_at,j.end)>?2
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.assigned_to AND n.dedupe='cleaner:silence-pay-kaspi:'||j.id) LIMIT 100`,at-PAY_TELL,at-30*86400);
 for(const j of missing)if(said(await db.batch([notice(db,j.assigned_to,'ИИ-администратор: владелец не знает, куда перевести оплату за уборку «'+(j.title||'жильё')+'». Укажите номер Kaspi — кнопка «Указать» на главной.','cleaner:silence-pay-kaspi:'+j.id,at)])))result.told++;
 const list=await rows(db,`SELECT j.id,j.owner_id,j.assigned_to,j.fee-${PAID} owed,${DONE} done,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id
  WHERE ${OPEN} AND ${KASPI} IS NOT NULL
  AND ${DONE}<=?1 AND COALESCE(j.completed_at,j.end)>?2
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.assigned_to AND n.dedupe='cleaner:silence-pay-escalated:'||j.id)
  AND (?4=1 AND ${DONE}<=?3 OR NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.assigned_to AND n.dedupe='cleaner:silence-pay:'||j.id))
  ORDER BY done LIMIT 100`,at-PAY_TELL,at-30*86400,at-PAY_HANDOVER,admin.length?1:0);
 for(const j of list){
  const title=j.title||'жильё';
  if(said(await db.batch([notice(db,j.assigned_to,'ИИ-администратор: владелец ещё не отметил оплату '+tenge(j.owed)+' за уборку «'+title+'». Если деньги не пришли, нажмите «Не получил оплату» в задании.','cleaner:silence-pay:'+j.id,at)])))result.told++;
  if(j.done>at-PAY_HANDOVER||!admin.length)continue;
  if(said(await db.batch(admin.map(a=>notice(db,a,'Исполнитель больше трёх суток ждёт оплату '+tenge(j.owed)+' за уборку «'+title+'»: владелец не отметил расчёт. Свяжитесь с владельцем.','admin:silence-pay:'+j.id+':'+a,at))))){
   await db.batch([notice(db,j.owner_id,'ИИ-администратор передал неоплаченную уборку «'+title+'» администратору сервиса. Переведите исполнителю '+tenge(j.owed)+' и нажмите «Оплатил уборку».','owner:silence-pay-escalated:'+j.id,at),
    notice(db,j.assigned_to,'ИИ-администратор передал оплату уборки «'+title+'» администратору сервиса.','cleaner:silence-pay-escalated:'+j.id,at)]);
   result.escalated++;
  }
 }
}

// The guest said they left and the owner is silent. After the owner's «Выезд гостя» time (half an hour unless changed) the
// checkout is confirmed for the owner; the performer's word never counts (2026-11-28), so the cleaning can start and the home stops being «occupied». The deposit
// stays the owner's decision. A checkout that cannot be confirmed goes to the service administrator after two hours.
async function departures(db:D1Database,at:number,result:Row,admin:string[]){
 const list=await rows(db,`SELECT b.id,b.guest_id,p.owner_id,p.title,${TYPE_SQL},t.checkout_reported_at reported,t.deposit_status FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE b.status='confirmed' AND t.checkout_reported_at IS NOT NULL AND t.checkout_reported_at<=? AND t.actual_checkout IS NULL
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=p.owner_id AND n.dedupe='owner:silence-checkout-escalated:'||b.id) ORDER BY t.checkout_reported_at LIMIT 50`,at-GUEST_LEFT_MIN);
 for(const b of list){
  const title=b.title||'жильё',left=await ruleFor(db,b.owner_id,'guest_left');
  // «Выезд гостя» off: the owner confirms by themselves; the wait still goes to the service administrator below.
  if(left.on&&b.reported<=at-left.minutes*60)try{
   await new RentalService(db,b.owner_id).bookingAction(b.id,{action:'checkout'});
   await db.batch([notice(db,b.owner_id,venueOr(b,'ИИ-администратор подтвердил выезд гостя из «'+title+'»: гость сообщил о выезде, '+minutesLabel(left.minutes)+' ответа не было.'+(b.deposit_status==='owner_verified'?' Проверьте жильё и верните депозит или удержите часть с причиной.':''),'ИИ-администратор подтвердил: '+wordsOf(b).swipeGuestOut+' из «'+title+'». Гость сообщил '+wordsOf(b).ofLeave+', '+minutesLabel(left.minutes)+' ответа не было.'+(b.deposit_status==='owner_verified'?' Проверьте всё и верните депозит или удержите часть с причиной.':'')),'owner:silence-checkout-done:'+b.id,at),
    notice(db,b.guest_id,venueOr(b,'ИИ-администратор подтвердил ваш выезд из «'+title+'». Спасибо, что выбрали нас!'+(b.deposit_status==='owner_verified'?' Депозит владелец вернёт после проверки жилья.':''),'ИИ-администратор: «'+title+'», '+wordsOf(b).leaveOk.toLowerCase()+'. Спасибо, что выбрали нас!'+(b.deposit_status==='owner_verified'?' Депозит владелец вернёт после проверки.':'')),'guest:silence-checkout-done:'+b.id,at)]);
   result.checkedOut++;continue;
  }catch(error){if(!(error instanceof DomainError))throw error;}
  if(b.reported>at-CHECKOUT_HANDOVER||!admin.length)continue;
  if(said(await db.batch(admin.map(a=>notice(db,a,venueOr(b,'Гость больше двух часов назад сообщил о выезде из «'+title+'», выезд не подтверждён. Свяжитесь с владельцем.','Гость больше двух часов назад сообщил '+wordsOf(b).ofLeave+' в «'+title+'», владелец это не подтвердил. Свяжитесь с владельцем.'),'admin:silence-checkout:'+b.id+':'+a,at))))){
   await db.batch([notice(db,b.owner_id,venueOr(b,'ИИ-администратор передал выезд гостя из «'+title+'» администратору сервиса: гость сообщил о выезде, подтверждения нет.','ИИ-администратор передал бронь «'+title+'» администратору сервиса: гость сообщил '+wordsOf(b).ofLeave+', подтверждения нет.'),'owner:silence-checkout-escalated:'+b.id,at),
    notice(db,b.guest_id,venueOr(b,'ИИ-администратор передал ваш выезд из «'+title+'» администратору сервиса. Вам ничего делать не нужно.','ИИ-администратор передал вашу бронь «'+title+'» администратору сервиса. Вам ничего делать не нужно.'),'guest:silence-checkout-escalated:'+b.id,at)]);
   result.escalated++;
  }
 }
}

// Money the owner holds for the guest: the deposit after the stay and the refund after a cancellation. A day later
// the guest hears that it is remembered and the owner is reminded; after three days the service administrator is called.
// A stay counts from the checkout. A cancelled booking keeps no time of its own, so it counts from the first sweep that saw it.
// Q-927: the card promises the deposit «в течение 3 рабочих дней», so the administrator is called after three working days
// (Saturday and Sunday in Kazakhstan time skipped), and every notice names the same term. MONEY_HANDOVER, five days, is the
// longest those three working days can take.
export function moneyHandoverAt(since:number){let at=since,added=0;while(added<3){at+=86400;const day=new Date((at+18000)*1000).getUTCDay();if(day!==0&&day!==6)added++;}return at;}
const SUM=(kind:string)=>`(SELECT SUM(f.amount) FROM finance_entries f WHERE f.booking_id=b.id AND f.kind='${kind}')`;
const SEEN="(SELECT MIN(a.created_at) FROM audit_events a WHERE a.entity_id=b.id AND a.actor_id='ai-administrator' AND a.action='silence.money_seen')";
async function money(db:D1Database,at:number,result:Row,admin:string[]){
 const list=await rows(db,`SELECT b.id,b.guest_id,b.status,p.owner_id,p.title,t.deposit,t.deposit_status,t.deposit_kept,t.deposit_returned_at,t.paid_amount,t.refund_due,t.refund_recorded_at,
  ${SUM('deposit')} dep,COALESCE(${SUM('deposit_return')},0) depBack,${SUM('payment')} paid,COALESCE(${SUM('refund')},0) refunded,
  CASE WHEN b.status='completed' THEN COALESCE(t.actual_checkout,b.end) ELSE ${SEEN} END since
  FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE b.guest_id<>p.owner_id AND b.end>?1 AND (b.status IN ('completed','cancelled','expired') AND t.deposit_status='owner_verified' AND t.deposit_returned_at IS NULL
   OR b.status IN ('cancelled','expired') AND t.paid_amount>0 AND t.refund_recorded_at IS NULL)
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=b.guest_id AND n.dedupe IN ('guest:silence-deposit-escalated:'||b.id,'guest:silence-refund-escalated:'||b.id))
  AND (?2=1 OR NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=b.guest_id AND n.dedupe IN ('guest:silence-deposit:'||b.id,'guest:silence-refund:'||b.id)))
  ORDER BY b.end LIMIT 100`,at-60*86400,admin.length?1:0);
 for(const b of list){
  if(b.since==null){await q(db,"INSERT INTO audit_events VALUES (?,'ai-administrator',?,'silence.money_seen',?)",uuid(),b.id,at).run();continue;}
  if(b.since>at-MONEY_TELL)continue;
  const title=b.title||'жильё',late=moneyHandoverAt(Number(b.since))<=at&&admin.length>0;
  const deposit=b.deposit_status==='owner_verified'&&!b.deposit_returned_at?Math.max(0,Number(b.dep??b.deposit)-Number(b.depBack)-Number(b.deposit_kept||0)):0;
  const left=Number(b.paid??b.paid_amount)-Number(b.refunded);
  const refund=b.status!=='completed'&&b.paid_amount>0&&!b.refund_recorded_at?b.refund_due==null?Math.max(0,left):Math.min(left,Math.max(0,Number(b.refund_due)-Number(b.refunded))):0;
  for(const m of [{key:'deposit',sum:deposit,what:'возврат депозита',button:'«Вернул депозит»'+(b.status==='completed'?' в брони. Если есть повреждения, удержите часть и укажите причину':' в брони')},
   {key:'refund',sum:refund,what:'возврат оплаты по отменённой брони',button:'«Вернул гостю» в брони'}]){
   if(m.sum<=0)continue;
   if(said(await db.batch([notice(db,b.guest_id,'ИИ-администратор: владелец ещё не отметил '+m.what+' '+tenge(m.sum)+' за «'+title+'». Я напомнил ему.'+(admin.length?' Если деньги не придут за 3 рабочих дня, подключится администратор сервиса.':''),'guest:silence-'+m.key+':'+b.id,at),
    notice(db,b.owner_id,'ИИ-администратор: гость ждёт '+m.what+' '+tenge(m.sum)+' за «'+title+'». Переведите деньги и нажмите '+m.button+'.','owner:silence-'+m.key+':'+b.id,at)])))result.told++;
   if(!late)continue;
   if(said(await db.batch(admin.map(a=>notice(db,a,'Гость больше 3 рабочих дней ждёт '+m.what+' '+tenge(m.sum)+' за «'+title+'»: владелец не отметил расчёт. Свяжитесь с владельцем.','admin:silence-'+m.key+':'+b.id+':'+a,at))))){
    await db.batch([notice(db,b.guest_id,'ИИ-администратор передал '+m.what+' '+tenge(m.sum)+' за «'+title+'» администратору сервиса. С вами свяжутся.','guest:silence-'+m.key+'-escalated:'+b.id,at),
     notice(db,b.owner_id,'ИИ-администратор передал '+m.what+' за «'+title+'» администратору сервиса. Переведите гостю '+tenge(m.sum)+' и нажмите '+m.button+'.','owner:silence-'+m.key+'-escalated:'+b.id,at)]);
    result.escalated++;
   }
  }
 }
}

// «Отменил и не вернул» (fraud check, step 2, 2026-11-26): an owner who holds a guest's money three days after a
// cancellation takes no new bookings. The pause is the one of «Меня не заселили» (lib/account-restrictions.ts): the
// places leave the map, the bookings already made go on. It lifts by itself once every such refund is marked; a pause
// or block put by a person is never touched here.
export const REFUND_HOLD=72*3600;
// Q-1041: after a person lifts the pause by hand, the background waits a day before it puts it back (and says so).
export const HOLD_OVERRIDE=24*3600;
const OVERRIDDEN=`EXISTS(SELECT 1 FROM audit_events a WHERE a.entity_id=p.owner_id AND a.actor_id<>'ai-administrator' AND a.created_at>?3 AND instr(a.action,'"account.restriction_lifted"')>0)`;
export {REFUND_HOLD_BY};
// paid_amount is already net of the refunds (lib/finance.ts); refund_due counts the refunds made before it was set.
const LEFT=`CASE WHEN t.refund_due IS NULL THEN t.paid_amount ELSE t.refund_due-COALESCE(${SUM('refund')},0) END`;
const OWED=`b.status IN ('cancelled','expired') AND b.guest_id<>p.owner_id AND t.paid_amount>0 AND t.refund_recorded_at IS NULL AND ${LEFT}>0`;
async function refundHolds(db:D1Database,at:number,result:{held:number;lifted:number},admin:string[]){
 const late=await rows(db,`SELECT b.id,b.guest_id,p.owner_id,p.title,${LEFT} owed FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE ${OWED} AND b.end>?1 AND ${SEEN}<=?2 AND NOT EXISTS(SELECT 1 FROM account_restrictions r WHERE r.user_id=p.owner_id) AND NOT ${OVERRIDDEN} ORDER BY b.end LIMIT 20`,at-60*86400,at-REFUND_HOLD,at-HOLD_OVERRIDE);
 for(const b of late){
  const title=b.title||'жильё';
  // Q-1041: a pause that comes back after a person lifted it is said again, not folded into the first notice.
  const again=(await rows(db,"SELECT 1 x FROM audit_events WHERE entity_id=? AND action=?",b.owner_id,'account.hold:refund:'+b.id))[0];
  const tag=again?':'+at:'';
  const unpaid=await rows(db,"SELECT x.id,x.guest_id,q.title FROM bookings x JOIN properties q ON q.id=x.property_id JOIN booking_terms tt ON tt.booking_id=x.id WHERE q.owner_id=? AND x.status IN ('requested','confirmed') AND x.start>? AND tt.paid_amount=0 AND tt.actual_checkin IS NULL",b.owner_id,at);
  const r=await db.batch([
   q(db,"INSERT OR IGNORE INTO account_restrictions(user_id,kind,reason,booking_id,created_by,created_at) VALUES (?,'hold',?,?,?,?)",b.owner_id,'Не вернул гостю '+tenge(b.owed)+' за отменённую бронь «'+title+'» за трое суток.',b.id,REFUND_HOLD_BY,at),
   q(db,"INSERT INTO audit_events SELECT ?,'ai-administrator',?,?,? WHERE changes()>0",uuid(),b.owner_id,'account.hold:refund:'+b.id,at),
  ]);
  if(!r[0].meta.changes)continue;
  await db.batch([
   notice(db,b.owner_id,(again?'Пауза снова стоит: возврат гостю '+tenge(b.owed)+' за «'+title+'» так и не отмечен. ':'Новые брони на паузе: вы не вернули гостю '+tenge(b.owed)+' за отменённую бронь «'+title+'» за трое суток. ')+'Объекты скрыты с карты, принятые брони в силе. Переведите деньги и нажмите «Вернул гостю» в брони: пауза снимется сама.','owner:refund-hold:'+b.id+tag,at),
   // Q-1044: the cancelled booking has nothing to confirm until the owner marks the refund.
   notice(db,b.guest_id,'ИИ-администратор: владелец «'+title+'» трое суток не возвращает вам '+tenge(b.owed)+'. Его объекты поставлены на паузу, пока он не вернёт деньги. Если деньги пришли, а владелец не отметил возврат, нажмите «Есть проблема» в брони и напишите об этом.','guest:refund-hold:'+b.id+tag,at),
   ...unpaid.map(u=>notice(db,u.guest_id,'По «'+u.title+'» владелец задерживает возврат денег другому гостю. Не переводите деньги заранее: платите только при заселении, когда вы внутри.','guest:owner-hold:'+u.id,at)),
   ...admin.map(a=>notice(db,a,(again?'Снятая вами пауза вернулась: владелец «'+title+'» так и не отметил возврат гостю '+tenge(b.owed)+'.':'Владелец «'+title+'» трое суток не возвращает гостю '+tenge(b.owed)+' за отменённую бронь.')+' Новые брони владельца поставлены на паузу автоматически.','admin:refund-hold:'+b.id+':'+a+tag,at)),
  ]);
  result.held++;
 }
 // Lifted by itself once nothing is owed any more.
 const done=await rows(db,`SELECT r.user_id FROM account_restrictions r WHERE r.kind='hold' AND r.created_by=? AND NOT EXISTS(SELECT 1 FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id WHERE p.owner_id=r.user_id AND ${OWED}) LIMIT 50`,REFUND_HOLD_BY);
 for(const d of done){
  const r=await q(db,"DELETE FROM account_restrictions WHERE user_id=? AND kind='hold' AND created_by=?",d.user_id,REFUND_HOLD_BY).run();
  if(!r.meta.changes)continue;
  await db.batch([q(db,"INSERT INTO audit_events VALUES (?,'ai-administrator',?,?,?)",uuid(),d.user_id,JSON.stringify({action:'account.restriction_lifted',was:'hold',reason:'refund_marked'}),at),
   notice(db,d.user_id,'Возврат отмечен, пауза снята: объекты снова видны гостям и принимают брони.','owner:refund-hold-lifted:'+d.user_id+':'+at,at)]);
  result.lifted++;
 }
}

// The performer waits at the door after guests («Я на месте» or «Гость ещё здесь») and the owner gives no signal.
// Fifteen minutes later the owner is asked again, half an hour later the service administrator is called and the
// performer is told they may refuse the task. The performer never confirms the checkout themselves.
async function doorWaits(db:D1Database,at:number,result:Row,admin:string[]){
 const list=await rows(db,`SELECT j.id,j.owner_id,j.assigned_to,j.arrived_at,j.guest_here_at,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id JOIN bookings b ON b.id=j.booking_id JOIN booking_terms t ON t.booking_id=b.id
  WHERE j.status='assigned' AND j.assigned_to IS NOT NULL AND j.arrived_at IS NOT NULL AND j.arrived_at<=? AND j.arrived_at>? AND b.status='confirmed' AND t.actual_checkout IS NULL
  AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.assigned_to AND n.dedupe='cleaner:door-wait-escalated:'||j.id||':'||j.arrived_at) ORDER BY j.arrived_at LIMIT 50`,at-DOOR_REMIND,at-86400);
 for(const j of list){
  const title=j.title||'жильё',what=j.guest_here_at?'гость ещё в жилье, решите: подождать 30 минут или отпустить исполнителя.':'подтвердите выезд гостя, и уборка начнётся.';
  if(said(await db.batch([notice(db,j.owner_id,'ИИ-администратор: исполнитель ждёт у двери «'+title+'» уже '+minutesLabel(Math.floor((at-Number(j.arrived_at))/60))+': '+what,'owner:door-wait:'+j.id+':'+j.arrived_at,at)])))result.told++;
  if(Number(j.arrived_at)>at-DOOR_HANDOVER)continue;
  const handed=admin.length?said(await db.batch(admin.map(a=>notice(db,a,'Исполнитель полчаса ждёт у двери «'+title+'», владелец не подтвердил выезд гостя и не ответил. Свяжитесь с владельцем.','admin:door-wait:'+j.id+':'+j.arrived_at+':'+a,at)))):false;
  if(said(await db.batch([notice(db,j.assigned_to,'ИИ-администратор: владелец полчаса не отвечает'+(handed?', я передал это администратору сервиса':'')+'. Если не можете ждать, откажитесь от задания в карточке.','cleaner:door-wait-escalated:'+j.id+':'+j.arrived_at,at)]))&&handed)result.escalated++;
 }
}

export async function sweepSilence(db:D1Database,config:OperationConfig&{PLATFORM_ADMIN_IDS?:string}={},at=epoch()){
 const result={checkedIn:0,checkedOut:0,accepted:0,told:0,escalated:0},admin=admins(config);
 await departures(db,at,result,admin);
 await doorWaits(db,at,result,admin);
 await arrivals(db,at,result,admin);
 await transfers(db,at,result,admin);
 await reports(db,at,result,admin);
 await pay(db,at,result,admin);
 await money(db,at,result,admin);
 return result;
}
/** Runs with the silence sweep (lib/background.ts): the pauses for unreturned refunds and their lifting. */
export async function sweepRefundHolds(db:D1Database,config:{PLATFORM_ADMIN_IDS?:string}={},at=epoch()){
 const result={held:0,lifted:0};await refundHolds(db,at,result,admins(config));return result;
}
