import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now,iso} from './helpers/platform.mjs';
const {setRoomCount,setFreeToday,roomState,askFreeRooms}=await load('room-units');
const {RentalService}=await load('service');
const guestNamed=async(f,id)=>{const g=new RentalService(f.db,id);await g.saveProfile({name:'Guest '+id,roles:['guest'],city:'Павлодар',contact:'test',districts:'Центр',experience:'Experienced',availability:'By agreement'});return g;};
// «Номера одного типа» (2026-11-22): one card, many rooms alike; the guest sees how many are free.
const asHotel=f=>f.db.raw.prepare("INSERT INTO property_details(property_id,details,revision,updated_at) VALUES (?,?,'t',0) ON CONFLICT(property_id) DO UPDATE SET details=excluded.details").run(f.property,JSON.stringify({type:'hotel'}));
const dayAt=(days,hour)=>Math.floor((now()+18000)/86400+days)*86400-18000+hour*3600;
const search=(f,start,end)=>f.guest.publicSearch({city:'Павлодар',mode:'daily',guests:'1',start:iso(start),end:iso(end)});

test('a hotel card of three rooms is one card that books three guests and then is full',async()=>{
 const f=await fixture();try{
  await assert.rejects(setRoomCount(f.owner,{propertyId:f.property,count:3}),/гостиницы, хостела/);
  asHotel(f);
  assert.match((await setRoomCount(f.owner,{propertyId:f.property,count:3})).message,/Таких номеров: 3/);
  const start=dayAt(5,14),end=dayAt(6,12);
  let found=(await search(f,start,end)).properties.filter(p=>p.title==='Test apartment');
  assert.equal(found.length,1);assert.deepEqual(found[0].units,{total:3,free:3});
  const ids=new Set();
  for(const key of ['a','b','c']){const g=await guestNamed(f,'g-'+key),b=await g.createBooking({propertyId:f.property,start:iso(start),end:iso(end),guests:1,billingMode:'daily',requestKey:key,acceptTerms:true});ids.add(f.db.raw.prepare('SELECT property_id FROM bookings WHERE id=?').get(b.id).property_id);}
  assert.equal(ids.size,3,'each guest takes a room of their own');
  await assert.rejects((await guestNamed(f,'g-d')).createBooking({propertyId:f.property,start:iso(start),end:iso(end),guests:1,billingMode:'daily',requestKey:'d',acceptTerms:true}),/занят/);
  assert.equal((await search(f,start,end)).properties.filter(p=>p.title==='Test apartment').length,0);
  // The owner sees one card with the count, never the copies.
  const own=(await f.owner.roleState('owner')).ownProperties.filter(p=>p.title==='Test apartment');
  assert.equal(own.length,1);assert.equal(own[0].units.total,3);
  // Q-522: the owner's bookings of the rooms say which room, the guest's say only the card.
  const titles=[...new Set((await f.owner.roleState('owner')).bookings.map(b=>b.title))].sort();
  assert.deepEqual(titles,['Test apartment · №1 из 3','Test apartment · №2 из 3','Test apartment · №3 из 3']);
  assert.ok((await (await guestNamed(f,'g-a')).roleState('guest')).bookings.every(b=>b.title==='Test apartment'));
  // Rooms with stays ahead are not taken away.
  await assert.rejects(setRoomCount(f.owner,{propertyId:f.property,count:1}),/не меньше 3/);
 }finally{f.db.close();}
});
test('the owner closes rooms for today by saying how many are free in the hotel system',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:4});
  const r=await setFreeToday(f.owner,{propertyId:f.property,free:1});
  assert.equal(r.rooms.total,4);assert.ok(r.rooms.free<=1);
  // Asked again, the last answer counts: two free now.
  const again=await setFreeToday(f.owner,{propertyId:f.property,free:2});
  assert.equal(again.rooms.free+again.rooms.taken+again.rooms.closed,4);assert.ok(again.rooms.free<=2);
  assert.deepEqual(await roomState(f.db,f.property),again.rooms);
  // Price and rules follow the card: a new price reaches every room at the next quote.
  f.db.raw.prepare('UPDATE properties SET price=20000 WHERE id=?').run(f.property);
  const start=dayAt(5,14),end=dayAt(6,12),q=await f.guest.bookingQuote({propertyId:f.property,start:iso(start),end:iso(end),guests:1,billingMode:'daily'});
  assert.equal(q.amount,20000);
 }finally{f.db.close();}
});
test('each morning the owner of a room card is asked once how many rooms are free',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:2});
  assert.equal((await askFreeRooms(f.db,dayAt(1,8))).asked,0,'not before nine');
  assert.equal((await askFreeRooms(f.db,dayAt(1,9))).asked,1);
  assert.equal((await askFreeRooms(f.db,dayAt(1,15))).asked,0,'once a day');
  assert.equal((await askFreeRooms(f.db,dayAt(2,10))).asked,1,'and again the next day');
  const n=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id=? AND dedupe LIKE 'owner:rooms-free:%'").all(f.owner.userId);
  assert.equal(n.length,2);assert.match(n[0].body,/Сколько номеров «Test apartment» свободно сегодня\? Всего 2/);
 }finally{f.db.close();}
});
test('the card keeps its own number of rooms beside the count of rooms alike',async()=>{
 const f=await fixture();try{
  asHotel(f);f.db.raw.prepare('UPDATE properties SET rooms=2 WHERE id=?').run(f.property);await setRoomCount(f.owner,{propertyId:f.property,count:3});
  const own=(await f.owner.roleState('owner')).ownProperties.find(p=>p.title==='Test apartment');
  assert.equal(own.rooms,2);assert.equal(own.units.total,3);
  const start=dayAt(5,14),end=dayAt(6,12),found=(await search(f,start,end)).properties.find(p=>p.title==='Test apartment');
  assert.equal(found.rooms,2);assert.equal(found.units.total,3);
 }finally{f.db.close();}
});
const {assignStaff,removeStaff}=await load('staff');
const {savePropertyAccess,revealPropertyAccess}=await load('participant-security');
const {recordFinance}=await load('finance');
const copies=f=>f.db.raw.prepare('SELECT property_id FROM room_units WHERE lead_id=?').all(f.property).map(r=>r.property_id);
test('the person on shift follows the card into every room and leaves them all when removed',async()=>{
 const f=await fixture();try{
  asHotel(f);f.db.raw.prepare('INSERT INTO auth_accounts(id,phone,name,password_hash,recovery_hash,created_at) VALUES (?,?,?,?,?,?)').run('cleaner','+77010000003','Айдар','x','x',now());
  await assignStaff(f.owner,{propertyId:f.property,phone:'+7 701 000 00 03'});
  await setRoomCount(f.owner,{propertyId:f.property,count:3});
  const staffed=()=>f.db.raw.prepare("SELECT COUNT(*) n FROM property_staff WHERE staff_id='cleaner'").get().n;
  assert.equal(staffed(),3);
  await removeStaff(f.owner,{propertyId:f.property});
  assert.equal(staffed(),0,'no room keeps the removed person');
  await assignStaff(f.owner,{propertyId:f.property,phone:'+7 701 000 00 03'});
  assert.equal(staffed(),3);
 }finally{f.db.close();}
});
test('a room closed for repair is skipped: the guest gets the next free room',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:2});
  f.db.raw.prepare("UPDATE property_operations SET readiness='maintenance' WHERE property_id=?").run(f.property);
  const start=dayAt(5,14),end=dayAt(6,12),q=await f.guest.bookingQuote({propertyId:f.property,start:iso(start),end:iso(end),guests:1,billingMode:'daily'});
  assert.ok(q.amount>0);
 }finally{f.db.close();}
});
test('a guest in a room of the card gets the card’s check-in instructions',async()=>{
 const f=await fixture(),config={ACCESS_ENCRYPTION_KEY:'test-only-encryption-secret-'.repeat(3)};try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:2});
  await savePropertyAccess(f.owner,{propertyId:f.property,expectedVersion:0,instructions:'Ключ на ресепшене, код 1234'},config);
  const room=copies(f)[0];
  f.db.raw.prepare('UPDATE bookings SET property_id=? WHERE id=?').run(room,f.booking);
  await recordFinance(f.owner,{kind:'payment',bookingId:f.booking,amount:4000,confirmed:true,note:'Received',requestKey:'pay'});await recordFinance(f.owner,{kind:'deposit',bookingId:f.booking,amount:10000,confirmed:true,note:'Received',requestKey:'deposit'});
  f.db.raw.prepare("UPDATE property_operations SET readiness='ready' WHERE property_id=?").run(room);
  assert.match((await revealPropertyAccess(f.guest,'guest',{entityId:f.booking},config)).instructions,/код 1234/);
 }finally{f.db.close();}
});

