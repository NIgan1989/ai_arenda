import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now} from './helpers/platform.mjs';
// Очередь 29.12, запуск разработчика 13:13.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-893: the owner turns a request down, the guest hears of similar free places at once',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE bookings SET status='requested',expires_at=? WHERE id=?").run(now()+900,f.booking);
  await f.owner.bookingAction(f.booking,{action:'reject'});
  const note=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='guest' AND dedupe=?").get('guest:booking-rejected:'+f.booking);
  assert.match(note.body,/^Владелец отклонил заявку на «/);
  assert.match(note.body,/Похожие свободные варианты|Выберите другой вариант/);
 }finally{f.db.close();}
});

test('Q-884: an expired or rejected request does not say «Бронь уже не действует» for a call',async()=>{
 const {callAllowed,appCallAllowed}=await load('process-discussions'),t=now();
 for(const status of ['expired','rejected']){
  assert.equal(callAllowed({kind:'booking',status,start:t+3600,end:t+7200},false,t).note,'Звонок только по подтверждённой брони.');
  assert.equal(appCallAllowed({kind:'booking',status,start:t+3600,end:t+7200},false,t).note,'Звонок только по подтверждённой брони.');
 }
 assert.equal(appCallAllowed({kind:'booking',status:'cancelled',start:t+3600,end:t+7200},false,t).note,'Бронь уже не активна.');
});

test('Q-881: a notice of a chat message names its chat',async()=>{
 const {noticeRoom}=await load('notice-feed');
 assert.equal(noticeRoom('guest:discussion:room-1:7'),'room-1');
 assert.equal(noticeRoom('guest:booking-rejected:b1'),'');
 assert.match(src('mobile/App.tsx'),/const room=noticeRoom\(n\.dedupe\);if\(room\)return/);
});

test('Q-896: «Поехали» and «я на месте» wait for the time the server takes them',async()=>{
 const {goEarly,leaveBy,arriveFrom}=await load('job-steps'),t=Math.floor(Date.UTC(2026,11,29,6,35)/1000);
 const job={start:t+6*3600+25*60,end:t+8*3600};
 assert.equal(goEarly(job,t),true);assert.equal(goEarly(job,job.start-80*60),false);
 assert.equal(leaveBy(job,t),'Выезд к 17:30');
 assert.equal(arriveFrom(job,t),'Отметить «я на месте» можно с 17:00');
 assert.equal(arriveFrom(job,job.start-30*60),'');
 const s=src('mobile/src/MapHome.tsx');
 assert.match(s,/isNext&&!here&&!goEarly\(j,clock\)\?<DarkButton title=\{tr\('Поехали'\)\}/);
 assert.match(s,/onArrived=\{j&&j\.status==='assigned'&&!j\.arrived_at&&!tooEarly\(j,clock\)/);
});

test('Q-897: in «Задания рядом» the rows one cannot answer go to the end of their day',async()=>{
 const {clashLastRows}=await load('job-steps');
 const rows=[{id:'a',title:'Сегодня'},{id:'b',title:''},{id:'c',title:''},{id:'d',title:'Завтра'},{id:'e',title:''}];
 assert.deepEqual(clashLastRows(rows,id=>id==='a'||id==='d'),[{id:'b',title:'Сегодня'},{id:'c',title:''},{id:'a',title:''},{id:'e',title:'Завтра'},{id:'d',title:''}]);
});

test('Q-899: one way to say the work time',async()=>{
 const {cleaningTime}=await load('job-place');
 assert.equal(cleaningTime(90),'≈ 1,5 ч');assert.equal(cleaningTime(45),'≈ 45 мин');
});

test('Q-890, Q-891: the facts of a place on one line with « · », the deposit said in full',()=>{
 const s=src('mobile/src/PropertyListing.tsx');
 assert.match(s,/split\(\/\\n\| · \/\)/);
 assert.match(s,/t\('Депозит \{v\}, вернётся после выезда'/);
 assert.doesNotMatch(s,/t\('Депозит \{v\}, вернётся',/);
});

test('Q-883, Q-886, Q-887, Q-901, Q-902, Q-903, Q-900: words and admin rows',async()=>{
 const {WORDS}=await load('i18n-words');
 for(const k of ['обычно {low}–{high} тыс. ₸','от','до','Об оплате и возвратах','Выезд к {time}'])assert.ok(WORDS[k],k);
 assert.match(src('mobile/src/AccountControl.tsx'),/active==='guest'\?t\('Об оплате и возвратах'\)/);
 const app=src('mobile/App.tsx');
 assert.doesNotMatch(app,/t\('Не короче 10 символов'\)/);
 assert.match(app,/onChangeText=\{v=>\{setName\(v\);if\(error\)setError\(''\);\}\}/);
 const work=src('mobile/src/admin/AdminWork.tsx');
 assert.doesNotMatch(work,/Toggle title=\{t\('Тестовые'\)/);
 assert.match(work,/tab==='yours'&&<View style=\{w\.sortRow\}>/);
 assert.match(work,/r\.role==='owner'&&r\.property_id\?\(\)=>go\(\{id:'property'/);
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/waited\(x\.since\|\|x\.created_at/);assert.match(hub,/refusal:x\.refusal/);
});
