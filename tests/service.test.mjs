import {IDENTITY_SHIM} from './helpers/identity-shim.mjs';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import {photo} from './fixtures/photo.mjs';

// Exercise the real SQL and service against SQLite with D1-compatible batches.
mkdirSync('outputs/test-lib',{recursive:true});
for(const name of readdirSync('lib').filter(f=>f.endsWith('.ts')&&!f.endsWith('.d.ts')).map(f=>f.slice(0,-3))){
  const source=readFileSync(`lib/${name}.ts`,'utf8');
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText.replace("from './domain'","from './domain.js'").replace("from './ai'","from './ai.js'").replace("from './operations'","from './operations.js'").replace("from './assistant'", "from './assistant.js'").replace("from './access'", "from './access.js'").replace("from './rental-policy'","from './rental-policy.js'").replace("from './account'","from './account.js'").replace("from './listings'","from './listings.js'").replace("from './approvals'","from './approvals.js'");
  writeFileSync(`outputs/test-lib/${name}.js`,compiled.replace(/from '(\.\/[^']+)'/g,(_,name)=>`from '${name.endsWith('.js')?name:name+'.js'}'`));
}
const {RentalService}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/service.js'));
const {saveRule}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/decision-rules.js'));
// «Тихие часы» move a cleaning that ends at night to the morning; these tests follow the real clock, so the rule is off
// here as in tests/helpers/platform.mjs (tests/night-hours.test.mjs checks it). Otherwise a run at night fails.
(await import(pathToFileURL(process.cwd()+'/outputs/test-lib/night-hours.js'))).nightRule.on=false;
const {saveAIDataPermission,AI_DATA_POLICY_VERSION}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/ai-data-permission.js'));
const {interval,quote}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/domain.js'));
const {operationOverview}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/operations.js'));
const {assistantBrief,defaultAssistantSettings}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/assistant.js'));
const {activity,duration}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/activity.js'));
const {rentalPrice,defaultPolicy}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/rental-policy.js'));
class D1 {
  constructor(){this.db=new DatabaseSync(':memory:');this.db.exec('PRAGMA foreign_keys=ON');for(const file of readdirSync('drizzle').filter(f=>/^\d+.*\.sql$/.test(f)).sort())this.db.exec(readFileSync('drizzle/'+file,'utf8'));this.db.exec(IDENTITY_SHIM);}
  prepare(sql){const db=this.db;let args=[];return {bind(...values){args=values;return this;},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};},async run(){const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}};}};}
  async batch(statements){this.db.exec('BEGIN');try{const result=[];for(const q of statements)result.push(await q.run());this.db.exec('COMMIT');return result;}catch(e){this.db.exec('ROLLBACK');throw e;}}
}
const db=new D1(),owner=new RentalService(db,'owner'),guest=new RentalService(db,'guest'),worker=new RentalService(db,'worker'),other=new RentalService(db,'other');
let property,booking,job;
// Two days ahead at 14:00 in Almaty: a stay that ended at night would move its cleaning to 09:00 (quiet hours of the
// autopilot, lib/night-hours.ts), and the tests here would then depend on the hour they run.
const start=(()=>{const d=new Date(Date.now()+2*86400000);d.setUTCHours(9,0,0,0);return d.getTime();})();
const iso=n=>new Date(n).toISOString();
function listingBody(photos=[],extra={}){return {title:'Listing form test',city:'Павлодар',district:'Центр',address:'PRIVATE UNIT ADDRESS',description:'Подробное учебное описание квартиры: отдельная спальня, оборудованная кухня, тихий двор и удобный транспорт.',price:15000,rooms:1,capacity:2,cleaningMinutes:90,photos,published:false,expectedVersion:0,policyVersion:0,details:{type:'studio',area:35,beds:2,bathrooms:1,floor:2,floors:5,checkinMethod:'meet',amenities:['wifi','kitchen'],pets:false,smoking:false,parties:false},rental:{hourlyPrice:2000,minHours:2,nightlyPrice:14000,checkinTime:'14:00',checkoutTime:'12:00',deposit:10000,houseRules:'Тихие часы 22:00–08:00. Депозит возвращается после проверки.'},...extra};}

test('listing drafts, photos and publication persist without exposing private address or images',async()=>{
 const f=await rentalFixture();try{
  const upload=await f.o.uploadMedia({kind:'property',data:photo}),b=listingBody([upload.id]);
  const draft=await f.o.saveListing(null,b);
  assert.equal((await f.o.roleState('owner')).ownProperties.find(p=>p.id===draft.id).display_status.code,'draft');
  assert.ok(!(await f.g.publicCatalog()).properties.some(p=>p.id===draft.id));
  await assert.rejects(f.g.readMedia(upload.id),e=>e.status===404);
  assert.equal((await f.o.readMedia(upload.id)).width,8);
  await assert.rejects(f.stranger.saveListing(draft.id,{...b,expectedVersion:1,policyVersion:1}),/роль|Объявление/);
  await f.o.saveListing(draft.id,{...b,published:true,expectedVersion:1,policyVersion:1});
  const visible=(await f.g.publicCatalog()).properties.find(p=>p.id===draft.id);
  assert.equal(visible.address,undefined);assert.equal(visible.owner_id,undefined);assert.equal(visible.operation,undefined);
  assert.equal(visible.details.area,35);assert.deepEqual(visible.photos,[upload.id]);assert.equal(visible.policy.deposit,10000);assert.equal(visible.display_status.code,'inspection');
  assert.match((await f.g.readMedia(upload.id)).data,/^data:image\/jpeg;base64,/);
  await assert.rejects(f.o.deleteMedia(upload.id),/Сначала/);
  await f.o.saveListing(draft.id,{...b,published:false,expectedVersion:2,policyVersion:2});
  await assert.rejects(f.g.readMedia(upload.id),e=>e.status===404);
  assert.equal((await new RentalService(f.database,'o').roleState('owner')).ownProperties.find(p=>p.id===draft.id).listing_version,3);
 }finally{f.database.db.close();}
});
test('listing validation refuses stolen media, malformed details, incomplete publication and stale writes',async()=>{
 const f=await rentalFixture();try{
  const upload=await f.o.uploadMedia({kind:'property',data:photo}),avatar=await f.o.uploadMedia({kind:'avatar',data:photo}),b=listingBody([upload.id]);
  await assert.rejects(f.o.saveListing(null,listingBody([],{published:true})),/фото/);
  await assert.rejects(f.o.saveListing(null,listingBody([avatar.id])),e=>e.status===403);
  await assert.rejects(f.o.saveListing(null,{...b,details:{...b.details,beds:1}}),/Спальных/);
  await assert.rejects(f.o.saveListing(null,{...b,details:{...b.details,amenities:['invented']}}),/удобства/);
  await assert.rejects(f.o.saveListing(null,{...b,details:{...b.details,floor:9}}),/Этаж/);
  await f.stranger.saveProfile({name:'Other owner',contact:'test',city:'Павлодар',roles:['owner']});
  await assert.rejects(f.stranger.saveListing(null,b),e=>e.status===403);
  const d=await f.o.saveListing(null,b);
  await f.o.saveListing(d.id,{...b,title:'New version',expectedVersion:1,policyVersion:1});
  await assert.rejects(f.o.saveListing(d.id,{...b,title:'Stale overwrite',expectedVersion:1,policyVersion:1}),e=>e.status===409);
  assert.equal((await f.o.state()).ownProperties.find(p=>p.id===d.id).title,'Студия · New version');
  assert.deepEqual(await f.g.authorizeWorkspace('guest','profile/edit'), 'guest');
  await assert.rejects(f.g.authorizeWorkspace('guest','listings'),e=>e.status===403);
  await assert.rejects(f.g.authorizeWorkspace('guest','media',{kind:'property'}),e=>e.status===403);
 }finally{f.database.db.close();}
});
test('profile photo and availability are versioned and cannot grant roles or expose other contacts',async()=>{
 const f=await rentalFixture();try{
  const upload=await f.w.uploadMedia({kind:'avatar',data:photo}),p=await f.w.profile(),b={...p,avatarId:upload.id,workStatus:'away',expectedVersion:0,roles:['owner'],platformAdmin:true};
  await f.w.editProfile(b);const saved=await f.w.profile();assert.equal(saved.avatar_id,upload.id);assert.deepEqual(JSON.parse(saved.roles),['cleaner']);
  await assert.rejects(f.w.editProfile({...b,name:'Stale'}),e=>e.status===409);
  assert.equal((await f.w.profile()).name,p.name);
  await assert.rejects(f.o.readMedia(upload.id),e=>e.status===404);
  const job=await f.o.createJob({propertyId:f.propertyId,start:iso(start),end:iso(start+3600000),fee:3000,description:'Test cleaning'});
  await assert.rejects(f.w.jobAction(job.id,{action:'apply'}),/выключен/);
  await f.w.editProfile({...saved,avatarId:upload.id,workStatus:'available',expectedVersion:1});
  await f.w.jobAction(job.id,{action:'apply'});
  const active=await f.w.profile();await f.w.editProfile({...active,avatarId:upload.id,workStatus:'away',expectedVersion:2});
  const applicant=(await f.o.roleState('owner')).applications.find(a=>a.job_id===job.id);
  assert.equal(applicant.worker.display_status.code,'away');assert.equal(applicant.worker.contact,undefined);assert.equal(applicant.worker.avatar_id,upload.id);
  assert.ok((await f.o.readMedia(upload.id)).data);
  await assert.rejects(f.g.readMedia(upload.id),e=>e.status===404);
  await assert.rejects(f.o.jobAction(job.id,{action:'assign',applicationId:applicant.id}),/не принимает/);
  await f.w.editProfile({...saved,avatarId:null,workStatus:'available',expectedVersion:3});
  await f.w.deleteMedia(upload.id);await assert.rejects(f.w.readMedia(upload.id),e=>e.status===404);
 }finally{f.database.db.close();}
});
test('image upload strips EXIF, rejects scripts and enforces decoded dimensions and size',async()=>{
 const f=await rentalFixture();try{
  const raw=Buffer.from(photo.split(',')[1],'base64'),tag=Buffer.from([255,225,0,10,69,120,105,102,0,0,1,2]),withExif='data:image/jpeg;base64,'+Buffer.concat([raw.subarray(0,2),tag,raw.subarray(2)]).toString('base64');
  const m=await f.o.uploadMedia({kind:'property',data:withExif});assert.ok(!Buffer.from((await f.o.readMedia(m.id)).data.split(',')[1],'base64').includes(Buffer.from('Exif')));
  for(const data of ['data:image/svg+xml;base64,PHN2Zz4=','data:image/jpeg;base64,'+Buffer.from('<script>alert(1)</script>').toString('base64'),photo.slice(0,-16),photo+'!'])await assert.rejects(f.o.uploadMedia({kind:'property',data}));
  await assert.rejects(f.o.uploadMedia({kind:'passport',data:photo}));
  const huge=Buffer.from(raw);const sof=huge.indexOf(Buffer.from([255,192]));huge[sof+7]=255;huge[sof+8]=255;
  await assert.rejects(f.o.uploadMedia({kind:'property',data:'data:image/jpeg;base64,'+huge.toString('base64')}),/размера/);
 }finally{f.database.db.close();}
});
test('presentation statuses follow operations and worker activity, not a simulated online flag',async()=>{
 const {propertyStatus,cleanerStatus}=await import(pathToFileURL(process.cwd()+'/outputs/test-lib/listings.js'));
 for(const [code,label] of [['ready','Готово к заселению'],['cleaning','На уборке'],['occupied','Проживают гости'],['maintenance','На ремонте']])assert.equal(propertyStatus({published:1},{readiness:code}).label,label);
 assert.equal(propertyStatus({published:0},{readiness:'ready'}).code,'draft');
 assert.equal(propertyStatus({published:1},{readiness:'ready',active_booking_id:'b'}).code,'occupied');
 assert.equal(cleanerStatus('available',[{status:'in_progress'}],100).code,'working');
 assert.equal(cleanerStatus('away',[{status:'submitted'}],100).code,'review');
 assert.equal(cleanerStatus('available',[{status:'assigned',start:150,end:200}],100).upcoming,true);
 assert.equal(cleanerStatus('available',[{status:'assigned',start:50,end:200}],100).code,'assigned');
 assert.equal(cleanerStatus('available',[{status:'assigned',start:10,end:50}],100).code,'late_assignment');
});
before(async()=>{
  await owner.saveProfile({name:'Owner',contact:'owner test',city:'Павлодар',roles:['owner']});
  await guest.saveProfile({name:'Guest',contact:'guest test',city:'Павлодар',roles:['guest']});
  await worker.saveProfile({name:'Cleaner',contact:'worker test',city:'Павлодар',roles:['cleaner'],districts:'Центр',experience:'Учебная анкета',availability:'Днём'});
});

