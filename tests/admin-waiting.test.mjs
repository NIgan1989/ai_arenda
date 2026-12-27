import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
const {adminWaiting,adminSignals,adminSignalDone}=await load('admin-waiting');
const {manageNativePush,nativeMessage}=await load('native-push');
// «Показать в админке, что ждёт действия» (2026-11-28): the numbers before the code, the signals, the push.
const config={ACCESS_ENCRYPTION_KEY:'test-encryption-key-'.repeat(3)};
const notice=(f,user,dedupe,body,at=now())=>f.db.raw.prepare('INSERT INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)').run(crypto.randomUUID(),user,body,dedupe,at);

test('the autopilot signals of the administrator are counted until «Понятно», the others are not signals',async()=>{
 const f=await fixture();try{
  const db=f.db;
  notice(f,'owner','admin:silence-checkin:b1:owner','Гость оплатил и больше получаса ждёт заселения.');
  notice(f,'owner','admin:overdue-job:j1:9:owner','Уборка просрочена больше чем на 2 часа.');
  notice(f,'owner','admin:review:r1:owner','Новая заявка на проверку.');
  notice(f,'owner','admin:factor-ok:owner:1','Вход подтверждён.');
  notice(f,'owner','admin:silence-pay:j0:owner','Старый сигнал.',now()-5*86400);
  notice(f,'guest','admin:silence-checkin:b2:guest','Чужой сигнал.');
  notice(f,'owner','owner:event:x','Не для администратора.');
  let w=await adminWaiting(db,'owner');assert.equal(w.signals,2);assert.equal(w.total,w.work+w.charges+2);
  const list=await adminSignals(db,'owner');assert.deepEqual(list.map(s=>s.kind).sort(),['overdue-job','silence-checkin']);
  await assert.rejects(adminSignalDone(db,'guest',{id:list[0].id}),e=>e.status===404);
  await adminSignalDone(db,'owner',{id:list[0].id});
  w=await adminWaiting(db,'owner');assert.equal(w.signals,1);
  await adminSignalDone(db,'owner',{all:true});
  assert.equal((await adminWaiting(db,'owner')).signals,0);
  assert.equal((await adminWaiting(db,'guest')).signals,1);
 }finally{f.db.close();}
});

