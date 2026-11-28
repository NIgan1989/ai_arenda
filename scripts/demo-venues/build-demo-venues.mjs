// Builds scripts/demo-venues/demo-venues.sql: test places in Pavlodar for every kind that had none in the live base
// (thread «Добавить тестовые места для всех типов», 2026-11-28): a holiday resort and the 16 kinds of «Досуг»,
// «Спорт», «Авто». The places are made by the service's own code (saveListing, setRoomCount) on an empty copy of the
// schema, so their rows are exactly what an owner would get; then every row they made is written out with fixed ids
// (properties a10e0000-0000-4000-8001-0000210NNNNN, other rows a10e0000-0000-4000-8008-…), owned by the test owners
// of Pavlodar (a10e0000-0000-4000-8000-0770000001NN, docs: check accounts). The live base gets them with
// INSERT OR IGNORE (scripts/demo-venues/seed-demo-venues.mjs), so a second run changes nothing; the photos come after
// from scripts/demo-photos (4 of the kind each).
// Usage: node scripts/demo-venues/build-demo-venues.mjs
import {writeFileSync} from 'node:fs';
import {TestDatabase,load,now} from '../../tests/helpers/platform.mjs';

const {RentalService}=await load('service'),{SERVICE_STARTERS}=await load('venue-services'),{setRoomCount}=await load('room-units');
const db=new TestDatabase(),R=db.raw;
const OWNER=n=>'a10e0000-0000-4000-8000-0770000001'+String(n).padStart(2,'0');
const owners=new Map();
async function owner(n){
 if(owners.has(n))return owners.get(n);
 const s=new RentalService(db,OWNER(n));
 await s.saveProfile({name:'Владелец '+n,roles:['owner'],city:'Павлодар',contact:'test',districts:'Центр',experience:'',availability:''});
 owners.set(n,s);return s;
}
// What existed before the places: none of it is written out.
const tables=R.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").all().map(t=>t.name);
for(let n=1;n<=10;n++)await owner(n);
const before=new Map(tables.map(t=>[t,new Set(R.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)))]));

