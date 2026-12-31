import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 31.12, запуск разработчика 09:13: Q-729 (вернуть), Q-959, Q-145, Q-138, Q-178, Q-532, Q-558, Q-085, Q-193, Q-194, Q-154, Q-167.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-729/Q-959: Kaspi is «перед работой» only before the work; the acceptance notice opens the Kaspi details',()=>{
 const a=src('mobile/App.tsx');
 assert.match(a,/j\.status==='assigned'\?tr\('Перед работой: укажите Kaspi, сюда владелец переведёт оплату'\):tr\('Укажите Kaspi: сюда владелец переведёт оплату'\)/);
 assert.match(a,/selectedRole==='cleaner'&&!data\.payout\?\.phone&&\/\(\^\|:\)approved:\//);
 assert.match(src('mobile/src/AccountControl.tsx'),/active==='cleaner'&&\/\(\^\|:\)approved:\/\.test\(String\(n\.dedupe\|\|''\)\)&&\/Kaspi\/\.test\(String\(n\.body\|\|n\.text\|\|''\)\)\?\(\)=>go\('payout'\)/);
});
test('Q-145: a job cancelled with its stay says why and has nothing to pay',async()=>{
 const {processJourney}=await load('process-journey');
 assert.equal(processJourney('job',{status:'cancelled',booking_cancelled:1}).hint,'Бронь отменена · уборка после неё не нужна.');
 assert.equal(processJourney('job',{status:'cancelled'}).hint,'Задание отменено.');
 const {jobPayNote}=await load('regular-cleaner-text');
 assert.equal(jobPayNote({status:'cancelled'}),'не оплачивается');
 assert.equal(jobPayNote({status:'assigned'}),'владелец платит напрямую после приёмки');
 assert.match(src('lib/service.ts'),/bx\.status='cancelled'\)\) booking_cancelled,/);
});
test('Q-138: an offer in the journal names the cleaner; offering is said to work without the autopilot',()=>{
 assert.match(src('lib/ai-moves.ts'),/'cleaning-offer':"SELECT p\.title,'job' kind,j\.id,j\.start,\(SELECT name FROM profiles WHERE id=o\.worker_id\) who/);
 assert.match(src('mobile/src/OwnerAutopilot.tsx'),/Подбор исполнителя для уборки ИИ делает всегда, даже с выключенным автопилотом\./);
});
test('Q-178: requests that fell through are not «броней пока нет»',async()=>{
 const {ownerAdvice}=await load('owner-analytics');
 const base={objects:1,money:{revenue:0,net:0,cleaning:0,change:{net:null}},ahead:{count:0,amount:0},funnel:{views:9,requests:4,conversion:null},places:[],days:1};
 assert.match(ownerAdvice({...base,stays:{sold:0,requests:4,noShows:2,cancelRate:0,occupancy:0}})[0],/Заявок было 4, но 2 гостя не приехали\. Включите предоплату/);
 assert.match(ownerAdvice({...base,stays:{sold:0,requests:1,noShows:0,cancelRate:0,occupancy:0}})[0],/Заявок было 1, но до заселения не дошло/);
 assert.match(ownerAdvice({...base,stays:{sold:0,requests:0,noShows:0,cancelRate:0,occupancy:0}})[0],/броней пока нет/);
});
test('Q-532/Q-558/Q-085: commission as a sum, time left in hours, favourites priced for the searched days',()=>{
 const e=src('mobile/src/CleanerEarnings.tsx');assert.match(e,/Math\.round\(p\.sum\*\(rate\|\|500\)\/10000\)/);assert.match(e,/onPress=\{onBilling\}/);
 // Codex (PR #439): no commission while the launch is free or charging is off.
 assert.match(e,/setCharging\(!!v\?\.settings\?\.charge&&!v\?\.billing\?\.launchFree\?\.on\)/);assert.match(e,/const cut=freeDate\|\|!charging\?0:/);
 assert.match(src('mobile/src/AccountControl.tsx'),/onBilling=\{\(\)=>go\('billing'\)\}/);
 assert.match(src('mobile/App.tsx'),/tr\('осталось \{h\} ч \{m\} мин · до \{due\}'/);
 assert.match(src('mobile/src/JobObject.tsx'),/t\('обычно \{v\}',\{v:cleaningTime\(v\.minutes\)\}\)/);
 const f=src('mobile/src/FavoriteList.tsx');assert.match(f,/money\(days\*Number\(p\.price\)\)/);assert.match(f,/t\('за \{n\} сут\.',\{n:days\}\)/);
 assert.match(src('mobile/App.tsx'),/stayOf=\{p=>searchedStay\(userId,p\)\}/);
});
test('Q-193: an evening that ends at midnight is said with 24:00',async()=>{
 const {stayLine,stayWhen}=await load('map-search-request');
 const now=Date.parse('2026-12-10T10:00:00+05:00');
 assert.match(stayLine('2026-12-12T18:00','2026-12-13T00:00','hourly',now),/^12 декабря, 18:00–24:00 · 6 часов$/);
 assert.equal(stayWhen('2026-12-12T18:00','2026-12-13T00:00','hourly',now),'12 декабря 18:00–24:00');
 assert.equal(stayWhen('2026-12-12T18:00','2026-12-12T22:00','hourly',now),'12 декабря 18:00–22:00');
});
test('Q-194/Q-154/Q-167: the bath surcharge is inside the sum; the sent note in «История»; no halls and pets at a car place',async()=>{
 const a=src('mobile/App.tsx');
 assert.match(a,/В цену входят \{included\} гостя · за ещё \{extra\}: \{sum\}, уже в сумме\./);assert.doesNotMatch(a+src('mobile/src/StayRequest.tsx'),/Доплата за ещё \{extra\}/);
 assert.match(a,/rate:money\(Number\(quote\.price\)-Number\(quote\.guestSurcharge\)\)/);
 const w=src('mobile/src/admin/AdminWork.tsx');assert.match(w,/const past:Row\[\]=\[\.\.\.\(x\.history\|\|\[\]\),\.\.\.added\]/);assert.match(w,/Вы сторонам: «\{v\}»/);
 assert.match(src('mobile/src/PropertyEdit.tsx'),/&&!isAuto\(base\.details\.type\)\?\[\{key:'halls'/);
 assert.match(src('mobile/src/FlatHub.tsx'),/tr\('Подтверждение записей, скидки'\)/);
 const {stepLine}=await load('listing-edit');
 const body=type=>({details:{type,pets:false,amenities:[]},rental:{houseRules:'Без шума'},photos:[],description:'',address:'',city:'',district:''});
 assert.equal(stepLine(body('carwash'),'rules'),'Есть');assert.equal(stepLine(body('apartment'),'rules'),'без питомцев');
});
