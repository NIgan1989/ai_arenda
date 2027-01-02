// Дизайн D-096…D-100 (2027-01-01, согласовано Дулатом «Делай и сливай» 2027-01-02): владелец, исполнитель, админ, гость.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('D-096: the owner «Сегодня» rows carry their own step and say the line once',()=>{
 const feed=src('mobile/src/OwnerFeed.tsx');
 assert.match(feed,/cta\?:\{label:string;run:\(\)=>void\}/);
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/cta:\{label:tr\('Ответить'\),run:\(\)=>onOpenProcess\('booking',b\.id\)\}/);
 assert.match(map,/label:tr\('Чат'\),run:\(\)=>onChat\(t\.kind,t\.id\)/);
 assert.match(map,/export function feedLine\(title:string,line\?:string\)/);
 assert.match(map,/return l\.split\(' · '\)\.slice\(1\)\.join\(' · '\);/);
 assert.match(map,/return l\.split\(' · '\)\.slice\(1\)\.join\(' · '\);/);
 assert.match(src('mobile/src/SheetParts.tsx'),/rowPillDark:\{backgroundColor:C\.ink/);
});
test('D-097: an offer held behind the cleaner\'s own next cleaning shows that cleaning as «Сейчас» first',()=>{
 const map=src('mobile/src/MapHome.tsx');
 assert.match(map,/const heldOffer=lead==='next'&&!!proposal&&!!offer&&!!coming/);
 assert.match(map,/\(lead==='offer'\|\|heldOffer\)/);
 assert.match(map,/lead==='next'&&heldRow\?<>\{heldRow\}\{kaspiRow\}/);
});
test('D-098: the job object has a lower photo, four fact cells, a task list and keys with appliances in one line',()=>{
 const o=src('mobile/src/JobObject.tsx');
 assert.match(o,/gallery:\{height:230,/);
 assert.match(o,/f\.id!=='area'/);
 assert.match(o,/\.slice\(0,4\)/);
 assert.match(o,/t\('Что сделать'\)/);
 assert.match(o,/t\('Ключи и техника'\),\[keys,\.\.\.v\.kit/);
 assert.doesNotMatch(o,/t\('Что убрать'\)/);
});
test('D-099: the admin home leads with the service state and names the problems by count',()=>{
 const h=src('mobile/src/admin/AdminHub.tsx');
 assert.match(h,/function healthCount\(n:number\)/);
 assert.match(h,/t\('Новые люди'\)/);
 assert.match(h,/t\('Всё спокойно'\)/);
});
test('D-100: the guest request shows the dates as one row and the cancel rule as a row with a shield',()=>{
 const a=src('mobile/App.tsx');
 assert.match(a,/recordSpan\(quote\.start,quote\.end\)\.replace\(' – ',' → '\)/);
 assert.match(a,/<RowIcon icon="shield"\/><View style=\{rv\.grow\}><Text style=\{rv\.cancelTitle\}>\{cancelParts\[0\]\}/);
 assert.doesNotMatch(a,/<View style=\{rv\.cancel\}>/);
});