// type, owner, title words, district, address, point, price an hour (a day for the resort), people, units, words
const PLACES=[
 ['resort',1,'База отдыха «Ертіс жағасы»','Затон','ул. Береговая, 21',[76.9802,52.2702],35000,10,0,'Домики на берегу Иртыша, баня, мангал и беседки, пляж и лодки летом, тишина и сосны. Заезд с 14:00, выезд до 12:00.',['wifi','parking','grill','kitchen']],
 ['loft',2,'Лофт «Кірпіш»','Центр','ул. Торайгырова, 64',[76.9563,52.2873],8000,20,0,'Кирпичные стены, большие окна, длинный стол и диван, проектор и колонка. Для дня рождения, встречи или съёмки.',['wifi','sound']],
 ['photostudio',2,'Фотостудия «Жарық»','Центр','ул. Ак. Сатпаева, 30',[76.9512,52.2839],6000,8,0,'Циклорама 6 метров, свет с софтбоксами, гримёрка и реквизит. Белый, серый и тёплый интерьерный зал.',['wifi']],
 ['meeting',3,'Конференц-зал в бизнес-центре','Центр','ул. Кутузова, 204',[76.9671,52.2848],7000,30,0,'Зал на 30 мест, экран и проектор, флипчарт, кофе-брейк по заказу. Для семинаров, тренингов и собраний.',['wifi','aircon','sound']],
 ['karaoke_room',3,'Караоке «Дауыс»','Центр','ул. Ломова, 47',[76.9637,52.2908],5000,10,3,'Три кабинки с хорошим звуком, два микрофона, большая база песен на казахском, русском и английском. Еду и напитки можно заказать.',['sound','karaoke','aircon']],
 ['playroom',4,'Детская комната «Балапан»','Усольский','ул. Чокина, 151',[76.9459,52.2526],7000,15,0,'Лабиринт, сухой бассейн, батут и стол для праздника. Аниматор по заказу. Дети до 10 лет со взрослыми.',['kidsroom']],
 ['gazebo',4,'Беседка «Ақ орда»','Затон','ул. Набережная, 9',[76.9446,52.2949],4000,12,0,'Казахская юрта на 12 человек и две беседки с мангалом, дастархан, казан и посуда. Дрова и уголь на месте.',['grill','parking']],
 ['quest',5,'Квест «Құпия бөлме»','Центр','ул. Естая, 81',[76.9585,52.2795],12000,6,0,'Квест на 60 минут для 2–6 игроков: загадки, тайники и свет. Ведущий встречает и объясняет правила.',['aircon']],
 ['field',5,'Футбольное поле «Арена»','Достык','ул. Камзина, 350',[76.9691,52.2717],15000,14,2,'Два крытых поля с искусственным газоном, раздевалки и душ, мячи и манишки. Свет и трибуна для зрителей.',['parking']],
 ['court',6,'Корт «Ракетка»','Центр','ул. Генерала Дюсенова, 2',[76.9706,52.2985],6000,4,2,'Два крытых корта с хардом, прокат ракеток и мячей, тренер по записи.',['parking']],
 ['sporthall',6,'Спортзал для команды','Усольский','ул. Ломова, 172',[76.9564,52.2579],10000,30,0,'Зал 24 на 12 метров для волейбола, баскетбола и футзала, раздевалки и душ.',['parking']],
 ['billiard',7,'Бильярд «Кий»','Центр','ул. Луначарского, 52',[76.9530,52.2771],3000,6,4,'Четыре стола для русского бильярда и пула, кии и мел, бар рядом.',['billiards','aircon']],
 ['gameclub',7,'Игровой клуб «Ойын»','Центр','ул. Толстого, 59',[76.9612,52.2821],1500,1,10,'Десять мощных ПК и две PlayStation 5, удобные кресла, наушники. Игры уже установлены.',['wifi','aircon']],
 ['carwash',8,'Автомойка «Таза көлік»','Северный','ул. Малайсары батыра, 47',[76.9734,52.3021],5000,1,3,'Три тёплых бокса, мойка кузова и салона, зона ожидания и кофе. Подъезжайте ко времени записи.',['warmbox']],
 ['tires',8,'Шиномонтаж «Дөңгелек»','Северный','ул. Академика Маргулана, 103',[76.9811,52.2963],5000,1,2,'Два поста, переобувка и балансировка, хранение шин. Сезонная запись без очереди.',['warmbox']],
 ['carservice',9,'Автосервис «Мотор»','Промышленный','ул. Строительная, 12',[76.9902,52.3087],5000,1,2,'Два подъёмника, диагностика, замена масла и развал-схождение. Мастер покажет старые детали.',['warmbox']],
 ['detailing',10,'Детейлинг «Жылтыр»','Центр','ул. Кривенко, 25',[76.9488,52.2866],8000,1,0,'Химчистка салона и полировка кузова, керамика и плёнка. Машину можно оставить на день.',['warmbox']],
];
const made=[];
for(const [type,n,title,district,address,[lon,lat],price,people,units,description,amenities] of PLACES){
 const s=await owner(n),stay=type==='resort',auto=['carwash','tires','carservice','detailing'].includes(type);
 const body={title,city:'Павлодар',district,address,description,price:stay?price:price*12,rooms:stay?4:1,capacity:people,cleaningMinutes:stay?90:auto?0:30,ownStaff:true,photos:[],published:false,expectedVersion:0,policyVersion:0,
  details:{type,area:stay?400:type==='gameclub'?120:80,beds:stay?10:1,bathrooms:stay?3:1,floor:1,floors:stay?1:2,checkinMethod:stay?'reception':'meet',amenities,pets:false,smoking:false,parties:false,...(auto?{services:SERVICE_STARTERS[type]}:{})},
  rental:stay?{dailyPrice:price,hourlyPrice:0,minHours:1,nightlyPrice:0,checkinTime:'14:00',checkoutTime:'12:00',deposit:10000,houseRules:'Тишина после 23:00. Мангал только в беседках.'}
   :{hourlyPrice:price,minHours:type==='field'||type==='sporthall'||type==='loft'?2:1,nightlyPrice:0,checkinTime:'00:00',checkoutTime:'00:00',deposit:0,houseRules:'Приходите вовремя и освобождайте место к концу брони.',includedGuests:0,extraGuestPrice:0}};
 const id=(await s.saveListing(null,body)).id;
 if(units>1)await setRoomCount(s,{propertyId:id,count:units});
 made.push({id,type,n,lon,lat,district,address});
}
// Published, ready, on the map and approved by the platform, as the other test places are.
const at=now();
for(const p of made){
 R.prepare('UPDATE properties SET published=1 WHERE id=? OR id IN (SELECT property_id FROM room_units WHERE lead_id=?)').run(p.id,p.id);
 R.prepare("UPDATE property_operations SET readiness='ready' WHERE property_id=? OR property_id IN (SELECT property_id FROM room_units WHERE lead_id=?)").run(p.id,p.id);
 R.prepare("INSERT INTO property_locations(property_id,longitude,latitude,source,address_fingerprint,version,updated_at) VALUES (?,?,?,'owner',?,1,?) ON CONFLICT(property_id) DO UPDATE SET longitude=excluded.longitude,latitude=excluded.latitude,address_fingerprint=excluded.address_fingerprint").run(p.id,p.lon,p.lat,['Павлодар',p.district,p.address].join('|'),at);
 const revision=R.prepare('SELECT revision FROM review_property_bindings WHERE property_id=?').get(p.id)?.revision||0;
 R.prepare("INSERT INTO participant_reviews(id,user_id,role,property_id,status,method,reference,reviewer_id,notes,created_at,reviewed_at,valid_until,version,property_revision,ai_verdict,ai_checks) VALUES (?,?,'owner',?,'approved','Администратор в разделе «Недвижимость»','Тестовое место для проверки приложения','ai-administrator','Объект проверен администратором.',?,?,NULL,2,?,'','[]')").run('review-'+p.id,OWNER(p.n),p.id,at,at,revision);
}