async function changeFixture(extra={}){
  const f=await rentalFixture();
  await f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:1,maxDiscountPercent:20,minimumRate:1000,repairBudget:25000,escalationContact:'Duty test contact',...extra});
  const request={propertyId:f.propertyId,start:iso(start),end:iso(start+86400000),guests:1,requestKey:'change-stay',acceptTerms:true};
  const b=await f.g.createBooking(request);if((await f.g.state()).bookings[0].status==='requested')await f.o.bookingAction(b.id,{action:'confirm',cleaningFee:3000});
  return {...f,b,request};
}
async function proposal(f,actor,role,values,key='change'){
  const body={start:f.request.start,end:f.request.end,reason:'Test schedule agreement',...values},q=await actor.bookingChangeQuote(f.b.id,role,body);
  return {...await actor.proposeBookingChange(f.b.id,role,{...body,requestKey:key,expectedAmount:q.amount,baseVersion:q.baseVersion,policyVersion:q.policyVersion,acceptTerms:true}),q,body};
}
test('owner mandate validates floors, extension limits and expiry; private limits stay private',async()=>{
  const f=await changeFixture();try{
    const p=(await f.o.roleState('owner')).ownProperties[0].policy;assert.equal(p.repair_budget,25000);assert.equal(p.escalation_contact,'Duty test contact');
    const publicP=(await f.g.roleState('guest')).properties[0].policy;for(const key of ['repair_budget','max_discount_percent','minimum_rate','escalation_contact','mandate_until'])assert.equal(publicP[key],undefined);
    await assert.rejects(f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:2,autoExtension:true,maxExtensionHours:0}),/предел/);
    await assert.rejects(f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:2,autoConfirm:true,mandateUntil:'2001-01-01T00:00:00Z'}),/истёк/);
    await assert.rejects(f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:2,autoConfirm:true,minimumRate:3000}),/ниже/);
    await assert.rejects(f.o.bookingChangeQuote(f.b.id,'owner',{...f.request,discountPercent:21}),/предел/);
    await assert.rejects(f.g.bookingChangeQuote(f.b.id,'guest',{...f.request,discountPercent:10}),e=>e.status===403);
  }finally{f.database.db.close();}
});
test('early arrival and owner discount require guest agreement; retries do not apply twice',async()=>{
  const f=await changeFixture();try{
    const change=await proposal(f,f.o,'owner',{start:iso(start-3600000),discountPercent:10});
    assert.equal(change.q.amount,18000);assert.equal((await f.g.state()).bookings[0].amount,10000);
    await assert.rejects(f.o.decideBookingChange(f.b.id,change.id,'owner',{action:'accept'}),e=>e.status===403);
    await f.g.decideBookingChange(f.b.id,change.id,'guest',{action:'accept'});await f.g.decideBookingChange(f.b.id,change.id,'guest',{action:'accept'});
    const b=(await f.g.state()).bookings[0];assert.equal(b.start,Math.floor((start-3600000)/1000));assert.equal(b.amount,18000);assert.equal(b.terms.discount_percent,10);assert.equal(b.terms.version,2);assert.equal(b.terms.deposit,15000);
  }finally{f.database.db.close();}
});
test('changes reject invalid roles, self approval, changed tariffs, stale versions and expired offers',async()=>{
  const f=await changeFixture();try{
    await assert.rejects(f.w.bookingChangeQuote(f.b.id,'cleaner',f.request),e=>e.status===403);
    await assert.rejects(f.stranger.bookingChangeQuote(f.b.id,'guest',f.request),e=>e.status===403);
    const first=await proposal(f,f.g,'guest',{end:iso(start+90000000)}),second=await proposal(f,f.g,'guest',{end:iso(start+93600000)},'change-2');
    await f.o.decideBookingChange(f.b.id,first.id,'owner',{action:'accept'});
    await assert.rejects(f.o.decideBookingChange(f.b.id,second.id,'owner',{action:'accept'}),e=>e.status===409);
    const third=await proposal(f,f.g,'guest',{end:iso(start+97200000)},'change-3');
    f.database.db.prepare('UPDATE booking_changes SET expires_at=unixepoch()-1 WHERE id=?').run(third.id);
    await assert.rejects(f.o.decideBookingChange(f.b.id,third.id,'owner',{action:'accept'}),e=>e.status===409);
    const fourth=await proposal(f,f.g,'guest',{end:iso(start+100800000)},'change-4');
    await f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:2,dailyPrice:12000});
    await assert.rejects(f.o.decideBookingChange(f.b.id,fourth.id,'owner',{action:'accept'}),/изменились/);
  }finally{f.database.db.close();}
});
test('extension rechecks adjacent reservations and independent cleaning at acceptance',async()=>{
  const f=await changeFixture();try{
    const change=await proposal(f,f.g,'guest',{end:iso(start+93600000)});
    await f.g.createBooking({...f.request,start:iso(start+86400000+90*60000),end:iso(start+2*86400000),requestKey:'adjacent'});
    await assert.rejects(f.o.decideBookingChange(f.b.id,change.id,'owner',{action:'accept'}),/пересекает/);
    assert.equal((await f.g.state()).bookings.find(b=>b.id===f.b.id).end,Math.floor((start+86400000)/1000));
    // SQL also defends a direct update that bypasses a preflight quote.
    const t=Math.floor((start-4*3600000)/1000);
    await f.o.createJob({propertyId:f.propertyId,start:iso((t-3600)*1000),end:iso((t+3600)*1000),fee:3000,description:'Independent cleaning'});
    assert.throws(()=>f.database.db.prepare('UPDATE bookings SET start=? WHERE id=?').run(t,f.b.id),/booking_overlap/);
  }finally{f.database.db.close();}
});
test('extensions preserve verified funds, expose only the balance and never invent a refund',async()=>{
  const f=await changeFixture();try{
    await f.o.bookingAction(f.b.id,{action:'paid'});
    await assert.rejects(f.o.bookingChangeQuote(f.b.id,'owner',{...f.request,discountPercent:10}),/возврат/);
    const change=await proposal(f,f.g,'guest',{end:iso(start+90000000)});assert.equal(change.q.amountDue,10000);assert.equal(change.q.paidAmount,10000);
    await f.o.decideBookingChange(f.b.id,change.id,'owner',{action:'accept'});
    let b=(await f.g.state()).bookings[0];assert.equal(b.amount,20000);assert.equal(b.terms.paid_amount,10000);assert.equal(b.payment_status,'unpaid');assert.equal(b.terms.deposit_status,'pending');
    await f.o.bookingAction(f.b.id,{action:'paid'});b=(await f.g.state()).bookings[0];assert.equal(b.terms.paid_amount,20000);assert.equal(b.payment_status,'owner_verified');
  }finally{f.database.db.close();}
});
test('automatic extension is audited and its limit is cumulative from the original checkout',async()=>{
  const f=await changeFixture({autoExtension:true,maxExtensionHours:2});try{
    const first=await proposal(f,f.g,'guest',{end:iso(start+90000000)});assert.equal(first.q.automatic,true);
    const b=(await f.g.state()).bookings[0];assert.equal(b.end,Math.floor((start+90000000)/1000));assert.equal(b.payment_status,'unpaid');
    const events=f.database.db.prepare("SELECT * FROM audit_events WHERE entity_id=? AND actor_id='system:rental-policy'").all(f.b.id);assert.equal(JSON.parse(events[0].action).action,'booking.change_accepted');
    const next=await proposal(f,f.g,'guest',{end:iso(start+3*3600000+86400000)},'over-limit');assert.equal(next.q.automatic,false);assert.equal((await f.g.state()).bookings[0].end,b.end);
    f.database.db.prepare('UPDATE property_policies SET mandate_until=unixepoch()-1 WHERE property_id=?').run(f.propertyId);
    const q=await f.g.bookingChangeQuote(f.b.id,'guest',{...f.request,end:iso(start+2*3600000+86400000)});assert.equal(q.automatic,false);
  }finally{f.database.db.close();}
});
test('rescheduling cleaning revokes old availability and requires a new worker application',async()=>{
  const f=await changeFixture();try{
    let state=await f.o.state(),j=state.jobs[0];await f.w.jobAction(j.id,{action:'apply'});state=await f.o.state();await f.o.jobAction(j.id,{action:'assign',applicationId:state.applications[0].id});
    const change=await proposal(f,f.g,'guest',{end:iso(start+2*86400000)});assert.equal(change.q.cleanerReconfirmation,true);await f.o.decideBookingChange(f.b.id,change.id,'owner',{action:'accept'});
    state=await f.o.state();j=state.jobs[0];assert.equal(j.status,'open');assert.equal(j.assigned_to,null);assert.equal(j.start,change.q.end);assert.equal(state.applications[0].status,'rejected');
    const publicJob=(await f.w.roleState('cleaner')).jobs[0];assert.equal(publicJob.address,null);
    await assert.rejects(f.o.jobAction(j.id,{action:'assign',applicationId:state.applications[0].id}),/недоступен/);
    await f.w.jobAction(j.id,{action:'apply'});state=await f.o.state();await f.o.jobAction(j.id,{action:'assign',applicationId:state.applications[0].id});assert.equal((await f.w.state()).jobs[0].assigned_to,'w');
  }finally{f.database.db.close();}
});
test('checkout report, maintenance and missing consent block changes without freeing the property',async()=>{
  const f=await changeFixture();try{
    const q=await f.g.bookingChangeQuote(f.b.id,'guest',{...f.request,end:iso(start+90000000)});
    await assert.rejects(f.g.proposeBookingChange(f.b.id,'guest',{...f.request,acceptTerms:false,end:iso(start+90000000),requestKey:'no-consent',expectedAmount:q.amount,baseVersion:q.baseVersion,policyVersion:q.policyVersion,reason:'Test'}),/согласие/);
    await f.o.readinessAction(f.propertyId,{expectedVersion:1,readiness:'maintenance',note:'Lock repair',bookings:'keep'});
    await assert.rejects(f.g.bookingChangeQuote(f.b.id,'guest',{...f.request,end:iso(start+90000000)}),/закрыты/);
    f.database.db.prepare('UPDATE booking_terms SET checkout_reported_at=unixepoch() WHERE booking_id=?').run(f.b.id);
    await assert.rejects(f.g.bookingChangeQuote(f.b.id,'guest',{...f.request,end:iso(start+90000000)}),/сообщения о выезде/);
  }finally{f.database.db.close();}
});
test('nightly changes bill early arrival and late checkout by started hours without switching tariff',async()=>{
  const f=await rentalFixture();try{
    const day=new Date(Date.now()+7*86400000+18000000).toISOString().slice(0,10),next=new Date(Date.now()+8*86400000+18000000).toISOString().slice(0,10),start=day+'T14:00:00+05:00',end=next+'T12:00:00+05:00';
    const b=await f.g.createBooking({propertyId:f.propertyId,start,end,billingMode:'nightly',guests:1,requestKey:'nightly-change',acceptTerms:true});await f.o.bookingAction(b.id,{action:'confirm',cleaningFee:3000});
    const q=await f.o.bookingChangeQuote(b.id,'owner',{start:day+'T12:30:00+05:00',end:next+'T13:01:00+05:00',billingMode:'nightly'});
    assert.equal(q.billingMode,'nightly');assert.equal(q.units,1);assert.equal(q.extraHours,4);assert.equal(q.extraRate,2000);assert.equal(q.amount,17000);
    const change=await f.o.proposeBookingChange(b.id,'owner',{start:day+'T12:30:00+05:00',end:next+'T13:01:00+05:00',billingMode:'nightly',requestKey:'nightly-early-late',reason:'Early arrival and late checkout',expectedAmount:q.amount,baseVersion:q.baseVersion,policyVersion:q.policyVersion,acceptTerms:true});
    await f.g.decideBookingChange(b.id,change.id,'guest',{action:'accept'});assert.equal((await f.g.state()).bookings[0].amount,17000);
  }finally{f.database.db.close();}
});
test('account payment preferences are private, versioned and do not grant administrator rights',async()=>{
 const f=await rentalFixture();try{
  assert.equal((await f.g.accountState()).settings.version,0);
  await f.g.saveAccountSettings({paymentProvider:'kaspi',paymentNotifications:false,expectedVersion:0,platformAdmin:true});
  assert.equal((await f.g.accountState()).settings.payment_provider,'kaspi');assert.equal((await f.o.accountState()).settings.payment_provider,'undecided');
  await assert.rejects(f.g.saveAccountSettings({paymentProvider:'halyk',paymentNotifications:true,expectedVersion:0}),e=>e.status===409);
  await assert.rejects(f.g.listUsers(false,{platformAdmin:true}),e=>e.status===403);
  await f.g.notify('g','Payment test','paid:pref-test','guest').run();await f.g.notify('g','Booking test','confirmed:pref-test','guest').run();
  const notifications=(await f.g.roleState('guest')).notifications;assert.equal(notifications.some(n=>n.dedupe==='guest:paid:pref-test'),false);assert.equal(notifications.some(n=>n.dedupe==='guest:confirmed:pref-test'),true);
  const admins=await f.o.listUsers(true,{role:'cleaner'});assert.equal(admins.users.length,1);assert.deepEqual(admins.users[0].roles,['cleaner']);assert.equal(admins.users[0].password,undefined);
  assert.equal((await f.o.listUsers(true,{search:'%'})).users.length,0);
  // «Настоящие / Тестовые» (2026-12-14): the filter and the counts of both worlds.
  const all=await f.o.listUsers(true,{});const id=all.users[0].id;
  f.database.db.prepare('UPDATE profiles SET synthetic=1 WHERE id=?').run(id);
  const real=await f.o.listUsers(true,{kind:'real'}),fake=await f.o.listUsers(true,{kind:'test'});
  assert.equal(fake.total,1);assert.equal(fake.users[0].id,id);assert.equal(real.total,all.total-1);assert.equal(real.users.some(u=>u.id===id),false);
  assert.deepEqual([real.counts.real,real.counts.test],[all.total-1,1]);assert.equal(real.counts.realWeek,all.total-1);
  await assert.rejects(f.o.listUsers(true,{kind:'fake'}),e=>e.status===400);
 }finally{f.database.db.close();}
});
test('date and quote rules include midnight and started daily periods',()=>{
  assert.throws(()=>interval(iso(start),iso(start-1)));
  assert.throws(()=>interval('invalid',iso(start)));
  assert.equal(quote(10000,100,86500),10000);
  assert.equal(quote(10000,100,86501),20000);
});
test('an incomplete worker application is rejected',async()=>{
  // Q-295: districts and schedule are «Условия» on the map now; experience is still asked.
  await assert.rejects(other.saveProfile({name:'Other',contact:'test',city:'Павлодар',roles:['cleaner']}),/опыт уборки/);
});
test('only owner role creates property; public catalog hides exact address',async()=>{
  const body={title:'Test apartment',city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS',description:'Test rules',price:10000,rooms:1,capacity:2,cleaningMinutes:90};
  await assert.rejects(guest.createProperty(body),/роль/);
  property=(await owner.createProperty(body)).id;
  const state=await guest.state();assert.equal(state.properties.length,1);assert.equal(state.properties[0].address,undefined);assert.equal(state.ownProperties.length,0);
});
test('booking retries are idempotent and hide address before confirmation',async()=>{
  const request={propertyId:property,start:iso(start),end:iso(start+86400000),guests:2,requestKey:'request-1'};
  const first=await guest.createBooking(request),repeat=await guest.createBooking(request);booking=first.id;
  assert.equal(first.id,repeat.id);assert.equal((await guest.state()).bookings[0].address,null);
});
test('SQL rejects simultaneous interval and cleaning buffer conflicts',async()=>{
  await assert.rejects(guest.createBooking({propertyId:property,start:iso(start+86400000),end:iso(start+90000000),guests:1,requestKey:'overlap'}),error=>error.status===409);
  assert.throws(()=>db.db.prepare("INSERT INTO bookings SELECT 'race-test',property_id,guest_id,start,end,occupied_until,guests,amount,status,expires_at,payment_status,'race-test',created_at FROM bookings WHERE id=?").run(booking),/booking_overlap/);
  const r=await guest.createBooking({propertyId:property,start:iso(start+86400000+90*60000),end:iso(start+3*86400000),guests:1,requestKey:'boundary'});
  assert.ok(r.id);
});
test('other users cannot read or confirm a booking',async()=>{
  assert.equal((await other.state()).bookings.length,0);
  await assert.rejects(other.bookingAction(booking,{action:'confirm'}),/не найдена/);
  await assert.rejects(guest.bookingAction(booking,{action:'paid'}),/недоступно/);
});
test('confirmation and automatic cleaning job are persisted together',async()=>{
  await owner.bookingAction(booking,{action:'confirm',cleaningFee:4000});
  const state=await owner.state();job=state.jobs.find(j=>j.booking_id===booking).id;
  assert.equal(state.bookings.find(b=>b.id===booking).status,'confirmed');
  assert.equal((await guest.state()).bookings.find(b=>b.id===booking).address,'PRIVATE ADDRESS');
});
test('workers see conditions but no address before assignment',async()=>{
  const state=await worker.state();assert.equal(state.jobs[0].address,null);assert.equal(state.jobs[0].owner_contact,null);
  await worker.jobAction(job,{action:'apply'});await worker.jobAction(job,{action:'apply'});
  assert.equal((await owner.state()).applications.length,1);
});
test('assignment checks permissions and cannot be overwritten',async()=>{
  const a=(await owner.state()).applications[0];
  await assert.rejects(other.jobAction(job,{action:'assign',applicationId:a.id}),/доступа/);
  await owner.jobAction(job,{action:'assign',applicationId:a.id});
  await assert.rejects(owner.jobAction(job,{action:'assign',applicationId:a.id}));
  assert.equal((await worker.state()).jobs[0].address,'PRIVATE ADDRESS');
});
test('overlapping assignments are rejected in SQL',async()=>{
  const j=(await owner.state()).jobs[0];
  const secondProperty=(await owner.createProperty({title:'Second assignment property',city:'Павлодар',district:'Центр',address:'PRIVATE SECOND ADDRESS',description:'Test',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
  const otherJob=(await owner.createJob({propertyId:secondProperty,start:iso(j.start*1000),end:iso(j.end*1000),fee:2000,description:'Second job'})).id;
  // The response itself is refused first (Q-426); the SQL guard still holds an application that got in another way.
  await assert.rejects(worker.jobAction(otherJob,{action:'apply'}),/Это время занято вашей уборкой/);
  const cleaner=(await owner.state()).applications.find(a=>a.job_id===j.id)?.user_id||j.assigned_to;
  await owner.query("INSERT INTO applications VALUES ('overlap-app',?,?,'pending',?)",otherJob,cleaner,Math.floor(Date.now()/1000)).run();
  const a=(await owner.state()).applications.find(a=>a.job_id===otherJob);
  await assert.rejects(owner.jobAction(otherJob,{action:'assign',applicationId:a.id}),/cleaner_overlap/);
  assert.equal((await owner.state()).jobs.find(j=>j.id===otherJob).assigned_to,null);
});
test('report requires started work and completed checklist; owner accepts result',async()=>{
  await assert.rejects(worker.jobAction(job,{action:'start'}),/не раньше/);
  await owner.query('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?',Math.floor(Date.now()/1000)-600,Math.floor(Date.now()/1000)+3600,Math.floor(Date.now()/1000)+9000,booking).run();
  await owner.query('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?',Math.floor(Date.now()/1000)+3600,Math.floor(Date.now()/1000)+9000,job).run();
  await owner.bookingAction(booking,{action:'checkout'});
  await worker.jobAction(job,{action:'start'});
  await assert.rejects(worker.jobAction(job,{action:'submit',checklist:[true],report:'Test'}),/пункты/);
  await worker.jobAction(job,{action:'submit',checklist:[true,true,true,true],report:'Cleaning complete'});
  await assert.rejects(guest.jobAction(job,{action:'approve'}),/доступа/);
  await owner.jobAction(job,{action:'approve'});
  assert.equal((await worker.state()).jobs.find(j=>j.id===job).status,'completed');
});
test('owner payment verification and cancellation preserve the audit trail',async()=>{
  const t=start+8*86400000,key=(await guest.createBooking({propertyId:property,start:iso(t),end:iso(t+86400000),guests:1,requestKey:'payment-test'})).id;
  await owner.bookingAction(key,{action:'confirm'});
  await owner.bookingAction(key,{action:'paid'});assert.equal((await guest.state()).bookings.find(b=>b.id===key).payment_status,'owner_verified');
  await guest.bookingAction(key,{action:'cancel'});assert.equal((await owner.state()).bookings.find(b=>b.id===key).status,'cancelled');
  assert.ok(db.db.prepare('SELECT COUNT(*) count FROM audit_events').get().count>10);
});
test('expired holds stop blocking the calendar and cannot be confirmed',async()=>{
  const t=start+10*86400000, b=await guest.createBooking({propertyId:property,start:iso(t),end:iso(t+86400000),guests:1,requestKey:'expire'});
  await guest.query('UPDATE bookings SET expires_at=? WHERE id=?',1,b.id).run();
  await assert.rejects(owner.bookingAction(b.id,{action:'confirm'}),/истёк/);
  const r=await guest.createBooking({propertyId:property,start:iso(t),end:iso(t+86400000),guests:1,requestKey:'after-expiry'});assert.ok(r.id);
});
test('demo data is isolated and seeding is idempotent',async()=>{
  const d=new RentalService(db,'demo-user');await d.demo();await d.demo();
  assert.equal((await d.state()).ownProperties.length,2);
  assert.equal((await guest.state()).properties.filter(p=>p.demo_owner).length,0);
});

test('catalogue whitelist exposes published facts without contacts, addresses or demo data',async()=>{
  const catalog=await new RentalService(db,'').publicCatalog();
  assert.ok(catalog.properties.some(p=>p.id===property));
  for(const p of catalog.properties){for(const key of ['address','owner_id','contact','owner_contact','demo_owner'])assert.equal(p[key],undefined);}
  assert.equal(catalog.properties.some(p=>p.title.includes('набережной')),false);
});

test('a quote makes no reservation, and a changed price must be reviewed before booking',async()=>{
  const isolated=new D1(),o=new RentalService(isolated,'o'),g=new RentalService(isolated,'g');
  await o.saveProfile({name:'Owner',contact:'test',city:'Павлодар',roles:['owner']});
  await g.saveProfile({name:'Guest',contact:'test',city:'Павлодар',roles:['guest']});
  const propertyId=(await o.createProperty({title:'Quote test',city:'Павлодар',district:'Центр',address:'private',description:'rules',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
  const body={propertyId,start:iso(start),end:iso(start+86400000+60000),guests:2,requestKey:'review-price'};
  const quoted=await g.bookingQuote(body);
  assert.equal(quoted.amount,20000);assert.equal(quoted.periods,2);
  assert.equal(isolated.db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);
  assert.equal(quoted.occupiedUntil,quoted.end+90*60);
  await o.query('UPDATE properties SET price=12000 WHERE id=?',propertyId).run();
  await assert.rejects(g.createBooking({...body,expectedAmount:quoted.amount}),e=>e.status===409);
  assert.equal(isolated.db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);
  const updated=await g.bookingQuote(body);assert.equal(updated.amount,24000);
  await g.createBooking({...body,expectedAmount:updated.amount});
  await assert.rejects(g.bookingQuote(body),e=>e.status===409);
  isolated.db.close();
});

test('quotes respect independent cleaning tasks and reject private demo objects',async()=>{
  const t=start+25*86400000;
  await owner.createJob({propertyId:property,start:iso(t),end:iso(t+3600000),fee:1000,description:'Preparation'});
  await assert.rejects(guest.bookingQuote({propertyId:property,start:iso(t-3600000),end:iso(t-60000),guests:1}),e=>e.status===409);
  const q=await guest.bookingQuote({propertyId:property,start:iso(t+3600000),end:iso(t+7200000),guests:1});assert.ok(q.amount>0);
  const hidden=(await new RentalService(db,'demo-user').state()).ownProperties[0];
  await assert.rejects(guest.bookingQuote({propertyId:hidden.id,start:iso(t),end:iso(t+3600000),guests:1}),e=>e.status===404);
});

test('operational overview separates roles, expired holds and reports awaiting acceptance',()=>{
  const now=10000,data={bookings:[
    {id:'pending',owner_id:'owner',guest_id:'guest',status:'requested',expires_at:11000,start:12000,end:15000,title:'Home'},
    {id:'expired',owner_id:'owner',guest_id:'guest',status:'requested',expires_at:9000,start:12000,end:15000,title:'Home'},
    {id:'foreign',owner_id:'other',guest_id:'other',status:'confirmed',start:12000,end:15000,title:'Private'}],
    jobs:[{id:'late',owner_id:'owner',assigned_to:'cleaner',status:'assigned',start:8000,end:9000,title:'Home'},
      {id:'report',owner_id:'owner',assigned_to:'cleaner',status:'submitted',start:8000,end:9000,title:'Home'},
      {id:'foreign',owner_id:'other',assigned_to:'other',status:'in_progress',start:8000,end:9000,title:'Private'}],notifications:[]};
  const ownerView=operationOverview(data,'owner','owner',now),guestView=operationOverview(data,'guest','guest',now),cleanerView=operationOverview(data,'cleaner','cleaner',now);
  assert.equal(ownerView.activeBookings,1);assert.equal(ownerView.attention.length,3);
  assert.equal(guestView.attention.length,0);assert.equal(guestView.activeJobs,0);assert.equal(guestView.upcoming.length,1);
  assert.equal(cleanerView.activeBookings,0);assert.equal(cleanerView.attention.length,1);
  assert.equal(cleanerView.upcoming[0].title,'Отчёт ожидает приёмки');assert.equal(cleanerView.upcoming[0].urgent,false);
  assert.equal(JSON.stringify([ownerView,guestView,cleanerView]).includes('Private'),false);
});

async function rentalFixture(){
  const database=new D1(),o=new RentalService(database,'o'),g=new RentalService(database,'g'),w=new RentalService(database,'w'),stranger=new RentalService(database,'stranger');
  await o.saveProfile({name:'Owner',contact:'test',city:'Павлодар',roles:['owner']});
  await g.saveProfile({name:'Guest',contact:'test',city:'Павлодар',roles:['guest']});
  await w.saveProfile({name:'Cleaner',contact:'test',city:'Павлодар',roles:['cleaner'],districts:'Центр',experience:'test',availability:'test'});
  const propertyId=(await o.createProperty({title:'Lifecycle test',city:'Павлодар',district:'Центр',address:'PRIVATE',description:'test',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
  const policy={expectedVersion:0,dailyPrice:10000,hourlyPrice:2000,minHours:2,nightlyPrice:9000,checkinTime:'14:00',checkoutTime:'12:00',deposit:15000,houseRules:'Без курения. До двух гостей.',autoConfirm:false,cleaningFee:3000,cleaningBudget:4000};
  await o.savePolicy(propertyId,policy);
  return {database,o,g,w,stranger,propertyId,policy};
}
test('anonymous search checks hourly pricing, guest counts and cleaning buffers without exposing private data',async()=>{
 const f=await rentalFixture();try{
  const publicService=new RentalService(f.database,''),start=Date.now()+3*86400000,end=start+2*3600000;
  const filters={city:'павлодар',mode:'hourly',start:iso(start),end:iso(end),guests:'2'};
  const initial=await publicService.publicSearch(filters),p=initial.properties.find(p=>p.id===f.propertyId);
  assert.ok(p);assert.equal(p.estimate.amount,4000);assert.equal(initial.availabilityChecked,true);
  for(const field of ['address','owner_id','owner_contact','operation','escalation_contact'])assert.equal(p[field],undefined);
  assert.ok(!JSON.stringify(initial).includes('PRIVATE'));assert.equal(p.policy.cleaning_budget,undefined);
  assert.equal((await publicService.publicSearch({...filters,guests:'50'})).properties.length,0);
  assert.equal((await publicService.publicSearch({...filters,end:iso(start+3600000)})).properties.length,0);
  assert.equal(f.database.db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);
  const body={propertyId:f.propertyId,start:iso(start),end:iso(end),guests:2,billingMode:'hourly'},quote=await f.g.bookingQuote(body);
  await f.g.createBooking({...body,requestKey:'public-search-hold',expectedAmount:quote.amount,expectedPolicyVersion:quote.policy.version,acceptTerms:true});
  assert.ok(!(await publicService.publicSearch(filters)).properties.some(p=>p.id===f.propertyId));
  assert.ok(!(await publicService.publicSearch({...filters,start:iso(end+30*60000),end:iso(end+180*60000)})).properties.some(p=>p.id===f.propertyId));
  assert.ok((await publicService.publicSearch({...filters,start:iso(end+90*60000),end:iso(end+210*60000)})).properties.some(p=>p.id===f.propertyId));
  f.database.db.prepare('UPDATE bookings SET expires_at=0').run();assert.ok((await publicService.publicSearch(filters)).properties.some(p=>p.id===f.propertyId));
  await assert.rejects(publicService.publicSearch({...filters,mode:'invalid'}),e=>e.status===400);
 }finally{f.database.db.close();}
});

test('anonymous media can read only photos attached to published non-demo listings',async()=>{
 const f=await rentalFixture();try{
  const publicService=new RentalService(f.database,''),photoId=(await f.o.uploadMedia({kind:'property',data:photo})).id,avatar=(await f.o.uploadMedia({kind:'avatar',data:photo})).id,body=listingBody([photoId]);
  const listing=await f.o.saveListing(null,body);await assert.rejects(publicService.publicMedia(photoId),e=>e.status===404);await assert.rejects(publicService.publicMedia(avatar),e=>e.status===404);
  await f.o.saveListing(listing.id,{...body,published:true,expectedVersion:1,policyVersion:1});assert.match((await publicService.publicMedia(photoId)).data,/^data:image\/jpeg;base64,/);
  await f.o.saveListing(listing.id,{...body,published:false,expectedVersion:2,policyVersion:2});await assert.rejects(publicService.publicMedia(photoId),e=>e.status===404);
 }finally{f.database.db.close();}
});

test('additional role onboarding preserves profiles and cannot replace another account or grant admin access',async()=>{
 const f=await rentalFixture();try{
  await f.g.connectRole('owner',{roles:['admin'],userId:'o'});await f.g.connectRole('owner',{});let p=await f.g.profile();assert.deepEqual(new Set(JSON.parse(p.roles)),new Set(['guest','owner']));assert.equal(JSON.parse(p.roles).length,2);assert.equal((await f.o.profile()).name,'Owner');
  await assert.rejects(f.g.connectRole('cleaner',{}),e=>e.status===400);await assert.rejects(f.g.connectRole('admin',{}),e=>e.status===403);
  await f.g.connectRole('cleaner',{districts:'Центр',experience:'Уборка квартир',availability:'По выходным'});p=await f.g.profile();assert.deepEqual(new Set(JSON.parse(p.roles)),new Set(['guest','owner','cleaner']));
  await f.g.connectRole('guest',{city:'Другой город',name:'Changed'});p=await f.g.profile();assert.equal(p.name,'Guest');assert.equal(p.city,'Павлодар');assert.equal(p.districts,'Центр');
  await f.w.connectRole('owner',{});assert.equal((await f.w.profile()).experience,'test');assert.ok(JSON.parse((await f.w.profile()).roles).includes('guest'));
 }finally{f.database.db.close();}
});

test('chat uses server configuration regardless of legacy consent while enforcing enrolled roles',async()=>{
 const f=await rentalFixture(),originalFetch=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json({output:[{type:'message',content:[{type:'output_text',text:'Проверенный тестовый ответ.'}]}]});};
 try{
  const config={OPENAI_API_KEY:'synthetic-test-key',OPENAI_MODEL:'gpt-6-luna'};
  await assert.rejects(f.g.chat({role:'owner',text:'Покажи чужие квартиры',aiConsent:true},config),e=>e.status===403);assert.equal(calls,0);
  await saveAIDataPermission(f.g,{allowed:true,policyVersion:AI_DATA_POLICY_VERSION,expectedVersion:0});
  const automatic=await f.g.chat({role:'guest',text:'Привет',aiConsent:false},config);assert.equal(automatic.mode,'model');assert.equal(calls,1);
  const model=await f.g.chat({role:'guest',text:'Как снять жильё?'},config);assert.equal(model.mode,'model');assert.equal(calls,2);assert.equal(model.text,'Проверенный тестовый ответ.');
  assert.equal((await f.g.roleState('guest')).messages.length,4);assert.equal((await f.o.roleState('owner')).messages.length,0);
 }finally{globalThis.fetch=originalFetch;f.database.db.close();}
});

test('declaring every role does not grant access to another owner property or booking',async()=>{
  const f=await rentalFixture();try{
    await f.stranger.saveProfile({name:'Stranger',contact:'test',city:'Павлодар',roles:['guest','owner','cleaner'],districts:'test',experience:'test',availability:'test'});
    await assert.rejects(f.stranger.savePolicy(f.propertyId,{...f.policy,expectedVersion:1}),e=>e.status===404);
    await assert.rejects(f.stranger.readinessAction(f.propertyId,{readiness:'ready',expectedVersion:1,inspected:true,note:'test'}),e=>e.status===404);
    const b=await f.g.createBooking({propertyId:f.propertyId,start:iso(start),end:iso(start+86400000),guests:1,requestKey:'private',acceptTerms:true,expectedPolicyVersion:1});
    await assert.rejects(f.stranger.bookingAction(b.id,{action:'confirm',cleaningFee:0}),e=>e.status===404);
    assert.equal((await f.stranger.state()).bookings.length,0);
    assert.equal((await f.stranger.state()).ownProperties.length,0);
    assert.equal((await f.stranger.state()).messages.length,0);
    const catalog=await f.stranger.publicCatalog();assert.equal(catalog.properties[0].policy.cleaning_budget,undefined);assert.equal(catalog.properties[0].policy.cleaning_fee,undefined);
  }finally{f.database.db.close();}
});
test('policy updates reject stale versions, invalid limits, and preserve quoted booking terms',async()=>{
  const f=await rentalFixture();try{
    const body={propertyId:f.propertyId,start:iso(start),end:iso(start+2*3600000),guests:1,billingMode:'hourly',requestKey:'snapshot'},q=await f.g.bookingQuote(body);
    assert.equal(q.amount,4000);assert.equal(q.policy.deposit,15000);
    await assert.rejects(f.g.createBooking({...body,expectedAmount:q.amount,expectedPolicyVersion:1}),/согласие/);
    const b=await f.g.createBooking({...body,expectedAmount:q.amount,expectedPolicyVersion:1,acceptTerms:true});
    await f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:1,deposit:20000,houseRules:'Новые правила'});
    await assert.rejects(f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:1,dailyPrice:99999}),e=>e.status===409);
    assert.equal(f.database.db.prepare('SELECT price FROM properties WHERE id=?').get(f.propertyId).price,10000);
    await assert.rejects(f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:2,cleaningBudget:2000}),/лимит/);
    const saved=(await f.g.state()).bookings.find(v=>v.id===b.id).terms;assert.equal(saved.deposit,15000);assert.equal(saved.house_rules,f.policy.houseRules);assert.equal(saved.amount,4000);
    const later={...body,start:iso(start+86400000),end:iso(start+86400000+7200000),requestKey:'stale-review',acceptTerms:true,expectedAmount:q.amount,expectedPolicyVersion:1};
    await assert.rejects(f.g.createBooking(later),e=>e.status===409);
  }finally{f.database.db.close();}
});
test('hourly minimum, started hours and Kazakhstan nightly checkout times affect billing',()=>{
  const policy={...defaultPolicy,hourly_price:2000,min_hours:2,nightly_price:9000};
  assert.throws(()=>rentalPrice(10000,policy,100,100+7199,'hourly'),/Минимальная/);
  assert.equal(rentalPrice(10000,policy,100,100+7201,'hourly').amount,6000);
  const s=Date.parse('2026-11-01T14:00:00+05:00')/1000,e=Date.parse('2026-11-03T12:00:00+05:00')/1000;
  assert.equal(rentalPrice(10000,policy,s,e,'nightly').amount,18000);
  assert.throws(()=>rentalPrice(10000,policy,s,e+60,'nightly'),/выезд в 12:00/);
  assert.throws(()=>rentalPrice(10000,defaultPolicy,s,e,'hourly'),/выключена/);
});
test('automatic confirmation is delegated, audited as system, and does not mark payments received',async()=>{
  const f=await rentalFixture();try{
    // The autopilot confirms only for an owner with Kaspi (queue Q-468).
    f.database.db.prepare("INSERT INTO payout_details(user_id,phone,recipient,updated_at) VALUES ('o','+77011234567','Test',?)").run(Math.floor(Date.now()/1000));
    await f.o.savePolicy(f.propertyId,{...f.policy,expectedVersion:1,autoConfirm:true});
    const b=await f.g.createBooking({propertyId:f.propertyId,start:iso(start),end:iso(start+86400000),guests:1,requestKey:'auto',acceptTerms:true,expectedPolicyVersion:2});
    const state=await f.o.state(),saved=state.bookings.find(v=>v.id===b.id);
    assert.equal(saved.status,'confirmed');assert.equal(saved.payment_status,'unpaid');assert.equal(saved.terms.deposit_status,'pending');
    assert.equal(state.jobs.find(v=>v.booking_id===b.id).fee,3000);
    const event=f.database.db.prepare("SELECT * FROM audit_events WHERE entity_id=? AND actor_id='system:rental-policy'").get(b.id),details=JSON.parse(event.action);
    assert.equal(details.action,'booking.confirmed');assert.equal(details.onBehalfOf,'o');assert.equal(details.policyVersion,2);
    await assert.rejects(new RentalService(f.database,'o',{propertyId:f.propertyId,policyVersion:2}).bookingAction(b.id,{action:'paid'}),e=>e.status===403);
  }finally{f.database.db.close();}
});
async function occupiedFixture(){
  const f=await rentalFixture();
  const b=await f.g.createBooking({propertyId:f.propertyId,start:iso(start),end:iso(start+86400000),guests:1,requestKey:'stay',acceptTerms:true});
  await f.o.bookingAction(b.id,{action:'confirm',cleaningFee:3000});
  const t=Math.floor(Date.now()/1000);f.database.db.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(t-600,t+3600,t+9000,b.id);
  const j=(await f.o.state()).jobs[0];f.database.db.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(t+3600,t+9000,j.id);await f.w.jobAction(j.id,{action:'apply'});const a=(await f.o.state()).applications[0];await f.o.jobAction(j.id,{action:'assign',applicationId:a.id});
  return {...f,b,j,t};
}
test('check-in requires ready premises, owner-verified payment and the agreed deposit',async()=>{
  const f=await occupiedFixture();try{
    await assert.rejects(f.g.bookingAction(f.b.id,{action:'checkin'}),e=>e.status===403);
    await assert.rejects(f.o.bookingAction(f.b.id,{action:'checkin'}),/оплату/);
    await f.o.bookingAction(f.b.id,{action:'paid'});
    await assert.rejects(f.o.bookingAction(f.b.id,{action:'checkin'}),/депозит/);
    await f.o.bookingAction(f.b.id,{action:'deposit_received'});
    await assert.rejects(f.o.bookingAction(f.b.id,{action:'checkin'}),/ждёт уборки/);
    await assert.rejects(f.o.readinessAction(f.propertyId,{readiness:'ready',expectedVersion:1,note:'Проверено'}),/Подтвердите/);
    await f.o.readinessAction(f.propertyId,{readiness:'ready',expectedVersion:1,note:'Проверено',inspected:true});
    await f.o.bookingAction(f.b.id,{action:'checkin'});await f.o.bookingAction(f.b.id,{action:'checkin'});
    assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'occupied');
    await assert.rejects(f.g.bookingAction(f.b.id,{action:'cancel'}),/выезд/);
    await assert.rejects(f.o.readinessAction(f.propertyId,{readiness:'ready',expectedVersion:3,note:'Проверено',inspected:true}),/выезд/);
  }finally{f.database.db.close();}
});
// With «Выезд гостя» off only the owner frees the home; on (the default) the guest's «Я выехал» frees it at once (tests/owner-silence.test.mjs).
test('with «Выезд гостя» off a guest checkout report cannot release premises; cleaning and inspection gate readiness',async()=>{
  const f=await occupiedFixture();try{
    await saveRule(f.database,'o','owner',{rule:'guest_left',on:false});
    await f.g.bookingAction(f.b.id,{action:'report_checkout'});
    assert.equal((await f.o.state()).bookings[0].status,'confirmed');
    f.database.db.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(f.t,f.t+5400,f.j.id);
    await assert.rejects(f.w.jobAction(f.j.id,{action:'start'}),/checkout_required/);
    await assert.rejects(f.g.bookingAction(f.b.id,{action:'checkout'}),e=>e.status===403);
    await f.o.bookingAction(f.b.id,{action:'checkout'});await f.o.bookingAction(f.b.id,{action:'checkout'});
    assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'awaiting_cleaning');
    await f.w.jobAction(f.j.id,{action:'start'});assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'cleaning');
    await f.w.jobAction(f.j.id,{action:'submit',checklist:[true,true,true,true],report:'Чисто, всё проверено'});
    assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'inspection');
    await f.o.jobAction(f.j.id,{action:'approve'});assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'ready');
  }finally{f.database.db.close();}
});
test('accepting a cleaning report never clears an owner maintenance block',async()=>{
  const f=await occupiedFixture();try{
    await f.o.bookingAction(f.b.id,{action:'checkout'});await f.w.jobAction(f.j.id,{action:'start'});
    await f.w.jobAction(f.j.id,{action:'submit',checklist:[true,true,true,true],report:'Обнаружена протечка'});
    const op=(await f.o.state()).ownProperties[0].operation;
    await f.o.readinessAction(f.propertyId,{readiness:'maintenance',expectedVersion:op.version,note:'Протечка'});
    await f.o.jobAction(f.j.id,{action:'approve'});
    assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'maintenance');
    await assert.rejects(f.g.bookingQuote({propertyId:f.propertyId,start:iso(start+3*86400000),end:iso(start+4*86400000),guests:1}),e=>e.status===409);
  }finally{f.database.db.close();}
});

