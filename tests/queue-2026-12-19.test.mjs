import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {readPlatformAdmin}=await load('platform-admin');
const {phoneDigits}=await load('phone-search');

test('Q-515: a number said with 8, spaces or +7 finds the person',async()=>{
 assert.equal(phoneDigits('8 700 000 00 01'),'77000000001');
 assert.equal(phoneDigits('+7 (700) 000-00-01'),'77000000001');
 assert.equal(phoneDigits('7000000001'),'77000000001');
 assert.equal(phoneDigits('Павлодар 2026'),'');
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE profiles SET contact='+77000000001' WHERE id=?").run(f.owner.userId);
  for(const search of ['87000000001','8 700 000 00 01','+7 700 000 00 01','+77000000001']){
   const r=await f.owner.listUsers(true,{search});assert.deepEqual(r.users.map(u=>u.id),[f.owner.userId],search);
  }
 }finally{f.db.close();}
});

test('Q-516: the admin finds a place by its address, district or the owner\'s number',async()=>{
 const f=await fixture();try{
  const assigned={PLATFORM_ADMIN_IDS:f.guest.userId};
  f.db.raw.prepare("UPDATE profiles SET contact='+77000000001' WHERE id=?").run(f.owner.userId);
  f.db.raw.prepare("UPDATE properties SET address='ул. Торайгырова, 5',district='Центр' WHERE id=?").run(f.property);
  for(const search of ['Торайгырова','Центр','8 700 000 00 01']){
   const r=await readPlatformAdmin(f.guest,'properties',{search},assigned);assert.equal(r.total,1,search);
  }
  assert.equal((await readPlatformAdmin(f.guest,'properties',{search:'Сатпаева'},assigned)).total,0);
 }finally{f.db.close();}
});