// Audit «Запуск» 2026-11-22, points 2 and 3.
test('two guests booking the same type of room at once both get a room of their own',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:3});
  const start=dayAt(5,14),end=dayAt(6,12),[a,b]=[await guestNamed(f,'g-a'),await guestNamed(f,'g-b')];
  const sent=await Promise.all([a,b].map((g,i)=>g.createBooking({propertyId:f.property,start:iso(start),end:iso(end),guests:1,billingMode:'daily',requestKey:'p'+i,acceptTerms:true})));
  const rooms=new Set(sent.map(r=>f.db.raw.prepare('SELECT property_id FROM bookings WHERE id=?').get(r.id).property_id));
  assert.equal(rooms.size,2,'no conflict while a room of the type is free');
  assert.deepEqual((await search(f,start,end)).properties.find(p=>p.title==='Test apartment').units,{total:3,free:1});
 }finally{f.db.close();}
});
test('a room under repair is counted apart, and «Свободно сегодня» closes only rooms that work',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:3});
  const copy=f.db.raw.prepare('SELECT property_id FROM room_units WHERE lead_id=? ORDER BY created_at LIMIT 1').get(f.property).property_id;
  f.db.raw.prepare("UPDATE property_operations SET readiness='maintenance' WHERE property_id=?").run(copy);
  // The fixture's booking starts an hour ahead, which after 23:00 in Kazakhstan is tomorrow: start it now so it is today.
  f.db.raw.prepare('UPDATE bookings SET start=? WHERE id=?').run(now(),f.booking);
  const s=await roomState(f.db,f.property);
  // The fixture's booking today takes the card itself: one taken, one under repair, one free.
  assert.deepEqual(s,{total:3,taken:1,closed:0,repair:1,free:1});
  const r=await setFreeToday(f.owner,{propertyId:f.property,free:0});
  assert.deepEqual(r.rooms,{total:3,taken:1,closed:1,repair:1,free:0},'the working room is closed, not the one under repair');
 }finally{f.db.close();}
});

