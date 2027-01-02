import {DomainError,number,required,type Role} from './domain';
import {sameWorldSql} from './synthetic';
import type {RentalService} from './service';
import {epoch,uuid,q,one,rows,type Row} from './operation-core';
import {cleanerStats,rankCleaners} from './cleaner-match';
import {assertPilotAllowed,cleanerAdmission,requestCleanerAdmission} from './pilot-governance';
import {availableSql,cleanerRegulars} from './regular-cleaner';
import {autopilotFits,livePlanSql} from './autopilot-plans';
import {isQuiet,nightCleaning,urgentNote} from './night-hours';
/** Q-643: the pause after a cleaner turns an offer down, and how long a home she turned down is not offered to her again. */
export const DECLINE_PAUSE=10*60,DECLINED_PLACE=12*3600;

export async function saveOperationRules(service:RentalService,body:Row){
 await service.requireRole('owner');const propertyId=required(body.propertyId,'Жильё',100);if(!await service.one('SELECT id FROM properties WHERE id=? AND owner_id=?',propertyId,service.userId))throw new DomainError('Жильё недоступно.',403);
 const version=number(body.expectedVersion??0,'Версия правил',0,10000000),minutes=number(body.offerMinutes,'Срок ответа, минут',2,120);
 const r=await q(service.db,`INSERT INTO operation_rules VALUES (?,?,?,?,?,?,?) ON CONFLICT(property_id) DO UPDATE SET auto_offers=excluded.auto_offers,auto_replace=excluded.auto_replace,require_photos=excluded.require_photos,offer_minutes=excluded.offer_minutes,version=excluded.version,updated_at=excluded.updated_at WHERE operation_rules.version=?`,propertyId,body.autoOffers===true?1:0,body.autoReplace===true?1:0,body.requirePhotos===true?1:0,minutes,version+1,epoch(),version).run();
 if(!r.meta.changes)throw new DomainError('Правила уже изменились.',409);await service.audit(propertyId,'operations.rules_updated').run();return {message:'Правила предложений, замены и фотоотчётов сохранены.'};
}
export async function saveWorkerDispatch(service:RentalService,body:Row){await service.requireRole('cleaner');await q(service.db,'INSERT INTO worker_dispatch VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET receive_offers=excluded.receive_offers,updated_at=excluded.updated_at',service.userId,body.receiveOffers===true?1:0,epoch()).run();return {message:body.receiveOffers?'Предложения по вашему городу включены. Каждое назначение требует вашего отклика на показанные условия.':'Новые предложения отключены. Принятые обязательства сохраняются.'};}
export async function dispatchState(service:RentalService,role:Role){
 if(role==='guest')return {offers:[],rules:[],receiveOffers:false};
 const owner=role==='owner';return {regular:owner?null:await cleanerRegulars(service),offers:await rows(service.db,`SELECT o.*,p.title,p.city,p.district,EXISTS(SELECT 1 FROM regular_cleaners rc WHERE rc.property_id=j.property_id AND rc.cleaner_id=o.worker_id) regular,CASE WHEN o.fee>0 AND ${availableSql('j.owner_id')}>=o.fee THEN 1 ELSE 0 END guaranteed FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id JOIN properties p ON p.id=j.property_id WHERE ${owner?'j.owner_id=?':'o.worker_id=?'} ORDER BY o.created_at DESC LIMIT 100`,service.userId),rules:owner?await rows(service.db,'SELECT r.*,p.title FROM operation_rules r JOIN properties p ON p.id=r.property_id WHERE p.owner_id=?',service.userId):[],receiveOffers:!!(await one(service.db,'SELECT receive_offers FROM worker_dispatch WHERE user_id=?',service.userId))?.receive_offers};
}
// The cleaner's own offers still open (the autopilot or the owner offered this cleaning to this person, with a time to
// answer: operation_rules.offer_minutes), soonest to expire first, and the objects the cleaner is pinned to.
// The map shows the first one as «Вам предлагают уборку» with the time left going round (mobile/src/CleanerOffer.tsx).
export async function cleanerOffers(db:D1Database,userId:string,at=epoch()){
 const [offers,pinned]=await Promise.all([
  rows(db,"SELECT o.id,o.job_id,o.fee,o.start,o.end,o.created_at,o.expires_at,EXISTS(SELECT 1 FROM regular_cleaners rc WHERE rc.property_id=j.property_id AND rc.cleaner_id=o.worker_id) regular,EXISTS(SELECT 1 FROM property_policies pp WHERE pp.property_id=j.property_id AND pp.auto_assign=1 AND o.fee<=pp.cleaning_budget) auto FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id WHERE o.worker_id=? AND o.status='offered' AND o.expires_at>? AND j.status='open' AND j.version=o.job_version ORDER BY o.expires_at LIMIT 20",userId,at),
  one(db,'SELECT COUNT(*) n FROM regular_cleaners WHERE cleaner_id=?',userId),
 ]);
 return {cleaningOffers:offers,regularPlaces:Number(pinned?.n)||0};
}
// An offer answered or gone takes its «Ответьте до…» notice to the archive (cleaner audit 2026-12-04: old offers stayed on top).
const answered=(db:D1Database,offerId:string)=>q(db,"UPDATE notifications SET read=2 WHERE dedupe=? AND read<2",'cleaner:offer:'+offerId);
export async function decideOffer(service:RentalService,body:Row){
 await service.requireRole('cleaner');const offer=await one(service.db,'SELECT o.*,j.status job_status,j.version current_version,j.start current_start,j.end current_end,j.fee current_fee FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id WHERE o.id=? AND o.worker_id=?',required(body.id,'Предложение',100),service.userId);
 if(!offer)throw new DomainError('Предложение недоступно.',403);
 if(offer.status==='accepted'&&body.action==='accept')return {message:'Ваше согласие уже сохранено.'};
 if(offer.status!=='offered'||offer.expires_at<=epoch()||offer.job_status!=='open'||offer.current_version!==offer.job_version)throw new DomainError('Время предложения истекло или условия изменились.',409);
 if(!['accept','decline'].includes(body.action))throw new DomainError('Выберите ответ на предложение.');
 if(body.action==='accept'&&await one(service.db,"SELECT 1 FROM applications WHERE job_id=? AND user_id=? AND status IN ('released','removed')",offer.job_id,service.userId))throw new DomainError('Вы больше не можете взять эту уборку: вы отказались от неё или вас сняли.',409);
 if(body.action==='accept'&&await one(service.db,"SELECT 1 FROM applications a WHERE a.job_id=? AND a.user_id=? AND a.status='rejected' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.action='job.application_rejected:'||a.id)",offer.job_id,service.userId)){await service.db.batch([q(service.db,"UPDATE cleaning_offers SET status='declined',decided_at=? WHERE id=? AND status='offered'",epoch(),offer.id),answered(service.db,offer.id)]);throw new DomainError('Владелец уже отклонил ваш отклик на эту уборку. Посмотрите другие задания.',409);}
 // «Отказаться» from an offer next to one's own response takes the response back too (Q-379): the cleaner meant «no».
 if(body.action==='decline'){const r=await service.db.batch([q(service.db,"UPDATE cleaning_offers SET status='declined',decided_at=? WHERE id=? AND status='offered'",epoch(),offer.id),answered(service.db,offer.id),q(service.db,"UPDATE applications SET status='withdrawn' WHERE job_id=? AND user_id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",offer.job_id,service.userId,offer.job_id)]);return {message:r[2].meta.changes?'Отказ сохранён, ваш отклик на эту уборку отозван.':'Отказ сохранён. Предложение перейдёт следующему исполнителю.'};}
 const job=await one(service.db,'SELECT property_id FROM cleaning_jobs WHERE id=?',offer.job_id);
 let regular=!!await one(service.db,'SELECT 1 FROM regular_cleaners WHERE property_id=? AND cleaner_id=?',job?.property_id,service.userId);
 if(regular){try{await assertPilotAllowed(service,'assignment',job!.property_id,service.userId);}catch{regular=false;}}
 const at=epoch(),auditId=uuid(),result=await service.db.batch([
  q(service.db,"UPDATE cleaning_offers SET status='accepted',decided_at=? WHERE id=? AND worker_id=? AND status='offered' AND expires_at>? AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND version=? AND start=? AND end=? AND fee=?) AND NOT EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND work_status='away') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE assigned_to=? AND status IN ('assigned','in_progress','submitted') AND start<? AND end>?) AND NOT EXISTS(SELECT 1 FROM applications a JOIN cleaning_jobs oj ON oj.id=a.job_id WHERE a.user_id=? AND a.status='pending' AND oj.status='open' AND oj.id<>? AND oj.start<? AND oj.end>?)",at,offer.id,service.userId,at,offer.job_id,offer.job_version,offer.start,offer.end,offer.fee,service.userId,service.userId,offer.end,offer.start,service.userId,offer.job_id,offer.end,offer.start),
  q(service.db,"INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0",auditId,service.userId,offer.job_id,JSON.stringify({action:'cleaning.offer_accepted',offerId:offer.id,replacementAllowed:!!offer.replacement_allowed}),at),
  q(service.db,"INSERT INTO applications SELECT ?,job_id,worker_id,'pending',? FROM cleaning_offers WHERE id=? AND EXISTS(SELECT 1 FROM audit_events WHERE id=?) ON CONFLICT(job_id,user_id) DO UPDATE SET status='pending',created_at=excluded.created_at WHERE applications.status NOT IN ('released','removed')",uuid(),at,offer.id,auditId),
  // A regular cleaner's «yes» is the assignment: the owner chose her in advance.
  ...(regular?[
   q(service.db,"UPDATE cleaning_jobs SET assigned_to=?,status='assigned' WHERE id=? AND status='open' AND version=? AND EXISTS(SELECT 1 FROM regular_cleaners WHERE property_id=cleaning_jobs.property_id AND cleaner_id=?) AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",service.userId,offer.job_id,offer.job_version,service.userId,auditId),
   q(service.db,"UPDATE applications SET status=CASE WHEN user_id=? THEN 'accepted' ELSE 'rejected' END WHERE job_id=? AND status NOT IN ('released','removed') AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND assigned_to=? AND status='assigned' AND version=?)",service.userId,offer.job_id,offer.job_id,service.userId,offer.job_version+1),
   q(service.db,"INSERT OR IGNORE INTO notifications SELECT ?,owner_id,'Постоянный исполнитель '||(SELECT name FROM profiles WHERE id=?)||' принял уборку «'||(SELECT title FROM properties WHERE id=cleaning_jobs.property_id)||'» и назначен на неё. Ничего делать не нужно.',?,0,? FROM cleaning_jobs WHERE id=? AND assigned_to=? AND status='assigned' AND version=?",uuid(),service.userId,'owner:regular-assigned:'+offer.job_id+':'+offer.job_version,at,offer.job_id,service.userId,offer.job_version+1)
  ]:[])
 ]);
 if(!result[0].meta.changes){
  if(await one(service.db,"SELECT 1 FROM profile_details WHERE user_id=? AND work_status='away'",service.userId))throw new DomainError('Включите «На линии», чтобы согласиться.',409);
  // A response of one's own at the same time holds it (Q-378): the owner would see two responses and «Выбрать» would fail.
  const held=await one(service.db,"SELECT oj.start FROM applications a JOIN cleaning_jobs oj ON oj.id=a.job_id WHERE a.user_id=? AND a.status='pending' AND oj.status='open' AND oj.id<>? AND oj.start<? AND oj.end>? LIMIT 1",service.userId,offer.job_id,offer.end,offer.start);
  if(held)throw new DomainError('Это время пересекается с вашим откликом на '+new Date(Number(held.start)*1000).toLocaleTimeString('ru-RU',{timeZone:'Asia/Qyzylorda',hour:'2-digit',minute:'2-digit'})+'. Сначала отзовите его.',409);
  throw new DomainError('Условия изменились или у вас пересекается другая работа.',409);
 }
 await answered(service.db,offer.id).run();
 if(regular&&result[3]?.meta.changes)return {message:'Уборка ваша. Адрес и контакт владельца в задании.',assigned:true};
 // Not pinned: the owner agrees the cleaner (lib/administrator-runtime.ts proposes and, with «auto_assign», assigns).
 // Without the owner's autopilot nobody else would tell the owner (cleaner audit 2026-12-04: the «yes» was silent).
 const job2=await one(service.db,"SELECT p.title,j.start,j.owner_id,COALESCE(pp.auto_assign,0) auto_assign,(SELECT name FROM profiles WHERE id=?) name FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id LEFT JOIN property_policies pp ON pp.property_id=j.property_id WHERE j.id=?",service.userId,offer.job_id);
 if(job2&&!Number(job2.auto_assign)){const when=new Date(Number(job2.start)*1000).toLocaleString('ru-RU',{timeZone:'Asia/Qyzylorda',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
  await q(service.db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),job2.owner_id,'Исполнитель '+(job2.name||'')+' согласен убрать «'+job2.title+'» '+when+'. Назначьте его в карточке уборки.','owner:offer-accepted:'+offer.id,at).run();}
 return {message:'Вы согласились. Владелец назначит исполнителя, ответ придёт уведомлением.'};
}
// «Не могу сегодня» (Q-562, Q-564) passes `away`: the owner's notice says who will not come and when, and the response
// closes as the cleaner's own refusal ('released'), so the same cleaning is not offered to her again. A refusal through
// the API keeps the response 'rejected': that cleaning can be offered to her again later.
export async function declineAssignment(service:RentalService,body:Row,away?:{ownerText:string}){
 await service.requireRole('cleaner');const job=await one(service.db,"SELECT * FROM cleaning_jobs WHERE id=? AND assigned_to=? AND status='assigned'",required(body.jobId,'Задание',100),service.userId);if(!job)throw new DomainError('Отказ доступен до начала назначенной работы.',409);
 const reason=required(body.reason,'Причина отказа',1000),at=epoch(),r=await service.db.batch([
  q(service.db,"UPDATE cleaning_jobs SET status='open',assigned_to=NULL WHERE id=? AND assigned_to=? AND status='assigned' AND version=?",job.id,service.userId,job.version),
  q(service.db,"UPDATE applications SET status=? WHERE job_id=? AND user_id=? AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND version=?)",away?'released':'rejected',job.id,service.userId,job.id,job.version+1),
  q(service.db,"UPDATE cleaning_offers SET status='declined',decided_at=? WHERE job_id=? AND worker_id=? AND status='accepted' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND version=?)",at,job.id,service.userId,job.id,job.version+1),
  q(service.db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND version=?)",uuid(),job.owner_id,away?.ownerText||'Исполнитель отказался до начала уборки: '+reason,'owner:assignment-declined:'+job.id+':'+job.version,0,at,job.id,job.version+1)
 ]);if(!r[0].meta.changes)throw new DomainError('Работа уже началась или условия изменились.',409);return {message:'Отказ сохранён. Владелец уведомлён; начатая работа этим действием не закрывается.'};
}

// Q-231: the reason of the choice is its own sentence («…исполнителю Динара. Почему: новый исполнитель.»), not a tail after a colon.
export const whyText=(reasons:string[])=>reasons.length?'Почему: '+reasons.join(', ')+'.':'';
export async function coordinateDispatch(service:RentalService){
 const at=epoch(),db=service.db;
 await q(db,"UPDATE notifications SET read=2 WHERE read<2 AND dedupe IN (SELECT 'cleaner:offer:'||o.id FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id WHERE j.owner_id=? AND (o.status='offered' AND o.expires_at<=? OR o.status='offered' AND (j.status<>'open' OR j.version<>o.job_version)))",service.userId,at).run();
 await q(db,"UPDATE cleaning_offers SET status='expired',decided_at=? WHERE status='offered' AND expires_at<=? AND job_id IN(SELECT id FROM cleaning_jobs WHERE owner_id=?)",at,at,service.userId).run();
 await q(db,"UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE status='offered' AND job_id IN(SELECT j.id FROM cleaning_jobs j WHERE j.owner_id=? AND (j.status<>'open' OR j.version<>cleaning_offers.job_version))",at,service.userId).run();
 const late=await service.all("SELECT j.* FROM cleaning_jobs j JOIN operation_rules r ON r.property_id=j.property_id JOIN property_policies pp ON pp.property_id=j.property_id WHERE j.owner_id=? AND r.auto_replace=1 AND pp.auto_assign=1 AND (pp.mandate_until=0 OR pp.mandate_until>?) AND j.status='assigned' AND j.start+900<=? AND j.end>? AND (j.booking_id IS NULL OR EXISTS(SELECT 1 FROM booking_terms WHERE booking_id=j.booking_id AND actual_checkout IS NOT NULL)) AND EXISTS(SELECT 1 FROM cleaning_offers o WHERE o.job_id=j.id AND o.worker_id=j.assigned_to AND o.status='accepted' AND o.replacement_allowed=1 AND o.start=j.start AND o.end=j.end AND o.fee=j.fee AND o.decided_at+900<=?)",service.userId,at,at,at,at);
 for(const job of late){
  const token=uuid(),gate='EXISTS(SELECT 1 FROM audit_events WHERE id=?)';
  await db.batch([
   q(db,"UPDATE cleaning_jobs SET status='open',assigned_to=NULL WHERE id=? AND status='assigned' AND version=? AND EXISTS(SELECT 1 FROM operation_rules r JOIN property_policies p ON p.property_id=r.property_id WHERE r.property_id=cleaning_jobs.property_id AND r.auto_replace=1 AND p.auto_assign=1 AND (p.mandate_until=0 OR p.mandate_until>?))",job.id,job.version,at),
   q(db,'INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0',token,'system:dispatch',job.id,JSON.stringify({action:'cleaning.no_show_replacement',onBehalfOf:service.userId,previousWorker:job.assigned_to}),at),
   q(db,`UPDATE applications SET status='rejected' WHERE job_id=? AND user_id=? AND ${gate}`,job.id,job.assigned_to,token),
   q(db,`UPDATE cleaning_offers SET status='expired',decided_at=? WHERE job_id=? AND worker_id=? AND status='accepted' AND ${gate}`,at,job.id,job.assigned_to,token),
   q(db,`INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE ${gate}`,uuid(),job.assigned_to,'Назначение снято: начало уборки не отмечено в согласованный срок. Если это ошибка, свяжитесь с владельцем.','cleaner:no-show:'+job.id+':'+job.version,0,at,token),
   q(db,`INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE ${gate}`,uuid(),service.userId,'ИИ-администратор снял назначение по принятому правилу невыхода и ищет замену.','owner:no-show:'+job.id+':'+job.version,0,at,token)
  ]);
 }
 // Open cleanings to offer: flats where the owner turned on offers within the AI budget, and every flat with a regular cleaner.
 const jobs=await service.all(`SELECT j.*,p.title,p.city,p.district,COALESCE(r.auto_replace,0) auto_replace,COALESCE(r.offer_minutes,30) offer_minutes,pp.version policy_version,rc.cleaner_id regular_id,(SELECT name FROM profiles WHERE id=rc.cleaner_id) regular_name
  FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id LEFT JOIN operation_rules r ON r.property_id=j.property_id LEFT JOIN property_policies pp ON pp.property_id=j.property_id LEFT JOIN regular_cleaners rc ON rc.property_id=j.property_id
  WHERE j.owner_id=? AND j.status='open' AND j.end>? AND (rc.cleaner_id IS NOT NULL OR (r.auto_offers=1 AND j.fee<=pp.cleaning_budget AND (pp.mandate_until=0 OR pp.mandate_until>?))) ORDER BY j.start LIMIT 50`,service.userId,at,at);
 let offered=0;
 for(const job of jobs){
  // «Тихие часы» (lib/night-hours.ts): from 23:00 to 08:00 the AI wakes nobody. A day cleaning waits for the morning;
  // a night one (the next guest comes before a morning cleaning would end) goes only to cleaners whose own autopilot
  // hours take it, and the owner is told once, in time to clean or send someone.
  const night=nightCleaning(Number(job.start),Number(job.end)-Number(job.start)),quiet=isQuiet(at);
  if(night)await q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),service.userId,urgentNote(job.title,Number(job.start)),'owner:night-cleaning:'+job.id+':'+job.version,at).run();
  if(await one(db,"SELECT id FROM cleaning_offers WHERE job_id=? AND job_version=? AND status IN ('offered','accepted') AND (status='accepted' OR expires_at>?)",job.id,job.version,at))continue;
  if(quiet&&!night)continue;
  // The regular cleaner always comes first, whatever her general offer setting or city, if she is free and has not answered this cleaning yet.
  let regular=job.regular_id&&await one(db,"SELECT p.id FROM profiles p WHERE p.id=? AND NOT EXISTS(SELECT 1 FROM profile_details WHERE user_id=p.id AND work_status='away') AND NOT EXISTS(SELECT 1 FROM cleaner_autopilot WHERE user_id=p.id AND paused_until>?) AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE assigned_to=p.id AND status IN ('assigned','in_progress','submitted') AND start<? AND end>?) AND NOT EXISTS(SELECT 1 FROM applications a JOIN cleaning_jobs oj ON oj.id=a.job_id WHERE a.user_id=p.id AND a.status='pending' AND oj.status='open' AND oj.id<>? AND oj.start<? AND oj.end>?) AND NOT EXISTS(SELECT 1 FROM cleaning_offers WHERE job_id=? AND worker_id=p.id AND (job_version=? OR status IN ('declined','expired') AND start=? AND end=? AND fee=? AND (status='declined' OR replacement_allowed=1)))",job.regular_id,at,job.end,job.start,job.id,job.end,job.start,job.id,job.version,job.start,job.end,job.fee);
  let worker:{id:string;name?:string;reasons:string[]}|undefined,auto=false;
  // At night the regular cleaner is asked only when her own autopilot hours take the cleaning; otherwise others who work at night.
  if(regular&&quiet&&!await autopilotFits(db,job.regular_id,job,at))regular=null;
  // «Не могу сегодня» (Q-562, Q-616): until the end of that day nobody offers the cleaner any cleaning, whatever its
  // day, by the autopilot or by hand (cleaner_autopilot.paused_until>now in the candidate queries above and below):
  // the screen promises «До завтра предложения не придут».
  // Who gave this cleaning up, withdrew a response to it (Q-615) or was taken off it (Q-040, Q-179) is not offered it again.
  // Nor who already responded to it (Q-379: an offer next to one's own response; «Отказаться» gave up the offer and left
  // the response), nor whom the owner turned down for it (Q-377: the offer brought the rejected cleaner back to him).
  // The regular cleaner's offer turns her waiting response into the assignment, so only a general offer skips a response.
  const answers=await rows(db,"SELECT a.user_id,a.status FROM applications a WHERE a.job_id=? AND (a.status IN ('released','removed','pending','withdrawn') OR a.status='rejected' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.action='job.application_rejected:'||a.id))",job.id);
  const gone=new Set(answers.map(r=>String(r.user_id)));
  if(regular&&answers.some(r=>String(r.user_id)===String(job.regular_id)&&r.status!=='pending'))regular=null;
  // An agreement or a response waiting for its owner holds that time too (cleaner audit 2026-12-04: after a «yes» at
  // 08:53 the same person got offers at 09:00), so overlapping cleanings go to someone else.
  // One question at a time (cleaner audit 2026-12-02: seven offers came at once with one deadline and six burnt out
  // unseen): a cleaner who still has an offer to answer gets the next one after that answer or its time.
  const asked=async(id:string)=>!!await one(db,"SELECT id FROM cleaning_offers WHERE worker_id=? AND status='offered' AND expires_at>?",id,at);
  // Q-778: the cleaning of her own place comes before a general offer she has not answered yet: that offer is taken back
  // (it goes to the next cleaner on the following round) instead of the owner waiting with «Откликов пока нет».
  if(regular&&await asked(job.regular_id)){
   const other=await one(db,"SELECT o.id FROM cleaning_offers o JOIN cleaning_jobs oj ON oj.id=o.job_id WHERE o.worker_id=? AND o.status='offered' AND o.expires_at>? AND NOT EXISTS(SELECT 1 FROM regular_cleaners rc WHERE rc.property_id=oj.property_id AND rc.cleaner_id=o.worker_id) LIMIT 1",job.regular_id,at);
   if(!other)continue;
   await db.batch([q(db,"UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE id=? AND status='offered'",at,other.id),q(db,"UPDATE notifications SET read=2 WHERE read<2 AND dedupe=?",'cleaner:offer:'+other.id)]);
   if(await asked(job.regular_id))continue;
  }
  // Q-643 (Codex PR #415): the regular cleaner also gets a pause after her «no»: her next cleaning waits for it rather
  // than going to someone else. The 12-hour hold on a declined home is not for her: that home is the one she is pinned to.
  if(regular&&await one(db,"SELECT 1 x FROM cleaning_offers WHERE worker_id=? AND status='declined' AND decided_at>? LIMIT 1",job.regular_id,at-DECLINE_PAUSE))continue;
  if(regular){worker={id:job.regular_id,name:job.regular_name,reasons:['ваш постоянный исполнитель']};auto=await autopilotFits(db,job.regular_id,job,at);}
  else{
   const candidates=await rows(db,`SELECT p.id,p.name FROM profiles p LEFT JOIN worker_dispatch d ON d.user_id=p.id WHERE (d.receive_offers=1 OR ${livePlanSql('p.id','cleaner')}) AND ${sameWorldSql('p.id',String(job.owner_id||''))} AND p.city=? AND EXISTS(SELECT 1 FROM json_each(p.roles) WHERE value='cleaner') AND p.id<>? AND NOT EXISTS(SELECT 1 FROM profile_details WHERE user_id=p.id AND work_status='away') AND NOT EXISTS(SELECT 1 FROM cleaner_autopilot WHERE user_id=p.id AND paused_until>?) AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE assigned_to=p.id AND status IN ('assigned','in_progress','submitted') AND start<? AND end>?) AND NOT EXISTS(SELECT 1 FROM applications a JOIN cleaning_jobs oj ON oj.id=a.job_id WHERE a.user_id=p.id AND a.status='pending' AND oj.status='open' AND oj.id<>? AND oj.start<? AND oj.end>?) AND NOT EXISTS(SELECT 1 FROM cleaning_offers WHERE job_id=? AND worker_id=p.id AND (job_version=? OR status IN ('declined','expired') AND start=? AND end=? AND fee=? AND (status='declined' OR replacement_allowed=1))) AND NOT EXISTS(SELECT 1 FROM cleaning_offers WHERE worker_id=p.id AND status='offered' AND expires_at>?) ORDER BY (SELECT COUNT(*) FROM cleaning_jobs WHERE assigned_to=p.id AND status='completed') DESC,p.created_at,p.id LIMIT 20`,job.city,service.userId,at,job.end,job.start,job.id,job.end,job.start,job.id,job.version,job.start,job.end,job.fee,at);
   for(let k=candidates.length-1;k>=0;k--)if(gone.has(String(candidates[k].id)))candidates.splice(k,1);
   // Q-643: after «Отказаться» the next offer comes no sooner than DECLINE_PAUSE, and a home the cleaner turned down is
   // not offered to her again for DECLINED_PLACE on other days (nine offers in 28 minutes, the same homes over and over).
   for(let k=candidates.length-1;k>=0;k--)if(await one(db,"SELECT 1 x FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id WHERE o.worker_id=? AND o.status='declined' AND (o.decided_at>? OR (j.property_id=? AND o.decided_at>?)) LIMIT 1",candidates[k].id,at-DECLINE_PAUSE,job.property_id,at-DECLINED_PLACE))candidates.splice(k,1);
   // Whose profile the platform turned down cannot be assigned (Q-383), so an offer would only lead to a dead end.
   for(let k=candidates.length-1;k>=0;k--)if(await cleanerAdmission(db,String(candidates[k].id))==='rejected')candidates.splice(k,1);
   // Cleaners on the «Автопилот» plan whose rules fit this cleaning get it first; among them, as among
   // everyone else, the most reliable one and the one who knows this flat comes first.
   const fitting:Row[]=[];for(const c of candidates)if(await autopilotFits(db,c.id,job,at))fitting.push(c);
   // At night only those who said they work at night: their autopilot hours take this cleaning.
   if(quiet&&!fitting.length)continue;
   worker=rankCleaners(await cleanerStats(db,fitting.length?fitting:candidates,job.property_id,at))[0];
   auto=!!worker&&fitting.some(c=>c.id===worker!.id);
  }
  if(!worker)continue;
  const gate=regular?'EXISTS(SELECT 1 FROM regular_cleaners WHERE property_id=cleaning_jobs.property_id AND cleaner_id=?)':'(EXISTS(SELECT 1 FROM operation_rules r JOIN property_policies p ON p.property_id=r.property_id WHERE r.property_id=cleaning_jobs.property_id AND r.auto_offers=1 AND p.version=? AND cleaning_jobs.fee<=p.cleaning_budget AND (p.mandate_until=0 OR p.mandate_until>?)) OR EXISTS(SELECT 1 FROM regular_cleaners WHERE property_id=cleaning_jobs.property_id))';
  const id=uuid(),expires=Math.min(job.end,at+job.offer_minutes*60),until=new Date(expires*1000).toLocaleTimeString('ru-RU',{timeZone:'Asia/Qyzylorda',hour:'2-digit',minute:'2-digit'});
  // Q-871: two offers of one home on different days read the same, so the notice names the day and the start.
  const local=(t:number)=>new Date(t*1000).toLocaleDateString('en-CA',{timeZone:'Asia/Qyzylorda'}),startDay=local(Number(job.start));
  const when=(startDay===local(at)?'сегодня':startDay===local(at+86400)?'завтра':new Date(Number(job.start)*1000).toLocaleDateString('ru-RU',{timeZone:'Asia/Qyzylorda',day:'numeric',month:'long'}))+' '+new Date(Number(job.start)*1000).toLocaleTimeString('ru-RU',{timeZone:'Asia/Qyzylorda',hour:'2-digit',minute:'2-digit'});
  const workerText=regular?`Уборка вашего постоянного объекта «${job.title}», ${when}. Ответьте до ${until}: ваше «да» сразу назначает вас, иначе ИИ-администратор предложит её другому исполнителю.`:`Предложение уборки «${job.title}», ${when}: ${new Intl.NumberFormat('ru-RU').format(Number(job.fee)||0).replace(/\u00a0|\u202f/g,' ')} ₸. Ответьте до ${until}.`;
  // Q-801: the phrase about the regular cleaner is said once per cleaning; when an offer passes on from another cleaner,
  // the notice says who did not answer (or said no) and whom it went to now.
  const before=regular?null:await one(db,"SELECT o.status,o.worker_id,COALESCE(pr.name,'') name FROM cleaning_offers o LEFT JOIN profiles pr ON pr.id=o.worker_id WHERE o.job_id=? AND o.status IN ('expired','declined') AND o.worker_id<>? ORDER BY o.decided_at DESC,o.created_at DESC LIMIT 1",job.id,String(job.regular_id||''));
  const lead=before?`${before.name||'Исполнитель'} ${before.status==='declined'?'отказался от уборки':'не ответил на предложение уборки'} «${job.title}». ИИ-администратор предложил её исполнителю `:job.regular_id?`Постоянный исполнитель не может взять уборку «${job.title}». ИИ-администратор предложил её исполнителю `:'ИИ-администратор предложил уборку «'+job.title+'» исполнителю ';
  const ownerText=regular?`ИИ-администратор предложил уборку «${job.title}» вашему постоянному исполнителю ${worker.name||''}. Если он не сможет, найдёт замену.`:lead+(worker.name||'из вашего города')+'. '+whyText(worker.reasons);
  const results=await db.batch([
   q(db,`INSERT OR IGNORE INTO cleaning_offers SELECT ?,id,?,version,start,end,fee,?,'offered',?,?,NULL FROM cleaning_jobs WHERE id=? AND status='open' AND version=? AND ${gate}`,id,worker.id,job.auto_replace,at,expires,job.id,job.version,...(regular?[worker.id]:[job.policy_version,at])),
   // A cleaner on autopilot does not get the question: the AI answers for her right after this.
   ...(auto?[]:[q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cleaning_offers WHERE id=?)",uuid(),worker.id,workerText,'cleaner:offer:'+id,0,at,id)]),
   // The owner sees whom the cleaning went to first and why. With the cleaner's autopilot the «yes» comes at once and
   // tells the owner itself (Q-563: two notices for one cleaning), so the offer is told only if that does not happen.
   // Q-613: a new version of the same cleaning offered again to the same cleaner within the hour is not told twice.
   // Q-999: one notice per cleaning while the AI searches: the hops from cleaner to cleaner within 3 hours are not told,
   // the owner hears the first offer and the outcome (assigned, or nobody took it by the deadline). The regular cleaner's
   // «не могу» is an outcome too: the offer to the next one is told.
   ...(auto?[]:[q(db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cleaning_offers WHERE id=?) AND NOT EXISTS(SELECT 1 FROM cleaning_offers o WHERE o.job_id=? AND o.worker_id=? AND o.id<>? AND o.created_at>?) AND NOT EXISTS(SELECT 1 FROM cleaning_offers o WHERE o.job_id=? AND o.id<>? AND o.created_at>?)",uuid(),service.userId,ownerText,'owner:offer:'+id,0,at,id,job.id,worker.id,id,at-3600,job.id,id,job.regular_id?at+86400:at-3*3600)])
  ]);offered+=Number(results[0].meta.changes>0);
  if(auto&&results[0].meta.changes)await autopilotAccept(service,id,worker.id,job,workerText,at,ownerText);
 }
 return {offered,replacements:late.length};
}

// The cleaner's autopilot answers «yes» with her own consent rules: the same decideOffer she would tap, as her.
// If that fails (a clash appeared), she gets the usual offer to answer herself.
// Unless she is the pinned cleaner, a «yes» is only a response (Q-563): the owner (or the owner's AI) still assigns,
// so the notice says that the AI responded for her and that the owner decides, not that the cleaning is hers.
// The key carries the job too (Q-566), so the notice opens the cleaning's card (lib/notice-feed.ts noticeOpen).
async function autopilotAccept(service:RentalService,offerId:string,workerId:string,job:Row,workerText:string,at:number,ownerText:string){
 const db=service.db,Service=service.constructor as new(db:D1Database,userId:string)=>RentalService;
 const owner=q(db,"INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) SELECT ?,?,?,?,0,? WHERE NOT EXISTS(SELECT 1 FROM notifications WHERE user_id=? AND dedupe=?)",uuid(),service.userId,ownerText,'owner:offer:'+offerId,at,service.userId,'owner:offer-accepted:'+offerId);
 try{
  const as=new Service(db,workerId),r=await decideOffer(as,{id:offerId,action:'accept'});
  // Her autopilot's «yes» is a response too: the profile goes to the platform check (Q-383).
  if(!(r as Row).assigned)await requestCleanerAdmission(as,{},String(job.id));
  const when=new Date(job.start*1000).toLocaleString('ru-RU',{timeZone:'Asia/Qyzylorda',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}),fee=new Intl.NumberFormat('ru-RU').format(job.fee);
  const text=(r as Row).assigned?`ИИ-администратор взял для вас уборку «${job.title}» по вашим правилам: ${when}, ${fee} ₸. Вы назначены. Если не сможете, откажитесь в задании.`:`ИИ-администратор откликнулся за вас на уборку «${job.title}» по вашим правилам: ${when}, ${fee} ₸. Ждём ответа владельца. Если не сможете, отзовите отклик в задании.`;
  await db.batch([
   q(db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),'system:cleaner-autopilot',offerId,JSON.stringify({action:'cleaning.autopilot_accepted',worker:workerId,jobId:job.id,assigned:!!(r as Row).assigned}),at),
   q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),workerId,text,'cleaner:autopilot-took:'+offerId+':'+job.id,at),
   // The owner hears of the cleaning once: «согласен… Назначьте его» from decideOffer, or the offer when that is not sent.
   owner
  ]);
 }catch(e){
  if(!(e instanceof DomainError))throw e;
  await db.batch([q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),workerId,workerText,'cleaner:offer:'+offerId,at),owner]);
 }
}
