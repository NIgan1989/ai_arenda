import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load,now,identityDoc} from './helpers/platform.mjs';
const {sweepReviews,AI_REVIEWER}=await load('admin-autocheck');
const {lookPasses}=await load('ai-decides');
const {requestParticipantReview}=await load('participant-security');
const {readPilotPolicy,savePilotPolicy}=await load('pilot-governance');
const {readPlatformAdmin,writePlatformAdmin}=await load('platform-admin');
const {adminWaiting}=await load('admin-waiting');

// Thread «Разгрузить проверки администратора» (2026-12-11): «ИИ решает», one swipe for the clean ones, test participants apart.
const LONG='Светлая квартира в центре: двуспальная кровать, кухня, стиральная машина, быстрый Wi-Fi, рядом остановка и магазины.';
const ADMIN={PLATFORM_ADMIN_IDS:'guest'};
async function strict(f){const current=await readPilotPolicy(f.db);return savePilotPolicy(f.owner,{expectedVersion:current.version,requireOwnerReview:true,requireCleanerReview:true,requirePhone:false,confirmed:true},true);}
function readyFlat(f,photos=4){
 f.db.raw.prepare('UPDATE properties SET published=0,description=? WHERE id=?').run(LONG,f.property);
 f.db.raw.prepare("INSERT OR REPLACE INTO property_details(property_id,photos,revision,updated_at) VALUES (?,?,'r1',?)").run(f.property,JSON.stringify(Array.from({length:photos},(_,i)=>'m'+i)),now());
 f.db.raw.prepare("INSERT OR REPLACE INTO property_locations(property_id,longitude,latitude,source,address_fingerprint,updated_at) SELECT ?,76.95,52.28,'owner',city||'|'||district||'|'||address,? FROM properties WHERE id=?").run(f.property,now(),f.property);
}
const review=f=>f.db.raw.prepare('SELECT * FROM participant_reviews WHERE property_id=?').get(f.property);
const request=async f=>{const {PUBLISH_REVIEW}=await load('listing-edit');return requestParticipantReview(f.owner,'owner',{propertyId:f.property,reference:PUBLISH_REVIEW+': fixture'},ADMIN);};

test('the AI acts on a look only when the document is real and the name matches',()=>{
 const ok={verdict:'ok',document:'удостоверение',name:'Иванов',nameMatches:true,selfieHoldsDocument:true,signs:[],note:'',at:1};
 assert.ok(lookPasses(ok));assert.ok(lookPasses(ok,true));
 assert.ok(!lookPasses({...ok,nameMatches:null}));assert.ok(!lookPasses({...ok,verdict:'doubt'}));assert.ok(!lookPasses({...ok,signs:['снимок экрана']}));
 assert.ok(!lookPasses({...ok,selfieHoldsDocument:null},true));assert.ok(!lookPasses(null));
});

test('«ИИ решает»: a clean place without a document is approved at once, one with a document waits for a look',async()=>{
 const f=await fixture();try{
  await strict(f);await writePlatformAdmin(f.guest,'reviews/ai',{mode:'decide'},ADMIN);
  assert.equal((await readPilotPolicy(f.db)).ai_decides,1);
  // With the document: nobody waits for the model in the owner's own request; the sweep looks, and without an
  // administrator who allowed the AI the request goes to a person with the reason.
  readyFlat(f);const first=await request(f);
  assert.doesNotMatch(first.message,/всё в порядке/);assert.equal(review(f).status,'pending');
  await sweepReviews(f.db,ADMIN);
  const r=review(f);assert.equal(r.status,'pending');assert.equal(r.ai_verdict,'escalate');
  assert.match(JSON.parse(r.ai_checks).find(c=>c.key==='rights-ai').note,/ИИ не смотрел документ/);
  // Without the document the rules are enough.
  f.db.raw.prepare('DELETE FROM participant_reviews').run();f.db.raw.prepare('DELETE FROM property_right_docs').run();
  const second=await request(f);
  assert.match(second.message,/всё в порядке/);assert.equal(second.verdict,'approve');
  const done=review(f);assert.equal(done.status,'approved');assert.equal(done.reviewer_id,AI_REVIEWER);
 }finally{f.db.close();}
});

test('test participants: the AI takes their documents without the model, the list approves them with one swipe',async()=>{
 const f=await fixture();try{
  await strict(f);readyFlat(f);identityDoc(f.db,'owner');
  await request(f);
  const before=await adminWaiting(f.db,'guest');assert.equal(before.reviews,1);
  f.db.raw.prepare("UPDATE profiles SET synthetic=1 WHERE id='owner'").run();
  // Not counted for the administrator and not in «Ждут вас».
  const after=await adminWaiting(f.db,'guest');assert.equal(after.reviews,0);assert.equal(after.ids,before.ids-1);
  const page=await readPlatformAdmin(f.guest,'reviews',{},ADMIN);assert.equal(page.pendingReviews[0].synthetic,1);
  const bulk=await writePlatformAdmin(f.guest,'reviews/approve-all',{scope:'test',confirmed:true},ADMIN);
  assert.equal(bulk.done,1);assert.equal(bulk.ids,1);assert.equal(review(f).status,'approved');
  assert.ok(f.db.raw.prepare("SELECT checked_at FROM property_right_docs WHERE property_id=?").get(f.property).checked_at);
  assert.ok(f.db.raw.prepare("SELECT checked_at FROM identity_docs WHERE user_id='owner'").get().checked_at);
  // «ИИ решает» confirms a test participant's ID by itself, without asking the model.
  identityDoc(f.db,'cleaner');f.db.raw.prepare("UPDATE profiles SET synthetic=1 WHERE id='cleaner'").run();
  await writePlatformAdmin(f.guest,'reviews/ai',{mode:'decide'},ADMIN);await sweepReviews(f.db,ADMIN);
  assert.equal(f.db.raw.prepare("SELECT checked_by FROM identity_docs WHERE user_id='cleaner'").get().checked_by,AI_REVIEWER);
 }finally{f.db.close();}
});

