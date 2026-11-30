import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
// «Начало оплаты» (2026-11-30): three days before the free days end and on the day they end, a notice to the owner
// and the performer (lib/autopilot-plans.ts sweepPaidStart); the app shows the same sheet (mobile/src/PaidStart.tsx).
const {sweepPlans}=await load('autopilot-plans');
const DAY=86400;
const notes=(f,user)=>f.db.raw.prepare("SELECT body,dedupe FROM notifications WHERE user_id=? AND (dedupe LIKE 'owner:paid-%' OR dedupe LIKE 'cleaner:paid-%') ORDER BY created_at,rowid").all(user);

test('the owner is told three days before the free days end and once more on the day; nothing while billing is off',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  const first=R.prepare("SELECT MIN(created_at) n FROM properties WHERE owner_id='owner'").get().n,end=first+14*DAY;
  R.prepare("UPDATE platform_billing SET enabled=0,starts_at=0,free_days=14 WHERE id='global'").run();
  await sweepPlans(f.db,end-2*DAY);assert.equal(notes(f,'owner').length,0);
  R.prepare("UPDATE platform_billing SET enabled=1 WHERE id='global'").run();
  await sweepPlans(f.db,end-5*DAY);assert.equal(notes(f,'owner').length,0);
  await sweepPlans(f.db,end-2*DAY);await sweepPlans(f.db,end-DAY);
  let list=notes(f,'owner');assert.equal(list.length,1);
  assert.match(list[0].dedupe,/^owner:paid-soon:owner:/);
  assert.match(list[0].body,/^Бесплатный период заканчивается .*4% с заселения гостя, не больше 15.000 ₸\. Привяжите карту/);
  await sweepPlans(f.db,end+3600);list=notes(f,'owner');assert.equal(list.length,2);
  assert.match(list[1].body,/^Бесплатный период закончился\. С /);
  // A week later nothing more.
  await sweepPlans(f.db,end+7*DAY);assert.equal(notes(f,'owner').length,2);
 }finally{f.db.close();}
});

test('the performer is told from the first charged cleaning, and a linked card changes the last line',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  R.prepare("UPDATE platform_billing SET plan_charge=1,free_days=14 WHERE id='global'").run();
  R.prepare("UPDATE cleaning_jobs SET fee=4000,status='submitted',assigned_to='cleaner' WHERE id=?").run(f.job.id);
  R.prepare("UPDATE cleaning_jobs SET status='completed' WHERE id=?").run(f.job.id);
  const first=R.prepare("SELECT MIN(created_at) n FROM service_fees WHERE user_id='cleaner' AND kind='cleaning'").get().n;
  R.prepare("INSERT INTO service_billing(user_id,card_mask,card_test,version,updated_at) VALUES ('cleaner','•• 4242',1,1,?)").run(now());
  await sweepPlans(f.db,first+12*DAY);
  const list=notes(f,'cleaner');assert.equal(list.length,1);
  assert.match(list[0].body,/5% с уборки через приложение\. Списание раз в неделю, по понедельникам, с привязанной карты\./);
 }finally{f.db.close();}
});

test('after invite days the owner is told the day the fee really starts, and the notice goes to Telegram and push',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  const first=R.prepare("SELECT MIN(created_at) n FROM properties WHERE owner_id='owner'").get().n,end=first+44*DAY;
  R.prepare("UPDATE platform_billing SET enabled=1,starts_at=0,free_days=14 WHERE id='global'").run();
  R.prepare("INSERT INTO invite_bonuses(user_id,role,source_id,code,days,starts_at,created_at) VALUES ('owner','owner','other','CODE',30,?,?)").run(first+14*DAY,first);
  R.prepare("INSERT INTO delivery_channels(user_id,role,channel,address,enabled,verified_at,updated_at) VALUES ('owner','owner','telegram','1',1,?,?)").run(first,first);
  await sweepPlans(f.db,first+14*DAY+3600);assert.equal(notes(f,'owner').length,0);
  await sweepPlans(f.db,end+3600);
  const list=notes(f,'owner');assert.equal(list.length,1);assert.match(list[0].dedupe,new RegExp('^owner:paid-start:owner:'+end+'$'));
  assert.ok(R.prepare("SELECT 1 FROM delivery_outbox o JOIN notifications n ON n.id=o.notification_id WHERE n.dedupe=?").get(list[0].dedupe));
 }finally{f.db.close();}
});
