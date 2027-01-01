import {kmBetween} from './cleaner-terms';
import {DomainError,required} from './domain';
import type {RentalService} from './service';
import {epoch,uuid,q,one,rows,type Row} from './operation-core';
import {stayedSql} from './stay-result';
import {cleanerStats,rankCleaners} from './cleaner-match';
import {phoneDigits,digitsSql} from './phone-search';

// «Моя уборщица»: an owner and a cleaner who work together keep doing it through the service, because the
// service makes it easier than a messenger: her cleanings come to her by themselves, her pay is reserved in
// advance, the pair pays a lower commission, and a replacement is found when she cannot come.

// The owner's free service balance: top-ups minus commissions and cleaning reserves. Same formula as the
// reserve trigger in migration 0044, so the screen and the database agree.
// The per-result fees of the hybrid tariff (service_fees: «Автопилот» per booking, the performer's fee per cleaning)
// are owed the same way; the owner's or the performer's own id is bound once, so callers keep the same arguments.
export const availableSql=(owner:string)=>`(COALESCE((SELECT SUM(amount) FROM owner_balance_entries WHERE owner_id=${owner}),0)
 -COALESCE((SELECT SUM(c.amount) FROM platform_commissions c WHERE c.owner_id=${owner} AND c.mode='charged' AND ${stayedSql('c.booking_id')}),0)
 -COALESCE((SELECT SUM(amount) FROM cleaning_commissions WHERE owner_id=${owner} AND mode='charged'),0)
 -COALESCE((SELECT SUM(amount) FROM cleaning_holds WHERE owner_id=${owner} AND status IN ('held','due','paid')),0)
 -COALESCE((SELECT SUM(a.amount) FROM (SELECT ${owner} u) k JOIN (SELECT user_id,amount FROM autopilot_charges WHERE role='owner' AND mode='charged'
   UNION ALL SELECT user_id,amount FROM service_fees f WHERE f.mode='charged' AND (f.kind<>'ai_booking' OR (SELECT status FROM bookings WHERE id=f.ref_id) IN ('confirmed','completed'))) a ON a.user_id=k.u),0))`;
export async function ownerAvailable(db:D1Database,ownerId:string){return Number((await one(db,`SELECT ${availableSql('?')} n`,ownerId,ownerId,ownerId,ownerId,ownerId))?.n||0);}

const money=(n:number)=>new Intl.NumberFormat('ru-RU').format(n)+' ₸';
const percent=(bp:number)=>String(bp/100).replace('.',',')+'%';
export type PairTerms={rate:number;pairRate:number;cap:number;active:boolean;cleanerRate?:number};
export async function pairTerms(db:D1Database):Promise<PairTerms>{
 const s=await one(db,"SELECT enabled,starts_at,plan_charge,cleaning_rate_bp,pair_rate_bp,pair_month_cap,cleaner_rate_bp FROM platform_billing WHERE id='global'");
 return {rate:Number(s?.cleaning_rate_bp??0),pairRate:Number(s?.pair_rate_bp??0),cap:Number(s?.pair_month_cap??0),active:!!s?.enabled&&Number(s.starts_at)<=epoch(),cleanerRate:Number(s?.cleaner_rate_bp??500)};
}
// One line for both sides about what the pair pays. Since 2026-11-22 the owner pays nothing for cleanings (the match is
// part of the tariff) and the performer pays cleaner_rate_bp of each one, as with any owner. While free, it says so.
export function pairTermsText(t:PairTerms){
 const fee=t.rate>0||t.pairRate>0
  ?`Комиссия за уборку для постоянной пары ${t.pairRate<t.rate?`${percent(t.pairRate)} вместо ${percent(t.rate)}`:percent(t.pairRate)}${t.cap>0?`, не больше ${money(t.cap)} в месяц`:''}. Платит владелец, исполнитель получает всю сумму.`
  :`Для владельца уборки без доплат: подбор входит в тариф. Исполнитель платит сервису ${percent(t.cleanerRate??500)} с уборки.`;
 return t.active?fee:'Сейчас сервис бесплатный. Когда включится плата: '+fee.charAt(0).toLowerCase()+fee.slice(1);
}

