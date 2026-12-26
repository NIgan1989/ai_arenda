import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 26.12, ночной запуск разработчика: Q-822, Q-823, Q-818, Q-819, Q-820, Q-821, Q-781, Q-760, Q-775, Q-799, Q-801, Q-803.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-822: a night shift waits for 08:40 instead of breaking the chain, and the workflow goes on at any hour',async()=>{
 const {untilFirst,shift}=await import('../scripts/synthetic/shift.mjs');
 assert.equal(untilFirst(23*60+50),8*60+50);
 assert.equal(untilFirst(5*60),3*60+40);
 // 02:00 Almaty with a 330-minute limit: the shift sleeps to 07:30, then (next shift) — here it waits and makes no move.
 let t=Date.UTC(2026,11,25,21,0);const runs=[];
 const orig=globalThis.setTimeout;globalThis.setTimeout=(fn,ms)=>{t+=ms;return orig(fn,0);};
 try{await shift({limitMs:330*60*1000,now:()=>t,run:(kind)=>{runs.push(kind);return true;}});}finally{globalThis.setTimeout=orig;}
 assert.deepEqual(runs,[]);
 // 06:00 Almaty: it waits to 08:40 and then makes its quick moves.
 t=Date.UTC(2026,11,26,1,0);runs.length=0;
 globalThis.setTimeout=(fn,ms)=>{t+=ms;return orig(fn,0);};
 try{await shift({limitMs:330*60*1000,now:()=>t,run:(kind)=>{runs.push(kind);return true;}});}finally{globalThis.setTimeout=orig;}
 assert.equal(runs[0],'quick');assert.ok(runs.includes('big'));
 const yml=src('.github/workflows/synthetic-users.yml');
 assert.doesNotMatch(yml,/"\$hour" -lt 23/);
 assert.match(yml,/if \[ -f outputs\/synthetic\/shift-ok \]; then gh workflow run/);
 assert.match(src('scripts/synthetic/shift.mjs'),/if\(!moves\.length\|\|moves\.some\(l=>l\.ok\)\)writeFileSync/);
});

test('Q-823: the owner of «Оживление» reads the responses again and a gone response is a skip',()=>{
 const alive=src('scripts/synthetic/alive.mjs');
 assert.match(alive,/SELECT id FROM applications WHERE job_id=\? AND status='pending'/);
 assert.match(alive,/'пропущено: отклик уже снят'/);
});

test('Q-818: «Заказчик» only for a «Мой дом» order, the owner of a place is «Владелец»',()=>{
 assert.match(src('lib/finance.ts'),/job_payment:!\/\^Уборка на дом:\/i\.test\(String\(entity\?\.description\|\|''\)\)\?'Владелец отметил/);
});

test('Q-819: the pinned cleaner is named without a gender and the form learns the name at once',()=>{
 assert.match(src('lib/regular-cleaner.ts'),/Постоянный исполнитель «\$\{p\.title\}»: \$\{c\.name\}\. Уборки этого объекта сначала предлагаются этому исполнителю\./);
 assert.match(src('mobile/src/RegularCleaner.tsx'),/onChanged\?\.\(String\(got\?\.regular\?\.name\|\|''\)\)/);
 assert.match(src('mobile/src/PropertyEdit.tsx'),/onChanged=\{name=>setP\(\(o:Row\)=>o\.regular_cleaner_name===name/);
});

test('Q-820: the plate and the tab «Рядом» count the same jobs',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.doesNotMatch(map,/plural\(fitting\.length,'Рядом/);
 assert.equal((map.match(/plural\(free\.length,'Рядом \{n\} задание'/g)||[]).length,2);
 assert.ok(map.indexOf('const free=fitting.filter')<map.indexOf("const plateLine=!plate?"));
});

test('Q-821: hours of work are from the start to the report',()=>{
 const e=src('mobile/src/CleanerEarnings.tsx');
 assert.match(e,/export const worked=\(j:Row\)=>\{const a=Number\(j\.started_at\),b=Number\(j\.submitted_at\);return a>0&&b>a\?b-a:/);
 assert.equal((e.match(/reduce\(\(s,j\)=>s\+worked\(j\),0\)/g)||[]).length,2);
});

test('Q-781: the whole phrase «Уборка 28 дек. снята с подбора…» is said after the save',()=>{
 const said='Объявление опубликовано. Уборка 28 дек. снята с подбора: её делают ваши люди.';
 assert.equal((said.match(/Уборк[^]*?с подбора[^.]*\./g)||[]).join(' '),'Уборка 28 дек. снята с подбора: её делают ваши люди.');
 assert.match(src('mobile/src/PropertyEdit.tsx'),/said\.match\(\/Уборк\[\^\]\*\?с подбора\[\^\.\]\*\\\.\/g\)/);
});

test('Q-760, Q-775: a refund the owner marked is not «Возвращено» until the guest confirms it; the map line names it',async()=>{
 const {processStatus}=await load('process-status');
 const b={status:'cancelled',owner_cancelled:1,guest_id:'g',terms:{refunded_amount:3500}};
 assert.match(processStatus('booking',b,'guest','g').label,/^Владелец вернул 3 500 ₸ · проверьте$/);
 assert.equal(processStatus('booking',{...b,terms:{refunded_amount:3500,refund_confirmed_at:1}},'guest','g').label,'Отменил владелец');
 // Codex PR #418: a deposit still held is not a refund the owner marked.
 assert.equal(processStatus('booking',{...b,terms:{deposit:10000,deposit_status:'owner_verified',deposit_balance:10000}},'guest','g').label,'Отменил владелец');
 assert.match(src('mobile/App.tsx'),/\[owner\?tr\('Возвращено'\):tr\('Владелец отметил возврат'\),money\(returned\)\]/);
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/const refunds=\(data\.bookings\|\|\[\]\)\.filter\(\(b:Row\)=>b\.guest_id===data\.user\?\.id&&guestMoneyWaits\(b\)>0\)/);
 assert.equal((map.match(/\(tripThreads\.length>0\|\|stayChecks>0\|\|refunds\.length>0\)/g)||[]).length,2);
 assert.match(map,/tr\('проверьте возврат \{sum\}'/);
});

test('Q-799: while a refund is due «Ответить гостю» is the second button',()=>{
 assert.match(src('mobile/App.tsx'),/title:tr\('Ответить гостю'\),kind:\['cancelled','expired'\]\.includes\(b\.status\)&&refundLeft\(b\)>0\?'side':'main'/);
});

test('Q-801, Q-803: an offer passed on says who did not answer; «Не на линии» is not a «no»',()=>{
 const d=src('lib/dispatch.ts');
 assert.match(d,/'отказался от уборки':'не ответил на предложение уборки'/);
 assert.match(src('lib/service.ts'),/UPDATE cleaning_offers SET status='superseded',decided_at=\? WHERE worker_id=\? AND status='offered' AND EXISTS\(SELECT 1 FROM profile_details/);
});
