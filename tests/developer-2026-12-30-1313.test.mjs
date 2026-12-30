import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now} from './helpers/platform.mjs';
// Очередь 30.12, запуск разработчика 13:13: Q-913, Q-924…Q-937 (кроме Q-923).
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const booking=f=>f.db.raw.prepare('SELECT * FROM bookings WHERE id=?').get(f.booking);

test('Q-924: a finished stay whose deposit is still with the owner says «Ждём депозит» before «оцените»',async()=>{
 const {guestMoneyWaits,guestDepositAwaited,guestTrips}=await load('guest-trips'),t=now();
 const done={id:'b',guest_id:'g',title:'Дом',status:'completed',start:t-2*86400,end:t-86400,amount:20000,terms:{actual_checkout:t-86400,deposit:5000,deposit_status:'owner_verified',deposit_balance:5000}};
 assert.equal(guestMoneyWaits(done),5000);assert.equal(guestDepositAwaited(done),true);
 assert.match(guestTrips({user:{id:'g'},bookings:[done]},t)[0].status,/^Ждём депозит 5\s000 ₸$/);
 const back={...done,terms:{...done.terms,deposit_returned_at:t,deposit_balance:0}};
 assert.equal(guestMoneyWaits(back),0);assert.equal(guestDepositAwaited(back),false);
 assert.match(src('mobile/src/MapHome.tsx'),/tripRefund=tripOne&&\(!tripOneThread\|\|tripOneThread\.finished\)/);
});

test('Q-925: a notice about the deposit or a refund is the head of its folded deal',()=>{
 assert.match(src('mobile/src/Notices.tsx'),/\^guest:\(silence-\(deposit\|refund\)\|refund-hold\|owner-hold\)/);
});

test('Q-927: the administrator is called after three working days, the notices say the same term',async()=>{
 const {moneyHandoverAt}=await load('owner-silence');
 // Friday 2027-01-01 10:00 Almaty → Wednesday 2027-01-06 10:00.
 const fri=Date.UTC(2027,0,1,5)/1000;assert.equal(moneyHandoverAt(fri),fri+5*86400);
 const tue=Date.UTC(2027,0,5,5)/1000;assert.equal(moneyHandoverAt(tue),tue+3*86400);
 const s=src('lib/owner-silence.ts');assert.match(s,/за 3 рабочих дня, подключится администратор/);assert.doesNotMatch(s,/за трое суток, подключится/);
});

test('Q-931, Q-928: «Жильё готово» closes a cleaning nobody took, checks the guest in and closes the administrator\'s signal',async()=>{
 const f=await fixture();try{
  const R=f.db.raw,t=now();
  await f.owner.bookingAction(f.booking,{action:'paid'});await f.owner.bookingAction(f.booking,{action:'deposit_received'});
  R.prepare('UPDATE bookings SET start=?,created_at=? WHERE id=?').run(t-120,t-7200,f.booking);
  R.prepare("UPDATE property_operations SET readiness='awaiting_cleaning' WHERE property_id=?").run(f.property);
  R.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,checklist,report,created_at) VALUES ('nobody',?,'owner',NULL,?,?,3000,'x','open','[]','',?)").run(f.property,t-3600,t-600,t-7200);
  await f.guest.bookingAction(f.booking,{action:'report_checkin'});
  R.prepare("INSERT INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES ('sig','other','Гость оплатил и больше получаса ждёт','admin:silence-checkin:'||?||':other',0,?)").run(f.booking,t-60);
  const r=await f.owner.readinessAction(f.property,{readiness:'ready',inspected:true});
  assert.match(r.message,/Уборка без исполнителя закрыта/);
  assert.equal(R.prepare("SELECT status FROM cleaning_jobs WHERE id='nobody'").get().status,'completed');
  assert.ok(R.prepare('SELECT actual_checkin FROM booking_terms WHERE booking_id=?').get(f.booking).actual_checkin);
  assert.ok(R.prepare("SELECT 1 x FROM admin_signal_done WHERE notification_id='sig'").get());
  assert.match(R.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'admin:silence-solved:%'").get().body,/^Решено: .* гость заселён в \d\d:\d\d/);
  assert.match(R.prepare("SELECT body FROM notifications WHERE user_id='guest' AND dedupe LIKE 'guest:silence-solved:%'").get().body,/Администратор сервиса больше не нужен/);
 }finally{f.db.close();}
});

test('Q-931: a cleaner at work still blocks «Жильё готово»',async()=>{
 const f=await fixture();try{
  const R=f.db.raw,t=now();
  R.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,assigned_to,checklist,report,created_at) VALUES ('busy',?,'owner',NULL,?,?,3000,'x','in_progress','cleaner','[]','',?)").run(f.property,t-3600,t+600,t-7200);
  await assert.rejects(f.owner.readinessAction(f.property,{readiness:'ready',inspected:true}),/Сначала завершите и примите/);
 }finally{f.db.close();}
});

