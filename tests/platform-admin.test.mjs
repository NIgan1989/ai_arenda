import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {readPlatformAdmin,writePlatformAdmin,requirePlatformAdmin}=await load('platform-admin');
const {entryDestination,safeEntryReturn}=await load('entry');
const {adminSection,adminSectionPath}=await load('admin-navigation');
test('admin permission comes only from the server allowlist, never from role, email or submitted claims',async()=>{
 const f=await fixture();try{
  const config={PLATFORM_ADMIN_IDS:'operator'};
  for(const service of [f.owner,f.guest,f.cleaner,f.other]){
   await assert.rejects(readPlatformAdmin(service,'overview',{platformAdmin:true,role:'admin',email:'operator@example.test'},config),e=>e.status===403);
   await assert.rejects(writePlatformAdmin(service,'governance/policy',{confirmed:true,platformAdmin:true,requireOwnerReview:false,requireCleanerReview:false,requirePhone:false,expectedVersion:1},config),e=>e.status===403);
  }
  assert.throws(()=>requirePlatformAdmin('oper',config),e=>e.status===403);
  assert.throws(()=>requirePlatformAdmin('',config),e=>e.status===403);
  const assigned={PLATFORM_ADMIN_IDS:f.guest.userId};
  const overview=await readPlatformAdmin(f.guest,'overview',{},assigned);assert.equal(overview.counts.users,4);assert.equal(overview.counts.properties,1);assert.equal(overview.counts.bookings,1);assert.equal(overview.counts.unmapped,1);assert.equal(overview.counts.withoutPhotos,1);
  await assert.rejects(readPlatformAdmin(f.owner,'map',{},assigned),e=>e.status===403);const map=await readPlatformAdmin(f.guest,'map',{},assigned);assert.equal(map.properties.length,1);assert.equal(map.properties[0].bookings,1);assert.doesNotMatch(JSON.stringify(map),/PRIVATE ADDRESS|owner_id|guest_id|contact/);
  // Quality counters describe only published, non-demo listings, not private drafts.
  f.db.raw.prepare('UPDATE properties SET published=0 WHERE id=?').run(f.property);
  const drafts=await readPlatformAdmin(f.guest,'overview',{},assigned);assert.equal(drafts.counts.unmapped,0);assert.equal(drafts.counts.withoutPhotos,0);assert.equal(drafts.counts.drafts,1);
  const users=await readPlatformAdmin(f.guest,'users',{},assigned);assert.equal(users.total,4);for(const user of users.users){assert.equal(user.password_hash,undefined);assert.equal(user.recovery_hash,undefined);}
  const properties=await readPlatformAdmin(f.guest,'properties',{},assigned);assert.equal(properties.total,1);assert.equal(properties.items[0].address,undefined);
  await assert.rejects(readPlatformAdmin(f.guest,'properties',{page:'-1'},assigned));
  // The tabs of «Объекты» are counted over the whole base, a tab is a filter of the server (audit 2026-12-02).
  assert.deepEqual(properties.counts,{all:1,waiting:0,check:1,nomap:1,hidden:1,deleted:0});
  assert.equal((await readPlatformAdmin(f.guest,'properties',{filter:'hidden'},assigned)).items.length,1);
  f.db.raw.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,created_at) VALUES ('rv-tab',?,'owner',?,unixepoch())").run(f.owner.userId,f.property);
  const waiting=await readPlatformAdmin(f.guest,'properties',{filter:'waiting'},assigned);assert.equal(waiting.total,1);assert.equal(waiting.items[0].review_status,'pending');
  assert.equal((await readPlatformAdmin(f.guest,'properties',{ownerId:'nobody'},assigned)).total,0);
  // A place the owner removed (archived_at) leaves every tab but «Удалены» and says so on its page (2026-12-23).
  f.db.raw.prepare('UPDATE properties SET archived_at=unixepoch() WHERE id=?').run(f.property);
  const gone=await readPlatformAdmin(f.guest,'properties',{},assigned);assert.equal(gone.total,0);assert.equal(gone.counts.hidden,0);assert.equal(gone.counts.deleted,1);
  const deleted=await readPlatformAdmin(f.guest,'properties',{filter:'deleted'},assigned);assert.equal(deleted.items.length,1);assert.ok(deleted.items[0].archived_at);
  assert.ok((await readPlatformAdmin(f.guest,'property',{id:f.property},assigned)).archived_at);
  f.db.raw.prepare('UPDATE properties SET archived_at=NULL WHERE id=?').run(f.property);
  // One place for its own page: the text, the photos by id, what keeps it hidden; another place's photo is refused.
  const place=await readPlatformAdmin(f.guest,'property',{id:f.property},assigned);assert.equal(place.id,f.property);assert.ok(Array.isArray(place.photos));assert.ok(place.missing.length>0);assert.equal(place.review_status,'pending');
  await assert.rejects(readPlatformAdmin(f.guest,'property/photo',{propertyId:f.property,id:'not-its-photo'},assigned),e=>e.status===404);
  await assert.rejects(readPlatformAdmin(f.owner,'property',{id:f.property},assigned),e=>e.status===403);
  await assert.rejects(writePlatformAdmin(f.guest,'reviews/decide',{id:'anything'},assigned),/фактическую/);
  await assert.rejects(writePlatformAdmin(f.guest,'drop-database',{},assigned),e=>e.status===404);
  const result=await writePlatformAdmin(f.guest,'governance/policy',{confirmed:true,requireOwnerReview:true,requireCleanerReview:false,requirePhone:false,expectedVersion:1},assigned);assert.equal(result.version,2);
 }finally{f.db.close();}
});
test('management deep links accept known sections and cannot generate external navigation',()=>{
 assert.equal(adminSection('reviews'),'reviews');assert.equal(adminSectionPath('reviews'),'/admin?section=reviews');assert.equal(adminSectionPath('overview'),'/admin');
 for(const value of [null,'https://evil.test','../users','admin','unknown']){assert.equal(adminSection(value),'overview');assert.equal(adminSectionPath(value),'/admin');}
});
test('only default entry sends the administrator to management; explicit booking intent remains intact',()=>{
 assert.equal(entryDestination(undefined,true),'/admin');assert.equal(entryDestination(undefined,false),'/workspace/guest/map');
 const chosen='/workspace/guest/catalog?book=property&start=2026-11-15T14%3A00';assert.equal(entryDestination(chosen,true),chosen);
 assert.equal(safeEntryReturn('/admin'),'/admin');assert.equal(safeEntryReturn('//evil.test/admin'),'/workspace/guest/map');assert.equal(safeEntryReturn('/admin/unknown'),'/workspace/guest/map');
});
