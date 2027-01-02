import {DomainError} from './domain';
import {one,rows,q,epoch,audit,type Row} from './operation-core';
import {IDENTITY_WAITING} from './identity-docs';

// «Ждут вас» of the platform administrator (thread «Показать в админке, что ждёт действия», 2026-11-28).
// The same numbers as the lists of «Управление сервисом»: a review the AI left to the administrator, an ID to look at, an urgent or
// overdue appeal, an open complaint, a card charge the bank never answered, and the autopilot's signals («гость ждёт
// заселения», «уборка просрочена»…) that so far went only to Telegram. The count is shown before the Telegram code
// (only the numbers, no names); the signals themselves are read after it, and «Понятно» takes one off the list.
export const SIGNAL_DAYS=3;
// Notices of the administrator that are not signals: reviews, appeals and complaints have their own lists,
// the morning digest and the sign-in notices of the administrator's own account ask nothing.
const NOT_SIGNALS=['review','identity','issue','issue-urgent','issue-overdue','objection','digest','factor-ok','factor-failed','charge-unknown','silence-solved'];
const notSignal=NOT_SIGNALS.map(()=>"n.dedupe NOT LIKE ?").join(' AND ');
const notArgs=NOT_SIGNALS.map(k=>'admin:'+k+':%');
// A signal about the test world (0123_admin_test_signals.sql) starts with «Тест · »: it came with no push and is not in «Ждут вас»,
// it has its own folded list under it.
export const TEST_MARK='Тест · ';
const signalBase=`n.user_id=? AND n.dedupe LIKE 'admin:%' AND n.created_at>? AND ${notSignal} AND NOT EXISTS(SELECT 1 FROM admin_signal_done d WHERE d.user_id=n.user_id AND d.notification_id=n.id)`;
const signalWhere=signalBase+` AND n.body NOT LIKE '${TEST_MARK}%'`,testWhere=signalBase+` AND n.body LIKE '${TEST_MARK}%'`;
const signalArgs=(userId:string,now:number)=>[userId,now-SIGNAL_DAYS*86400,...notArgs];
// Q-825: people waiting right now go first (a guest at the door, a guest who paid and waits, a guest who did not leave
// before the next one); money after them; the rest after that, the repeated photos last. «Убрать все» leaves the urgent
// ones: each is closed by its own «Понятно» or by itself when the step is done.
export const URGENT_SIGNALS=['door-wait','silence-checkin','silence-transfer','stay-checkout-next','stay-checkout','silence-checkout'];
const MONEY_SIGNALS=['silence-pay','silence-deposit','silence-refund','refund-hold','charge-held','charge-limit'];
const rank=(kind:string)=>URGENT_SIGNALS.includes(kind)?0:MONEY_SIGNALS.includes(kind)?1:kind==='photo-twins'?3:2;
// Q-1042: «Убрать все» also leaves the money a person still waits for; each leaves by itself once it is marked.
const KEPT_SIGNALS=[...URGENT_SIGNALS,'silence-pay','silence-deposit','silence-refund','refund-hold'];
const notUrgent=KEPT_SIGNALS.map(()=>'n.dedupe NOT LIKE ?').join(' AND ');
// Q-824: what a signal is about, read from its dedupe «admin:<kind>:<id>:…»: a booking, a cleaning or a place.
const BOOKING_SIGNALS=['silence-checkin','silence-transfer','silence-checkout','silence-deposit','silence-refund','refund-hold','stay-checkout','stay-checkout-next'];
const JOB_SIGNALS=['silence-report','silence-pay','overdue-job','door-wait'];
export function signalSubject(dedupe:string){
 const [,kind='',id='']=String(dedupe).split(':');
 const entity=BOOKING_SIGNALS.includes(kind)?'booking':JOB_SIGNALS.includes(kind)?'job':kind==='photo-twins'?'property':'';
 return {kind,entity,id:entity?id:''};
}
// Q-825 (1): a signal whose step is done leaves the list by itself: the guest was let in, the owner checked the money,
// the guest left, the cleaning started or its report came. Q-1042: the money ones too, once the owner marks the deposit,
// the refund or the cleaner's pay; the bank ones (charge-*) still wait for «Понятно».
const REFUND_DONE="b.status NOT IN ('cancelled','expired') OR t.refund_recorded_at IS NOT NULL OR COALESCE(t.paid_amount,0)<=0";
const BOOKING_DONE:Row={
 'silence-deposit':"COALESCE(t.deposit_status,'')<>'owner_verified' OR t.deposit_returned_at IS NOT NULL",
 'silence-refund':REFUND_DONE,
 'refund-hold':REFUND_DONE,
 'silence-checkin':"b.status<>'confirmed' OR t.actual_checkin IS NOT NULL",
 'silence-transfer':"b.status<>'confirmed' OR t.actual_checkin IS NOT NULL OR (b.payment_status='owner_verified' AND COALESCE(t.deposit_status,'')<>'pending')",
 'silence-checkout':"b.status<>'confirmed' OR t.actual_checkout IS NOT NULL",
 'stay-checkout':"b.status<>'confirmed' OR t.actual_checkout IS NOT NULL OR t.checkout_reported_at IS NOT NULL",
 'stay-checkout-next':"b.status<>'confirmed' OR t.actual_checkout IS NOT NULL OR t.checkout_reported_at IS NOT NULL",
};
const JOB_DONE:Row={
 'door-wait':"j.status NOT IN ('open','assigned') OR j.started_at IS NOT NULL OR j.arrived_at IS NULL",
 'overdue-job':"j.status NOT IN ('open','assigned','in_progress')",
 'silence-report':"j.status<>'submitted'",
 'silence-pay':"j.settled_at IS NOT NULL OR j.payment_received_at IS NOT NULL OR j.fee-COALESCE((SELECT SUM(f.amount) FROM finance_entries f WHERE f.job_id=j.id AND f.kind='job_payment'),0)<=0",
};
async function doneSubjects(db:D1Database,list:Row[]){
 const done=new Set<string>();
 const ask=async(table:'booking'|'job',kinds:Row)=>{
  for(const [kind,cond] of Object.entries(kinds)){
   const all=[...new Set(list.map(n=>signalSubject(n.dedupe)).filter(x=>x.kind===kind&&x.id).map(x=>x.id))];
   for(let i=0;i<all.length;i+=90){const ids=all.slice(i,i+90);
   const marks=ids.map(()=>'?').join(',');
   const found=table==='booking'
    ?await rows(db,`SELECT b.id FROM bookings b LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.id IN (${marks}) AND (${cond})`,...ids)
    :await rows(db,`SELECT j.id FROM cleaning_jobs j WHERE j.id IN (${marks}) AND (${cond})`,...ids);
   for(const r of found)done.add(kind+':'+r.id);
   }
  }
 };
 await ask('booking',BOOKING_DONE);await ask('job',JOB_DONE);
 return done;
}
// The open signals of an administrator: the step not done yet, the most urgent first, then the newest.
// Codex PR #420: the resolution is checked page by page over the whole window, so newer finished signals never push an
// older open one out of the list or the count.
async function openSignals(db:D1Database,userId:string,now:number,test:boolean){
 const open:Row[]=[],PAGE=200;
 for(let page=0;page<25;page++){
  const list=await rows(db,`SELECT n.id,n.body,n.dedupe,n.created_at FROM notifications n WHERE ${test?testWhere:signalWhere} ORDER BY n.created_at DESC,n.id LIMIT ${PAGE} OFFSET ${page*PAGE}`,...signalArgs(userId,now));
  const done=await doneSubjects(db,list);
  open.push(...list.filter(n=>{const s=signalSubject(n.dedupe);return !(s.id&&done.has(s.kind+':'+s.id));}));
  if(list.length<PAGE)break;
 }
 return open
  .sort((x,y)=>rank(signalSubject(x.dedupe).kind)-rank(signalSubject(y.dedupe).kind)||Number(y.created_at)-Number(x.created_at));
}
// A charge is «started» for the few seconds the bank needs; one older than 15 minutes waits for the administrator.
export const STUCK_CHARGE=900;

