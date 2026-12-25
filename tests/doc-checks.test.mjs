import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
import {photo} from './fixtures/photo.mjs';
const {saveIdentityDoc,listIdentityDocs,decideIdentity,lookIdentity,identityQueue}=await load('identity-docs');
const {adminWaiting,adminSignals}=await load('admin-waiting');
const {writePlatformAdmin}=await load('platform-admin');
const {RIGHTS_REVIEW}=await load('participant-security');
const {saveAIDataPermission,AI_DATA_POLICY_VERSION}=await load('ai-data-permission');
const {RentalService}=await load('service');
const {sweepDocPrints}=await load('photo-decode');
// «Наладить проверки администратора» (2026-12-01): the administrator hears of an ID, sees whether a photo is real,
// accepts or turns it down with a remark the participant gets as a push.
const config={PLATFORM_ADMIN_IDS:'owner'};

test('an ID sent for a look lights up for the administrator once, with a push and a number',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  R.prepare('DELETE FROM identity_docs').run();
  assert.equal((await adminWaiting(f.db,'owner')).ids,0);
  await saveIdentityDoc(f.guest,{data:photo,side:'front',source:'camera'},config);
  await saveIdentityDoc(f.guest,{data:photo,side:'selfie',source:'camera'},config);
  const told=R.prepare("SELECT body FROM notifications WHERE user_id='owner' AND dedupe LIKE 'admin:identity:guest:%'").all();
  assert.equal(told.length,1,'one notice per set of photos');assert.match(told[0].body,/Удостоверение на проверку: Guest/);
  const w=await adminWaiting(f.db,'owner');assert.equal(w.ids,1);assert.equal(w.total,w.work+w.charges+w.signals);assert.ok(w.work>=1);
  assert.equal((await adminSignals(f.db,'owner')).length,0,'the ID has its own list, it is not an autopilot signal');
  await assert.rejects(saveIdentityDoc(f.guest,{data:photo,side:'front',source:'camera'},config),e=>e.status===409,'one photo per side');
  await assert.rejects(saveIdentityDoc(f.guest,{data:photo,side:'passport'},config),/лицевая/);
 }finally{f.db.close();}
});

test('the administrator sees where a photo came from and the same picture sent by someone else',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  R.prepare('DELETE FROM identity_docs').run();
  const admin=new RentalService(f.db,'owner');
  await saveIdentityDoc(f.cleaner,{data:photo,side:'front',source:'gallery'},config);
  await saveIdentityDoc(f.guest,{data:photo,side:'front',source:'camera'},config);
  assert.ok(await sweepDocPrints(f.db,undefined)>=2,'the prints are made in the background');
  const cleaner=await listIdentityDocs(admin,'cleaner',true),guest=await listIdentityDocs(admin,'guest',true);
  assert.equal(cleaner.docs[0].label,'Лицевая сторона');
  assert.ok(cleaner.docs[0].flags.some(x=>x.state==='risk'&&/галереи/.test(x.note)));
  assert.ok(guest.docs[0].flags.some(x=>x.state==='ok'&&/камерой/.test(x.note)));
  assert.equal(R.prepare("SELECT print FROM identity_docs WHERE user_id='guest'").get().print.length,16);assert.ok(guest.docs[0].flags.some(x=>x.state==='risk'&&/другой участник: Cleaner/.test(x.note)),'the same picture from another person');
  assert.ok(guest.checks.some(x=>/Нет селфи/.test(x.note)));
  assert.equal(guest.docs[0].print,undefined,'the print stays on the server');
  // The participant sees only their own photos, without the findings.
  const own=await listIdentityDocs(f.guest,'');assert.equal(own.docs[0].flags,undefined);assert.equal(own.checks,undefined);
 }finally{f.db.close();}
});

test('turned down with a remark: the participant gets it as a push of their role; accepted: the mark',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  R.prepare('DELETE FROM identity_docs').run();
  const admin=new RentalService(f.db,'owner');
  await saveIdentityDoc(f.cleaner,{data:photo,side:'front',source:'camera'},config);
  await decideIdentity(admin,{userId:'cleaner',action:'reject',reason:'На фото не удостоверение'});
  const note=R.prepare("SELECT body,dedupe FROM notifications WHERE user_id='cleaner' AND dedupe LIKE '%identity-rejected%'").get();
  assert.match(note.dedupe,/^cleaner:/,'role prefix, so it comes as a push');assert.match(note.body,/На фото не удостоверение\. Приложите удостоверение заново/);
  assert.equal((await identityQueue(f.db)).length,0);
  await saveIdentityDoc(f.cleaner,{data:photo,side:'front',source:'camera'},config);
  assert.equal(R.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='owner' AND dedupe LIKE 'admin:identity:cleaner:%'").get().n,2,'a new set is a new notice');
 }finally{f.db.close();}
});

