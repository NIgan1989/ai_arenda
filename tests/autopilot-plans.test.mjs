import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
const {setGuestMode}=await load('autopilot');
const {sweepPlans,stopPlan,startCleanerPlan,autopilotFits,planState,awayToday,backToday}=await load('autopilot-plans');
const {readOperations,writeOperations}=await load('operations-api');
const {coordinateDispatch}=await load('dispatch');
const {markCleanerPayout,cleanerPayouts}=await load('regular-cleaner');
const {readPlatformAdmin,writePlatformAdmin}=await load('platform-admin');
const config=f=>({PLATFORM_ADMIN_IDS:f.other.userId});
const DAY=86400;
const plan=(f,user='owner',role='owner')=>f.db.raw.prepare('SELECT * FROM autopilot_plans WHERE user_id=? AND role=?').get(user,role);
const charges=(f,user='owner')=>f.db.raw.prepare('SELECT * FROM autopilot_charges WHERE user_id=? ORDER BY created_at,rowid').all(user);
const charging=(f,on=true)=>f.db.raw.prepare("UPDATE platform_billing SET plan_charge=?").run(on?1:0);
const auto=f=>setGuestMode(f.owner,{propertyId:f.property,mode:'auto',cleaningFee:3000});
const managed=f=>f.db.raw.prepare('SELECT auto_confirm FROM property_policies WHERE property_id=?').get(f.property).auto_confirm===1;
// The fixture's cleaning follows a stay that ends a few hours from now, so in the evening it runs past
// local midnight and no daily window fits it. Rules tests move it to tomorrow's noon (Asia/Almaty, UTC+5).
const daytime=f=>{const local=now()+DAY+5*3600,noon=local-local%DAY-5*3600+12*3600;f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,"end"=? WHERE id=?').run(noon,noon+5400,f.job.id);};
const openRules={districts:[],days:127,fromMinute:0,toMinute:1440,minFee:0,maxPerDay:4,askNewOwner:false};

test('turning a flat to «ИИ» turns the plan on: no month, no trial, a notice with the tariff in percent; the state shows the flat as managed',async()=>{
 const f=await fixture();try{
  await auto(f);
  const p=plan(f);assert.equal(p.status,'active');assert.equal(p.tier,'pay');assert.equal(charges(f).length,0);
  assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'owner:autopilot-on:owner:%'").get().body,/Тариф: 4% с каждого заселения.*доплат нет.*плата не взимается/);
  await auto(f);assert.equal(plan(f).version,1);
  const state=await readOperations(f.owner,'owner',['autopilot','state']);
  assert.equal(state.live,true);assert.equal(state.tier,'pay');assert.equal(state.units,1);assert.equal(state.flats[0].managed,true);
  assert.equal(state.settings.ownerRate,400);assert.equal(state.settings.cleanerRate,500);assert.equal(state.settings.aiBookingFee,0);assert.equal(state.billing.advise,false);
  // A month for the result is never charged: the daily round leaves the plan alone.
  f.db.raw.prepare("UPDATE autopilot_plans SET period_end=?").run(now()-10);charging(f);
  await sweepPlans(f.db);assert.equal(charges(f).length,0);assert.equal(plan(f).status,'active');
  await assert.rejects(readOperations(f.guest,'guest',['autopilot','state']),e=>e.status===403);
 }finally{f.db.close();}
});

test('«Всё включено» is not offered any more: the one tariff stays, and stop turns the AI off now',async()=>{
 const f=await fixture();try{
  charging(f);await auto(f);
  await assert.rejects(writeOperations(f.owner,'owner',['autopilot','tier'],{tier:'all'}),e=>e.status===409&&/Тариф один: 4% с каждого заселения/.test(e.message));
  assert.equal(plan(f).tier,'pay');assert.equal(charges(f).length,0);
  assert.match((await writeOperations(f.owner,'owner',['autopilot','tier'],{tier:'pay'})).message,/Тариф один/);
  await assert.rejects(writeOperations(f.cleaner,'cleaner',['autopilot','tier'],{tier:'all'}),e=>e.status===409&&/5% с каждой выполненной уборки/.test(e.message));
  await stopPlan(f.owner,'owner');assert.equal(plan(f).status,'paused');assert.equal(managed(f),false);
  // A month for nothing is never charged: the daily round leaves plans alone.
  await sweepPlans(f.db,now()+40*DAY);assert.equal(charges(f).length,0);
 }finally{f.db.close();}
});

test('cleaner rules decide what the AI takes: district, day, hours, pay, load, new owner',async()=>{
 const f=await fixture();try{
  daytime(f);
  const job=f.db.raw.prepare('SELECT j.*,p.district FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.id=?').get(f.job.id);
  assert.equal(await autopilotFits(f.db,'cleaner',job),false);
  await startCleanerPlan(f.cleaner,openRules);assert.equal(plan(f,'cleaner','cleaner').status,'active');
  assert.equal(await autopilotFits(f.db,'cleaner',job),true);
  const fits=async rules=>{await writeOperations(f.cleaner,'cleaner',['autopilot','rules'],{...openRules,...rules});return autopilotFits(f.db,'cleaner',job);};
  assert.equal(await fits({districts:['Другой']}),false);assert.equal(await fits({districts:['центр']}),true);
  assert.equal(await fits({minFee:job.fee+1}),false);
  assert.equal(await fits({days:0x7f&~(1<<((new Date((job.start+5*3600)*1000).getUTCDay()+6)%7))}),false);
  assert.equal(await fits({askNewOwner:true}),false);
  await assert.rejects(writeOperations(f.cleaner,'cleaner',['autopilot','rules'],{...openRules,fromMinute:600,toMinute:630}),/не меньше часа/);
  const state=await planState(f.cleaner,'cleaner');assert.deepEqual(state.cityDistricts,['Центр']);assert.equal(state.rules.askNewOwner,true);
  // A job from 23:00 to 01:00 fits a whole-day rule, and not a window that ends at 23:00.
  const night=Math.floor((now()+5*3600)/86400)*86400+86400+18*3600,late={...job,start:night,end:night+7200};
  await writeOperations(f.cleaner,'cleaner',['autopilot','rules'],openRules);assert.equal(await autopilotFits(f.db,'cleaner',late),true);
  await writeOperations(f.cleaner,'cleaner',['autopilot','rules'],{...openRules,toMinute:1380});assert.equal(await autopilotFits(f.db,'cleaner',late),false);
 }finally{f.db.close();}
});

test('the cleaner chooses the place too: how far it is, its kind and its size',async()=>{
 const f=await fixture();try{
  daytime(f);
  const job=f.db.raw.prepare('SELECT j.*,p.district FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.id=?').get(f.job.id);
  await startCleanerPlan(f.cleaner,openRules);
  const fits=async rules=>{await writeOperations(f.cleaner,'cleaner',['autopilot','rules'],{...openRules,...rules});return autopilotFits(f.db,'cleaner',job);};
  // The fixture's flat: one room, a home to live in.
  assert.equal(await fits({sizes:2}),false);assert.equal(await fits({sizes:1}),true);
  assert.equal(await fits({sizes:3,kinds:['bath','venue']}),false);assert.equal(await fits({kinds:['stay']}),true);
  // A distance needs the cleaner's point, and is promised only for a place that has a point of its own.
  await assert.rejects(writeOperations(f.cleaner,'cleaner',['autopilot','rules'],{...openRules,kinds:[],radiusKm:5}),/геолокацию/);
  const home={longitude:76.9512345,latitude:52.2854321};
  f.db.raw.prepare('DELETE FROM property_locations WHERE property_id=?').run(f.property);
  assert.equal(await fits({kinds:[],radiusKm:5,home}),false);
  f.db.raw.prepare("INSERT INTO property_locations(property_id,longitude,latitude,source,address_fingerprint,version,updated_at) VALUES (?,?,?,'fixture','old address',1,?)").run(f.property,76.97,52.29,now());
  // A point of an address the place no longer has is no point.
  assert.equal(await fits({radiusKm:5,home}),false);
  f.db.raw.prepare("UPDATE property_locations SET address_fingerprint=(SELECT city||'|'||district||'|'||address FROM properties WHERE id=property_id) WHERE property_id=?").run(f.property);
  assert.equal(await fits({radiusKm:5,home}),true);assert.equal(await fits({radiusKm:1,home}),false);
  // The point is kept to about a hundred metres; the rules wizard, which sends no terms, leaves them as they were.
  let rules=(await planState(f.cleaner,'cleaner')).rules;assert.deepEqual(rules.home,{longitude:76.951,latitude:52.285});assert.equal(rules.radiusKm,1);
  await writeOperations(f.cleaner,'cleaner',['autopilot','rules'],openRules);
  rules=(await planState(f.cleaner,'cleaner')).rules;assert.equal(rules.radiusKm,1);assert.deepEqual(rules.home,{longitude:76.951,latitude:52.285});
  // «Весь город» forgets the point.
  assert.equal(await fits({radiusKm:0}),true);assert.equal((await planState(f.cleaner,'cleaner')).rules.home,null);
 }finally{f.db.close();}
});

test('the cleaner autopilot accepts a fitting offer at once, and «Не могу сегодня» stops it until tomorrow',async()=>{
 const f=await fixture();try{
  daytime(f);await auto(f);await startCleanerPlan(f.cleaner,openRules);
  await coordinateDispatch(f.owner);
  const offer=f.db.raw.prepare("SELECT * FROM cleaning_offers WHERE worker_id='cleaner'").get();assert.ok(offer);
  assert.notEqual(offer.status,'offered');
  assert.ok(f.db.raw.prepare("SELECT 1 FROM audit_events WHERE actor_id='system:cleaner-autopilot' AND entity_id=?").get(offer.id));
  // The key names the job too, so the notice opens the cleaning (Q-566); the owner hears of it once (Q-563).
  assert.ok(f.db.raw.prepare("SELECT 1 FROM notifications WHERE dedupe=?").get('cleaner:autopilot-took:'+offer.id+':'+f.job.id));
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='owner' AND (dedupe=? OR dedupe=?)").get('owner:offer:'+offer.id,'owner:offer-accepted:'+offer.id).n,1);
  assert.equal((await planState(f.cleaner,'cleaner')).week.taken,1);
  await awayToday(f.cleaner);
  const job=f.db.raw.prepare('SELECT j.*,p.district FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.id=?').get(f.job.id);
  assert.equal(await autopilotFits(f.db,'cleaner',{...job,start:now()+600,end:now()+1200}),false);
 }finally{f.db.close();}
});

test('a cleaner charge is withheld from the next payout and settled by it',async()=>{
 const f=await fixture();try{
  f.db.raw.exec('PRAGMA foreign_keys=OFF');
  f.db.raw.prepare("INSERT INTO cleaning_holds(job_id,owner_id,cleaner_id,property_id,amount,status,created_at,due_at) VALUES (?,?,?,?,?,?,?,?)").run(f.job.id,'owner','cleaner',f.property,3000,'due',now(),now());
  f.db.raw.prepare("INSERT INTO autopilot_charges(id,user_id,role,period_start,period_end,units,amount,mode,created_at) VALUES ('c1','cleaner','cleaner',?,?,1,1900,'charged',?)").run(now()-DAY,now()+29*DAY,now());
  f.db.raw.exec('PRAGMA foreign_keys=ON');
  assert.equal((await cleanerPayouts(f.db)).due.find(d=>d.job_id===f.job.id).withhold,1900);
  // The sheet showed no deduction: the payout is refused instead of silently paying less.
  await assert.rejects(markCleanerPayout(f.other,{jobId:f.job.id,note:'Kaspi',confirmed:true,withhold:0}),e=>e.status===409);
  await markCleanerPayout(f.other,{jobId:f.job.id,note:'Kaspi',confirmed:true,withhold:1900});
  const c=f.db.raw.prepare("SELECT * FROM autopilot_charges WHERE id='c1'").get();assert.ok(c.settled_at);assert.equal(c.settled_job,f.job.id);
  assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='cleaner' ORDER BY created_at DESC").get().body,/1\s100.*минус 1\s900.*автопилот/);
 }finally{f.db.close();}
});

test('the administrator sets prices and turns charging on with consent; people on a plan are told',async()=>{
 const f=await fixture();try{
  await auto(f);
  const before=await readPlatformAdmin(f.other,'billing/plans',{},config(f));assert.equal(before.owner.pay,1);assert.equal(before.owner.flats,1);assert.equal(before.settings.charge,false);assert.equal(before.settings.cleanerRate,500);
  const body={graceDays:2,cleanerRatePercent:4.5,charge:true};
  await assert.rejects(writePlatformAdmin(f.other,'billing/plans',body,config(f)),/Подтвердите/);
  await assert.rejects(writePlatformAdmin(f.owner,'billing/plans',{...body,confirmed:true},config(f)),e=>e.status===403);
  const r=await writePlatformAdmin(f.other,'billing/plans',{...body,confirmed:true},config(f));
  assert.equal(r.state.settings.cleanerRate,450);assert.equal(r.state.settings.graceDays,2);assert.equal(r.state.settings.charge,true);
  await assert.rejects(writePlatformAdmin(f.other,'billing/plans',{...body,cleanerRatePercent:45,confirmed:true},config(f)),/30%/);
  assert.match(f.db.raw.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'owner:autopilot-terms:%'").get().body,/Тариф: 4% с каждого заселения/);
 }finally{f.db.close();}
});

test('a payout smaller than the month withholds part of it, and the next payout settles the rest',async()=>{
 const f=await fixture();try{
  f.db.raw.exec('PRAGMA foreign_keys=OFF');
  const second=f.job.id+'-2';
  f.db.raw.prepare('INSERT INTO cleaning_jobs SELECT ?,'+f.db.raw.prepare('PRAGMA table_info(cleaning_jobs)').all().slice(1).map(c=>c.name==='booking_id'?'NULL':['start','end'].includes(c.name)?c.name+'+86400':c.name).join(',')+' FROM cleaning_jobs WHERE id=?').run(second,f.job.id);
  for(const id of [f.job.id,second])f.db.raw.prepare("INSERT INTO cleaning_holds(job_id,owner_id,cleaner_id,property_id,amount,status,created_at,due_at) VALUES (?,?,?,?,?,?,?,?)").run(id,'owner','cleaner',f.property,1000,'due',now(),now());
  f.db.raw.prepare("INSERT INTO autopilot_charges(id,user_id,role,period_start,period_end,units,amount,mode,created_at) VALUES ('c1','cleaner','cleaner',?,?,1,1900,'charged',?)").run(now()-DAY,now()+29*DAY,now());
  f.db.raw.exec('PRAGMA foreign_keys=ON');
  assert.equal((await cleanerPayouts(f.db)).due.find(d=>d.job_id===f.job.id).withhold,1000);
  await markCleanerPayout(f.other,{jobId:f.job.id,confirmed:true,withhold:1000});
  let c=f.db.raw.prepare("SELECT * FROM autopilot_charges WHERE id='c1'").get();assert.equal(c.withheld,1000);assert.equal(c.settled_at,null);
  assert.equal((await cleanerPayouts(f.db)).due.find(d=>d.job_id===second).withhold,900);
  await markCleanerPayout(f.other,{jobId:second,confirmed:true,withhold:900});
  c=f.db.raw.prepare("SELECT * FROM autopilot_charges WHERE id='c1'").get();assert.equal(c.withheld,1900);assert.ok(c.settled_at);
 }finally{f.db.close();}
});

test('turning the plan on checks the flats first: nothing turns on when none can go on, and duplicates count once',async()=>{
 const f=await fixture();try{
  charging(f);f.db.raw.prepare("INSERT INTO autopilot_plans(user_id,role,status,started_at,period_end,updated_at) VALUES ('owner','owner','paused',?,?,?)").run(now()-40*DAY,now()-10*DAY,now()-10*DAY);
  f.db.raw.prepare('UPDATE property_policies SET mandate_until=? WHERE property_id=?').run(now()-60,f.property);
  const r=await writeOperations(f.owner,'owner',['autopilot','start'],{propertyIds:[f.property]});
  assert.match(r.message,/не включён.*полномочий/);assert.equal(plan(f).status,'paused');
  f.db.raw.prepare('UPDATE property_policies SET mandate_until=0 WHERE property_id=?').run(f.property);
  const ok=await writeOperations(f.owner,'owner',['autopilot','start'],{propertyIds:[f.property,f.property,'missing']});
  assert.deepEqual(ok.done,[f.property]);assert.equal(plan(f).status,'active');assert.equal(charges(f).length,0);assert.ok(managed(f));
 }finally{f.db.close();}
});

test('«Не могу сегодня» also takes back today\'s accepted offers that are not assigned yet',async()=>{
 const f=await fixture();try{
  await auto(f);await startCleanerPlan(f.cleaner,openRules);
  // The job has to start today (the service's day, UTC+5), also when the test runs in the last minutes before midnight.
  const lead=Math.max(1,Math.min(600,Math.floor((86400-(now()+5*3600)%86400)/2)));
  f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(now()+lead,now()+lead+1200,f.job.id);
  await coordinateDispatch(f.owner);
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE worker_id='cleaner'").get().status,'accepted');
  await awayToday(f.cleaner);
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE worker_id='cleaner'").get().status,'declined');
  // Her own refusal (Q-562): 'released', so the same cleaning is not offered to her again.
  assert.equal(f.db.raw.prepare("SELECT status FROM applications WHERE user_id='cleaner' AND job_id=?").get(f.job.id).status,'released');
 }finally{f.db.close();}
});

test('after «Не могу сегодня» nobody offers the cleaner today\'s cleanings, by the autopilot or by hand (Q-562)',async()=>{
 const f=await fixture();try{
  await auto(f);
  // No autopilot of her own: only the ordinary offers, which the pause has to stop too.
  f.db.raw.prepare("INSERT OR REPLACE INTO worker_dispatch(user_id,receive_offers,updated_at) VALUES ('cleaner',1,?)").run(now());
  const lead=Math.max(1,Math.min(600,Math.floor((86400-(now()+5*3600)%86400)/2)));
  f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(now()+lead,now()+lead+1200,f.job.id);
  const r=await awayToday(f.cleaner);assert.match(r.message,/До завтра новые уборки вам не предлагаем/);
  await coordinateDispatch(f.owner);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM cleaning_offers WHERE worker_id='cleaner'").get().n,0);
  // «Вернуться на линию» (Q-597): the pause ends, the state shows it, and offers come again.
  assert.ok(Number((await planState(f.cleaner,'cleaner')).rules.pausedUntil)>now());
  const back=await backToday(f.cleaner);assert.equal(Number(back.state.rules.pausedUntil),0);
 }finally{f.db.close();}
});

test('«Не могу сегодня» gives back an assigned cleaning that has not started, tells the owner who and when, and keeps one that started (Q-564)',async()=>{
 const f=await fixture();try{
  const lead=Math.max(1,Math.min(600,Math.floor((86400-(now()+5*3600)%86400)/2)));
  f.db.raw.prepare("UPDATE cleaning_jobs SET start=?,end=?,status='assigned',assigned_to='cleaner' WHERE id=?").run(now()+lead,now()+lead+1200,f.job.id);
  const r=await awayToday(f.cleaner);assert.equal(r.released,1);
  assert.equal(f.db.raw.prepare('SELECT status FROM cleaning_jobs WHERE id=?').get(f.job.id).status,'open');
  const body=f.db.raw.prepare("SELECT body FROM notifications WHERE dedupe LIKE 'owner:assignment-declined:%'").get().body;
  assert.match(body,/не выйдет сегодня\. ИИ-администратор ищет замену на \d\d:\d\d\./);assert.doesNotMatch(body,/до начала/);
  // A cleaning whose time has come stays hers: the guest is leaving, it goes through «Есть проблема».
  f.db.raw.prepare("UPDATE cleaning_jobs SET start=?,end=?,status='assigned',assigned_to='cleaner',version=version+1 WHERE id=?").run(now()-60,now()+3600,f.job.id);
  const again=await awayToday(f.cleaner);assert.equal(again.released,0);assert.equal(again.started,1);assert.match(again.message,/Есть проблема/);
  assert.equal(f.db.raw.prepare('SELECT status FROM cleaning_jobs WHERE id=?').get(f.job.id).status,'assigned');
 }finally{f.db.close();}
});

test('after «Не могу сегодня» no offers come for other days either, and a live offer goes out (Q-616)',async()=>{
 const f=await fixture();try{
  await auto(f);
  f.db.raw.prepare("INSERT OR REPLACE INTO worker_dispatch(user_id,receive_offers,updated_at) VALUES ('cleaner',1,?)").run(now());
  daytime(f);
  // A live offer that came just before the pause.
  await coordinateDispatch(f.owner);
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE worker_id='cleaner'").get().status,'offered');
  await awayToday(f.cleaner);
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE worker_id='cleaner'").get().status,'expired');
  // A new version of tomorrow's cleaning is not offered while the pause lasts.
  f.db.raw.prepare('UPDATE cleaning_jobs SET version=version+1 WHERE id=?').run(f.job.id);
  await coordinateDispatch(f.owner);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM cleaning_offers WHERE worker_id='cleaner' AND status='offered'").get().n,0);
 }finally{f.db.close();}
});

test('a cleaner who withdrew a response is not offered the same cleaning (Q-615)',async()=>{
 const f=await fixture();try{
  await auto(f);
  f.db.raw.prepare("INSERT OR REPLACE INTO worker_dispatch(user_id,receive_offers,updated_at) VALUES ('cleaner',1,?)").run(now());
  daytime(f);
  f.db.raw.prepare("INSERT INTO applications(id,job_id,user_id,status,created_at) VALUES ('a-w',?,'cleaner','withdrawn',?)").run(f.job.id,now());
  await coordinateDispatch(f.owner);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM cleaning_offers WHERE worker_id='cleaner'").get().n,0);
 }finally{f.db.close();}
});
