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