export async function adminWaiting(db:D1Database,userId:string,now=epoch()){
 const [reviews,issues,reports,charges,signals,ids]=await Promise.all([
  // Test participants (lib/synthetic.ts) are not counted: they have their own tab and one swipe for all of them.
  // Their appeals and complaints neither (Q-433): «Ждут вас» is what real people wait for.
  one(db,"SELECT COUNT(*) count FROM participant_reviews WHERE status='pending' AND (ai_verdict<>'fix' OR (SELECT ai_review FROM pilot_policy WHERE id='global')=0) AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=participant_reviews.user_id AND u.synthetic=1)"),
  one(db,"SELECT COUNT(*) count FROM operator_tickets t JOIN administrator_issues i ON i.id=t.issue_id WHERE t.status<>'resolved' AND i.status<>'resolved' AND (t.priority='urgent' OR t.deadline<=? OR t.assigned_to=?) AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=i.opened_by AND u.synthetic=1)",now,userId),
  one(db,"SELECT (SELECT COUNT(*) FROM content_reports WHERE status<>'resolved' AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=content_reports.user_id AND u.synthetic=1))+(SELECT COUNT(*) FROM reliability_objections WHERE status='open') count"),
  one(db,"SELECT COUNT(*) count FROM card_charges WHERE status='unknown' OR (status='started' AND created_at<?)",now-STUCK_CHARGE),
  openSignals(db,userId,now,false).then(list=>({count:list.length})),
  // An ID waiting for a look (lib/identity-docs.ts): before 2026-12-01 nothing lit up when one came.
  one(db,IDENTITY_WAITING),
 ]);
 const n={reviews:Number(reviews?.count)||0,ids:Number(ids?.count)||0,issues:Number(issues?.count)||0,reports:Number(reports?.count)||0,charges:Number(charges?.count)||0,signals:Number(signals?.count)||0};
 return {...n,work:n.reviews+n.ids+n.issues+n.reports,total:n.reviews+n.ids+n.issues+n.reports+n.charges+n.signals};
}

