import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {busyWith}=await load('job-steps');
const {processStatus}=await load('process-status');
const {fittingExtends,nextGuestLine,overdueNote}=await load('overdue-text');
const {cleaningThread}=await load('process-threads');

const second=async(f,shift)=>{const place=(await f.other.createProperty({title:'Second place',city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS 2',description:'Test',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
 f.db.raw.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,start,end,fee,description,status,created_at,version) SELECT 'job2',?,'other',start+?,end+?,fee,description,'open',created_at,1 FROM cleaning_jobs WHERE id=?").run(place,shift,shift,f.job.id);};

test('Q-426: a cleaner busy with an assigned cleaning cannot respond to an overlapping one',async()=>{
 const f=await fixture();try{
  await second(f,600);
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'assign',applicationId:app.id});
  await assert.rejects(f.cleaner.jobAction('job2',{action:'apply'}),e=>e.status===409&&/Это время занято вашей уборкой/.test(e.message));
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM applications WHERE job_id='job2'").get().n,0);
 }finally{f.db.close();}
});

test('Q-426: the card of an overlapping cleaning offers no response and says why it was taken back',()=>{
 const mine={id:'a',status:'assigned',assigned_to:'me',start:1000,end:2000},open={id:'b',status:'open',start:1500,end:2500};
 assert.equal(busyWith(open,[mine,open],'me')?.id,'a');
 assert.equal(busyWith({...open,start:2000,end:3000},[mine],'me'),undefined,'touching is not overlapping');
 assert.equal(busyWith(open,[{...mine,status:'completed'}],'me'),undefined);
 assert.equal(processStatus('job',open,'cleaner','me',{status:'withdrawn',busy:true}).label,'Снят: вы заняты в это время');
 assert.equal(processStatus('job',open,'cleaner','me',{status:'withdrawn'}).label,'Отклик отозван');
});

test('Q-455/456: an overdue cleaning says the next guest and offers only the time that fits',()=>{
 const t=100000,job={status:'in_progress',assigned_to:'me',end:t-600,booking_id:'b'};
 assert.deepEqual(fittingExtends(job,t),[30,60,120]);
 assert.deepEqual(fittingExtends({...job,next_arrival:t+3900},t),[30,60]);
 assert.deepEqual(fittingExtends({...job,next_arrival:t-60},t),[]);
 assert.match(nextGuestLine({...job,next_arrival:t+3900},t),/^Следующий гость в \d\d:\d\d$/);
 assert.match(nextGuestLine({...job,next_arrival:t-60},t),/уже приехал/);
 assert.match(overdueNote({...job,next_arrival:t-60},'cleaner',t).text,/Гость уже приехал/);
 assert.match(overdueNote({...job,next_arrival:t+600},'owner',t).text,/свяжитесь с исполнителем и гостем/);
 assert.doesNotMatch(overdueNote(job,'owner',t).text,/свяжитесь с исполнителем и гостем/);
});

test('Q-452/454: a cleaning moved to the morning says when, and a next step without time is not a dangling word',()=>{
 const now=1797480000,out=now+3600;
 const data={user:{id:'owner'},bookings:[{id:'b',end:out,terms:{}}],ownProperties:[{id:'p',policy:{auto_assign:1,cleaning_budget:5000}}],applications:[],notifications:[]};
 const morning=cleaningThread({id:'j',property_id:'p',booking_id:'b',status:'open',start:out+8*3600,end:out+10*3600,created_at:now-60,fee:3000},data,now);
 assert.match(morning.line,/ИИ ищет исполнителя на /);
 const right=cleaningThread({id:'j',property_id:'p',booking_id:'b',status:'open',start:out,end:out+7200,created_at:now-60,fee:3000},data,now);
 assert.match(right.line,/^ИИ ищет исполнителя ·/);
 assert.doesNotMatch(right.line,/ · [А-ЯЁа-яё ]+$/u,'every next step carries its time');
});

test('Q-457: a report accepted after a day of silence tells the cleaner the AI accepted it',async()=>{
 const {RentalService}=await load('service');
 const f=await fixture();try{
  f.db.raw.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(Math.floor(Date.now()/1000)-600,Math.floor(Date.now()/1000)+15,Math.floor(Date.now()/1000)+5415,f.booking);
  f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(Math.floor(Date.now()/1000)+15,Math.floor(Date.now()/1000)+5415,f.job.id);
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'assign',applicationId:app.id});
  await f.owner.bookingAction(f.booking,{action:'checkout'});await f.cleaner.jobAction(f.job.id,{action:'start'});
  await f.cleaner.jobAction(f.job.id,{action:'submit',checklist:[true,true,true,true],report:'Done'});
  const svc=new RentalService(f.db,'owner');svc.silentAccept=true;
  await svc.jobAction(f.job.id,{action:'approve'});
  const said=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='cleaner' AND dedupe LIKE 'cleaner:approved:%'").get();
  assert.match(said.body,/^ИИ-администратор принял вашу уборку: владелец сутки не отвечал/);
  assert.doesNotMatch(said.body,/Владелец принял уборку/);
 }finally{f.db.close();}
});
