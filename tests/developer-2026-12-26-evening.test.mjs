import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 26.12, запуск разработчика 17:13: Q-794…Q-817.
const {atCityCentre}=await load('admin-autocheck');
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-814: a pin left in the city centre is not a house; a pin a street away is',()=>{
 assert.equal(atCityCentre('Павлодар',76.95,52.287),true);
 assert.equal(atCityCentre('Павлодар',76.95,52.28),false);
 assert.equal(atCityCentre('Павлодар',null,null),false);
 assert.equal(atCityCentre('Неизвестный',76.95,52.287),false);
 const pin=src('mobile/src/AddressPin.tsx');
 assert.match(pin,/\{point:null,moved:false,saved:false\}\);\}/);
 assert.match(pin,/Передвиньте карту к своему дому/);
});

test('Q-794/795/796/797: the cleaner at the door, Kaspi in full, the hours of work, a lapsed offer',()=>{
 const map=src('mobile/src/MapHome.tsx'),offer=src('mobile/src/CleanerOffer.tsx');
 assert.match(map,/here\?tr\('Вы на месте · ждём выезда гостя'\)/);
 assert.match(map,/isNext&&!here(&&!goEarly\(j,clock\))?\?<DarkButton title=\{tr\('Поехали'\)\}/);
 // D-077/Q-860 (2026-12-28): Kaspi is one line with «Указать».
 assert.match(map,/title=\{tr\('Укажите Kaspi для оплаты'\)\} onPress=/);
 assert.match(map,/Время ответа вышло · уборку предложили другому/);
 assert.match(offer,/≈ \{v\} ч работы/);
 assert.doesNotMatch(offer,/const whenLine=[^\n]*distance/);
});

test('Q-798/800/802/806/815: empty bookings, translated call notes, Kaspi before a reminder, admin rows, the door',()=>{
 assert.match(src('mobile/App.tsx'),/\(pageTabs\.items\.length>0\|\|guestGroups\)/);
 const chats=src('mobile/src/NativeChats.tsx');
 assert.match(chats,/setNotice\(t\(call\.note\)\)/);
 assert.doesNotMatch(chats,/v:\(conversation\.call\?\.note\|\|/);
 assert.match(src('mobile/src/CleanerEarnings.tsx'),/kaspi===false&&onKaspi\?onKaspi\(\):onRemind/);
 assert.match(src('mobile/src/admin/AdminHub.tsx'),/onPress=\{open\(x\)\}/);
 assert.match(src('lib/platform-admin.ts'),/j\.property_id,p\.title/);
 assert.match(src('mobile/src/MapHome.tsx'),/onEdit\(String\(entryDoor\.flat\.id\),'checkin'\)/);
});

test('Q-805/816/817: profile text without check-in, the reasons of the risk, the fix notices closed on approval',()=>{
 const service=src('lib/service.ts');
 assert.doesNotMatch(service,/PROFILE_CONTACTS='[^']*заезда/);
 assert.match(service,/riskWhy\(risk\)/);
 assert.match(src('lib/participant-security.ts'),/'owner:review-fix:'\+id\+':'/);
});

test('Codex PR #417: the lapsed notice comes first; an unverified phone stays a reason of the risk',()=>{
 assert.match(src('mobile/src/MapHome.tsx'),/const offerCard=lapsed\?<Text/);
 assert.match(src('lib/service.ts'),/r!=='телефон подтверждён'/);
});
