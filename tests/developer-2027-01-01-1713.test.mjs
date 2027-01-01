import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 01.01, запуск разработчика 17:13: Q-1007, Q-1009, Q-1013, Q-1018, Q-1020, Q-1027…1031; возврат Q-747.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-747: the rolling 5 weeks count closed days as the month does',()=>{
 const cal=src('mobile/src/RentalCalendar.tsx');
 assert.match(cal,/const aheadLine=\(shutDays\?tr\('Впереди занято \{n\} · закрыто \{k\} из \{m\} \{days\}'/);
 assert.match(src('lib/i18n-owner.ts'),/'Впереди занято \{n\} · закрыто \{k\} из \{m\} \{days\}':\[/);
});

test('Q-1007: a tap on the pin of an own cleaning opens that cleaning',()=>{
 assert.match(src('mobile/src/MapHome.tsx'),/else if\(j\.assigned_to===userId&&j\.id!==leadJob&&\['assigned','in_progress','submitted'\]\.includes\(j\.status\)\)\{setSelected\(''\);onOpenProcess\('job',j\.id\);\}/);
});

test('Q-1009: both maps fold a price pin under a route stop',()=>{
 for(const p of ['mobile/src/LiveMap.native.tsx','mobile/src/TileMap.tsx']){
  const map=src(p);
  assert.match(map,/const shown=groupWithStops\(/);
  // «important» is read while grouping: it stands before it.
  assert.ok(map.indexOf('const important=')<map.indexOf('const shown=groupWithStops('),p);
 }
});

test('Q-1013: saving a shown place freezes the class guests saw',()=>{
 const svc=src('lib/service.ts');
 assert.match(svc,/if\(shownBefore&&!current\.stay_class\)\{const before=classOfRow\(current,/);
 assert.match(svc,/UPDATE properties SET stay_class=\?,stay_class_by='ai' WHERE id=\? AND stay_class IS NULL/);
});

test('Q-1018/1020: a late-cancellation fee is a row on the main screen of both sides',()=>{
 const home=src('mobile/src/MapHome.tsx');
 assert.match(home,/const waitJob=paidJob\|\|feeJob\|\|handedJob\|\|answeredJob;/);
 assert.match(home,/:feeJob\?<NowFrame/);
 assert.match(home,/needs\.push\(\{key:'cancel-fee:'\+j\.id/);
});

test('Q-1027: the hidden-message line is translated for the reader',async()=>{
 assert.match(src('mobile/src/NativeChats.tsx'),/SERVER_LINES=new Set\(\['Сообщение скрыто после рассмотрения жалобы\.'\]\)/);
 const {tServerIn}=await load('i18n');
 assert.equal(tServerIn('kk','Сообщение скрыто после рассмотрения жалобы.'),'Шағым қаралғаннан кейін хабар жасырылды.');
 assert.equal(tServerIn('en','Сообщение скрыто после рассмотрения жалобы.'),'The message was hidden after a complaint was reviewed.');
});

test('Q-1028/1029: the regular cleaner assigned by a response sees it and the owner hears it once',()=>{
 const svc=src('lib/service.ts'),card=src('mobile/src/JobObject.tsx'),home=src('mobile/src/MapHome.tsx');
 assert.match(svc,/\.\.\.\(regular\?\[\]:\[this\.notify\(j\.owner_id,/);
 assert.match(svc,/if\(regular&&results\[0\]\.meta\.changes\)await this\.db\.batch\(\[this\.notify\(/);
 assert.match(card,/:applied&&job\.status&&job\.status!=='open'\?<Text style=\{o\.done\}>\{t\('Вы назначены · \{when\}'/);
 assert.match(home,/objectJob\.assigned_to===userId&&objectJob\.status!=='open'\)\{const id=String\(objectJob\.id\);setObjectId\(''\);onOpenProcess\('job',id\);\}/);
});

test('Q-1030: «Свой персонал» withdraws the live offer and tells the cleaner',()=>{
 const svc=src('lib/service.ts'),at=svc.indexOf('Q-1030');
 assert.ok(at>0&&at<svc.indexOf("UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE status='offered' AND job_id IN"));
 assert.match(svc,/'cleaner:offer-withdrawn:'\|\|o\.id/);
});

test('Q-1031: an unread guest question of a live booking is a row of «Нужны вы»',()=>{
 const home=src('mobile/src/MapHome.tsx'),app=src('mobile/App.tsx');
 assert.match(home,/for\(const r of chatRooms\)\{const b=r\.kind==='booking'&&Number\(r\.unread\)>0&&r\.latest&&String\(r\.latest\.sender_id\|\|''\)!==''&&String\(r\.latest\.sender_id\)!==uid/);
 assert.match(src('lib/process-discussions.ts'),/SELECT seq,body,created_at,sender_id,/);
 assert.match(app,/setInboxRooms\(Array\.isArray\(inbox\?\.rooms\)\?inbox\.rooms:\[\]\)/);
 assert.match(app,/data=\{data\} inbox=\{inboxRooms\} /);
});
