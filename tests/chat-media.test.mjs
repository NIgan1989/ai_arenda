import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load,now} from './helpers/platform.mjs';
const {openDiscussion,readDiscussion,sendDiscussionMessage,discussionAudio,discussionInbox,voiceInput,placeInput}=await load('process-discussions');

// The chat like a messenger (2026-11-22): a point on the map and a voice message, so people keep talking in the service.
const AUDIO='data:audio/mp4;base64,'+Buffer.from('....ftypM4A sound').toString('base64');
test('a voice message and a point on the map are checked before they are kept',()=>{
 assert.deepEqual(voiceInput({data:AUDIO,ms:4200}),{data:AUDIO,ms:4200});
 assert.throws(()=>voiceInput({data:'data:image/png;base64,AAAA',ms:4000}),/не записалось/);
 assert.throws(()=>voiceInput({data:AUDIO,ms:90000}),/до одной минуты/);
 assert.equal(placeInput({lat:52.2873321,lon:76.9674123}),'{"lat":52.287332,"lon":76.967412}');
 assert.throws(()=>placeInput({lat:0,lon:0}),/точку/);assert.throws(()=>placeInput({lat:95,lon:10}),/точку/);
});
test('in a booking chat a voice message goes at once, and a point once the booking is confirmed',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  const room=await openDiscussion(f.guest,'guest',{kind:'booking',entityId:f.booking});
  R.prepare('UPDATE bookings SET start=?,end=?+7200,occupied_until=?+14400 WHERE id=?').run(now()+3*86400,now()+3*86400,now()+3*86400,f.booking);
  let read=await readDiscussion(f.guest,'guest',room);assert.deepEqual(read.media,{place:true,voice:true});
  await sendDiscussionMessage(f.guest,'guest',{...room,voice:{data:AUDIO,ms:3000},requestKey:'v1'});
  const point=await sendDiscussionMessage(f.guest,'guest',{...room,place:{lat:52.28,lon:76.96},requestKey:'p1'});
  await assert.rejects(sendDiscussionMessage(f.guest,'guest',{...room,place:{lat:52.28,lon:76.96},voice:{data:AUDIO,ms:3000},requestKey:'p2'}),/отдельными/);
  R.prepare("UPDATE bookings SET status='requested' WHERE id=?").run(f.booking);
  await assert.rejects(sendDiscussionMessage(f.guest,'guest',{...room,place:{lat:52.28,lon:76.96},requestKey:'p3'}),/после подтверждения брони/);
  R.prepare("UPDATE bookings SET status='confirmed',start=?,end=?+7200,occupied_until=?+14400 WHERE id=?").run(now()+3600,now()+3600,now()+3600,f.booking);
  read=await readDiscussion(f.owner,'owner',room);assert.deepEqual(read.media,{place:true,voice:true});
  const voice=await sendDiscussionMessage(f.owner,'owner',{...room,voice:{data:AUDIO,ms:3000},requestKey:'v2'});
  assert.equal((await sendDiscussionMessage(f.owner,'owner',{...room,voice:{data:AUDIO,ms:3000},requestKey:'v2'})).seq,voice.seq,'a repeat of the same key is the same message');
  read=await readDiscussion(f.guest,'guest',room);
  const p=read.messages.find(m=>m.seq===point.seq),v=read.messages.find(m=>m.seq===voice.seq);
  assert.deepEqual(p.place,{lat:52.28,lon:76.96});assert.equal(p.body,'Точка на карте');
  assert.equal(v.voice,1);assert.equal(v.audio_ms,3000);assert.equal(v.body,'Голосовое сообщение');assert.equal(v.audio_data,undefined,'the list does not carry the recording');
  assert.equal((await discussionAudio(f.guest,'guest',{...room,seq:voice.seq})).data,AUDIO);
  await assert.rejects(discussionAudio(f.other,'owner',{...room,seq:voice.seq}));
  assert.equal((await discussionInbox(f.guest,'guest')).rooms.find(r=>r.id===room.roomId).latest.voice,1);
 }finally{f.db.close();}
});
test('hiding a voice message or a point keeps a copy, and restoring brings it back',async()=>{
 const {safetyAction,safetyState}=await load('account-safety');
 const f=await fixture();try{
  const room=await openDiscussion(f.guest,'guest',{kind:'booking',entityId:f.booking});
  const voice=await sendDiscussionMessage(f.owner,'owner',{...room,voice:{data:AUDIO,ms:3000},requestKey:'v'});
  await safetyAction(f.guest,'guest','report',{...room,kind:'message',targetId:String(voice.seq),reason:'Review'});
  const report=(await safetyState(f.owner,'owner',true)).queue[0],body={reportId:report.id,reason:'Review',decision:'hide',expectedVersion:0};
  await safetyAction(f.owner,'owner','moderate',body,true);
  assert.equal((await readDiscussion(f.guest,'guest',room)).messages.find(m=>m.seq===voice.seq).voice,0);
  await assert.rejects(discussionAudio(f.guest,'guest',{...room,seq:voice.seq}));
  await safetyAction(f.owner,'owner','moderate',{...body,decision:'restore',expectedVersion:1},true);
  assert.equal((await discussionAudio(f.guest,'guest',{...room,seq:voice.seq})).data,AUDIO);
 }finally{f.db.close();}
});
// Another place of the owner in the chat (2026-12-02): the guest did not like this one, the owner shows a second one.
test('the owner sends one of their own published places to the guest as a card, nothing else can be sent',async()=>{
 const f=await fixture(),R=f.db.raw;try{
  const room=await openDiscussion(f.guest,'guest',{kind:'booking',entityId:f.booking});
  const second=(await f.owner.createProperty({title:'Second flat',city:'Павлодар',district:'Усолка',address:'PRIVATE SECOND',description:'Test',price:12000,rooms:2,capacity:3,cleaningMinutes:90})).id;
  R.prepare("INSERT INTO property_details(property_id,details,photos,revision,updated_at) VALUES (?,?,?,'r1',1) ON CONFLICT(property_id) DO UPDATE SET photos=excluded.photos").run(second,'{"type":"apartment"}','["photo-1","photo-2"]');
  R.prepare('UPDATE properties SET published=1 WHERE id IN (?,?)').run(second,f.property);
  const offer=await readDiscussion(f.owner,'owner',room);
  assert.deepEqual(offer.listings.map(l=>l.id).sort(),[f.property,second].sort());
  assert.equal((await readDiscussion(f.guest,'guest',room)).listings.length,0,'the guest has nothing to send');
  const sent=await sendDiscussionMessage(f.owner,'owner',{...room,listing:second,requestKey:'l1'});
  assert.equal((await sendDiscussionMessage(f.owner,'owner',{...room,listing:second,requestKey:'l1'})).seq,sent.seq,'a repeat is the same message');
  await assert.rejects(sendDiscussionMessage(f.guest,'guest',{...room,listing:second,requestKey:'l2'}),/только гостю/);
  await assert.rejects(sendDiscussionMessage(f.owner,'owner',{...room,listing:second,place:{lat:52.28,lon:76.96},requestKey:'l3'}),/отдельными/);
  const foreign=(await f.other.createProperty({title:'Not mine',city:'Павлодар',district:'Центр',address:'X',description:'Test',price:9000,rooms:1,capacity:2,cleaningMinutes:90})).id;R.prepare('UPDATE properties SET published=1 WHERE id=?').run(foreign);
  await assert.rejects(sendDiscussionMessage(f.owner,'owner',{...room,listing:foreign,requestKey:'l4'}),/своё опубликованное/);
  let m=(await readDiscussion(f.guest,'guest',room)).messages.find(x=>x.seq===sent.seq);
  assert.deepEqual(m.listing,{id:second,title:'Second flat',city:'Павлодар',district:'Усолка',type:'apartment',price:12000,hourly:0,photo:'photo-1'});
  assert.equal(m.body,'Second flat');assert.ok(!JSON.stringify(m).includes('PRIVATE'),'no address in the card');
  R.prepare('UPDATE properties SET published=0 WHERE id=?').run(second);
  m=(await readDiscussion(f.guest,'guest',room)).messages.find(x=>x.seq===sent.seq);assert.deepEqual(m.listing,{id:second,gone:true});
  await assert.rejects(sendDiscussionMessage(f.owner,'owner',{...room,listing:second,requestKey:'l5'}),/своё опубликованное/);
  // Hidden after a report (Codex, PR #347): the card goes with the message and comes back on «restore».
  R.prepare('UPDATE properties SET published=1 WHERE id=?').run(second);
  const {safetyAction,safetyState}=await load('account-safety');
  await safetyAction(f.guest,'guest','report',{...room,kind:'message',targetId:String(sent.seq),reason:'Review'});
  const report=(await safetyState(f.owner,'owner',true)).queue[0],body={reportId:report.id,reason:'Review',decision:'hide',expectedVersion:0};
  await safetyAction(f.owner,'owner','moderate',body,true);
  m=(await readDiscussion(f.guest,'guest',room)).messages.find(x=>x.seq===sent.seq);assert.equal(m.listing,undefined);assert.match(m.body,/скрыто/);
  await safetyAction(f.owner,'owner','moderate',{...body,decision:'restore',expectedVersion:1},true);
  assert.equal((await readDiscussion(f.guest,'guest',room)).messages.find(x=>x.seq===sent.seq).listing.id,second);
 }finally{f.db.close();}
});