test('workspace state requires an identified role and scopes multi-role accounts',async()=>{
  const f=await rentalFixture();try{
    await assert.rejects(f.o.roleState(null),e=>e.status===403);
    await assert.rejects(f.o.roleState('admin'),e=>e.status===403);
    await assert.rejects(f.g.roleState('owner'),e=>e.status===403);
    await f.o.saveProfile({name:'Owner',contact:'test',city:'Павлодар',roles:['owner','guest','cleaner'],districts:'Центр',experience:'test',availability:'test'});
    await f.g.createBooking({propertyId:f.propertyId,start:iso(start),end:iso(start+86400000),guests:1,requestKey:'scoped',acceptTerms:true});
    await f.o.createJob({propertyId:f.propertyId,start:iso(start+3*86400000),end:iso(start+3*86400000+3600000),fee:3000,description:'test'});
    const ownJob=(await f.o.state()).jobs[0];
    await f.o.notify('o','Private owner event','test','owner').run();
    await f.o.notify('o','Guest event','test','guest').run();
    await f.o.query('INSERT INTO notifications VALUES (?,?,?,?,?,?)','legacy-owner','o','Legacy owner event','overdue:'+ownJob.id,0,1).run();
    const ownerState=await f.o.roleState('owner'),guestState=await f.o.roleState('guest'),cleanerState=await f.o.roleState('cleaner');
    assert.equal(ownerState.ownProperties.length,1);assert.equal(ownerState.bookings.length,1);assert.equal(ownerState.properties.length,0);
    assert.equal(guestState.ownProperties.length,0);assert.equal(guestState.jobs.length,0);assert.equal(guestState.bookings.length,0);assert.equal(guestState.properties.length,1);
    assert.equal(cleanerState.ownProperties.length,0);assert.equal(cleanerState.bookings.length,0);assert.equal(cleanerState.properties.length,0);
    assert.deepEqual(Object.keys(guestState.workspaces),['guest']);
    assert.equal(cleanerState.jobs[0].address,null);assert.equal(cleanerState.jobs[0].owner_contact,null);
    assert.ok(ownerState.notifications.some(n=>n.body==='Private owner event'));assert.equal(guestState.notifications.some(n=>n.body==='Private owner event'),false);assert.equal(cleanerState.notifications.some(n=>n.body==='Legacy owner event'),false);
  }finally{f.database.db.close();}
});
test('workspace command permissions cannot be expanded by body role or claimed owner ID',async()=>{
  const f=await rentalFixture();try{
    await assert.rejects(f.g.authorizeWorkspace('guest','properties',{role:'owner',userId:'o'}),e=>e.status===403);
    await assert.rejects(f.o.authorizeWorkspace('owner','bookings',{role:'guest'}),e=>e.status===403);
    await assert.rejects(f.w.authorizeWorkspace('cleaner','jobs/test',{action:'approve',role:'owner'}),e=>e.status===403);
    assert.equal(await f.w.authorizeWorkspace('cleaner','jobs/test',{action:'submit'}),'cleaner');
  }finally{f.database.db.close();}
});

