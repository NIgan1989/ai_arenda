import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from './helpers/platform.mjs';
// Очередь 27.12, вечерний запуск разработчика: Q-331, Q-355, Q-408, Q-402, Q-385, дизайн D-061 (Q-807), D-068 (Q-831), D-069 (Q-832).
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Q-331: a home keeps its own bath, grill and yard, read from the story and searched by the guest',async()=>{
 const {categoryAmenities,amenities}=await load('listings');
 for(const id of ['sauna','grill','yard'])assert.ok(categoryAmenities.stay.includes(id)&&amenities[id],id);
 assert.ok(!categoryAmenities.bath.includes('sauna'),'a bath itself has no «баня» amenity');
 const {readListingText,emptyDraft}=await load('listing-draft');
 const {draft}=readListingText('Сдаю дом посуточно, 3 комнаты, есть баня, мангал и свой двор, ул. Ленина 5',emptyDraft('Павлодар'));
 assert.equal(draft.type,'house');
 for(const id of ['sauna','grill','yard'])assert.ok(draft.amenities.includes(id),id);
 const {guestSearchRequest}=await load('map-search-request');
 const r=guestSearchRequest('дом посуточно с мангалом и своим двором',{city:'Павлодар',mode:'daily',guests:'2'},['Павлодар'],Date.parse('2026-12-27T06:00:00Z'));
 assert.ok(r.filters.features.includes('grill')&&r.filters.features.includes('yard'),JSON.stringify(r.filters.features));
 assert.ok(!r.remarks.some(x=>/не умею искать: .*мангал/.test(x)),r.remarks.join(' | '));
 assert.match(src('mobile/src/ai-request.ts'),/\['sauna', 'Баня или сауна'\]/);
 assert.match(src('mobile/src/wish-icons.ts'),/yard: require/);
});

test('Q-355: the notice of a check names the object and opens it; a rejected ID opens the profile',async()=>{
 assert.match(src('lib/admin-autocheck.ts'),/whose\+\(whose\?'чтобы':'Чтобы'\)\+' пройти проверку, осталось: '/);
 assert.match(src('lib/participant-security.ts'),/'owner:review:'\+id\+':'\+body\.status\+\(review\.property_id\?':'\+review\.property_id:''\)/);
 const {reviewFlat}=await load('notice-feed');
 assert.equal(reviewFlat('owner:review-fix:r1:abcd1234:p1',[{id:'p1'}]),'p1');
 assert.equal(reviewFlat('owner:review:r1:approved:p1',[{id:'p1'}]),'p1');
 assert.equal(reviewFlat('owner:review:r1:approved:p2',[{id:'p1'}]),'');
 assert.equal(reviewFlat('guest:finance:e1:p1',[{id:'p1'}]),'');
 assert.match(src('mobile/App.tsx'),/const flat=reviewFlat\(n\.dedupe,data\.ownProperties\)/);
 assert.match(src('mobile/src/AccountControl.tsx'),/\(phone-ask\|identity-rejected\):/);
});

test('Q-408: the guest\'s money notice names the place and its key ends with the booking',async()=>{
 const f=src('lib/finance.ts');
 assert.match(f,/role\+':finance:'\+entryId\+\(bookingId\?':'\+bookingId:''\)/);
 assert.match(f,/'Владелец отметил, что вернул депозит '\+sum\+place\+'\. /);
 const {noticeOpen}=await load('notice-feed');
 assert.deepEqual(noticeOpen('guest:finance:e1:b1',{bookings:[{id:'b1'}]}),{kind:'booking',id:'b1'});
 const {tServerIn}=await load('i18n');
 assert.match(tServerIn('en','Владелец отметил, что вернул депозит 5 000 ₸ за «Студия №4». Проверьте поступление и нажмите в брони «Возврат получен» или «Деньги не пришли».'),/returned the deposit of 5 000 ₸ for “Студия №4”/);
});

test('Q-402: a place with its own staff gets no «Закажите уборку» signal after the guests leave',async()=>{
 const {planAdministrator}=await load('administrator');
 const t=Math.floor(Date.now()/1000),base={ownerId:'o',bookings:[],jobs:[],applications:[],issues:[]};
 const own=planAdministrator({...base,properties:[{id:'p1',title:'Баня',readiness:'awaiting_cleaning',own_staff:1}]},t);
 assert.ok(!own.some(x=>x.stage==='not-ready'||/Жильё ждёт уборки/.test(x.title)));
 const theirs=planAdministrator({...base,properties:[{id:'p1',title:'Студия',readiness:'awaiting_cleaning',own_staff:0}]},t);
 assert.ok(theirs.some(x=>/Жильё ждёт уборки/.test(x.title)));
});

test('Q-385: the cleaner\'s plate says the profile is under review and what to add',()=>{
 assert.match(src('mobile/src/MapHome.tsx'),/review==='pending'\?\(data\.profile\?\.avatar_id\?tr\('Анкета на проверке'\):tr\('Анкета на проверке: добавьте фото профиля'\)\)/);
 assert.match(src('mobile/src/MapHome.tsx'),/reviewLine\|\|\(waitingOwner\?/);
});

test('D-069 (Q-832): «Доходы» — sums over the month columns, the split in one line, the best three objects at once',()=>{
 const a=src('mobile/src/OwnerAnalytics.tsx');
 assert.match(a,/shortTenge\(t\.revenue\)/);assert.match(a,/<View style=\{st\.monthEmpty\}\/>/);
 assert.match(a,/tr\('выручка \{sum\}'/);assert.doesNotMatch(a,/ИЗ ЧЕГО СЛОЖИЛОСЬ/);
 assert.match(a,/slice\(0,open==='places'\?undefined:3\)/);assert.match(a,/tr\('Все \{n\} объектов'/);
 assert.match(a,/tr\('Совет: \{v\}',\{v:head\}\)/);
});

test('D-068 (Q-831): the object\'s rows show the whole value under the name, the readiness under the photos, «Работа» without «Настройки»',()=>{
 const e=src('mobile/src/PropertyEdit.tsx');
 assert.match(e,/onPress=\{\(\)=>go\(s\.key\)\} last=\{i===list\.length-1\} stacked\/>/);
 assert.match(e,/s\.key==='text'&&base\.description\.trim\(\)\.length>=80\?base\.description\.trim\(\)/);
 assert.match(e,/t\('Добавьте \{list\} — гости выбирают чаще'/);
 assert.doesNotMatch(e,/<RightsRow /);assert.doesNotMatch(e,/key:'cleaner' as Sub/);
 assert.match(src('mobile/src/EditSheet.tsx'),/const body=stacked\?<>/);
});

test('D-061 (Q-807): the page of a place has no frame, the facts in one line, a dark main button',()=>{
 const l=src('mobile/src/PropertyListing.tsx');
 assert.match(l,/<View style=\{bar\?l\.page:s\.card\}>/);
 assert.doesNotMatch(l,/style=\{l\.chip\}/);
 assert.match(l,/barButton:\{[^}]*backgroundColor:C\.ink/);
});
