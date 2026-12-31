import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now,iso} from './helpers/platform.mjs';
// Очередь 31.12, запуск разработчика 21:13: Q-980 (возврат), Q-1000…1004, Q-524, Q-552, Q-563, Q-874.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-980: a cancelled job card has no place block for the cleaner',()=>{
 assert.match(src('mobile/App.tsx'),/place=\{!owner&&j\.status!=='cancelled'\?<JobPlace/);
});

test('Q-1000: a report without words after one\'s own problem says the problem, not «замечаний нет»',async()=>{
 const {reportWithProblem,REPORT_NO_REMARKS}=await load('cleaning-report');
 assert.equal(REPORT_NO_REMARKS,'Всё сделано по чек-листу, замечаний нет.');
 assert.equal(reportWithProblem('Поломка или ущерб: Сломана дверца шкафа.\nДополнение: ещё'),'Всё сделано по чек-листу. Исполнитель сообщил о проблеме: «Поломка или ущерб: Сломана дверца шкафа».');
 assert.equal(reportWithProblem(''),REPORT_NO_REMARKS);
 const service=src('lib/service.ts');
 assert.match(service,/if\(report===REPORT_NO_REMARKS\)\{const told=await this\.one\("SELECT description FROM administrator_issues WHERE entity_kind='job' AND entity_id=\? AND opened_by=\?/);
 assert.match(service,/substr\(j\.report,1,25\)<>'Всё сделано по чек-листу\.'/);
});

test('Q-1001: the owner answers the cleaner\'s report in the card; after the acceptance the cleaner is not told «ждём ответа»',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/owner&&issueOpen\.opened_role==='cleaner'&&<Pressable accessibilityRole="button" accessibilityLabel=\{tr\('Ответить исполнителю'\)\}/);
 assert.match(app,/j\.status==='completed'\?tr\(home\?'Обращение открыто · «\{v\}» · у заказчика и администратора'/);
 assert.match(app,/role==='owner'\?tr\('Исполнитель написал: «\{v\}»/);
});

test('Q-1002: the regular cleaner hears of the weekly repeat',async()=>{
 const {saveHomeRepeat}=await load('home-repeat'),{orderHomeCleaning}=await load('home-order');
 const f=await fixture();
 const made=await orderHomeCleaning(f.guest,{address:'ул. Тестовая, 5',rooms:2,kind:'general',windows:1,fee:15000,wishes:'',start:iso(now()+1800),requestKey:'r1'});
 f.db.raw.prepare('INSERT INTO regular_cleaners VALUES (?,?,?,?)').run(made.propertyId,'guest','cleaner',now());
 await saveHomeRepeat(f.guest,{propertyId:made.propertyId,every:7});
 const told=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='cleaner' AND substr(dedupe,1,28)='cleaner:home-repeat-cleaner:'").all();
 assert.equal(told.length,1);assert.match(told[0].body,/^Заказчик повторяет уборку «.*»: каждую неделю, следующая .*\. Заказ придёт сначала вам/);
 await saveHomeRepeat(f.guest,{propertyId:made.propertyId,every:0});
 assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='cleaner' ORDER BY created_at DESC, rowid DESC LIMIT 1").get().body,/выключил повтор/);
});

test('Q-1003: «Выйти к», with the day only when one leaves the day before',async()=>{
 const {leaveBy}=await load('job-steps'),day=Date.UTC(2026,11,31,5)/1000;// 10:00 Almaty
 assert.equal(leaveBy({start:day+86400+2*3600},day),'Выйти к 11:30');
 assert.equal(leaveBy({start:Date.UTC(2027,0,1,19,10)/1000},day),'Выйти завтра к 23:40');// 00:10 on 2 January
});

test('Q-1004: the row «Заработок» says what the head of the screen says',()=>{
 assert.match(src('mobile/src/CleanerEarnings.tsx'),/return \{monday,owed,hours,ahead,/);
 assert.match(src('mobile/src/MapHome.tsx'),/!week\.sum&&week\.ahead>0\?tr\('\{v\} ожидается'/);
});

test('Q-524: an object without photos is a row «Добавьте фото»',()=>{
 const home=src('mobile/src/MapHome.tsx');
 assert.match(home,/const bareFlat=renting\.find\(f=>!f\.demo_owner&&!\(placeOf\(f\)\.photos\|\|f\.photos\|\|\[\]\)\.length\);/);
 assert.match(home,/onPhotos=\{id=>onEdit\?\.\(id,'photos'\)\}/);
});

test('Q-552: without Kaspi a request under the autopilot is the owner\'s step',async()=>{
 const {bookingThread}=await load('process-threads'),t=now();
 const b={id:'b',property_id:'p',status:'requested',start:t+86400,end:t+2*86400,created_at:t,terms:{}};
 const own={ownProperties:[{id:'p',policy:{auto_confirm:1},operation:{readiness:'ready'}}]};
 const step=d=>bookingThread(b,d,t).steps.find(s=>s.key==='request');
 assert.equal(step({...own,payout:null}).by,'you');assert.equal(step({...own,payout:null}).note,'Ждёт вашего ответа · ИИ не подтвердит: нет Kaspi');
 assert.equal(step({...own,payout:{phone:'+77001234567'}}).by,'ai');
 assert.equal(step(own).by,'ai');
});

test('Q-563 and Q-874: a day of waiting responses, and a withdrawn response keeps the street',()=>{
 const home=src('mobile/src/MapHome.tsx'),app=src('mobile/App.tsx');
 assert.match(home,/tr\('Ждёт владельца · откликов: \{n\}',\{n:x\.wait\.length\}\)/);
 assert.match(app,/!\(a\.status==='withdrawn'&&j\.status==='open'\)/);
});

test('Codex PR #443: the owner\'s answer to the cleaner\'s report shows in the cleaner\'s card',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/filter\(l=>l\.startsWith\('Ответ второй стороны \('\)\)/);
 assert.match(app,/issueOpen\.opened_role==='cleaner'\?\(home\?'Заказчик ответил: «\{v\}» · решает администратор'/);
});
