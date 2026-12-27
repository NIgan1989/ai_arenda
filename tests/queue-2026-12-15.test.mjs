import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {saveOperationRules,saveWorkerDispatch,coordinateDispatch,decideOffer}=await load('dispatch');
const {changeAsk,changeAnswered}=await load('change-words');
const {unlistPlace}=await load('account-restrictions');

test('Q-377: a cleaner the owner turned down is not offered the same cleaning again, and a live offer goes out with the response',async()=>{
 const f=await fixture();try{
  await saveOperationRules(f.owner,{propertyId:f.property,autoOffers:true,offerMinutes:10,expectedVersion:0});await saveWorkerDispatch(f.cleaner,{receiveOffers:true});
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  // A response waits: no offer of the same cleaning next to it (Q-379).
  assert.equal((await coordinateDispatch(f.owner)).offered,0);
  const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  // An offer made just before the owner's «Отклонить» (the race of the tester's run).
  f.db.raw.prepare("INSERT INTO cleaning_offers SELECT 'race',id,'cleaner',version,start,end,fee,0,'offered',strftime('%s','now'),strftime('%s','now')+600,NULL FROM cleaning_jobs WHERE id=?").run(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'reject_application',applicationId:app.id});
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE id='race'").get().status,'declined');
  assert.equal((await coordinateDispatch(f.owner)).offered,0);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM cleaning_offers WHERE status='offered'").get().n,0);
 }finally{f.db.close();}
});

test('Q-379: «Отказаться» from an offer next to one\'s own response takes the response back',async()=>{
 const f=await fixture();try{
  await saveOperationRules(f.owner,{propertyId:f.property,autoOffers:true,offerMinutes:10,expectedVersion:0});await saveWorkerDispatch(f.cleaner,{receiveOffers:true});
  assert.equal((await coordinateDispatch(f.owner)).offered,1);
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  const offer=f.db.raw.prepare("SELECT id FROM cleaning_offers WHERE status='offered'").get();
  assert.match((await decideOffer(f.cleaner,{id:offer.id,action:'decline'})).message,/отклик на эту уборку отозван/);
  assert.equal(f.db.raw.prepare('SELECT status FROM applications WHERE job_id=?').get(f.job.id).status,'withdrawn');
 }finally{f.db.close();}
});

test('Q-372: an extension to another day names the day',()=>{
 const end=Date.UTC(2026,11,17,3,39)/1000,b={start:end-2*86400,end,amount:25000,title:'Студия №3'},c={start:b.start,end:end+86400,amount:37500};
 assert.match(changeAsk(b,c,'guest'),/до 18 дек\., 08:39, \+12 500 ₸\.$/);
 assert.match(changeAnswered(b,c,'owner',true),/до 18 дек\., 08:39, доплата 12 500 ₸\.$/);
 const hour={...c,end:end+3600,amount:26000};assert.match(changeAsk(b,hour,'guest'),/до 09:39, /);
});

test('Q-365: the unlisting notice ends the reason with a full stop and names «Все объекты»',async()=>{
 const f=await fixture();try{
  await unlistPlace(f.owner,{propertyId:f.property,reason:'Жалобы гостей на чистоту, проверим заново'},true);
  const body=f.db.raw.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'owner:unlisted:%'").get().body;
  assert.match(body,/проверим заново\. Новые брони не принимаются; подтверждённые брони \(1\) остаются в силе\./);
  // Q-361: the owner's card says «Снято с показа администратором», not «Проверка не пройдена».
  const flat=(await f.owner.roleState('owner',{catalog:false})).ownProperties.find(p=>p.id===f.property);assert.equal(flat.review_unlisted,true);
  assert.match(body,/«Все объекты»/);assert.doesNotMatch(body,/Моё жильё/);
 }finally{f.db.close();}
});
