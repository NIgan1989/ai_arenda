import {IDENTITY_SHIM} from './helpers/identity-shim.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';

mkdirSync('outputs/administrator-test',{recursive:true});
for(const name of readdirSync('lib').filter(f=>f.endsWith('.ts')&&!f.endsWith('.d.ts')).map(f=>f.slice(0,-3))){
 const js=ts.transpileModule(readFileSync(`lib/${name}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText.replace(/from '(\.\/[^']+)'/g,(_,name)=>`from '${name}.js'`);
 writeFileSync(`outputs/administrator-test/${name}.js`,js);
}
const {RentalService}=await import(pathToFileURL(process.cwd()+'/outputs/administrator-test/service.js'));
const {checkAdministratorOwner,runAdministrator}=await import(pathToFileURL(process.cwd()+'/outputs/administrator-test/administrator-runtime.js'));
const {planAdministrator}=await import(pathToFileURL(process.cwd()+'/outputs/administrator-test/administrator.js'));
const {administratorRunnerAuthorized}=await import(pathToFileURL(process.cwd()+'/outputs/administrator-test/administrator-auth.js'));
class D1{
 constructor(){this.raw=new DatabaseSync(':memory:');this.raw.exec('PRAGMA foreign_keys=ON');for(const file of readdirSync('drizzle').filter(f=>/^\d+.*\.sql$/.test(f)).sort())this.raw.exec(readFileSync('drizzle/'+file,'utf8'));this.raw.exec(IDENTITY_SHIM);}
 prepare(sql){const db=this.raw;let args=[];return {bind(...values){args=values;return this;},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};},async run(){const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}};}};}
 async batch(statements){this.raw.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());this.raw.exec('COMMIT');return results;}catch(error){this.raw.exec('ROLLBACK');throw error;}}
 close(){this.raw.close();}
}
const iso=seconds=>new Date(seconds*1000).toISOString(),now=()=>Math.floor(Date.now()/1000);
async function fixture(){
 const db=new D1(),owner=new RentalService(db,'owner'),guest=new RentalService(db,'guest'),cleaner=new RentalService(db,'cleaner');
 await owner.saveProfile({name:'Owner',city:'Павлодар',contact:'private owner contact',roles:['owner']});
 await guest.saveProfile({name:'Guest',city:'Павлодар',contact:'private guest contact',roles:['guest']});
 await cleaner.saveProfile({name:'Cleaner',city:'Павлодар',contact:'private worker contact',roles:['cleaner'],districts:'Центр',experience:'Experienced',availability:'By agreement'});
 const property=(await owner.createProperty({title:'Test apartment',city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS',description:'Test',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
 const policy={expectedVersion:0,dailyPrice:10000,hourlyPrice:2000,minHours:2,nightlyPrice:9000,checkinTime:'14:00',checkoutTime:'12:00',deposit:10000,houseRules:'No smoking',autoConfirm:false,autoAssign:false,cleaningFee:3000,cleaningBudget:4000};
 await owner.savePolicy(property,policy);
 const booking=(await guest.createBooking({propertyId:property,start:iso(now()+900),end:iso(now()+8100),guests:1,billingMode:'hourly',requestKey:'test',acceptTerms:true})).id;
 const release=()=>db.raw.prepare('UPDATE administrator_runs SET lease_until=0').run();
 return {db,owner,guest,cleaner,property,policy,booking,release};
}
async function confirm(f){await f.owner.bookingAction(f.booking,{action:'confirm',cleaningFee:3000});return f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE booking_id=?').get(f.booking);}

test('administrator persists participant tasks, deduplicates reminders and closes resolved causes',async()=>{
 const f=await fixture();try{
  await confirm(f);await checkAdministratorOwner(f.db,'owner');
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM administrator_tasks WHERE stage='payment' AND status='open'").get().n,2);
  const before=f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE dedupe LIKE '%administrator:%'").get().n;
  f.release();await checkAdministratorOwner(f.db,'owner');assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE dedupe LIKE '%administrator:%'").get().n,before);
  await f.owner.bookingAction(f.booking,{action:'paid'});f.release();await checkAdministratorOwner(f.db,'owner');
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM administrator_tasks WHERE stage='payment' AND status='open'").get().n,0);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM administrator_tasks WHERE stage='payment' AND status='resolved'").get().n,2);
  assert.equal(f.db.raw.prepare('SELECT actual_checkin FROM booking_terms WHERE booking_id=?').get(f.booking).actual_checkin,null);
 }finally{f.db.close();}
});
test('retries and simultaneous checks acquire one lease; delayed work escalates without flooding',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare('UPDATE notifications SET created_at=created_at-1000').run();
  const results=await Promise.all([checkAdministratorOwner(f.db,'owner'),checkAdministratorOwner(f.db,'owner')]);assert.equal(results.filter(r=>r.checked).length,1);
  f.db.raw.prepare("UPDATE administrator_tasks SET first_seen=?,last_notified=?,priority=2,notified_priority=2 WHERE role='owner'").run(now()-8000,now()-4000);
  f.db.raw.prepare("UPDATE administrator_tasks SET notice_count=0 WHERE role='owner'").run();
  f.release();await checkAdministratorOwner(f.db,'owner');
  const task=f.db.raw.prepare("SELECT * FROM administrator_tasks WHERE role='owner' AND stage='request'").get();assert.equal(task.priority,3);assert.equal(task.notice_revision,2);
  f.release();await checkAdministratorOwner(f.db,'owner');assert.equal(f.db.raw.prepare('SELECT notice_revision FROM administrator_tasks WHERE id=?').get(task.id).notice_revision,2);
 }finally{f.db.close();}
});
test('a reminder about one matter comes later each time, never at night and at most five times',async()=>{
 const f=await fixture();try{
  const day=Date.parse('2026-11-02T20:00:00+05:00')/1000,h=3600,count=()=>f.db.raw.prepare("SELECT notice_count n FROM administrator_tasks WHERE role='owner' AND stage='request'").get().n;
  const check=async at=>{f.release();await checkAdministratorOwner(f.db,'owner',at);};
  await check(day);assert.equal(count(),1);
  await check(day+h/2);assert.equal(count(),1,'not sooner than in an hour');
  await check(day+h);assert.equal(count(),2);
  await check(day+3*h);assert.equal(count(),2,'the third one only four hours after the second');
  await check(day+6*h);assert.equal(count(),2,'02:00 is night: a repeat waits for the morning');
  await check(day+12*h);assert.equal(count(),3);
  await check(day+30*h);assert.equal(count(),3,'then once a day');
  await check(day+36*h);assert.equal(count(),4);await check(day+60*h);assert.equal(count(),5);
  await check(day+84*h);await check(day+108*h);assert.equal(count(),5,'no sixth reminder');
  assert.equal(f.db.raw.prepare("SELECT status FROM administrator_tasks WHERE role='owner' AND stage='request'").get().status,'open');
 }finally{f.db.close();}
});
test('legacy reactive and quiet settings cannot disable the system coordinator',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare('INSERT INTO assistant_preferences VALUES (?,?,?,?,?)').run('owner','owner',JSON.stringify({mode:'reactive',quietEnabled:true,quietStart:'00:00',quietEnd:'23:59',urgentInQuiet:false}),1,now());
  f.db.raw.prepare('UPDATE notifications SET created_at=created_at-1000').run();
  await checkAdministratorOwner(f.db,'owner');assert.ok(f.db.raw.prepare("SELECT COUNT(*) n FROM administrator_tasks WHERE role='owner'").get().n>0);
  assert.ok(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE dedupe LIKE 'owner:administrator:%'").get().n>0);
 }finally{f.db.close();}
});

test('expired applications release the calendar and notify both sides exactly once',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare('UPDATE bookings SET expires_at=? WHERE id=?').run(now()-1,f.booking);
  await runAdministrator(f.db);f.release();await runAdministrator(f.db);
  assert.equal(f.db.raw.prepare('SELECT status FROM bookings WHERE id=?').get(f.booking).status,'expired');
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE dedupe IN (?,?)").get('guest:expired:'+f.booking,'owner:expired:'+f.booking).n,2);
 }finally{f.db.close();}
});
test('automatic assignment needs owner permission and worker application, preserves payment and physical facts',async()=>{
 const f=await fixture();try{
  const job=await confirm(f);await f.cleaner.jobAction(job.id,{action:'apply'});
  await checkAdministratorOwner(f.db,'owner');assert.equal(f.db.raw.prepare('SELECT assigned_to FROM cleaning_jobs WHERE id=?').get(job.id).assigned_to,null);
  await f.owner.savePolicy(f.property,{...f.policy,autoAssign:true,expectedVersion:1});f.release();
  // First the AI proposes the cleaner to the owner and waits for an answer.
  assert.equal((await checkAdministratorOwner(f.db,'owner')).actions,0);assert.equal(f.db.raw.prepare('SELECT assigned_to FROM cleaning_jobs WHERE id=?').get(job.id).assigned_to,null);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:administrator-propose:%'").get().n,1);
  // An old application does not shorten the wait: the 30 minutes run from the proposal.
  f.db.raw.prepare('UPDATE applications SET created_at=created_at-7200 WHERE job_id=?').run(job.id);f.release();assert.equal((await checkAdministratorOwner(f.db,'owner')).actions,0);
  // No answer within 30 minutes of the proposal: the AI assigns by itself.
  f.db.raw.prepare("UPDATE notifications SET created_at=created_at-901 WHERE dedupe LIKE 'owner:administrator-propose:%'").run();f.release();const result=await checkAdministratorOwner(f.db,'owner');assert.equal(result.actions,1);
  const saved=f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE id=?').get(job.id);assert.equal(saved.assigned_to,'cleaner');assert.equal(saved.status,'assigned');
  assert.equal(f.db.raw.prepare('SELECT payment_status FROM bookings WHERE id=?').get(f.booking).payment_status,'unpaid');
  assert.equal(f.db.raw.prepare('SELECT actual_checkout FROM booking_terms WHERE booking_id=?').get(f.booking).actual_checkout,null);
  assert.ok(f.db.raw.prepare("SELECT id FROM audit_events WHERE entity_id=? AND actor_id='system:rental-policy'").get(job.id));
  f.release();assert.equal((await checkAdministratorOwner(f.db,'owner')).actions,0);
 }finally{f.db.close();}
});
test('expired mandates, budget limits, unavailable workers and missing applications never auto-assign',async()=>{
 for(const blocked of ['expiry','budget','away','no-application']){
  const f=await fixture();try{
   const job=await confirm(f);if(blocked!=='no-application')await f.cleaner.jobAction(job.id,{action:'apply'});
   await f.owner.savePolicy(f.property,{...f.policy,autoAssign:true,expectedVersion:1});
   if(blocked==='expiry')f.db.raw.prepare('UPDATE property_policies SET mandate_until=?').run(now()-1);
   if(blocked==='budget')f.db.raw.prepare('UPDATE cleaning_jobs SET fee=5000 WHERE id=?').run(job.id);
   if(blocked==='away')f.db.raw.prepare("INSERT INTO profile_details(user_id,work_status,version,revision,updated_at) VALUES ('cleaner','away',1,'test',?)").run(now());
   await checkAdministratorOwner(f.db,'owner');assert.equal(f.db.raw.prepare('SELECT assigned_to FROM cleaning_jobs WHERE id=?').get(job.id).assigned_to,null,blocked);
  }finally{f.db.close();}
 }
});
test('owner sees the linked participant chain; guest and unrelated owner cannot read its tasks or resolve its issues',async()=>{
 const f=await fixture();try{
  await confirm(f);await f.guest.bookingAction(f.booking,{action:'issue',issue:'The door needs attention'});await checkAdministratorOwner(f.db,'owner');
  // Q-464: the owner already has «Обращение по «…»» from the deal; the AI task does not send the same words again.
  const told=f.db.raw.prepare("SELECT body,dedupe FROM notifications WHERE user_id='owner'").all();
  assert.ok(told.some(n=>n.body.startsWith('Обращение по')));assert.ok(!told.some(n=>n.dedupe.includes(':administrator:')&&n.body.includes('Разобрать обращение')),JSON.stringify(told));
  const owner=await f.owner.roleState('owner'),guest=await f.guest.roleState('guest');
  assert.ok(owner.administrator.tasks.some(task=>task.role==='guest'));assert.ok(guest.administrator.tasks.every(task=>task.role==='guest'&&task.user_id==='guest'));
  const outsider=new RentalService(f.db,'outsider');await outsider.saveProfile({name:'Other owner',contact:'test',city:'Павлодар',roles:['owner']});assert.equal((await outsider.roleState('owner')).administrator.total,0);
  const issue=owner.administrator.issues[0];await assert.rejects(outsider.resolveAdministratorIssue('owner',{id:issue.id,resolution:'fake',expectedVersion:1}),e=>e.status===403);
  await assert.rejects(f.guest.resolveAdministratorIssue('guest',{id:issue.id,resolution:'fake',expectedVersion:1}),e=>e.status===403);
  await f.owner.resolveAdministratorIssue('owner',{id:issue.id,resolution:'A responsible person fixed the door',expectedVersion:1});f.release();await checkAdministratorOwner(f.db,'owner');
  assert.equal((await f.owner.roleState('owner')).administrator.tasks.filter(task=>task.entity_kind==='issue').length,0);
  await assert.rejects(f.owner.resolveAdministratorIssue('owner',{id:issue.id,resolution:'duplicate',expectedVersion:1}),e=>e.status===409);
 }finally{f.db.close();}
});
test('financial completion requires owner, explicit confirmation and current revision; no bank call is made',async()=>{
 const f=await fixture();try{
  await confirm(f);await f.owner.bookingAction(f.booking,{action:'paid'});await f.owner.bookingAction(f.booking,{action:'cancel'});
  const terms=f.db.raw.prepare('SELECT * FROM booking_terms WHERE booking_id=?').get(f.booking),body={action:'record_refund',expectedVersion:terms.version,note:'External bank transfer checked',confirmed:true};
  await assert.rejects(f.guest.bookingAction(f.booking,body),e=>e.status===403);
  await assert.rejects(f.owner.bookingAction(f.booking,{...body,confirmed:false}));
  await assert.rejects(f.owner.bookingAction(f.booking,{...body,expectedVersion:0}),e=>e.status===409);
  await f.owner.bookingAction(f.booking,body);assert.ok(f.db.raw.prepare('SELECT refund_recorded_at FROM booking_terms WHERE booking_id=?').get(f.booking).refund_recorded_at);
  await assert.rejects(f.owner.bookingAction(f.booking,body),e=>e.status===409);
 }finally{f.db.close();}
});
test('planner escalates a threatened next arrival and never treats elapsed time as checkout or cleaning acceptance',()=>{
 const t=now(),data={ownerId:'o',properties:[{id:'p',title:'Private unit',readiness:'cleaning'}],bookings:[{id:'b',property_id:'p',guest_id:'g',status:'confirmed',start:t-7200,end:t-60,payment_status:'unpaid',terms:{}},{id:'next',property_id:'p',guest_id:'n',status:'confirmed',start:t+900,end:t+7200,payment_status:'unpaid',terms:{}}],jobs:[{id:'j',property_id:'p',booking_id:'b',status:'in_progress',assigned_to:'c',start:t-60,end:t+600}],applications:[]};
 const tasks=planAdministrator(data,t);assert.ok(tasks.some(task=>task.stage==='next-arrival'&&task.priority===3));assert.ok(tasks.some(task=>task.stage==='checkout'&&task.user_id==='g'&&task.priority===3));assert.equal(data.bookings[0].status,'confirmed');assert.equal(data.jobs[0].status,'in_progress');
});
test('background endpoint accepts only its server secret on POST',async()=>{
 const secret='x'.repeat(64),url='http://localhost/api/internal/administrator-run';
 assert.equal(await administratorRunnerAuthorized(new Request(url,{method:'POST'}),secret),false);
 assert.equal(await administratorRunnerAuthorized(new Request(url,{headers:{Authorization:'Bearer '+secret}}),secret),false);
 assert.equal(await administratorRunnerAuthorized(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+'z'.repeat(64)}}),secret),false);
 assert.equal(await administratorRunnerAuthorized(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+secret}}),secret),true);
});
test('early checkout preserves accepted cleaning time; a checkout hours late revokes the old application',async()=>{
 // A checkout up to three hours late keeps the cleaner (tests/stay-cleaning-chain.test.mjs); later than that the time is negotiated again.
 for(const late of [false,true]){
  const f=await fixture();try{
   const job=await confirm(f);await f.cleaner.jobAction(job.id,{action:'apply'});
   const app=f.db.raw.prepare('SELECT * FROM applications WHERE job_id=?').get(job.id);await f.owner.jobAction(job.id,{action:'assign',applicationId:app.id});
   const t=now();f.db.raw.prepare('UPDATE bookings SET start=? WHERE id=?').run(t-7200,f.booking);
   if(late)f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(t-4*3600,t-4*3600+5400,job.id);
   await f.owner.bookingAction(f.booking,{action:'checkout'});
   const saved=f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE id=?').get(job.id);
   assert.equal(saved.status,late?'open':'assigned');assert.equal(saved.assigned_to,late?null:'cleaner');
   if(late){assert.equal(f.db.raw.prepare('SELECT status FROM applications WHERE id=?').get(app.id).status,'rejected');assert.ok(saved.start>=t);}
   else assert.equal(saved.start,job.start);
  }finally{f.db.close();}
 }
});
test('revoking a mandate between validation and commit blocks assignment and creates no false audit or notice',async()=>{
 const f=await fixture();try{
  const job=await confirm(f);await f.cleaner.jobAction(job.id,{action:'apply'});await f.owner.savePolicy(f.property,{...f.policy,autoAssign:true,expectedVersion:1});
  const application=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(job.id),delegated=new RentalService(f.db,'owner',{propertyId:f.property,policyVersion:2});
  const batch=f.db.batch.bind(f.db);f.db.batch=async statements=>{f.db.raw.prepare('UPDATE property_policies SET auto_assign=0,version=version+1 WHERE property_id=?').run(f.property);return batch(statements);};
  await assert.rejects(delegated.jobAction(job.id,{action:'assign',applicationId:application.id,expectedVersion:job.version}),e=>e.status===409);
  assert.equal(f.db.raw.prepare('SELECT assigned_to FROM cleaning_jobs WHERE id=?').get(job.id).assigned_to,null);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM audit_events WHERE entity_id=? AND actor_id='system:rental-policy'").get(job.id).n,0);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE dedupe LIKE 'cleaner:assigned:%'").get().n,0);
 }finally{f.db.close();}
});

test('a reminder does not repeat a notice the deal sent a moment ago; a finished task leaves the list',async()=>{
 const f=await fixture();try{
  await checkAdministratorOwner(f.db,'owner');
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:administrator:%'").get().n,0,'the request notice is enough for now');
  f.db.raw.prepare('UPDATE notifications SET created_at=created_at-1000').run();f.release();
  await checkAdministratorOwner(f.db,'owner');
  const sent=f.db.raw.prepare("SELECT dedupe FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:administrator:%' AND read=0").all();
  assert.ok(sent.length>0,'15 minutes later the reminder comes');
  await f.owner.bookingAction(f.booking,{action:'reject',reason:'Другие планы'}).catch(()=>f.owner.bookingAction(f.booking,{action:'cancel'}));f.release();
  await checkAdministratorOwner(f.db,'owner');
  const left=f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='owner' AND dedupe LIKE ? AND read=0").get('%'+f.booking+'%request%').n;
  assert.equal(left,0,'the request answered, its reminder is archived');
 }finally{f.db.close();}
});

test('cleaner waiting for the guest to leave is not reported as «не отметил начало» (Q-489)',()=>{
 const t=now(),job={id:'j',property_id:'p',booking_id:'b',status:'assigned',assigned_to:'c',start:t-1800,end:t+3600};
 const data=(checkout)=>({ownerId:'o',properties:[{id:'p',title:'№3',readiness:'occupied'}],bookings:[{id:'b',property_id:'p',guest_id:'g',status:checkout?'completed':'confirmed',start:t-7200,end:t-1800,terms:{actual_checkin:t-7200,...(checkout?{actual_checkout:checkout}:{})}}],jobs:[job],applications:[],settings:{}});
 const noStart=d=>planAdministrator(d,t).filter(x=>x.stage==='no-start');
 assert.equal(noStart(data(0)).length,0);
 assert.equal(noStart(data(t-600)).length,0,'15 minutes run from the checkout, not from the planned start');
 assert.equal(noStart(data(t-1000)).length,1);
});
