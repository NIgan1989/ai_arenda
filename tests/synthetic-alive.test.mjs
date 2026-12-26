import {test} from 'node:test';import assert from 'node:assert/strict';
import {runAlive,phoneOf,dayIndex} from '../scripts/synthetic/alive.mjs';

// A fake service: answers every call of a turn and records the paths, so the turn's choices can be checked.
function fake({jobs=[],applications=[]}){
 const calls=[],at=Date.now()/1000,day=dayIndex(at),owner=phoneOf(day,'owner',1),cleaner=phoneOf(day,'cleaner',1);
 const users={[owner]:'o1',[cleaner]:'c1'};
 const db={async query(sql,params){
  if(/FROM profiles p JOIN auth_accounts/.test(sql))return [{id:'o1',phone:owner,name:'Айгерим Ким',busy:1},{id:'c1',phone:cleaner,name:'Ерлан Ли',busy:1}];
  if(/SELECT synthetic FROM profiles/.test(sql))return [{synthetic:1}];
  if(/FROM payout_details/.test(sql))return params[0]==='c1'?[{1:1}]:[];
  return [];
 }};
 globalThis.fetch=async(url,init={})=>{
  const path=String(url).replace('http://svc',''),body=init.body?JSON.parse(init.body):undefined;calls.push({path,body});
  const json=v=>({status:200,json:async()=>v});
  if(path==='/api/mobile/auth/login')return json({token:'t',user:{id:users[body.phone]}});
  if(path==='/api/state')return json(init.headers['X-Workspace-Role']==='cleaner'?{jobs,applications,profile:{}}:{ownProperties:[],bookings:[],jobs:[],profile:{}});
  if(path==='/api/operations/autopilot/state')return json({live:true});
  return json({});
 };
 return {calls,db};
}

test('«Оживление» gives an owner without Kaspi the details first, and answers a cleaning again after the service closed the response (Q-559, Q-560)',async()=>{
 const job={id:'j1',status:'open',start:Date.now()/1000+7200,end:Date.now()/1000+12600};
 const was=globalThis.fetch;
 try{
  // The service turned the response down itself (the cleaning moved after a late checkout): respond again.
  let f=fake({jobs:[job],applications:[{job_id:'j1',user_id:'c1',status:'rejected'}]});
  await runAlive({api:'http://svc',seed:'s',db:f.db});
  const pay=f.calls.find(c=>c.path==='/api/operations/payout');
  assert.ok(pay,'the owner gets Kaspi details');assert.match(pay.body.phone,/^\+7799/);
  assert.equal(f.calls.filter(c=>c.path==='/api/operations/payout').length,1,'the cleaner already has them');
  assert.ok(f.calls.some(c=>c.path==='/api/jobs/j1'&&c.body?.action==='apply'));
  // The owner turned her down, or she gave it up herself: no new response.
  for(const a of [{status:'rejected',owner_rejected:1},{status:'released'},{status:'pending'}]){
   f=fake({jobs:[job],applications:[{job_id:'j1',user_id:'c1',...a}]});
   await runAlive({api:'http://svc',seed:'s',db:f.db});
   assert.ok(!f.calls.some(c=>c.path==='/api/jobs/j1'&&c.body?.action==='apply'),JSON.stringify(a));
  }
 }finally{globalThis.fetch=was;}
});

