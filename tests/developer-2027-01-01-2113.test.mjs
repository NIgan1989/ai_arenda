import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 01.01, запуск разработчика 21:13: Q-206/260/299/358 («Оживление»), Q-223, Q-163, Q-171, Q-164, Q-629, Q-025, Q-226.
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-206, Q-260, Q-299, Q-358: «Оживление» shows a place only after approval, sends the document once and reads a fresh version',()=>{
 const s=src('scripts/synthetic/alive.mjs');
 assert.match(s,/if\(p\.review_pending\)continue;/,'a request waiting for review is left alone');
 assert.match(s,/if\(!p\.approved\)\{[\s\S]*?COUNT\(\*\) n FROM property_right_docs WHERE property_id=\?[\s\S]*?if\(photo&&!docs\)[\s\S]*?if\(review\?\.status!=='approved'\)continue;\s*\}/,'no show before approval, the document only once');
 assert.match(s,/SELECT version FROM property_details WHERE property_id=\?/,'the show uses the version read right before it');
});

test('Q-223, Q-163: a quest, karaoke or a car wash starts with one hour, a court with two; «Досуг» with two guests',async()=>{
 const s=src('mobile/src/ai-request.ts');
 assert.match(s,/placeHours = \(category: Category\) => \(category === 'sport' \? 2 : category === 'bath' \? 3 : 1\)/);
 assert.match(s,/defaultStay\('hourly', now, placeHours\(category\)\)/);
 assert.match(s,/category === 'leisure' \? 2 : 4\)/);
 const form=src('mobile/src/StayRequest.tsx');
 assert.match(form,/title=\{bath\|\|hall\?tr\('Правила места'\):tr\('Правила дома'\)\}/);
});

test('Q-171: a cancelled booking asks for no receipt and no deposit',()=>{
 const app=src('mobile/App.tsx');
 assert.match(app,/key=\{'paid-receipts:'\+id\}[^>]*canAdd=\{!owner&&b\.status!=='cancelled'&&/);
 assert.match(app,/b\.status==='cancelled'\?tr\('не нужен · бронь отменена'\):tr\('ожидается'\)/);
});

test('Q-164: the new-place form gives a bath its own photo cells',()=>{
 assert.match(src('mobile/src/PropertyQuick.tsx'),/slots=\{photoSlots\(draft\.type\)\}/);
 assert.match(src('mobile/src/PropertyEdit.tsx'),/export const photoSlots=\(type:string\)=>roomKinds\.includes\(type\)\?SLOTS\.rooms:SLOTS\[kindCategory\(type\)/);
});

test('Q-629: a bath in a cleaning has no sleeping places, no «1 комната» and «Как пройти»',async()=>{
 const {jobPlace}=await load('job-place');
 const bath=jobPlace({rooms:1,property_details:JSON.stringify({type:'banya',beds:6,bathrooms:1})});
 assert.ok(!bath.facts.some(f=>f.id==='beds'||f.id==='rooms'));
 assert.doesNotMatch(bath.summary,/комнат/);
 const flat=jobPlace({rooms:1,property_details:JSON.stringify({type:'apartment',beds:2,bathrooms:1})});
 assert.ok(flat.facts.some(f=>f.id==='beds'));
 assert.match(src('mobile/App.tsx'),/role="cleaner" venue=\{jobAtVenue\(j\)\}/);
 assert.match(src('mobile/src/CheckinGuide.tsx'),/role==='cleaner'\?\(venue\?t\('Как пройти'\):t\('Как попасть в жильё'\)\)/);
});

test('Q-025: a saved place without a pin asks for the pin first, readiness after',()=>{
 assert.match(src('mobile/src/PropertyQuick.tsx'),/ready!=='later'&&!\(saved\.pinned===false&&onPin\)&&<View style=\{q\.readyBox\}>/);
});

test('Q-226: a price out of sense is said under «Сутки» and «Час»',()=>{
 const s=src('mobile/src/PropertyEdit.tsx');
 assert.match(s,/line=\{draft\.price<100\?t\('Укажите цену суток: от 100 ₸\.'\)/);
 assert.match(s,/line=\{hourLine\(r\.hourlyPrice,r\.minHours,draft\.price\)\}/);
 assert.match(s,/if\(hour>0&&hour<100\)/);
 assert.match(s,/hour\*least>=day/);
});
