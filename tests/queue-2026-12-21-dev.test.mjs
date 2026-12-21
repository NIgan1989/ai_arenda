import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
const {heldBy}=await load('job-steps');
const {processStatus}=await load('process-status');
const {cleanerNext}=await load('cleaner-next');
const {buildOwnerAnalytics}=await load('owner-analytics');
const DAY=86400;

const second=async(f,shift)=>{const place=(await f.other.createProperty({title:'Second place',city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS 2',description:'Test',price:10000,rooms:1,capacity:2,cleaningMinutes:90})).id;
 f.db.raw.prepare("INSERT INTO cleaning_jobs(id,property_id,owner_id,start,end,fee,description,status,created_at,version) SELECT 'job2',?,'other',start+?,end+?,fee,description,'open',created_at,1 FROM cleaning_jobs WHERE id=?").run(place,shift,shift,f.job.id);};

test('Q-614: a waiting response holds its time: a second overlapping response is refused',async()=>{
 const f=await fixture();try{
  await second(f,600);
  await f.cleaner.jobAction(f.job.id,{action:'apply'});
  await assert.rejects(f.cleaner.jobAction('job2',{action:'apply'}),e=>e.status===409&&/пересекается с вашим откликом/.test(e.message));
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM applications WHERE job_id='job2'").get().n,0);
  // After «Отозвать отклик» the time is free again.
  await f.cleaner.jobAction(f.job.id,{action:'withdraw'});
  await f.cleaner.jobAction('job2',{action:'apply'});
  assert.equal(f.db.raw.prepare("SELECT status FROM applications WHERE job_id='job2'").get().status,'pending');
 }finally{f.db.close();}
});

test('Q-614: «Все задания» says the time is held by the response instead of «Можно откликнуться»',()=>{
 const mine={id:'a',status:'open',start:1000,end:2000,title:'Студия'},other={id:'b',status:'open',start:1500,end:2500};
 const apps=[{job_id:'a',user_id:'me',status:'pending'}];
 assert.equal(heldBy(other,[mine,other],apps,'me')?.id,'a');
 assert.equal(heldBy(other,[mine,other],[{...apps[0],status:'withdrawn'}],'me'),undefined);
 assert.equal(heldBy({...other,start:2000,end:3000},[mine],apps,'me'),undefined,'touching is not overlapping');
 const st=processStatus('job',other,'cleaner','me',{status:'held',held:mine});
 assert.match(st.label,/^Пересекается с вашим откликом \d\d:\d\d$/);
 assert.equal(cleanerNext(other,{status:'held',held:mine},'approved','me').title,'Время занято вашим откликом');
});

test('Q-567: an accepted cleaning counts in the owner\'s money when it ended, not at its planned start',()=>{
 const t=now(),i={now:t,owner:'o',places:[{id:'a',title:'Студия',created_at:t-400*DAY}],bookings:[],jobs:[{property_id:'a',start:t+600,fee:3000,status:'completed',completed_at:t-60,assigned_to:'c'}],commissions:[],plans:[],expenses:[],reviews:[],views:[]};
 assert.equal(buildOwnerAnalytics(i,'month').money.cleaning,3000);
});
