import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now} from './helpers/platform.mjs';
// Очередь 30.12, запуск разработчика 17:13: Q-933 (вернуть), Q-939 (вернуть), Q-944…Q-953.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-933: a cleaning that starts at the checkout and looks for a cleaner is in time while the arrival is far',async()=>{
 const {sweepUnreadyArrivals}=await load('unready-arrival');
 const f=await fixture();try{
  const R=f.db.raw;R.prepare("UPDATE cleaning_jobs SET status='cancelled' WHERE id=?").run(f.job.id);
  R.prepare("UPDATE property_operations SET readiness='awaiting_cleaning' WHERE property_id=?").run(f.property);
  const start=R.prepare('SELECT start FROM bookings WHERE id=?').get(f.booking).start,out=start-6600;
  // The guest left 71 s ago, the cleaning 16:35–17:35 began at the checkout, the arrival is 1 h 50 min away.
  R.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,checklist,report,created_at) VALUES ('after',?,'owner',NULL,?,?,3000,'x','open','[]','',?)").run(f.property,out,out+3600,out);
  assert.equal((await sweepUnreadyArrivals(f.db,out+71)).asked,0);
  // Codex PR #437: a window that ended with nobody is no search any more, the owner decides.
  R.prepare("UPDATE cleaning_jobs SET start=?,end=? WHERE id='after'").run(out-3600,out-60);
  assert.equal((await sweepUnreadyArrivals(f.db,out+71)).asked,1);
 }finally{f.db.close();}
 assert.doesNotMatch(src('lib/unready-arrival.ts'),/cj\.start>\$\{at\}/);
 assert.doesNotMatch(src('mobile/src/MapHome.tsx'),/Number\(j\.start\)>clock&&Number\(j\.end\)<=Number\(unready!\.start\)/);
 assert.match(src('mobile/src/pin-deal.ts'),/tr\('Ищем исполнителя'\),tr\('исполнитель ещё не назначен'\),false/);
});

test('Q-939: «Назад / Далее» of step 2 are pinned under the form\'s own scroll',()=>{
 const q=src('mobile/src/PropertyQuick.tsx');
 assert.match(q,/<ScrollView nestedScrollEnabled[^>]*maxHeight:formHeight/);
 assert.match(q,/<\/ScrollView>\n   <View style=\{q\.pinned\}>/);
});

test('Q-944: a cancelled booking whose refund the guest confirmed is not asked «Вы заселились?»',()=>{
 assert.match(src('lib/service.ts'),/NOT EXISTS\(SELECT 1 FROM booking_terms rt WHERE rt\.booking_id=b\.id AND rt\.refund_confirmed_at IS NOT NULL\) THEN 1 ELSE 0 END stay_check/);
});

test('Q-945: a refusal or an expiry that came while the app was closed comes once on opening',async()=>{
 const {missedOutcome}=await load('notice-feed'),t=now();
 const list=[{id:'a',dedupe:'guest:booking-rejected:b1',read:0,created_at:t-600},{id:'b',dedupe:'guest:expired:b2',read:0,created_at:t-60},{id:'c',dedupe:'guest:expired:b3',read:1,created_at:t-30},{id:'d',dedupe:'guest:expired:b4',read:0,created_at:t-2*86400},{id:'e',dedupe:'guest:other:x',read:0,created_at:t}];
 assert.equal(missedOutcome(list,t).id,'b');
 assert.equal(missedOutcome([list[2],list[3],list[4]],t),null);
 assert.match(src('mobile/App.tsx'),/void missedOnOpen\(state,role\)\.then/);
});

test('Q-946: the sum of a request stands right of its title, not after a long date',()=>{
 const r=src('mobile/src/RecordCard.tsx');
 assert.match(r,/<Text style=\{r\.reqSum\}>\{money\(item\.amount\)\}<\/Text>/);
 assert.match(r,/<Text numberOfLines=\{1\} style=\{r\.rowWhen\}>\{bookingWhen\(item\)\}<\/Text>/);
});