// The test hostels and hotels of the live base (migration 0115, 2026-11-29): a hostel sold whole for 16 guests becomes
// sixteen beds of one guest at the same price each, made exactly like the owner's «Таких мест: N».
test('migration 0115 turns a test hostel into sixteen beds',async()=>{
 const f=await fixture();try{
  const {readFileSync}=await import('node:fs');
  f.db.raw.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(f.booking);
  f.db.raw.prepare("INSERT INTO property_details(property_id,details,revision,updated_at) VALUES (?,?,'t',0) ON CONFLICT(property_id) DO UPDATE SET details=excluded.details").run(f.property,JSON.stringify({type:'hostel',beds:16}));
  f.db.raw.prepare('UPDATE properties SET capacity=16 WHERE id=?').run(f.property);
  f.db.raw.exec(readFileSync('drizzle/0115_demo_rooms.sql','utf8').replaceAll("LIKE 'a10e0000-0000-4000-8001-%'","='"+f.property+"'"));
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM room_units WHERE lead_id=?').get(f.property).n,15);
  assert.equal(f.db.raw.prepare('SELECT capacity FROM properties WHERE id=?').get(f.property).capacity,1);
  const start=dayAt(5,14),end=dayAt(6,12),found=(await search(f,start,end)).properties.filter(p=>p.title==='Test apartment');
  assert.equal(found.length,1);assert.deepEqual(found[0].units,{total:16,free:16});
  const price=f.db.raw.prepare('SELECT price FROM properties WHERE id=?').get(f.property).price;
  assert.equal(found[0].estimate.amount,price);
  // Run twice, it makes nothing more.
  f.db.raw.exec(readFileSync('drizzle/0115_demo_rooms.sql','utf8').replaceAll("LIKE 'a10e0000-0000-4000-8001-%'","='"+f.property+"'"));
  assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM room_units WHERE lead_id=?').get(f.property).n,15);
 }finally{f.db.close();}
});

