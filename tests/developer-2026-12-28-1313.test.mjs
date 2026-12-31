import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 28.12, запуск разработчика 13:13: банкетный зал Q-837…Q-844, заявка владельца Q-848…Q-852, Q-845, Q-809, Q-854, Q-855.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-837/Q-839: a new hall starts with fifty guests, twenty at least and a half-hour break between its own times',async()=>{
 const {emptyDraft,draftListingBody,HALL_BREAK}=await load('listing-draft');
 const {startExtras}=await load('listing-forms');
 const hall={...emptyDraft('Павлодар'),type:'banquet',price:8000};
 assert.equal(startExtras(hall).halls[0].capacity,50);
 assert.equal(startExtras({...hall,capacity:120,known:['capacity']}).halls[0].capacity,120);
 assert.equal(HALL_BREAK,30);
 assert.equal(draftListingBody(hall,[],false).cleaningMinutes,30);
 assert.equal(draftListingBody({...hall,cleaningMinutes:60,known:['cleaningMinutes']},[],false).cleaningMinutes,60);
 // Codex: a flat keeps its 90 minutes.
 assert.equal(draftListingBody({...emptyDraft('Павлодар'),price:12000},[],false).cleaningMinutes,90);
 const quick=src('mobile/src/PropertyQuick.tsx');
 assert.match(quick,/leastGuests:Math\.min\(20,gap\.capacity\)/);
 assert.match(src('mobile/src/TypeForm.tsx'),/money\(t\('Вмещает гостей'\),h\.capacity/);
 // The form names two times that never go one after the other with the break.
 const hours=src('mobile/src/VenueHours.tsx');
 assert.match(hours,/export function tight\(/);
 assert.match(hours,/tight\(value\.sessions,cleaningMinutes\)/);
});

test('Q-838: the guest sees which times of the hall are taken before the swipe',()=>{
 const stay=src('mobile/src/StayRequest.tsx');
 assert.match(stay,/taken=\{taken\}/);
 // Codex: the server's Russian words, not the translated message, say «занят».
 assert.match(stay,/e\?\.ru\|\|e\?\.message/);
 assert.match(stay,/taken\.includes\(i\)\?tr\('занято'\)/);
});

test('Q-840/Q-844: no «Как гостю войти» after «мы на месте»; own staff hears one notice after the event',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/const doorStay=\(data\.bookings\|\|\[\]\)\.filter\(\(b:Row\)=>b\.status==='confirmed'&&!b\.terms\?\.actual_checkin&&!b\.terms\?\.checkin_reported_at/);
 assert.match(map,/tr\('Как гости попадут внутрь'\)/);
 const service=src('lib/service.ts');
 assert.match(service,/dedupe IN \(\?,\?\) AND read=0',b\.owner_id,'owner:no-cleaning-after:'\+bookingId,'owner:own-staff-clean:'\+bookingId/);
});

test('Q-851: «броней пока нет» is not said with bookings ahead, and «раза» agrees with the number',async()=>{
 const {ownerAdvice}=await load('owner-analytics');
 const base={objects:1,days:30,money:{revenue:0,net:0,cleaning:0,change:{net:null}},stays:{sold:0,requests:0,cancelRate:0,occupancy:0},funnel:{views:4,requests:2,conversion:50},places:[],ahead:{count:0,amount:0}};
 // Q-178 (31.12): requests that came and fell through get their own advice, not «броней пока нет» (developer-2026-12-31-0913).
 assert.match(ownerAdvice(base)[0],/видели 4 раза, но броней пока нет/);
 assert.match(ownerAdvice({...base,funnel:{...base.funnel,views:5}})[0],/видели 5 раз,/);
 assert.match(ownerAdvice({...base,ahead:{count:2,amount:14500}})[0],/^Впереди 2 брони на 14 500 ₸/);
});

test('Q-848/Q-849/Q-850/Q-852: Kaspi in the request, the day of an owner without autopilot, pins after a decision, the pin line',()=>{
 const card=src('mobile/src/RecordCard.tsx');
 assert.match(card,/request\('\/api\/account'\)\.then/);
 // D-082: the grey swipe itself names the step.\n assert.match(card,/label=\{noPay\?t\('Сначала сохраните Kaspi'\)/);
 assert.match(card,/pinned&&<View style=\{r\.footRoom\}\/>/);
 assert.match(src('mobile/src/MapHome.tsx'),/quickAuto>0\?tr\('Остальное сегодня ведёт автопилот\.'\):tr\('Остального на сегодня нет\.'\)/);
 assert.match(src('mobile/src/OwnerToday.tsx'),/confirmed\.has\(t\.id\)/);
 assert.match(src('mobile/src/MapHome.tsx'),/if \(seenSteps\.current === dealSteps\) return;/);
 assert.match(src('mobile/src/PropertyEdit.tsx'),/t\('Поставьте метку на карте — гости выбирают чаще'\)/);
});

test('Q-842/Q-845/Q-854/Q-855: refund receipt words, what the owner owes, one line of the ID photos, neutral words',()=>{
 assert.match(src('mobile/src/PayoutDetails.tsx'),/from==='refund'\?t\('Приложить чек возврата'\)/);
 assert.match(src('mobile/App.tsx'),/tr\('Отменил владелец\. Он должен вернуть вам \{sum\} в Kaspi\./);
 const id=src('mobile/src/IdentityDocs.tsx');
 assert.match(id,/!checked&&!all&&<Text style=\{u\.privacy\}>/);
 assert.doesNotMatch(src('mobile/src/RegularCleaner.tsx'),/останутся за ним/);
 assert.match(src('mobile/src/JobPhotos.tsx'),/t\('Как прошла уборка\?'\)/);
});
