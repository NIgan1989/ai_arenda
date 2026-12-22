import {test} from 'node:test';import assert from 'node:assert/strict';import {load} from './helpers/platform.mjs';
const {cleaningGap,cleaningStart,cleaningFits,gapError}=await load('cleaning-gap');
const now=Date.UTC(2026,11,8,11,35)/1000; // 16:35 в Павлодаре
test('Q-087: уборка между гостями начинается после выезда и кончается до заезда',()=>{
 const left=now-4*60,next=now+54*60;
 const gap=cleaningGap([
  {property_id:'p',status:'completed',start:now-86400,end:now+3600,terms:{actual_checkout:left}},
  {property_id:'p',status:'confirmed',start:next,end:next+7200,terms:{}},
  {property_id:'x',status:'confirmed',start:now+600,end:now+7200,terms:{}}],'p',now);
 assert.deepEqual(gap,{after:left,before:next});
 const at=cleaningStart(gap,now);assert.equal(at,Date.UTC(2026,11,8,12,0)/1000);
 assert.equal(cleaningFits({after:null,before:at+90*60},at,120),90);
 assert.equal(cleaningFits({after:null,before:null},at,120),120);
});
test('Q-087: отказ говорит, какая бронь занимает время и что свободно',()=>{
 const s=Date.UTC(2026,11,8,12,29)/1000;
 assert.equal(gapError(s,s+7200,s-3600),'Время занято бронью 17:29–19:29. Свободно до 17:29.');
 assert.equal(gapError(s,s+7200,s+600),'Время занято бронью 17:29–19:29. Свободно с 19:29.');
});
test('Q-397: бронь через полночь в отказе названа с датами, а не «14:00–13:30»',()=>{
 const s=Date.UTC(2026,11,14,9,0)/1000,e=Date.UTC(2026,11,15,8,30)/1000; // 14 дек. 14:00 – 15 дек. 13:30
 assert.equal(gapError(s,e,Date.UTC(2026,11,15,6,34)/1000),'Время занято бронью 14 дек. 14:00 – 15 дек. 13:30. Свободно с 15 дек. 13:30.');
});