// Q-232: the cleaner hears only her own terms: free now, or the service's share of each cleaning; not the owner's tariff.
export function cleanerTermsText(t:PairTerms){
 return t.active?`Сервис берёт ${percent(t.cleanerRate??500)} с каждой принятой уборки.`:'Сейчас сервис бесплатный. О начале платы предупредим заранее.';
}

async function ownFlat(service:RentalService,propertyId:string){
 const p=await one(service.db,'SELECT id,title,city,own_staff FROM properties WHERE id=? AND owner_id=? AND archived_at IS NULL',propertyId,service.userId);
 if(!p)throw new DomainError('Жильё недоступно.',403);return p;
}

// What the owner sees on «Моя уборщица»: the pinned cleaner or the best candidates to pin, the guarantee and the terms.
export async function regularState(service:RentalService,propertyId:string){
 await service.requireRole('owner');const p=await ownFlat(service,propertyId),db=service.db,at=epoch();
 const pinned=await one(db,'SELECT r.cleaner_id id,r.created_at since,c.name FROM regular_cleaners r JOIN profiles c ON c.id=r.cleaner_id WHERE r.property_id=?',p.id);
 // Candidates: cleaners who already worked for this owner or answered this flat's cleanings.
 const known=pinned?[]:await rows(db,`SELECT DISTINCT c.id,c.name FROM profiles c WHERE EXISTS(SELECT 1 FROM json_each(c.roles) WHERE value='cleaner') AND c.id<>? AND (
  EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.assigned_to=c.id AND j.owner_id=? AND j.status IN ('assigned','in_progress','submitted','completed'))
  OR EXISTS(SELECT 1 FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id WHERE a.user_id=c.id AND j.property_id=?)) LIMIT 20`,service.userId,service.userId,p.id);
 const stats=await cleanerStats(db,pinned?[{id:pinned.id,name:pinned.name}]:known,p.id,at);
 const ranked=rankCleaners(stats).map(c=>({id:c.id,name:c.name,here:c.here,completed:c.completed,noShows:c.noShows,reasons:c.reasons}));
 const [available,next,terms,month]=await Promise.all([
  ownerAvailable(db,service.userId),
  // The next cleaning's fee, or the last one's when nothing is planned yet.
  one(db,"SELECT fee FROM cleaning_jobs WHERE property_id=? AND fee>0 ORDER BY status IN ('open','assigned') AND end>? DESC,start DESC LIMIT 1",p.id,at),
  pairTerms(db),
  pinned?one(db,"SELECT COUNT(*) n,COALESCE(SUM(amount),0) paid FROM cleaning_commissions WHERE owner_id=? AND cleaner_id=? AND pair=1 AND created_at>=CAST(strftime('%s',date('now','+5 hours','start of month')) AS INTEGER)-18000",service.userId,pinned.id):null,
 ]);
 const fee=Number(next?.fee||0);
 // D-032: the date of each candidate's last cleaning here, so the owner picks by more than a name.
 const shown=pinned?[]:ranked.slice(0,5),lastHere=shown.length?new Map((await rows(db,`SELECT assigned_to id,MAX(end) last FROM cleaning_jobs WHERE property_id=? AND status='completed' AND assigned_to IN (${shown.map(()=>'?').join(',')}) GROUP BY assigned_to`,p.id,...shown.map(c=>c.id))).map(r=>[r.id,Number(r.last)||0])):new Map<string,number>();
 // D-083 (2026-12-29): each candidate's average rating over all their finished cleanings, as Thumbtack shows a pro's stars.
 const rated=shown.length?new Map((await rows(db,`SELECT assigned_to id,ROUND(AVG(rating),1) r FROM cleaning_jobs WHERE status='completed' AND rating>0 AND assigned_to IN (${shown.map(()=>'?').join(',')}) GROUP BY assigned_to`,...shown.map(c=>c.id))).map(r=>[r.id,Number(r.r)||0])):new Map<string,number>();
 // Q-907 (D-083): km from the cleaner's own point («Условия», rounded to 100 m) to the place, as on a response (Q-654).
 const far=shown.length?new Map((await rows(db,`SELECT c.user_id id,c.home_longitude hx,c.home_latitude hy,l.longitude px,l.latitude py FROM cleaner_autopilot c JOIN property_locations l ON l.property_id=?
  WHERE c.user_id IN (${shown.map(()=>'?').join(',')}) AND c.home_longitude IS NOT NULL AND c.home_latitude IS NOT NULL`,p.id,...shown.map(c=>c.id)).catch(()=>[] as Row[])).map(r=>[String(r.id),Math.round(kmBetween({longitude:Number(r.hx),latitude:Number(r.hy)},{longitude:Number(r.px),latitude:Number(r.py)})*10)/10])):new Map<string,number>();
 return {
  property:{id:p.id,title:p.title},
  regular:pinned?{...ranked[0],since:pinned.since}:null,
  candidates:shown.map(c=>({...c,last:lastHere.get(c.id)||0,rating:rated.get(c.id)||0,km:far.get(c.id)??null})),
  guarantee:{available,fee,covered:fee>0?Math.floor(Math.max(0,available)/fee):0},
  terms:{...terms,text:pairTermsText(terms),monthCommission:Number(month?.paid||0)},
 };
}

