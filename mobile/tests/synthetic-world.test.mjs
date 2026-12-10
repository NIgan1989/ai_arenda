import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createApp} from '../server/app.mjs';
import {photo} from '../../tests/fixtures/photo.mjs';
import {runAlive} from '../../scripts/synthetic/alive.mjs';

// Тестовые участники «Оживления» (2026-12-10): проходят дела целиком, но живут в своём мире — настоящий гость их
// объектов не видит и забронировать не может; пока настоящих участников меньше 50 000, сервис ничего не берёт.
test('synthetic participants live their own world and the launch is free',async()=>{
 const root=resolve('outputs');mkdirSync(root,{recursive:true});const folder=mkdtempSync(join(root,'synthetic-'));
 const app=createApp({filename:join(folder,'f.sqlite'),maintenance:false,adminIds:'',operationsConfig:{TELEGRAM_BOT_TOKEN:'',SMS_GATEWAY_TOKEN:'',WHATSAPP_GATEWAY_TOKEN:'',PAYMENT_GATEWAY_TOKEN:'',ACCESS_ENCRYPTION_KEY:'fixture-synthetic-key-'.repeat(3)}});
 await new Promise(done=>app.server.listen(0,'127.0.0.1',done));const base='http://127.0.0.1:'+app.server.address().port,raw=app.db.raw;
 const db={query:async(sql,params=[])=>{const st=raw.prepare(sql);return /^\s*select/i.test(sql)?st.all(...params):(st.run(...params),[]);}};
 const call=async(path,body,token,role)=>{const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(role?{'X-Workspace-Role':role}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
 try{
  const first=await runAlive({api:base,seed:'fixture-seed',db,photo,plan:{owner:1,cleaner:1,guest:1}});
  assert.equal(first.registered.length,3);
  for(const p of first.registered)assert.equal(raw.prepare('SELECT synthetic FROM profiles WHERE id=?').get(p.id).synthetic,1);
  const place=raw.prepare("SELECT id,published FROM properties").get();assert.ok(place,'the test owner listed a place');assert.equal(place.published,1);
  // A real guest: registered the normal way, not marked.
  const real=(await call('/api/mobile/auth/register',{phone:'+77011234567',name:'Настоящий гость',password:'real-guest-password-1',accept:true})).body;
  await call('/api/profile',{name:'Настоящий гость',contact:'+77011234567',city:'Павлодар',roles:['guest']},real.token,'guest');
  assert.equal(raw.prepare('SELECT synthetic FROM profiles WHERE id=?').get(real.user.id).synthetic,0);
  assert.equal((await call('/api/catalog',undefined,real.token,'guest')).body.properties.length,0,'a real guest does not see test places');
  const start=Math.floor(Date.now()/1000)+3*86400,iso=s=>new Date(s*1000).toISOString();
  const tried=await call('/api/bookings',{propertyId:place.id,start:iso(start),end:iso(start+86400),billingMode:'daily',guests:1,requestKey:'real-on-test',acceptTerms:true},real.token,'guest');
  assert.notEqual(tried.status,200,'a real guest cannot book a test place');
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM bookings WHERE guest_id=?').get(real.user.id).n,0);
  // The test guest found the test place and asked for it.
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM bookings b JOIN profiles g ON g.id=b.guest_id WHERE g.synthetic=1').get().n,1);
  // The database itself refuses a booking across the worlds, whatever the code.
  assert.throws(()=>raw.prepare("INSERT INTO bookings(id,property_id,guest_id,start,end,occupied_until,guests,amount,status,expires_at,payment_status,request_key,created_at) VALUES ('x',?,?,?,?,?,1,100,'requested',?,'unpaid','k',0)").run(place.id,real.user.id,start,start+3600,start+3600,start),/synthetic_world/);
  // Free while the service has fewer than 50 000 real participants: nothing to pay, no countdown.
  const owner=first.registered.find(p=>p.role==='owner');
  const login=(await call('/api/mobile/auth/login',{phone:owner.phone,password:(await import('../../scripts/synthetic/alive.mjs')).passwordOf('fixture-seed',owner.phone)})).body;
  const plan=(await call('/api/operations/autopilot/state',undefined,login.token,'owner')).body;
  assert.equal(plan.billing.launchFree.on,true);assert.equal(plan.billing.launchFree.until,50000);assert.equal(plan.billing.freeUntil,null);assert.equal(plan.settings.charge,false);
 }finally{await app.close();rmSync(folder,{recursive:true,force:true});}
});
