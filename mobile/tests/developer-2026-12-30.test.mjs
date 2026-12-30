import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPure} from './helpers/pure.mjs';
// Очередь 30.12, 09:13: Q-019 (метка «Не готово» перед заездом), Q-120 (метка доработки).
const {ownerPin}=await loadPure('mobile/src/owner-map.ts','lib/stay-words.ts');
const now=Date.UTC(2026,11,30,5,0)/1000;// 10:00 Kazakhstan
const at=h=>Date.UTC(2026,11,30,h-5,0)/1000;
const flat=(code)=>({id:'p1',price:11000,display_status:{code}});

test('Q-019: an arrival within 6 hours to a home not marked ready makes the pin yellow',()=>{
 const stay={id:'b1',kind:'booking',propertyId:'p1',status:'confirmed',start:at(14),end:at(20),checkedIn:false};
 assert.deepEqual(ownerPin(flat('inspection'),[stay],now),{label:'Не готово · заезд 14:00',tone:'pending'});
 assert.equal(ownerPin(flat('ready'),[stay],now).label,'Заезд 14:00');
 // A cleaner on a cleaning before the arrival makes it ready by the report.
 const job={id:'j1',kind:'job',propertyId:'p1',status:'assigned',start:at(11),end:at(13)};
 assert.notEqual(ownerPin(flat('awaiting_cleaning'),[stay,job],now).label,'Не готово · заезд 14:00');
 // Further than 6 hours: still calm.
 assert.equal(ownerPin(flat('inspection'),[{...stay,start:at(18),end:at(23)}],now).label,'Заезд 18:00');
});

test('Q-120: a report returned for rework is «Доработка · до …», not «Уборка идёт»',()=>{
 const job={id:'j1',kind:'job',propertyId:'p1',status:'in_progress',start:at(9),end:at(11),startedAt:at(9),rework:true};
 assert.deepEqual(ownerPin(flat('cleaning'),[job],now),{label:'Доработка · до 11:00',tone:'active'});
 assert.equal(ownerPin(flat('cleaning'),[{...job,rework:false}],now).label,'Уборка идёт');
});
