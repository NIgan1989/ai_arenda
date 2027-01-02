// «Оживление» (решение Дулата 2026-12-10, lib/synthetic.ts): тестовые участники всех ролей живут в боевом сервисе и
// проходят те же дела, что люди, через тот же API, что и приложение. Каждый ход — следующий шаг каждого дела:
// гость ищет и бронирует, владелец отвечает, исполнитель откликается и убирает. Всё, что сервис не дал сделать,
// попадает в отчёт как отклонение: его разбирает цифровой сотрудник «Оживление» и ставит в очередь.
//
// Безопасность: участник действует, только если в базе у него profiles.synthetic=1 (проверка перед каждым ходом);
// пометка ставится сразу после регистрации, до любого другого действия. Номера +7 799… не выдаются операторам
// Казахстана, по ним не уходят SMS. Настоящих людей тестовые не видят (триггеры миграции 0121 и фильтры каталога).
import {createHmac,randomUUID} from 'node:crypto';

const DAY=86400,ZONE=5*3600,EPOCH=Date.UTC(2026,11,1)/1000-ZONE; // 1 декабря 2026, Алматы
const HELPERS=8; // Q-739: исполнителей в коротком ходе, когда есть открытые уборки в окне
const FIRST=['Айгерим','Дана','Ерлан','Нурлан','Асель','Мадина','Арман','Жанар','Санжар','Алия','Тимур','Камила','Бауыржан','Динара','Ильяс','Гульнара','Руслан','Сабина','Олжас','Елена','Сергей','Ольга','Дмитрий','Наталья','Максат','Айдана','Даурен','Карина','Азамат','Светлана'];
const LAST=['Ахметов','Садыков','Жумабаев','Ким','Исаев','Нурпеисов','Иванов','Касымов','Белов','Оспанов','Токтаров','Смагулов','Петров','Абенов','Мусин','Ли','Сериков','Беков','Кузнецов','Ержанов'];
const STREETS=['ул. Торайгырова','ул. Ак. Сатпаева','ул. Естая','ул. Кутузова','ул. Ломова','ул. 1 Мая','ул. Камзина','ул. Толстого','ул. Гагарина','ул. Луначарского','ул. Чокина','пр. Назарбаева'];
const DISTRICTS=['Центр','Усольский','Ленинский','Химгородок','Сев.-Восток','Зелёный клин'];
const KINDS=[
 {type:'studio',rooms:1,capacity:2,price:12000,hourly:2500,area:30,title:'Студия',text:'Светлая студия с новым ремонтом: двуспальная кровать, кухня-ниша, душевая кабина. Рядом остановка и магазины.'},
 {type:'apartment',rooms:1,capacity:3,price:14000,hourly:3000,area:38,title:'1-комнатная',text:'Уютная однокомнатная: диван и кровать, полностью оборудованная кухня, стиральная машина, Wi‑Fi. Тихий двор, парковка у подъезда.'},
 {type:'apartment',rooms:2,capacity:4,price:19000,hourly:3500,area:54,title:'2-комнатная',text:'Просторная двухкомнатная для семьи: две отдельные комнаты, кухня, балкон, детская кроватка по запросу. Пять минут до набережной.'},
];
const pick=(list,n)=>list[((n%list.length)+list.length)%list.length];
const pad=(v,n)=>String(v).padStart(n,'0');
/** Сколько объектов гость пробует, если жильё занято на эти сутки (Q-792). */
export const QUOTE_TRIES=6;
export const dayIndex=(at=Date.now()/1000)=>Math.floor((at-EPOCH)/DAY);
/** Номер тестового участника: +7 799 ДДД Р ННН (день с 1.12.2026, роль 1 владелец / 2 исполнитель / 3 гость, номер). */
export const phoneOf=(day,role,n)=>'+7799'+pad(day%1000,3)+{owner:1,cleaner:2,guest:3}[role]+pad(n,3);
export const passwordOf=(seed,phone)=>'Tq'+createHmac('sha256',seed).update('synthetic:'+phone).digest('base64url').slice(0,22)+'7!';
const nameOf=(day,role,n)=>{const k=day*31+n*7+{owner:0,cleaner:11,guest:23}[role],first=pick(FIRST,k),last=pick(LAST,k*3+1);
 return first+' '+(/[ая]$/.test(first)&&/(ов|ев|ин)$/.test(last)?last+'а':last);};

/** Объявление владельца № j (0…4): одно и то же при каждом ходе (вид и адрес выводятся из номера и j). */
export const OBJECTS_PER_OWNER=5;
/** Фото у объекта: столько же, сколько требует ИИ-проверка админа (lib/listing-rules.ts MIN_PHOTOS). */
export const PHOTOS_PER_OBJECT=3;
function listingFor(owner,j=0){
 const base=Number(owner.phone.slice(-6)),n=base+j*37,k=pick(KINDS,base+j);
 return {title:k.title,city:'Павлодар',district:pick(DISTRICTS,n),address:pick(STREETS,n)+', '+(10+n%140),description:k.text,price:k.price,rooms:k.rooms,capacity:k.capacity,cleaningMinutes:90,
  details:{type:k.type,area:k.area,beds:k.capacity,bathrooms:1,floor:1+n%9,floors:9,checkinMethod:'meet',amenities:['wifi','kitchen','washer']},
  rental:{hourlyPrice:k.hourly,minHours:2,nightlyPrice:Math.round(k.price*0.8),checkinTime:'14:00',checkoutTime:'12:00',deposit:5000,houseRules:'Не курить. Тишина после 23:00. Питомцы по согласованию.'}};
}
/**
 * Один ход оживления. `api` — адрес сервиса, `seed` — секрет для паролей, `db.query(sql,params)` — запрос к базе
 * (боевая D1 через API Cloudflare или база стенда), `plan` — сколько новых участников зарегистрировать.
 */
