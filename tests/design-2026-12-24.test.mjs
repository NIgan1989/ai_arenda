import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now} from './helpers/platform.mjs';
const {adminWaiting,adminWaitingAges}=await load('admin-waiting');
const {calendarProvider}=await load('external-calendar');
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

// Designer's D-049…D-054 (staff/dizainer/2026-12-24), agreed by Дулат 2026-12-25 («делай сразу»).
test('D-054: «Работа» knows since when the oldest thing of each list waits, by the rules of the counts',async()=>{
 const f=await fixture();try{
  const db=f.db,at=now();
  db.raw.prepare('DELETE FROM participant_reviews').run();
  let g=await adminWaitingAges(db,'owner');
  assert.equal(g.reviewsSince,0);assert.equal(g.places,0);
  db.raw.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,status,reference,created_at) VALUES ('r-old','owner','owner',?,'pending','x',?)").run(f.property,at-1500);
  db.raw.prepare("INSERT INTO participant_reviews(id,user_id,role,status,reference,created_at) VALUES ('r-new','cleaner','cleaner','pending','x',?)").run(at-60);
  g=await adminWaitingAges(db,'owner');
  assert.equal(g.reviewsSince,at-1500,'the oldest request');
  assert.equal(g.places,1,'one of them is a place');
  assert.equal((await adminWaiting(db,'owner')).reviews,2,'the same requests as the count');
  // A test participant is not counted and gives no age.
  db.raw.prepare('UPDATE profiles SET synthetic=1 WHERE id=?').run('owner');
  g=await adminWaitingAges(db,'owner');
  assert.equal(g.reviewsSince,at-60);assert.equal(g.places,0);
 }finally{f.db.close();}
});

test('D-051: Суточно.kz is named as a platform of its own',()=>{
 assert.equal(calendarProvider('https://sutochno.kz/calendar/ical/1.ics').label,'Суточно');
 assert.equal(calendarProvider('https://www.airbnb.com/calendar/ical/1.ics').label,'Airbnb');
 assert.match(src('lib/external-calendar.ts'),/calendarHosts=\[[^\]]*'sutochno\.kz'/,'the advertised Суточно.kz links pass the host check (Codex, PR #411)');
 const cal=src('mobile/src/FlatCalendars.tsx');
 assert.match(cal,/name:'Airbnb'[\s\S]*name:'Booking.com'[\s\S]*name:'Суточно.kz'/,'the three platforms as rows');
 assert.match(cal,/t\('Другая площадка'\)/);assert.match(cal,/t\('ОТДАТЬ НАШИ БРОНИ ПЛОЩАДКАМ'\)/);
 assert.doesNotMatch(cal,/t\('Подключить площадку'\)\} disabled/,'no single button at the bottom of the list');
});

test('D-049, D-050, D-052, D-053: the screens follow the boards',()=>{
 const card=src('mobile/src/RecordCard.tsx');
 assert.match(card,/if\(compact&&!unfolded&&waiting\)/,'the guest request is a card of its own in «Мои брони»');
 assert.match(card,/t\('Ответ придёт до \{t\}'/);assert.match(card,/t\('Отменить заявку'\)/);
 const app=src('mobile/App.tsx');
 assert.match(app,/gNow==='rate'\?<GuestRateRow /,'a stay to rate is a row with stars');
 assert.match(app,/pastOpen\|\|!\['past','cancelled'\]\.includes\(guestGroupOf\(b\)\)/,'«Прошлые» are folded');
 const pilot=src('mobile/src/OwnerAutopilot.tsx');
 assert.doesNotMatch(pilot,/NativePayWay/,'no second frame «Выключен · включается в объекте»');
 assert.match(pilot,/accessibilityLabel=\{tr\('Автопилот: все объекты'\)\}/);
 assert.match(src('mobile/src/GuestMode.tsx'),/off:'Ведёте сами',manual:'Ведёте сами',auto:'ИИ ведёт'/);
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/\{showOff\?offCard:<>\{nowCard\}\{offRow\}<\/>\}/,'off the line the folded sheet says so too (Q-736: with a row under an own cleaning)');
 assert.match(map,/needKaspi&&<View style=\{h\.offStep\}>/,'Kaspi is a row under «Выйти на линию»');
 const money=src('mobile/src/CleanerEarnings.tsx');
 assert.doesNotMatch(money,/successSoft/,'no mint bars');
 assert.match(money,/kaspi===false&&/);assert.match(money,/t\('Напомнить'\)/);assert.match(money,/t\('Неделя'\)/);
});
