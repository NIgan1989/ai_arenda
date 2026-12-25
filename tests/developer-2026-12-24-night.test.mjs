import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
import {runAlive,phoneOf,dayIndex} from '../scripts/synthetic/alive.mjs';
const {recordSpan,bookingWhen}=await load('record-span');
const {lastWishes}=await load('home-order');
const {guestIssues,ownerAnswered}=await load('guest-issues');
const {processStatus}=await load('process-status');
const {cleanerNext}=await load('cleaner-next');
const {placeWords}=await load('place-words');

test('Q-754: the owner reposts an unclaimed cleaning from a later start, not before now and not past a day',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE cleaning_jobs SET status='open',assigned_to=NULL,booking_id=NULL,overdue_step=2,start=?,end=? WHERE id=?").run(now()-5460,now()-60,f.job.id);
  f.db.raw.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(f.booking);
  await assert.rejects(f.owner.jobAction(f.job.id,{action:'repost',start:new Date((now()+2*86400)*1000).toISOString()}),/не позже чем через сутки/);
  const at=Math.ceil((now()+7200)/900)*900;
  assert.match((await f.owner.jobAction(f.job.id,{action:'repost',start:new Date(at*1000).toISOString()})).message,/снова в поиске/);
  const j=f.db.raw.prepare('SELECT start,end FROM cleaning_jobs WHERE id=?').get(f.job.id);
  assert.ok(Math.abs(Number(j.start)-at)<=1,'the new window starts at the time asked');assert.ok(Number(j.end)>Number(j.start));
 }finally{f.db.close();}
});

test('Q-754, Q-755: «Оживление» spreads the reposts over the day, sends cleaners to the emptiest cleaning first, counts a close without a cleaner apart',async()=>{
 const was=globalThis.fetch,at=Date.now()/1000,day=dayIndex(at);
 try{
  const owner={id:'o1',phone:phoneOf(day,'owner',1),name:'Владелец 1'},cleaner={id:'c1',phone:phoneOf(day,'cleaner',1),name:'Исполнитель 1'};
  const calls=[];
  const db={async query(sql){
   if(/FROM profiles p JOIN auth_accounts/.test(sql))return [{...owner,busy:0,noplan:0,due:3},{...cleaner,busy:1,noplan:0,due:0}];
   if(/SELECT synthetic FROM profiles/.test(sql))return [{synthetic:1}];
   if(/FROM payout_details/.test(sql))return [{1:1}];
   if(/GROUP BY a.job_id/.test(sql))return [{job_id:'busy',n:3}];
   if(/NOT EXISTS\(SELECT 1 FROM applications a/.test(sql))return [{n:5}];
   return [];
  }};
  const overdue=['j1','j2','j3'].map((id,i)=>({id,owner_id:'o1',status:'open',assigned_to:null,start:at-9000,end:at-1800,overdue_step:2,version:1+i}));
  const open=[{id:'busy',status:'open',start:at+3600,end:at+7200},{id:'empty',status:'open',start:at+3600,end:at+7200}];
  globalThis.fetch=async(url,init={})=>{
   const path=String(url).replace('http://svc',''),body=init.body?JSON.parse(init.body):undefined;calls.push({path,body});
   const json=(v,status=200)=>({status,json:async()=>v});
   if(path==='/api/mobile/auth/login')return json({token:body.phone===owner.phone?'o1':'c1',user:{id:body.phone===owner.phone?'o1':'c1'}});
   if(path==='/api/state')return json(init.headers.Authorization==='Bearer o1'?{ownProperties:[],bookings:[],jobs:overdue,profile:{avatar_id:'a'}}:{jobs:open,applications:[],profile:{avatar_id:'a'}});
   if(path==='/api/operations/autopilot/state')return json({live:true});
   // The third cleaning has a guest arriving: no later window and no near one, the owner closes it.
   if(path==='/api/jobs/j3'&&body?.action==='repost')return json({error:'Новое время не найти'},409);
   return json({});
  };
  const report=await runAlive({api:'http://svc',seed:'s',db});
  const reposts=id=>calls.filter(c=>c.path==='/api/jobs/'+id&&c.body?.action==='repost').map(c=>c.body);
  assert.equal(reposts('j1')[0].start,undefined,'the first one asks for the nearest time');
  const second=Date.parse(reposts('j2')[0].start)/1000;assert.ok(second-at>=2*3600-60&&second-at<=2*3600+900,'the second one two hours later');
  assert.equal(reposts('j3').length,2,'a later time, then the nearest one');
  assert.deepEqual(report.closedWithoutCleaner,['j3']);assert.equal(report.jobsNoApplicants,5);
  const applies=calls.filter(c=>c.body?.action==='apply').map(c=>c.path);
  assert.equal(applies[0],'/api/jobs/empty','the cleaning nobody answered first');
 }finally{globalThis.fetch=was;}
});

test('Q-744: a banquet to midnight is one day with its hours once',()=>{
 const start=Date.UTC(2026,11,31,13)/1000,end=Date.UTC(2026,11,31,19)/1000;// 18:00 and 00:00 in Almaty
 assert.equal(recordSpan(start,end),'31 декабря, 18:00–24:00');
 assert.equal(bookingWhen({property_type:'banquet',start,end,guests:25,terms:{occasion:'new_year'}}).split(' · ').slice(0,2).join(' · '),'31 декабря · 18:00–24:00');
 assert.equal(recordSpan(start,end+3600),'31 декабря, 18:00 – 1 января, 01:00');
});

test('Q-750: the wishes of the last home order come back for the next one',()=>{
 assert.equal(lastWishes('Уборка на дом: поддерживающая, 2 комнаты. Средства и инвентарь свои. Пожелания: Кот дома, не выпускайте.'),'Кот дома, не выпускайте.');
 assert.equal(lastWishes('Уборка на дом: поддерживающая, 2 комнаты. Средства и инвентарь свои.'),'');
});

test('Q-731: the guest\'s open appeal on the owner\'s booking is the owner\'s to answer until answered',()=>{
 const bookings=[{id:'b1',owner_id:'o',title:'№3'}],issue={id:'i1',status:'open',entity_kind:'booking',entity_id:'b1',opened_role:'guest',opened_by:'g',description:'Горячей воды нет\nДополнение: всё ещё нет'};
 assert.equal(guestIssues([issue],bookings,'o').length,1);
 assert.equal(guestIssues([{...issue,description:issue.description+'\nОтвет второй стороны (владелец, 2026-12-24 07:00 UTC): мастер едет'}],bookings,'o').length,0);
 assert.ok(ownerAnswered({description:'Ответ второй стороны (владелец, …): да'}));
 assert.equal(guestIssues([{...issue,opened_role:'cleaner'}],bookings,'o').length,0);
 assert.equal(guestIssues([issue],bookings,'other').length,0);
});

test('Q-714, Q-753, Q-713: words of cancelled bookings, a released job and the day price',()=>{
 assert.equal(processStatus('booking',{status:'cancelled',owner_cancelled:1,guest_id:'g'},'guest','g').label,'Отменил владелец');
 assert.equal(processStatus('booking',{status:'cancelled',guest_id:'g'},'guest','g').label,'Бронь отменена');
 assert.equal(cleanerNext({status:'open'},{status:'released'},'approved','c').title,'Уборка вернулась в поиск');
 assert.equal(placeWords({price:12500,details:{type:'apartment'},policy:{}}).priceNote,'За 1 сутки · 24 часа');
});
