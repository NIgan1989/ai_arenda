// Дизайн D-092…D-095 (2026-12-31, согласовано Дулатом «Делай»): экраны гостя, владельца, исполнителя и админа.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('D-092: few prices give quick chips and a dot per place, amenities fold into one row',()=>{
 assert.match(src('mobile/src/form-count.ts'),/prices: prices\.length < FEW/);
 const range=src('mobile/src/PriceRange.tsx');
 assert.match(range,/p\.dot/);
 assert.match(range,/t\('любая'\)/);
 const form=src('mobile/src/GuestForm.tsx');
 assert.match(form,/const shown = fold && id === 'class';/);
 assert.match(form,/t\('и ещё \{n\}'/);
});
test('D-093: the owner calendar opens on this week and four after it',()=>{
 const cal=src('mobile/src/RentalCalendar.tsx');
 assert.match(cal,/rolling=role==='owner'&&month==null/);
 assert.match(cal,/tr\('Ближайшие 5 недель'\)/);
 assert.match(cal,/tr\('Впереди занято \{n\} из \{m\} \{days\}'/);
});
test('D-094: the cleaner sees the expected sum and the cleanings ahead, open jobs of the own city',()=>{
 const e=src('mobile/src/CleanerEarnings.tsx');
 assert.match(e,/t\('ожидается'\)/);
 assert.match(e,/t\('ВПЕРЕДИ · \{v\}'/);
 assert.match(e,/includes\(city\.trim\(\)/);
 assert.doesNotMatch(e,/warningSoft/);
 assert.match(src('mobile/src/AccountControl.tsx'),/<CleanerEarnings jobs=\{jobs\} userId=\{userId\} city=\{p\.city\}/);
});
test('D-095: «Деньги» says the costs without a minus while nothing is earned, and the costs by item',()=>{
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/t\('Дохода нет: сервис бесплатный до \{n\} участников'/);
 assert.match(hub,/t\('На что ушло'\)/);
 assert.match(src('lib/platform-admin.ts'),/launchFree:free\?\{on:free\.on,until:free\.until\}:null/);
});
