import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 28.12, запуск разработчика 17:13: дизайн Q-807/Q-830/Q-858/Q-859, выдача гостя Q-863…Q-866, Q-867, Q-868, Q-845, Q-846, Q-853, Q-843.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-845: a stay the owner cancelled after the payment waits for the refund on top, «Ждём возврат»',async()=>{
 const {guestMoneyWaits,guestRefundAwaited,guestTrips}=await load('guest-trips');
 const at=Math.floor(Date.now()/1000);
 const b={id:'b1',guest_id:'g',title:'Жильё',status:'cancelled',owner_cancelled:1,start:at+3600,end:at+90000,terms:{paid_amount:12500,deposit:5000,deposit_status:'owner_verified'}};
 assert.equal(guestRefundAwaited(b),true);
 assert.equal(guestMoneyWaits(b),17500);
 const trips=guestTrips({user:{id:'g'},bookings:[b]},at);
 assert.equal(trips[0].open,true);assert.match(trips[0].status,/Ждём возврат 17/);
 // Once the owner marks it, the guest checks it, as before (Q-775).
 const marked={...b,terms:{...b.terms,refunded_amount:12500,deposit_returned_amount:5000}};
 assert.equal(guestRefundAwaited(marked),false);assert.equal(guestMoneyWaits(marked),17500);
 // Codex (PR #426): the deposit returned and confirmed first, the rent still owed keeps the booking on top.
 const depositBack={...b,terms:{...b.terms,deposit_returned_amount:5000,deposit_returned_at:at,refund_confirmed_at:at}};
 assert.equal(guestRefundAwaited(depositBack),true);assert.equal(guestMoneyWaits(depositBack),12500);
 // The guest's own cancellation or an unpaid one waits for nothing new.
 assert.equal(guestMoneyWaits({...b,owner_cancelled:0,terms:{paid_amount:12500}}),0);
 assert.equal(guestMoneyWaits({...b,terms:{}}),0);
});

test('Q-843: a hall whose time ended says «Время окончания», not «Уйдите … выезда»',async()=>{
 const {guestLine}=await load('guest-line');
 const at=Math.floor(Date.now()/1000);
 const hall={id:'h',status:'confirmed',property_type:'banquet',start:at-7200,end:at-300,amount:1000,terms:{actual_checkin:at-7000,paid_amount:1000}};
 const line=guestLine(hall,at)||'';
 assert.doesNotMatch(line,/выезда|Уйдите/);
 const stay=guestLine({...hall,property_type:'apartment'},at)||'';
 assert.match(stay,/Время выезда/);
});

test('Q-863/Q-858/Q-864/Q-865: the list rows say the place\'s own stars, no budget, the price per day and whole names',()=>{
 const g=src('mobile/src/GuestResults.tsx');
 assert.doesNotMatch(g,/const rowWhy[^\n]*host\?\.score/);
 assert.match(g,/const rowWhy[^\n]*flat\.rating/);
 assert.match(g,/бюджет\|budget/);
 assert.match(g,/const perDay/);
 assert.doesNotMatch(g,/<Text numberOfLines=\{1\} style=\{\[h\.eventTitle, h\.grow\]\}>\{flat\.title\}<\/Text>\{here \?/);
});

test('Q-830/Q-859/Q-807/Q-866/Q-853/Q-846: profile steps, owner feed titles, edge photo, city plate, cleaner wait, extension',()=>{
 assert.doesNotMatch(src('mobile/src/AccountControl.tsx'),/step\.key==='city'&&step\.done/);
 assert.doesNotMatch(src('mobile/src/MainParts.tsx'),/linePlate:[^\n]*goldSoft/);
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/Ждём оплату · \{sum\}/);assert.match(map,/payDue\(b,base\)\.sum/);assert.match(map,/const waitRow=/);assert.match(map,/На приёмке: \{n\}/);
 assert.match(src('mobile/src/PropertyListing.tsx'),/photosPage:\{marginHorizontal:-16,borderRadius:0\}/);
 assert.match(src('mobile/src/SheetParts.tsx'),/capWords:\{minHeight:48,minWidth:0/);
 assert.match(src('mobile/src/BookingChanges.tsx'),/extend&&inside/);
});
