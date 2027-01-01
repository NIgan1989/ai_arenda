import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,now,load,identityDoc} from './helpers/platform.mjs';

// Queue of 2026-12-25 (morning run): the owner's closed days in the calendar link, the client's wishes whole, new chats,
// the administrator's classes, IDs and signals, one autopilot row per card of rooms.
const DAY=86400,ZONE=18000,dayOf=t=>Math.floor((t+ZONE)/DAY)*DAY-ZONE;
const ADMIN={PLATFORM_ADMIN_IDS:'other'};

test('Q-469: a day the owner closed goes out in the calendar link for other platforms',async()=>{
 const f=await fixture();try{
  const {closeDay}=await load('closed-days'),{createCalendarExport,exportCalendar}=await load('external-calendar');
  const day=dayOf(now())+6*DAY;await closeDay(f.owner,{propertyId:f.property,day});
  const feed=await createCalendarExport(f.owner,{propertyId:f.property},{});
  const ics=await exportCalendar(f.db,feed.url.split('/').at(-1));
  // Q-1011: a nightly place is closed from its check-out time plus the cleaning, not from midnight.
  const start=f.db.raw.prepare("SELECT start FROM external_blocks WHERE event_uid=?").get('closed:'+day).start;
  const stamp=new Date(start*1000).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  assert.ok(ics.includes('DTSTART:'+stamp),ics);
 }finally{f.release();}
});

test('Q-473: the wishes of a home order stay one line, as the client wrote them',async()=>{
 const {cleaningTasks}=await load('job-place');
 const tasks=cleaningTasks('Уборка на дом: обычная, 2 комнаты. Средства и инвентарь свои. Пожелания: Кот дома, не выпускайте. Ключ у консьержа.');
 assert.equal(tasks.at(-1),'Пожелания клиента: Кот дома, не выпускайте. Ключ у консьержа.');
 assert.ok(!tasks.includes('Не выпускайте'));
 assert.deepEqual(cleaningTasks('Уборка после выезда: сменить бельё, вымыть полы, вынести мусор'),['Сменить бельё','Вымыть полы','Вынести мусор']);
});

test('Q-509: «Новый чат» offers no cleaning without a cleaner and no cancelled booking',async()=>{
 const f=await fixture();try{
  const {discussionCandidates}=await load('process-discussions');
  f.db.raw.prepare('UPDATE cleaning_jobs SET assigned_to=NULL WHERE id=?').run(f.job.id);
  f.db.raw.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(f.booking);
  const {items}=await discussionCandidates(f.owner,'owner');
  assert.ok(!items.some(i=>i.id===f.job.id));assert.ok(!items.some(i=>i.id===f.booking));
 }finally{f.release();}
});

test('Q-536/537: classes by city and title; the owner is told of a change, and «Отменить» brings the old class back',async()=>{
 const f=await fixture();try{
  const {setStayClass,adminClassList,adminSetClass,adminUndoClass}=await load('stay-class-db');
  await setStayClass(f.owner,{propertyId:f.property,stayClass:'standard'});
  const title=f.db.raw.prepare('SELECT title,city FROM properties WHERE id=?').get(f.property);
  const list=await adminClassList(f.other,{city:'*',q:title.title.slice(0,4).toLocaleLowerCase('ru')});
  assert.ok(list.items.some(p=>p.id===f.property));assert.ok(list.cities.some(c=>c.city===title.city));assert.equal(typeof list.total,'number');
  assert.equal((await adminClassList(f.other,{city:'*',q:'нет такого названия'})).items.length,0);
  await adminSetClass(f.other,{propertyId:f.property,stayClass:'premium'});
  const told=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id='owner' AND dedupe LIKE 'owner:class:%'").all().map(r=>r.body);
  assert.ok(told.some(b=>/Стандарт → Премиум/.test(b)),told.join('\n'));
  await adminUndoClass(f.other,{propertyId:f.property});
  assert.deepEqual({...f.db.raw.prepare('SELECT stay_class,stay_class_by FROM properties WHERE id=?').get(f.property)},{stay_class:'standard',stay_class_by:'owner'});
  // The owner may change it again, and a second «Отменить» has nothing to take back.
  await setStayClass(f.owner,{propertyId:f.property,stayClass:'comfort'});
  await assert.rejects(adminUndoClass(f.other,{propertyId:f.property}),e=>e.status===409);
 }finally{f.release();}
});