test('test participants are approved at once in any mode, a doubt does not stop them (2026-12-13)',async()=>{
 const f=await fixture();try{
  await strict(f);readyFlat(f);identityDoc(f.db,'owner');
  await request(f);assert.equal(review(f).status,'pending');
  // Checked before they were marked as test and left waiting: the sweep picks them again and approves.
  f.db.raw.prepare("UPDATE profiles SET synthetic=1 WHERE id='owner'").run();
  f.db.raw.prepare("UPDATE participant_reviews SET ai_verdict='escalate',ai_checked_at=? WHERE property_id=?").run(now()-3600,f.property);
  assert.equal((await readPilotPolicy(f.db)).ai_decides,0);
  await sweepReviews(f.db,ADMIN);
  const r=review(f);assert.equal(r.status,'approved');assert.equal(r.reviewer_id,AI_REVIEWER);
  assert.ok(f.db.raw.prepare("SELECT checked_at FROM property_right_docs WHERE property_id=?").get(f.property).checked_at);
  assert.equal(f.db.raw.prepare("SELECT checked_by FROM identity_docs WHERE user_id='owner'").get().checked_by,AI_REVIEWER);
  // A real participant's ID still waits for a person when «ИИ решает» is off.
  identityDoc(f.db,'cleaner');await sweepReviews(f.db,ADMIN);
  assert.equal(f.db.raw.prepare("SELECT checked_at FROM identity_docs WHERE user_id='cleaner'").get().checked_at,null);
 }finally{f.db.close();}
});

test('«Одобрить списком» takes only real requests with every rule passed and no document to look at',async()=>{
 const f=await fixture();try{
  await strict(f);readyFlat(f);await request(f);
  assert.equal(review(f).ai_verdict,'approve');
  await assert.rejects(writePlatformAdmin(f.guest,'reviews/approve-all',{scope:'clean'},ADMIN),/Подтвердите/);
  // The document of the right waits for a look: the list leaves it.
  assert.equal((await writePlatformAdmin(f.guest,'reviews/approve-all',{scope:'clean',confirmed:true},ADMIN)).done,0);
  f.db.raw.prepare('DELETE FROM property_right_docs').run();identityDoc(f.db,'owner');
  assert.equal((await writePlatformAdmin(f.guest,'reviews/approve-all',{scope:'clean',confirmed:true},ADMIN)).done,1);
  assert.equal(review(f).status,'approved');
  // An ID is never confirmed by the list.
  assert.equal(f.db.raw.prepare("SELECT checked_at FROM identity_docs WHERE user_id='owner'").get().checked_at,null);
  await assert.rejects(writePlatformAdmin(f.owner,'reviews/approve-all',{scope:'clean',confirmed:true},ADMIN),e=>e.status===403);
 }finally{f.db.close();}
});

test('the list runs the rules again, and the AI acts only on a look for the same name and photos',async()=>{
 const f=await fixture();try{
  await strict(f);readyFlat(f);f.db.raw.prepare('DELETE FROM property_right_docs').run();await request(f);
  assert.equal(review(f).ai_verdict,'approve');
  // Edited after the check: contacts in the text.
  f.db.raw.prepare("UPDATE properties SET description=description||' Пишите в WhatsApp' WHERE id=?").run(f.property);
  const r=await writePlatformAdmin(f.guest,'reviews/approve-all',{scope:'clean',confirmed:true},ADMIN);
  assert.equal(r.done,0);assert.equal(r.failed,1);assert.equal(review(f).status,'pending');
  const {lookCurrent}=await load('ai-decides');
  const look={profile:'Owner',ids:['a','b'],verdict:'ok',document:'',name:'Owner',nameMatches:true,selfieHoldsDocument:true,signs:[],note:'',at:1};
  assert.ok(lookCurrent(look,'Owner',['b','a']));assert.ok(!lookCurrent(look,'Другое имя',['a','b']));assert.ok(!lookCurrent(look,'Owner',['a','b','c']));assert.ok(!lookCurrent({...look,profile:undefined},'Owner',['a','b']));
  // A confirmation for photos the model did not see is refused.
  identityDoc(f.db,'owner');
  const {decideIdentity}=await load('identity-docs');
  await assert.rejects(decideIdentity(f.guest,{userId:'owner',action:'confirm',namesMatch:true,only:['other']},{}),/изменились/);
  const ids=f.db.raw.prepare("SELECT id FROM identity_docs WHERE user_id='owner' AND checked_at IS NULL").all().map(x=>x.id);
  await decideIdentity(f.guest,{userId:'owner',action:'confirm',namesMatch:true,only:ids},{});
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM identity_docs WHERE user_id='owner' AND checked_at IS NULL").get().n,0);
 }finally{f.db.close();}
});