export async function runAlive({api,seed,db,photo,photos=photo?[photo]:[],avatars=[],plan={owner:0,cleaner:0,guest:0},keepDays=7,maxAuth=55,quick=false,now=()=>Date.now()/1000,log=()=>{}}){
 const report={startedAt:new Date().toISOString(),registered:[],steps:[],deviations:[],closedWithoutCleaner:[]};
 let reposts=0;
 const note=(who,what,ok,detail='')=>{const row={who,what,ok,detail:String(detail).slice(0,300)};report.steps.push(row);if(!ok)report.deviations.push(row);log((ok?'✓ ':'✗ ')+who+': '+what+(detail?' — '+row.detail:''));};
 async function call(account,path,body,role){
  const res=await fetch(api+path,{method:body===undefined?'GET':'POST',headers:{...(account?.token?{Authorization:'Bearer '+account.token}:{}),...(role?{'X-Workspace-Role':role}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
  let data=null;try{data=await res.json();}catch{data=null;}
  return {status:res.status,data};
 }
 // A step: the answer or null; any refusal of the service is a deviation for the report.
 async function step(account,what,path,body,role){
  try{const r=await call(account,path,body,role);const ok=r.status>=200&&r.status<300;note(account?.label||'—',what,ok,ok?'':r.status+' '+(r.data?.error||''));return ok?r.data||{}:null;}
  catch(e){note(account?.label||'—',what,false,e.message);return null;}
 }
 const synthetic=async id=>!!(await db.query('SELECT synthetic FROM profiles WHERE id=?',[id]))[0]?.synthetic;
 async function mark(id){await db.query('UPDATE profiles SET synthetic=1 WHERE id=?',[id]);return synthetic(id);}
 async function accept(account,role){
  const legal=(await call(account,'/api/legal',undefined,role)).data?.legal;
  if(legal?.missing?.length)await step(account,'принять условия ('+role+')','/api/legal/accept',{documents:legal.missing,edition:legal.edition},role);
 }

 // Фото профиля: без него ИИ-проверка админа просит «Добавьте фото профиля» (lib/admin-autocheck.ts). Ставится
 // один раз, через тот же /api/media и /api/profile/edit, что в приложении. Возвращает true, если фото поставлено сейчас.
 async function avatar(account,role,profile){
  if(!avatars.length||!profile||profile.avatar_id)return false;
  const media=await step(account,'фото профиля','/api/media',{kind:'avatar',data:pick(avatars,Number(account.phone.slice(-3)))},role);
  if(!media?.id)return false;
  return !!await step(account,'поставить фото профиля','/api/profile/edit',{name:profile.name,contact:profile.contact,city:profile.city,districts:profile.districts||'',experience:profile.experience||'',availability:profile.availability||'',avatarId:media.id,workStatus:profile.work_status||'available',expectedVersion:profile.profile_version||0},role);
 }
 // Фото объекта № j: PHOTOS_PER_OBJECT разных снимков, начиная со своего (снимки по кругу из run.mjs).
 async function objectPhotos(owner,j,have=0){
  const ids=[];
  for(let k=have;k<PHOTOS_PER_OBJECT&&photos.length;k++){const m=await step(owner,'фото объекта '+(j+1)+' № '+(k+1),'/api/media',{kind:'property',data:photos[(j+k)%photos.length]},'owner');if(m?.id)ids.push(m.id);}
  return ids;
 }
 const photoIds=p=>(Array.isArray(p.photos)?p.photos:Array.isArray(p.details?.photos)?p.details.photos:[]).map(x=>typeof x==='string'?x:x?.id).filter(Boolean);
 const objectNo=(owner,p)=>Math.max(0,[...Array(OBJECTS_PER_OWNER).keys()].find(j=>listingFor(owner,j).address===p.address)??0);

 // 1. Новые участники: регистрация → пометка → профиль роли → условия.
 // Вход и регистрация с одного адреса: не больше 60 за 15 минут (lib/native-auth.ts), поэтому ход укладывается в maxAuth.
 let auth=0;
 const today=dayIndex(now()),accounts=[];
 for(const role of ['owner','cleaner','guest'])for(let n=1;n<=(plan[role]||0);n++){
  const phone=phoneOf(today,role,n),name=nameOf(today,role,n),password=passwordOf(seed,phone),label=role+' '+phone;
  auth++;
  const r=await call(null,'/api/mobile/auth/register',{phone,name,password,city:'Павлодар',accept:true});
  if(r.status!==201&&r.status!==200){note(label,'регистрация',false,r.status+' '+(r.data?.error||''));continue;}
  const account={token:r.data.token,id:r.data.user.id,phone,name,role,label,fresh:true};
  // Пометка до любого другого шага: без неё участник больше ничего не делает.
  if(!await mark(account.id)){note(label,'пометка «тестовый»',false,'не поставлена, участник остановлен');continue;}
  note(label,'регистрация и пометка',true);report.registered.push({id:account.id,role,phone});
  const profile={name,contact:phone,city:'Павлодар',roles:role==='guest'?['guest']:['guest',role],districts:pick(DISTRICTS,n)+', '+pick(DISTRICTS,n+2),experience:role==='cleaner'?'Убираю квартиры посуточно больше года, есть свой инвентарь.':'',availability:role==='cleaner'?'Ежедневно с 9:00 до 21:00':''};
  await step(account,'профиль','/api/profile',profile,'guest');
  await accept(account,role);
  accounts.push(account);
 }
 // 2. Участники прошлых дней входят снова (пароль из секрета). Список — из базы: только помеченные, за keepDays дней.
 // Сначала те, у кого есть дело (заявки, брони, уборки, владельцу не хватает объектов), остальные по кругу.
 // Старше keepDays входят только те, у кого живое дело (Q-664): иначе брони и уборки участников
 // прошлых недель стоят «вечно» — сервис ждёт хода, а их никто не открывает. keepDays — только для «по кругу».
 const known=await db.query(`SELECT * FROM (SELECT p.id,a.phone,p.name,p.roles,p.created_at,
   (SELECT COUNT(*) FROM bookings b WHERE b.status IN ('requested','confirmed') AND (b.guest_id=p.id OR EXISTS(SELECT 1 FROM properties x WHERE x.id=b.property_id AND x.owner_id=p.id)))
  +(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.status IN ('open','assigned','in_progress','submitted') AND (j.owner_id=p.id OR j.assigned_to=p.id)) live,
   (SELECT COUNT(*) FROM bookings b WHERE b.status IN ('requested','confirmed') AND (b.guest_id=p.id OR EXISTS(SELECT 1 FROM properties x WHERE x.id=b.property_id AND x.owner_id=p.id)))
  +(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.status IN ('open','assigned','in_progress','submitted') AND (j.owner_id=p.id OR j.assigned_to=p.id))
  +(CASE WHEN substr(a.phone,9,1)='1' AND (SELECT COUNT(*) FROM properties x WHERE x.owner_id=p.id AND x.published=1)<${OBJECTS_PER_OWNER} THEN 1 ELSE 0 END) busy,
  (CASE WHEN substr(a.phone,9,1)='1' AND NOT EXISTS(SELECT 1 FROM payout_details d WHERE d.user_id=p.id AND d.phone<>'') THEN 1 ELSE 0 END) nokaspi,
  (CASE WHEN substr(a.phone,9,1)='1' AND NOT EXISTS(SELECT 1 FROM autopilot_plans ap WHERE ap.user_id=p.id AND ap.role='owner' AND ap.status IN ('trial','active','grace')) THEN 1 ELSE 0 END) noplan,
  (SELECT COUNT(*) FROM bookings b WHERE b.status='confirmed' AND b.start-900<? AND (b.guest_id=p.id OR EXISTS(SELECT 1 FROM properties x WHERE x.id=b.property_id AND x.owner_id=p.id)))
  +(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.status='open' AND j.end<? AND j.owner_id=p.id)
  +(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.status='open' AND j.assigned_to IS NULL AND j.owner_id=p.id AND EXISTS(SELECT 1 FROM applications a WHERE a.job_id=j.id AND a.status='pending'))
  +(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.status IN ('assigned','in_progress','submitted') AND j.start-900<? AND (j.assigned_to=p.id OR j.owner_id=p.id)) due,
  (SELECT COUNT(*) FROM cleaning_jobs j WHERE j.status='submitted' AND j.owner_id=p.id AND j.start<${Math.floor(now()-3600)}) stale,
  (CASE WHEN substr(a.phone,9,1)='2' AND EXISTS(SELECT 1 FROM cleaning_jobs j JOIN profiles o ON o.id=j.owner_id WHERE o.synthetic=1 AND j.status='open' AND j.assigned_to IS NULL AND j.start-900<?) THEN 1 ELSE 0 END) helps
  FROM profiles p JOIN auth_accounts a ON a.id=p.id WHERE p.synthetic=1 AND a.phone LIKE '+7799%') WHERE created_at>? OR live>0 OR due>0 OR helps>0 OR stale>0 ORDER BY created_at`,[Math.floor(now()),Math.floor(now()),Math.floor(now()),Math.floor(now()),Math.floor(now()-keepDays*DAY)]);
 // Короткий ход раз в час (Q-436): только участники с бронью или уборкой в окне. Сроки сервиса (15 минут на заявку,
 // неявка, «не начал вовремя») короче промежутка между тремя большими ходами, и дела снимались, пока никто не входил.
 const slot=Math.floor(now()/3600),turn=id=>createHmac('sha256','turn').update(id+':'+slot).digest().readUInt32BE(0);
 // Q-739: в коротком ходе входят и до HELPERS исполнителей (по кругу), когда есть открытая тестовая уборка в окне или
 // просроченная (её владелец переопубликует в этом же ходе). Иначе на переопубликованную уборку никто не откликался
 // до большого хода, срок снова проходил, и цикл «переопубликовать → просрочено» крутился весь день.
 if(quick){
  const helpers=known.filter(k=>!(Number(k.due)>0)&&Number(k.helps)>0).sort((a,b)=>turn(a.id)-turn(b.id)).slice(0,HELPERS);
  known.splice(0,known.length,...known.filter(k=>Number(k.due)>0),...helpers);
 }
 // Порядок входа при лимите maxAuth:
 // 1) у кого бронь в окне заезда или уже после конца без выезда (start−15 мин и позже, Q-357, Q-624) или просроченная
 //    уборка (Q-579): иначе бронь застревает `confirmed` на сутки, а жильё без уборки не сдаётся;
 // 2) владельцы без Kaspi (Q-578) и без режима «ИИ» (Q-437): без них заявки гостей истекают за 15 минут;
 // 3) остальные с делами, затем по кругу.
 // Q-790: гость с бронью в окне заезда первым — через 2 часа после заезда бронь снимается как неявка, а владелец и
 // исполнитель подождут следующего хода.
 const guestDue=k=>String(k.phone).charAt(8)==='3'&&Number(k.due)>0?1:0;
 // Q-813: владелец со сданной больше часа назад уборкой входит сразу за гостями в окне заезда: иначе при лимите входов
 // отчёт (в том числе уборки без брони) висит «submitted» по 15 ч, хотя приёмка остальных идёт.
 const stale=k=>Number(k.stale)>0?1:0;
 known.sort((a,b)=>guestDue(b)-guestDue(a)||stale(b)-stale(a)||(Number(b.due)>0)-(Number(a.due)>0)||Number(b.nokaspi)-Number(a.nokaspi)||Number(b.noplan)-Number(a.noplan)||(Number(b.busy)>0)-(Number(a.busy)>0)||turn(a.id)-turn(b.id));
 let skipped=0;
 for(const k of known){
  if(accounts.some(a=>a.id===k.id))continue;
  const role={1:'owner',2:'cleaner',3:'guest'}[String(k.phone).charAt(8)];if(!role)continue;
  if(auth>=maxAuth){skipped++;if(Number(k.due))note(role+' '+k.phone,'вход',false,'бронь или уборка в окне пропущена: лимит входов');continue;}
  auth++;
  const r=await call(null,'/api/mobile/auth/login',{phone:k.phone,password:passwordOf(seed,k.phone)});
  if(r.status!==200){note(role+' '+k.phone,'вход',false,r.status+' '+(r.data?.error||''));continue;}
  if(r.data.user.id!==k.id||!await synthetic(k.id)){note(role+' '+k.phone,'вход',false,'нет пометки «тестовый»: участник пропущен');continue;}
  accounts.push({token:r.data.token,id:k.id,phone:k.phone,name:k.name,role,label:role+' '+k.phone});
 }
 const of=role=>accounts.filter(a=>a.role===role);
 // Реквизиты Kaspi участника (Q-559): ставятся один раз, первые реквизиты сервис принимает без пароля (lib/payout.ts).
 report.noKaspi=0;
 report.ownersNoKaspi=Number((await db.query("SELECT COUNT(*) n FROM profiles p JOIN auth_accounts a ON a.id=p.id WHERE p.synthetic=1 AND a.phone LIKE '+7799%' AND substr(a.phone,9,1)='1' AND NOT EXISTS(SELECT 1 FROM payout_details d WHERE d.user_id=p.id AND d.phone<>'')"))[0]?.n)||0;
 // Владельцы без режима «ИИ» (Q-437): их заявки истекают, пока владелец не войдёт в ход.
 report.ownersNoPlan=known.filter(k=>Number(k.noplan)).length;
 async function kaspi(account,role){
  if((await db.query("SELECT 1 FROM payout_details WHERE user_id=? AND phone<>''",[account.id])).length)return;
  if(!await step(account,'реквизиты Kaspi','/api/operations/payout',{phone:account.phone,recipient:String(account.name||'Тестовый').split(' ')[0]+' Т.'},role))report.noKaspi++;
 }
 const state=async(a,role)=>(await call(a,'/api/state',undefined,role)).data||{};

 // 3. Владельцы: объект (черновик → проверка → показ), ответы на заявки, оплата, выезд, уборка, приёмка.
 for(const owner of of('owner')){
  await accept(owner,'owner');
  let s=await state(owner,'owner');
  // До пяти объектов у владельца: каждый со своим видом, адресом и фото.
  const missing=quick?[]:[...Array(OBJECTS_PER_OWNER).keys()].filter(j=>!(s.ownProperties||[]).some(p=>p.address===listingFor(owner,j).address));
  for(const j of missing.slice(0,Math.max(0,OBJECTS_PER_OWNER-(s.ownProperties||[]).length))){
   await step(owner,'добавить объект '+(j+1),'/api/listings',{...listingFor(owner,j),photos:await objectPhotos(owner,j),published:false,expectedVersion:0,policyVersion:0},'owner');
  }
  // Черновики прошлых ходов с одним фото (до 11.12): доснять до PHOTOS_PER_OBJECT и сохранить черновик, чтобы заявка
  // на проверку ниже увидела все фото.
  let topped=false;
  for(const p of (s.ownProperties||[]).filter(p=>!Number(p.published))){
   const have=photoIds(p);if(have.length>=PHOTOS_PER_OBJECT||!photos.length)continue;
   const j=objectNo(owner,p),more=await objectPhotos(owner,j,have.length);if(!more.length)continue;
   if(await step(owner,'дополнить фото объекта '+(j+1),'/api/listings/'+p.id,{...listingFor(owner,j),photos:[...have,...more],published:false,expectedVersion:p.listing_version||0,policyVersion:p.policy?.version||0},'owner'))topped=true;
  }
  if(missing.length||topped)s=await state(owner,'owner');
  await avatar(owner,'owner',s.profile);
  // Точка на карте (Q-317): без неё ИИ-проверка отвечает «не нашли дом по адресу», и объект не показывается.
  // Тестовые адреса вымышленные, поэтому точка — в центре Павлодара со сдвигом по номеру, как метку ставит владелец.
  for(const p of (s.ownProperties||[]).filter(p=>!p.archived_at)){
   const at=(await db.query("SELECT version,address_fingerprint FROM property_locations WHERE property_id=?",[p.id]))[0];
   if(at&&at.address_fingerprint===[p.city||'',p.district||'',p.address||''].join('|'))continue;
   const n=Number(owner.phone.slice(-3))*7+objectNo(owner,p)*13;
   await step(owner,'метка объекта на карте','/api/operations/map/location',{propertyId:p.id,latitude:52.27+(n%40)/1000,longitude:76.93+(Math.floor(n/40)%60)/1000,version:Number(at?.version||0),confirmed:true},'owner');
  }
  for(const p of s.ownProperties||[]){
   // Объект показан и свободен, но не отмечен готовым (первый показ): владелец осматривает и отмечает «Готово».
   const op=p.operation;
   if(Number(p.published)&&op&&!op.active_booking_id&&op.readiness==='inspection'&&!(s.jobs||[]).some(j=>j.property_id===p.id&&j.status!=='completed'&&j.status!=='cancelled'))await step(owner,'отметить «готово к заселению»','/api/properties/'+p.id+'/readiness',{readiness:'ready',expectedVersion:op.version,inspected:true,note:'Осмотрено, всё на месте.'},'owner');
   // После выезда жильё ждёт уборки: владелец заказывает её, если сервис не заказал сам.
   if(op?.readiness==='awaiting_cleaning'&&!(s.jobs||[]).some(j=>j.property_id===p.id&&['open','assigned','in_progress','submitted'].includes(j.status))){
    const from=Math.ceil((now()+1800)/900)*900;
    await step(owner,'заказать уборку','/api/jobs',{propertyId:p.id,start:new Date(from*1000).toISOString(),end:new Date((from+6*3600)*1000).toISOString(),fee:4000,description:'Уборка после гостя: бельё, полы, санузел, кухня.',requestKey:randomUUID()},'owner');
   }
   if(Number(p.published))continue;
   // Показ (Q-206/260/299/358): заявка ждёт проверки — ничего не слать; объект без одобрения — документ (один раз)
   // и заявка, показ в следующем ходе, после одобрения фоном; одобренный — сразу показать со свежей версией объявления.
   if(p.review_pending)continue;
   if(!p.approved){
    const docs=Number((await db.query('SELECT COUNT(*) n FROM property_right_docs WHERE property_id=?',[p.id]))[0]?.n)||0;
    if(photo&&!docs)await step(owner,'документ на объект','/api/operations/rights/save',{propertyId:p.id,kind:'owner',data:photo},'owner');
    await step(owner,'заявка на проверку объекта','/api/operations/reviews/request',{propertyId:p.id,reference:'Документ на право сдачи приложен'},'owner');
    // Тестовых одобряют сразу (PR #374): уже одобренную заявку показываем в этом же ходе, ждущую — в следующем.
    const review=(await db.query("SELECT status FROM participant_reviews WHERE property_id=? AND role='owner' ORDER BY created_at DESC LIMIT 1",[p.id]))[0];
    if(review?.status!=='approved')continue;
   }
   const j=objectNo(owner,p),version=Number((await db.query('SELECT version FROM property_details WHERE property_id=?',[p.id]))[0]?.version)||p.listing_version||0;
   const form={...listingFor(owner,j),photos:photoIds(p),published:true,expectedVersion:version,policyVersion:p.policy?.version||0};
   await step(owner,'показать объект гостям','/api/listings/'+p.id,form,'owner');
  }
  // Kaspi владельца (Q-559): без реквизитов автопилот не подтверждает заявки (Q-468), и они истекают за 15 минут.
  // Тестовый номер Kaspi — номер самого участника (+7 799…), первым делом в ходе и для созданных раньше.
  await kaspi(owner,'owner');
  // Режим «ИИ» (Дулат 2026-12-14): заявки гостей подтверждает автопилот сразу, а не скрипт в своём ходе. Иначе
  // хозяин объекта, не вошедший в этот ход (≤55 входов из всех тестовых), не отвечает, и заявка истекает за 15 минут.
  const manual=(s.ownProperties||[]).filter(p=>!p.archived_at&&!(Number(p.policy?.auto_confirm)&&Number(p.policy?.auto_assign)));
  if(manual.length)await step(owner,'включить режим «ИИ»','/api/operations/autopilot/start',{propertyIds:manual.map(p=>p.id),cleaningFees:Object.fromEntries(manual.map(p=>[p.id,4000]))},'owner');
  for(const b of (s.bookings||[]).filter(b=>b.owner_id===owner.id||(s.ownProperties||[]).some(p=>p.id===b.property_id))){
   if(b.status==='requested')await step(owner,'принять заявку','/api/bookings/'+b.id,{action:'confirm'},'owner');
   else if(b.status==='confirmed'&&b.payment_status!=='owner_verified'&&(b.terms?.payment_reported_at||b.payment_reported_at))await step(owner,'деньги получены','/api/bookings/'+b.id,{action:'received'},'owner');
   else if(b.status==='confirmed'&&b.end<now()){
    // Бронь кончилась, гость так и не заселился (его ход пропущен лимитом входов, Q-357): владелец отмечает «Гость не
    // приехал» (до 48 ч после конца), а не оставляет бронь `confirmed`; иначе и позже — «гость выехал».
    const t={...b,...(b.terms||{})};
    if(!t.actual_checkin&&!t.checkin_reported_at&&!t.payment_reported_at&&!t.deposit_reported_at&&now()<Number(b.end)+48*3600&&await step(owner,'гость не приехал','/api/bookings/'+b.id,{action:'no_show'},'owner'))continue;
    await step(owner,'гость выехал','/api/bookings/'+b.id,{action:'checkout'},'owner');
   }
  }
  for(const j of (s.jobs||[]).filter(j=>j.owner_id===owner.id)){
   const app=(s.applications||[]).find(a=>a.job_id===j.id&&a.status==='pending');
   // Срок уборки прошёл, исполнителя нет, и ИИ уже отдал решение владельцу (overdue_step=2, Q-579): искать на новое
   // время. Если нового времени нет (следующий гость уже рядом), владелец закрывает уборку как сделанную сам.
   // Q-754: каждая следующая переопубликованная в ходе уборка начинается на 2 часа позже (по кругу 0, 2, 4 ч), иначе
   // все встают на «сейчас», а исполнитель держит один отклик на время (Q-614), и большинство остаются без откликов.
   // Если позднее время не подходит (гость приезжает раньше), владелец просит ближайшее.
   if(j.status==='open'&&!j.assigned_to&&Number(j.end)<now()&&Number(j.overdue_step)>=2){
    // Q-791: состояние владельца могло устареть — сервис сам переносит просроченные уборки (job.unclaimed_reposted).
    // Решаем по свежей строке из базы: уже перенесена или взята — пропуск без трёх ✗ подряд.
    const fresh=(await db.query('SELECT version,end,status,assigned_to FROM cleaning_jobs WHERE id=?',[j.id]))[0];
    if(fresh&&(fresh.status!=='open'||fresh.assigned_to||Number(fresh.end)>now())){note(owner.label,'уборка переопубликована',true,'пропущено: сервис уже перенёс уборку или её взяли');continue;}
    const version=Number(fresh?.version)||j.version,changed=r=>r.status===409&&/изменил/i.test(String(r.data?.error||''));
    const shift=(reposts++%3)*2*3600;
    if(shift){const r=await call(owner,'/api/jobs/'+j.id,{action:'repost',expectedVersion:version,start:new Date(Math.ceil((now()+shift)/900)*900*1000).toISOString()},'owner').catch(e=>({status:0,data:{error:e.message}}));
     if(r.status>=200&&r.status<300){note(owner.label,'уборка переопубликована',true);continue;}
     if(changed(r)){note(owner.label,'уборка переопубликована',true,'пропущено: задание изменилось, решим в следующем ходе');continue;}}
    const r=await call(owner,'/api/jobs/'+j.id,{action:'repost',expectedVersion:version},'owner').catch(e=>({status:0,data:{error:e.message}}));
    if(r.status>=200&&r.status<300){note(owner.label,'уборка переопубликована',true);continue;}
    // После «Задание изменилось» не закрываем: решение по свежей версии — в следующем ходе.
    if(changed(r)){note(owner.label,'уборка переопубликована',true,'пропущено: задание изменилось, решим в следующем ходе');continue;}
    // Q-755: закрытие без исполнителя — не пройденная уборка: отдельная строка отчёта, а не «✓ уборка».
    if(await step(owner,'уборка закрыта владельцем','/api/jobs/'+j.id,{action:'close',confirmed:true},'owner'))report.closedWithoutCleaner.push(j.id);
    continue;
   }
   if(j.status==='open'&&app)await assignAny(owner,j,s);
   if(j.status==='submitted')await step(owner,'принять уборку','/api/jobs/'+j.id,{action:'approve'},'owner');
  }
 }
 // Q-773: владелец выбирает исполнителя из ждущих откликов по очереди: первый отказ сервера (пересечение с другой его
 // уборкой, отклик отозван) не оставляет уборку без исполнителя до конца окна.
 async function assignAny(owner,j,s){
  // Q-823: отклики перечитываются из базы — назначения этого хода уже сняли отклики тех же исполнителей на
  // пересекающиеся уборки; 409 «Отклик недоступен» — пропуск, не отклонение.
  let live=null;
  try{live=new Set((await db.query("SELECT id FROM applications WHERE job_id=? AND status='pending'",[j.id])).map(r=>r.id));}catch{live=null;}
  if(!live?.size)live=null;
  for(const app of (s.applications||[]).filter(a=>a.job_id===j.id&&a.status==='pending'&&(!live||live.has(a.id))).slice(0,5)){
   const r=await call(owner,'/api/jobs/'+j.id,{action:'assign',applicationId:app.id},'owner').catch(e=>({status:0,data:{error:e.message}}));
   if(r.status>=200&&r.status<300){note(owner.label,'выбрать исполнителя',true);return true;}
   if(r.status===409&&/недоступен|рассмотрен/i.test(String(r.data?.error||''))){note(owner.label,'выбрать исполнителя',true,'пропущено: отклик уже снят');continue;}
   note(owner.label,'выбрать исполнителя',false,r.status+' '+(r.data?.error||''));
  }
  return false;
 }
 // Своя назначенная уборка в её окне (за 30 минут до начала и до конца): начать, фото «до» и «после», сдать.
 async function clean(cleaner,j){
  // Q-836: просроченная своя уборка тоже доводится до отчёта (до 12 ч после срока): иначе после пропущенного хода
  // назначение висело «assigned» без начала, пока сервис не снимет исполнителя.
  if(j.start-now()>=1800||j.end<=now()-12*3600)return;
  // Q-1040: до выезда гостя сервис верно отвечает 409 «Сначала подтвердите выезд гостя»: это не поломка, а «ещё рано».
  let started=null;
  try{const r=await call(cleaner,'/api/jobs/'+j.id,{action:'start'},'cleaner');const ok=r.status>=200&&r.status<300,early=r.status===409&&/выезд/i.test(String(r.data?.error||''));
   note(cleaner?.label||'—',early?'начать уборку (пропущено: гость ещё не выехал)':'начать уборку',ok||early,ok||early?'':r.status+' '+(r.data?.error||''));started=ok?r.data||{}:null;}
  catch(e){note(cleaner?.label||'—','начать уборку',false,e.message);}
  if(started&&photo){
   await step(cleaner,'фото до','/api/operations/evidence',{jobId:j.id,phase:'before',data:photo,note:'До уборки'},'cleaner');
   await step(cleaner,'фото после','/api/operations/evidence',{jobId:j.id,phase:'after',data:photo,note:'После уборки'},'cleaner');
   await step(cleaner,'сдать уборку','/api/jobs/'+j.id,{action:'submit',checklist:[true,true,true,true],report:'Убрано, бельё заменено, мусор вынесен.'},'cleaner');
  }
 }
 // 4. Исполнители: проверка личности, отклики, уборка с фото «до» и «после».
 const pendingByJob=new Map();
 try{for(const r of await db.query("SELECT a.job_id,COUNT(*) n FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id WHERE a.status='pending' AND j.status='open' GROUP BY a.job_id"))pendingByJob.set(r.job_id,Number(r.n)||0);}catch{}
 for(const cleaner of of('cleaner')){
  await accept(cleaner,'cleaner');
  let s=await state(cleaner,'cleaner');
  // Фото профиля до заявки на проверку. Исполнитель прошлых ходов, которому ИИ сказал «добавьте фото профиля»,
  // подаёт заявку снова: сервис перепроверяет ожидающую заявку (lib/participant-security.ts).
  const pictured=await avatar(cleaner,'cleaner',s.profile);
  if(cleaner.fresh&&photo){await step(cleaner,'удостоверение','/api/operations/identity/save',{data:photo},'cleaner');await step(cleaner,'заявка на проверку исполнителя','/api/operations/reviews/request',{reference:'Удостоверение приложено'},'cleaner');}
  else if(pictured)await step(cleaner,'повторная проверка исполнителя','/api/operations/reviews/request',{reference:'Удостоверение и фото профиля приложены'},'cleaner');
  if(pictured)s=await state(cleaner,'cleaner');
  await kaspi(cleaner,'cleaner');
  // Автопилот исполнителя (Дулат 2026-12-14): ИИ сам откликается на уборки по правилам исполнителя.
  const auto=(await call(cleaner,'/api/operations/autopilot/state',undefined,'cleaner')).data;
  if(auto&&!auto.live)await step(cleaner,'включить автопилот исполнителя','/api/operations/autopilot/start',{days:127,fromMinute:360,toMinute:1380,maxPerDay:4,minFee:0},'cleaner');
  // Only live cleanings: finished and cancelled ones stay in the state for ever and would take up the limit (Codex, PR #364).
  // Q-665: свой ждущий отклик на другую открытую уборку в то же время держит это время (Q-614, 409): такие уборки
  // пропускаем, в том числе отклики, сделанные в этом же ходе.
  const held=(s.applications||[]).filter(a=>a.user_id===cleaner.id&&a.status==='pending').map(a=>(s.jobs||[]).find(o=>o.id===a.job_id&&o.status==='open')).filter(Boolean).map(o=>({id:o.id,start:Number(o.start),end:Number(o.end)}));
  // Q-706: свои назначенные первыми, затем открытые по сроку (раньше кончаются — раньше), и не больше 8 новых
  // откликов за ход. Раньше брались первые 8 любых уборок, и переопубликованные просроченные оставались без откликов.
  // Q-754: среди открытых сначала те, у кого меньше всего ждущих откликов: исполнители расходятся по разным уборкам,
  // а не откликаются все на одну, пока соседние стоят пустыми.
  // Чужие отклики исполнитель в своём state не видит: число берётся из базы один раз за ход и растёт с каждым откликом хода.
  const waiting=id=>pendingByJob.get(id)||0;
  const live=(s.jobs||[]).filter(j=>['open','assigned','in_progress'].includes(j.status)).sort((a,b)=>(b.assigned_to===cleaner.id)-(a.assigned_to===cleaner.id)||(a.status==='open'?waiting(a.id):0)-(b.status==='open'?waiting(b.id):0)||Number(a.end)-Number(b.end));
  let applies=0;
  for(const j of live){
   // Откликом считается только живой (ждёт или принят) или закрытый навсегда: свой отказ, снятие, отказ владельца
   // (lib/application-status.ts leftForGood). Отклик, который сервис отклонил сам (сдвиг уборки после позднего выезда,
   // lib/service.ts), или снятый из-за занятости, не мешает откликнуться снова (Q-560).
   const mine=j.assigned_to===cleaner.id,applied=(s.applications||[]).some(a=>a.job_id===j.id&&a.user_id===cleaner.id&&(['pending','accepted','released','removed'].includes(a.status)||a.status==='rejected'&&Number(a.owner_rejected)));
   // Своя назначенная уборка в то же время: сервис верно отказывает (409, Q-426), это не отклонение хода (Q-475).
   const busy=j.status==='open'&&(s.jobs||[]).find(o=>o.id!==j.id&&o.assigned_to===cleaner.id&&['assigned','in_progress','submitted'].includes(o.status)&&Number(o.start)<Number(j.end)&&Number(o.end)>Number(j.start));
   const holding=j.status==='open'&&!applied&&held.some(h=>h.id!==j.id&&h.start<Number(j.end)&&h.end>Number(j.start));
   if(busy&&!applied)note(cleaner.label,'откликнуться на уборку',true,'пропущено: занят своей уборкой');
   else if(holding)note(cleaner.label,'откликнуться на уборку',true,'пропущено: держит отклик на это время');
   else if(j.status==='open'&&!applied&&applies<8){applies++;if(await step(cleaner,'откликнуться на уборку','/api/jobs/'+j.id,{action:'apply'},'cleaner')){held.push({id:j.id,start:Number(j.start),end:Number(j.end)});pendingByJob.set(j.id,waiting(j.id)+1);}}
   else if(mine&&j.status==='assigned')await clean(cleaner,j);
  }
 }
 // 5. Гости: поиск (видят только тестовые объекты), заявка, оплата, заселение, выезд, отзыв.
 for(const guest of of('guest')){
  await accept(guest,'guest');
  let s=await state(guest,'guest');
  if(await avatar(guest,'guest',s.profile))s=await state(guest,'guest');
  const mine=(s.bookings||[]).filter(b=>b.guest_id===guest.id);
  for(const b of mine){
   const t={...b,...(b.terms||{})},open=b.status==='confirmed'&&b.start-now()<900&&b.end>now();
   if(open&&b.payment_status!=='owner_verified'&&!t.payment_reported_at)await step(guest,'я оплатил','/api/bookings/'+b.id,{action:'report_paid'},'guest');
   if(open&&!t.checkin_reported_at&&!t.actual_checkin)await step(guest,'я заселился','/api/bookings/'+b.id,{action:'report_checkin'},'guest');
   if(b.status==='confirmed'&&b.end<now()&&!t.checkout_reported_at&&!t.actual_checkout)await step(guest,'я выехал','/api/bookings/'+b.id,{action:'report_checkout'},'guest');
   if(b.status==='completed'&&!b.review_rating)await step(guest,'отзыв','/api/operations/review',{bookingId:b.id,rating:4+Number(guest.phone.slice(-1))%2,text:'Чисто, хозяин на связи, заселение без задержек.',public:true},'guest');
  }
  if(quick||mine.some(b=>['requested','confirmed'].includes(b.status)))continue;
  const catalog=(await call(guest,'/api/catalog',undefined,'guest')).data;
  const all=catalog?.properties||[];
  if(!all.length){note(guest.label,'поиск жилья',true,'тестовых объектов на карте пока нет');continue;}
  // Только объекты владельцев, которые могут подтвердить заявку (Q-578): с Kaspi и живым «Автопилотом».
  const ready=new Set((await db.query(`SELECT x.id FROM properties x WHERE x.published=1 AND EXISTS(SELECT 1 FROM payout_details d WHERE d.user_id=x.owner_id AND d.phone<>'') AND EXISTS(SELECT 1 FROM autopilot_plans ap WHERE ap.user_id=x.owner_id AND ap.role='owner' AND ap.status IN ('trial','active','grace')) AND EXISTS(SELECT 1 FROM profiles o WHERE o.id=x.owner_id AND o.synthetic=1)`)).map(r=>r.id));
  const list=all.filter(p=>ready.has(p.id));
  if(!list.length){note(guest.label,'поиск жилья',false,'нет объектов владельцев с Kaspi и «Автопилотом»');continue;}
  // Сутки с 14:00 завтра до 12:00 послезавтра (Алматы): у суток длинное окно заселения, ходы по расписанию GitHub
  // опаздывают на часы, а почасовая бронь успевала бы закончиться между ходами.
  // Q-792: жильё, занятое на эти сутки (бронь или уборка), отвечает 409 — гость пробует следующие объекты списка,
  // как живой гость листает выдачу. Отклонение — только если заняты все попытки.
  const local=Math.floor((now()+ZONE)/DAY)*DAY-ZONE,start=local+DAY+14*3600,end=local+2*DAY+12*3600,first=Number(guest.phone.slice(-4));
  let busy=0,booked=false;
  for(let k=0;k<Math.min(QUOTE_TRIES,list.length)&&!booked;k++){
   const place=pick(list,first+k);
   const body={propertyId:place.id,start:new Date(start*1000).toISOString(),end:new Date(end*1000).toISOString(),billingMode:'daily',guests:1+Number(guest.phone.slice(-1))%2,requestKey:randomUUID(),acceptTerms:true};
   const q=await call(guest,'/api/quote',body,'guest');
   if(q.status===409){busy++;continue;}
   if(q.status<200||q.status>=300){note(guest.label,'цена',false,q.status+' '+(q.data?.error||''));break;}
   note(guest.label,'цена',true,busy?'занятых до этого: '+busy:'');
   booked=!!await step(guest,'заявка на бронь','/api/bookings',body,'guest');
  }
  if(!booked&&busy)note(guest.label,'цена',false,'409: все '+busy+' объектов заняты на эти сутки');
 }
 // 6. Владелец отвечает в пределах 15 минут на заявки и отклики, пришедшие в этом же ходе (Codex, PR #364): иначе
 // между ходами по расписанию заявка истекает.
 for(const owner of of('owner')){
  const s=await state(owner,'owner'),own=new Set((s.ownProperties||[]).map(p=>p.id));
  for(const b of (s.bookings||[]).filter(b=>own.has(b.property_id)&&b.status==='requested'))await step(owner,'принять заявку','/api/bookings/'+b.id,{action:'confirm'},'owner');
  for(const j of (s.jobs||[]).filter(j=>j.owner_id===owner.id&&j.status==='open')){
   await assignAny(owner,j,s);
  }
 }
 // 7. Q-706: исполнитель, которого владелец выбрал в шаге 6 на переопубликованную уборку «сейчас», начинает её в этом
 // же ходе. Иначе до следующего хода срок снова проходит, и цикл «переопубликовать → просрочено» крутится вечно.
 for(const cleaner of of('cleaner')){
  const s=await state(cleaner,'cleaner');
  for(const j of (s.jobs||[]).filter(j=>j.assigned_to===cleaner.id&&j.status==='assigned'))await clean(cleaner,j);
 }
 // Q-754: сколько открытых тестовых уборок осталось без единого ждущего отклика после хода.
 try{report.jobsNoApplicants=Number((await db.query("SELECT COUNT(*) n FROM cleaning_jobs j JOIN profiles o ON o.id=j.owner_id WHERE o.synthetic=1 AND j.status='open' AND j.assigned_to IS NULL AND NOT EXISTS(SELECT 1 FROM applications a WHERE a.job_id=j.id AND a.status='pending')"))[0]?.n)||0;}catch{report.jobsNoApplicants=null;}
 // Q-773: открытые тестовые уборки с откликами, но без исполнителя после хода (должно быть 0).
 try{report.jobsAppliedUnassigned=Number((await db.query("SELECT COUNT(*) n FROM cleaning_jobs j JOIN profiles o ON o.id=j.owner_id WHERE o.synthetic=1 AND j.status='open' AND j.assigned_to IS NULL AND EXISTS(SELECT 1 FROM applications a WHERE a.job_id=j.id AND a.status='pending')"))[0]?.n)||0;}catch{report.jobsAppliedUnassigned=null;}
 report.quick=quick;
 report.finishedAt=new Date().toISOString();
 report.accounts=accounts.length;
 report.waiting=skipped;
 // Q-790: кто вошёл по ролям и чьё дело в окне осталось без входа — по отчёту видно, почему бронь сняли как неявку.
 report.entered={owner:of('owner').length,cleaner:of('cleaner').length,guest:of('guest').length};
 report.dueMissed=known.filter(k=>Number(k.due)>0&&!accounts.some(a=>a.id===k.id)).map(k=>k.phone);
 return report;
}

/** Запрос к D1 через API Cloudflare (боевой сервис, workflow synthetic-users.yml). */
export function cloudflareD1({token,account,database}){
 return {async query(sql,params=[]){
  const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
  const data=await r.json();if(!data.success)throw new Error('D1: '+JSON.stringify(data.errors).slice(0,300));
  return data.result?.[0]?.results||[];
 }};
}
