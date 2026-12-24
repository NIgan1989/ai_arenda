import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {RentalService}=await load('service');
const {cleanerNext}=await load('cleaner-next');
const {tServerIn}=await load('i18n');

async function two(f){
 const second=new RentalService(f.db,'cleaner2');
 await second.saveProfile({name:'Second',roles:['cleaner'],city:'Павлодар',contact:'test',districts:'Центр',experience:'Experienced',availability:'By agreement'});
 await f.cleaner.jobAction(f.job.id,{action:'apply'});await second.jobAction(f.job.id,{action:'apply'});
 const mine=f.db.raw.prepare("SELECT id FROM applications WHERE job_id=? AND user_id='cleaner'").get(f.job.id);
 await f.owner.jobAction(f.job.id,{action:'assign',applicationId:mine.id});
 return {second,mine};
}

test('Q-717, Q-722, Q-728: the owner takes the cleaner off; the other answer waits again, the one taken off is told plainly',async()=>{
 const f=await fixture();try{const {mine}=await two(f);
  const status=user=>f.db.raw.prepare('SELECT status FROM applications WHERE job_id=? AND user_id=?').get(f.job.id,user).status;
  assert.equal(status('cleaner2'),'rejected');
  const r=await f.owner.jobAction(f.job.id,{action:'release'});
  assert.equal(status('cleaner2'),'pending');assert.equal(status('cleaner'),'rejected');
  assert.match(r.message,/Откликнувшиеся раньше ждут вашего выбора в карточке: 1\./);
  const notice=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='cleaner' AND dedupe LIKE 'cleaner:released:%'").get();
  assert.match(notice.body,/^Владелец снял вас с уборки «.+» \d+ [а-я]+(,| в) \d\d:\d\d\. Она больше не в ваших заданиях\.$/);
  assert.doesNotMatch(notice.body,/другому исполнителю/);
  const app=(await f.cleaner.state()).applications.find(a=>a.id===mine.id);
  assert.equal(Number(app.owner_rejected),1);assert.equal(Number(app.owner_released),1);
  const next=cleanerNext({...f.job,status:'open',assigned_to:null},app,'approved','cleaner');
  assert.equal(next.title,'Владелец снял вас с уборки');
  // He cannot answer the same cleaning again.
  await assert.rejects(f.cleaner.jobAction(f.job.id,{action:'apply'}));
 }finally{f.db.close();}
});

test('Q-722: the new notice reads back in English and Kazakh',()=>{
 const ru='Владелец снял вас с уборки «Дом» 25 декабря, 09:00. Она больше не в ваших заданиях.';
 assert.notEqual(tServerIn('en',ru),ru);assert.notEqual(tServerIn('kk',ru),ru);
 assert.notEqual(tServerIn('en','ИИ-администратор назначил Алия на уборку «Дом» 25 декабря, 09:00 (откликов: 2).'),'ИИ-администратор назначил Алия на уборку «Дом» 25 декабря, 09:00 (откликов: 2).');
});

test('Q-717 (Codex): a response withdrawn before the assignment does not come back when the owner takes the cleaner off',async()=>{
 const f=await fixture();try{
  const second=new RentalService(f.db,'cleaner2');
  await second.saveProfile({name:'Second',roles:['cleaner'],city:'Павлодар',contact:'test',districts:'Центр',experience:'Experienced',availability:'By agreement'});
  await f.cleaner.jobAction(f.job.id,{action:'apply'});await second.jobAction(f.job.id,{action:'apply'});await second.jobAction(f.job.id,{action:'withdraw'});
  const mine=f.db.raw.prepare("SELECT id FROM applications WHERE job_id=? AND user_id='cleaner'").get(f.job.id);
  await f.owner.jobAction(f.job.id,{action:'assign',applicationId:mine.id});
  const r=await f.owner.jobAction(f.job.id,{action:'release'});
  assert.notEqual(f.db.raw.prepare("SELECT status FROM applications WHERE job_id=? AND user_id='cleaner2'").get(f.job.id).status,'pending');
  assert.equal(r.message,'Уборка снова в поиске. Новые отклики появятся в карточке.');
 }finally{f.db.close();}
});