// D-032 (Дулат 2026-12-21: «доработай»): the owner finds a cleaner they know by the full number. Only a whole number
// matches (no part of it), only a participant with the cleaner role, a test participant only for a test owner; the
// answer is a name, never the number, and each look is in the audit.
export async function findRegular(service:RentalService,body:Row){
 await service.requireRole('owner');const p=await ownFlat(service,required(body.propertyId,'Жильё',100)),digits=phoneDigits(String(body.phone||''));
 if(digits.length!==11)throw new DomainError('Введите номер полностью: +7 и 10 цифр.');
 // Twenty looks a day: a number is checked, not guessed.
 const looks=await one(service.db,"SELECT COUNT(*) n FROM audit_events WHERE actor_id=? AND created_at>? AND instr(action,'regular_cleaner.searched')>0",service.userId,epoch()-86400);
 if(Number(looks?.n)>=20)throw new DomainError('Поиск по номеру доступен 20 раз в сутки. Попробуйте завтра.',429);
 const me=await one(service.db,'SELECT COALESCE(synthetic,0) synthetic FROM profiles WHERE id=?',service.userId);
 const c=await one(service.db,`SELECT c.id,c.name FROM auth_accounts a JOIN profiles c ON c.id=a.id WHERE ${digitsSql('a.phone')}=? AND c.id<>? AND EXISTS(SELECT 1 FROM json_each(c.roles) WHERE value='cleaner') AND (COALESCE(c.synthetic,0)=0 OR ?=1) LIMIT 1`,digits,service.userId,Number(me?.synthetic)||0);
 await service.audit(p.id,JSON.stringify({action:'regular_cleaner.searched',found:!!c})).run();
 if(!c)return {cleaner:null,message:'Исполнителя с таким номером нет. Попросите его зарегистрироваться как исполнитель уборки.'};
 const done=await one(service.db,"SELECT COUNT(*) n FROM cleaning_jobs WHERE assigned_to=? AND status='completed'",c.id);
 return {cleaner:{id:c.id,name:c.name,completed:Number(done?.n)||0}};
}

