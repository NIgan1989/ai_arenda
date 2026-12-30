import {DomainError,type Role} from './domain';
import type {RentalService} from './service';
import {q,one,rows,uuid,epoch,type Row,type OperationConfig} from './operation-core';
import {mapCities,geoDistance} from './map-location';
import {ownerDemand} from './owner-demand';
import {recentAiMarks} from './ai-moves';
import {bookSpot,type BookBucket} from './address-book';
import {showWaiting} from './show-waiting';
export {mapCities,geoDistance} from './map-location';
export function coordinate(value:unknown,min:number,max:number){if(value===null||value===''||typeof value==='boolean')throw new DomainError('Укажите координаты точки.');const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw new DomainError('Некорректные координаты.');return n;}
const fingerprint=(p:Row)=>[p.city,p.district,p.address].join('|');
export function publicPoint(l:Row){return {longitude:Math.floor(l.longitude/.01)*.01+.005,latitude:Math.floor(l.latitude/.01)*.01+.005,precision:'approximate',radius:900,source:l.source};}
async function point(s:RentalService,p:Row,exact=false){const l=await one(s.db,'SELECT * FROM property_locations WHERE property_id=?',p.id);return l&&l.address_fingerprint===fingerprint(p)?exact?{longitude:l.longitude,latitude:l.latitude,precision:'exact',source:l.source,version:l.version}:publicPoint(l):null;}
export async function saveMapPoint(s:RentalService,role:Role,b:Row){await s.authorizeWorkspace(role,'operations');if(role!=='owner')throw new DomainError('Точку указывает владелец.',403);const p=await one(s.db,'SELECT * FROM properties WHERE id=? AND owner_id=?',b.propertyId,s.userId);if(!p)throw new DomainError('Объект недоступен.',404);if(b.confirmed!==true)throw new DomainError('Подтвердите расположение объекта.');const lon=coordinate(b.longitude,-180,180),lat=coordinate(b.latitude,-85,85),version=Number(b.version||0);if(!Number.isInteger(version)||version<0)throw new DomainError('Некорректная версия точки.');const source=p.demo_owner||/^СИНТЕТИЧЕСК/i.test(p.description)?'fixture':'owner';const r=await q(s.db,`INSERT INTO property_locations SELECT ?,?,?,?, ?,1,? WHERE ?=0 OR EXISTS(SELECT 1 FROM property_locations WHERE property_id=?) ON CONFLICT(property_id) DO UPDATE SET longitude=excluded.longitude,latitude=excluded.latitude,source=excluded.source,address_fingerprint=excluded.address_fingerprint,version=property_locations.version+1,updated_at=excluded.updated_at WHERE property_locations.version=?`,p.id,lon,lat,source,fingerprint(p),epoch(),version,p.id,version).run();if(!r.meta.changes)throw new DomainError('Точка уже изменена. Обновите карту.',409);await showWaiting(s.db,p.id);return {location:await point(s,p,true)};}
// during: the guest's own way to the home also while staying, till leaving (2026-11-29); sharing the position stays before check-in.
export async function journeyContext(s:RentalService,kind:string,id:string,during=false){if(kind==='booking'){const e=await one(s.db,`SELECT b.*,p.owner_id,t.actual_checkin,t.actual_checkout FROM bookings b JOIN properties p ON p.id=b.property_id LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=?`,id);if(e&&e.status==='confirmed'&&(during||!e.actual_checkin)&&!e.actual_checkout&&e.start<epoch()+86400&&e.end>epoch())return {entity:e,owner:e.owner_id,sender:e.guest_id,role:'guest'};}if(kind==='job'){const e=await one(s.db,"SELECT * FROM cleaning_jobs WHERE id=? AND status='assigned'",id);if(e&&e.assigned_to&&e.start<epoch()+86400&&e.end>epoch())return {entity:e,owner:e.owner_id,sender:e.assigned_to,role:'cleaner'};}throw new DomainError(during?'Маршрут доступен от суток до заезда и до выезда.':'Передача доступна только перед заездом или назначенной уборкой.',409);}
async function authorisedSession(s:RentalService,role:Role,id:string){const v=await one(s.db,'SELECT * FROM journey_sessions WHERE id=?',id);if(!v)throw new DomainError('Сессия недоступна.',404);const member=(role==='owner'&&v.owner_id===s.userId)||(v.sender_role===role&&v.sender_id===s.userId);if(!member)throw new DomainError('Сессия недоступна.',403);const c=await journeyContext(s,v.entity_kind,v.entity_id);if(c.sender!==v.sender_id||c.owner!==v.owner_id)throw new DomainError('Назначение изменилось.',403);return v;}
export async function journeyAction(s:RentalService,role:Role,action:string,b:Row){await s.authorizeWorkspace(role,'operations');const t=epoch();
 // Keep only the latest point, and erase expired/stopped coordinates rather than retaining a movement history.
 await q(s.db,'UPDATE journey_sessions SET longitude=NULL,latitude=NULL,accuracy=NULL,route=NULL,route_recorded_at=NULL WHERE expires_at<=? OR stopped_at IS NOT NULL',t).run();
 if(action==='start'){if(!['guest','cleaner'].includes(role)||b.consent!==true||!['walking','driving'].includes(b.mode))throw new DomainError('Выберите способ пути и разрешите передачу владельцу.');const c=await journeyContext(s,b.kind,b.entityId);if(c.sender!==s.userId||c.role!==role)throw new DomainError('Передача недоступна.',403);const destination=await one(s.db,'SELECT * FROM properties WHERE id=?',c.entity.property_id);if(!destination||!await point(s,destination,true))throw new DomainError('Владелец ещё не указал точку объекта.',409);const existing=await one(s.db,'SELECT id,expires_at FROM journey_sessions WHERE sender_id=? AND sender_role=? AND entity_kind=? AND entity_id=? AND mode=? AND stopped_at IS NULL AND expires_at>?',s.userId,role,b.kind,b.entityId,b.mode,t);if(existing)return {id:existing.id,expiresAt:existing.expires_at};const recent=await one(s.db,'SELECT COUNT(*) n FROM journey_sessions WHERE sender_id=? AND created_at>?',s.userId,t-60);if(recent&&recent.n>=3)throw new DomainError('Слишком частые включения передачи. Подождите минуту.',429);const id=uuid();await s.db.batch([q(s.db,'UPDATE journey_sessions SET stopped_at=?,longitude=NULL,latitude=NULL,accuracy=NULL WHERE sender_id=? AND sender_role=? AND stopped_at IS NULL',t,s.userId,role),q(s.db,'INSERT INTO journey_sessions(id,entity_kind,entity_id,sender_id,sender_role,owner_id,mode,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?)',id,b.kind,b.entityId,s.userId,role,c.owner,b.mode,t,t+3600),s.notify(c.owner,(role==='guest'?'Гость':'Исполнитель')+' направляется к объекту «'+destination.title+'». Передача положения включена по его запросу.','journey-start:'+b.kind+':'+b.entityId+':'+id,'owner'),s.audit(b.entityId,'journey.started:'+role)]);return {id,expiresAt:t+3600};}
 if(action==='stop'){const v=await one(s.db,'SELECT * FROM journey_sessions WHERE id=? AND sender_id=? AND sender_role=?',b.id,s.userId,role);if(!v)throw new DomainError('Сессия недоступна.',403);await s.db.batch([q(s.db,'UPDATE journey_sessions SET stopped_at=?,longitude=NULL,latitude=NULL,accuracy=NULL WHERE id=? AND stopped_at IS NULL',t,v.id),s.notify(v.owner_id,'Передача положения участника завершена. Статус процесса и прибытие подтверждаются отдельно.','journey-stop:'+v.entity_kind+':'+v.entity_id+':'+v.id,'owner')]);return {stopped:true};}
 const v=await authorisedSession(s,role,b.id);if(v.stopped_at||v.expires_at<=t)throw new DomainError('Передача завершена.',410);
 if(action==='point'){if(v.sender_id!==s.userId||v.sender_role!==role)throw new DomainError('Нельзя передать чужое положение.',403);const lon=coordinate(b.longitude,-180,180),lat=coordinate(b.latitude,-85,85),accuracy=coordinate(b.accuracy,0,10000),at=coordinate(b.recordedAt,t-60,t+10);if(accuracy>500)throw new DomainError('Недостаточная точность. Ожидаем более точное положение.');if(v.received_at&&t-v.received_at<3)return {accepted:false};if(v.longitude!==null&&v.recorded_at&&at>v.recorded_at&&geoDistance([v.longitude,v.latitude],[lon,lat])>(v.mode==='walking'?12:85)*(at-v.recorded_at)+accuracy+(v.accuracy||0)+100)throw new DomainError('Скачок геопозиции. Ожидаем следующую точку.');const r=await q(s.db,'UPDATE journey_sessions SET longitude=?,latitude=?,accuracy=?,recorded_at=?,received_at=? WHERE id=? AND stopped_at IS NULL AND expires_at>? AND (recorded_at IS NULL OR recorded_at<?)',lon,lat,accuracy,at,t,v.id,t,at).run();return {accepted:!!r.meta.changes};}
 throw new DomainError('Действие не найдено.',404);
}
// The guest of a moved flat goes to the address agreed in the booking until the new one is accepted (lib/service.ts).
async function agreedPoint(s:RentalService,bookingId:string,exact:boolean){const a=await one(s.db,'SELECT longitude,latitude FROM booking_addresses WHERE booking_id=? AND longitude IS NOT NULL',bookingId);return a?exact?{longitude:a.longitude,latitude:a.latitude,precision:'exact',source:'agreed'}:publicPoint(a):null;}
// The cleaner's accepted cleaning stays on her map until she says the money came (Q-618): its pin reads «Ждём перевод»
// (mobile/src/cleaner-map.ts), then «Готово»; a week after the end it leaves the map whatever happened.
const waitsTransfer=(e:Row,role:Role,userId:string)=>role==='cleaner'&&e.status==='completed'&&e.assigned_to===userId&&!e.payment_received_at&&e.guarantee!=='paid'&&Number(e.fee)>0&&Number(e.end)>epoch()-7*86400;
export async function mapSearch(s:RentalService,role:Role,b:Row,config:OperationConfig={}){await s.authorizeWorkspace(role,'operations');await q(s.db,'UPDATE journey_sessions SET longitude=NULL,latitude=NULL,accuracy=NULL WHERE expires_at<=? OR stopped_at IS NOT NULL',epoch()).run();const filters=b.filters&&typeof b.filters==='object'?b.filters:{},state=await s.roleState(role,{catalog:false}),result:Row=role==='guest'?await s.publicSearch({...filters,limit:'60'},{syntheticPreview:config.TEST_DATA_ONLY==='1'}):{properties:role==='owner'?state.ownProperties.filter((p:Row)=>!filters.city||p.city.toLocaleLowerCase('ru').includes(String(filters.city).trim().toLocaleLowerCase('ru'))):[],total:0,page:1,totalPages:1,cities:[]};
 const located=async(p:Row,exact=false)=>{const raw=await one(s.db,'SELECT * FROM properties WHERE id=?',p.id);return {...p,location:raw?await point(s,raw,exact):null};};
 const properties=await Promise.all(result.properties.map((p:Row)=>located(p,role==='owner'))),processes:Row[]=[];
 for(const e of [...state.bookings.map((e:Row):Row=>({...e,_mapKind:'booking'})).filter((e:Row)=>['confirmed','requested'].includes(e.status)&&!e.terms?.actual_checkout),...state.jobs.map((e:Row):Row=>({...e,_mapKind:'job'})).filter((e:Row)=>['open','assigned','in_progress','submitted'].includes(e.status)||waitsTransfer(e,role,s.userId))]){const kind=e._mapKind,raw=await one(s.db,'SELECT * FROM properties WHERE id=?',e.property_id);if(!raw||filters.city&&!raw.city.toLocaleLowerCase('ru').includes(String(filters.city).trim().toLocaleLowerCase('ru')))continue;const exact=role==='owner'||kind==='booking'&&e.status==='confirmed'||kind==='job'&&e.assigned_to===s.userId;const details=await one(s.db,'SELECT photos FROM property_details WHERE property_id=?',raw.id);const photos=details&&(raw.published||role==='owner'||exact)?JSON.parse(details.photos||'[]'):[];processes.push({id:e.id,kind,photos,synthetic:/^СИНТЕТИЧЕСКОЕ ОБЪЯВЛЕНИЕ/.test(raw.description),propertyId:e.property_id,title:e.title,city:raw.city,status:e.status,start:e.start,end:e.end,...(kind==='job'&&e.status==='in_progress'?{startedAt:e.started_at||null,rework:!!String(e.report||'').trim()}:{}),...(kind==='booking'&&e.status==='confirmed'?{checkedIn:!!e.terms?.actual_checkin}:{}),location:(kind==='booking'&&role==='guest'?await agreedPoint(s,e.id,exact):null)||await point(s,raw,exact)});}
 const sessions=await rows(s.db,`SELECT * FROM journey_sessions WHERE stopped_at IS NULL AND expires_at>? AND ${role==='owner'?'owner_id=?':'sender_id=? AND sender_role=?'}`,epoch(),s.userId,...(role==='owner'?[]:[role]));const journeys:Row[]=[];
 for(const v of sessions){try{await authorisedSession(s,role,v.id);journeys.push({id:v.id,kind:v.entity_kind,entityId:v.entity_id,mode:v.mode,expiresAt:v.expires_at,mine:v.sender_id===s.userId&&v.sender_role===role,longitude:epoch()-(v.received_at||0)<=90?v.longitude:null,latitude:epoch()-(v.received_at||0)<=90?v.latitude:null,accuracy:v.accuracy,recordedAt:v.recorded_at,route:epoch()-(v.received_at||0)<=90&&v.route?JSON.parse(v.route):null});}catch{await q(s.db,'UPDATE journey_sessions SET stopped_at=?,longitude=NULL,latitude=NULL,accuracy=NULL WHERE id=?',epoch(),v.id).run();}}
 // The owner also sees where guests ask and book in the city, and how many are asking right now.
 const city=String(filters.city||(state.profile as Row)?.city||'').trim(),demand=role==='owner'&&city?await ownerDemand(s,city):undefined;
  // What the AI administrator did on its own in the last minutes: the map marks it on the pins it concerns.
 const aiMarks=role==='guest'?[]:await recentAiMarks(s.db,s.userId,role);
 return {...result,properties,processes,journeys,aiMarks,...(demand?{demand}:{}),center:mapCities[Object.keys(mapCities).find(c=>c.toLocaleLowerCase('ru')===String(filters.city||(state.profile as Row)?.city||'').trim().toLocaleLowerCase('ru'))||'']||[67,48],serverTime:epoch()};
}