// «Несколько мест одной бронью» (2026-11-29): three friends take three beds of a hostel, each at the price of one;
// the beds held for them are taken for everyone else until the booking ends or is cancelled.
test('a company books several beds of a hostel at once',async()=>{
 const f=await fixture();try{
  f.db.raw.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(f.booking);
  f.db.raw.prepare("INSERT INTO property_details(property_id,details,revision,updated_at) VALUES (?,?,'t',0) ON CONFLICT(property_id) DO UPDATE SET details=excluded.details").run(f.property,JSON.stringify({type:'hostel',beds:1}));
  f.db.raw.prepare('UPDATE properties SET capacity=1 WHERE id=?').run(f.property);
  await setRoomCount(f.owner,{propertyId:f.property,count:4});
  const start=dayAt(5,14),end=dayAt(6,12),price=f.db.raw.prepare('SELECT price FROM properties WHERE id=?').get(f.property).price;
  const look=async guests=>(await f.guest.publicSearch({city:'Павлодар',mode:'daily',guests:String(guests),start:iso(start),end:iso(end)})).properties.find(p=>p.title==='Test apartment');
  const three=await look(3);
  assert.ok(three,'a hostel is found for three');assert.equal(three.estimate.amount,3*price);assert.equal(three.estimate.beds,3);
  assert.equal(await look(5),undefined,'four beds do not take five');
  const quote=await f.guest.bookingQuote({propertyId:f.property,start:iso(start),end:iso(end),guests:3,billingMode:'daily'});
  assert.equal(quote.amount,3*price);assert.equal(quote.beds,3);
  await assert.rejects(f.guest.bookingQuote({propertyId:f.property,start:iso(start),end:iso(end),guests:5,billingMode:'daily'}),/4 мест/);
  const b=await f.guest.createBooking({propertyId:f.property,start:iso(start),end:iso(end),guests:3,billingMode:'daily',requestKey:'company',acceptTerms:true,expectedAmount:3*price});
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM external_blocks WHERE event_uid=?").get('bed:'+b.id).n,2);
  assert.deepEqual((await look(1)).units,{total:4,free:1});
  assert.equal(await look(2),undefined,'one bed is left');
  // Confirmed by the owner: the booking and its held beds stay taken on the day of the stay.
  f.db.raw.prepare("UPDATE bookings SET status='confirmed' WHERE id=?").run(b.id);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM external_blocks WHERE event_uid=?").get('bed:'+b.id).n,2);
  assert.equal((await roomState(f.db,f.property,start+3600)).taken,3);
  await assert.rejects(f.guest.bookingChangeQuote(b.id,'guest',{start:iso(start),end:iso(end+86400)}),/нескольких мест/);
  // Cancelled: the held beds are free again.
  f.db.raw.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(b.id);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM external_blocks WHERE event_uid=?").get('bed:'+b.id).n,0);
  assert.deepEqual((await look(3)).units,{total:4,free:4});
 }finally{f.db.close();}
});
// Owner audit 2026-12-19 (Q-519, Q-520): a request takes a ready room before a lead that is not marked ready, and the
// autopilot rules of the card reach every room.
test('a request takes a ready room first and the rooms follow the card autopilot',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:3});
  f.db.raw.prepare("UPDATE property_operations SET readiness='inspection' WHERE property_id=?").run(f.property);
  const start=dayAt(5,14),end=dayAt(6,12),g=await guestNamed(f,'g-ready');
  const b=await g.createBooking({propertyId:f.property,start:iso(start),end:iso(end),guests:1,billingMode:'daily',requestKey:'r',acceptTerms:true});
  const room=f.db.raw.prepare('SELECT property_id FROM bookings WHERE id=?').get(b.id).property_id;
  assert.notEqual(room,f.property,'the lead not marked ready is taken last');
  f.db.raw.prepare('INSERT INTO operation_rules VALUES (?,1,1,1,10,1,?) ON CONFLICT(property_id) DO UPDATE SET auto_offers=1,auto_replace=1').run(f.property,now());
  f.db.raw.prepare('INSERT INTO matching_preferences(property_id,owner_id,enabled,updated_at) VALUES (?,?,1,?) ON CONFLICT(property_id) DO UPDATE SET enabled=1').run(f.property,f.owner.userId,now());
  const {syncRoomUnits}=await load('room-units');await syncRoomUnits(f.db,f.property);
  for(const id of copies(f)){
   assert.equal(f.db.raw.prepare('SELECT auto_offers FROM operation_rules WHERE property_id=?').get(id)?.auto_offers,1);
   assert.equal(f.db.raw.prepare('SELECT enabled FROM matching_preferences WHERE property_id=?').get(id)?.enabled,1);
  }
 }finally{f.db.close();}
});
test('the owner plate counts a room as taken only while a guest is inside (Codex, PR #382)',async()=>{
 const f=await fixture();try{
  asHotel(f);await setRoomCount(f.owner,{propertyId:f.property,count:3});
  f.db.raw.prepare("UPDATE bookings SET status='confirmed',start=? WHERE id=?").run(now(),f.booking);
  const own=async()=>(await f.owner.roleState('owner')).ownProperties.find(p=>p.title==='Test apartment').units;
  assert.equal((await own()).inside,0,'a stay later today is not a guest inside');
  f.db.raw.prepare('UPDATE booking_terms SET actual_checkin=? WHERE booking_id=?').run(now(),f.booking);
  assert.equal((await own()).inside,1);
 }finally{f.db.close();}
});
