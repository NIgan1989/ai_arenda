import {test} from 'node:test';import assert from 'node:assert/strict';import {fixture,load,now,iso} from './helpers/platform.mjs';
const {matchingInput,rankMatches,previewMatches,matchingAction,matchingState,driveMinutes}=await load('smart-matching');
// Booking must repeat the requested dates exactly. Fix them once: recomputing from the clock made a test fail whenever a second passed between the request and the booking.
const base=now();
const input=()=>({city:'Павлодар',start:iso(base+86400),end:iso(base+172800),guests:'2',mode:'daily',maxPrice:'11000',priority:'balanced',features:[]});
async function enabled(){const f=await fixture();await matchingAction(f.owner,'owner','preference',{propertyId:f.property,enabled:true});return f;}
test('matching validates constraints, whole-period budget and mandatory amenities; location is coarse',async()=>{
 assert.throws(()=>matchingInput({...input(),mode:'nightly'}));assert.throws(()=>matchingInput({...input(),features:['not_real']}));assert.throws(()=>matchingInput({...input(),near:{longitude:'76',latitude:52}}));
 assert.equal(matchingInput({...input(),near:{longitude:76.96743,latitude:52.28563}}).near.longitude,76.97);
 const f=await fixture();try{assert.equal((await previewMatches(f.guest,input())).properties.length,1);assert.equal((await previewMatches(f.guest,{...input(),end:iso(now()+3*86400)})).properties.length,0);assert.equal((await previewMatches(f.guest,{...input(),features:['parking']})).properties.length,0);assert.equal((await previewMatches(f.guest,{...input(),district:'Другой район'})).properties.length,0);}finally{f.db.close();}
});
test('enquiries require opt-in and explicit consent, are idempotent, and never hold accommodation',async()=>{
 const f=await fixture();try{
  assert.equal((await previewMatches(f.guest,input())).properties[0].quickRequest,false);
  await assert.rejects(matchingAction(f.guest,'guest','begin',{...input(),requestKey:'missing'}));
  const empty=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'empty',consent:true});assert.equal(empty.sent,0);
  await matchingAction(f.owner,'owner','preference',{propertyId:f.property,enabled:true});const body={...input(),requestKey:'request',consent:true};const first=await matchingAction(f.guest,'guest','begin',body),again=await matchingAction(f.guest,'guest','begin',body);assert.equal(first.id,again.id);assert.equal(first.sent,1);assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM bookings').get().n,1);assert.equal((await previewMatches(f.guest,input())).properties.length,1);
  await assert.rejects(matchingAction(f.other,'owner','respond',{offerId:first.offers[0].id,decision:'accept',ready:true}));await assert.rejects(matchingState(f.other,first.id));
  const inbox=await matchingAction(f.owner,'owner','inbox',{});assert.equal(inbox.offers.length,1);assert.doesNotMatch(JSON.stringify(inbox),/PRIVATE ADDRESS|guest_id|Guest|\"contact\"/);
 }finally{f.db.close();}
});
test('owner response requires readiness; guest alone can book once, after reviewing terms',async()=>{
 const f=await enabled();try{
  const request=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'book-flow',consent:true}),offerId=request.offers[0].id;
  await assert.rejects(matchingAction(f.owner,'owner','respond',{offerId,decision:'accept'}));await matchingAction(f.owner,'owner','respond',{offerId,decision:'accept',ready:true});
  const ready=await matchingState(f.guest,request.id);assert.equal(ready.status,'ready');assert.equal(ready.properties[0].ownerConfirmed,true);assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM bookings').get().n,1);
  await assert.rejects(matchingAction(f.guest,'guest','book',{id:request.id,offerId}));
  const first=await matchingAction(f.guest,'guest','book',{...input(),billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:request.id,offerId,acceptTerms:true}),again=await matchingAction(f.guest,'guest','book',{...input(),billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:request.id,offerId,acceptTerms:true});assert.equal(first.id,again.id);assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM bookings').get().n,2);assert.equal((await matchingState(f.guest,request.id)).status,'booked');assert.equal(f.db.raw.prepare('SELECT status FROM bookings WHERE id=?').get(first.id).status,'confirmed','the owner answered «Готов»: not asked to confirm a second time');
 }finally{f.db.close();}
});
test('price changes, booking races, cancellation and expiry invalidate preliminary proposals',async()=>{
 const f=await enabled();try{
  const r=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'stale',consent:true}),offerId=r.offers[0].id;await matchingAction(f.owner,'owner','respond',{offerId,decision:'accept',ready:true});
  await f.owner.savePolicy(f.property,{...f.policy,expectedVersion:1,dailyPrice:10500});assert.equal((await matchingState(f.guest,r.id)).properties.length,0);await assert.rejects(matchingAction(f.guest,'guest','book',{id:r.id,offerId,acceptTerms:true}),e=>e.status===409);
  const next=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'cancel',consent:true});await matchingAction(f.guest,'guest','cancel',{id:next.id});await assert.rejects(matchingAction(f.owner,'owner','respond',{offerId:next.offers[0].id,decision:'accept',ready:true}));
  const expired=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'expire',consent:true});f.db.raw.prepare('UPDATE matching_offers SET expires_at=? WHERE request_id=?').run(now()-1,expired.id);assert.equal((await matchingState(f.guest,expired.id)).status,'empty');
 }finally{f.db.close();}
});
test('ranking never relaxes a hard constraint and is stable for equal candidates',()=>{
 const f=matchingInput({...input(),near:{longitude:77,latitude:52,radius:5000}}),home=(id,amount,lon=77)=>({id,district:'Центр',estimate:{amount},location:{longitude:lon,latitude:52},details:{amenities:[]},display_status:{code:'ready'}});
 assert.deepEqual(rankMatches([home('b',10000),home('a',10000),home('too far',1000,79),home('too expensive',12000)],f).map(p=>p.id),['a','b']);
});
test('dispatch caps the wave at three properties and concurrent choices cannot create two bookings',async()=>{
 const f=await enabled();try{
  for(let i=0;i<4;i++){const p=await f.owner.createProperty({title:'Additional '+i,city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS '+i,description:'QA',price:10000,rooms:1,capacity:2,cleaningMinutes:90});await f.owner.savePolicy(p.id,{...f.policy,expectedVersion:0});await matchingAction(f.owner,'owner','preference',{propertyId:p.id,enabled:true});}
  let queries=0;const prepare=f.db.prepare.bind(f.db);f.db.prepare=(...args)=>{queries++;return prepare(...args);};
  const r=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'concurrent',consent:true});assert.equal(r.sent,3);assert.ok(queries<=42,'Initial matching should leave room for HTTP auth within the database query budget: '+queries);f.db.prepare=prepare;
  for(const o of r.offers)await matchingAction(f.owner,'owner','respond',{offerId:o.id,decision:'accept',ready:true});
  const body={...input(),billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:r.id,acceptTerms:true};
  const results=await Promise.allSettled(r.offers.slice(0,2).map(o=>matchingAction(f.guest,'guest','book',{...body,offerId:o.id})));
  assert.ok(results.some(r=>r.status==='fulfilled'));assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM bookings WHERE request_key LIKE 'match:%'").get().n,1);
 }finally{f.db.close();}
});
test('reviewed dates and guest count cannot silently differ from the offered conditions',async()=>{
 const f=await enabled();try{const r=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'terms',consent:true}),offerId=r.offers[0].id;await matchingAction(f.owner,'owner','respond',{offerId,decision:'accept',ready:true});await assert.rejects(matchingAction(f.guest,'guest','book',{...input(),guests:'1',billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:r.id,offerId,acceptTerms:true}),e=>e.status===409);assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM bookings WHERE request_key LIKE 'match:%'").get().n,0);}finally{f.db.close();}
});
test('background continuation sends the next wave without an open guest screen and stops after cancellation',async()=>{
 const {advanceMatchingRequests}=await load('matching-background'),f=await enabled();try{
  for(let i=0;i<3;i++){const p=await f.owner.createProperty({title:'Background '+i,city:'Павлодар',district:'Центр',address:'QA '+i,description:'QA',price:10000,rooms:1,capacity:2,cleaningMinutes:90});await f.owner.savePolicy(p.id,{...f.policy,expectedVersion:0});await matchingAction(f.owner,'owner','preference',{propertyId:p.id,enabled:true});}
  const r=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'background',consent:true});assert.equal(r.sent,3);for(const o of r.offers)await matchingAction(f.owner,'owner','respond',{offerId:o.id,decision:'decline'});
  const config={SITE_PUBLIC_URL:'https://rental.example.test',ADMINISTRATOR_RUNNER_SECRET:'isolated-runner-test'},transport=async(url,options)=>{assert.equal(String(url),'https://rental.example.test/api/internal/matching-advance');assert.equal(options.headers.Authorization,'Bearer isolated-runner-test');await matchingState(f.guest,JSON.parse(options.body).id);return new Response('{}');};
  assert.equal((await advanceMatchingRequests(f.db,config,transport)).advanced,1);assert.equal(f.db.raw.prepare('SELECT COUNT(*) n FROM matching_offers WHERE request_id=?').get(r.id).n,4);await matchingAction(f.guest,'guest','cancel',{id:r.id});assert.equal((await advanceMatchingRequests(f.db,config,transport)).advanced,0);
 }finally{f.db.close();}
});
test('matching joins the real booking, authorised cleaner dispatch, checkout and report chain',async()=>{
 const {saveOperationRules,saveWorkerDispatch,decideOffer}=await load('dispatch'),{checkAdministratorOwner}=await load('administrator-runtime'),f=await enabled();try{
  const r=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'whole-chain',consent:true}),offerId=r.offers[0].id;await matchingAction(f.owner,'owner','respond',{offerId,decision:'accept',ready:true});
  const booking=await matchingAction(f.guest,'guest','book',{...input(),billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:r.id,offerId,acceptTerms:true});assert.equal(f.db.raw.prepare('SELECT status FROM bookings WHERE id=?').get(booking.id).status,'confirmed');
  const job=f.db.raw.prepare('SELECT * FROM cleaning_jobs WHERE booking_id=?').get(booking.id);assert.ok(job);assert.equal(job.assigned_to,null);
  await saveOperationRules(f.owner,{propertyId:f.property,autoOffers:true,offerMinutes:10,expectedVersion:0});await saveWorkerDispatch(f.cleaner,{receiveOffers:true});await f.owner.savePolicy(f.property,{...f.policy,expectedVersion:1,autoAssign:true});await checkAdministratorOwner(f.db,'owner');
  // One question at a time: the cleaner first answers the offer for the other cleaning, then gets this one.
  const first=f.db.raw.prepare("SELECT * FROM cleaning_offers WHERE worker_id='cleaner' AND status='offered'").all();assert.equal(first.length,1);
  // Q-643: the «no» was given long ago, past the pause and the hold on that home.
  if(first[0].job_id!==job.id){await decideOffer(f.cleaner,{id:first[0].id,action:'decline'});f.db.raw.prepare('UPDATE cleaning_offers SET decided_at=decided_at-13*3600 WHERE id=?').run(first[0].id);f.release();await checkAdministratorOwner(f.db,'owner');}
  const workOffer=f.db.raw.prepare("SELECT * FROM cleaning_offers WHERE job_id=? AND status='offered'").get(job.id);assert.ok(workOffer);await decideOffer(f.cleaner,{id:workOffer.id,action:'accept'});f.release();await checkAdministratorOwner(f.db,'owner');f.db.raw.prepare("UPDATE notifications SET created_at=created_at-1801 WHERE dedupe LIKE 'owner:administrator-propose:%'").run();f.release();await checkAdministratorOwner(f.db,'owner');assert.equal(f.db.raw.prepare('SELECT assigned_to FROM cleaning_jobs WHERE id=?').get(job.id).assigned_to,'cleaner');
  await assert.rejects(f.cleaner.jobAction(job.id,{action:'start'}),/не раньше чем за час/);
  await f.owner.bookingAction(f.booking,{action:'cancel'});f.db.raw.prepare('UPDATE bookings SET start=?,end=?,occupied_until=? WHERE id=?').run(now()-600,now()+15,now()+5415,booking.id);f.db.raw.prepare('UPDATE cleaning_jobs SET start=?,end=? WHERE id=?').run(now()+15,now()+5415,job.id);await f.owner.bookingAction(booking.id,{action:'checkout'});await f.cleaner.jobAction(job.id,{action:'start'});await f.cleaner.jobAction(job.id,{action:'submit',report:'Изолированный отчёт: все зоны проверены.',checklist:[true,true,true,true]});await f.owner.jobAction(job.id,{action:'approve'});const finished=f.db.raw.prepare('SELECT status,settled_at FROM cleaning_jobs WHERE id=?').get(job.id);assert.equal(finished.status,'completed');assert.equal(finished.settled_at,null);
 }finally{f.db.close();}
});
test('a cancellation racing booking never reports success for an already claimed reservation',async()=>{
 const f=await enabled();try{const r=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'cancel-race',consent:true}),offerId=r.offers[0].id;await matchingAction(f.owner,'owner','respond',{offerId,decision:'accept',ready:true});const results=await Promise.allSettled([matchingAction(f.guest,'guest','book',{...input(),billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:r.id,offerId,acceptTerms:true}),matchingAction(f.guest,'guest','cancel',{id:r.id})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);const count=f.db.raw.prepare("SELECT COUNT(*) n FROM bookings WHERE request_key LIKE 'match:%'").get().n;assert.equal(count,results[0].status==='fulfilled'?1:0);}finally{f.db.close();}
});