test('Q-932: «Убрали сами, закрыть» checks in the guest who already said «я на месте»',()=>{
 assert.match(src('lib/service.ts'),/if\(r\[1\]\.meta\.changes\)\{await afterReady\(this\.db,j\.property_id\);await this\.arrivalsAfterReady\(j\.property_id\);\}/);
});

test('Q-933: a cleaning still looking for a cleaner with time to spare raises no alarm',async()=>{
 const {sweepUnreadyArrivals}=await load('unready-arrival');
 const f=await fixture();try{
  const R=f.db.raw;R.prepare("UPDATE cleaning_jobs SET status='cancelled' WHERE id=?").run(f.job.id);
  R.prepare("UPDATE property_operations SET readiness='awaiting_cleaning' WHERE property_id=?").run(f.property);
  const start=booking(f).start;
  R.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,checklist,report,created_at) VALUES ('search',?,'owner',NULL,?,?,3000,'x','open','[]','',?)").run(f.property,start-5400,start-3600,now());
  // 1,5 h ahead, a cleaning of 30 min starting in 30 min: in time.
  assert.equal((await sweepUnreadyArrivals(f.db,start-5400-60)).asked,0);
  // Its start passed with nobody, the arrival still an hour and a half away: still searching (Q-933 returned 30.12).
  assert.equal((await sweepUnreadyArrivals(f.db,start-5400+60)).asked,0);
  // Less than its length plus half an hour to the arrival: the owner decides.
  assert.equal((await sweepUnreadyArrivals(f.db,start-3500)).asked,1);
 }finally{f.db.close();}
});

test('Q-934: the guest who said «я на месте» is not asked to mark the arrival, the owner gets one line',()=>{
 const s=src('lib/administrator.ts');
 assert.match(s,/terms\.checkin_reported_at\)bookingTask\(b,'checkin',home\('Гость у двери'/);
 assert.match(s,/\['owner'\]\);\n  else if\(!terms\.actual_checkin&&!terms\.actual_checkout\)\{/);
});

test('Q-926: the expired proposal names who did not answer and what stands',()=>{
 const s=src('lib/administrator-runtime.ts');
 assert.match(s,/who\+' не ответил на '\+what/);assert.match(s,/'Выезд в '\+hhmm\(Number\(c\.end\)\)\+', как было\.'/);
 assert.match(src('mobile/src/BookingChanges.tsx'),/t\('Владелец ответит в течение 15 минут\. Деньги не списываются\.'\)/);
});

test('Q-929, Q-930: a booking\'s appeal does not reprint «Мои брони»; a low review fills «Есть проблема»',()=>{
 const app=src('mobile/App.tsx');
 assert.doesNotMatch(app,/after:kind==='job'\?\(role==='owner'\?'owner-jobs':'my-jobs'\):'bookings'/);
 assert.match(app,/raiseIssue\('booking',id,'guest','',undefined,text\)/);
 assert.match(src('mobile/src/StayReview.tsx'),/rating<=2\?DISLIKES:LIKES/);
});

test('Q-935, Q-937: no Kaspi after an accepted cleaning is the cleaner\'s step; «Ждёте владельца» says when',()=>{
 const m=src('mobile/src/MapHome.tsx');
 assert.match(m,/Укажите Kaspi · владелец ждёт, куда перевести \{v\}/);
 assert.match(m,/answeredWhen\?' · '\+answeredWhen/);
 assert.match(src('mobile/src/cleaner-map.ts'),/noKaspi&&Number\(job\.fee\)>0\?t\('Укажите Kaspi'\)/);
});

test('Q-936: «Выезд завтра к 11:55», never «Выезд к завтра 11:55»',async()=>{
 const {leaveBy}=await load('job-steps');
 const day=Date.UTC(2026,11,30,5)/1000;// 10:00 Almaty
 assert.equal(leaveBy({start:day+3*3600},day),'Выезд к 12:30');
 assert.equal(leaveBy({start:day+86400+2*3600+1800},day),'Выезд завтра к 12:00');
});

test('Codex PR #435: a stale readiness version closes no cleaning',async()=>{
 const f=await fixture();try{
  const R=f.db.raw,t=now();
  R.prepare("UPDATE property_operations SET readiness='awaiting_cleaning',version=10 WHERE property_id=?").run(f.property);
  R.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,checklist,report,created_at) VALUES ('nobody',?,'owner',NULL,?,?,3000,'x','open','[]','',?)").run(f.property,t-3600,t-600,t-7200);
  await assert.rejects(f.owner.readinessAction(f.property,{readiness:'ready',inspected:true,expectedVersion:9}),/Состояние уже изменилось/);
  assert.equal(R.prepare("SELECT status FROM cleaning_jobs WHERE id='nobody'").get().status,'open');
 }finally{f.db.close();}
});

test('Codex PR #435: the administrator planner reads the guest\'s «я на месте»',()=>{
 assert.match(src('lib/administrator-runtime.ts'),/t\.checkout_reported_at,t\.checkin_reported_at,t\.paid_amount/);
});
