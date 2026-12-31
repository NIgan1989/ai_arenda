import {payoutOf} from './payout';
import {repeatHomeCleanings} from './home-repeat';
import {wordsOf,venueOr,TYPE_SQL,isHome} from './stay-words';
import {UNREADY_SQL} from './unready';
import {RentalService} from './service';
import {defaultAssistantSettings} from './assistant';
import {planAdministrator,quietNow} from './administrator';
import {QUIET_FROM,QUIET_TO} from './night-hours';
import {mandateActive} from './rental-policy';
import type {Role} from './domain';
import {coordinateDispatch} from './dispatch';
import {askForReviews} from './stay-reviews';
import {similarFree,similarText} from './stay-watch';
import {ruleFor,minutesLabel} from './decision-rules';
import {reviewCleaning} from './cleaning-review';
import {offerCalendarWindows} from './calendar-windows';
import {offerWeeklyForecast} from './load-forecast';
import {offerListingTip} from './listing-quality';
import {offerCleaningPriceTip} from './cleaning-price';

type Row=Record<string,any>;
// How long the owner has to agree the cleaner the AI proposes before it assigns her itself.
export const OWNER_ANSWER_SECONDS=900;
const now=()=>Math.floor(Date.now()/1000);
const all=async(db:D1Database,sql:string,...args:any[])=>(await db.prepare(sql).bind(...args).all<Row>()).results;

async function acquire(db:D1Database,key:string,seconds:number){
 const t=now(),token=crypto.randomUUID();
 const row=await db.prepare(`INSERT INTO administrator_runs(id,token,lease_until,checked_at) VALUES (?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET token=excluded.token,lease_until=excluded.lease_until,checked_at=excluded.checked_at
 WHERE administrator_runs.lease_until<=? RETURNING id`).bind(key,token,t+seconds,t,t).first();
 return row?token:null;
}

async function ownerData(service:RentalService){
 const owner=service.userId;
 const [properties,bookings,jobs,applications,issues]=await Promise.all([
  // Q-974: `auto_assign_on`: the autopilot picks the cleaner here, so «Найти исполнителя» is not the owner's task before the start.
  service.all('SELECT p.*,o.readiness,EXISTS(SELECT 1 FROM property_policies pp WHERE pp.property_id=p.id AND pp.auto_assign=1 AND (pp.mandate_until=0 OR pp.mandate_until>?)) auto_assign_on,(SELECT pp.cleaning_budget FROM property_policies pp WHERE pp.property_id=p.id) cleaning_budget FROM properties p LEFT JOIN property_operations o ON o.property_id=p.id WHERE p.owner_id=? AND p.archived_at IS NULL',Math.floor(Date.now()/1000),owner),
  service.all(`SELECT b.*,${TYPE_SQL},t.deposit,t.deposit_status,t.actual_checkin,t.actual_checkout,t.checkout_reported_at,t.checkin_reported_at,t.paid_amount,t.deposit_returned_at,t.refund_recorded_at FROM bookings b JOIN properties p ON p.id=b.property_id LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE p.owner_id=?`,owner),
  service.all("SELECT j.*,(SELECT status FROM cleaning_holds h WHERE h.job_id=j.id AND h.status IN ('due','paid')) guarantee FROM cleaning_jobs j WHERE j.owner_id=?",owner),
  service.all('SELECT a.* FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id WHERE j.owner_id=?',owner),
  service.all("SELECT * FROM administrator_issues WHERE owner_id=? AND status='open'",owner)
 ]);
 const changes=await service.all('SELECT c.* FROM booking_changes c JOIN bookings b ON b.id=c.booking_id JOIN properties p ON p.id=b.property_id WHERE p.owner_id=?',owner);
 return {ownerId:owner,properties,bookings:bookings.map(b=>({...b,terms:b,changes:changes.filter(c=>c.booking_id===b.id)})),jobs,applications,issues,settings:{} as Record<string,Row>};
}