// The guest's form leaves the budget empty by default and sends the largest amount the server accepts.
test('a request without a budget passes with the value the form sends and still checks dates and guests', async () => {
  const { NO_BUDGET } = await load('map-search-request');
  assert.equal(matchingInput({ ...input(), maxPrice: NO_BUDGET }).maxPrice, NO_BUDGET);
  assert.throws(() => matchingInput({ ...input(), maxPrice: String(Number(NO_BUDGET) + 1) }));
  const f = await fixture();
  try {
    const open = await previewMatches(f.guest, { ...input(), maxPrice: NO_BUDGET });
    assert.equal(open.properties.length, 1);
    assert.equal(open.properties[0].estimate.amount, 10000);
    assert.equal(open.filters.maxPrice, NO_BUDGET);
    assert.equal((await previewMatches(f.guest, { ...input(), maxPrice: NO_BUDGET, guests: '9' })).properties.length, 0);
  } finally {
    f.db.close();
  }
});

// The reasons are read by people: a distance is written the Russian way and names what the guest chose.
test('the distance in the reasons has a decimal comma and names the chosen place', () => {
  const near = { longitude: 76.95, latitude: 52.28, radius: 5000 };
  const flat = {
    id: 'a', district: 'Центр', details: { amenities: [] }, estimate: { amount: 9000 },
    display_status: { code: 'ready' }, location: { longitude: 76.96, latitude: 52.28 },
  };
  const filters = { maxPrice: '11000', district: '', features: [], priority: 'balanced', near };
  const [match] = rankMatches([flat], filters);
  assert.deepEqual(match.match.reasons, ['Примерно 0,7 км от выбранного места', 'В пределах бюджета', 'Готовность проверена']);
  // Next to the point itself the smallest distance shown is 0,1 km.
  const [next] = rankMatches([{ ...flat, location: { longitude: 76.95, latitude: 52.28 } }], filters);
  assert.equal(next.match.reasons[0], 'Примерно 0,1 км от выбранного места');
  // Without a chosen place no distance is claimed.
  assert.deepEqual(rankMatches([flat], { ...filters, near: null })[0].match.reasons, ['В пределах бюджета', 'Готовность проверена']);
});

