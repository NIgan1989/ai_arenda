import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,now,load} from './helpers/platform.mjs';
// Очередь 25.12, запуск разработчика 17:13: D-059 «Люди», D-060 «Деньги», Q-774, Q-775, Q-781.

test('Q-774: a guest in a conflict with the owner gets the way to the administrator, not a search for housing',async()=>{
 const {assistantReply}=await load('domain');
 for(const text of ['Владелец грубит в чате и грозит не вернуть депозит, если опоздаю. Что делать?','Хозяин угрожает','Не отдаёт ключи и хамит']){
  const r=assistantReply(text,'guest',true);
  assert.match(r.text,/Пожаловаться/,text);assert.match(r.text,/Есть проблема/,text);assert.equal(r.action,'bookings',text);
 }
 assert.equal(assistantReply('Владелец грубит','cleaner',true).action,'jobs');
 assert.doesNotMatch(assistantReply('Найди жильё на сутки','guest',true).text,/Пожаловаться/);
});

test('Q-775: a cancelled booking with a refund the guest has not confirmed stays open and says what to check',async()=>{
 const {guestMoneyWaits,guestTrips}=await load('guest-trips');
 const at=Math.floor(Date.now()/1000);
 const refund={id:'b1',guest_id:'g',title:'Жильё',status:'cancelled',start:at-3600,end:at+3600,terms:{refunded_amount:3500}};
 assert.equal(guestMoneyWaits(refund),3500);
 const trips=guestTrips({user:{id:'g'},bookings:[refund]},at);
 assert.equal(trips[0].open,true);assert.match(trips[0].status,/Проверьте возврат 3/);
 assert.equal(guestMoneyWaits({...refund,terms:{refunded_amount:3500,refund_confirmed_at:at}}),0);
 // A deposit the owner holds and has not returned keeps it on top too.
 assert.equal(guestMoneyWaits({...refund,terms:{deposit:5000,deposit_status:'owner_verified'}}),5000);
 assert.equal(guestMoneyWaits({...refund,status:'confirmed'}),0);
 // Codex (PR #413): a deposit partly returned counts only what is still with the owner.
 assert.equal(guestMoneyWaits({...refund,terms:{deposit:10000,deposit_status:'owner_verified',deposit_balance:6000,refunded_amount:0,deposit_returned_amount:4000,refund_confirmed_at:at}}),6000);
});

test('Q-781: «Свой персонал» withdraws the offers of the cancelled cleanings and tells the owner',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("INSERT INTO cleaning_offers(id,job_id,worker_id,job_version,start,end,fee,status,created_at,expires_at) VALUES ('off1',?,'cleaner',1,?,?,3000,'offered',?,?)").run(f.job.id,f.job.start,f.job.end,now(),now()+600);
  const v={lv:0,pv:f.db.raw.prepare('SELECT version FROM property_policies WHERE property_id=?').get(f.property).version};
  const body={title:'Test apartment',city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS',description:'Квартира в центре для проверки персонала.',price:10000,rooms:1,capacity:2,cleaningMinutes:90,photos:[],published:false,expectedVersion:v.lv,policyVersion:v.pv,ownStaff:true,
   details:{type:'apartment',area:30,beds:2,bathrooms:1,floor:1,floors:5,checkinMethod:'meet',amenities:['wifi'],pets:false,smoking:false,parties:false},
   rental:{hourlyPrice:2000,minHours:2,nightlyPrice:9000,checkinTime:'14:00',checkoutTime:'12:00',deposit:0,houseRules:'Тишина после 23:00.'}};
  const r=await f.owner.saveListing(f.property,body);
  assert.match(r.message,/снята с подбора: её делают ваши люди/);
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE id='off1'").get().status,'superseded');
  assert.equal(f.db.raw.prepare('SELECT status FROM cleaning_jobs WHERE id=?').get(f.job.id).status,'cancelled');
 }finally{f.db.close();}
});

test('D-059: «Люди» shows who waits for a check, since when, the verified identity and the last sign-in',async()=>{
 const {readPlatformAdmin}=await load('platform-admin');
 const f=await fixture();try{
  const assigned={PLATFORM_ADMIN_IDS:f.guest.userId};
  f.db.raw.prepare("DELETE FROM identity_docs WHERE user_id='guest'").run();
  f.db.raw.prepare("INSERT INTO identity_docs(id,user_id,width,height,bytes,created_at) VALUES ('d1','cleaner',10,10,10,?)").run(now()-1500);
  f.db.raw.prepare("INSERT INTO identity_docs(id,user_id,width,height,bytes,created_at,checked_at) VALUES ('d2','owner',10,10,10,?,?)").run(now()-86400,now()-3600);
  const all=await readPlatformAdmin(f.guest,'users',{},assigned);
  assert.equal(all.counts.waiting>=1,true);
  const cleaner=all.users.find(u=>u.id==='cleaner'),owner=all.users.find(u=>u.id==='owner');
  assert.ok(Number(cleaner.identity_waiting)>0);assert.ok(Number(owner.identity_checked)>0);assert.equal(owner.identity_waiting,null,'a checked identity does not wait');
  const waiting=await readPlatformAdmin(f.guest,'users',{waiting:'1'},assigned);
  assert.ok(waiting.users.some(u=>u.id==='cleaner'));assert.ok(!waiting.users.some(u=>u.id==='guest'));
 }finally{f.db.close();}
});

test('D-060: «Деньги» reads a period: this month, the one before and the year',async()=>{
 const {readPlatformAdmin}=await load('platform-admin');
 const f=await fixture();try{
  const assigned={PLATFORM_ADMIN_IDS:f.guest.userId};
  for(const period of ['','prev','year']){
   const r=await readPlatformAdmin(f.guest,'money',{period},assigned);
   if(r.money===null)continue; // before the finance tables exist the card is simply absent
   assert.equal(r.money.period,period);
   assert.equal(r.money.expenses,r.money.net-r.money.revenue);
   assert.equal(typeof r.money.received,'number');assert.ok(r.money.pending>=0);
  }
  await assert.rejects(readPlatformAdmin(f.owner,'money',{},assigned),e=>e.status===403);
 }finally{f.db.close();}
});
