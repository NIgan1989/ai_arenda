import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';import {photo} from './fixtures/photo.mjs';
const {saveEvidence,listEvidence,removeEvidence}=await load('evidence');
const {processJourney}=await load('process-journey');
const {clip}=await load('text-clip');
const {stepLine,editBody}=await load('listing-edit');
async function start(f){await f.cleaner.jobAction(f.job.id,{action:'apply'});const app=f.db.raw.prepare('SELECT id FROM applications WHERE job_id=?').get(f.job.id);await f.owner.jobAction(f.job.id,{action:'assign',applicationId:app.id});f.db.raw.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(now()-600,now()+15,now()+5415,f.booking);f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(now()+15,now()+5415,f.job.id);await f.owner.bookingAction(f.booking,{action:'checkout'});await f.cleaner.jobAction(f.job.id,{action:'start'});}

test('Q-093, D-046: the performer removes his own photo of the running report, keeps its place in the note',async()=>{
 const f=await fixture();try{await start(f);
  const kitchen=await saveEvidence(f.cleaner,{jobId:f.job.id,phase:'before',data:photo,note:'Кухня'});
  assert.equal((await listEvidence(f.cleaner,'cleaner',f.job.id))[0].note,'Кухня');
  await assert.rejects(removeEvidence(f.owner,{id:kitchen.id}));
  assert.equal((await removeEvidence(f.cleaner,{id:kitchen.id})).message,'Фото убрано.');
  assert.equal((await listEvidence(f.cleaner,'cleaner',f.job.id)).length,0);
  await assert.rejects(removeEvidence(f.cleaner,{id:kitchen.id}),e=>e.status===409);
 }finally{f.db.close();}
});

test('Q-699: the performer\'s answer to the owner\'s appeal reaches the owner as an answer, not a new problem',async()=>{
 const f=await fixture();try{await start(f);
  await f.owner.jobAction(f.job.id,{action:'issue',issue:'Разбита ваза',requestKey:'o1'});
  const answer=await f.cleaner.jobAction(f.job.id,{action:'issue',issue:'Ваза уже была с трещиной',requestKey:'c1'});
  assert.equal(answer.message,'Ответ отправлен владельцу и администратору сервиса.');
  const notice=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id=(SELECT owner_id FROM cleaning_jobs WHERE id=?) AND dedupe LIKE 'owner:issue:%' ORDER BY rowid DESC LIMIT 1").get(f.job.id);
  assert.match(notice.body,/^Исполнитель ответил на вашу жалобу по «/);
  const issues=f.db.raw.prepare("SELECT description FROM administrator_issues WHERE entity_id=?").all(f.job.id);
  assert.equal(issues.length,1);assert.match(issues[0].description,/Ответ второй стороны \(исполнитель/);
 }finally{f.db.close();}
});

test('Q-147: after his own refusal the performer is not told that the owner is choosing',()=>{
 assert.equal(processJourney('job',{status:'open'},false,{status:'released'}).hint,'Вы отказались от задания.');
 assert.equal(processJourney('job',{status:'open'},false,{status:'rejected'}).hint,'Владелец выбрал другого исполнителя.');
 assert.equal(processJourney('job',{status:'open'},false,{status:'pending'}).hint,'Владелец выбирает исполнителя из откликов.');
});

test('Q-187: a long appeal is cut at a word with an ellipsis',()=>{
 const text='Гости шумят после 23:00 уже второй вечер подряд, соседи жалуются на шум. Просим разобраться срочно';
 const cut=clip(text,80);assert.ok(cut.length<=80);assert.ok(cut.endsWith('…'));assert.ok(!/ П…$/.test(cut));assert.equal(clip('Коротко',80),'Коротко');
});

test('Q-197: the night price is in the summary of «Цены»',()=>{
 const b=editBody({title:'Студия',price:13000,details:{type:'apartment'},policy:{hourly_price:1750,nightly_price:9000}});
 assert.match(stepLine(b,'prices'),/9.000.₸\/ночь/);
});

test('Q-093: a report sent before the removal keeps its photo',async()=>{
 const f=await fixture();try{await start(f);
  const shot=await saveEvidence(f.cleaner,{jobId:f.job.id,phase:'before',data:photo,note:'Кухня'});
  f.db.raw.prepare("UPDATE cleaning_jobs SET status='submitted' WHERE id=?").run(f.job.id);
  await assert.rejects(removeEvidence(f.cleaner,{id:shot.id}),e=>e.status===409);
  assert.equal((await listEvidence(f.cleaner,'cleaner',f.job.id)).length,1);
 }finally{f.db.close();}
});
