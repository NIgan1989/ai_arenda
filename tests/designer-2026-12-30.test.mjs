// Дизайн D-087…D-091 (2026-12-30, согласовано Дулатом «Делай»): экраны гостя, владельца, исполнителя и админа.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('D-087: the guest request is a row with small «Чат», «Отменить заявку»; stars are big; «Прошлые · N»',()=>{
 const card=src('mobile/src/RecordCard.tsx');
 assert.match(card,/r\.reqPill/);
 assert.match(card,/t\('Ответ придёт до \{t\}'/);
 assert.match(src('mobile/src/GuestBookingRows.tsx'),/t\('Прошлые'\)\+' · '\+count/);
 assert.match(src('mobile/App.tsx'),/rate:tr\('Оцените проживание'\)/);
});
test('D-088: step 2 of a new place: whole step title, area and floor in one row, the missing field over «Далее»',()=>{
 const quick=src('mobile/src/PropertyQuick.tsx'),form=src('mobile/src/TypeForm.tsx');
 assert.match(quick,/t\('Размер и цены'\)/);
 assert.match(quick,/t\('Укажите: \{v\}'/);
 assert.match(form,/t\('Площадь и этаж'\)/);
 assert.match(form,/t\('обязательно'\)/);
});
test('D-089: «На линии» is a switch, the picked day a dark circle',()=>{
 const plate=src('mobile/src/OwnerPlate.tsx');
 assert.match(plate,/<Switch/);
 assert.match(plate,/o\.pickCircle,i===value&&o\.pickOn/);
});
test('D-090: the problem form opens over the report with its own field, photo cells and a swipe',()=>{
 const p=src('mobile/src/JobProblem.tsx');
 assert.match(p,/<JobPhotos[^>]*cells/);
 assert.match(p,/t\('Проведите: сообщить'\)/);
 assert.match(src('mobile/App.tsx'),/<JobProblem jobId=\{jobId\}/);
});
test('D-091: «Работа» of the admin shows the cases in groups right on the screen',()=>{
 const hub=src('mobile/src/admin/AdminHub.tsx');
 assert.match(hub,/t\('Срок прошёл · \{n\}'/);
 assert.match(hub,/t\('Ждут вас · \{n\}'/);
 assert.match(hub,/t\('Ведёт ИИ · \{n\}'/);
});
