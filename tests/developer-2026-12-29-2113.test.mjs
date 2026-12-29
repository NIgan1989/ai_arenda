import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 29.12, запуск разработчика 21:13: Q-196, Q-256, Q-368, Q-676, Q-882, Q-892, Q-894, Q-895, Q-918…Q-922.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-196: a hidden place with a booking ahead is not «Черновик», a refused one says so',async()=>{
 const {ownerHiddenStatus}=await load('listings');
 assert.equal(ownerHiddenStatus({published:1},true,false,1000),null);
 assert.equal(ownerHiddenStatus({published:0},false,false,1000),null);
 assert.equal(ownerHiddenStatus({published:0},true,true,1000).label,'Скрыто от гостей · бронь остаётся');
 assert.equal(ownerHiddenStatus({published:0},true,true,undefined).code,'refused');
 assert.equal(ownerHiddenStatus({published:0},true,false,undefined),null);
 // The refused status is no longer overwritten by the later display_status key of the same object.
 assert.match(src('lib/service.ts'),/display_status:ownerHiddenStatus\(p,owner,/);
});

test('Q-256: the notice «снял с показа» opens the object',async()=>{
 const {reviewFlat}=await load('notice-feed');
 assert.equal(reviewFlat('owner:unlisted:p1:1700000000',[{id:'p1'}]),'p1');
 assert.equal(reviewFlat('owner:unlisted:p2:1700000000',[{id:'p1'}]),'');
 assert.equal(reviewFlat('owner:review:r1:approved:p1',[{id:'p1'}]),'p1');
 assert.match(src('mobile/App.tsx'),/\/\^owner:unlisted:\/\.test\(String\(n\.dedupe\)\)/);
});

test('Q-368: the booking sheet on the map reads quote.held and gives no swipe',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/const held=quote\?\.held\?String\(quote\.held\.title/);
 assert.match(app,/ready=!!quote&&!error&&!checking&&!done&&!held/);
 assert.match(app,/\{!pinFoot&&!held&&<><SwipeConfirm/);
});

test('Q-676: the guest\'s city is not repeated in «О вас»',()=>{
 assert.match(src('mobile/src/AccountControl.tsx'),/active!=='guest'&&info\(t\(experience\.cityLabel\),p\.city\)/);
});

test('Q-882: account questions get a rule answer and the screen',async()=>{
 const {accountHelp}=await load('account-help');
 assert.equal(accountHelp('как удалить аккаунт?','guest').screen,'safety');
 assert.match(accountHelp('Как удалить аккаунт?','guest').text,/Удалить аккаунт/);
 assert.equal(accountHelp('забыл пароль','owner').screen,'safety');
 assert.equal(accountHelp('Какой пароль от Wi-Fi?','guest'),null);
 assert.equal(accountHelp('пароль от сейфа с ключами','guest'),null);
 assert.equal(accountHelp('как сменить пароль','guest').screen,'safety');
 assert.equal(accountHelp('как поменять язык на казахский','guest').screen,'profile');
 assert.equal(accountHelp('хочу сменить роль','guest').screen,'profile');
 assert.equal(accountHelp('не приходят уведомления','cleaner').screen,'settings');
 assert.equal(accountHelp('найди жильё в Павлодаре завтра','guest'),null);
 const {ASSISTANT_SCREENS}=await load('assistant-screens');
 for(const role of ['guest','owner','cleaner'])for(const id of ['settings','safety'])assert.ok(ASSISTANT_SCREENS[role][id]);
 assert.match(src('mobile/App.tsx'),/id==='settings'\|\|id==='safety'\)\{setMenuStart\(id\)/);
});

test('Q-892: an earlier no-show is the first reason and raises the risk',async()=>{
 const {assessBookingRisk}=await load('booking-risk');
 const base={phone:true,sms:true,completed:0,disputes:0,cancels:0,accountAge:3*86400,lead:86400,nightHourly:false,price:10000,deposit:0};
 const plain=assessBookingRisk(base),missed=assessBookingRisk({...base,noShows:1});
 assert.equal(missed.reasons[0],'1 неявка');
 assert.equal(missed.score,plain.score+2);
 assert.match(assessBookingRisk({...base,noShows:3}).reasons[0],/^3 неявки$/);
 assert.match(src('lib/booking-risk.ts'),/'booking\.no_show_marked','booking\.no_show_closed','booking\.no_show_released'/);
});

test('Q-894: the folded row names the AI administrator, not the autopilot',()=>{
 const n=src('mobile/src/Notices.tsx');
 assert.doesNotMatch(n,/Сделал автопилот/);assert.match(n,/Сделал ИИ-администратор: \{n\}/);
});

test('Q-895/Q-918: the wait and «Деньги пришли?» show over an offer and under the next own cleaning',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/const paidJob=jobs\.filter/);
 assert.match(map,/\(lead==='offer'\|\|lead==='next'&&!holdOwn\)&&waitJob/);
 assert.match(map,/lead==='next'&&coming\?<>\{stopNow\(coming\)\}\{waitRow\}<\/>/);
 assert.match(map,/Деньги пришли\? \{v\}/);
});

test('Q-919: the notice of a transfer for a cleaning opens the job',async()=>{
 const {noticeOpen}=await load('notice-feed');
 assert.deepEqual(noticeOpen('cleaner:finance:e1:j1',{jobs:[{id:'j1'}]}),{kind:'job',id:'j1'});
 assert.match(src('lib/finance.ts'),/jobId\?':'\+jobId:''/);
});

test('Q-920: one phrase for the wait at the door',async()=>{
 assert.doesNotMatch(src('lib/process-threads.ts'),/ждём сигнала владельца/);
});

test('Q-921: the kind under the fee wraps instead of being cut',()=>{
 assert.match(src('mobile/src/CleanerOffer.tsx'),/<Text numberOfLines=\{2\} style=\{o\.key\}>\{kind\.toLocaleLowerCase/);
});

test('Q-922: a paid cleaning says the money came',async()=>{
 const {activity}=await load('activity');
 const at=Math.floor(Date.now()/1000);
 const job={status:'completed',start:at-7200,end:at-3600,started_at:at-7000,submitted_at:at-4000,completed_at:at-3800,fee:3000,payment_received_at:at-60};
 assert.match(activity('job',job,at).label,/^Оплата получена · 3 000 ₸$/);
 assert.equal(activity('job',{...job,payment_received_at:null},at).label,'Уборка принята');
});
