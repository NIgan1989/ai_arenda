import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now} from './helpers/platform.mjs';
// Очередь 25.12, запуск разработчика 21:13: D-056…D-058 (Q-768…770) и Q-782…791.
const {pinRegular}=await load('regular-cleaner');
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-782: the regular cleaner takes back a cleaning they gave up; anyone else stays refused',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("INSERT INTO applications VALUES ('a1',?,'cleaner','released',?)").run(f.job.id,now());
  await assert.rejects(f.cleaner.jobAction(f.job.id,{action:'apply'}),/отказались/);
  await pinRegular(f.owner,{propertyId:f.property,cleanerId:'cleaner'});
  // Q-804: their response is the assignment, as their «да» to an offer.
  assert.equal((await f.cleaner.jobAction(f.job.id,{action:'apply'})).assigned,true);
  assert.equal(f.db.raw.prepare("SELECT status FROM applications WHERE job_id=? AND user_id='cleaner'").get(f.job.id).status,'accepted');
  assert.equal(f.db.raw.prepare('SELECT assigned_to FROM cleaning_jobs WHERE id=?').get(f.job.id).assigned_to,'cleaner');
  assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:regular-assigned:%'").get().body,/снова взял уборку/);
 }finally{f.db.close();}
});

test('Q-785: the owner sees why the regular cleaner was not asked first',async()=>{
 const f=await fixture();try{
  await pinRegular(f.owner,{propertyId:f.property,cleanerId:'cleaner'});
  f.db.raw.prepare("INSERT INTO applications VALUES ('a1',?,'cleaner','released',?)").run(f.job.id,now());
  const state=await f.owner.roleState('owner',{catalog:false}),job=state.jobs.find(j=>j.id===f.job.id);
  assert.equal(job.regular_wait.why,'declined');
  const {cleaningThread}=await load('process-threads');
  const thread=cleaningThread({...job,status:'open'},{...state,user:{id:'owner'}},now());
  assert.match(JSON.stringify(thread.steps),/отказ от этой уборки · ищем другого исполнителя/);
 }finally{f.db.close();}
});

test('Q-786: the owner\'s answer to the guest\'s appeal reaches the guest as an answer, the row opens the answer at once',async()=>{
 const f=await fixture();try{
  await f.guest.bookingAction(f.booking,{action:'issue',issue:'Не работает свет в ванной'});
  await f.owner.bookingAction(f.booking,{action:'issue',issue:'Мастер будет через 30 минут',reply:true});
  const n=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='guest' AND body LIKE 'Владелец ответил%'").get();
  assert.match(n.body,/^Владелец ответил по «Test apartment»: Мастер будет/);
 }finally{f.db.close();}
 assert.match(src('mobile/src/MapHome.tsx'),/onIntent\('answer-guest:'\+booking\.id\)/);
 assert.match(src('mobile/App.tsx'),/reply:'guest',after:'bookings'/);
});

test('Q-787: «Все города» counts every city and the shown city is the first chip',async()=>{
 const f=await fixture(),{adminClassList}=await load('stay-class-db');try{
  f.db.raw.prepare('UPDATE properties SET published=1').run();
  const list=await adminClassList(f.other,{city:'Павлодар'});
  assert.equal(list.cities[0].city,'Павлодар');assert.equal(list.everywhere,list.cities.reduce((n,c)=>n+c.n,0));assert.equal(list.cityCount,1);
 }finally{f.db.close();}
});

