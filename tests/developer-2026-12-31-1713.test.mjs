import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load} from './helpers/platform.mjs';
// Очередь 31.12, запуск разработчика 17:13: Q-968…970, Q-972, Q-973, Q-977, Q-979, Q-986, Q-987, Q-989…999.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-968: the description the AI writes uses Russian amenity names and says when smoking is allowed',async()=>{
 const {draftDescription,emptyDraft}=await load('listing-draft');
 const d={...emptyDraft(),type:'apartment',city:'Павлодар',capacity:3,amenities:['wifi','kitchen','washer','elevator'],smoking:true};
 const text=draftDescription(d);
 assert.match(text,/Есть: Wi-Fi, кухня, стиральная машина, лифт\./);
 assert.match(text,/Курение разрешено\./);
 assert.match(src('lib/listings.ts'),/export const amenities:Record<string,string>=L\(amenitiesRu\);/);
});

test('Q-969: a deposit returned after a confirmed refund asks about the new part only',async()=>{
 const {unconfirmedBack,guestMoneyWaits}=await load('guest-trips');
 assert.equal(unconfirmedBack({refunded_amount:12500,deposit_returned_amount:5000,back_confirmed:12500}),5000);
 assert.equal(unconfirmedBack({refunded_amount:3500}),3500);
 assert.equal(guestMoneyWaits({status:'cancelled',terms:{refunded_amount:12500,deposit_returned_amount:5000,back_confirmed:12500}}),5000);
 const {processStatus}=await load('process-status');
 assert.match(processStatus('booking',{status:'cancelled',owner_cancelled:1,guest_id:'g',terms:{refunded_amount:12500,deposit_returned_amount:5000,back_confirmed:12500}},'guest','g').label,/5 000 ₸/);
 assert.match(src('lib/service.ts'),/substr\(a\.action,1,23\)='booking\.back_confirmed:' ORDER BY a\.created_at DESC,a\.rowid DESC LIMIT 1\),0\) back_confirmed/);
 assert.match(src('lib/service.ts'),/this\.audit\(bookingId,'booking\.back_confirmed:0'\)/);
 assert.match(src('mobile/App.tsx'),/!owner&&closed&&backNew>0&&!b\.terms\?\.refund_confirmed_at/);
});

test('Q-970: a guest at the door and a cleaning nobody took: «Жильё готово» shows, the pin says «Гость у двери»',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/!\(doorAt>0&&j\.status==='open'&&!j\.assigned_to&&Number\(j\.start\)<=doorAt\)/);
 assert.match(app,/!cleaningBefore\(data\.jobs,b,b\.terms\?\.checkin_reported_at\?clock:0\)/);
 assert.match(src('mobile/src/pin-deal.ts'),/:door\?\[tr\('Гость у двери'\)/);
});

test('Q-972: what an owner kept of a cancelled, refunded stay is income',async()=>{
 const {buildOwnerAnalytics}=await load('owner-analytics');
 const now=Math.floor(Date.UTC(2026,11,31,12)/1000);
 const r=buildOwnerAnalytics({now,owner:'o',places:[{id:'p',title:'№2',created_at:now-90*86400}],bookings:[{id:'b',property_id:'p',guest_id:'g',start:now-2*86400,end:now-86400,amount:7000,status:'cancelled',created_at:now-3*86400,paid_amount:2100,refund_recorded_at:now-86400}],jobs:[],commissions:[],plans:[],expenses:[],reviews:[],views:[]},'month');
 assert.equal(r.money.kept,2100);assert.equal(r.money.revenue,2100);
 assert.match(src('lib/owner-analytics-db.ts'),/t\.refund_recorded_at FROM bookings b/);
});

test('Q-973: the AI promise in its notice makes the row say when it assigns, for a cleaning tomorrow too',async()=>{
 const {autopilotPick}=await load('now-card');
 const now=1_800_000_000,job={id:'j',property_id:'p',start:now+86400,fee:3000};
 const data={ownProperties:[{id:'p',policy:{}}],notifications:[{dedupe:'owner:administrator-propose:a1',created_at:now-60,body:'Откликнулся исполнитель. Назначьте его или через 15 мин ИИ назначит сам.'}]};
 assert.match(autopilotPick(data,job,[{id:'a1',created_at:now-120,name:'Исполнитель 3'}],now),/автопилот в .* назначит: Исполнитель 3/);
});

test('Q-977, Q-979: «Опаздываю» counts as late; cancelling a stay names the assigned cleaner',()=>{
 assert.match(src('lib/service.ts'),/la\.action='job\.cleaner_late' AND la\.actor_id=j\.assigned_to\) cleaner_late/);
 assert.match(src('mobile/src/CleanerEarnings.tsx'),/Number\(j\.cleaner_late\)>0/);
 assert.match(src('mobile/App.tsx'),/tr\('На уборку после этой брони назначен исполнитель: задание снимем, он получит уведомление\.'\)/);
});

