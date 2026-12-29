import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 26.12, запуск разработчика: Q-793, Q-813, Q-649, Q-781, Q-787, Q-197, Q-713, Q-765, Q-487.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-793: an own cleaning within the hour or at the door keeps the top over a personal offer',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/const holdOwn=soonOwn\|\|!!coming\?\.arrived_at;/);
 assert.match(map,/const lead=proposal&&offer&&!doing&&!holdOwn\?'offer'/);
 // The offer then waits in its row with the time to answer (D-077: its own line with a ticking ring).
 assert.match(map,/lead!=='offer'&&!!proposal&&!!offer&&<OfferLine/);
});

test('Q-813: an owner with a report older than an hour logs in right after the guests at the door',()=>{
 const alive=src('scripts/synthetic/alive.mjs');
 assert.match(alive,/j\.status='submitted' AND j\.owner_id=p\.id AND j\.start</);
 assert.match(alive,/OR stale>0 ORDER BY created_at/);
 assert.match(alive,/guestDue\(b\)-guestDue\(a\)\|\|stale\(b\)-stale\(a\)/);
});

test('Q-649: the tasks of an administrator stay in the notices of the owner and the performer, not of a guest',async()=>{
 const {roleEvents}=await load('notice-feed');
 const n=(dedupe,created_at)=>({dedupe,body:'Удостоверение на проверку',created_at});
 const list=[n('admin:review:r1',100),n('owner:booking:b1',50)];
 assert.deepEqual(roleEvents(list,'owner').map(v=>v.dedupe),['admin:review:r1','owner:booking:b1']);
 assert.deepEqual(roleEvents(list,'cleaner').map(v=>v.dedupe),['admin:review:r1']);
 assert.deepEqual(roleEvents(list,'guest').map(v=>v.dedupe),[]);
});

test('Q-781: the save of an object says what it took off matching',()=>{
 assert.match(src('mobile/App.tsx'),/save_message:String\(r\.message\)/);
 const edit=src('mobile/src/PropertyEdit.tsx');
 assert.match(edit,/с подбора/);assert.match(edit,/SAVED\[what\]\+\(also\?' '\+also:''\)/);
});

test('Q-787: a search of classes looks in all cities and by the city name',()=>{
 assert.match(src('mobile/src/AdminClasses.tsx'),/const scope=text\.trim\(\)\?'\*':where/);
 // Codex PR #416: the count of «ещё N» uses the same predicate as the list.
 assert.equal((src('lib/stay-class-db.ts').match(/instr\(p\.city,\?\)>0/g)||[]).length,2);
});

test('Q-197, Q-713, Q-765, Q-487: short words of the owner and the guest',async()=>{
 assert.match(src('mobile/src/PropertyEdit.tsx'),/Заезд с \{from\}, выезд до \{to\} утром · 0 — без ночной'.*lines=\{[23]\}/);
 // Q-485: a night cheaper than a day warns the owner in the same line.
 assert.match(src('mobile/src/PropertyEdit.tsx'),/r\.nightlyPrice<draft\.price\?t\('Ночь дешевле суток/);
 const {placeWords}=await load('place-words');
 assert.equal(placeWords({price:12500,details:{type:'apartment'},policy:{}}).priceNote,'За 1 сутки');
 assert.match(src('mobile/src/PropertyListing.tsx'),/!hall&&deposit\?t\('Депозит \{v\}, вернётся( после выезда)?'/);
 assert.match(src('mobile/src/StayRequest.tsx'),/Сначала предложим постоянному: \{name\}/);
 const edit=src('mobile/src/PropertyEdit.tsx');
 assert.match(edit,/onOpenBooking\(String\(ahead\.id\)\)/);assert.doesNotMatch(edit,/Ленте дел» и выберите/);
});