test('«Оживление»: owners with a due stay or an overdue cleaning log in first, an overdue cleaning is reposted, a stay nobody entered is a no-show (Q-357, Q-579, Q-437)',async()=>{
 const was=globalThis.fetch,at=Date.now()/1000,day=dayIndex(at);
 try{
  const owners=[1,2,3].map(n=>({id:'o'+n,phone:phoneOf(day,'owner',n),name:'Владелец '+n}));
  const calls=[];
  const db={async query(sql){
   if(/FROM profiles p JOIN auth_accounts/.test(sql))return [{...owners[0],busy:1,noplan:0,due:0},{...owners[1],busy:0,noplan:1,due:0},{...owners[2],busy:0,noplan:0,due:2}];
   if(/SELECT synthetic FROM profiles/.test(sql))return [{synthetic:1}];
   if(/FROM payout_details/.test(sql))return [{1:1}];
   return [];
  }};
  const jobs=[{id:'j1',owner_id:'o3',status:'open',assigned_to:null,start:at-9000,end:at-1800,overdue_step:2,version:4}];
  const bookings=[{id:'b1',property_id:'p1',owner_id:'o3',status:'confirmed',payment_status:'pending',start:at-90000,end:at-3600,terms:{}}];
  globalThis.fetch=async(url,init={})=>{
   const path=String(url).replace('http://svc',''),body=init.body?JSON.parse(init.body):undefined;calls.push({path,body,token:init.headers?.Authorization});
   const json=v=>({status:200,json:async()=>v});
   if(path==='/api/mobile/auth/login')return json({token:owners.find(o=>o.phone===body.phone).id,user:{id:owners.find(o=>o.phone===body.phone).id}});
   if(path==='/api/state')return json(init.headers.Authorization==='Bearer o3'?{ownProperties:[],bookings,jobs,profile:{avatar_id:'a'}}:{ownProperties:[],bookings:[],jobs:[],profile:{avatar_id:'a'}});
   return json({});
  };
  const report=await runAlive({api:'http://svc',seed:'s',db,maxAuth:2});
  const logins=calls.filter(c=>c.path==='/api/mobile/auth/login').map(c=>c.body.phone);
  assert.deepEqual(logins,[owners[2].phone,owners[1].phone],'the due owner first, then the one without «ИИ»; the last waits');
  assert.equal(report.ownersNoPlan,1);
  const repost=calls.find(c=>c.path==='/api/jobs/j1');
  assert.deepEqual(repost.body,{action:'repost',expectedVersion:4});
  assert.ok(calls.some(c=>c.path==='/api/bookings/b1'&&c.body?.action==='no_show'),'the ended stay without check-in is a no-show');
  assert.ok(!calls.some(c=>c.path==='/api/bookings/b1'&&c.body?.action==='checkout'));
 }finally{globalThis.fetch=was;}
});

