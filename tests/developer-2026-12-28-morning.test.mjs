import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 28.12, запуск разработчика 09:13: дизайн D-062/D-065 (Q-808/811), Q-043, Q-089, Q-127, Q-366, Q-406, Q-523, Q-719, Q-766.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-808 (D-062): the request takes Kaspi in one field and always shows the swipe, grey without Kaspi',()=>{
 const card=src('mobile/src/RecordCard.tsx');
 assert.match(card,/export function KaspiInline/);
 assert.match(card,/<KaspiInline name=\{request\.name\|\|''\}/);
 assert.doesNotMatch(card,/Укажите Kaspi, чтобы принять/);
 assert.match(card,/disabled=\{busy\|\|noPay\}/);
 assert.match(card,/бесплатно в бете/);
 assert.doesNotMatch(card,/Комиссия сервиса · пока не берётся/);
 assert.match(src('mobile/App.tsx'),/onSavePayout:async\(body[^)]*\)=>!!\(await perform\('operations\/payout'/);
});

test('Q-811 (D-065): the admin home has chips over the list and folds the repeated photos with «Понятно все»',()=>{
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/\['checks',t\('Проверки'\),checks\],\['signals',t\('Сигналы'\),signalCount\]/);
 assert.match(hub,/Фото повторяют другие · \{n\}/);
 assert.match(hub,/t\('Понятно все'\)/);
 assert.match(hub,/picked\.slice\(0,3\)/);
 // D-085: «Уборки» with «без исполнителя» under the number, so the label is not cut.\n assert.match(hub,/label:t\('Уборки'\),value:[^,]+,note:t\('без исполнителя'\)/);
});

test('Q-406: a bath is a place with a coming, not a home with an arrival',async()=>{
 const {unreadyNote}=await load('unready');
 assert.equal(unreadyNote('awaiting_cleaning',1000+3600,1000,true),'Объект ждёт уборки, а приход через 1 ч');
 assert.equal(unreadyNote('awaiting_cleaning',1000+3600,1000),'Жильё ждёт уборки, а заезд через 1 ч');
 const {assessBookingRisk}=await load('booking-risk');
 const base={phone:true,completed:0,disputes:0,cancels:0,accountAge:9e5,lead:600,nightHourly:false,price:10000,deposit:0};
 assert.ok(assessBookingRisk({...base,venue:true}).reasons.includes('приход меньше чем через 3 часа'));
 assert.ok(assessBookingRisk(base).reasons.includes('заезд меньше чем через 3 часа'));
 assert.match(src('lib/process-threads.ts'),/!isHome\(b\) \? \(deposit \? tr\('На месте: \{sum\} \+ депозит \{deposit\}'/);
});

test('Q-719: above the cleaning budget the autopilot does not promise to assign; within it the line says when',async()=>{
 const {ownerThreads}=await load('process-threads');
 const now=1_800_000_000;
 const job={id:'j1',property_id:'p1',owner_id:'o',status:'open',start:now+7200,end:now+10800,fee:5000,version:1,created_at:now-600};
 const data=(budget)=>({user:{id:'o'},ownProperties:[{id:'p1',policy:{auto_assign:1,cleaning_budget:budget}}],bookings:[],jobs:[job],
  applications:[{id:'a1',job_id:'j1',status:'pending',created_at:now-300}],notifications:[{dedupe:'owner:administrator-propose:a1',created_at:now-300}]});
 const line=(budget)=>ownerThreads(data(budget),now).find(t=>t.id==='j1')?.line||'';
 assert.match(line(3000),/выберите исполнителя/);
 assert.match(line(9000),/ИИ назначит в \d\d:\d\d, если не выберете сами/);
 // Codex: the owner's own delay (30 мин, 1 ч) from the proposal, not a fixed 15 minutes.
 const at=(body)=>{const d=data(9000);d.notifications[0].body=body;return ownerThreads(d,now).find(t=>t.id==='j1')?.line||'';};
 const clock=s=>{const x=new Date((s+5*3600)*1000);return String(x.getUTCHours()).padStart(2,'0')+':'+String(x.getUTCMinutes()).padStart(2,'0');};
 assert.match(at('… или через 1 ч ИИ назначит сам.'),new RegExp('ИИ назначит в '+clock(now-300+3600)));
 assert.match(at('… или через 30 мин ИИ назначит сам.'),new RegExp('ИИ назначит в '+clock(now-300+1800)));
 const {autopilotPick}=await load('now-card');
 assert.ok(autopilotPick({ownProperties:[{id:'p1',policy:{auto_assign:1,cleaning_budget:9000}}],notifications:[{dedupe:'owner:administrator-propose:a1',created_at:now-300,body:'… или через 1 ч ИИ назначит сам.'}]},job,[{id:'a1',created_at:now-300,name:'Аня'}],now).includes('Аня'));
});

test('Q-089: the checkout archives the reminders about the booking and says «уборки нет» once',()=>{
 const service=src('lib/service.ts');
 assert.match(service,/UPDATE notifications SET read=2 WHERE user_id=\? AND read<2 AND dedupe LIKE 'owner:administrator:%' AND instr\(dedupe,\?\)>0/);
 assert.match(service,/if\(!lone\)await this\.notify\(b\.owner_id/);
 assert.match(src('lib/administrator.ts'),/Number\(b\.terms\?\.actual_checkout\)>t-3600\)\)continue;/);
});

test('Q-127, Q-043, Q-523, Q-766: the cleaner and the owner see the day, the place and the waiting step',()=>{
 const map=src('mobile/src/MapHome.tsx');
 // D-077 (2026-12-28): the offer row says the fee, then «№X · when».
 // Q-860: «№X · Сегодня 17:12 · 800 м».
 assert.match(map,/jobClock\(Number\(offer\.start\)\),kmOf\(offer\)\]\.filter\(Boolean\)\.join\(' · '\)/);
 assert.match(map,/:handedJob\?<NowFrame dot="wait"/);
 assert.match(map,/const roomsLine = \(p: Row\)/);
 assert.match(map,/pay\?tr\('к оплате: \{n\}',\{n:pay\}\)/);
});

test('Q-366: the admin counts real places only on the home',()=>{
 assert.match(src('lib/platform-admin.ts'),/FROM properties p WHERE p\.demo_owner IS NULL AND NOT EXISTS\(SELECT 1 FROM profiles o WHERE o\.id=p\.owner_id AND o\.synthetic=1\)/);
});