export async function pinRegular(service:RentalService,body:Row){
 await service.requireRole('owner');const p=await ownFlat(service,required(body.propertyId,'Жильё',100)),cleanerId=required(body.cleanerId,'Исполнитель',100),at=epoch();
 const c=await one(service.db,"SELECT id,name FROM profiles WHERE id=? AND id<>? AND EXISTS(SELECT 1 FROM json_each(roles) WHERE value='cleaner')",cleanerId,service.userId);
 if(Number(p.own_staff))throw new DomainError('Здесь убирает свой персонал: постоянный исполнитель не нужен.',409);
 if(!c)throw new DomainError('Исполнитель не найден.',404);
 const before=await one(service.db,'SELECT cleaner_id FROM regular_cleaners WHERE property_id=?',p.id);
 if(before?.cleaner_id===c.id)return {message:`${c.name} уже ваш постоянный исполнитель.`};
 const terms=await pairTerms(service.db),statements=[
  q(service.db,'INSERT INTO regular_cleaners(property_id,owner_id,cleaner_id,created_at) VALUES (?,?,?,?) ON CONFLICT(property_id) DO UPDATE SET cleaner_id=excluded.cleaner_id,created_at=excluded.created_at',p.id,service.userId,c.id,at),
  service.audit(p.id,JSON.stringify({action:'regular_cleaner.pinned',cleanerId:c.id,previous:before?.cleaner_id||null})),
  service.notify(c.id,`Вы постоянный исполнитель объекта «${p.title}». Все уборки этого жилья сначала приходят вам, ваше «да» сразу назначает вас. Владелец платит вам напрямую после приёмки и отмечает оплату. ${cleanerTermsText(terms)}`,'regular:'+p.id+':'+at,'cleaner'),
 ];
 if(before)statements.push(service.notify(before.cleaner_id,`Владелец закрепил за объектом «${p.title}» другого исполнителя. Уже назначенные вам уборки остаются за вами.`,'regular-ended:'+p.id+':'+at,'cleaner'));
 // Codex PR #445: only a cleaning the new regular cleaner can take now: not away, not paused, free at that time.
 // Otherwise the offer stays with whom it went to, or the cleaning would be left with nobody to ask.
 const free=(j:string)=>`NOT EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND work_status='away') AND NOT EXISTS(SELECT 1 FROM cleaner_autopilot WHERE user_id=? AND paused_until>?) AND NOT EXISTS(SELECT 1 FROM cleaning_jobs b WHERE b.assigned_to=? AND b.status IN ('assigned','in_progress','submitted') AND b.start<${j}.end AND b.end>${j}.start)`,freeArgs=[c.id,c.id,at,c.id];
 // Q-1017: «все уборки этого жилья сначала приходят вам» holds for the cleanings already open too: a live personal
 // offer to someone else is taken back, and the dispatch round after the pin (lib/operations-api.ts) offers the cleaning to the new regular cleaner first.
 statements.push(
  q(service.db,`UPDATE notifications SET read=2 WHERE read<2 AND dedupe IN (SELECT 'cleaner:offer:'||o.id FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id WHERE j.property_id=? AND j.status='open' AND j.end>? AND o.status='offered' AND o.worker_id<>? AND ${free('j')})`,p.id,at,c.id,...freeArgs),
  q(service.db,`UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE status='offered' AND worker_id<>? AND job_id IN (SELECT j.id FROM cleaning_jobs j WHERE j.property_id=? AND j.status='open' AND j.end>? AND ${free('j')})`,at,c.id,p.id,at,...freeArgs),
 );
 await service.db.batch(statements);
 // Q-819: без рода — имя может быть и женским.
 return {message:`Постоянный исполнитель «${p.title}»: ${c.name}. Уборки этого объекта сначала предлагаются этому исполнителю.`};
}

// Either side can end the pair: the owner from the flat, the cleaner from her list.
export async function unpinRegular(service:RentalService,role:string,body:Row){
 const propertyId=required(body.propertyId,'Жильё',100);
 const r=await one(service.db,'SELECT r.*,p.title,c.name FROM regular_cleaners r JOIN properties p ON p.id=r.property_id JOIN profiles c ON c.id=r.cleaner_id WHERE r.property_id=?',propertyId);
 const mine=role==='owner'?r?.owner_id===service.userId:role==='cleaner'&&r?.cleaner_id===service.userId;
 if(!r||!mine)throw new DomainError('Закрепление не найдено.',404);
 const at=epoch(),other=role==='owner'?r.cleaner_id:r.owner_id;
 await service.db.batch([
  q(service.db,'DELETE FROM regular_cleaners WHERE property_id=? AND cleaner_id=?',propertyId,r.cleaner_id),
  service.audit(propertyId,JSON.stringify({action:'regular_cleaner.unpinned',by:role,cleanerId:r.cleaner_id})),
  service.notify(other,role==='owner'?`Владелец снял закрепление объекта «${r.title}». Уже назначенные уборки остаются за вами.`:`${r.name} больше не постоянный исполнитель «${r.title}». Уборки этого жилья ИИ-администратор будет предлагать лучшим свободным исполнителям.`,'regular-ended:'+propertyId+':'+at,role==='owner'?'cleaner':'owner'),
 ]);
 return {message:role==='owner'?'Закрепление снято.':'Вы больше не постоянный исполнитель этого объекта.'};
}