// D-054: for «Работа» of the app: since when the oldest thing of each list waits and what is inside, by the same rules
// as the counts above (test participants left out, the AI's «fix» left to the participant while the AI checks).
export async function adminWaitingAges(db:D1Database,userId:string,now=epoch()){
 const [reviews,ids,issues,reports]=await Promise.all([
  one(db,"SELECT MIN(created_at) since,SUM(CASE WHEN role='owner' THEN 1 ELSE 0 END) places FROM participant_reviews WHERE status='pending' AND (ai_verdict<>'fix' OR (SELECT ai_review FROM pilot_policy WHERE id='global')=0) AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=participant_reviews.user_id AND u.synthetic=1)"),
  one(db,"SELECT MIN(d.created_at) since FROM identity_docs d WHERE d.checked_at IS NULL AND NOT EXISTS(SELECT 1 FROM identity_docs c WHERE c.user_id=d.user_id AND c.checked_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=d.user_id AND u.synthetic=1)"),
  one(db,"SELECT MIN(t.deadline) deadline,SUM(CASE WHEN t.priority='urgent' THEN 1 ELSE 0 END) urgent,MIN(t.created_at) since FROM operator_tickets t JOIN administrator_issues i ON i.id=t.issue_id WHERE t.status<>'resolved' AND i.status<>'resolved' AND (t.priority='urgent' OR t.deadline<=? OR t.assigned_to=?) AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=i.opened_by AND u.synthetic=1)",now,userId),
  one(db,"SELECT MIN(x) since FROM (SELECT MIN(created_at) x FROM content_reports WHERE status<>'resolved' AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=content_reports.user_id AND u.synthetic=1) UNION ALL SELECT MIN(created_at) x FROM reliability_objections WHERE status='open')"),
 ]);
 const n=(v:unknown)=>Number(v)||0;
 return {reviewsSince:n(reviews?.since),places:n(reviews?.places),idsSince:n(ids?.since),issuesDeadline:n(issues?.deadline),issuesSince:n(issues?.since),urgent:n(issues?.urgent),reportsSince:n(reports?.since)};
}