test('«Оживление»: participants older than keepDays still log in while they have a live stay or cleaning (Q-664), the hourly turn takes only what is due (Q-436)',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const was=globalThis.fetch,at=Date.now()/1000,day=dayIndex(at)-14,old=at-14*86400;
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE profiles(id TEXT,name TEXT,roles TEXT,synthetic INT,created_at INT);CREATE TABLE auth_accounts(id TEXT,phone TEXT);
  CREATE TABLE bookings(id TEXT,property_id TEXT,guest_id TEXT,status TEXT,start INT,end INT);CREATE TABLE properties(id TEXT,owner_id TEXT,published INT);
  CREATE TABLE cleaning_jobs(id TEXT,owner_id TEXT,assigned_to TEXT,status TEXT,start INT,end INT);CREATE TABLE payout_details(user_id TEXT,phone TEXT);
  CREATE TABLE autopilot_plans(user_id TEXT,role TEXT,status TEXT);CREATE TABLE applications(id TEXT,job_id TEXT,user_id TEXT,status TEXT);`);
 const owners=[1,2,3].map(n=>({id:'o'+n,phone:phoneOf(day,'owner',n)}));
 for(const o of owners){sql.prepare('INSERT INTO profiles VALUES(?,?,?,1,?)').run(o.id,'Владелец',"[\"owner\"]",old);sql.prepare('INSERT INTO auth_accounts VALUES(?,?)').run(o.id,o.phone);sql.prepare("INSERT INTO payout_details VALUES(?, '+77990000000')").run(o.id);sql.prepare("INSERT INTO autopilot_plans VALUES(?,'owner','active')").run(o.id);}
 for(let n=0;n<3;n++)sql.prepare('INSERT INTO properties VALUES(?,?,1)').run('p'+n,'o1');
 sql.prepare("INSERT INTO cleaning_jobs VALUES('j1','o2',NULL,'open',?,?)").run(at-9000,at-1800);
 sql.prepare("INSERT INTO properties VALUES('p9','o3',1)").run();
 // Q-739: an old cleaner with nothing of their own helps with the open overdue cleaning in the quick turn.
 const helper={id:'c1',phone:phoneOf(day,'cleaner',1)};
 sql.prepare('INSERT INTO profiles VALUES(?,?,?,1,?)').run(helper.id,'Исполнитель',"[\"cleaner\"]",old);sql.prepare('INSERT INTO auth_accounts VALUES(?,?)').run(helper.id,helper.phone);
 sql.prepare("INSERT INTO bookings VALUES('b1','p9','g1','confirmed',?,?)").run(at+86400,at+90000);
 const db={async query(q,params=[]){
  if(/FROM profiles p JOIN auth_accounts/.test(q)||/FROM payout_details|autopilot_plans/.test(q)&&!/SELECT synthetic/.test(q))return sql.prepare(q).all(...params);
  if(/SELECT synthetic FROM profiles/.test(q))return [{synthetic:1}];
  return [];
 }};
 const calls=[];
 try{
  globalThis.fetch=async(url,init={})=>{
   const path=String(url).replace('http://svc',''),body=init.body?JSON.parse(init.body):undefined;calls.push({path,body});
   const json=v=>({status:200,json:async()=>v});
   if(path==='/api/mobile/auth/login')return json({token:'t',user:{id:[...owners,helper].find(o=>o.phone===body.phone).id}});
   if(path==='/api/state')return json({ownProperties:[],bookings:[],jobs:[],profile:{avatar_id:'a'}});
   return json({});
  };
  await runAlive({api:'http://svc',seed:'s',db});
  const logins=calls.filter(c=>c.path==='/api/mobile/auth/login').map(c=>c.body.phone).sort();
  assert.deepEqual(logins,[owners[1].phone,owners[2].phone,helper.phone].sort(),'the old owner without anything live stays out of the turn');
  // The hourly quick turn (Q-436) takes only who has something due now: the overdue cleaning, not tomorrow's stay.
  calls.length=0;
  const report=await runAlive({api:'http://svc',seed:'s',db,quick:true});
  assert.deepEqual(calls.filter(c=>c.path==='/api/mobile/auth/login').map(c=>c.body.phone),[owners[1].phone,helper.phone],'the due owner, then a cleaner for the cleaning he reposts (Q-739)');
  assert.ok(!calls.some(c=>c.path==='/api/listings'||c.path==='/api/bookings'),'no new objects or stays in a quick turn');
  assert.equal(report.quick,true);
 }finally{globalThis.fetch=was;}
});

test('«Оживление»: a cleaner answers the cleanings that end first, not the first 8 in the list, and starts an assigned one in its window (Q-706)',async()=>{
 const was=globalThis.fetch,at=Date.now()/1000;
 try{
  // Ten later cleanings first in the list, the urgent reposted one last.
  const jobs=[...Array(10).keys()].map(n=>({id:'late'+n,status:'open',start:at+86400+n*3600,end:at+90000+n*3600})).concat([{id:'urgent',status:'open',start:at+3600,end:at+9000},{id:'mine',status:'assigned',assigned_to:'c1',start:at+600,end:at+3000}]);
  const f=fake({jobs});
  await runAlive({api:'http://svc',seed:'s',db:f.db});
  const applied=f.calls.filter(c=>c.body?.action==='apply').map(c=>c.path);
  assert.ok(applied.includes('/api/jobs/urgent'),'the urgent cleaning is answered');
  assert.equal(new Set(applied).size,8,'no more than 8 new answers a turn');
  assert.ok(f.calls.some(c=>c.path==='/api/jobs/mine'&&c.body?.action==='start'),'the assigned cleaning starts');
 }finally{globalThis.fetch=was;}
});

test('«Оживление»: an owner whose open cleaning has answers comes into the quick turn and picks the next one when the first is refused (Q-773)',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const was=globalThis.fetch,at=Date.now()/1000,day=dayIndex(at)-14,old=at-14*86400;
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE profiles(id TEXT,name TEXT,roles TEXT,synthetic INT,created_at INT);CREATE TABLE auth_accounts(id TEXT,phone TEXT);
  CREATE TABLE bookings(id TEXT,property_id TEXT,guest_id TEXT,status TEXT,start INT,end INT);CREATE TABLE properties(id TEXT,owner_id TEXT,published INT);
  CREATE TABLE cleaning_jobs(id TEXT,owner_id TEXT,assigned_to TEXT,status TEXT,start INT,end INT);CREATE TABLE payout_details(user_id TEXT,phone TEXT);
  CREATE TABLE autopilot_plans(user_id TEXT,role TEXT,status TEXT);CREATE TABLE applications(id TEXT,job_id TEXT,user_id TEXT,status TEXT);`);
 const owner={id:'o1',phone:phoneOf(day,'owner',1)};
 sql.prepare('INSERT INTO profiles VALUES(?,?,?,1,?)').run(owner.id,'Владелец','["owner"]',old);sql.prepare('INSERT INTO auth_accounts VALUES(?,?)').run(owner.id,owner.phone);
 sql.prepare("INSERT INTO payout_details VALUES(?, '+77990000000')").run(owner.id);sql.prepare("INSERT INTO autopilot_plans VALUES(?,'owner','active')").run(owner.id);
 for(let n=0;n<3;n++)sql.prepare('INSERT INTO properties VALUES(?,?,1)').run('p'+n,'o1');
 // The cleaning is later today, not overdue: only its answers make the owner due.
 sql.prepare("INSERT INTO cleaning_jobs VALUES('j1','o1',NULL,'open',?,?)").run(at+4*3600,at+6*3600);
 sql.prepare("INSERT INTO applications VALUES('a1','j1','c1','pending'),('a2','j1','c2','pending')").run();
 const db={async query(q,params=[]){
  if(/FROM profiles p JOIN auth_accounts/.test(q)||/FROM payout_details|autopilot_plans/.test(q)&&!/SELECT synthetic/.test(q))return sql.prepare(q).all(...params);
  if(/SELECT synthetic FROM profiles/.test(q))return [{synthetic:1}];
  return [];
 }};
 const calls=[];
 try{
  globalThis.fetch=async(url,init={})=>{
   const path=String(url).replace('http://svc',''),body=init.body?JSON.parse(init.body):undefined;calls.push({path,body});
   const json=(v,status=200)=>({status,json:async()=>v});
   if(path==='/api/mobile/auth/login')return json({token:'t',user:{id:owner.id}});
   if(path==='/api/state')return json({ownProperties:[],bookings:[],jobs:[{id:'j1',owner_id:'o1',status:'open',start:at+4*3600,end:at+6*3600}],applications:[{id:'a1',job_id:'j1',status:'pending'},{id:'a2',job_id:'j1',status:'pending'}],profile:{avatar_id:'a'}});
   if(path==='/api/jobs/j1'&&body?.applicationId==='a1')return json({error:'Пересекается с другой уборкой'},409);
   return json({});
  };
  await runAlive({api:'http://svc',seed:'s',db,quick:true});
  assert.deepEqual(calls.filter(c=>c.path==='/api/mobile/auth/login').map(c=>c.body.phone),[owner.phone],'the owner with answers is due');
  const tried=calls.filter(c=>c.path==='/api/jobs/j1'&&c.body?.action==='assign').map(c=>c.body.applicationId);
  assert.deepEqual(tried.slice(0,2),['a1','a2'],'the second answer after the first is refused');
 }finally{globalThis.fetch=was;}
});

