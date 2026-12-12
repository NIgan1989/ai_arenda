// Queue of 2026-12-12: changing and extending a stay (guest audit Q-262…Q-269), the AI administrator's rules for fraud
// and for a person asking for a human (Q-233, Q-270), the admin search past D1's LIKE limit (Q-251) and a second
// request for a check that must not undo an approval (Q-259).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,load,now,iso} from './helpers/platform.mjs';
const {assistantReply}=await load('domain');
const {changeAsk,changeAnswered,changeFacts,lengthDelta,moneyDelta,isExtension}=await load('change-words');
const {approvalCards}=await load('approvals');
const {activity}=await load('activity');
const {guestPin}=await load('guest-trips');
const {ownerWaiting}=await load('now-card');
const {bookingThread}=await load('process-threads');
const notes=(f,user,like)=>f.db.raw.prepare('SELECT body FROM notifications WHERE user_id=? AND dedupe LIKE ?').all(user,like).map(n=>n.body);

async function propose(f,hours,key){
 const start=f.db.raw.prepare('SELECT start FROM bookings WHERE id=?').get(f.booking).start;
 const body={start:iso(start),end:iso(start+hours*3600),billingMode:'hourly'};
 const q=await f.guest.bookingChangeQuote(f.booking,'guest',body);
 return f.guest.proposeBookingChange(f.booking,'guest',{...body,requestKey:key,expectedAmount:q.amount,baseVersion:q.baseVersion,policyVersion:q.policyVersion,acceptTerms:true,reason:'Планы изменились'});
}

test('Q-233: a demand to prepay to another card is answered «Не переводите»',()=>{
 const r=assistantReply('Владелец в чате просит перевести предоплату на другой Kaspi, иначе снимет бронь. Что делать?','guest',true);
 assert.match(r.text,/^Не переводите/);assert.match(r.text,/Есть проблема/);assert.equal(r.action,'bookings');
 assert.match(assistantReply('Владелец просит оплатить на другой Kaspi','guest',true).text,/^Не переводите/);
 assert.match(assistantReply('Нужен живой человек','guest',true).text,/администратору сервиса/);
 // An ordinary question about a payment keeps its answer.
 assert.match(assistantReply('Я перевёл оплату, где чек?','guest',true).text,/отмечается владельцем/);
});

test('Q-270: a person asking for a human or about a silent owner gets the way to the administrator',()=>{
 assert.match(assistantReply('Соедините с живым человеком, оператором поддержки','guest',true).text,/администратору сервиса/);
 const silent=assistantReply('Владелец не отвечает в чате уже час, заезд завтра. Что делать?','guest',true);
 assert.match(silent.text,/Позвонить/);assert.match(silent.text,/Есть проблема/);
 assert.doesNotMatch(silent.text,/Могу подобрать жильё/);
});

test('Q-262…Q-268: the words of a change say the place, the difference and the deadline',()=>{
 const b={start:1765600000,end:1765607200,amount:3500,title:'Студия №1'},c={start:1765600000,end:1765610800,amount:5250,expires_at:1765590000};
 assert.equal(isExtension(b,c),true);assert.equal(lengthDelta(b,c),'+1 ч');assert.equal(moneyDelta(b,c),'+1 750 ₸');
 assert.match(changeAsk(b,c,'guest'),/^Гость просит продлить «Студия №1» до \d\d:\d\d, \+1 750 ₸\. Ответьте до \d\d:\d\d\.$/);
 assert.match(changeAnswered(b,c,'owner',true),/^Владелец согласился: «Студия №1» до \d\d:\d\d, доплата 1 750 ₸\.$/);
 assert.match(changeAnswered(b,c,'owner',false),/^Владелец отказал в продлении «Студия №1»\. Выезд в \d\d:\d\d\.$/);
 const facts=Object.fromEntries(changeFacts({...b,paid:0},c));
 assert.ok(facts['Было']&&facts['Стало'].endsWith('(+1 ч)'));assert.equal(facts['Стоимость'],'5 250 ₸ (+1 750 ₸)');assert.equal(facts['Оплачено'],undefined);
 for(const text of [changeAsk(b,c,'guest'),changeAnswered(b,c,'owner',true)])assert.doesNotMatch(text,/→|можно/);
});