test('a charge the bank never answered waits for the administrator; a fresh one does not yet',async()=>{
 const f=await fixture();try{
  const cols=f.db.raw.prepare("SELECT name FROM pragma_table_info('card_charges') WHERE \"notnull\"=1 AND dflt_value IS NULL").all().map(r=>r.name);
  const row=(id,status,at,user)=>{const v={id,user_id:user,amount:1000,status,created_at:at,reason:'week',card_mask:'**** 1111'};const keys=[...new Set([...cols,...Object.keys(v)])];f.db.raw.prepare(`INSERT INTO card_charges(${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...keys.map(k=>v[k]??(k.endsWith('_at')?now():k+id)));};
  row('c1','unknown',now(),'owner');row('c2','started',now(),'guest');row('c3','started',now()-3600,'cleaner');
  assert.equal((await adminWaiting(f.db,'owner')).charges,2);
  // Queue Q-583: the charge is counted once, by its own line, not again as a signal.
  notice(f,'owner','admin:charge-unknown:c1:owner','Банк не ответил на списание 1 000 ₸.');
  const w=await adminWaiting(f.db,'owner');assert.equal(w.charges,2);assert.equal(w.signals,0);
  // Queue Q-584: a declined charge followed by a successful one of the same person leaves the list.
  const {cardChargesAdmin}=await load('service-dues');
  row('c4','failed',now()-600,'guest');row('c5','failed',now()-600,'cleaner');row('c6','succeeded',now()-60,'guest');
  const open=(await cardChargesAdmin(f.db)).open.map(c=>c.id);
  assert.ok(open.includes('c5'));assert.ok(!open.includes('c4'));
 }finally{f.db.close();}
});

test('a notice of the administrator goes to the phone once per app and opens «Управление сервисом»',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare('INSERT OR IGNORE INTO auth_accounts(id,phone,name,password_hash,recovery_hash,created_at) VALUES (?,?,?,?,?,?)').run('owner','+77770000002','owner','test-only','test-only',now());
  f.db.raw.prepare('INSERT INTO auth_mobile_sessions VALUES (?,?,1,?)').run('ownerm','owner',now()+3600);
  f.db.raw.prepare("UPDATE profiles SET roles='[\"owner\",\"cleaner\"]' WHERE id='owner'").run();
  const token='ExponentPushToken['+'a'.repeat(22)+']';
  await manageNativePush(f.owner,'owner',{action:'register',token,platform:'ios'},config,'ownerm');
  await manageNativePush(f.owner,'cleaner',{action:'register',token,platform:'ios'},config,'ownerm').catch(()=>undefined);
  notice(f,'owner','admin:silence-checkin:b1:owner','Гость ждёт заселения.');
  notice(f,'owner','admin:digest:2026-11-28:owner','Сводка дня.');
  const sent=f.db.raw.prepare('SELECT COUNT(*) n FROM native_push_deliveries').get().n;assert.equal(sent,1);
  const m=nativeMessage({dedupe:'admin:silence-checkin:b1:owner',body:'Гость ждёт заселения.',role:'owner',notification_id:'n1'},token,null,false);
  assert.equal(m.title,'AiQonaq · Управление сервисом');assert.equal(m.body,'Гость ждёт заселения.');assert.deepEqual(m.data,{url:'/admin',role:'owner',admin:true,notice:'n1'});
 }finally{f.db.close();}
});

// «Помечать „Тест“ и без пуша» (2026-12-14, 0123_admin_test_signals.sql): a signal about a booking, a cleaning, a place, a request
// or a participant of the test world is marked, goes neither to Telegram nor to the phone and is not in «Ждут вас».
test('a signal about the test world is marked «Тест», sent nowhere and listed apart',async()=>{
 const f=await fixture();try{
  const db=f.db,raw=db.raw;
  raw.prepare("INSERT INTO delivery_channels(user_id,role,channel,address,enabled,verified_at,updated_at) SELECT 'cleaner','cleaner','telegram','1',1,1,1 WHERE NOT EXISTS(SELECT 1 FROM delivery_channels WHERE user_id='cleaner' AND channel='telegram')").run();
  raw.prepare("UPDATE profiles SET synthetic=1 WHERE id IN ('guest','owner')").run();
  notice(f,'cleaner','admin:stay-checkout:'+f.booking+':1:cleaner','Гость не выехал.');
  notice(f,'cleaner','admin:overdue-job:'+f.job.id+':1:cleaner','Уборка просрочена.');
  notice(f,'cleaner','admin:identity:guest:doc1:cleaner','Удостоверение на проверку.');
  raw.prepare("UPDATE profiles SET synthetic=0 WHERE id IN ('guest','owner')").run();
  notice(f,'cleaner','admin:silence-checkout:'+f.booking+':cleaner','Выезд не подтверждён.');
  const bodies=raw.prepare("SELECT dedupe,body FROM notifications WHERE user_id='cleaner' AND dedupe LIKE 'admin:%' ORDER BY dedupe").all();
  assert.deepEqual(bodies.map(r=>r.body.startsWith('Тест · ')),[true,true,false,true]);// identity, overdue-job, silence-checkout (real), stay-checkout
  const sent=raw.prepare("SELECT n.dedupe FROM delivery_outbox o JOIN notifications n ON n.id=o.notification_id WHERE o.user_id='cleaner' AND n.dedupe LIKE 'admin:%'").all().map(r=>r.dedupe);
  assert.deepEqual(sent,['admin:silence-checkout:'+f.booking+':cleaner']);
  const w=await adminWaiting(db,'cleaner');assert.equal(w.signals,1);
  const test=await adminSignals(db,'cleaner',undefined,true);assert.deepEqual(test.map(s=>s.kind).sort(),['overdue-job','stay-checkout']);
  await adminSignalDone(db,'cleaner',{all:true,test:true});
  assert.equal((await adminSignals(db,'cleaner',undefined,true)).length,0);assert.equal((await adminWaiting(db,'cleaner')).signals,1);
 }finally{f.db.close();}
});

test('Q-824/825: a signal opens its booking with the people, closes itself after the step and urgent ones stay after «Убрать все»',async()=>{
 const f=await fixture();try{
  const {adminSignalCase}=await load('admin-waiting');
  notice(f,'owner','admin:photo-twins:'+f.property+':x:owner','Фото повторяют другие объекты.',now()-10);
  notice(f,'owner','admin:silence-checkin:'+f.booking+':owner','Гость оплатил и ждёт заселения.',now()-600);
  notice(f,'owner','admin:overdue-job:'+f.job.id+':9:owner','Уборка просрочена.',now()-5);
  // The most urgent first, though it is the oldest; the repeated photos last.
  let list=await adminSignals(f.db,'owner');
  assert.deepEqual(list.map(s=>s.kind),['silence-checkin','overdue-job','photo-twins']);
  assert.equal(list[0].urgent,true);assert.equal(list[0].entity,'booking');assert.equal(list[0].subject,f.booking);
  const c=await adminSignalCase(f.db,'owner',list[0].id);
  assert.equal(c.place.title,'Test apartment');
  assert.deepEqual(c.people.map(p=>p.role),['owner','guest']);assert.equal(c.people[1].name,'Guest');
  assert.ok(f.db.raw.prepare("SELECT 1 FROM audit_events WHERE entity_id LIKE 'admin-signal:%'").get());
  await assert.rejects(adminSignalCase(f.db,'guest',list[0].id),e=>e.status===404);
  // «Убрать все» keeps the guest at the door.
  await adminSignalDone(f.db,'owner',{all:true});
  list=await adminSignals(f.db,'owner');assert.deepEqual(list.map(s=>s.kind),['silence-checkin']);
  // The guest is let in: the signal leaves by itself.
  f.db.raw.prepare('UPDATE booking_terms SET actual_checkin=? WHERE booking_id=?').run(now(),f.booking);
  assert.equal((await adminSignals(f.db,'owner')).length,0);
  assert.equal((await adminWaiting(f.db,'owner')).signals,0);
 }finally{f.db.close();}
});

test('Codex PR #420: 300 newer finished signals do not hide an older open one',async()=>{
 const f=await fixture();try{
  notice(f,'owner','admin:silence-checkin:'+f.booking+':owner','Гость ждёт заселения.',now()-3600);
  // 310 newer report signals about a cleaning that is not «submitted» any more: each is closed by its step.
  for(let i=0;i<310;i++)notice(f,'owner','admin:silence-report:'+f.job.id+':'+i+':owner','Отчёт ждёт владельца.',now()-60);
  assert.notEqual(f.db.raw.prepare('SELECT status FROM cleaning_jobs WHERE id=?').get(f.job.id).status,'submitted');
  const list=await adminSignals(f.db,'owner');
  assert.deepEqual(list.map(s=>s.kind),['silence-checkin']);
  assert.equal((await adminWaiting(f.db,'owner')).signals,1);
 }finally{f.db.close();}
});
