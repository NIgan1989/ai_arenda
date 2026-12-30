import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 29.12, запуск разработчика 17:13: дизайн-возвраты Q-904/905/907, тестеры Q-911…Q-917.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-913: after an early leave the row and the review show the real time out',async()=>{
 const {stayEnd}=await load('guest-trips');
 const b={start:1000,end:9000,terms:{}};
 assert.equal(stayEnd(b),9000);
 assert.equal(stayEnd({...b,terms:{checkout_reported_at:5000}}),5000);
 assert.equal(stayEnd({...b,terms:{actual_checkout:6000,checkout_reported_at:5000}}),6000);
 // A late leave keeps the planned end: the stay is not stretched by the time out.
 assert.equal(stayEnd({...b,terms:{actual_checkout:9900}}),9000);
 assert.match(src('mobile/App.tsx'),/when=\{recordSpan\(b\.start,stayEnd\(b\)\)/);
});

test('Q-912: the early leave asks one short question and the swipe says «я выехал»',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/function earlyTitle\(b:Row\)\{return isHome\(b\)\?tr\('Выехать раньше срока\?'\)/);
 assert.doesNotMatch(app,/Сообщить \{ofLeave\}\? Владелец или ИИ-администратор подтвердит/);
 assert.match(app,/earlyTitle\(b\),undefined,earlyLeave\(b\.end-clock\),wordsOf\(b\)\.swipeOut/);
});

test('Q-914: a confirmed stay with the cleaning not done says so in the check-in step',async()=>{
 const {bookingThread}=await load('process-threads');
 const now=1_800_000_000,b={id:'b1',property_id:'p1',title:'№1',status:'confirmed',payment_status:'owner_verified',start:now+600,end:now+86400,created_at:now-3600,terms:{deposit_status:'none'},events:[]};
 const data={ownProperties:[{id:'p1',operation:{readiness:'awaiting_cleaning'},policy:{}}]};
 const t=bookingThread(b,data,now);
 assert.ok(t.steps.some(s=>/Уборка не сделана · найдите исполнителя/.test(s.note||'')),JSON.stringify(t.steps.map(s=>s.note)));
 // Codex PR #431: an assigned cleaning is waited for, not searched for.
 const set=bookingThread(b,{...data,jobs:[{id:'j1',property_id:'p1',status:'assigned',assigned_to:'c1',start:now-3600}]},now);
 assert.ok(set.steps.some(s=>/Уборка назначена · ждём исполнителя/.test(s.note||'')));
 assert.ok(!set.steps.some(s=>/найдите исполнителя/.test(s.note||'')));
 const ready=bookingThread(b,{ownProperties:[{id:'p1',operation:{readiness:'ready'},policy:{}}]},now);
 assert.ok(!ready.steps.some(s=>/Уборка не сделана/.test(s.note||'')));
 assert.match(src('mobile/src/MapHome.tsx'),/unreadyNoCleaner\?\(unreadySearching\?tr\('Ищем исполнителя'\):tr\('Нет исполнителя'\)\)/);
});

test('Q-915/916/917: names by their last part, a refused request is «Заявка отклонена» for the owner too',async()=>{
 assert.match(src('mobile/src/ApplicantPick.tsx'),/v\.includes\(' · '\)\?v\.split\(' · '\)\.pop\(\)/);
 const status=src('lib/process-status.ts');
 assert.match(status,/:Number\(item\.owner_rejected_at\)>0\?t\('Заявка отклонена'\):t\('Бронь отменена'\)/);
 const card=src('mobile/src/RecordCard.tsx');
 assert.match(card,/\(shortName\(item\.guest_name\)\|\|t\('Гость'\)\)\+' · '\+guests/);
 assert.match(src('mobile/App.tsx'),/status==='requested'\?t\('Заявка'\):tr\('Бронь'\)/);
});

test('Q-904/905/907: owner row on the guest page, no repeated total under the pinned one, km of a candidate',()=>{
 const page=src('mobile/src/PropertyListing.tsx');
 assert.match(page,/guestPage\?<HostRow host=\{host\}\/>/);
 assert.match(page,/menuIcons\[c\[2\] as MenuIcon\]/);
 const app=src('mobile/App.tsx');
 assert.match(app,/\{!pinFoot&&<Text accessibilityRole="header" style=\{rv\.section\}>\{tr\('Ваша бронь'\)\}/);
 assert.match(app,/\{!pinFoot&&<View style=\{rv\.calm\}>/);
 assert.match(src('lib/regular-cleaner.ts'),/km:far\.get\(c\.id\)\?\?null/);
 assert.match(src('mobile/src/RegularCleaner.tsx'),/t\('\{km\} км'/);
});