// The owner's own address, as he typed it, turned into a point on the map.
// Only the owner of the flat can ask, and only the street and city leave the service: the flat number is cut off.
// When nothing is found the city centre comes back with found:false, so the owner moves the map to the house himself.
const cutFlat=(address:unknown)=>String(address||'').replace(/,?\s*(?:кв\.?|квартира|офис|подъезд|эт\.?|этаж)\s*\d.*$/i,'').trim();
export function geocodeQuery(p:Row){return [cutFlat(p.address),p.city,'Казахстан'].filter(Boolean).join(', ');}
// A few ways to say the same address: as typed, then without a leading complex name («Nexpo City, Рыскулова 5»),
// then only the part with the house number. Searches often miss the first and find one of the others.
export function geocodeQueries(p:Row){
 const street=cutFlat(p.address),parts=street.split(',').map(x=>x.trim()).filter(Boolean),tail=[p.city,'Казахстан'].filter(Boolean);
 const ways=[street,parts.length>1?parts.slice(1).join(', '):'',parts.find(x=>/\d/.test(x))||''].filter(Boolean).map(w=>[w,...tail].join(', '));
 return [...new Set(ways)].slice(0,3);
}
type Spot={longitude:number;latitude:number;found:boolean};
type GeoConfig={STADIA_API_KEY?:string;BUCKET?:unknown};
// The settlement the owner picked from the list, to tell namesake villages apart.
const placeOf=(b:Row)=>typeof b.place==='string'&&/^[nwr]\d{1,15}$/.test(b.place)?b.place:'';
// The owner may pass the address he is still typing (city, district, address), so the pin moves before he saves.
function draftOf(p:Row,b:Row){const take=(k:string,max:number)=>typeof b[k]==='string'?b[k].slice(0,max):p[k];return {...p,city:take('city',80),district:take('district',120),address:take('address',300)};}
async function findSpot(p:Row,lookup:typeof fetch,config:GeoConfig,place=''):Promise<Spot>{
 // The address book knows every settlement and many houses: a house from it is the pin at once, a small town
 // gets its own centre instead of Pavlodar's, and a known street is a better start than the centre.
 let book:Awaited<ReturnType<typeof bookSpot>>=null;try{book=await bookSpot(config.BUCKET as BookBucket|undefined,p.city,cutFlat(p.address),place);}catch{book=null;}
 if(book?.exact)return {longitude:book.longitude,latitude:book.latitude,found:true};
 const city=String(p.city||'').trim().toLocaleLowerCase('ru'),known=mapCities[Object.keys(mapCities).find(c=>c.toLocaleLowerCase('ru')===city)||''];
 const centre:[number,number]=known||(book?[book.longitude,book.latitude]:mapCities['Павлодар']),fallback={longitude:book&&!known?book.longitude:centre[0],latitude:book&&!known?book.latitude:centre[1],found:false};
 if(book&&known&&(book.longitude!==known[0]||book.latitude!==known[1])&&geoDistance([book.longitude,book.latitude],known)<=60000){fallback.longitude=book.longitude;fallback.latitude=book.latitude;}
 if(!cutFlat(p.address))return fallback;
 const stadia=typeof config.STADIA_API_KEY==='string'&&/^[A-Za-z0-9-]{8,128}$/.test(config.STADIA_API_KEY)?config.STADIA_API_KEY:'';
 // A result far from the flat's city is somebody else's street with the same name.
 const near=(lon:number,lat:number)=>Number.isFinite(lon)&&Number.isFinite(lat)&&geoDistance([lon,lat],centre)<=60000;
 const ask=async(url:string)=>{const signal=AbortSignal.timeout?AbortSignal.timeout(6000):undefined;const r=await lookup(url,{headers:{'User-Agent':'ai-arenda/1.0 (rental map)','Accept':'application/json'},signal});return r.ok?await r.json() as Row:null;};
 for(const text of geocodeQueries(p)){
  try{
   if(stadia)try{
    const url=new URL('https://api.stadiamaps.com/geocoding/v1/search');url.searchParams.set('text',text);url.searchParams.set('boundary.country','KZ');url.searchParams.set('focus.point.lon',String(centre[0]));url.searchParams.set('focus.point.lat',String(centre[1]));url.searchParams.set('lang','ru');url.searchParams.set('size','1');url.searchParams.set('api_key',stadia);
    const hit=(await ask(url.toString()))?.features?.[0],[lon,lat]=(hit?.geometry?.coordinates||[]).map(Number);
    // Only a house, a street or a named place counts: the city itself is no pin for a flat.
    if(hit&&['address','street','venue'].includes(hit.properties?.layer)&&near(lon,lat))return {longitude:Number(lon.toFixed(6)),latitude:Number(lat.toFixed(6)),found:true};
   }catch{/* Stadia did not answer: the public search below still tries the same words */}
   const list=await ask('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=kz&accept-language=ru&q='+encodeURIComponent(text)) as Row[]|null,hit=Array.isArray(list)?list[0]:null,lon=Number(hit?.lon),lat=Number(hit?.lat);
   if(near(lon,lat))return {longitude:Number(lon.toFixed(6)),latitude:Number(lat.toFixed(6)),found:true};
  }catch{/* try the next way of saying it */}
 }
 return fallback;
}
async function ownFlat(s:RentalService,role:Role,id:unknown){
 await s.authorizeWorkspace(role,'operations');if(role!=='owner')throw new DomainError('Точку указывает владелец.',403);
 const p=await one(s.db,'SELECT * FROM properties WHERE id=? AND owner_id=?',id,s.userId);if(!p)throw new DomainError('Объект недоступен.',404);return p;
}
export async function geocodeFlat(s:RentalService,role:Role,b:Row,lookup:typeof fetch=fetch,config:GeoConfig={}){
 const p=await ownFlat(s,role,b.propertyId);return findSpot(draftOf(p,b),lookup,config,placeOf(b));
}
// The pin of the flat as the owner sees it in «Адрес»: his own pin while it still matches the address,
// otherwise where the address is (or the city centre, found:false). saved tells which one it is; version is for saving.
export async function flatSpot(s:RentalService,role:Role,b:Row,lookup:typeof fetch=fetch,config:GeoConfig={}){
 const p=await ownFlat(s,role,b.propertyId),draft=draftOf(p,b),l=await one(s.db,'SELECT * FROM property_locations WHERE property_id=?',p.id),version=Number(l?.version||0);
 if(l&&l.address_fingerprint===fingerprint(draft))return {longitude:l.longitude,latitude:l.latitude,found:true,saved:true,version};
 return {...await findSpot(draft,lookup,config,placeOf(b)),saved:false,version};
}
// After a flat is added or its address changes: put it on the map by its address, unless the owner's own pin still
// matches the address. A pin left from the old address (another city, another street) is replaced.
export async function placeFlatByAddress(s:RentalService,role:Role,b:Row,lookup:typeof fetch=fetch,config:GeoConfig={}){
 const p=await ownFlat(s,role,b.propertyId),l=await one(s.db,'SELECT * FROM property_locations WHERE property_id=?',p.id);
 if(l&&l.address_fingerprint===fingerprint(p))return {longitude:l.longitude,latitude:l.latitude,found:true,saved:false,current:true};
 const spot=await findSpot(p,lookup,config,placeOf(b));
 if(!spot.found)return {...spot,saved:false};
 await saveMapPoint(s,role,{propertyId:p.id,longitude:spot.longitude,latitude:spot.latitude,version:Number(l?.version||0),confirmed:true});
 return {...spot,saved:true};
}
// «У вокзала», «рядом с ТРЦ»: a landmark the guest names, as a point in the city he searches, so that the search
// can look around it. Only the landmark's words and the city leave the service. Nothing found, a place outside the
// city or too many questions in an hour: found:false, and the search goes on over the whole city.
export async function findPlace(s:RentalService,b:Row,lookup:typeof fetch=fetch,config:GeoConfig={}){
 await s.requireRole('guest');
 const place=typeof b.place==='string'?b.place.replace(/[^\p{L}\p{N} .«»"-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,60):'';
 const city=Object.keys(mapCities).find(c=>c.toLocaleLowerCase('ru')===String(b.city||'').trim().toLocaleLowerCase('ru'));
 if(!city||place.length<3)return {found:false};
 const time=epoch(),used=await s.db.prepare(`INSERT INTO auth_attempt_limits(key,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING attempts`).bind('place:user:'+s.userId,time+3600,time,time).first<{attempts:number}>();
 if(!used||used.attempts>40)return {found:false};
 const centre=mapCities[city],text=[place,city,'Казахстан'].join(', '),near=(lon:number,lat:number)=>Number.isFinite(lon)&&Number.isFinite(lat)&&geoDistance([lon,lat],centre)<=25000;
 const spot=(lon:number,lat:number,name:unknown)=>({found:true,longitude:Number(lon.toFixed(4)),latitude:Number(lat.toFixed(4)),name:String(name||place).split(',')[0].trim().slice(0,60)||place});
 const stadia=typeof config.STADIA_API_KEY==='string'&&/^[A-Za-z0-9-]{8,128}$/.test(config.STADIA_API_KEY)?config.STADIA_API_KEY:'';
 const ask=async(url:string)=>{const signal=AbortSignal.timeout?AbortSignal.timeout(6000):undefined;const r=await lookup(url,{headers:{'User-Agent':'ai-arenda/1.0 (rental map)','Accept':'application/json'},signal});return r.ok?await r.json() as Row:null;};
 if(stadia)try{
  const url=new URL('https://api.stadiamaps.com/geocoding/v1/search');url.searchParams.set('text',text);url.searchParams.set('boundary.country','KZ');url.searchParams.set('focus.point.lon',String(centre[0]));url.searchParams.set('focus.point.lat',String(centre[1]));url.searchParams.set('lang','ru');url.searchParams.set('size','1');url.searchParams.set('api_key',stadia);
  const hit=(await ask(url.toString()))?.features?.[0],[lon,lat]=(hit?.geometry?.coordinates||[]).map(Number);
  // A named place, a street or a house: the city itself is no landmark.
  if(hit&&['venue','street','address'].includes(hit.properties?.layer)&&near(lon,lat))return spot(lon,lat,hit.properties?.name);
 }catch{/* The public search below tries the same words. */}
 try{
  const list=await ask('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=kz&accept-language=ru&q='+encodeURIComponent(text)) as Row[]|null,hit=Array.isArray(list)?list[0]:null,lon=Number(hit?.lon),lat=Number(hit?.lat);
  if(hit&&!['city','town','administrative','state','country'].includes(String(hit.type||hit.addresstype))&&near(lon,lat))return spot(lon,lat,hit.name||hit.display_name);
 }catch{/* Not found is an answer too. */}
 return {found:false};
}