test('Q-947, Q-948: the deposit swipe is main over «Ответить гостю»; the guest sees the owner\'s mark until checking it',()=>{
 const a=src('mobile/App.tsx');
 assert.match(a,/\['completed','cancelled','expired'\]\.includes\(b\.status\)&&b\.terms\?\.deposit_balance>0&&handed!=='ask'\?'side':'main'/);
 assert.match(a,/tr\('Депозит \{sum\}: владелец отметил возврат · проверьте'/);
 assert.match(a,/!owner&&!b\.terms\?\.refund_confirmed_at\?tr\('владелец отметил возврат'\)/);
});

test('Q-949: «Жильё готово» that checks in the guest at the door tells the guest and the owner',async()=>{
 const f=await fixture();try{
  const R=f.db.raw,t=now();
  await f.owner.bookingAction(f.booking,{action:'paid'});await f.owner.bookingAction(f.booking,{action:'deposit_received'});
  R.prepare('UPDATE bookings SET start=?,created_at=? WHERE id=?').run(t-120,t-7200,f.booking);
  R.prepare("UPDATE property_operations SET readiness='awaiting_cleaning' WHERE property_id=?").run(f.property);
  R.prepare("UPDATE cleaning_jobs SET status='cancelled' WHERE id=?").run(f.job.id);
  await f.guest.bookingAction(f.booking,{action:'report_checkin'});
  // Q-950: the owner hears that the guest waits at the door, not that the guest is in.
  assert.match(R.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'owner:checkin-reported:%'").get().body,/^Гость у двери .* ждёт готовности/);
  await f.owner.readinessAction(f.property,{readiness:'ready',inspected:true});
  assert.ok(R.prepare('SELECT actual_checkin FROM booking_terms WHERE booking_id=?').get(f.booking).actual_checkin);
  assert.match(R.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'guest:ready-checkin:%'").get().body,/готово, вы заселены\. Выезд в \d\d:\d\d/);
  assert.match(R.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'owner:ready-checkin:%'").get().body,/^Гость заселён в/);
 }finally{f.db.close();}
});

test('Q-950: the guest\'s pin says «Готовят к заезду» at a home awaiting its cleaning',async()=>{
 const {guestPin}=await load('guest-trips'),t=now();
 const b={id:'b',status:'confirmed',start:t+300,end:t+86400,payment_status:'owner_verified',readiness:'awaiting_cleaning',terms:{deposit_status:'owner_verified'}};
 assert.equal(guestPin(b,t).label,'Готовят к заезду');
 assert.equal(guestPin({...b,terms:{...b.terms,checkin_reported_at:t}},t).label,'Готовят к заезду');
 assert.notEqual(guestPin({...b,readiness:'ready'},t).label,'Готовят к заезду');
});

test('Q-951: the owner\'s own no-show mark is not a line of the AI\'s journal',async()=>{
 const {aiNoteOf}=await load('ai-move-marks');
 assert.equal(aiNoteOf('owner:no-show-marked:b1',now()),null);
 assert.equal(aiNoteOf('owner:stay-no-show:b1',now()).text,'ИИ отметил неявку и освободил жильё');
});

test('Q-952: a response under the owner\'s autopilot does not ask to look at the profile; the assignment reads it',()=>{
 const s=src('lib/service.ts');
 assert.match(s,/Исполнителя выберет автопилот, назначение придёт уведомлением\./);
 assert.match(s,/j\.owner_id,\('owner:application:'\+jobId\+':'\)\.length,'owner:application:'\+jobId\+':',auditId\)/);
});

test('Q-953: after a response under the owner\'s autopilot the job says the autopilot picks',()=>{
 assert.match(src('mobile/src/JobObject.tsx'),/Number\(job\?\.owner_auto\)\?t\('Отклик отправлен\. Исполнителя выберет автопилот владельца/);
 assert.match(src('lib/service.ts'),/pp\.auto_assign=1 AND j\.fee<=pp\.cleaning_budget AND \(pp\.mandate_until IS NULL OR pp\.mandate_until=0 OR pp\.mandate_until>/);
});
