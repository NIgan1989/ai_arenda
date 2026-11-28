import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
const {propertyTypes}=await load('listings');

// Test places of every kind (2026-11-28): every type has four photos, and the places of the kinds Pavlodar had none of
// are written with fixed ids, unpublished until the platform's approval is in.
test('every type of place has four openly licensed photos',()=>{
 const kinds=JSON.parse(readFileSync('scripts/demo-photos/photos.json','utf8')).kinds;
 for(const type of Object.keys(propertyTypes)){
  assert.ok((kinds[type]||[]).length>=4,type);
  for(const p of kinds[type]){assert.match(p.license,/^(CC0|Public domain|CC BY(-SA)? \d)/i,p.title);assert.doesNotMatch(p.license,/NC|ND/);assert.ok(p.url&&p.page&&p.creator,p.title);}
 }
});
test('the test places cover the kinds of «Досуг», «Спорт», «Авто» and the resort, written unpublished: the seed shows only the places it has just written',()=>{
 const sql=readFileSync('scripts/demo-venues/demo-venues.sql','utf8'),lines=sql.split('\n');
 const types=new Set([...sql.matchAll(/"type":"(\w+)"/g)].map(m=>m[1]));
 for(const t of ['resort','loft','photostudio','meeting','karaoke_room','playroom','gazebo','quest','field','court','sporthall','billiard','gameclub','carwash','tires','carservice','detailing'])assert.ok(types.has(t),t);
 for(const l of lines.filter(l=>l.startsWith('INSERT OR IGNORE INTO properties(')))assert.match(l,/^INSERT OR IGNORE INTO properties\(id,.*VALUES \('a10e0000-0000-4000-8001-0000210\d{5}'/);
 assert.ok(lines.filter(l=>l.startsWith('INSERT OR IGNORE INTO properties(')).every(l=>/,0,\d+,NULL,1,/.test(l)),'written unpublished');
 assert.doesNotMatch(sql,/^UPDATE/m);
 // No random id is left: a second run writes over the same rows instead of adding new ones.
 assert.doesNotMatch(sql,/(?<![\w-])(?!a10e0000-0000-4000-80)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
 assert.match(sql,/"type":"karaoke_room"/);
});