test('assistant policy is server-owned and ignores legacy per-role preferences',async()=>{
 const f=await rentalFixture();try{
  f.database.db.prepare('INSERT INTO assistant_preferences VALUES (?,?,?,?,?)').run('owner','owner',JSON.stringify({mode:'reactive',leadMinutes:1440,quietEnabled:true}),7,1);
  const ownerState=await f.o.roleState('owner'),guestState=await f.g.roleState('guest');
  assert.deepEqual(ownerState.assistantSettings,defaultAssistantSettings);assert.deepEqual(guestState.assistantSettings,defaultAssistantSettings);
  await assert.rejects(f.o.saveAssistantSettings('owner',{mode:'reactive'}),e=>e.status===410);
  await assert.rejects(f.g.saveAssistantSettings('owner',{}),e=>e.status===403);
  assert.equal(f.database.db.prepare('SELECT COUNT(*) n FROM bookings').get().n,0);
 }finally{f.database.db.close();}
});

test('assistant quiet hours span midnight, with explicit urgent exceptions and a reactive mode',()=>{
  const t=Date.parse('2026-11-01T23:00:00+05:00')/1000,settings={...defaultAssistantSettings,quietEnabled:true};
  const ordinary={profile:{id:'owner'},ownProperties:[],bookings:[],jobs:[]};
  assert.equal(assistantBrief(ordinary,'owner',settings,t).automatic,false);
  const overdue={...ordinary,bookings:[{id:'stay',property_id:'p',title:'Home',status:'confirmed',start:t-7200,end:t-60,terms:{actual_checkout:null}}]};
  assert.equal(assistantBrief(overdue,'owner',settings,t).prompts[0].id,'checkout:stay');
  assert.equal(assistantBrief(overdue,'owner',{...settings,urgentInQuiet:false},t).automatic,false);
  assert.equal(assistantBrief(overdue,'owner',{...settings,mode:'reactive'},t).automatic,false);
  assert.equal(assistantBrief(ordinary,'owner',settings,Date.parse('2026-11-02T08:00:00+05:00')/1000).quiet,false);
});
test('assistant detects overdue checkout without freeing the apartment or asserting completion',async()=>{
  const f=await occupiedFixture();try{
    f.database.db.prepare('UPDATE bookings SET end=?,occupied_until=? WHERE id=?').run(f.t-60,f.t+5400,f.b.id);
    const state=await f.o.roleState('owner');assert.ok(state.assistantBrief.tasks.some(t=>t.id==='checkout:'+f.b.id&&t.priority===3));
    assert.ok(state.workspaces.owner.attention.some(e=>e.title==='Проверить фактический выезд'));
    assert.equal(state.workspaces.owner.activeBookings,1);
    assert.equal(state.bookings.find(b=>b.id===f.b.id).status,'confirmed');assert.equal(state.bookings.find(b=>b.id===f.b.id).terms.actual_checkout,null);
    assert.equal(state.assistantBrief.capabilities.modelActions,false);assert.equal(state.assistantBrief.capabilities.backgroundDelivery,false);
  }finally{f.database.db.close();}
});
test('assistant planning does not expose another role tasks and settings do not expand powers',async()=>{
  const f=await rentalFixture();try{
    await f.o.createJob({propertyId:f.propertyId,start:iso(start),end:iso(start+3600000),fee:3000,description:'Owner only'});
    const state=await f.g.roleState('guest');assert.equal(state.assistantBrief.tasks.some(t=>t.kind==='job'),false);
    await assert.rejects(f.g.saveAssistantSettings('guest',{role:'owner',allowPayments:true}),e=>e.status===410);
    const saved=await f.g.roleState('guest');assert.equal(saved.assistantSettings.allowPayments,undefined);
    await assert.rejects(f.g.authorizeWorkspace('guest','bookings/other',{action:'paid'}),e=>e.status===403);
  }finally{f.database.db.close();}
});

