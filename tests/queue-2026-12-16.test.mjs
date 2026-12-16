import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {saveOperationRules,saveWorkerDispatch,coordinateDispatch,decideOffer}=await load('dispatch');
const {writeOperations}=await load('operations-api');
const {canReapply}=await load('application-status');

// A second cleaning at (about) the same time, of another place: one place cannot hold two cleanings at once.
const second=async(f,shift)=>{const place=(await f.other.createProperty({title:'Second place',city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS 2',description:'Test',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
 f.db.raw.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,start,end,fee,description,status,created_at,version) SELECT 'job2',?,'other',start+?,end+?,fee,description,'open',created_at,1 FROM cleaning_jobs WHERE id=?").run(place,shift,shift,f.job.id);};
const offerOn=async f=>{await saveOperationRules(f.owner,{propertyId:f.property,autoOffers:true,offerMinutes:10,expectedVersion:0});await saveWorkerDispatch(f.cleaner,{receiveOffers:true});assert.equal((await coordinateDispatch(f.owner)).offered,1);return f.db.raw.prepare("SELECT id FROM cleaning_offers WHERE status='offered'").get().id;};

test('Q-377: after the owner\'s «Отклонить» the cleaner cannot respond to the same cleaning again',async()=>{
 const f=await fixture();try{
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'reject_application',applicationId:app.id});
  await assert.rejects(f.cleaner.jobAction(f.job.id,{action:'apply'}),/уже отклонил/);
  assert.equal(f.db.raw.prepare('SELECT status FROM applications WHERE id=?').get(app.id).status,'rejected');
  assert.equal(canReapply('rejected',1),false);assert.equal(canReapply('rejected',0),true);assert.equal(canReapply('withdrawn'),true);
  // The cleaner's state says which «rejected» is the owner's own.
  assert.equal(Number((await f.cleaner.roleState('cleaner',{catalog:false})).applications.find(a=>a.id===app.id)?.owner_rejected),1);
 }finally{f.db.close();}
});

test('Q-383: a «yes» to an offer sends the cleaner\'s profile to the platform check',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE pilot_policy SET require_cleaner_review=1 WHERE id='global'").run();
  const id=await offerOn(f);
  const r=await writeOperations(f.cleaner,'cleaner',['dispatch','offer'],{id,action:'accept'});
  assert.ok(['pending','approved'].includes(r.admission),r.admission);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM participant_reviews WHERE user_id='cleaner' AND role='cleaner'").get().n,1);
 }finally{f.db.close();}
});

test('Q-383: a cleaner the platform turned down gets no offers',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE pilot_policy SET require_cleaner_review=1 WHERE id='global'").run();
  f.db.raw.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,reference,status,created_at,reviewed_at) VALUES ('r1','cleaner','cleaner',NULL,'x','rejected',1,1)").run();
  await saveOperationRules(f.owner,{propertyId:f.property,autoOffers:true,offerMinutes:10,expectedVersion:0});await saveWorkerDispatch(f.cleaner,{receiveOffers:true});
  assert.equal((await coordinateDispatch(f.owner)).offered,0);
 }finally{f.db.close();}
});

test('Q-378: assigning a cleaner takes back their waiting response to an overlapping cleaning and tells its owner',async()=>{
 const f=await fixture();try{
  // A second cleaning of another owner at the same time.
  await second(f,600);
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  f.db.raw.prepare("INSERT INTO applications VALUES ('a2','job2','cleaner','pending',1)").run();
  const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'assign',applicationId:app.id});
  assert.equal(f.db.raw.prepare("SELECT status FROM applications WHERE id='a2'").get().status,'withdrawn');
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE dedupe='owner:application-busy:a2'").get().n,1);
 }finally{f.db.close();}
});

test('Q-378: a «yes» to an offer is refused while one\'s own response holds that time',async()=>{
 const f=await fixture();try{
  const id=await offerOn(f);
  await second(f,0);
  f.db.raw.prepare("INSERT INTO applications VALUES ('a2','job2','cleaner','pending',1)").run();
  await assert.rejects(decideOffer(f.cleaner,{id,action:'accept'}),/пересекается с вашим откликом/);
 }finally{f.db.close();}
});
