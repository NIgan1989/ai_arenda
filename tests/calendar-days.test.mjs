import {test} from 'node:test';import assert from 'node:assert/strict';import {load} from './helpers/platform.mjs';
const {calendarEntries,entriesOn,monthGrid,shiftMonth,sameMonth,dayStart,dayNumber,dayLine}=await load('calendar-days');
const at=iso=>Math.floor(Date.parse(iso)/1000);
// 13 November 2026 in Kazakhstan starts at 12 November 19:00 UTC.
const day13=at('2026-11-12T19:00:00Z'),DAY=86400;
test('a day is cut in Kazakhstan time',()=>{assert.equal(dayStart(at('2026-11-12T22:05:00Z')),day13);assert.equal(dayStart(at('2026-11-12T18:59:00Z')),day13-DAY);assert.equal(dayNumber(day13),13);});
test('the month grid is six weeks from a Monday and holds the whole month',()=>{const grid=monthGrid(day13);assert.equal(grid.length,42);assert.equal(dayNumber(grid[0]),26);assert.equal(new Date((grid[0]+18000)*1000).getUTCDay(),1);assert.equal(grid.filter(d=>sameMonth(d,day13)).length,30);assert.equal(dayNumber(shiftMonth(day13,1)),1);assert.ok(sameMonth(shiftMonth(day13,2),at('2027-01-10T00:00:00Z')));});
const data={user:{id:'me'},bookings:[{id:'b1',status:'confirmed',title:'Квартира',property_id:'p1',start:day13+14*3600,end:day13+2*DAY+12*3600,terms:{}},{id:'b2',status:'requested',title:'Студия',property_id:'p2',start:day13+3*3600,end:day13+5*3600},{id:'b3',status:'cancelled',title:'Нет',start:day13,end:day13+DAY}],jobs:[{id:'j1',status:'assigned',assigned_to:'me',title:'Квартира',property_id:'p1',start:day13+2*DAY+12*3600,end:day13+2*DAY+14*3600},{id:'j2',status:'open',title:'Чужая',property_id:'p9',start:day13,end:day13+3600}]};
test('each day says what happens on it',()=>{const now=day13+3600,entries=calendarEntries(data,'owner','',now),stay=entries.find(e=>e.id==='b1');
 assert.deepEqual(entriesOn(entries,day13).map(e=>e.id),['j2','b2','b1']);assert.equal(dayLine(stay,day13),'Заезд в 14:00');assert.equal(dayLine(stay,day13+DAY),'Весь день');assert.equal(dayLine(stay,day13+2*DAY),'Выезд до 12:00');
 assert.equal(dayLine(entries.find(e=>e.id==='b2'),day13),'03:00–05:00');assert.equal(dayLine(entries.find(e=>e.id==='j1'),day13+2*DAY),'12:00–14:00');assert.equal(entries.some(e=>e.id==='b3'),false);});
test('roles and the flat filter limit the entries',()=>{const now=day13;assert.equal(calendarEntries(data,'guest','',now).some(e=>e.kind==='job'),false);assert.deepEqual(calendarEntries(data,'cleaner','',now).filter(e=>e.kind==='job').map(e=>e.id),['j1']);assert.deepEqual(calendarEntries(data,'owner','p2',now).map(e=>e.id),['b2']);});
test('an unconfirmed checkout keeps the flat taken and is marked',()=>{const now=day13+4*DAY,stay=calendarEntries(data,'owner','',now).find(e=>e.id==='b1');assert.equal(stay.tone,'late');assert.equal(stay.status,'Выезд не подтверждён');assert.equal(entriesOn([stay],day13+4*DAY).length,1);assert.equal(dayLine(stay,day13+4*DAY),'Весь день');
 const done=calendarEntries({bookings:[{...data.bookings[0],status:'completed',terms:{actual_checkout:day13+2*DAY+11*3600}}]},'owner','',now)[0];assert.equal(done.tone,'done');assert.equal(entriesOn([done],day13+4*DAY).length,0);assert.equal(dayLine(done,day13+2*DAY),'Выезд до 11:00');});
test('a bath booking speaks the words of a bath, not «Выезд подтверждён» (Q-404)',()=>{
 const list=calendarEntries({user:{id:'me'},bookings:[{id:'v1',status:'completed',title:'Баня',property_id:'p9',property_type:'banya',start:day13+10*3600,end:day13+13*3600,terms:{actual_checkout:day13+13*3600}}]},'owner','',day13+DAY);
 assert.notEqual(list[0].status,'Выезд подтверждён');assert.doesNotMatch(list[0].status,/Выезд/);
});