test('assistant remembers a future guest stay instead of proposing a new booking',()=>{
  const t=Date.parse('2026-11-01T12:00:00+05:00')/1000;
  const state={profile:{id:'guest'},bookings:[{id:'trip',property_id:'p',title:'Booked home',status:'confirmed',start:t+3*86400,end:t+4*86400,terms:{actual_checkout:null}}],jobs:[],ownProperties:[]};
  const brief=assistantBrief(state,'guest',defaultAssistantSettings,t);
  assert.equal(brief.tasks[0].id,'arrival:trip');assert.equal(brief.tasks[0].kind,'booking');assert.equal(brief.tasks.some(task=>task.id==='setup:trip'),false);
});


async function pendingStay(f,key='approval-stay'){
 return f.g.createBooking({propertyId:f.propertyId,start:iso(start),end:iso(start+86400000),guests:1,requestKey:key,acceptTerms:true});
}
async function getCard(service,role,kind){return (await service.roleState(role)).approvals.find(c=>c.kind===kind);}
const decision=(card,action='accept',extra={})=>({id:card.id,revision:card.revision,action,...extra});

test('approval inbox is role scoped, refuses forged/self decisions and closes a booking exactly once',async()=>{
 const f=await rentalFixture();try{
  const b=await pendingStay(f),card=await getCard(f.o,'owner','booking'),sent=await getCard(f.g,'guest','booking');
  assert.equal(card.entityId,b.id);assert.equal(card.canDecide,true);assert.equal(sent.canDecide,false);
  assert.equal((await f.w.roleState('cleaner')).approvals.length,0);
  await assert.rejects(f.g.decideApproval('guest',decision(sent)),e=>e.status===403);
  await assert.rejects(f.o.decideApproval('owner',{...decision(card),revision:'forged'}),e=>e.status===409);
  await f.stranger.saveProfile({name:'Stranger',contact:'test',city:'Test',roles:['owner']});
  await assert.rejects(f.stranger.decideApproval('owner',decision(card)),e=>e.status===409);
  await f.o.decideApproval('owner',decision(card,'accept',{cleaningFee:3000}));
  assert.equal((await f.g.state()).bookings[0].status,'confirmed');
  await assert.rejects(f.o.decideApproval('owner',decision(card)),e=>e.status===409);
  assert.equal((await f.o.state()).jobs.length,1);assert.equal((await f.o.roleState('owner')).approvals.length,0);
 }finally{f.database.db.close();}
});