// Q-200: which place and when, not only «по вашим правилам» (an owner with seven places did not know which one).
export function confirmedText(b:Row){
 const f=(t:number,o:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Almaty',...o}).format(new Date(t*1000));
 const start=Number(b.start),end=Number(b.end),sameDay=f(start,{day:'numeric',month:'long'})===f(end,{day:'numeric',month:'long'});
 const when=f(start,{day:'numeric',month:'long'})+', '+f(start,{hour:'2-digit',minute:'2-digit'})+'–'+(sameDay?'':f(end,{day:'numeric',month:'long'})+', ')+f(end,{hour:'2-digit',minute:'2-digit'});
 return 'ИИ-администратор подтвердил заявку на «'+(b.title||'жильё')+'», '+when+'. Оплату проверьте при заселении.';
}
async function automaticActions(service:RentalService){
 const policies=await service.all('SELECT pp.* FROM property_policies pp JOIN properties p ON p.id=pp.property_id WHERE p.owner_id=?',service.userId);
 // The owner's own choices in «Автопилот: решения и сроки»: whether the AI decides and how long it waits.
 const kaspi=!!(await payoutOf(service.db,service.userId));
 const accept=await ruleFor(service.db,service.userId,'accept'),fast=await ruleFor(service.db,service.userId,'accept_fast'),assign=await ruleFor(service.db,service.userId,'assign');
 let actions=0;
 for(const policy of policies){
  if(!mandateActive(policy))continue;
  const delegated=new RentalService(service.db,service.userId,{propertyId:policy.property_id,policyVersion:policy.version});
  // A request that came before the autopilot was switched on (Q-173) is decided too when the guest's terms are the same
  // as the rules now (deposit, house rules): switching the autopilot on raises the rules' version, not the terms.
  // No Kaspi of the owner: the guest would have nowhere to pay (Q-468). The AI leaves the requests to the owner and says why once.
  if(policy.auto_confirm&&!kaspi){
   const waiting=await service.all("SELECT b.id,p.title FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.property_id=? AND b.status='requested' AND b.expires_at>?",policy.property_id,now());
   for(const b of waiting)await service.notify(service.userId,'ИИ-администратор не подтвердил заявку на «'+(b.title||'жильё')+'» сам: не указан ваш Kaspi, гостю некуда платить. Укажите номер в «Реквизиты для оплаты» и решите заявку сами.','administrator-no-kaspi:'+b.id,'owner').run();
  }
  if(policy.auto_confirm&&kaspi){
   const requests=await service.all("SELECT b.id,b.start,b.end,(SELECT title FROM properties WHERE id=b.property_id) title FROM bookings b JOIN booking_terms t ON t.booking_id=b.id WHERE b.property_id=? AND b.status='requested' AND b.expires_at>? AND (t.policy_version=? OR (COALESCE(t.deposit,0)=COALESCE(?,0) AND COALESCE(t.house_rules,'')=COALESCE(?,''))) AND NOT EXISTS(SELECT 1 FROM booking_risks r WHERE r.booking_id=b.id AND r.level='high') AND NOT ("+UNREADY_SQL+")",policy.property_id,now(),policy.version,policy.deposit,policy.house_rules,now());
   for(const b of requests){try{await delegated.bookingAction(b.id,{action:'confirm',cleaningFee:policy.cleaning_fee});await service.notify(service.userId,confirmedText(b),'administrator-confirmed:'+b.id,'owner').run();actions++;}catch(error){if(!expectedConflict(error))throw error;}}
  }
  if(policy.auto_assign&&policy.auto_confirm){
   // The guest said they left: free the flat so the cleaner can start. The owner is told. With «Выезд гостя» off the owner
   // confirms by themselves (lib/decision-rules.ts).
   const left=!(await ruleFor(service.db,service.userId,'guest_left')).on?[]:await service.all("SELECT b.id,"+TYPE_SQL+" FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id WHERE b.property_id=? AND b.status='confirmed' AND t.checkout_reported_at IS NOT NULL AND t.actual_checkout IS NULL",policy.property_id);
   for(const b of left){try{await delegated.bookingAction(b.id,{action:'checkout'});await service.notify(service.userId,venueOr(b,'ИИ-администратор подтвердил выезд по сообщению гостя. Жильё ждёт уборки.','ИИ-администратор подтвердил '+wordsOf(b).leaveLow+' по сообщению гостя. Объект ждёт уборки.'),'administrator-checkout:'+b.id,'owner').run();actions++;}catch(error){if(!expectedConflict(error))throw error;}}
   // The guest says they arrived: with payment and deposit verified the AI confirms the check-in for the owner;
   // otherwise the owner is told once that only the payment check is missing.
   const arrived=await service.all("SELECT b.id,b.guest_id,b.payment_status,t.deposit_status,t.payment_reported_at,t.deposit_reported_at,p.title,"+TYPE_SQL+" FROM bookings b JOIN booking_terms t ON t.booking_id=b.id JOIN properties p ON p.id=b.property_id WHERE b.property_id=? AND b.status='confirmed' AND t.checkin_reported_at IS NOT NULL AND t.actual_checkin IS NULL AND b.end>?",policy.property_id,now());
   for(const b of arrived){
    const title=b.title||'жильё';
    if(b.payment_status!=='owner_verified'||b.deposit_status==='pending'){
     // The guest pays the owner directly: the guest is asked to transfer and say «Я оплатил», the owner to check the bank.
     const guestWord=venueOr(b,'заселение',wordsOf(b).arriveAcc);
     // Everything due is reported and on the owner's check: the guest is not asked to pay again. A prepayment reported
     // while the deposit is still unpaid is not enough (the deposit is asked for as before).
     if((b.payment_status==='owner_verified'||b.payment_reported_at)&&(b.deposit_status!=='pending'||b.deposit_reported_at))await service.notify(b.guest_id,'Вы на месте в «'+title+'». Ваш перевод на проверке у владельца, платить заново не нужно. Когда владелец увидит деньги, ИИ-администратор подтвердит '+guestWord+'. Если ответа долго нет, нажмите в брони «Не получается заселиться».','administrator-checkin-pay:'+b.id,'guest').run();
     else await service.notify(b.guest_id,'Вы на месте в «'+title+'». Переведите владельцу '+(b.payment_status!=='owner_verified'?'оплату':'депозит')+' по реквизитам из карточки брони и проведите «Я оплатил». Когда владелец увидит деньги, ИИ-администратор подтвердит '+guestWord+'.','administrator-checkin-pay:'+b.id,'guest').run();
     await service.notify(service.userId,'Гость на месте в «'+title+'», но оплата или депозит ещё не подтверждены. Проверьте поступление в банке и подтвердите в брони, и ИИ-администратор сразу подтвердит '+guestWord+'.','administrator-checkin-payment:'+b.id,'owner').run();continue;}
    try{await delegated.bookingAction(b.id,{action:'checkin'});await service.notify(service.userId,venueOr(b,'ИИ-администратор подтвердил заселение гостя в «'+title+'» по его сообщению.','ИИ-администратор отметил: '+wordsOf(b).guestIn.toLowerCase()+' в «'+title+'», по сообщению гостя.'),'administrator-checkin:'+b.id,'owner').run();actions++;}catch(error){
     if(!expectedConflict(error))throw error;
     // Paid, but the flat is not marked ready (a new flat, or a cleaning not yet accepted): only the owner can say it is.
     const op=await service.one('SELECT readiness,active_booking_id FROM property_operations WHERE property_id=?',policy.property_id);
     if(op&&op.readiness!=='ready'&&!op.active_booking_id)await service.notify(service.userId,venueOr(b,'Гость оплатил и уже на месте в «'+title+'», но жильё не отмечено готовым. Подтвердите готовность в карточке жилья (или примите уборку), и ИИ-администратор сразу заселит гостя.','Гость оплатил и уже на месте в «'+title+'», но готовность не отмечена. Нажмите «'+wordsOf(b).ready+'» в карточке брони (или примите уборку), и ИИ-администратор сразу подтвердит '+wordsOf(b).arriveAcc+'.'),'administrator-checkin-ready:'+b.id,'owner').run();
    }
   }
   // The AI checks each submitted cleaning report. A clean report is offered to the owner for one-tap acceptance;
   // without an answer in the owner's «accept» time the AI accepts it. Before a near arrival it accepts at once only
   // with the owner's separate permission «Быстрая приёмка перед заездом» (accept_fast, off by default).
   const submitted=await service.all("SELECT j.*,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.property_id=? AND j.status='submitted' ORDER BY j.end,j.id",policy.property_id);
   for(const job of submitted){
    const t=now(),review=await reviewCleaning(service.db,job),title=job.title||'жильё';
    if(!review.ok){await service.notify(service.userId,'ИИ-администратор проверил отчёт об уборке «'+title+'» и нашёл замечания: '+review.findings.join('; ')+'. Проверьте фото и примите уборку или верните на доработку.','administrator-review-issue:'+job.id+':'+job.version,'owner').run();continue;}
    const soon=accept.on&&fast.on?fast.minutes*60:7200;
    // A confirmed booking comes first; a request not yet confirmed only tells the owner an arrival may be near.
    const nextGuest=await service.one("SELECT id,status FROM bookings WHERE property_id=? AND status IN ('requested','confirmed') AND start>? AND start<=? ORDER BY status='confirmed' DESC,start LIMIT 1",policy.property_id,t-3600,t+soon);
    const quick=nextGuest?.status==='confirmed'&&accept.on&&fast.on;
    if(!quick){
     const asked=await service.one('SELECT created_at FROM notifications WHERE user_id=? AND dedupe=?',service.userId,'owner:administrator-review:'+job.id+':'+job.version);
     if(!asked){await service.notify(service.userId,(nextGuest?nextGuest.status==='confirmed'?'Скоро заезд гостя. ':'Есть заявка на скорый заезд. ':'')+'ИИ-администратор проверил отчёт об уборке «'+title+'»: фото до ('+review.before+') и после ('+review.after+') загружены во время уборки, чек-лист выполнен, проблем не указано. Качество уборки проверьте по фото. Примите уборку в карточке'+(accept.on?', или через '+minutesLabel(accept.minutes)+' ИИ примет сам.':'.'),'administrator-review:'+job.id+':'+job.version,'owner').run();continue;}
     if(!accept.on||asked.created_at+accept.minutes*60>t)continue;
    }
    // The journal says which of the owner's rules accepted the report and on what it relied.
    const because=quick?'по вашему правилу «Быстрая приёмка перед заездом»: скоро заезд гостя, в отчёте нет замечаний':'по вашему правилу «Приёмка уборки»: за '+minutesLabel(accept.minutes)+' ответа не было, в отчёте нет замечаний';
    try{await delegated.jobAction(job.id,{action:'approve',expectedVersion:job.version});await service.notify(service.userId,'ИИ-администратор принял уборку «'+title+'» '+because+' (фото до: '+review.before+', после: '+review.after+'). Жильё готово к заселению.'+(job.fee>0&&job.assigned_to&&job.assigned_to!==service.userId?' Переведите исполнителю '+job.fee.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸ напрямую и отметьте оплату в карточке уборки.':''),'administrator-approved:'+job.id,'owner').run();actions++;}catch(error){if(!expectedConflict(error))throw error;}
   }
  }
  if(policy.auto_assign){
   const jobs=await service.all("SELECT j.*,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.property_id=? AND j.status='open' AND j.end>? AND j.fee<=? ORDER BY j.start,j.id",policy.property_id,now(),policy.cleaning_budget);
   for(const job of jobs){
    // A pending application is consent to these conditions. Never assign a person who did not apply.
    const candidates=await service.all(`SELECT a.id,a.created_at,p.name FROM applications a JOIN profiles p ON p.id=a.user_id
     WHERE a.job_id=? AND a.status='pending' AND EXISTS(SELECT 1 FROM json_each(p.roles) WHERE value='cleaner')
     AND NOT EXISTS(SELECT 1 FROM profile_details d WHERE d.user_id=a.user_id AND d.work_status='away')
     AND NOT EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.assigned_to=a.user_id AND j.status IN ('assigned','in_progress','submitted') AND j.start<? AND j.end>?)
     ORDER BY a.created_at,a.id`,job.id,job.end,job.start);
    // The owner agrees the cleaner: the AI proposes the first one who applied and assigns by itself
    // only if the owner has not answered within the owner's «assign» time after the proposal, or the cleaning starts within the hour.
    // The proposal notification is the record of when the owner was asked, however old the application is.
    const first=candidates[0],t=now();
    if(first&&(job.start>t+3600||!assign.on)){
     const proposed=await service.one('SELECT created_at FROM notifications WHERE user_id=? AND dedupe=?',service.userId,'owner:administrator-propose:'+first.id);
     if(!proposed){await service.notify(service.userId,'ИИ-администратор предлагает исполнителя '+first.name+' на уборку «'+(job.title||'жильё')+'». Назначьте исполнителя в карточке уборки'+(assign.on?', или через '+minutesLabel(assign.minutes)+' ИИ назначит сам.':'.'),'administrator-propose:'+first.id,'owner').run();continue;}
     if(!assign.on||proposed.created_at+assign.minutes*60>t)continue;
    }
    for(const candidate of candidates){try{await delegated.jobAction(job.id,{action:'assign',applicationId:candidate.id,expectedVersion:job.version});await service.notify(service.userId,'ИИ-администратор назначил '+(candidate.name||'исполнителя')+' на уборку «'+(job.title||'жильё')+'» '+new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(Number(job.start)*1000))+' (откликов: '+candidates.length+').','administrator-assigned:'+job.id+':'+job.version,'owner').run();actions++;break;}catch(error){if(!expectedConflict(error))throw error;}}
   }
  }
 }
 return actions;
}
function expectedConflict(error:unknown){return [400,403,404,409].includes((error as Row)?.status)||/cleaner_overlap|booking_overlap/.test(String(error));}

// A reminder about the same matter comes at most NOTICE_LIMIT times, each later than the one before
// (an hour, four hours, then once a day), and a repeat never comes at night. The matter itself stays in the feed.
export const NOTICE_LIMIT=5;
export const noticeGap=(sent:number,repeatMinutes:number)=>repeatMinutes*60*(sent<=1?1:sent===2?4:24);
// Q-698: one night for everything the owner is told about (screen «Автопилот», lib/night-hours.ts): 23:00–08:00.
const hhmm=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const NIGHT={quietEnabled:true,quietStart:hhmm(QUIET_FROM),quietEnd:hhmm(QUIET_TO)};
// Advice to the owner (gaps between stays, the week ahead, the listing, the price of a cleaning) does not change from
// minute to minute, and finding it reads the whole city: it is looked for once an hour, the rest of the check every minute.
export const ADVICE_EVERY=3600;
async function adviceDue(db:D1Database,ownerId:string,at:number){
 return !!await db.prepare(`INSERT INTO administrator_runs(id,checked_at) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at
 WHERE administrator_runs.checked_at<=? RETURNING id`).bind('advice:'+ownerId,at,at-ADVICE_EVERY).first();
}
const FIRST_NOTICE_DELAY=900;
export async function checkAdministratorOwner(db:D1Database,ownerId:string,at=now()){
 const key='owner:'+ownerId,token=await acquire(db,key,120);
 if(!token)return {checked:false,actions:0};
 const service=new RentalService(db,ownerId),t=at;
 try{
  if(!await service.one('SELECT id FROM properties WHERE owner_id=? LIMIT 1',ownerId))return {checked:false,actions:0};
  // Expiry is a calendar fact; it never implies a physical checkout or completed work.
  const expired=await service.all(`SELECT b.id,b.guest_id,b.start,p.title,${TYPE_SQL},(SELECT auto_confirm FROM property_policies WHERE property_id=b.property_id) auto FROM bookings b JOIN properties p ON p.id=b.property_id WHERE p.owner_id=? AND b.status='requested' AND b.expires_at<=?`,ownerId,t);
  for(const b of expired){
   // A bath or a car wash is not «жильё» and nobody «заезжает» there (Q-406).
   const home=isHome(b);
   // The guest is not left with nothing: up to three similar homes free on the same dates.
   const others=similarText(await similarFree(db,b.id).catch(()=>[]));
   await db.batch([
    service.query("UPDATE bookings SET status='expired' WHERE id=? AND status='requested' AND expires_at<=?",b.id,t),
    service.notify(b.guest_id,'ИИ-администратор: владелец не ответил вовремя, заявка истекла.'+(others||(home?' Выберите другое жильё или даты на карте.':' Выберите другое место или время на карте.')),'expired:'+b.id,'guest'),
    // Which request and what happened to the guest (owner audit 2026-12-04, 3): «Проверьте новые обращения» said neither.
    service.notify(ownerId,'Заявка истекла · «'+(b.title||'жильё')+'». '+(home?'Заезд ':'Приход ')+new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(Number(b.start)*1000))+', вы не ответили в срок. '+(others?(home?'Гостю предложено похожее жильё.':'Гостю предложены похожие места.'):(home?'Гость выберет другое жильё.':'Гость выберет другое место.'))+(Number(b.auto)?'':' Чтобы не пропускать заявки, включите автопилот: ИИ будет отвечать сам.'),'expired:'+b.id,'owner')
   ]);
  }
  // A proposal to change the stay that nobody answered: both sides hear that the old dates stand.
  // Q-926: the notice names who did not answer, what was asked (an extension or a move) and the time that stands.
  const stale=await service.all("SELECT c.id,c.proposed_by,c.proposer_role,c.start c_start,c.end c_end,c.expires_at,b.guest_id,b.start,b.end,p.title FROM booking_changes c JOIN bookings b ON b.id=c.booking_id JOIN properties p ON p.id=b.property_id WHERE c.status='pending' AND c.expires_at<=? AND p.owner_id=?",t,ownerId);
  for(const c of stale){
   const other=c.proposer_role==='owner'?c.guest_id:ownerId,title=c.title||'жильё',hhmm=(v:number)=>new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(v*1000));
   const longer=Number(c.c_start)===Number(c.start)&&Number(c.c_end)>Number(c.end),what=longer?'продление':'перенос',who=c.proposer_role==='owner'?'Гость':'Владелец';
   const stands=longer?'Выезд в '+hhmm(Number(c.end))+', как было.':'Действуют прежние даты.';
   await db.batch([
    service.query("UPDATE booking_changes SET status='expired',decided_at=? WHERE id=? AND status='pending' AND expires_at<=?",t,c.id,t),
    service.notify(c.proposed_by,'ИИ-администратор: '+who+' не ответил на '+what+' «'+title+'» до '+hhmm(Number(c.expires_at))+'. '+stands+' Предложить снова: «•••» → «Изменить даты или продлить».','change-expired:'+c.id,c.proposer_role),
    service.notify(other,'ИИ-администратор: предложение ('+what+') «'+title+'» истекло без ответа. '+stands,'change-expired:'+c.id,c.proposer_role==='owner'?'guest':'owner')
   ]);
  }
  // A home cleaning on a schedule: the next order appears three days ahead, before the offers go out.
  try{await repeatHomeCleanings(service,t);}catch(error){console.error('Home repeat failed',error instanceof Error?error.message:'');}
  await coordinateDispatch(service);
  await askForReviews(service);
  if(await adviceDue(db,ownerId,t)){
   // Gaps between stays: optional advice, a failure never stops the owner's check.
   try{await offerCalendarWindows(db,ownerId,t);}catch(error){console.error('Calendar windows failed',error instanceof Error?error.message:'');}
   // The week ahead: once a week, the same rule: advice only, a failure never stops the check.
   try{await offerWeeklyForecast(db,ownerId,t);}catch(error){console.error('Load forecast failed',error instanceof Error?error.message:'');}
   try{await offerListingTip(db,ownerId,t);}catch(error){console.error('Listing tip failed',error instanceof Error?error.message:'');}
   try{await offerCleaningPriceTip(db,ownerId,t);}catch(error){console.error('Cleaning price tip failed',error instanceof Error?error.message:'');}
  }
  const actions=await automaticActions(service),data=await ownerData(service),tasks=planAdministrator(data,t);
  // Renew before writes; a superseded scan cannot close another scan's tasks.
  const renew=async()=>{const r=await service.query('UPDATE administrator_runs SET lease_until=? WHERE id=? AND token=?',now()+120,key,token).run();if(!r.meta.changes)throw new Error('Administrator lease was superseded');};
  await renew();let processed=0;
  for(const task of tasks){
   if(processed++%20===0)await renew();
   await service.query(`INSERT INTO administrator_tasks(id,owner_id,user_id,role,property_id,entity_kind,entity_id,stage,title,reason,section,deadline,priority,first_seen,updated_at,seen_run)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,reason=excluded.reason,section=excluded.section,deadline=excluded.deadline,priority=excluded.priority,status='open',resolved_at=NULL,first_seen=CASE WHEN administrator_tasks.status='resolved' THEN excluded.first_seen ELSE administrator_tasks.first_seen END,last_notified=CASE WHEN administrator_tasks.status='resolved' THEN 0 ELSE administrator_tasks.last_notified END,notice_count=CASE WHEN administrator_tasks.status='resolved' THEN 0 ELSE administrator_tasks.notice_count END,notified_priority=CASE WHEN administrator_tasks.status='resolved' THEN 0 ELSE administrator_tasks.notified_priority END,updated_at=excluded.updated_at,seen_run=excluded.seen_run`,task.id,task.owner_id,task.user_id,task.role,task.property_id,task.entity_kind,task.entity_id,task.stage,task.title,task.reason,task.section,task.deadline,task.priority,t,t,token).run();
  }
  // Only a complete successful scan can close tasks that no longer have a factual cause.
  await renew();
  const closing=await service.all("SELECT id FROM administrator_tasks WHERE owner_id=? AND status='open' AND seen_run<>?",ownerId,token);
  await service.query("UPDATE administrator_tasks SET status='resolved',resolved_at=?,updated_at=? WHERE owner_id=? AND status='open' AND seen_run<>? AND EXISTS(SELECT 1 FROM administrator_runs WHERE id=? AND token=?)",t,t,ownerId,token,key,token).run();
  // A task that is done takes its reminders out of the list (owner audit 2026-12-04, 4: «Рассчитаться с исполнителем»
  // stayed after the payment): unread ones go to the archive (read=2, lib/notice-feed.ts), nothing is deleted.
  for(const c of closing)await service.query("UPDATE notifications SET read=2 WHERE read=0 AND instr(dedupe,?)>0 AND EXISTS(SELECT 1 FROM administrator_tasks WHERE id=? AND status='resolved')",':administrator:'+c.id+':',c.id).run();
  const persisted=await service.all("SELECT * FROM administrator_tasks WHERE owner_id=? AND status='open'",ownerId);
  for(const task of persisted){
   const settings=data.settings[task.user_id+':'+task.role]||defaultAssistantSettings;
   const priority=task.priority>=2&&task.first_seen+settings.repeatMinutes*120<=t?3:task.priority;
   if(priority!==task.priority)await service.query('UPDATE administrator_tasks SET priority=? WHERE id=?',priority,task.id).run();
   if(priority<2||settings.mode==='reactive')continue;
   // The deal itself has just told this person about the same booking or cleaning (a request, «Гость сообщил о переводе»):
   // the AI's first reminder waits until that notice is 15 minutes old, so one event is one notice (owner audit
   // 2026-12-04, 4: seven in one second).
   // An appeal the person was already told about by the deal itself («Проблема по уборке «…»: …», «Обращение по «…»»):
   // the task stays in the feed, but no second notice «Разобрать обращение участника» with the same words (queue Q-464).
   if(task.entity_kind==='issue'&&!Number(task.notice_count)&&await service.one("SELECT 1 x FROM administrator_issues i JOIN notifications n ON n.user_id=? AND n.created_at>=i.created_at-60 AND instr(n.dedupe,i.entity_id)>0 AND instr(n.dedupe,':administrator:')=0 WHERE i.id=? LIMIT 1",task.user_id,task.entity_id))continue;
   if(!Number(task.notice_count)&&await service.one("SELECT 1 x FROM notifications WHERE user_id=? AND created_at>? AND created_at<=? AND instr(dedupe,?)>0 AND instr(dedupe,':administrator:')=0 LIMIT 1",task.user_id,t-FIRST_NOTICE_DELAY,t,String(task.entity_id)))continue;
   const sent=Number(task.notice_count)||0,gap=noticeGap(sent,settings.repeatMinutes),raised=task.notified_priority<task.priority;
   if(sent>=NOTICE_LIMIT||sent&&quietNow(NIGHT,t))continue;
   if(task.last_notified&&task.last_notified+gap>t&&!raised)continue;
   const noticeToken=crypto.randomUUID();
   await db.batch([
    service.query('UPDATE administrator_tasks SET last_notified=?,notified_priority=?,notice_revision=notice_revision+1,notice_count=notice_count+1,notice_run=? WHERE id=? AND status=\'open\' AND notice_count<? AND (last_notified=0 OR last_notified+?<=? OR notified_priority<?)',t,priority,noticeToken,task.id,NOTICE_LIMIT,gap,t,task.priority),
    service.query(`INSERT OR IGNORE INTO notifications SELECT ?,user_id,?,role||':administrator:'||id||':'||notice_revision,0,? FROM administrator_tasks WHERE id=? AND notice_run=?`,crypto.randomUUID(),'ИИ-администратор: '+(priority===3?'Требует внимания. ':'')+task.title+'. '+task.reason,t,task.id,noticeToken)
   ]);
  }
  await service.query("UPDATE administrator_runs SET last_success=?,last_error='',lease_until=? WHERE id=? AND token=?",now(),now()+30,key,token).run();
  return {checked:true,actions,tasks:tasks.length};
 }catch(error){
  await service.query("UPDATE administrator_runs SET last_error='Проверка не завершена',lease_until=? WHERE id=? AND token=?",now()+15,key,token).run();
  throw error;
 }finally{
  await service.query('UPDATE administrator_runs SET lease_until=MIN(lease_until,?) WHERE id=? AND token=?',now()+30,key,token).run();
 }
}

export async function checkAdministratorForUser(db:D1Database,userId:string,role:Role){
 const owners=role==='owner'?[{owner_id:userId}]:await all(db,role==='guest'?
  "SELECT DISTINCT p.owner_id FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? AND (b.status IN ('requested','confirmed') OR b.end>unixepoch()-604800)":
  "SELECT DISTINCT owner_id FROM cleaning_jobs WHERE assigned_to=? AND (status IN ('assigned','in_progress','submitted') OR end>unixepoch()-604800)",userId);
 for(const owner of owners)await checkAdministratorOwner(db,owner.owner_id);
}

export async function runAdministrator(db:D1Database){
 const token=await acquire(db,'scheduler',120);if(!token)return {checked:0,actions:0,busy:true};
 let checked=0,actions=0,failures=0;
 try{
  const run=await db.prepare("SELECT cursor,last_success FROM administrator_runs WHERE id='scheduler'").first<Row>();
  let owners=await all(db,'SELECT DISTINCT owner_id FROM properties WHERE owner_id>? ORDER BY owner_id LIMIT 25',run?.cursor||'');
  if(!owners.length)owners=await all(db,'SELECT DISTINCT owner_id FROM properties ORDER BY owner_id LIMIT 25');
  for(const owner of owners){try{const result=await checkAdministratorOwner(db,owner.owner_id);checked+=Number(result.checked);actions+=result.actions;}catch{failures++;}}
  await db.prepare("UPDATE administrator_runs SET cursor=?,last_success=?,last_error=?,lease_until=? WHERE id='scheduler' AND token=?").bind(owners.at(-1)?.owner_id||'',failures?run?.last_success||0:now(),failures?'Есть незавершённые проверки':'',now()+15,token).run();
  return {checked,actions,failures};
 }catch(error){
  await db.prepare("UPDATE administrator_runs SET last_error='Планировщик остановился с ошибкой',lease_until=? WHERE id='scheduler' AND token=?").bind(now()+15,token).run();throw error;
 }
}
