import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 29.12, запуск разработчика 09:13: Q-111, Q-129, Q-189, Q-196, Q-200, Q-231, Q-232, Q-252, Q-256, Q-282, Q-288, Q-290.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-282: the admin search finds «Павлодар» by «павлодар» (four spellings, SQLite lower() is Latin only)',async()=>{
 const {caseVariants,anyCaseSql}=await load('phone-search');
 assert.deepEqual(caseVariants('павлодар'),['павлодар','павлодар','Павлодар','ПАВЛОДАР']);
 assert.deepEqual(caseVariants('ГОСТЬ'),['ГОСТЬ','гость','Гость','ГОСТЬ']);
 assert.equal((anyCaseSql('p.name').match(/\?/g)||[]).length,4);
 assert.match(src('lib/platform-admin.ts'),/caseVariants\(pattern\)/);
 // Q-1039 moved the people search into lib/phone-search.ts personSearch (each word in four spellings).
 assert.match(src('lib/service.ts'),/who=personSearch\(search\)/);
 assert.match(src('lib/phone-search.ts'),/const v=caseVariants\(w\)/);
});

test('Q-252: a participant is found by the login number too',()=>{
 assert.match(src('lib/phone-search.ts'),/EXISTS\(SELECT 1 FROM auth_accounts aa WHERE aa\.id=p\.id AND "/);
 assert.match(src('lib/phone-search.ts'),/\$\{authDigits\}instr\(\$\{auth\},\?\)>0/);
});

test('Q-288: «8 701…» is shown as +7 on the password step',()=>{
 assert.match(src('mobile/App.tsx'),/d\.length===11&&d\[0\]==='8'\)\?'7'/);
});

test('Q-290: hourly housing cannot be searched for less than 2 hours',()=>{
 assert.match(src('mobile/src/GuestForm.tsx'),/min=\{hourly && category === 'stay' \? 2 : 1\}/);
});

test('Q-111: «я выехал» more than 3 hours early asks first and says the rest is not returned',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/onSwipe:\(\)=>b\.end-clock>3\*3600\?confirm\('bookings\/'\+id,\{action:'report_checkout'\}/);
 assert.match(app,/Раньше срока на \{n\} ч: деньги за остаток не возвращаются\./);
});

test('Q-129: the owner\'s refusal reads «Заявка отклонена» for the guest, not «Бронь отменена»',async()=>{
 const {processStatus}=await load('process-status');
 const b={status:'cancelled',guest_id:'g',owner_id:'o',start:1,end:2,owner_rejected_at:100};
 assert.equal(processStatus('booking',b,'guest','g').label,'Заявка отклонена');
 assert.equal(processStatus('booking',{...b,owner_rejected_at:null},'guest','g').label,'Бронь отменена');
 assert.match(src('lib/guest-trips.ts'),/Number\(b\.owner_rejected_at\) > 0 \? PAST\.rejected/);
});

test('Q-196: hiding a place with a booking ahead asks first; the line says the booking stays',()=>{
 const edit=src('mobile/src/PropertyEdit.tsx');
 assert.match(edit,/if\(!v&&ahead\)\{setHideAsk\(true\);return;\}/);
 assert.match(edit,/Бронь \{when\} остаётся, новых заявок не будет\./);
 assert.match(edit,/Скрыто от гостей · бронь \{when\} остаётся/);
});

test('Q-200: the autopilot\'s confirmation names the place and the time',async()=>{
 const {confirmedText}=await load('administrator-runtime');
 const start=Date.UTC(2026,11,11,11,25)/1000;
 assert.equal(confirmedText({title:'Студия №1',start,end:start+7200}),'ИИ-администратор подтвердил заявку на «Студия №1», 11 декабря, 16:25–18:25. Оплату проверьте при заселении.');
});

test('Q-231: the reason of the cleaner\'s choice is its own sentence',async()=>{
 const {whyText}=await load('dispatch');
 assert.equal(whyText(['новый исполнитель']),'Почему: новый исполнитель.');
 assert.doesNotMatch(src('lib/dispatch.ts'),/'\)\+': '\+worker\.reasons/);
});

test('Q-232: the regular cleaner hears only her own terms',async()=>{
 const {cleanerTermsText}=await load('regular-cleaner');
 assert.equal(cleanerTermsText({rate:0,pairRate:0,cap:0,active:false,cleanerRate:500}),'Сейчас сервис бесплатный. О начале платы предупредим заранее.');
 assert.equal(cleanerTermsText({rate:0,pairRate:0,cap:0,active:true,cleanerRate:500}),'Сервис берёт 5% с каждой принятой уборки.');
});

test('Q-189, Q-256: no «контакт в брони» and no «Моё жильё» path in the owner\'s instructions',()=>{
 assert.doesNotMatch(src('lib/service.ts'),/контакт в брони/);
 assert.doesNotMatch(src('lib/show-waiting.ts'),/«Моё жильё»/);
 assert.doesNotMatch(src('lib/admin-autocheck.ts'),/«Моё жильё»/);
});
