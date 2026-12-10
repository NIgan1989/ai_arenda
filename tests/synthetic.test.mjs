import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,now} from './helpers/platform.mjs';

// «Оживление» (2026-12-10, lib/synthetic.ts): test participants pay nothing and leave no money rows; real ones pay
// nothing while the service has fewer real participants than platform_billing.free_until_users (50 000).
const iso=s=>new Date(s*1000).toISOString();
async function book(f,key,day){
 const start=now()+day*86400;
 const id=(await f.guest.createBooking({propertyId:f.property,start:iso(start),end:iso(start+7200),guests:1,billingMode:'hourly',requestKey:key,acceptTerms:true})).id;
 await f.owner.bookingAction(id,{action:'confirm',cleaningFee:3000});return id;
}
const commission=(f,id)=>f.db.raw.prepare('SELECT mode,amount FROM platform_commissions WHERE booking_id=?').get(id);
test('the launch is free under the threshold, charged above it, and test participants leave no money rows',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE platform_billing SET enabled=1,starts_at=?,free_until_users=50000 WHERE id='global'").run(now()-86400);
  assert.equal(commission(f,await book(f,'free',2)).mode,'free');
  f.db.raw.prepare("UPDATE platform_billing SET free_until_users=0 WHERE id='global'").run();
  assert.equal(commission(f,await book(f,'charged',3)).mode,'charged');
  // A test guest cannot book a real place: the database refuses whatever the code does.
  f.db.raw.prepare("UPDATE profiles SET synthetic=1 WHERE id='guest'").run();
  await assert.rejects(book(f,'across',4),/synthetic_world|Не удалось|недоступ/i);
  // Both test: the stay goes through, but no commission is written.
  f.db.raw.prepare("UPDATE profiles SET synthetic=1 WHERE id='owner'").run();
  assert.equal(commission(f,await book(f,'test',5)),undefined);
  // A real guest no longer sees the place of a test owner.
  f.db.raw.prepare("UPDATE profiles SET synthetic=0 WHERE id='guest'").run();
  assert.equal((await f.guest.publicCatalog()).properties.length,0);
  f.db.raw.prepare("UPDATE profiles SET synthetic=1 WHERE id='guest'").run();
  assert.equal((await f.guest.publicCatalog()).properties.length,1);
 }finally{f.db.close();}
});
