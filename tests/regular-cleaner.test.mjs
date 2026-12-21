import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
const {coordinateDispatch,decideOffer,saveWorkerDispatch}=await load('dispatch');
const {migrateFinanceEntity}=await load('finance');
const {regularState,pinRegular,unpinRegular,cleanerRegulars,markCleanerPayout,ownerAvailable,pairTermsText}=await load('regular-cleaner');
const topUp=(f,amount)=>f.db.raw.prepare("INSERT INTO owner_balance_entries(id,owner_id,kind,amount,note,actor_id,request_key,created_at) VALUES (?,?,?,?,?,?,?,?)").run('e'+amount+Math.random(),'owner','topup',amount,'Kaspi','admin','k'+Math.random(),now());
async function finish(f){
 f.db.raw.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(now()-600,now()+15,now()+5415,f.booking);f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(now()+15,now()+5415,f.job.id);
 await f.owner.bookingAction(f.booking,{action:'checkout'});await f.cleaner.jobAction(f.job.id,{action:'start'});
 await f.cleaner.jobAction(f.job.id,{action:'submit',checklist:[true,true,true,true],report:'Done'});await f.owner.jobAction(f.job.id,{action:'approve'});
}
const job=f=>f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE id=?').get(f.job.id);
const hold=f=>f.db.raw.prepare('SELECT * FROM cleaning_holds WHERE job_id=?').get(f.job.id);

test('pinned cleaner gets the cleaning first without general offers, and her yes assigns her',async()=>{
 const f=await fixture();try{
  // Candidate: she answered this flat's cleaning before.
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  const state=await regularState(f.owner,f.property);assert.equal(state.regular,null);assert.equal(state.candidates[0].id,'cleaner');
  await pinRegular(f.owner,{propertyId:f.property,cleanerId:'cleaner'});
  assert.equal((await regularState(f.owner,f.property)).regular.id,'cleaner');
  assert.equal((await coordinateDispatch(f.owner)).offered,1);
  const offer=f.db.raw.prepare('SELECT * FROM cleaning_offers').get();assert.equal(offer.worker_id,'cleaner');
  assert.ok((await cleanerRegulars(f.cleaner)).flats.length===1);
  const r=await decideOffer(f.cleaner,{id:offer.id,action:'accept'});assert.equal(r.assigned,true);
  assert.equal(job(f).status,'assigned');assert.equal(job(f).assigned_to,'cleaner');
  assert.ok(f.db.raw.prepare("SELECT id FROM notifications WHERE dedupe LIKE 'owner:regular-assigned:%'").get());
  // No balance: no reserve.
  assert.equal(hold(f),undefined);
 }finally{f.db.close();}
});

// Direct settlements: nothing is reserved on the owner's balance, the owner pays the performer himself.
test('no reserve on assignment: the balance stays free, the pair fee is charged and capped, the owner pays directly and the cleaner confirms',async()=>{
 const f=await fixture(),{savePayout}=await load('payout');try{
  f.db.raw.prepare("UPDATE platform_billing SET enabled=1,starts_at=?,pair_rate_bp=500,pair_month_cap=100").run(now()-60);
  topUp(f,10000);await pinRegular(f.owner,{propertyId:f.property,cleanerId:'cleaner'});
  await coordinateDispatch(f.owner);const offer=f.db.raw.prepare('SELECT * FROM cleaning_offers').get();await decideOffer(f.cleaner,{id:offer.id,action:'accept'});
  assert.equal(job(f).assigned_to,'cleaner');assert.equal(hold(f),undefined,'no reserve is made');assert.equal(await ownerAvailable(f.db,'owner'),10000);
  // A shadow pair commission from before billing started must not eat the charged monthly cap.
  f.db.raw.exec('PRAGMA foreign_keys=OFF');f.db.raw.prepare("INSERT INTO cleaning_commissions(job_id,owner_id,cleaner_id,property_id,fee,rate_bp,amount,pair,mode,created_at) VALUES ('old-shadow','owner','cleaner',?,2000,500,100,1,'shadow',?)").run(f.property,now()-60);f.db.raw.exec('PRAGMA foreign_keys=ON');
  await savePayout(f.cleaner,{phone:'+7 702 000 11 22',recipient:'Айгуль С.'});
  await finish(f);
  assert.equal(hold(f),undefined);
  const c=f.db.raw.prepare('SELECT * FROM cleaning_commissions WHERE job_id=?').get(f.job.id);assert.equal(c.pair,1);assert.equal(c.mode,'charged');assert.equal(c.amount,100);
  assert.equal(await ownerAvailable(f.db,'owner'),9900,'only the service fee leaves the balance');
  // The owner sees where to transfer; the cleaner is told the owner pays directly.
  const mine=(await f.owner.roleState('owner',{catalog:false})).jobs.find(j=>j.id===f.job.id);assert.deepEqual(mine.cleaner_pay,{phone:'+77020001122',recipient:'Айгуль С.',link:'',changed_at:null});
  assert.equal((await f.cleaner.roleState('cleaner',{catalog:false})).jobs.find(j=>j.id===f.job.id).cleaner_pay,null);
  assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='cleaner' AND dedupe LIKE 'cleaner:approved:%'").get().body,/переведёт вам 3\s000 ₸ напрямую/);
  await assert.rejects(markCleanerPayout(f.owner,{jobId:f.job.id,confirmed:true}),e=>e.status===409,'the service pays nobody');
  await assert.rejects(f.cleaner.jobAction(f.job.id,{action:'payment_received'}),e=>e.status===409,'nothing was marked yet');
  await f.owner.jobAction(f.job.id,{action:'record_job_payment',confirmed:true,expectedVersion:job(f).version});assert.ok(job(f).settled_at);
  await assert.rejects(f.owner.jobAction(f.job.id,{action:'payment_received'}),e=>e.status===403);
  assert.match((await f.cleaner.jobAction(f.job.id,{action:'payment_received'})).message,/Спасибо/);assert.ok(job(f).payment_received_at);
  assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:payment-received:%'").get().body,/получил оплату/);
  await migrateFinanceEntity(f.owner,'job',f.job.id);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM finance_entries WHERE job_id=? AND kind='job_payment'").get(f.job.id).n,1);
 }finally{f.db.close();}
});