// The signals themselves, the most urgent first: the notice's own words, its kind (silence-checkin, overdue-job…),
// whether it is urgent and what it is about (Q-824: a tap opens the booking or the cleaning with the people in it).
export async function adminSignals(db:D1Database,userId:string,now=epoch(),test=false){
 const list=(await openSignals(db,userId,now,test)).slice(0,60);
 return list.map((n:Row)=>{const s=signalSubject(n.dedupe);return {id:n.id,body:String(n.body||''),kind:s.kind,urgent:rank(s.kind)===0,entity:s.entity,subject:s.id,created_at:n.created_at};});
}
// Q-824: one signal opened by the administrator: the place, the time, the step and who is in it, each with a phone to call.
// The view is written to the journal like any look at a participant's contact.
export async function adminSignalCase(db:D1Database,userId:string,id:string){
 if(!/^[A-Za-z0-9-]{1,80}$/.test(id))throw new DomainError('Сигнал не найден.',404);
 const n=await one(db,"SELECT id,body,dedupe,created_at FROM notifications WHERE id=? AND user_id=? AND dedupe LIKE 'admin:%'",id,userId);
 if(!n)throw new DomainError('Сигнал не найден.',404);
 const s=signalSubject(n.dedupe);
 const person=(role:string,p:Row|null)=>p?.id?{role,id:p.id,name:String(p.name||''),contact:String(p.contact||''),synthetic:!!Number(p.synthetic)}:null;
 const who=(uid:unknown)=>uid?one(db,'SELECT id,name,contact,synthetic FROM profiles WHERE id=?',uid):Promise.resolve(null);
 let place:Row|null=null,booking:Row|null=null,job:Row|null=null,people:(Row|null)[]=[];
 if(s.entity==='booking'){
  booking=await one(db,"SELECT b.id,b.status,b.start,b.end,b.amount,b.payment_status,b.guest_id,b.property_id,t.checkin_reported_at,t.actual_checkin,t.checkout_reported_at,t.actual_checkout,t.paid_amount,t.refund_due,t.refund_recorded_at,t.deposit,t.deposit_status,t.deposit_kept,t.deposit_returned_at,COALESCE((SELECT SUM(f.amount) FROM finance_entries f WHERE f.booking_id=b.id AND f.kind='refund'),0) refunded,(SELECT SUM(f.amount) FROM finance_entries f WHERE f.booking_id=b.id AND f.kind='deposit') deposit_paid,COALESCE((SELECT SUM(f.amount) FROM finance_entries f WHERE f.booking_id=b.id AND f.kind='deposit_return'),0) deposit_back FROM bookings b LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=?",s.id);
  if(booking){place=await one(db,'SELECT id,title,city,address,owner_id FROM properties WHERE id=?',booking.property_id);people=[person('owner',await who(place?.owner_id)),person('guest',await who(booking.guest_id))];
   // Q-1043: what is owed and whether the owner's pause stands, so the card says the step, not «ждёт заселения».
   const paid=Number(booking.paid_amount)||0,refunded=Number(booking.refunded)||0;
   booking.refund_left=booking.refund_recorded_at||paid<=0?0:booking.refund_due==null?Math.max(0,paid):Math.max(0,Number(booking.refund_due)-refunded);
   booking.owner_hold=place?.owner_id?!!await one(db,"SELECT 1 x FROM account_restrictions WHERE user_id=? AND kind='hold'",place.owner_id):false;}
 }else if(s.entity==='job'){
  job=await one(db,"SELECT j.id,j.status,j.start,j.end,j.fee,j.assigned_to,j.property_id,j.owner_id,j.booking_id,j.arrived_at,j.started_at,j.submitted_at,j.settled_at,j.payment_received_at,COALESCE((SELECT SUM(f.amount) FROM finance_entries f WHERE f.job_id=j.id AND f.kind='job_payment'),0) paid FROM cleaning_jobs j WHERE j.id=?",s.id);
  if(job){
   place=await one(db,'SELECT id,title,city,address,owner_id FROM properties WHERE id=?',job.property_id);
   // Q-1046: the guest of the stay only where the guest is part of the step (door, overdue, report), not the owner's pay.
   const guest=job.booking_id&&['door-wait','overdue-job','silence-report'].includes(s.kind)?await one(db,'SELECT guest_id FROM bookings WHERE id=?',job.booking_id):null;
   people=[person('owner',await who(job.owner_id)),person('cleaner',await who(job.assigned_to)),person('guest',await who(guest?.guest_id))];
  }
 }else if(s.entity==='property'){
  place=await one(db,'SELECT id,title,city,address,owner_id FROM properties WHERE id=?',s.id);
  if(place)people=[person('owner',await who(place.owner_id))];
 }
 await audit(db,userId,'admin-signal:'+n.id,{action:'admin.signal_viewed',kind:s.kind,entity:s.entity,subject:s.id});
 const {guest_id:_g,...b}=booking||{};
 return {id:n.id,kind:s.kind,urgent:rank(s.kind)===0,body:String(n.body||''),created_at:n.created_at,entity:s.entity,place,booking:booking?b:null,job,people:people.filter(Boolean)};
}
// «Понятно»: one signal, or all of them at once. Only the administrator's own notices.
export async function adminSignalDone(db:D1Database,userId:string,body:Row){
 const at=epoch();
 if(body.all===true){
  // Q-825 (3): «Убрать все» leaves people waiting right now; «Понятно все» of one kind (the repeated photos) takes that kind.
  const kind=typeof body.kind==='string'&&/^[a-z-]{1,40}$/.test(body.kind)?body.kind:'';
  // The test world (no real person waits there) is cleared whole.
  const test=body.test===true,keep=!kind&&!test;
  const where=(test?testWhere:signalWhere)+(kind?' AND n.dedupe LIKE ?':keep?' AND '+notUrgent:'');
  await q(db,`INSERT OR IGNORE INTO admin_signal_done(user_id,notification_id,done_at) SELECT n.user_id,n.id,? FROM notifications n WHERE ${where}`,at,...signalArgs(userId,at),...(kind?['admin:'+kind+':%']:keep?KEPT_SIGNALS.map(k=>'admin:'+k+':%'):[])).run();
  return {message:keep?'Сигналы убраны. Срочные и денежные остались: они уйдут сами, когда шаг будет сделан.':'Сигналы убраны.'};
 }
 const id=String(body.id||'');if(!/^[A-Za-z0-9-]{1,80}$/.test(id))throw new DomainError('Сигнал не найден.',404);
 const found=await one(db,"SELECT id FROM notifications WHERE id=? AND user_id=? AND dedupe LIKE 'admin:%'",id,userId);
 if(!found)throw new DomainError('Сигнал не найден.',404);
 await q(db,'INSERT OR IGNORE INTO admin_signal_done(user_id,notification_id,done_at) VALUES (?,?,?)',userId,id,at).run();
 return {message:'Понятно.'};
}