// The cleaner's side: her regular flats and her money from the service.
export async function cleanerRegulars(service:RentalService){
 const db=service.db,[flats,money,terms]=await Promise.all([
  rows(db,'SELECT r.property_id,r.created_at since,p.title,p.city,p.district,o.name owner_name,(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.property_id=r.property_id AND j.assigned_to=r.cleaner_id AND j.status=\'completed\') done FROM regular_cleaners r JOIN properties p ON p.id=r.property_id JOIN profiles o ON o.id=r.owner_id WHERE r.cleaner_id=? ORDER BY r.created_at DESC',service.userId),
  one(db,"SELECT COALESCE(SUM(CASE WHEN status='held' THEN amount END),0) held,COALESCE(SUM(CASE WHEN status='due' THEN amount END),0) due,COALESCE(SUM(CASE WHEN status='paid' THEN amount END),0) paid FROM cleaning_holds WHERE cleaner_id=?",service.userId),
  pairTerms(db),
 ]);
 return {flats,money:{held:Number(money?.held||0),due:Number(money?.due||0),paid:Number(money?.paid||0)},terms:cleanerTermsText(terms)};
}

// Platform admin: reserves due to cleaners and the payout mark. Until bank payouts exist the service pays by hand
// (Kaspi) and marks it here; the mark settles the cleaning in the owner's journal and tells the cleaner.
export async function cleanerPayouts(db:D1Database){
 const [due,totals]=await Promise.all([
  rows(db,"SELECT h.job_id,h.amount,h.due_at,h.cleaner_id,c.name cleaner_name,c.contact cleaner_contact,o.name owner_name,p.title FROM cleaning_holds h JOIN profiles c ON c.id=h.cleaner_id JOIN profiles o ON o.id=h.owner_id JOIN properties p ON p.id=h.property_id WHERE h.status='due' ORDER BY h.due_at,h.job_id LIMIT 50"),
  one(db,"SELECT COALESCE(SUM(CASE WHEN status='held' THEN amount END),0) held,COALESCE(SUM(CASE WHEN status='due' THEN amount END),0) due,COALESCE(SUM(CASE WHEN status='paid' AND paid_at>=? THEN amount END),0) paid30 FROM cleaning_holds",epoch()-30*86400),
 ]);
 const commissions=await one(db,"SELECT COUNT(*) n,COALESCE(SUM(amount),0) amount,COALESCE(SUM(CASE WHEN pair=1 THEN 1 END),0) pairs,COALESCE(SUM(CASE WHEN mode='charged' THEN amount END),0) charged FROM cleaning_commissions WHERE created_at>=?",epoch()-30*86400);
 const pairs=await one(db,'SELECT COUNT(*) n FROM regular_cleaners');
 for(const d of due)d.withhold=(await withholdPlan(db,d.cleaner_id,d.amount)).total;
 return {due,held:Number(totals?.held||0),dueTotal:Number(totals?.due||0),paid30:Number(totals?.paid30||0),commissions30:{count:Number(commissions?.n||0),amount:Number(commissions?.amount||0),pairs:Number(commissions?.pairs||0),charged:Number(commissions?.charged||0)},pairs:Number(pairs?.n||0)};
}

