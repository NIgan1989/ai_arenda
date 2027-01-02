// Дизайн D-101…D-103 (2027-01-02, согласовано Дулатом «Делай», «И сливай»): постоянный исполнитель, форма объекта, отчёт уборки.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('D-101: the regular cleaner screen has its whole title, gains as rows, +7 and an invite link',()=>{
 const r=src('mobile/src/RegularCleaner.tsx');
 assert.match(r,/<EditSheet title=\{t\('Постоянный исполнитель'\)\}/);
 assert.match(r,/t\('Закрепите своего исполнителя'\)/);
 assert.match(r,/<Text style=\{f\.prefix\}>\+7<\/Text>/);
 assert.match(r,/phone:'\+7'\+phoneDigits\(phone\)/);
 assert.match(r,/t\('Его нет в AiQonaq\?'\)/);
 assert.match(r,/Share\.share\(/);
 // Without «⋯» the sides of the sheet's head are narrow, so the long title fits.
 assert.match(src('mobile/src/EditSheet.tsx'),/sideOne:\{width:H\.touch\}/);
});
test('D-102: the form of a home has named fields with ₸ inside and reaches the pinned foot',()=>{
 const f=src('mobile/src/TypeForm.tsx');
 assert.match(f,/const box=\(key:keyof ListingDraft/);
 assert.match(f,/box\('hourlyPrice',t\('Час'\)/);
 assert.match(f,/<Text style=\{f\.unit\}>\{t\('из'\)\}<\/Text>/);
 assert.doesNotMatch(f,/t\('эт\.'\)/);
 assert.match(src('mobile/src/PropertyQuick.tsx'),/formHeight=Math\.max\(320,screenHeight-250\)/);
});
test('D-103: the report with photos shows one step at a time, the swipe only on the last',()=>{
 const a=src('mobile/App.tsx');
 assert.match(a,/auto=!beforeDone\?0:left\?1:!afterDone\?2:3/);
 assert.match(a,/footer=\{paged&&view<3\?nextStep:send\}/);
 assert.match(a,/tr\('Дальше: \{what\}'/);
 assert.match(a,/rp\.hidden/);
 assert.match(src('mobile/src/JobPhotos.tsx'),/onMissing=\{onBeforeMissing\}/);
});
