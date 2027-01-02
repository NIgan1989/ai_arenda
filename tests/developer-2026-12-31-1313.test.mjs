import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 31.12, запуск разработчика 13:13: Q-963…967, Q-971, Q-974…976, Q-978, Q-980, Q-985, Q-988; возвраты Q-943, Q-945, Q-959.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-963: a card opened by a tap holds the pinned bottom, empty when it has nothing to do',()=>{
 const card=src('mobile/src/RecordCard.tsx'),app=src('mobile/App.tsx');
 assert.match(card,/const claim=compact&&unfolded&&tapped>0\?tapped:0;/);
 assert.match(card,/foot\(item\.id,pinnedNode\?\?\(claim\?true:null\),claim\)/);
 assert.match(app,/f\.tapped>=best\.tapped/);
 assert.match(app,/topFoot\.node!==true/);
});

test('Q-964: only a stay somebody is in is asked to check out',()=>{
 assert.match(src('lib/stay-watch.ts'),/CHECKOUT_STEP\}<3 AND \$\{STAYED\}/);
});

test('Q-965/966/978: requests by deadline, deal tags with the object number, days in words',async()=>{
 const home=src('mobile/src/MapHome.tsx');
 assert.match(home,/b\.expires_at>clock\)\.sort\(soonestAsk\)/);
 assert.match(home,/numbered\(ownerPinAct\(threads,data,p\.id,clock\),no\)/);
 assert.match(home,/tr\('Ближайшая уборка: \{t\}',\{t:dayWord\(ahead\[0\]\.start,clock\)\}\)/);
 const {leaveBy}=await load('job-steps'),day=Math.floor(Date.UTC(2026,11,31,5,0)/1000);
 assert.equal(leaveBy({start:day+2*86400+3600},day),'Выйти к 10:30');
});

test('Q-967: the owner page is «Брони», a cancelled booking is found in «Архив»',async()=>{
 const {sheetTitle}=await load('map-shell');
 assert.equal(sheetTitle('owner','bookings'),'Брони');
 assert.match(src('mobile/App.tsx'),/bookings:activeRoleRef\.current==='owner'\?'archive':'cancelled'/);
});

test('Q-971: a cleaning closed «Убрали сами» costs nothing in «Доходы»',()=>{
 assert.match(src('lib/owner-analytics.ts'),/j\.status==='completed'&&!j\.assigned_to\)\?0:/);
});

test('Q-974: with the autopilot the owner is not told to find a cleaner before the start',async()=>{
 const {planAdministrator}=await load('administrator'),t=1_800_000_000;
 const job={id:'j1',property_id:'p1',status:'open',start:t+3600,end:t+7200,owner_id:'o',fee:3000};
 const plan=(on,budget=5000)=>planAdministrator({ownerId:'o',properties:[{id:'p1',title:'№5',auto_assign_on:on,cleaning_budget:budget}],bookings:[],jobs:[job],applications:[],issues:[],settings:{}},t).filter(x=>x.stage==='assignment');
 assert.equal(plan(1).length,0);
 assert.equal(plan(0).length,1);
 // Above the autopilot's budget the AI does not assign: the owner is still told.
 assert.equal(plan(1,2000).length,1);
});

test('Q-975: the reason picked in the form decides the theme; «дверца» is not the door',async()=>{
 const {classifyIssue}=await load('admin-issues');
 assert.equal(classifyIssue('Поломка или ущерб: Сломана дверца шкафа в прихожей').kind,'condition');
 assert.equal(classifyIssue('Сломана дверца шкафа').kind,'condition');
 assert.equal(classifyIssue('Не могу открыть дверь').kind,'access');
 assert.equal(classifyIssue('Поломка или ущерб: искрит розетка, дым').kind,'safety');
});

test('Q-976: the removed cleaner hears it once, and honestly after «Опаздываю»',async()=>{
 const {cleanerNext}=await load('cleaner-next');
 const said=cleanerNext({status:'open'},{status:'removed',late_warned:1},'approved','c');
 assert.match(said.text,/предупредили об опоздании/);
 assert.match(src('lib/service.ts'),/e\.action='job\.cleaner_late'\) THEN 1 ELSE 0 END late_warned/);
});

test('Q-980: a cancelled job has no route or address for the cleaner',()=>{
 assert.match(src('mobile/App.tsx'),/gone=!owner&&\(j\.status==='cancelled'\|\|/);
});

test('Q-985: a deal out of the service without a number is an obvious violation',async()=>{
 const {obviousViolation}=await load('admin-reports');
 assert.ok(obviousViolation('Отмените бронь в приложении, я верну деньги и сдам дешевле напрямую'));
 assert.ok(obviousViolation('Скидка 20% если оплатите мне на карту, а бронь отмените'));
 assert.equal(obviousViolation('Спасибо, до встречи в 14:00'),null);
});

test('Q-943/945/959: deposit line under the swipe, the missed toast after the clearing, Kaspi notice by its body',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/note:Number\(b\.terms\?\.deposit_balance\)>0\?tr\('Ещё \{d\} депозита: владелец должен вернуть'/);
 assert.match(app,/setMissed\(notice\)/);
 assert.match(app,/if\(selectedRole==='guest'\)setToast\(\{notice:missed,more:0\}\)/);
 assert.match(src('mobile/src/AccountControl.tsx'),/\/Kaspi\/\.test\(String\(n\.body\|\|n\.text\|\|''\)\)/);
});

test('Q-988: a quoted answer of the administrator is not cut inside the quote',()=>{
 const n=src('mobile/src/Notices.tsx');
 assert.match(n,/text\.lastIndexOf\(':',q\)/);
});