test('a flat under autopilot is lifted a little in the balanced choice and says it answers at once',async()=>{
 const {rankMatches}=await load('smart-matching');
 const flat=(id,amount,instant)=>({id,district:'Центр',estimate:{amount},display_status:{code:'ready'},details:{amenities:[]},instant});
 const filters={maxPrice:'10000',district:'',features:[],priority:'balanced',near:null};
 const ranked=rankMatches([flat('cheap',8000,false),flat('ai',8500,true)],filters);
 assert.equal(ranked[0].id,'ai');assert.ok(ranked[0].match.reasons.includes('Отвечает и подтверждает сразу'));
 assert.equal(rankMatches([flat('cheap',8000,false),flat('ai',8500,true)],{...filters,priority:'cheaper'})[0].id,'cheap','«Дешевле» stays about price');
});
test('the balanced choice weighs reviews and answer speed and names the best flat',async()=>{
 const {rankMatches,ratingFit,responseFit,responseText}=await load('smart-matching');
 const flat=(id,amount,over={})=>({id,district:'Центр',estimate:{amount},display_status:{code:'ready'},details:{amenities:[]},...over});
 const filters={maxPrice:'10000',district:'',features:[],priority:'balanced',near:null};
 assert.ok(ratingFit({average:4.9,count:20})>ratingFit(null),'many good reviews beat none');
 assert.ok(ratingFit({average:5,count:1})<ratingFit({average:4.8,count:30}),'one review says less than thirty');
 assert.ok(ratingFit({average:2,count:10})<ratingFit(null),'poor reviews fall below a new flat');
 assert.deepEqual([responseFit(300),responseFit(7200),responseFit(86400),responseFit(null),responseFit(null,true)],[1,.5,.2,.5,1]);
 assert.equal(responseText(600),'Отвечает в среднем за 10 минут');assert.equal(responseText(7200),'Отвечает в среднем за 2 часа');
 // A little cheaper but slow and poorly rated loses to a well rated flat whose owner answers in minutes.
 const ranked=rankMatches([flat('cheap',8500,{rating:{average:3.1,count:8},response:6*3600}),flat('good',9000,{rating:{average:4.8,count:12},response:600})],filters);
 assert.deepEqual(ranked.map(p=>p.id),['good','cheap']);assert.equal(ranked[0].match.best,true);assert.equal(ranked[1].match.best,undefined);
 assert.ok(ranked[0].match.reasons.includes('Оценка 4,8 из 5 · 12 отзывов'));assert.ok(ranked[0].match.reasons.includes('Отвечает в среднем за 10 минут'));
 assert.ok(ranked[0].match.chance>ranked[1].match.chance&&ranked[0].match.chance<=100);
 // «Дешевле» still sorts by price; the cheaper flat is first but is not called the best choice.
 const cheaper=rankMatches([flat('cheap',8500,{rating:{average:3.1,count:8},response:6*3600}),flat('good',9000,{rating:{average:4.8,count:12},response:600})],{...filters,priority:'cheaper'});
 assert.equal(cheaper[0].id,'cheap');assert.equal(cheaper[0].match.best,undefined);
 assert.equal(rankMatches([flat('only',9000)],filters)[0].match.best,undefined,'one flat is not a choice');
});
test('answer speed is the median time from request to the owner’s answer over 90 days',async()=>{
 const {responseTimes}=await load('smart-matching');
 const f=await fixture();try{
  f.db.raw.prepare('DELETE FROM audit_events').run();f.db.raw.prepare('DELETE FROM matching_offers').run();
  const t=now(),add=(id,created,answered,action)=>{f.db.raw.prepare("INSERT INTO bookings(id,property_id,guest_id,start,end,occupied_until,guests,amount,status,expires_at,payment_status,request_key,created_at) VALUES (?,?,'guest',?,?,?,1,10000,'completed',?,'paid',?,?)").run(id,f.property,t+86400,t+2*86400,t+2*86400,t,id,created);f.db.raw.prepare('INSERT INTO audit_events(id,actor_id,entity_id,action,created_at) VALUES (?,?,?,?,?)').run('a'+id,'owner',id,action,answered);};
  add('r1',t-5000,t-4400,'booking.confirmed');add('r2',t-9000,t-7200,JSON.stringify({action:'booking.confirmed',onBehalfOf:'owner'}));add('r3',t-20000,t-19700,'booking.rejected');
  add('old',t-100*86400,t-90*86400,'booking.confirmed');
  const times=await responseTimes(f.db,[f.property],t);assert.equal(times.get(f.property),600,'300, 600 and 1800 seconds: the median is ten minutes');
  assert.equal((await responseTimes(f.db,['missing'],t)).size,0);
 }finally{f.db.close();}
});
test('home type and rooms narrow the match; an empty answer says why and what would fit',async()=>{
 assert.throws(()=>matchingInput({...input(),kinds:['castle']}));assert.throws(()=>matchingInput({...input(),rooms:'two'}));
 assert.deepEqual(matchingInput(input()).kinds,[]);assert.equal(matchingInput(input()).rooms,'');
 const f=await fixture();try{
  assert.equal((await previewMatches(f.guest,{...input(),rooms:'1'})).properties.length,1);
  assert.equal((await previewMatches(f.guest,{...input(),rooms:'1+'})).properties.length,1);
  const rooms=await previewMatches(f.guest,{...input(),rooms:'2'});assert.equal(rooms.properties.length,0);assert.deepEqual(rooms.empty,{reason:'filters',blocker:'rooms',count:1});
  // The one condition that empties the answer is named: there is no hotel here, and no home that takes pets.
  assert.deepEqual((await previewMatches(f.guest,{...input(),kinds:['hotel']})).empty,{reason:'filters',blocker:'kinds',count:1});
  assert.deepEqual((await previewMatches(f.guest,{...input(),features:['pets']})).empty,{reason:'filters',blocker:'features',count:1});
  assert.throws(()=>matchingInput({...input(),features:['dragons']}));
  // Every wish of the form at once is a valid request.
  assert.equal(matchingInput({...input(),features:['parking','wifi','kitchen','workspace','pets','aircon','washer','tv','balcony','elevator','crib','hairdryer','iron']}).features.length,13);
  assert.deepEqual((await previewMatches(f.guest,{...input(),guests:'5'})).empty,{reason:'guests',maxGuests:2});
  assert.deepEqual((await previewMatches(f.guest,{...input(),maxPrice:'5000'})).empty,{reason:'budget',cheapest:10000,count:1});
  assert.deepEqual((await previewMatches(f.guest,{...input(),city:'Астана'})).empty,{reason:'city'});
  // Found ones carry no explanation, and a request already sent to owners never computes one.
  assert.equal((await previewMatches(f.guest,input())).empty,undefined);assert.equal((await previewMatches(f.guest,{...input(),guests:'5'},false)).empty,undefined);
 }finally{f.db.close();}
});
test('all taken: the empty answer names the nearest free stay of the same length',async()=>{
 const f=await fixture();try{
  await f.guest.createBooking({propertyId:f.property,start:input().start,end:input().end,guests:2,billingMode:'daily',requestKey:'busy',acceptTerms:true});
  const busy=await previewMatches(f.other,input());assert.equal(busy.properties.length,0);assert.equal(busy.empty.reason,'busy');
  assert.ok(Date.parse(busy.empty.next.start)>Date.parse(input().start));assert.equal(Date.parse(busy.empty.next.end)-Date.parse(busy.empty.next.start),Date.parse(input().end)-Date.parse(input().start));assert.equal(busy.empty.next.count,1);
  // Another day is offered only for a home that also passes the rest of the request.
  const busyHostel=await previewMatches(f.other,{...input(),kinds:['hostel']});assert.equal(busyHostel.empty.reason,'busy');assert.equal(busyHostel.empty.next,undefined);
 }finally{f.db.close();}
});
test('«Сейчас»: only homes ready now that confirm at once, the nearest first, with the time by car',()=>{
 assert.equal(matchingInput({...input(),now:true}).now,true);assert.equal(matchingInput(input()).now,false);assert.equal(matchingInput({...input(),mode:'night'}).mode,'night');
 const f={...matchingInput({...input(),near:{longitude:77,latitude:52,radius:15000},priority:'closer'}),now:true};
 const home=(id,lon,code,instant)=>({id,district:'Центр',estimate:{amount:9000},location:{longitude:lon,latitude:52},details:{amenities:[]},display_status:{code},instant});
 const found=rankMatches([home('far',77.05,'ready',true),home('near',77.01,'ready',true),home('cleaning',77,'cleaning',true),home('asks',77,'ready',false)],f);
 assert.deepEqual(found.map(p=>p.id),['near','far']);
 assert.match(found[0].match.reasons[0],/^Около \d+ минут на машине$/);
 assert.equal(driveMinutes(500),3);assert.equal(driveMinutes(5000),13);
});
test('«Сейчас» with nothing ready says how many would fit after the owner answers',async()=>{
 const f=await fixture();try{
  const soon=await previewMatches(f.guest,{...input(),now:true});
  assert.equal(soon.properties.length,0);assert.deepEqual(soon.empty,{reason:'now',count:1});
 }finally{f.db.close();}
});
test('«Забронировать» on a home that needs its owner: that home is asked in the first wave, the next best with it',async()=>{
 const f=await enabled();try{
  const ids=[];
  for(let i=0;i<4;i++){const p=await f.owner.createProperty({title:'Additional '+i,city:'Павлодар',district:'Центр',address:'PRIVATE ADDRESS '+i,description:'QA',price:10000,rooms:1,capacity:2,cleaningMinutes:90});await f.owner.savePolicy(p.id,{...f.policy,expectedVersion:0});await matchingAction(f.owner,'owner','preference',{propertyId:p.id,enabled:true});ids.push(p.id);}
  // Without a preference the last home of the ranking is not in the first three.
  const order=(await previewMatches(f.guest,input())).properties.map(p=>p.id),last=order[order.length-1];
  const plain=await matchingAction(f.guest,'guest','begin',{...input(),requestKey:'plain',consent:true});
  assert.ok(!plain.pendingProperties.some(p=>p.id===last));await matchingAction(f.guest,'guest','cancel',{id:plain.id});
  const r=await matchingAction(f.guest,'guest','begin',{...input(),prefer:last,requestKey:'prefer',consent:true});
  assert.equal(r.sent,3);assert.ok(r.pendingProperties.some(p=>p.id===last));assert.equal(r.filters.prefer,last);
  // A preference that is not a plain id is dropped, never stored.
  assert.equal(matchingInput({...input(),prefer:{id:last}}).prefer,undefined);assert.equal(matchingInput({...input(),prefer:"x' OR 1=1"}).prefer,undefined);
 }finally{f.db.close();}
});
test('an owner who accepted a quick request inside the preparation time keeps the offer, and the guest can book it',async()=>{
 const soonIn=()=>({...input(),start:iso(base+6*3600),end:iso(base+6*3600+86400)});
 const f=await enabled();try{
  const request=await matchingAction(f.guest,'guest','begin',{...soonIn(),requestKey:'prep-flow',consent:true}),offerId=request.offers[0].id;
  // The place now needs more time to get ready than is left before the guests.
  f.db.raw.prepare('UPDATE property_policies SET prep_minutes=720 WHERE property_id=?').run(f.property);
  await assert.rejects(f.guest.bookingQuote({...soonIn(),propertyId:f.property,billingMode:'daily'}),/готовят/);
  await matchingAction(f.owner,'owner','respond',{offerId,decision:'accept',ready:true});
  const ready=await matchingState(f.guest,request.id);assert.equal(ready.status,'ready');assert.equal(ready.properties[0]?.ownerConfirmed,true);
  const booked=await matchingAction(f.guest,'guest','book',{...soonIn(),billingMode:'daily',expectedAmount:10000,expectedPolicyVersion:1,id:request.id,offerId,acceptTerms:true});assert.ok(booked.id);
  // Without the owner's word the same start is still refused.
  await assert.rejects(f.guest.createBooking({...soonIn(),propertyId:f.property,billingMode:'daily',requestKey:'direct',acceptTerms:true}));
 }finally{f.db.close();}
});
