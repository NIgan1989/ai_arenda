import {test} from 'node:test';import assert from 'node:assert/strict';
import {load} from './helpers/platform.mjs';
// Очередь 22.12, вечерний запуск разработчика (21:13).

test('Q-157: the AI answers «уборка у меня дома» with the home cleaning form, not a search for housing',async()=>{
 const {assistantReply}=await load('domain');
 for(const role of ['guest','owner']){
  const r=assistantReply('Нужна уборка у меня дома завтра',role,true);
  assert.equal(r.action,'home-cleaning',role);
 }
 assert.notEqual(assistantReply('Найди жильё на сутки','guest',true).action,'home-cleaning');
 assert.notEqual(assistantReply('Нужна уборка после гостей в моей квартире на Ленина','cleaner',true).action,'home-cleaning');
});

test('Q-168: the owner cancels a confirmed stay, the guest hears where to find another one',async()=>{
 const {fixture}=await import('./helpers/platform.mjs');
 const f=await fixture();try{
  assert.equal(f.db.raw.prepare('SELECT status FROM bookings WHERE id=?').get(f.booking).status,'confirmed');
  await f.owner.bookingAction(f.booking,{action:'cancel',reason:'Ремонт'});
  // Q-889 (29.12): the places are said in the one notice of the cancellation, not in a second one.
  const notes=f.db.raw.prepare("SELECT body FROM notifications WHERE user_id=? AND (dedupe LIKE 'guest:cancelled-options:%' OR dedupe LIKE 'guest:cancelled:%')").all('guest').map(n=>n.body);
  assert.equal(notes.length,1);assert.match(notes[0],/Подобрать другое жильё/);
 }finally{f.db.close();}
});
