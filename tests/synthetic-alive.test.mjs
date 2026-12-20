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