test('booking rejection and expired or stale decisions cannot confirm a stay',async()=>{
 const f=await rentalFixture();try{
  const b=await pendingStay(f),card=await getCard(f.o,'owner','booking');
  f.database.db.prepare('UPDATE booking_terms SET version=version+1 WHERE booking_id=?').run(b.id);
  await assert.rejects(f.o.decideApproval('owner',decision(card)),e=>e.status===409);
  const current=await getCard(f.o,'owner','booking');await f.o.decideApproval('owner',decision(current,'reject'));
  assert.equal((await f.g.state()).bookings[0].status,'cancelled');assert.equal((await f.o.state()).jobs.length,0);
  assert.ok((await f.g.roleState('guest')).notifications.some(n=>n.body.includes('отклонил')));
  const second=await pendingStay(f,'expired-approval'),expired=await getCard(f.o,'owner','booking');
  f.database.db.prepare('UPDATE bookings SET expires_at=unixepoch()-1 WHERE id=?').run(second.id);
  await assert.rejects(f.o.decideApproval('owner',decision(expired)),e=>e.status===409);
 }finally{f.database.db.close();}
});

test('cleaner application decisions preserve consent and reject old job conditions',async()=>{
 const f=await rentalFixture();try{
  const j=await f.o.createJob({propertyId:f.propertyId,start:iso(start),end:iso(start+3600000),fee:3000,description:'Approval test'});
  await f.w.jobAction(j.id,{action:'apply'});const card=await getCard(f.o,'owner','application');
  await assert.rejects(f.w.decideApproval('cleaner',decision(await getCard(f.w,'cleaner','application'))),e=>e.status===403);
  f.database.db.prepare('UPDATE cleaning_jobs SET fee=3500 WHERE id=?').run(j.id);
  await assert.rejects(f.o.decideApproval('owner',decision(card)),e=>e.status===409);
  const fresh=await getCard(f.o,'owner','application');await f.o.decideApproval('owner',decision(fresh,'reject'));
  assert.equal((await f.w.state()).applications[0].status,'rejected');
  // The owner's «no» is final (Q-377, 2026-12-16): the same cleaner cannot respond again, and the old card stays decided.
  await assert.rejects(f.w.jobAction(j.id,{action:'apply'}),e=>e.status===409&&/уже отклонил/.test(e.message));
  await assert.rejects(f.o.decideApproval('owner',decision(fresh)),e=>e.status===409);
 }finally{f.database.db.close();}
});

