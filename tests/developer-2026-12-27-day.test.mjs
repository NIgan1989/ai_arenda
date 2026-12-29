import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 27.12, запуск разработчика 13:13: Q-809/810/812/835 (дизайн D-063/064/066/072), Q-824…829.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const {signalSubject,URGENT_SIGNALS}=await load('admin-waiting');

test('Q-824: a signal knows its booking, cleaning or place, and the admin can open it with the people to call',()=>{
 assert.deepEqual(signalSubject('admin:silence-checkin:b1:a1'),{kind:'silence-checkin',entity:'booking',id:'b1'});
 assert.deepEqual(signalSubject('admin:door-wait:j1:1700:a1'),{kind:'door-wait',entity:'job',id:'j1'});
 assert.deepEqual(signalSubject('admin:photo-twins:p1:x,y:a1'),{kind:'photo-twins',entity:'property',id:'p1'});
 assert.deepEqual(signalSubject('admin:charge-limit:a1'),{kind:'charge-limit',entity:'',id:''});
 assert.match(src('lib/platform-admin.ts'),/route==='signal'\)return adminSignalCase/);
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/case 'signal':return <SignalCase/);
 assert.match(hub,/open\('tel:'\+phone\)/);
});

test('Q-825/827: urgent signals first and kept by «Убрать все»; the repeated photos are one folded line; door-wait names the cleaner',()=>{
 assert.ok(URGENT_SIGNALS.includes('door-wait')&&URGENT_SIGNALS.includes('silence-checkin'));
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/'door-wait':'Исполнитель ждёт у двери'/);
 assert.match(hub,/kind:'photo-twins'/);
 assert.match(hub,/Убрать несрочные сигналы/);
});

test('Q-828/835 (D-072): background tasks grouped by kind with names, a problem frame only for a real problem',async()=>{
 const hub=src('mobile/src/admin/AdminHub.tsx');
 for(const name of ['Проверка заявок ИИ','Обращения','Списания с карт','Подбор исполнителей','Повторы фото','Номера гостиниц'])assert.ok(hub.includes(name),name);
 assert.match(hub,/Не подключено до запуска · \{n\}/);
 assert.match(hub,/Запустить проверку/);
 assert.match(hub,/export function jobGroups/);
});

test('Q-809 (D-063): the offer swipe is pinned to the sheet; Q-810 (D-064): the place grid takes the width and names the next place',()=>{
 const offer=src('mobile/src/CleanerOffer.tsx');
 assert.match(offer,/if\(pinned\)onFoot!\(swipe\)/);
 // Q-809 (вернуть 28.12): pinned in the folded sheet too, where the swipe was below the screen.
 assert.match(src('mobile/src/MapHome.tsx'),/offer=\{proposal\} onFoot=\{setFoot\}/);
 const photos=src('mobile/src/JobPhotos.tsx');
 assert.match(photos,/whole:\{flex:1,minWidth:0,gap:8\}/);
 assert.match(photos,/t\('Снять: \{v\}',\{v:nextPlace\}\)/);
});

test('Q-829: skipped or declined jobs nearby are not «открытых заданий нет»',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/:free\.length\?<NowFrame dot="calm" kicker=\{tr\('Сейчас'\)\} title=\{tr\('Задания рядом · \{n\}'/);
 // Q-873: a declined offer is marked «x:» and says «Вы отказались».
 assert.match(map,/passed=\{id=>skipped\.includes\('x:'\+id\)\?'declined':skipped\.includes\(id\)\}/);
 assert.match(src('mobile/src/JobList.tsx'),/gone\?t\('Вы пропустили'\)/);
});