test('the AI helper looks at the photos only on the administrator\'s tap, and only its conclusion is kept',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  R.prepare('DELETE FROM identity_docs').run();
  await saveIdentityDoc(f.guest,{data:photo,side:'front',source:'camera'},config);
  const admin=f.other,ai={...config,OPENAI_API_KEY:'fake-test-key',OPENAI_MODEL:'fixture-model'};
  await saveAIDataPermission(admin,{allowed:true,expectedVersion:0,policyVersion:AI_DATA_POLICY_VERSION});
  const real=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,request)=>{if(!String(url).includes('api.openai.com'))return real(url,request);calls.push(JSON.parse(request.body));
   return Response.json({id:'r1',usage:{input_tokens:10,output_tokens:5},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({verdict:'fake',document:'не документ',name_on_document:'',name_matches:null,selfie_holds_document:null,signs:['на фото обувь, а не документ'],note:'Попросите снять удостоверение.'})}]}]});};
  try{
   // The participant never allowed sending their data to the AI: nothing leaves.
   await assert.rejects(lookIdentity(admin,{userId:'guest'},ai),/не разрешил/);assert.equal(calls.length,0);
   await saveAIDataPermission(f.guest,{allowed:true,expectedVersion:0,policyVersion:AI_DATA_POLICY_VERSION});
   const r=await lookIdentity(admin,{userId:'guest'},ai);
   assert.equal(calls.length,1);assert.ok(calls[0].input[0].content.some(p=>p.type==='input_image'));assert.equal(calls[0].store,false);
   assert.equal(r.look.verdict,'fake');assert.ok(r.checks.some(c=>c.state==='risk'&&/обувь/.test(c.note)));
   const view=await listIdentityDocs(admin,'guest',true);assert.equal(view.aiChecked,true);assert.ok(view.checks.some(c=>/подделку/.test(c.note)));
   // A photo added after the look was not seen by the AI: the conclusion no longer stands for the set.
   await saveIdentityDoc(f.guest,{data:photo,side:'selfie',source:'camera'},config);
   const after=await listIdentityDocs(admin,'guest',true);assert.equal(after.aiChecked,false);assert.ok(!after.checks.some(c=>/подделку/.test(c.note)));
  }finally{globalThis.fetch=real;}
  await decideIdentity(new RentalService(f.db,'owner'),{userId:'guest',action:'confirm',namesMatch:true});
  assert.equal(R.prepare("SELECT ai FROM identity_docs WHERE user_id='guest'").get().ai,'','the AI answer goes with the photo');
 }finally{f.db.close();}
});

test('a document of the right turned down: the photos go and the owner gets the remark',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  const admin=new RentalService(f.db,'owner');
  assert.equal(R.prepare('SELECT COUNT(*) n FROM property_right_docs WHERE property_id=?').get(f.property).n,1);
  R.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,reference,created_at) VALUES ('rr','owner','owner',?,?,?)").run(f.property,RIGHTS_REVIEW+': «Test apartment»',now());
  await writePlatformAdmin(admin,'reviews/decide',{id:'rr',status:'rejected',expectedVersion:1,confirmed:true,method:'Администратор',notes:'На фото не документ о собственности.'},config);
  assert.equal(R.prepare('SELECT COUNT(*) n FROM property_right_docs WHERE property_id=?').get(f.property).n,0);
  assert.match(R.prepare("SELECT body FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:review:rr:%'").get().body,/не документ о собственности/);
 }finally{f.db.close();}
});

test('Q-756/757: the optional document neither hides an approved place nor its refusal hides it; the row says «Не принят»',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  const {listRightDocs}=await load('property-rights');
  const admin=new RentalService(f.db,'owner'),owner=new RentalService(f.db,'owner');
  const admitted=()=>R.prepare('SELECT owner_reviewed FROM pilot_property_admissions WHERE id=?').get(f.property).owner_reviewed;
  R.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,reference,status,reviewed_at,created_at) VALUES ('pub','owner','owner',?,'Показать гостям после проверки: «Test apartment»','approved',?,?)").run(f.property,now()-60,now()-120);
  assert.equal(admitted(),1,'the place itself is approved');
  R.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,reference,created_at) VALUES ('rr','owner','owner',?,?,?)").run(f.property,RIGHTS_REVIEW+': «Test apartment»',now());
  assert.equal(admitted(),1,'a document waiting for its check keeps the place on the map');
  await writePlatformAdmin(admin,'reviews/decide',{id:'rr',status:'rejected',expectedVersion:1,confirmed:true,method:'Администратор',notes:'Документ нечитаем.'},config);
  assert.equal(admitted(),1,'a turned-down document keeps the place on the map');
  const list=await listRightDocs(owner,f.property);
  assert.equal(list.refused,'Документ нечитаем.');
  const mine=(await owner.roleState('owner')).ownProperties.find(p=>p.id===f.property);
  assert.equal(mine.review_refused,null,'the place card does not say «Проверка не пройдена» for the document');
 }finally{f.db.close();}
});
