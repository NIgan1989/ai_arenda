import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,load,now,iso} from './helpers/platform.mjs';
// Очередь 01.01, запуск разработчика 13:13: Q-1005, Q-1006, Q-1008, Q-1010…1012, Q-1015…1017, Q-1019, Q-1021.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const DAY=86400,ZONE=18000,dayOf=t=>Math.floor((t+ZONE)/DAY)*DAY-ZONE;

test('Q-1005: «Ночь» takes a cleaning from 23:00 that runs past midnight, till 06:00',async()=>{
 const {termsFit,nightTail}=await load('cleaner-terms'),day=dayOf(now())+2*DAY;
 const terms={radiusKm:0,home:null,kinds:[],sizes:7,days:127,fromMinute:1080,toMinute:1440,minFee:0};
 const job=(a,b)=>({start:day+a*60,end:day+b*60,fee:3000});
 assert.equal(termsFit(terms,job(23*60+15,24*60+75)),true);
 assert.equal(termsFit({...terms,toMinute:1380},job(23*60+15,24*60+75)),false);
 assert.equal(nightTail(1440,day+23*3600,day+DAY+7*3600),false,'not past 06:00');
 assert.match(src('mobile/src/CleanerTerms.tsx'),/\{id:'night',title:'Ночь',from:1380,to:1440\}/);
 assert.match(src('lib/autopilot-plans.ts'),/nightTail\(Number\(r\.to_minute\)/);
});

test('Q-1006/Q-1021: the pinned swipe names what it agrees to; minutes from ten up',()=>{
 const s=src('mobile/src/CleanerOffer.tsx');
 assert.match(s,/const leftText=mm>=10\?t\('\{n\} мин',\{n:mm\}\):mm\+':'\+ss;/);
 assert.match(s,/!!onFoot&&!!offer&&<Text numberOfLines=\{1\}[^>]*>\{what\}<\/Text>/);
 assert.match(src('mobile/src/SwipeConfirm.tsx'),/accessibilityLabel=\{accessibilityLabel\|\|label\}/);
});

test('Q-1008: a job pin that clashes with the own cleaning is pale and says «занято»',()=>{
 assert.match(src('mobile/src/MapHome.tsx'),/\.\.\.\(busyHere\?\{label:tr\('занято'\),seen:true\}:\{\}\)/);
});

test('Q-1010: the request for a deposit never heads a deal',async()=>{
 const s=src('mobile/src/Notices.tsx');
 assert.match(s,/export function mainNotice\(v:Row\)\{if\(depositAsk\(noticeText\(v\.body\)\)\)return false;/);
 assert.match(s,/\(просит\|запросил\)\[\^\.\]\*депозит/);
});

test('Q-1011: a closed day of a nightly place starts at the check-out time: the night before stays bookable',async()=>{
 const f=await fixture();try{
  const {closeDay}=await load('closed-days'),day=dayOf(now())+6*DAY;
  await closeDay(f.owner,{propertyId:f.property,day});
  // The night before, leaving the closed day at 12:00, is booked; the night of the closed day is not.
  assert.ok((await f.guest.createBooking({propertyId:f.property,start:iso(day-DAY+14*3600),end:iso(day+12*3600),guests:1,billingMode:'daily',acceptTerms:true,requestKey:'eve'})).id);
  await assert.rejects(f.guest.createBooking({propertyId:f.property,start:iso(day+14*3600),end:iso(day+DAY+12*3600),guests:1,billingMode:'daily',acceptTerms:true,requestKey:'shut'}),/занят/);
 }finally{f.db.close();}
});

test('Q-1012: a place that passed the check and was hidden is «Скрыто от гостей», its pin «Скрыто»',async()=>{
 const {ownerHiddenStatus}=await load('listings');
 assert.equal(ownerHiddenStatus({published:0},true,false,undefined,true).label,'Скрыто от гостей');
 assert.equal(ownerHiddenStatus({published:0},true,false,undefined,false),null);
 assert.match(src('lib/service.ts'),/aheadOf\.get\(p\.id\),approvedIds\.has\(p\.id\)\)/);
 assert.match(src('mobile/src/owner-map.ts'),/if\(Number\(property\.published\)===0\)return \{label:t\('Скрыто'\),tone:'home'\};/);
});

test('Q-1015: the photo count and the readiness count say what they count',()=>{
 assert.match(src('mobile/src/PhotoGrid.tsx'),/t\('\{n\} фото из \{max\} возможных'/);
 assert.match(src('mobile/src/PropertyEdit.tsx'),/t\('\{n\} из \{m\} пунктов'/);
});

test('Q-1016: the regular cleaner taking a cleaning for the first time: one notice, no «снова»',async()=>{
 const f=await fixture();try{
  const {pinRegular}=await load('regular-cleaner');
  await pinRegular(f.owner,{propertyId:f.property,cleanerId:'cleaner'});
  f.db.raw.prepare("UPDATE cleaning_offers SET status='superseded' WHERE job_id=?").run(f.job.id);
  const r=await f.cleaner.jobAction(f.job.id,{action:'apply'});
  assert.equal(r.assigned,true);assert.match(r.message,/^Уборка ваша/);
  const notes=f.db.raw.prepare("SELECT body,dedupe FROM notifications WHERE user_id='owner' AND (dedupe LIKE 'owner:application:%' OR dedupe LIKE 'owner:regular-assigned:%')").all();
  assert.equal(notes.length,1);assert.match(notes[0].body,/Постоянный исполнитель .* взял уборку/);assert.doesNotMatch(notes[0].body,/снова/);
 }finally{f.db.close();}
});

test('Q-1017: pinning a regular cleaner takes back a live offer to someone else and offers the open cleaning to them',async()=>{
 const f=await fixture();try{
  const {writeOperations}=await load('operations-api'),t=now(),job=f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE id=?').get(f.job.id);
  f.db.raw.prepare("INSERT INTO cleaning_offers VALUES ('live',?,'guest',?,?,?,3000,0,'offered',?,?,NULL)").run(job.id,job.version,job.start,job.end,t-60,t+900);
  await writeOperations(f.owner,'owner',['regular','pin'],{propertyId:f.property,cleanerId:'cleaner'});
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE id='live'").get().status,'superseded');
  assert.ok(f.db.raw.prepare("SELECT 1 x FROM cleaning_offers WHERE job_id=? AND worker_id='cleaner' AND status='offered'").get(job.id),'offered to the regular cleaner');
 }finally{f.db.close();}
});

test('Q-1019: a cancelled cleaning with a fee shows the fee, not the whole sum «после приёмки»',async()=>{
 assert.match(src('mobile/src/RecordCard.tsx'),/const feeOnly=kind==='job'&&item\.status==='cancelled'&&Number\(item\.cancel_fee\)>0;/);
 const {processJourney}=await load('process-journey');
 const j=processJourney('job',{status:'cancelled',cancel_fee:2500,settled_at:1});
 assert.match(j.hint,/заказчик отметил оплату/);
});

test('Q-1017 (Codex): an offer stays with its cleaner when the new regular one cannot take the cleaning',async()=>{
 const f=await fixture();try{
  const {writeOperations}=await load('operations-api'),t=now(),job=f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE id=?').get(f.job.id);
  f.db.raw.prepare("INSERT INTO cleaning_offers VALUES ('live',?,'guest',?,?,?,3000,0,'offered',?,?,NULL)").run(job.id,job.version,job.start,job.end,t-60,t+900);
  // The new regular cleaner said «Не могу сегодня»: paused past this cleaning.
  f.db.raw.prepare("INSERT INTO cleaner_autopilot(user_id,paused_until,updated_at) VALUES ('cleaner',?,?)").run(t+86400,t);
  await writeOperations(f.owner,'owner',['regular','pin'],{propertyId:f.property,cleanerId:'cleaner'});
  assert.equal(f.db.raw.prepare("SELECT status FROM cleaning_offers WHERE id='live'").get().status,'offered');
 }finally{f.db.close();}
});
