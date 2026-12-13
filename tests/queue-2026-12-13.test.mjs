import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';
const {RentalService}=await load('service');
const {connectCalendar}=await load('external-calendar');

// Q-295: where and when a cleaner works is chosen on the map in «Условия», so the form asks only for experience.
test('a new cleaner registers with experience alone, without districts and schedule',async()=>{
 const f=await fixture();try{
  const fresh=new RentalService(f.db,'cleaner-new');
  await assert.rejects(fresh.saveProfile({name:'Новый',roles:['cleaner'],city:'Павлодар',contact:'test'}),/опыт уборки/);
  await fresh.saveProfile({name:'Новый',roles:['cleaner'],city:'Павлодар',contact:'test',experience:'Два года'});
  assert.deepEqual(JSON.parse(f.db.raw.prepare("SELECT roles FROM profiles WHERE id='cleaner-new'").get().roles),['cleaner']);
  // A guest who adds the cleaner role the same way.
  const guest=new RentalService(f.db,'guest-new');await guest.saveProfile({name:'Гость',roles:['guest'],city:'Павлодар',contact:'test'});
  await guest.connectRole('cleaner',{experience:'Убираю дома'});
  assert.ok(JSON.parse(f.db.raw.prepare("SELECT roles FROM profiles WHERE id='guest-new'").get().roles).includes('cleaner'));
 }finally{f.db.close();}
});

// Q-302: dates other platforms took reach the owner's calendar, «Закрыть день» does not count among them.
test('the owner state carries the dates other platforms took',async()=>{
 const f=await fixture(),fetch=globalThis.fetch;try{
  const dt=t=>new Date(t*1000).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),start=Math.floor(Date.now()/1000)+20*86400;
  globalThis.fetch=async()=>new Response(['BEGIN:VCALENDAR','BEGIN:VEVENT','UID:a1','DTSTART:'+dt(start),'DTEND:'+dt(start+2*86400),'END:VEVENT','END:VCALENDAR'].join('\r\n'),{headers:{'content-type':'text/calendar'}});
  await connectCalendar(f.owner,{propertyId:f.property,url:'https://www.airbnb.ru/calendar/ical/1.ics'},{});
  const state=await f.owner.roleState('owner',{catalog:false});
  assert.deepEqual(state.platformBusy.map(x=>[x.property_id,x.label,x.start,x.end]),[[f.property,'Airbnb',start,start+2*86400]]);
  assert.equal((await f.guest.roleState('guest',{catalog:false})).platformBusy,undefined);
 }finally{globalThis.fetch=fetch;f.db.close();}
});

// Q-301: the guest is not told about someone else's calendar; the owner is told what to do.
test('a stale platform calendar says different things to the guest and to the owner',async()=>{
 const {assertCalendarAvailable,CALENDAR_STALE_GUEST,CALENDAR_STALE_OWNER}=await load('external-calendar');
 const f=await fixture();try{
  f.db.raw.prepare("INSERT INTO calendar_sources(id,property_id,owner_id,label,url,created_at,provider,external_property_id) VALUES ('s1',?,'owner','Airbnb','https://www.airbnb.ru/a.ics',0,'airbnb','')").run(f.property);
  const t=Math.floor(Date.now()/1000)+86400;
  await assert.rejects(assertCalendarAvailable(f.db,f.property,t,t+3600),e=>e.message===CALENDAR_STALE_GUEST&&!/Владелец/.test(e.message));
  await assert.rejects(assertCalendarAvailable(f.db,f.property,t,t+3600,'owner'),e=>e.message===CALENDAR_STALE_OWNER);
 }finally{f.db.close();}
});

// Codex on PR #372: a background refresh that loaded the new source meanwhile keeps its dates and the source.
test('a failed first connect leaves a source that a refresh loaded meanwhile',async()=>{
 const {refreshCalendar}=await load('external-calendar');
 const f=await fixture(),fetch=globalThis.fetch;try{
  const dt=t=>new Date(t*1000).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),start=Math.floor(Date.now()/1000)+20*86400;
  const ics=['BEGIN:VCALENDAR','BEGIN:VEVENT','UID:a1','DTSTART:'+dt(start),'DTEND:'+dt(start+86400),'END:VEVENT','END:VCALENDAR'].join('\r\n');
  let first=true;
  globalThis.fetch=async()=>{if(first){first=false;const id=f.db.raw.prepare('SELECT id FROM calendar_sources ORDER BY created_at DESC LIMIT 1').get().id;globalThis.fetch=async()=>new Response(ics);await refreshCalendar(f.db,id,{});}return new Response(ics);};
  await assert.rejects(connectCalendar(f.owner,{propertyId:f.property,url:'https://www.airbnb.ru/calendar/ical/2.ics'},{}));
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM calendar_sources WHERE url LIKE '%2.ics'").get().n,1);
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM external_blocks').get().n,1);
 }finally{globalThis.fetch=fetch;f.db.close();}
});