// Every new row, with its ids fixed. Logs and messages made on the way stay out.
const SKIP=new Set(['audit_events','notifications','notification_deliveries','administrator_runs','administrator_tasks','administrator_issues','ai_usage','push_outbox','assistant_messages','chat_messages','media','media_prints','rate_limits']);
const UUID=/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const ids=new Map();let place=0,other=0;
const leads=new Set(made.map(p=>p.id));
const units=R.prepare('SELECT property_id FROM room_units').all().map(r=>r.property_id);
for(const p of made){ids.set(p.id,'a10e0000-0000-4000-8001-0000210'+String(++place).padStart(5,'0'));}
for(const u of units)ids.set(u,'a10e0000-0000-4000-8001-0000210'+String(++place).padStart(5,'0'));
const fix=v=>{
 if(typeof v!=='string')return v;
 let out=v.replace(UUID,m=>{if(m.startsWith('a10e0000-0000-4000-8000-'))return m;if(!ids.has(m))ids.set(m,'a10e0000-0000-4000-8008-'+String(++other).padStart(12,'0'));return ids.get(m);});
 if(out.startsWith('review-'))out=out.replace(/^review-a10e0000-0000-4000-8001-0000(\d{8})$/,'a10e0000-0000-4000-8004-0000$1');
 return out;
};
const lit=v=>v===null||v===undefined?'NULL':typeof v==='number'||typeof v==='bigint'?String(v):"'"+String(v).replace(/'/g,"''")+"'";
// Parents before children: properties first, the rest in the order the schema made them.
const order=['properties','property_details',...tables.filter(t=>t!=='properties'&&t!=='property_details')];
const lines=['-- Test places in Pavlodar for every kind that had none (scripts/demo-venues/build-demo-venues.mjs). Written by the script: do not edit by hand.'];
let count=0;
for(const t of order){
 if(SKIP.has(t))continue;
 const seen=before.get(t);
 for(const r of R.prepare(`SELECT * FROM "${t}"`).all()){
  if(seen.has(JSON.stringify(r)))continue;
  const cols=Object.keys(r);
  // Published only once the platform's approval is in (the live base refuses a place shown before it): see the end.
  if(t==='properties')r.published=0;
  lines.push(`INSERT OR IGNORE INTO ${t}(${cols.join(',')}) VALUES (${cols.map(c=>lit(fix(r[c]))).join(',')});`);count++;
 }
}
const shown=[...ids.entries()].filter(([from])=>leads.has(from)||units.includes(from)).map(([,to])=>lit(to));
lines.push(`UPDATE properties SET published=1 WHERE id IN (${shown.join(',')}) AND published=0;`);
// The service's clock was this run's: the places are dated by the run, which is what the live base would show.
writeFileSync(new URL('./demo-venues.sql',import.meta.url),lines.join('\n')+'\n');
console.log(`${made.length} places, ${units.length} copies of alike units, ${count} rows → scripts/demo-venues/demo-venues.sql`);
console.log([...new Set(lines.slice(1).map(l=>l.split('(')[0].replace('INSERT OR IGNORE INTO ','')))].join(', '));
db.close();
