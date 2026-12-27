import {DomainError} from './domain';
import {one,rows,q,epoch,type Row} from './operation-core';
import {IDENTITY_WAITING} from './identity-docs';

// «Ждут вас» of the platform administrator (thread «Показать в админке, что ждёт действия», 2026-11-28).
// The same numbers as the lists of «Управление сервисом»: a review the AI left to the administrator, an ID to look at, an urgent or
// overdue appeal, an open complaint, a card charge the bank never answered, and the autopilot's signals («гость ждёт
// заселения», «уборка просрочена»…) that so far went only to Telegram. The count is shown before the Telegram code
// (only the numbers, no names); the signals themselves are read after it, and «Понятно» takes one off the list.
export const SIGNAL_DAYS=3;
// Notices of the administrator that are not signals: reviews, appeals and complaints have their own lists,
// the morning digest and the sign-in notices of the administrator's own account ask nothing.
const NOT_SIGNALS=['review','identity','issue','issue-urgent','issue-overdue','objection','digest','factor-ok','factor-failed','charge-unknown'];
const notSignal=NOT_SIGNALS.map(()=>"n.dedupe NOT LIKE ?").join(' AND ');
const notArgs=NOT_SIGNALS.map(k=>'admin:'+k+':%');
// A signal about the test world (0123_admin_test_signals.sql) starts with «Тест · »: it came with no push and is not in «Ждут вас»,
// it has its own folded list under it.
export const TEST_MARK='Тест · ';
const signalBase=`n.user_id=? AND n.dedupe LIKE 'admin:%' AND n.created_at>? AND ${notSignal} AND NOT EXISTS(SELECT 1 FROM admin_signal_done d WHERE d.user_id=n.user_id AND d.notification_id=n.id)`;
const signalWhere=signalBase+` AND n.body NOT LIKE '${TEST_MARK}%'`,testWhere=signalBase+` AND n.body LIKE '${TEST_MARK}%'`;
const signalArgs=(userId:string,now:number)=>[userId,now-SIGNAL_DAYS*86400,...notArgs];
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
  one(db,`SELECT COUNT(*) count FROM notifications n WHERE ${signalWhere}`,...signalArgs(userId,now)),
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

// The signals themselves, newest first: the notice's own words and its kind (silence-checkin, overdue-job…).
export async function adminSignals(db:D1Database,userId:string,now=epoch(),test=false){
 const list=await rows(db,`SELECT n.id,n.body,n.dedupe,n.created_at FROM notifications n WHERE ${test?testWhere:signalWhere} ORDER BY n.created_at DESC LIMIT 30`,...signalArgs(userId,now));
 return list.map((n:Row)=>({id:n.id,body:String(n.body||''),kind:String(n.dedupe).split(':')[1]||'',created_at:n.created_at}));
}
// «Понятно»: one signal, or all of them at once. Only the administrator's own notices.
export async function adminSignalDone(db:D1Database,userId:string,body:Row){
 const at=epoch();
 if(body.all===true){
  await q(db,`INSERT OR IGNORE INTO admin_signal_done(user_id,notification_id,done_at) SELECT n.user_id,n.id,? FROM notifications n WHERE ${body.test===true?testWhere:signalWhere}`,at,...signalArgs(userId,at)).run();
  return {message:'Сигналы убраны.'};
 }
 const id=String(body.id||'');if(!/^[A-Za-z0-9-]{1,80}$/.test(id))throw new DomainError('Сигнал не найден.',404);
 const found=await one(db,"SELECT id FROM notifications WHERE id=? AND user_id=? AND dedupe LIKE 'admin:%'",id,userId);
 if(!found)throw new DomainError('Сигнал не найден.',404);
 await q(db,'INSERT OR IGNORE INTO admin_signal_done(user_id,notification_id,done_at) VALUES (?,?,?)',userId,id,at).run();
 return {message:'Понятно.'};
}