test('cleaning timestamps survive service reload and report rework never restarts the clock',async()=>{
 const f=await rentalFixture();try{
  const j=await f.o.createJob({propertyId:f.propertyId,start:iso(start),end:iso(start+3600000),fee:3000,description:'Timer lifecycle'});
  await f.w.jobAction(j.id,{action:'apply'});await f.o.decideApproval('owner',decision(await getCard(f.o,'owner','application')));
  assert.equal((await f.w.state()).jobs[0].started_at,null);
  f.database.db.prepare('UPDATE cleaning_jobs SET start=unixepoch()-300,end=unixepoch()+1800 WHERE id=?').run(j.id);
  await f.w.jobAction(j.id,{action:'start'});const running=(await f.w.state()).jobs[0];assert.ok(running.started_at>0);
  await assert.rejects(f.w.jobAction(j.id,{action:'start'}),e=>e.status===409);
  assert.equal((await new RentalService(f.database,'w').state()).jobs[0].started_at,running.started_at);
  const report={action:'submit',checklist:[true,true,true,true],report:'All required work completed'};
  await f.w.jobAction(j.id,report);const submitted=(await f.w.state()).jobs[0];assert.ok(submitted.submitted_at>=running.started_at);
  const stopped=activity('job',submitted,submitted.submitted_at+300);assert.equal(stopped.phase,'stopped');assert.equal(stopped.elapsed,submitted.submitted_at-running.started_at);
  const card=await getCard(f.o,'owner','report');await assert.rejects(f.o.decideApproval('owner',decision(card,'reject',{reason:''})),/доработать/);
  await f.o.decideApproval('owner',decision(card,'reject',{reason:'Recheck the kitchen'}));
  const rework=(await f.w.state()).jobs[0];assert.equal(rework.started_at,running.started_at);assert.equal(rework.submitted_at,null);assert.equal(rework.status,'in_progress');
  assert.notEqual((await f.o.state()).ownProperties[0].operation.readiness,'ready');
  await f.w.jobAction(j.id,report);await assert.rejects(f.o.decideApproval('owner',decision(card)),e=>e.status===409);
  await f.o.decideApproval('owner',decision(await getCard(f.o,'owner','report')));
  const done=(await f.w.state()).jobs[0];assert.equal(done.status,'completed');assert.ok(done.completed_at>=done.submitted_at);assert.equal(done.started_at,running.started_at);
 }finally{f.database.db.close();}
});

