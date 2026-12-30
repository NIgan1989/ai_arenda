import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load,fixture,now,iso} from './helpers/platform.mjs';
// Очередь 30.12, запуск разработчика 09:13: Q-019, Q-120, Q-397, Q-119, Q-133, Q-139, Q-115, Q-301, Q-136, Q-888.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-397: a stay begun without a check-in does not hold the time against a cleaning for that guest',async()=>{
 const f=await fixture(),t=now();
 f.db.raw.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(t-1800,t+9000,t+9000,f.booking);
 const job={propertyId:f.property,start:iso(t+600),end:iso(t+4200),fee:3000,description:'Срочная уборка'};
 assert.ok((await f.owner.createJob({...job,requestKey:'late-1'})).id);
 // Once the guest is inside, the stay holds its time again.
 f.db.raw.prepare("UPDATE cleaning_jobs SET status='cancelled' WHERE booking_id IS NULL").run();
 f.db.raw.prepare('UPDATE booking_terms SET actual_checkin=? WHERE booking_id=?').run(t-600,f.booking);
 await assert.rejects(f.owner.createJob({...job,requestKey:'late-2'}),/Время занято бронью/);
 assert.throws(()=>f.db.raw.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,assigned_to,checklist,report,created_at) VALUES ('j-late',?,?,NULL,?,?,1,'x','open',NULL,'[]','',?)").run(f.property,'owner',t+600,t+4200,t),/booking_overlap/);
});

test('Q-139: a booking the AI closed says who and why',async()=>{
 const {processStatus}=await load('process-status');
 assert.equal(processStatus('booking',{status:'cancelled',ai_closed:'booking.unpaid_released'},'owner','o').label,'Снял ИИ: оплата не пришла');
 assert.equal(processStatus('booking',{status:'cancelled',ai_closed:'booking.no_show_closed'},'owner','o').label,'Неявка отмечена ИИ');
 assert.equal(processStatus('booking',{status:'cancelled'},'owner','o').label,'Бронь отменена');
 assert.match(src('lib/service.ts'),/'booking\.unpaid_released','booking\.no_show_closed','booking\.no_show_released'\) ORDER BY a\.created_at DESC LIMIT 1\) END ai_closed/);
});

test('Q-119: the other cleaners are told the owner chose someone else',()=>{
 assert.match(src('lib/service.ts'),/'Владелец выбрал другого исполнителя на уборку «'\+j\.title/);
 assert.match(src('lib/service.ts'),/'cleaner:assign-other:'\|\|\?\|\|':'\|\|a\.user_id/);
});

test('Q-133: an answered or gone request notice goes read',async()=>{
 const f=await fixture();
 // The fixture's request was confirmed: its «Подтвердите её…» notice is no longer a live matter.
 const key='owner:booking:'+f.booking;
 f.db.raw.prepare('UPDATE notifications SET read=0 WHERE dedupe=?').run(key);
 assert.match(f.db.raw.prepare('SELECT body FROM notifications WHERE dedupe=?').get(key).body,/Подтвердите/);
 await f.owner.state(false);
 assert.equal(f.db.raw.prepare('SELECT read FROM notifications WHERE dedupe=?').get(key).read,1);
});

test('Q-301: a stale platform calendar is a row of «Нужны вы» and leads the object line',()=>{
 const home=src('mobile/src/MapHome.tsx');
 assert.match(home,/const staleCal=flats\.find\(f=>Number\(f\.calendar_stale\)>0\)/);
 assert.match(home,/onEdit\(String\(staleCal\.id\),'calendars'\)/);
 assert.match(home,/Календарь не обновился · заявки стоят/);
 assert.match(src('lib/service.ts'),/calendar_stale/);
});

test('Q-115, Q-136, Q-888: low rating opens «Есть проблема», quiet hours said, owner told the cost of cancelling',()=>{
 const app=src('mobile/App.tsx');
 assert.equal((app.match(/if\(done&&rating<=2\)whenFree\(\(\)=>raiseIssue\('booking',id,'guest','',undefined,text\)\)/g)||[]).length,2);
 assert.match(app,/Отмена подтверждённой брони снизит вашу надёжность, её видят гости/);
 assert.match(src('mobile/src/OwnerAutopilot.tsx'),/Тихие часы 23:00–08:00/);
});
