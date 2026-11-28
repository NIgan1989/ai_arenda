import {test} from 'node:test';import assert from 'node:assert/strict';
import {fixture,load} from './helpers/platform.mjs';

// «Настройки под каждый тип» (2026-11-28): a car wash added through its form was checked against the day price of
// homes («Цена 100 ₸ сильно ниже обычной в городе (обычно 10 000 ₸)») and called «Жильё не проверено». Each kind is
// priced and named by its own words, and compared only with places of its kind.
const {reviewChecks,flatChecks}=await load('admin-autocheck');
const {stayWords}=await load('stay-words');
const {startExtras,formPlan}=await load('listing-forms');
const {emptyDraft,readListingText}=await load('listing-draft');
const draft=(text)=>readListingText(text,emptyDraft('Павлодар')).draft;
const publish=(f,id)=>f.db.raw.prepare('UPDATE properties SET published=1 WHERE id=?').run(id);

test('a car wash is checked by its services among car washes, in the words of a place',async()=>{
 const f=await fixture();try{
  const wash={...draft('Автомойка на Торайгырова 10, район Центр'),ownStaff:true};
  const [card]=formPlan(wash,{...startExtras(wash),units:2},[],false).cards;
  const id=(await f.owner.saveListing(null,card.body)).id;
  const checks=await reviewChecks(f.db,{role:'owner',property_id:id});
  const price=checks.find(c=>c.key==='price');
  assert.equal(price.state,'ok');
  assert.match(price.note,/^Самая дешёвая услуга \d/);
  assert.doesNotMatch(price.note,/10 000/,'not compared with the homes of the fixture');
  const rights=checks.find(c=>c.key==='rights');
  assert.match(rights.note,/«Место не проверено»/);
  assert.ok(checks.every(c=>!/[Жж]иль/.test(c.note)),checks.map(c=>c.note).join('; '));
  // Three other car washes: now there is something to compare with, and a cheap one is a risk.
  for(const p of [3000,3500,4000]){const s={...startExtras(wash),services:[{name:'Кузов',minutes:30,price:p}]};const other=(await f.owner.saveListing(null,formPlan({...wash,title:'Мойка '+p},s,[],false).cards[0].body)).id;publish(f,other);}
  const again=(await reviewChecks(f.db,{role:'owner',property_id:id})).find(c=>c.key==='price');
  assert.match(again.note,/в пределах рынка \(обычно 3 500 ₸\)/);
  assert.match(flatChecks({kind:'carwash',description:'',title:'',photos:0,mapped:true,price:500,comparable:[3000,3500,4000],duplicateAddress:false,rejectedBefore:0,openComplaints:0}).find(c=>c.key==='price').note,/ниже обычной в городе среди мест типа «Автомойка»/);
 }finally{f.db.close();}
});

test('every kind names itself: a bath, a sauna, a hall, a field and a home',()=>{
 assert.deepEqual(['apartment','banya','sauna','banquet','field','carwash'].map(k=>stayWords(k).unchecked),
  ['Жильё не проверено','Баня не проверена','Сауна не проверена','Зал не проверен','Место не проверено','Место не проверено']);
 assert.equal(stayWords('sauna').ready,'Сауна готова');
 assert.equal(stayWords('carwash').closeIn,'Закрыть брони');
 const hall=flatChecks({kind:'banquet',description:'x'.repeat(100),title:'Зал',photos:5,mapped:true,price:8000,comparable:[8000,9000,7000],duplicateAddress:false,rejectedBefore:0,openComplaints:0,rights:0});
 assert.match(hall.find(c=>c.key==='price').note,/^Цена на гостя 8 000/);
 assert.match(hall.find(c=>c.key==='rights').note,/«Зал не проверен»/);
});