test('«Оживление»: a guest whose place is taken for those days tries the next places instead of giving up (Q-792)',async()=>{
 const was=globalThis.fetch,day=dayIndex(Date.now()/1000),phone=phoneOf(day,'guest',1),calls=[];
 const places=['p1','p2','p3','p4'].map(id=>({id}));
 const db={async query(sql){
  if(/FROM profiles p JOIN auth_accounts/.test(sql))return [{id:'g1',phone,name:'Гость',busy:0,due:0}];
  if(/SELECT synthetic FROM profiles/.test(sql))return [{synthetic:1}];
  if(/SELECT x\.id FROM properties x/.test(sql))return places;
  return [];
 }};
 try{
  for(const free of [2,null]){
   calls.length=0;let quotes=0;
   globalThis.fetch=async(url,init={})=>{
    const path=String(url).replace('http://svc',''),body=init.body?JSON.parse(init.body):undefined;calls.push({path,body});
    const json=(v,status=200)=>({status,json:async()=>v});
    if(path==='/api/mobile/auth/login')return json({token:'g1',user:{id:'g1'}});
    if(path==='/api/state')return json({bookings:[],profile:{avatar_id:'a'}});
    if(path==='/api/catalog')return json({properties:places});
    if(path==='/api/quote'){quotes++;return quotes===free?json({total:1}):json({error:'Этот интервал уже занят, включая время уборки.'},409);}
    return json({});
   };
   const report=await runAlive({api:'http://svc',seed:'s',db});
   const tried=calls.filter(c=>c.path==='/api/quote').map(c=>c.body.propertyId),booked=calls.filter(c=>c.path==='/api/bookings');
   if(free){
    assert.equal(tried.length,2);assert.notEqual(tried[0],tried[1],'another place, not the same one again');
    assert.equal(booked.length,1);assert.equal(booked[0].body.propertyId,tried[1]);
    assert.ok(!report.deviations.some(d=>d.what==='цена'),'a taken place on the way is not a deviation');
   }else{
    assert.equal(new Set(tried).size,places.length,'every place once');assert.equal(booked.length,0);
    assert.equal(report.deviations.filter(d=>d.what==='цена').length,1,'one deviation when all are taken');
   }
  }
 }finally{globalThis.fetch=was;}
});
