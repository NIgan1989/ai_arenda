import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 30.12, запуск разработчика 21:13: Q-876 (вернуть), Q-943, Q-954…Q-962.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-954: a cleaner removed by the AI is not told the owner chose someone else',async()=>{
 const {processJourney}=await load('process-journey');
 // Q-976: the plate «ИИ снял вас с уборки» says it once; the line under the steps is empty.
 assert.equal(processJourney('job',{status:'open'},false,{status:'removed'}).hint,'');
 assert.equal(processJourney('job',{status:'open'},false,{status:'rejected'}).hint,'Владелец выбрал другого исполнителя.');
});
test('Q-955: a cleaner who warned about being late is not told «не ответили»',()=>{
 const s=src('lib/overdue-cleaning.ts');
 assert.match(s,/a\.actor_id=j\.assigned_to AND a\.action='job\.cleaner_late'\) warned/);assert.match(s,/вы предупредили об опоздании, но не начали её к/);assert.match(s,/исполнитель предупредил об опоздании, но не начал уборку/);
 assert.doesNotMatch(src('lib/cleaner-next.ts'),/ответа не было/);
});
test('Q-956: the day of «Мой день» shows only the clock, «Начать можно завтра с …»',()=>{
 assert.match(src('mobile/src/MapHome.tsx'),/time=\{timeLabel\(j\.start,Number\(j\.start\)\)/);
});
test('Q-958/959/960: Kaspi asked once, the button named as it is, «Опаздываю» short',()=>{
 const m=src('mobile/src/MapHome.tsx'),a=src('mobile/App.tsx');
 assert.match(m,/!data\.payout\?\.phone&&!kaspiOwed&&<IconRow icon="wallet"/);
 assert.doesNotMatch(src('lib/service.ts')+src('lib/owner-silence.ts'),/кнопка «Указать Kaspi»/);
 assert.match(a,/confirm\('jobs\/'\+id,\{action:'late'\},tr\('Опаздываю'\)/);
});
test('Q-962: a message to the sides says who got it',()=>{
 const s=src('lib/pilot-governance.ts');assert.match(s,/Заметка сохранена, стороны её не видят\./);assert.match(s,/'Отправлено '\+who\.join\(' и '\)/);
});
test('Q-943 and Q-876: the deposit still owed is on the refund line; a refused check opens the card through the map',()=>{
 const a=src('mobile/App.tsx');
 assert.match(a,/депозит \{d\} ещё у него/);
 assert.doesNotMatch(a,/own\.location\?\.latitude/);
});