test('an ordinary cleaning reserves nothing either: the owner pays no match fee, the performer 5% as a forecast while billing is off',async()=>{
 const f=await fixture();try{
  topUp(f,5000);await f.cleaner.jobAction(f.job.id,{action:'apply'});const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'assign',applicationId:app.id});assert.equal(hold(f),undefined);assert.equal(await ownerAvailable(f.db,'owner'),5000);
  await finish(f);const c=f.db.raw.prepare('SELECT * FROM cleaning_commissions WHERE job_id=?').get(f.job.id);assert.equal(c.pair,0);assert.equal(c.mode,'shadow');assert.equal(c.amount,0,'the match is part of the owner tariff');
  const fee=f.db.raw.prepare("SELECT * FROM service_fees WHERE kind='cleaning' AND ref_id=?").get(f.job.id);assert.deepEqual([fee.user_id,fee.amount,fee.mode],['cleaner',Math.floor((job(f).fee*500+5000)/10000),'shadow']);
 }finally{f.db.close();}
});

test('when the regular cleaner declines, the next ranked cleaner gets the offer; either side can end the pair',async()=>{
 const f=await fixture();try{
  await f.other.saveProfile({name:'Reserve cleaner',contact:'test',city:'Павлодар',roles:['cleaner'],districts:'Центр',experience:'Test',availability:'By agreement'});await saveWorkerDispatch(f.other,{receiveOffers:true});
  await pinRegular(f.owner,{propertyId:f.property,cleanerId:'cleaner'});await coordinateDispatch(f.owner);
  const offer=f.db.raw.prepare('SELECT * FROM cleaning_offers').get();assert.equal(offer.worker_id,'cleaner');await decideOffer(f.cleaner,{id:offer.id,action:'decline'});
  // A new job version with the same time and fee does not bring her refusal back.
  f.db.raw.prepare('UPDATE cleaning_jobs SET version=version+1 WHERE id=?').run(f.job.id);
  assert.equal((await coordinateDispatch(f.owner)).offered,1);
  assert.equal(f.db.raw.prepare("SELECT worker_id FROM cleaning_offers WHERE status='offered'").get().worker_id,'other');
  assert.ok(f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='owner' AND body LIKE 'Постоянный исполнитель не может%'").get());
  await assert.rejects(unpinRegular(f.other,'cleaner',{propertyId:f.property}),e=>e.status===404);
  await unpinRegular(f.cleaner,'cleaner',{propertyId:f.property});assert.equal((await regularState(f.owner,f.property)).regular,null);
 }finally{f.db.close();}
});

test('terms text says the service is free until billing starts',()=>{
 assert.match(pairTermsText({rate:1000,pairRate:500,cap:2000,active:false}),/^Сейчас сервис бесплатный/);
 assert.match(pairTermsText({rate:1000,pairRate:500,cap:2000,active:true}),/5% вместо 10%, не больше 2\s000 ₸ в месяц/);
});

// D-032 (2026-12-21): the owner finds a cleaner by the whole number; a part of it, a guest or too many looks find nobody.
test('find a cleaner by the whole number: a name only, never a guest, twenty looks a day',async()=>{
 const f=await fixture(),{findRegular}=await load('regular-cleaner');try{
  f.db.raw.prepare("INSERT OR REPLACE INTO auth_accounts(id,phone,name,password_hash,recovery_hash,created_at) VALUES ('cleaner','+77001112233','C','x','y',?)").run(now());
  f.db.raw.prepare("INSERT OR REPLACE INTO auth_accounts(id,phone,name,password_hash,recovery_hash,created_at) VALUES ('guest','+77004445566','G','x','y',?)").run(now());
  const r=await findRegular(f.owner,{propertyId:f.property,phone:'8 700 111 22 33'});
  assert.equal(r.cleaner.id,'cleaner');assert.equal(r.cleaner.phone,undefined,'the number is not sent back');
  assert.equal((await findRegular(f.owner,{propertyId:f.property,phone:'+77004445566'})).cleaner,null,'a guest is not a cleaner');
  await assert.rejects(findRegular(f.owner,{propertyId:f.property,phone:'700111'}),/полностью/);
  for(let i=0;i<18;i++)await findRegular(f.owner,{propertyId:f.property,phone:'+77009999999'});
  await assert.rejects(findRegular(f.owner,{propertyId:f.property,phone:'+77001112233'}),e=>e.status===429);
 }finally{f.db.close();}
});