test('Q-539: a participant opened by id gets the full row of «Люди»',async()=>{
 const f=await fixture();try{
  const r=await f.other.listUsers(true,{id:'owner'});
  assert.equal(r.users.length,1);assert.equal(r.users[0].id,'owner');assert.ok(r.users[0].created_at!==undefined);assert.ok(r.users[0].booking_count!==undefined);
 }finally{f.release();}
});

test('Q-622/648/649: ID decisions are in «Решено», a refused ID is marked as sent again, admin signals reach the notices',async()=>{
 const f=await fixture();try{
  const {decideIdentity,identityQueue}=await load('identity-docs'),{readPlatformAdmin}=await load('platform-admin');
  identityDoc(f.db,'cleaner');
  await decideIdentity(f.other,{userId:'cleaner',action:'reject',reason:'Селфи размыто'},ADMIN);
  const page=await readPlatformAdmin(f.other,'reviews',{},ADMIN);
  const id=page.decided.find(r=>r.role==='identity'&&r.user_id==='cleaner');
  assert.ok(id);assert.equal(id.status,'rejected');assert.equal(id.notes,'Селфи размыто');assert.equal(id.by,'you');assert.ok(!Number(id.resubmitted));
  identityDoc(f.db,'cleaner');
  const again=(await identityQueue(f.db)).find(q=>q.user_id==='cleaner');
  assert.equal(again.refusal,'Селфи размыто');assert.ok(again.refused_at);
  // Refused a second time: only the latest refusal waits for the participant (Codex PR #410).
  await decideIdentity(f.other,{userId:'cleaner',action:'reject',reason:'Нет оборота'},ADMIN);
  const later=(await readPlatformAdmin(f.other,'reviews',{},ADMIN)).decided.filter(r=>r.role==='identity'&&r.user_id==='cleaner');
  assert.equal(later.length,2);assert.deepEqual(later.filter(r=>!Number(r.resubmitted)).map(r=>r.notes),['Нет оборота']);
  f.db.raw.prepare("INSERT INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES ('n-adm','owner','Жильё ждёт проверки.','admin:review:x:owner',0,?)").run(now());
  const owner=await f.owner.roleState('owner',{catalog:false});
  assert.ok(owner.notifications.some(n=>n.dedupe==='admin:review:x:owner'));
  const guest=await f.owner.roleState('guest',{catalog:false}).catch(()=>null);
  if(guest)assert.ok(!guest.notifications.some(n=>n.dedupe==='admin:review:x:owner'));
 }finally{f.release();}
});

test('Q-553: «Кто отвечает гостям» shows one row per card of rooms, with how many rooms',async()=>{
 const f=await fixture();try{
  const {matchingInbox}=await load('smart-matching');
  const columns=f.db.raw.prepare('PRAGMA table_info(properties)').all().map(c=>c.name);
  for(const id of ['room2','room3']){
   f.db.raw.prepare(`INSERT INTO properties(${columns.join(',')}) SELECT ${columns.map(c=>c==='id'?`'${id}'`:c).join(',')} FROM properties WHERE id=?`).run(f.property);
   f.db.raw.prepare('INSERT INTO room_units(property_id,lead_id,created_at) VALUES (?,?,?)').run(id,f.property,now());
  }
  const {preferences}=await matchingInbox(f.owner);
  assert.ok(!preferences.some(p=>p.id==='room2'||p.id==='room3'));
  assert.equal(preferences.find(p=>p.id===f.property).units,3);
 }finally{f.release();}
});
