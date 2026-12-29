import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 28.12, запуск разработчика 21:13: исполнитель Q-860, Q-869…Q-873, администратор Q-876…Q-880.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-871: an offer notice names the day and the start of the cleaning',()=>{
 const d=src('lib/dispatch.ts');
 assert.match(d,/Предложение уборки «\$\{job\.title\}», \$\{when\}:/);
 assert.match(d,/Уборка вашего постоянного объекта «\$\{job\.title\}», \$\{when\}\./);
 assert.match(d,/'сегодня':startDay===local\(at\+86400\)\?'завтра'/);
});

test('Q-871: the new offer lines are in the tables, so the app reads them in Kazakh and English',async()=>{
 const {tServerIn}=await load('i18n');
 const en=tServerIn('en','Предложение уборки «1-комнатная №4», сегодня 22:00: 3 000 ₸. Ответьте до 17:29.');
 assert.match(en,/^Cleaning offer «1-комнатная №4», /);assert.match(en,/Answer by 17:29\.$/);
});

test('Q-878: a check sent again says when the answer comes and the last remark, not «в это поле»',async()=>{
 const s=src('lib/participant-security.ts');
 assert.doesNotMatch(s,/return \{message:'Заявка на проверку сохранена/);
 assert.match(s,/Отправлено на проверку, ответ обычно в течение часа\./);
 assert.match(s,/Прошлое замечание: «/);
 const {tServerIn}=await load('i18n');
 assert.match(tServerIn('en','Отправлено на проверку, ответ обычно в течение часа. Прошлое замечание: «Фото тёмные». Если оно не исправлено, проверка не пройдёт.'),/^Sent for the check/);
});

test('Q-879: a decided review or ID settles its notices to the administrators',()=>{
 assert.match(src('lib/doc-checks.ts'),/export async function settleAdminNotices[\s\S]{0,200}UPDATE notifications SET read=1 WHERE read=0 AND substr\(dedupe,1,\?\)=\?/);
 const p=src('lib/participant-security.ts');
 assert.match(p,/Проверка уже рассмотрена\.',409\);\n await settleAdminNotices\(service\.db,'review:'\+id\+':'\);/);
 const i=src('lib/identity-docs.ts');
 assert.equal((i.match(/settleAdminNotices\(\w+(\.db)?,'identity:'\+userId\+':'\)/g)||[]).length,2);
});

test('Q-870: a withdrawn response is said once and taken back from the object card',async()=>{
 const {processJourney}=await load('process-journey');
 assert.equal(processJourney('job',{status:'open'},false,{status:'withdrawn'}).hint,'');
 assert.equal(processJourney('job',{status:'open'},false,{status:'released'}).hint,'Вы отказались от задания.');
 const o=src('mobile/src/JobObject.tsx');
 assert.match(o,/Проведите, чтобы отозвать отклик/);
 assert.match(o,/\{!!error&&!clash&&<Text accessibilityRole="alert"/);
 assert.match(src('mobile/src/MapHome.tsx'),/onWithdraw=\{\(\)=>\{if\(objectJob\)void act\(objectJob\.id,'withdraw'\);\}\}/);
});

test('Q-872/Q-873: list rows name the next step as a step and say «Вы отказались» with the distance',()=>{
 const r=src('mobile/src/RecordCard.tsx');
 assert.match(r,/const rowNext=[^\n]*'отметить приход'/);
 const l=src('mobile/src/JobList.tsx');
 assert.doesNotMatch(l,/можно откликнуться'\)/);
 assert.match(l,/gone==='declined'\?t\('Вы отказались'\)/);
 assert.match(src('mobile/src/MapHome.tsx'),/skip\('x:'\+o\.job_id\)/);
});

test('Q-869/Q-860: «Открыть» of an offer opens the offer; the card «Сейчас» is short, Kaspi one line',()=>{
 const m=src('mobile/src/MapHome.tsx');
 assert.match(m,/setError\(''\);openObject\(offer\);\}\}\/>\}/);
 assert.match(m,/shortJob\(j\.title\)/);
 assert.match(m,/tr\('ждём выезда гостя'\)/);
 assert.doesNotMatch(m,/IconRow stack icon="wallet"/);
 assert.match(m,/dayTitle\(Number\(offer\.start\),clock\)\+' '\+jobClock\(Number\(offer\.start\)\),kmOf\(offer\)/);
});

test('Q-876: a refused check opens the object on the map when it has a point',()=>{
 assert.match(src('mobile/App.tsx'),/owner:review:\[\^:\]\+:rejected:[^\n]*onMap\('property',flat\)/);
});

test('Q-877/Q-880: the AI\'s own note is not a remark to the owner; the last refusal and the cleaning are shown',()=>{
 const w=src('mobile/src/admin/AdminWork.tsx');
 assert.match(w,/const internal=\(c:Row\)=>c\.key==='history'/);
 assert.match(w,/!!r\.last_refused_at&&/);
 const a=src('lib/platform-admin.ts');
 assert.match(a,/ last_refusal,/);assert.match(a,/o\.name owner_name,j\.owner_id,/);
 assert.match(src('mobile/src/admin/AdminPeople.tsx'),/!!p\.job&&<Group>/);
});