test('Q-788: the numbers of the day open their lists',async()=>{
 const f=await fixture(),{readPlatformAdmin}=await load('platform-admin');try{
  const config={PLATFORM_ADMIN_IDS:f.other.userId};
  const jobs=await readPlatformAdmin(f.other,'today/jobs',{},config);
  assert.ok(jobs.items.some(j=>j.id===f.job.id));
  const requests=await readPlatformAdmin(f.other,'today/requests',{},config);
  assert.ok(requests.items.some(b=>b.id===f.booking));
 }finally{f.db.close();}
 assert.match(src('mobile/src/admin/AdminHub.tsx'),/go\(\{id:'today',title:'Уборки без исполнителя'/);
});

test('Q-789: a shift makes its own moves by the Almaty clock: big at 09:10/14:10/19:10, quick every 20 minutes',async()=>{
 const {moveAt,almatyMinute,shift}=await import('../scripts/synthetic/shift.mjs');
 assert.deepEqual(moveAt(9*60+12,new Set()),{kind:'big',slot:550});
 assert.deepEqual(moveAt(9*60+12,new Set([550])),{kind:'quick'});
 assert.deepEqual(moveAt(8*60+39,new Set()),{kind:'none'});
 assert.deepEqual(moveAt(23*60+50,new Set()),{kind:'none'});
 assert.equal(almatyMinute(Date.UTC(2026,11,25,4,10)),9*60+10);
 // A clock that jumps 20 minutes on each wait: the shift runs one big move at 14:10 and quick ones around it.
 let t=Date.UTC(2026,11,25,8,50);const runs=[];
 const orig=globalThis.setTimeout;globalThis.setTimeout=(fn,ms)=>{t+=ms;return orig(fn,0);};
 try{await shift({limitMs:100*60*1000,now:()=>t,run:(kind)=>{runs.push(kind);return true;}});}finally{globalThis.setTimeout=orig;}
 assert.deepEqual(runs,['quick','big','quick','quick','quick']);
 const yml=src('.github/workflows/synthetic-users.yml');
 assert.match(yml,/node scripts\/synthetic\/shift\.mjs/);assert.match(yml,/gh workflow run synthetic-users\.yml/);assert.match(yml,/actions: write/);
});

test('Q-790, Q-791: guests with a stay in the window log in first; a stale overdue cleaning is read again, not closed after 409',()=>{
 const alive=src('scripts/synthetic/alive.mjs');
 assert.match(alive,/known\.sort\(\(a,b\)=>guestDue\(b\)-guestDue\(a\)/);
 assert.match(alive,/report\.dueMissed=/);
 assert.match(alive,/SELECT version,end,status,assigned_to FROM cleaning_jobs WHERE id=\?/);
 assert.match(alive,/После «Задание изменилось» не закрываем/);
});

test('Q-783, Q-784: «Напомнить» prefills the reminder, «Задания рядом» hides cancelled cleanings',()=>{
 assert.match(src('mobile/src/CleanerEarnings.tsx'),/Напоминаю об оплате \{sum\} за уборку \{date\}/);
 assert.match(src('mobile/App.tsx'),/text:job\?remindText\(job\):undefined/);
 assert.match(src('mobile/src/NativeChats.tsx'),/firstText\.current=\(initial\.text\|\|''\)\.trim\(\)/);
 assert.match(src('mobile/App.tsx'),/pageId==='jobs'\?data\.jobs\.filter\(\(j:Row\)=>j\.status!=='cancelled'\)/);
});

test('D-056…D-058: demand is a layer, Kaspi in full words, the offer leads the cleaner\'s sheet',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/demand\?\{heat:/);assert.match(map,/accessibilityLabel=\{tr\('Спрос гостей'\)\}/);
 assert.match(map,/kaspiLine\(true\)/);assert.match(map,/title:tr\('Ответить на заявку'\)/);
 assert.match(map,/const lead=proposal&&offer&&!doing&&!holdOwn\?'offer'/);assert.match(map,/tr\('Следующая уборка'\)/);
 assert.match(src('mobile/src/MainParts.tsx'),/stack \?/);
});

test('Q-782 (Codex): the job card offers «Откликнуться» to the regular cleaner after giving the job up',async()=>{
 const {canReapply}=await load('application-status'),{cleanerStep}=await load('job-steps');
 assert.equal(canReapply('released',0,1),true);
 assert.equal(canReapply('released',0,0),false);
 assert.equal(canReapply('removed',0,1),false);
 assert.equal(cleanerStep({status:'open',regular:1},{status:'released'},'u')?.id,'apply');
 assert.equal(cleanerStep({status:'open'},{status:'released'},'u'),null);
 assert.match(readFileSync('mobile/App.tsx','utf8'),/canReapply\(application\.status,application\.owner_rejected,j\.regular\)/);
});

test('Q-789 (Codex): a move clears the previous report before it runs',()=>{
 const src=readFileSync('scripts/synthetic/shift.mjs','utf8');
 assert.ok(src.indexOf("rmSync('outputs/synthetic/'+f")<src.indexOf('spawnSync(process.execPath'));
});