// A cleaner's «Автопилот» months are withheld from the cleaner's payouts, oldest first; a payout smaller than a
// month takes what it can and the rest comes from the next one.
async function withholdPlan(db:D1Database,cleaner:string,amount:number){
 const owed=await rows(db,"SELECT id,amount,withheld FROM autopilot_charges WHERE user_id=? AND role='cleaner' AND mode='charged' AND settled_at IS NULL ORDER BY created_at,id",cleaner);
 const parts:{id:string;take:number;withheld:number;done:boolean}[]=[];let total=0;
 for(const c of owed){const left=Number(c.amount)-Number(c.withheld),take=Math.min(left,amount-total);if(take<=0)break;parts.push({id:c.id,take,withheld:Number(c.withheld),done:take===left});total+=take;}
 return {parts,total};
}
export async function markCleanerPayout(service:RentalService,body:Row){
 if(body.confirmed!==true)throw new DomainError('Подтвердите, что деньги отправлены исполнителю.');
 const jobId=required(body.jobId,'Уборка',100),note=String(body.note||'').trim().slice(0,300),at=epoch();
 const h=await one(service.db,"SELECT h.*,p.title FROM cleaning_holds h JOIN properties p ON p.id=h.property_id WHERE h.job_id=? AND h.status='due'",jobId);
 if(!h)throw new DomainError('Выплата уже отмечена или ещё не положена.',409);
 const plan=await withholdPlan(service.db,h.cleaner_id,h.amount),net=h.amount-plan.total;
 // The administrator transferred the net amount shown on the sheet: refuse if the deduction changed since.
 if(Number(body.withhold||0)!==plan.total)throw new DomainError(`Удержание за автопилот изменилось: теперь ${money(plan.total)}, к выплате ${money(net)}. Обновите раздел и проверьте сумму перевода.`,409);
 const entry=uuid(),r=await service.db.batch([
  q(service.db,"UPDATE cleaning_holds SET status='paid',paid_at=?,paid_by=?,payout_note=? WHERE job_id=? AND status='due'",at,service.userId,note,jobId),
  q(service.db,"INSERT INTO finance_entries(id,owner_id,property_id,booking_id,job_id,kind,amount,currency,source,external_reference,note,actor_id,request_key,created_at) SELECT ?,owner_id,property_id,NULL,job_id,'job_payment',amount,'KZT','provider','',?,'system:cleaner-payout',?,? FROM cleaning_holds WHERE job_id=? AND status='paid' AND paid_at=? AND changes()>0",entry,'Выплата через сервис из резерва'+(note?': '+note:''),'hold-payout:'+jobId,at,jobId,at),
  q(service.db,"UPDATE cleaning_jobs SET settled_at=? WHERE id=? AND EXISTS(SELECT 1 FROM finance_entries WHERE id=?)",at,jobId,entry),
  // The service-paid row is the job's ledger entry: mark the job migrated so the legacy backfill does not add a second one.
  q(service.db,"INSERT OR IGNORE INTO finance_backfill_receipts SELECT ?,? WHERE EXISTS(SELECT 1 FROM finance_entries WHERE id=?)",'job:'+jobId,at,entry),
  q(service.db,"INSERT INTO audit_events SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM finance_entries WHERE id=?)",uuid(),service.userId,jobId,JSON.stringify({action:'cleaning.payout_marked',amount:h.amount}),at,entry),
  q(service.db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM finance_entries WHERE id=?)",uuid(),h.cleaner_id,`Сервис отправил вам ${money(net)} за уборку «${h.title}»`+(plan.total?`: ${money(h.amount)} минус ${money(plan.total)} за автопилот.`:'.'),'cleaner:payout:'+jobId,at,entry),
  q(service.db,"INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM finance_entries WHERE id=?)",uuid(),h.owner_id,`Исполнитель получил ${money(h.amount)} за уборку «${h.title}» из резерва на вашем балансе. Рассчитываться отдельно не нужно.`,'owner:payout:'+jobId,at,entry),
  ...plan.parts.map(c=>q(service.db,'UPDATE autopilot_charges SET withheld=withheld+?,settled_at=?,settled_job=? WHERE id=? AND settled_at IS NULL AND withheld=? AND EXISTS(SELECT 1 FROM finance_entries WHERE id=?)',c.take,c.done?at:null,jobId,c.id,c.withheld,entry))
 ]);
 if(!r[0].meta.changes)throw new DomainError('Выплата уже отмечена.',409);
 return {message:`Выплата ${money(net)} отмечена`+(plan.total?` (удержано ${money(plan.total)} за автопилот)`:'')+'. Исполнитель получил уведомление.'};
}