test('Q-986: an answer to the sides meets the term; the row is not red «срок прошёл»',()=>{
 assert.match(src('lib/pilot-governance.ts'),/const answered=history\.some\(h=>h\.action==='note'&&h\.actor_role==='platform_admin'&&h\.visibility==='participants'\)/);
 assert.match(src('mobile/src/admin/AdminHub.tsx'),/x\.answered\?t\('ответили · ждёт решения'\)/);
 assert.match(src('mobile/src/admin/AdminWork.tsx'),/\(x\.deadline<=now&&!x\.answered\)/);
});

test('Q-987: the warning link knows the warnings already sent and asks before the second',()=>{
 const w=src('mobile/src/BypassWatch.tsx');
 assert.match(w,/\/api\/admin\/bypass\/warnings\?userId=/);
 assert.match(w,/if\(had&&had\.warnings===1&&state!=='sure'\)\{setState\('sure'\);return;\}/);
 assert.match(src('lib/platform-admin.ts'),/route==='bypass\/warnings'\)return bypassWarningsOf/);
});

test('Q-989, Q-990, Q-993: chats say whose, the pinned swipe names its card, the plate says what waits',()=>{
 assert.match(src('mobile/src/NativeChats.tsx'),/t\('Открыть чат: \{who\} · \{title\}'/);
 assert.match(src('mobile/src/RecordCard.tsx'),/compact&&<Text numberOfLines=\{1\} accessibilityLabel=\{kind==='job'/);
 assert.match(src('mobile/src/MapHome.tsx'),/tripWaiting>1\?tripMany:/);
});

test('Q-991: an owner-cancelled stay asks «Вы заселились?» only after its dates',async()=>{
 assert.match(src('lib/approvals.ts'),/t>=\(Number\(b\.owner_cancelled\)\?b\.end:b\.start\)/);
});

test('Q-992, Q-994, Q-995: words of places, pay on site, the price range on its own line',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/вернёт в течение 3 рабочих дней \{afterLeave\}',\{sum:money\(sum\),afterLeave:wordsOf\(b\)\.afterLeave\}/);
 assert.match(app,/\(payDue\(b,clock\)\.sum>0&&payDue\(b,clock\)\.reported\)/);
 assert.match(src('mobile/src/GuestForm.tsx'),/<Text numberOfLines=\{1\} style=\{f\.under\}>/);
});

test('Q-996…998: range open/close in the calendar, a chosen booked day stays dark, every booking ahead named',()=>{
 const cal=src('mobile/src/RentalCalendar.tsx');
 assert.match(cal,/useEffect\(\(\)=>\{if\(rangeEnd!=null\)setSaid\(null\);\},\[rangeEnd\]\);/);
 assert.match(cal,/onPress=\{\(\)=>void closeRange\(true\)\}/);
 assert.match(cal,/c\.tileStayOn\]\}/);
 assert.match(src('mobile/src/PropertyEdit.tsx'),/t\('Брони \{when\} остаются, новых заявок не будет\.'/);
});

test('Q-999: the owner hears the first offer of a cleaning, not every hop',()=>{
 assert.match(src('lib/dispatch.ts'),/AND NOT EXISTS\(SELECT 1 FROM cleaning_offers o WHERE o\.job_id=\? AND o\.id<>\? AND o\.created_at>\?\)",uuid\(\),service\.userId,ownerText,.*job\.regular_id\?at\+86400:at-3\*3600\)/);
});

test('Q-969 (Codex): the confirmed sum is the one the guest confirmed; «Деньги не пришли» drops it',async()=>{
 const {recordFinance}=await load('finance');
 const f=await fixture();try{
  const terms=()=>f.db.raw.prepare('SELECT * FROM booking_terms WHERE booking_id=?').get(f.booking);
  await recordFinance(f.owner,{kind:'payment',bookingId:f.booking,amount:4000,confirmed:true,note:'Оплата',requestKey:'p'});
  await f.owner.bookingAction(f.booking,{action:'cancel'});
  await f.owner.bookingAction(f.booking,{action:'record_refund',confirmed:true,expectedVersion:terms().version});
  await f.guest.bookingAction(f.booking,{action:'refund_received'});
  const back=async()=>(await f.guest.state()).bookings.find(x=>x.id===f.booking)?.terms?.back_confirmed;
  assert.equal(await back(),4000);
  await f.guest.bookingAction(f.booking,{action:'refund_missing'});
  assert.equal(await back(),0);
 }finally{f.db.close();}
});
