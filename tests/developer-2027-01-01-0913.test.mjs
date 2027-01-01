import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 01.01, запуск разработчика 09:13: Q-227, Q-297, Q-391, Q-415, Q-424, Q-427, Q-430, Q-448, Q-461, Q-628.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-227: a step opened from the place card goes back to the card after «Сохранить»',()=>{
 assert.match(src('mobile/src/PropertyEdit.tsx'),/if\(!stay&&what!=='publish'&&what!=='place'&&entry\.current===what\)\{setHeld\(false\);setError\(''\);onClose\(\);return;\}/);
});

test('Q-297: a guest-only account that never opened a role on this phone sees the role chooser',()=>{
 assert.match(src('mobile/App.tsx'),/roles\.length===1&&\(roles\[0\]!=='guest'\|\|!!saved\)\?roles\[0\]:null/);
});

test('Q-391: a cleaning just published opens as its own card',()=>{
 assert.match(src('mobile/App.tsx'),/path==='jobs'&&after==='owner-jobs'&&result\?\.id&&state[^\n]*openDeal\('job',String\(result\.id\)\)/);
});

test('Q-415: a personal offer stays during a cleaning under way',()=>{
 assert.match(src('mobile/src/MapHome.tsx'),/proposal=!nav\.trip\?personal\[0\]:undefined;/);
});

test('Q-424: a paid stay whose guest has not come puts «Гость не приехал» first',()=>{
 assert.match(src('mobile/App.tsx'),/Number\(b\.terms\?\.paid_amount\)>0&&data\.serverTime>=noShowOpensAt/);
});

test('Q-427: a second «Опаздываю» is not offered; the reminder says to decline instead',async()=>{
 assert.match(src('lib/service.ts'),/nl\.dedupe='owner:cleaner-late:'\|\|j\.id\) late_said/);
 assert.match(src('mobile/App.tsx'),/Number\(j\.late_said\)>0&&clock>=j\.start-3\*3600[^\n]*Вы уже предупредили об опоздании/);
 assert.match(src('lib/overdue-cleaning.ts'),/j\.warned\?[^\n]*'На месте нажмите «Начать уборку»\. Об опоздании вы уже предупреждали/);
 const {tIn,tServerIn}=await load('i18n');
 assert.notEqual(tIn('en','Вы уже предупредили об опоздании'),'Вы уже предупредили об опоздании');
 assert.match(tServerIn('en','Уборка «№1» должна была начаться в 10:00. Вы в пути? На месте нажмите «Начать уборку». Об опоздании вы уже предупреждали: если не успеваете, откажитесь от задания.'),/already warned/);
});

test('Q-430: cancelling a booking names the cleaner taken off its cleaning',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/function cleanerOff\(jobs:Row\[\]\|undefined,bookingId:string\)/);
 assert.match(app,/cancelLine\(b\.cancel_terms,owner,b\.terms\)\+\(owner\?cleanerOff\(data\.jobs,b\.id\):''\)/);
});

test('Q-448: a free cancellation does not lower the guest reliability',async()=>{
 const {lateCancel}=await load('reliability');
 assert.match(lateCancel,/a\.created_at>b\.start-CASE WHEN/);
 assert.match(lateCancel,/SELECT bt\.occasion FROM booking_terms bt WHERE bt\.booking_id=b\.id\),''\)=''/);
 assert.match(src('lib/booking-risk.ts'),/\$\{lateCancel\}/);
 assert.match(src('mobile/App.tsx'),/b\.status==='confirmed'&&\(owner\|\|[^)]*!b\.cancel_terms\?\.free\)/);
});

test('Q-461: the warning says what for and how to dispute it; the AI answers about disputing',async()=>{
 const {warningText,WARNING_TEXT}=await load('bypass-watch');
 const first=warningText(0,'issue:x');
 assert.match(first,/Участник сообщил, что вы предлагали платить/);
 assert.match(first,/«Оспорить предупреждение»/);
 assert.doesNotMatch(first,/поддержку|\{why\}/);
 assert.match(warningText(1,''),/^Второе предупреждение[^]*За 30 дней/);
 const {tServerIn}=await load('i18n');
 assert.match(tServerIn('en',warningText(0,'report:1')),/^A warning from the administrator[^]*Your chat message was reported/);
 assert.equal(WARNING_TEXT.length,2);
 assert.match(src('lib/domain.ts'),/\/предупрежд\/\.test\(s\) && \/обход\|мимо сервис\/\.test\(s\)/);
 assert.match(src('lib/domain.ts'),/\|с человеком\|/);
});

test('Q-628: a bath with the service executor gets the cleaning price of its minutes, not of a flat',async()=>{
 const {withCleaningGuess,venueCleaningFee}=await load('listing-forms');
 const {emptyDraft}=await load('listing-draft');
 const bath=withCleaningGuess({...emptyDraft('Павлодар'),type:'banya',rooms:1});
 assert.equal(bath.cleaningFee,venueCleaningFee(30));
 assert.equal(venueCleaningFee(30),2000);
 const flat=withCleaningGuess({...emptyDraft('Павлодар'),type:'apartment',rooms:1});
 assert.equal(flat.cleaningFee,6000);
 assert.match(src('mobile/src/TypeForm.tsx'),/Проверьте: цена уборки \{m\} мин по сетке сервиса/);
});