test('with «Выезд гостя» off the guest checkout needs the owner, and a rejection keeps premises occupied',async()=>{
 const f=await rentalFixture();try{
  await saveRule(f.database,'o','owner',{rule:'guest_left',on:false});
  const b=await pendingStay(f);await f.o.bookingAction(b.id,{action:'confirm'});await f.o.bookingAction(b.id,{action:'paid'});await f.o.bookingAction(b.id,{action:'deposit_received'});
  await f.o.readinessAction(f.propertyId,{readiness:'ready',expectedVersion:1,inspected:true,note:'Inspected'});
  f.database.db.prepare('UPDATE bookings SET start=unixepoch()-300,end=unixepoch()+1800,occupied_until=unixepoch()+7200 WHERE id=?').run(b.id);
  await f.o.bookingAction(b.id,{action:'checkin'});const started=(await f.g.state()).bookings[0].terms.actual_checkin;
  await f.g.bookingAction(b.id,{action:'report_checkout'});const card=await getCard(f.o,'owner','checkout');
  await assert.rejects(f.g.decideApproval('guest',decision(await getCard(f.g,'guest','checkout'))),e=>e.status===403);
  await f.o.decideApproval('owner',decision(card,'reject',{reason:'Keys have not been returned'}));
  let stay=(await f.g.state()).bookings[0];assert.equal(stay.status,'confirmed');assert.equal(stay.terms.actual_checkout,null);assert.equal(stay.terms.actual_checkin,started);
  assert.equal((await f.o.state()).ownProperties[0].operation.readiness,'occupied');
  await f.g.bookingAction(b.id,{action:'report_checkout'});await f.o.decideApproval('owner',decision(await getCard(f.o,'owner','checkout')));
  stay=(await f.g.state()).bookings[0];assert.equal(stay.status,'completed');assert.ok(stay.terms.actual_checkout>=started);
 }finally{f.database.db.close();}
});

test('the shared approval endpoint delegates change consent without changing payment verification',async()=>{
 const f=await changeFixture();try{
  const c=await proposal(f,f.o,'owner',{end:iso(start+90000000)});
  const card=await getCard(f.g,'guest','change');assert.equal(card.entityId,f.b.id);
  await f.g.decideApproval('guest',decision(card));assert.equal((await f.g.state()).bookings[0].end,c.q.end);
  assert.notEqual((await f.g.state()).bookings[0].payment_status,'owner_verified');
  await assert.rejects(f.g.decideApproval('guest',decision(card)),e=>e.status===409);
 }finally{f.database.db.close();}
});

test('activity math uses actual start and agreed end, survives elapsed time and freezes on completion',()=>{
 const b={status:'confirmed',start:900,end:2000,terms:{actual_checkin:null}};
 assert.equal(activity('booking',b,1000).phase,'waiting');b.terms.actual_checkin=1100;
 const running=activity('booking',b,1200);assert.equal(running.seconds,800);assert.equal(running.elapsed,100);
 assert.equal(activity('booking',b,1250).seconds,750);assert.equal(activity('booking',b,2100).phase,'overdue');
 assert.equal(activity('booking',{...b,end:2400},2100).seconds,300);
 b.terms.actual_checkout=1800;b.status='completed';assert.equal(activity('booking',b,9999).elapsed,700);
 assert.equal(activity('job',{status:'in_progress',end:2000,started_at:null},1500).label,'Начало не зафиксировано');
 assert.equal(activity('job',{status:'assigned',end:2000},1000).phase,'waiting');assert.equal(activity('job',{status:'open'},1000),null);
 assert.equal(duration(90061),'1 д. 01:01:01');assert.equal(duration(-10),'00:00:00');
});


test('cleaner assistant keeps current work and pending acceptance ahead of finding another job',()=>{
 const t=Date.now()/1000,state={profile:{id:'w'},bookings:[],ownProperties:[],jobs:[{id:'active-cleaning',title:'Home',assigned_to:'w',status:'in_progress',start:t-60,end:t+900}]};
 let brief=assistantBrief(state,'cleaner',defaultAssistantSettings,t);assert.equal(brief.tasks[0].id,'working:active-cleaning');assert.equal(brief.tasks.some(v=>v.id==='setup:jobs'),false);
 state.jobs[0].status='submitted';brief=assistantBrief(state,'cleaner',defaultAssistantSettings,t);assert.equal(brief.tasks[0].id,'review:active-cleaning');
});
