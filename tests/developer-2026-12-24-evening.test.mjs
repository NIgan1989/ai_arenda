import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,now} from './helpers/platform.mjs';

test('Q-591: the owner sees «на проверке» as soon as the place is sent for review, from the state',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare('DELETE FROM participant_reviews WHERE property_id=?').run(f.property);
  const mine=async()=>(await f.owner.roleState('owner')).ownProperties.find(p=>p.id===f.property);
  assert.equal((await mine()).review_pending,false);
  f.db.raw.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,status,reference,created_at) VALUES ('r-q591','owner','owner',?,'pending','x',?)").run(f.property,now());
  assert.equal((await mine()).review_pending,true);
  // A new address makes that review stale (review_reject_stale_approval): it no longer locks the switch (Codex, PR #408).
  f.db.raw.prepare("UPDATE properties SET address=address||' 2' WHERE id=?").run(f.property);
  assert.equal((await mine()).review_pending,false);
  const seen=(await f.guest.roleState('guest')).properties?.find(p=>p.id===f.property);
  assert.equal(seen?.review_pending,undefined,'a guest does not learn about the review');
 }finally{f.db.close();}
});

const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Q-617, Q-746, Q-747, Q-725, Q-044: the screens read as the testers asked',()=>{
 assert.doesNotMatch(src('mobile/src/JobPlace.tsx'),/'≈ \{v\} работы'/,'one «≈», cleaningTime already has it');
 assert.match(src('mobile/src/PropertyEdit.tsx'),/few&&!miss\.some\(s=>s\.key==='photos'\)\?1:0/,'too few photos is not «100%»');
 const cal=src('mobile/src/RentalCalendar.tsx');
 assert.match(cal,/закрыто \{k\} из \{m\} \{days\}/);assert.match(cal,/%10===1&&inMonth\.length%100!==11\?tr\('дня'\)/);
 const app=src('mobile/App.tsx');
 assert.match(app,/afterMissing\.length>0/,'the report waits for a photo of every place');
 assert.match(app,/readTicks\(jobId,items\)/,'ticks come back after a restart');
 assert.doesNotMatch(src('mobile/src/ServiceBilling.tsx'),/Отвязать карту можно/);
});

test('Codex, PR #408: a photo place taken in one language counts in another',async()=>{
 const {load}=await import('./helpers/platform.mjs');const {tIn}=await load('i18n');
 assert.equal(tIn('kk','Кухня'),'Ас үй');
 assert.match(src('mobile/src/JobPhotos.tsx'),/export function samePlace/);
});
