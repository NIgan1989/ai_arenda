import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load} from './helpers/platform.mjs';

const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-457: the cleaner\'s job card and list say «Принято ИИ-администратором» after a silent acceptance, not «Уборка принята»',async()=>{
 const {RentalService}=await load('service');
 const {processStatus}=await load('process-status');
 const {jobThread}=await load('process-threads');
 const f=await fixture();try{
  const at=Math.floor(Date.now()/1000);
  f.db.raw.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(at-600,at+15,at+5415,f.booking);
  f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(at+15,at+5415,f.job.id);
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'assign',applicationId:app.id});
  await f.owner.bookingAction(f.booking,{action:'checkout'});await f.cleaner.jobAction(f.job.id,{action:'start'});
  await f.cleaner.jobAction(f.job.id,{action:'submit',checklist:[true,true,true,true],report:'Done'});
  const svc=new RentalService(f.db,'owner');svc.silentAccept=true;
  await svc.jobAction(f.job.id,{action:'approve'});
  const data={...await f.cleaner.roleState('cleaner'),user:{id:'cleaner'}},job=data.jobs.find(j=>j.id===f.job.id);
  assert.equal(Number(job.ai_accepted),1);
  assert.equal(processStatus('job',job,'cleaner','cleaner').label,'Принято ИИ-администратором');
  const check=jobThread(job,data,at).steps.find(s=>s.key==='check');
  assert.equal(check.note,'Принято ИИ-администратором');assert.equal(check.by,'ai');
  // The owner's own acceptance stays «Уборка принята».
  assert.equal(processStatus('job',{...job,ai_accepted:0},'cleaner','cleaner').label,'Уборка принята');
 }finally{f.db.close();}
});

test('Q-736: off the line the big «Вы не на линии» card replaces the nearest open job; with an own cleaning a row brings the cleaner back',()=>{
 const s=src('mobile/src/MapHome.tsx');
 assert.match(s,/showOff=offline&&!claimed&&\(lead==='calm'\|\|\(lead==='offer'&&!proposal\)\)/);
 assert.match(s,/offRow=offline&&!showOff/);
 assert.equal((s.match(/\{nowCard\}\{offRow\}/g)||[]).length,2,'folded and opened sheet');
});

test('Q-499: the object check shows only what is not passed, the passed checks fold into «Пройдено: N», one photo remark counts once',()=>{
 const s=src('mobile/src/admin/AdminWork.tsx');
 assert.match(s,/t\('Пройдено: \{n\}',\{n:passed\.length\}\)/);
 assert.match(s,/showPassed&&passed\.map/);
 assert.match(s,/const sameOf=/);
});

test('Q-577/Q-812: a place in «Проверки» opens by its whole row (D-066), empty counts do not push «Решено» off the strip',()=>{
 const s=src('mobile/src/admin/AdminWork.tsx');
 assert.doesNotMatch(s,/cta=\{r\.role==='owner'\?t\('Открыть'\):undefined\}/);
 assert.match(s,/onPress=\{\(\)=>go\(\{id:'review',title:'Проверка',param:r\}\)\}/);
 assert.match(s,/\['done',t\('Решено'\),decided\.length\|\|undefined\]/);
});

test('Q-643: after «Отказаться» the next offer waits DECLINE_PAUSE, and the declined home is not offered again for DECLINED_PLACE',async()=>{
 const {saveWorkerDispatch,decideOffer,DECLINE_PAUSE,DECLINED_PLACE}=await load('dispatch'),{checkAdministratorOwner}=await load('administrator-runtime');
 assert.equal(DECLINE_PAUSE,600);assert.equal(DECLINED_PLACE,12*3600);
 const s=src('lib/dispatch.ts');
 assert.match(s,/o\.status='declined' AND \(o\.decided_at>\? OR \(j\.property_id=\? AND o\.decided_at>\?\)\)/);
 assert.equal(typeof saveWorkerDispatch,'function');assert.equal(typeof decideOffer,'function');assert.equal(typeof checkAdministratorOwner,'function');
});

test('Q-635: a home whose owner turned the guest down for those dates goes last with «Владелец отказал на эти даты»',async()=>{
 const f=await fixture();try{
  const {RentalService}=await load('service');
  f.db.raw.prepare("UPDATE bookings SET status='requested',expires_at=? WHERE id=?").run(Math.floor(Date.now()/1000)+600,f.booking);
  const svc=new RentalService(f.db,'owner');
  await svc.bookingAction(f.booking,{action:'reject'});
  const b=(await f.guest.roleState('guest')).bookings.find(x=>x.id===f.booking);
  assert.equal(b.status,'cancelled');assert.ok(Number(b.owner_rejected_at)>0,'the state says when the owner turned it down');
 }finally{f.db.close();}
 const m=src('mobile/src/MapHome.tsx'),g=src('mobile/src/GuestResults.tsx');
 assert.match(m,/tr\('Владелец отказал на эти даты'\)/);assert.match(m,/<GuestResults refused=\{refused\}/);
 assert.match(g,/Number\(refused\.includes\(x\.flat\.id\)\) - Number\(refused\.includes\(y\.flat\.id\)\)/);
});

test('Q-551: a pin of a home free only later does not move the whole search, the guest taps «Искать с …»',()=>{
 const m=src('mobile/src/MapHome.tsx');
 assert.doesNotMatch(m,/if\(state\.state==='later'&&state\.from\)arriveBy\(state\.from\);\},\[selected\]\)/);
 assert.match(m,/onPress=\{\(\)=>arriveBy\(laterPick\.from\)\}/);
});

test('Q-643 (Codex PR #415): the regular cleaner waits out the pause too; the floating results panel shows «Искать с …»',()=>{
 assert.match(src('lib/dispatch.ts'),/if\(regular&&await one\(db,"SELECT 1 x FROM cleaning_offers WHERE worker_id=\? AND status='declined' AND decided_at>\? LIMIT 1",job\.regular_id,at-DECLINE_PAUSE\)\)continue;/);
 const m=src('mobile/src/MapHome.tsx');
 assert.ok(m.indexOf('const laterRow=')<m.indexOf(' const body=requestId'),'defined before the body uses it');
 assert.match(m,/\{!!laterRow&&<View style=\{h\.floatCard\}>\{laterRow\}<\/View>\}/);
});