test('Q-262, Q-265: the owner gets one notice with the place and the request waits in his feed; the decider is not told',async()=>{
 const f=await fixture();try{
  const r=await propose(f,3,'longer');
  const asked=notes(f,'owner','%change:%');assert.equal(asked.length,1);assert.match(asked[0],/^Гость (просит продлить|предлагает изменить) «/);assert.match(asked[0],/Ответьте до/);
  const dedupe=f.db.raw.prepare("SELECT dedupe FROM notifications WHERE user_id='owner' AND dedupe LIKE '%change:%'").get().dedupe;
  assert.ok(dedupe.includes(f.booking),'the booking id holds back the AI reminder about the same request');
  const state=await f.owner.state();
  assert.equal(ownerWaiting(state,'owner',now()),1);
  const card=approvalCards(state,'owner','owner',now()).find(c=>c.id==='change:'+r.id);
  assert.ok(card?.canDecide);assert.ok(card.facts.some(([k])=>k==='Было'));assert.ok(card.facts.some(([k])=>k==='Стало'));
  await f.owner.decideBookingChange(f.booking,r.id,'owner',{action:'accept'});
  assert.equal(notes(f,'guest','%change-accepted:%').length,1);assert.match(notes(f,'guest','%change-accepted:%')[0],/^Владелец согласился: «/);
  assert.equal(notes(f,'owner','%change-accepted:%').filter(n=>/Календарь обновлён по согласованному/.test(n)).length,0);
 }finally{f.db.close();}
});

test('Q-264: past the end with an extension asked, the timer waits for the answer instead of «Просрочено»',()=>{
 const t=1765610000,b={status:'confirmed',start:t-7200,end:t-300,terms:{actual_checkin:t-7000},changes:[{status:'pending',end:t+3300,expires_at:t+600}]};
 const a=activity('booking',b,t);assert.equal(a.phase,'running');assert.equal(a.label,'Ждём ответ о продлении');
 assert.equal(activity('booking',{...b,changes:[]},t).phase,'overdue');
});

test('Q-263, Q-269: inside, an unpaid extension keeps «Вы здесь до», and past the end the pin says so',()=>{
 const t=1765610000,inside={status:'confirmed',start:t-7200,end:t+3600,amount:5250,payment_status:'unpaid',terms:{actual_checkin:t-7000,paid_amount:3500}};
 assert.match(guestPin(inside,t).label,/^Вы здесь до/);
 assert.equal(guestPin({...inside,end:t-60},t).label,'Время выезда прошло');
 const thread=bookingThread({...inside,id:'b',title:'Студия',status:'confirmed'},{ownProperties:[]},t);
 assert.notEqual(thread.steps[thread.current].key,'pay','the stay does not go back to «Оплата»');
 const told=bookingThread({...inside,id:'b',title:'Студия',status:'confirmed',terms:{...inside.terms,payment_reported_at:t-60,payment_reported_amount:1750}},{ownProperties:[]},t);
 assert.equal(told.yours,true,'a reported extra payment waits for the owner');
});

test('Q-251: a long Cyrillic search in the admin lists does not hit D1\'s LIKE limit',async()=>{
 const f=await fixture();try{
  const long='ТЕСТ · Павлодар · Владелец 1 очень длинное имя участника';
  const r=await f.owner.listUsers(true,{search:long});assert.equal(r.total,0);
  assert.equal((await f.owner.listUsers(true,{search:'%'})).users.length,0,'a percent sign is a letter, not a pattern');
 }finally{f.db.close();}
});

test('Q-259: a second request for a check keeps a valid approval',async()=>{
 const {requestParticipantReview}=await load('participant-security');
 const f=await fixture();try{
  f.db.raw.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,reference,created_at,status,reviewed_at,property_revision) VALUES ('ok','owner','owner',?,'проверка',?,'approved',?,COALESCE((SELECT revision FROM review_property_bindings WHERE property_id=?),0))").run(f.property,now()-100,now()-50,f.property);
  const r=await requestParticipantReview(f.owner,'owner',{propertyId:f.property,reference:'ещё раз'});
  assert.equal(r.message,'Жильё уже проверено.');
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) n FROM participant_reviews WHERE property_id=? AND status='pending'").get(f.property).n,0);
 }finally{f.db.close();}
});
