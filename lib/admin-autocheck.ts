import {DomainError} from './domain';
import {epoch,uuid,q,one,rows,hash,type Row,type OperationConfig} from './operation-core';
import {decideParticipantReview,RIGHTS_REVIEW} from './participant-security';
import type {RentalService} from './service';
import {hasContacts,MIN_PHOTOS,CURRENT_PROOF} from './listing-rules';
import {photoTwins,twinsNote} from './photo-print';
import {categories,isAuto,isBanquet,isHourlyVenue,isVenue,propertyTypes} from './listings';
import {ownerPrice} from './place-words';
import {stayWords} from './stay-words';
import {reviewPolicy,rightsForAi,settleRightsByAi,sweepIdentities,isSynthetic,type Looks} from './ai-decides';
import type {AIConfig} from './ai';
import {mapCities,geoDistance} from './map-location';
// Q-814: a pin left in the very centre of the city is the map's default point, not the house: the owner saved it unmoved.
export function atCityCentre(city:unknown,lon:unknown,lat:unknown){const c=mapCities[String(city||'').trim()],x=Number(lon),y=Number(lat);return !!c&&Number.isFinite(x)&&Number.isFinite(y)&&lon!==null&&geoDistance([x,y],c)<30;}
export {hasContacts,MIN_PHOTOS};

// The AI administrator's check of a participant review. Every rule is plain and visible to the platform
// administrator: when all of them pass the AI approves by itself, when the participant only has to add
// something (photos, a description, a map point, a name or a photo) the request stays open and the
// participant hears what to add, and anything doubtful (a duplicate address, an odd price, contacts in
// the text, an earlier refusal, an open complaint) waits for the administrator with the reasons.

export type CheckState='ok'|'fix'|'risk';
export type ReviewCheck={key:string;label:string;state:CheckState;note:string};
export type Verdict='approve'|'fix'|'escalate';
export const AI_REVIEWER='ai-administrator';
export const AI_METHOD='ИИ-администратор: проверка по правилам';
export const MIN_DESCRIPTION=80,PRICE_LOW=0.4,PRICE_HIGH=2.5,HISTORY=180*86400,CLEANER_VALID=180*86400,RECHECK=600;

const STREET_WORDS=new Set(['ул','улица','пр','проспект','мкр','микрорайон','д','дом','г','город']);
export function normalAddress(city:string,address:string){
 const clean=(s:string)=>s.toLowerCase().replace(/ё/g,'е').split(/[^a-zа-я0-9]+/).filter(w=>w&&!STREET_WORDS.has(w)).join(' ');
 return clean(city)+'|'+clean(address);
}
const median=(n:number[])=>{const s=[...n].sort((a,b)=>a-b),m=s.length>>1;return s.length?(s.length%2?s[m]:(s[m-1]+s[m])/2):0;};
const money=(n:number)=>Math.round(n).toLocaleString('ru-RU').replace(/ /g,' ')+' ₸';

export type FlatFacts={kind?:string;description:string;title:string;photos:number;mapped:boolean;price:number;comparable:number[];duplicateAddress:boolean;rejectedBefore:number;openComplaints:number;rights?:number;rightsKind?:string;identity?:number;twins?:string;unlisted?:string};
// Pure: the rules for an owner and the flat they want to show guests.
export function flatChecks(f:FlatFacts):ReviewCheck[]{
 const checks:ReviewCheck[]=[];
 // In the words of the kind (thread «Формы под каждый тип», 2026-11-28): a car wash is priced by its services and
 // compared with other car washes, and it is «Место не проверено», never «Жильё».
 const kind=f.kind||'',w=stayWords(kind),venue=isVenue(kind),name=propertyTypes[kind as keyof typeof propertyTypes]||'';
 const priceWord=isBanquet(kind)?'Цена на гостя':isAuto(kind)?'Самая дешёвая услуга':isHourlyVenue(kind)?'Цена часа':'Цена',among=venue&&name?' в городе среди мест типа «'+name+'»':' в городе';
 const len=f.description.trim().length;
 checks.push({key:'description',label:'Описание',state:len>=MIN_DESCRIPTION?'ok':'fix',note:len>=MIN_DESCRIPTION?'Описание есть':'Описание короче '+MIN_DESCRIPTION+' знаков, допишите пару предложений '+(venue?'о месте':'о жилье')});
 checks.push({key:'photos',label:'Фото',state:f.photos>=MIN_PHOTOS?'ok':'fix',note:f.photos>=MIN_PHOTOS?'Фото: '+f.photos:'Фото: '+f.photos+', нужно не меньше '+MIN_PHOTOS});
 checks.push({key:'map',label:'Точка на карте',state:f.mapped?'ok':'fix',note:f.mapped?'Точка на карте есть':venue?'Не нашли здание по адресу на карте: откройте объект → «Адрес», проверьте адрес и передвиньте карту так, чтобы метка стояла на здании':'Не нашли дом по адресу на карте: откройте карточку объекта → «Настройки» → «Объявление» → «Адрес», проверьте адрес и передвиньте карту так, чтобы метка стояла на доме'});
 if(f.comparable.length>=3){const m=median(f.comparable),ratio=f.price/m,odd=ratio<PRICE_LOW||ratio>PRICE_HIGH;
  checks.push({key:'price',label:'Цена',state:odd?'risk':'ok',note:(odd?priceWord+' '+money(f.price)+' сильно '+(ratio<1?'ниже':'выше')+' обычной'+among:priceWord+' '+money(f.price)+' в пределах рынка')+' (обычно '+money(m)+')'});}
 else checks.push({key:'price',label:'Цена',state:f.price>0?'ok':'risk',note:f.price>0?priceWord+' '+money(f.price)+', сравнить пока не с чем':venue?priceWord+' не указана':'Цена не указана'});
 // The same photo on a home of another owner (lib/photo-print.ts): stolen photos are the first sign of a fake home.
 if(f.twins!==undefined)checks.push({key:'photo-twins',label:'Фото не повторяются',state:f.twins?'risk':'ok',note:f.twins||'Фото не повторяют другие объекты'});
 checks.push({key:'address',label:'Адрес',state:f.duplicateAddress?'risk':'ok',note:f.duplicateAddress?(venue?'Такой же адрес уже у объекта другого владельца':'Такой же адрес уже у жилья другого владельца'):'Адрес не повторяется'});
 const contacts=hasContacts(f.title+' '+f.description);
 checks.push({key:'contacts',label:'Текст',state:contacts?'risk':'ok',note:contacts?'В тексте телефон, ссылка или просьба оплатить напрямую':'Нет контактов и оплаты мимо сервиса'});
 // The right to let the place (lib/property-rights.ts): a photo of the title, or of the notarised consent to sublet.
 // Older callers that do not know the rights pass nothing and are not asked for them.
 // Not required (owner's decision 2026-11-22): without it the place is shown as «Жильё не проверено», so it is never «fix».
 if(f.rights!==undefined)checks.push({key:'rights',label:'Право сдавать',state:'ok',note:f.rights>0?(f.rightsKind==='sublease'?'Приложены договор аренды и согласие собственника на субаренду: сверит администратор, после этого будет «'+w.checked+'»':'Приложен документ о праве собственности: сверит администратор, после этого будет «'+w.checked+'»'):'Документа о праве нет: гости увидят «'+w.unchecked+'». Приложить его можно в любой момент'});
 if(f.identity!==undefined)checks.push(identityCheck(f.identity));
 // Q-1038: taken off the map by an administrator is not a failed check: the admin sees when and why, as its own row.
 if(f.unlisted)checks.push({key:'unlisted',label:'Снято с показа',state:'risk',note:f.unlisted});
 checks.push({key:'history',label:'История владельца',state:f.rejectedBefore||f.openComplaints?'risk':'ok',note:f.rejectedBefore?'Раньше проверка уже не проходила':f.openComplaints?'Открытые жалобы гостей: '+f.openComplaints:'Отказов и жалоб нет'});
 return checks;
}
// The photo of the ID card (lib/identity-docs.ts): a person compares it with the profile.
const identityCheck=(n:number):ReviewCheck=>({key:'identity',label:'Удостоверение',state:'ok',note:n>0?'Приложено фото удостоверения личности: сверит администратор':'Удостоверения нет: другие участники увидят «Личность не подтверждена». Одобрить можно.'});
export type CleanerFacts={name:string;avatar:boolean;rejectedBefore:number;openComplaints:number;identity?:number};
// Pure: the rules for a cleaner. Every assignment is still agreed by the flat's owner.
export function cleanerChecks(f:CleanerFacts):ReviewCheck[]{
 const named=f.name.trim().replace(/[^A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/g,'').length>=2&&!/^(гость|пользователь|user|guest|исполнитель)$/i.test(f.name.trim());
 return [
  {key:'name',label:'Имя',state:named?'ok':'fix',note:named?'Имя указано':'Укажите настоящее имя в профиле'},
  {key:'avatar',label:'Фото профиля',state:f.avatar?'ok':'fix',note:f.avatar?'Фото профиля есть':'Добавьте фото профиля, чтобы владелец узнал вас у двери'},
  ...(f.identity!==undefined?[identityCheck(f.identity)]:[]),
  {key:'history',label:'История',state:f.rejectedBefore||f.openComplaints?'risk':'ok',note:f.rejectedBefore?'Раньше проверка уже не проходила':f.openComplaints?'Открытые жалобы владельцев: '+f.openComplaints:'Отказов и жалоб нет'}
 ];
}
// «Раньше проверка уже не проходила» alone does not send a request to a person while something is still missing (Q-353):
// the participant first gets the list of what is left; only a complete request with that history goes to the admin.
const pastRefusal=(c:ReviewCheck)=>c.key==='history'&&c.note==='Раньше проверка уже не проходила';
export function verdictOf(checks:ReviewCheck[]):Verdict{
 if(checks.some(c=>c.state==='risk'&&!pastRefusal(c)))return 'escalate';
 if(checks.some(c=>c.state==='fix'))return 'fix';
 return checks.some(c=>c.state==='risk')?'escalate':'approve';
}
export function checksSummary(checks:ReviewCheck[],states:CheckState[]){return checks.filter(c=>states.includes(c.state)).map(c=>c.note).join('; ');}

const KIND_SQL="COALESCE(json_extract(d.details,'$.type'),'apartment')";
// The price an owner and a guest see for each place (lib/place-words.ts ownerPrice), not the stored day price, which is
// only technical for a place taken by the hour.
async function placePrices(db:D1Database,where:string,args:unknown[]):Promise<{kind:string;amount:number}[]>{
 return (await rows(db,`SELECT p.price,${KIND_SQL} kind,COALESCE(d.details,'{}') details,pp.hourly_price,pp.extra_guest_price FROM properties p LEFT JOIN property_details d ON d.property_id=p.id LEFT JOIN property_policies pp ON pp.property_id=p.id WHERE ${where}`,...args)).map(r=>{
  let details:Row={};try{details=JSON.parse(String(r.details||'{}'));}catch{}
  return {kind:String(r.kind),amount:ownerPrice({price:r.price,details:{...details,type:String(r.kind)},policy:{hourly_price:r.hourly_price,extra_guest_price:r.extra_guest_price}}).amount};
 });
}
async function flatFacts(db:D1Database,review:Row):Promise<FlatFacts|null>{
 const p=await one(db,`SELECT p.*,COALESCE(json_array_length(d.photos),0) photos,EXISTS(SELECT 1 FROM property_locations l WHERE l.property_id=p.id AND l.address_fingerprint=COALESCE(p.city,'')||'|'||COALESCE(p.district,'')||'|'||COALESCE(p.address,'')) mapped,(SELECT l.longitude FROM property_locations l WHERE l.property_id=p.id) pin_lon,(SELECT l.latitude FROM property_locations l WHERE l.property_id=p.id) pin_lat FROM properties p LEFT JOIN property_details d ON d.property_id=p.id WHERE p.id=?`,review.property_id);
 if(!p)return null;
 // The price of the kind, against places of the same kind: a car wash by its cheapest service among car washes, a
 // bath by its hour among baths, a hall per guest among halls, a home by its day among homes with as many rooms.
 const own=await placePrices(db,'p.id=?',[p.id]),kind=own[0]?.kind||'apartment',stays=categories.stay.types.map(t=>"'"+t+"'").join(',');
 const others=(where:string,args:unknown[])=>placePrices(db,"p.city=? AND p.published=1 AND p.demo_owner IS NULL AND p.archived_at IS NULL AND p.id<>? AND "+where+' LIMIT 200',[p.city,p.id,...args]).then(list=>list.map(x=>x.amount).filter(n=>n>0));
 let comparable=isVenue(kind)?await others(KIND_SQL+'=?',[kind]):await others(KIND_SQL+' IN ('+stays+') AND p.rooms=?',[p.rooms]);
 if(comparable.length<3&&!isVenue(kind))comparable=await others(KIND_SQL+' IN ('+stays+')',[]);
 const mine=normalAddress(p.city,p.address),neighbours=await rows(db,'SELECT city,address FROM properties WHERE owner_id<>? AND demo_owner IS NULL AND archived_at IS NULL AND city=? LIMIT 2000',p.owner_id,p.city);
 // Q-1038: «Снято с показа администратором» (lib/account-restrictions.ts UNLISTED_METHOD) is not counted as a refused check.
 const unlisted=await one(db,"SELECT reviewed_at,notes FROM participant_reviews WHERE property_id=? AND role='owner' AND status='rejected' AND method=? AND reviewed_at>COALESCE((SELECT MAX(r.reviewed_at) FROM participant_reviews r WHERE r.property_id=? AND r.status='approved'),0) ORDER BY reviewed_at DESC LIMIT 1",p.id,UNLISTED,p.id);
 const history=await one(db,"SELECT (SELECT COUNT(*) FROM participant_reviews WHERE user_id=? AND role='owner' AND status='rejected' AND COALESCE(method,'')<>'"+UNLISTED+"' AND reviewed_at>?) rejected,(SELECT COUNT(*) FROM administrator_issues WHERE owner_id=? AND opened_role='guest' AND status<>'resolved') complaints",p.owner_id,epoch()-HISTORY,p.owner_id);
 const rights=await one(db,'SELECT kind,COUNT(*) n FROM property_right_docs WHERE property_id=? AND '+CURRENT_PROOF+' GROUP BY kind ORDER BY MAX(created_at) DESC LIMIT 1',p.id);
 return {kind,description:p.description||'',title:p.title||'',photos:p.photos,mapped:!!p.mapped&&!atCityCentre(p.city,p.pin_lon,p.pin_lat),price:own[0]?.amount??p.price,comparable,duplicateAddress:neighbours.some(o=>normalAddress(o.city,o.address)===mine),rejectedBefore:history?.rejected||0,openComplaints:history?.complaints||0,rights:Number(rights?.n)||0,rightsKind:rights?.kind||'',twins:await (async()=>{const t=await photoTwins(db,p.id);return t.length?twinsNote(t):'';})(),identity:Number((await one(db,'SELECT COUNT(*) n FROM identity_docs WHERE user_id=?',p.owner_id))?.n)||0,...(unlisted?{unlisted:unlistedNote(Number(unlisted.reviewed_at),String(unlisted.notes||''))}:{})};
}
const UNLISTED='Снято с показа администратором';
export function unlistedNote(at:number,why:string){const d=new Date((at+5*3600)*1000),p=(n:number)=>String(n).padStart(2,'0');
 return 'Снято с показа '+p(d.getUTCDate())+'.'+p(d.getUTCMonth()+1)+' '+p(d.getUTCHours())+':'+p(d.getUTCMinutes())+(why.trim()?': '+why.trim().replace(/[\s.!?…]+$/,''):'')+'. Что исправлено, владелец не написал: уточните в чате.';}
async function cleanerFacts(db:D1Database,review:Row):Promise<CleanerFacts|null>{
 const p=await one(db,"SELECT p.name,d.avatar_id,(SELECT COUNT(*) FROM participant_reviews r WHERE r.user_id=p.id AND r.role='cleaner' AND r.status='rejected' AND r.reviewed_at>?) rejected,(SELECT COUNT(*) FROM administrator_issues i WHERE i.other_user=p.id AND i.other_role='cleaner' AND i.status<>'resolved') complaints FROM profiles p LEFT JOIN profile_details d ON d.user_id=p.id WHERE p.id=?",epoch()-HISTORY,review.user_id);
 const id=await one(db,'SELECT COUNT(*) n FROM identity_docs WHERE user_id=?',review.user_id);
 return p?{name:p.name||'',avatar:!!p.avatar_id,rejectedBefore:p.rejected||0,openComplaints:p.complaints||0,identity:Number(id?.n)||0}:null;
}
export async function reviewChecks(db:D1Database,review:Row):Promise<ReviewCheck[]|null>{
 if(review.role==='owner'&&review.property_id){const f=await flatFacts(db,review);if(!f)return null;
  // A review of the document alone (the place is approved and shown already): what the place lacks is not asked again,
  // otherwise the review waits on the owner and the administrator never hears of the document.
  const checks=flatChecks(f);return String(review.reference||'').startsWith(RIGHTS_REVIEW)?checks.filter(c=>c.state!=='fix'):checks;}
 if(review.role==='cleaner'){const f=await cleanerFacts(db,review);return f&&cleanerChecks(f);}
 return null;
}
const admins=(config:{PLATFORM_ADMIN_IDS?:string})=>typeof config.PLATFORM_ADMIN_IDS==='string'?config.PLATFORM_ADMIN_IDS.split(',').map(v=>v.trim()).filter(Boolean):[];
const note=(db:D1Database,user:string,body:string,dedupe:string,at:number)=>q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),user,body,dedupe,at);

// Checks one pending review and acts on it. Safe to repeat: decisions are versioned and notices are deduplicated.
type ReviewConfig=OperationConfig&AIConfig&{PLATFORM_ADMIN_IDS?:string};
// looks: how many photo looks the model may still be asked for now. A participant's own request (lib/participant-security.ts)
// passes none, so nobody waits 30 seconds for the model: a request with a document is then decided by the next sweep.
export async function autoReview(db:D1Database,reviewId:string,config:ReviewConfig={},looks:Looks={left:0}):Promise<Verdict|null>{
 const review=await one(db,"SELECT r.*,p.title,u.name,(SELECT json_extract(details,'$.type') FROM property_details WHERE property_id=r.property_id) property_type FROM participant_reviews r LEFT JOIN properties p ON p.id=r.property_id LEFT JOIN profiles u ON u.id=r.user_id WHERE r.id=? AND r.status='pending'",reviewId);
 if(!review)return null;
 const checks=await reviewChecks(db,review);if(!checks)return null;
 let verdict=verdictOf(checks);const at=epoch(),policy=await reviewPolicy(db);
 // Test participants (profiles.synthetic) are approved at once, whatever the administrator chose (Дулат, 2026-12-13:
 // «подтверждай тестовые объекты без задержек»): they live in a closed world, so a doubt (the shared test address, an
 // earlier refusal) must not stop the run through every role. What only they can add («fix») still waits for them.
 const synthetic=await isSynthetic(db,review.user_id),auto=policy.auto||synthetic,decides=policy.decides||synthetic;
 if(synthetic&&verdict==='escalate'){verdict=checks.some(c=>c.state==='fix')?'fix':'approve';checks.push({key:'synthetic',label:'Тестовый участник',state:'ok',note:'Тестовый участник: сомнения не держат заявку'});}
 // «ИИ решает сам»: a document attached to the request is looked at by the AI first; a doubtful one goes to a person.
 const docs=decides&&verdict==='approve'?await rightsForAi(db,review,config,looks):{state:'none' as const,notes:[]};
 if(docs.state==='later')return null;
 if(docs.state==='risk'){for(const n of docs.notes)checks.push({key:'rights-ai',label:'Документ о праве',state:'risk',note:n});verdict='escalate';}
 else if(docs.state==='ok')checks.push({key:'rights-ai',label:'Документ о праве',state:'ok',note:docs.notes.join('; ')});
 await q(db,"UPDATE participant_reviews SET ai_verdict=?,ai_checks=?,ai_checked_at=? WHERE id=? AND status='pending'",verdict,JSON.stringify(checks),at,reviewId).run();
 const what=review.role==='owner'?stayWords(review.property_type).place+' «'+(review.title||'без названия')+'»':'Анкета исполнителя «'+(review.name||'без имени')+'»';
 // Owners and cleaners are approved by the AI only when the administrator chose «ИИ решает сам»; otherwise a person looks.
 if(auto&&verdict==='approve'&&(decides||!['owner','cleaner'].includes(review.role))){
  try{await decideParticipantReview({db,userId:AI_REVIEWER} as unknown as RentalService,{id:reviewId,status:'approved',method:AI_METHOD,notes:'Все правила пройдены: '+checksSummary(checks,['ok']),validUntil:review.role==='cleaner'?new Date((at+CLEANER_VALID)*1000).toISOString():undefined,expectedVersion:review.version},true);
   if(docs.state==='ok'&&review.property_id)await settleRightsByAi(db,review.property_id,AI_REVIEWER,config,docs.ids);
   return verdict;}
  catch(e){if(!(e instanceof DomainError))throw e;
   // The request no longer matches the flat (address changed) or was decided meanwhile: never leave it hidden.
   checks.push({key:'stale',label:'Заявка',state:'risk',note:e.message});
   await q(db,"UPDATE participant_reviews SET ai_verdict='escalate',ai_checks=? WHERE id=? AND status='pending'",JSON.stringify(checks),reviewId).run();
   const list=admins(config);if(list.length)await db.batch(list.map(admin=>note(db,admin,what+' ждёт проверки. ИИ не смог одобрить: '+e.message+' Управление сервисом → Работа → Проверки.','admin:review:'+reviewId+':'+admin,at)));
   return 'escalate';
  }
 }
 // What is missing is told to the person in any case: with the automatic check off, an admin decides, but the owner
 // should not wait in silence for something only they can add.
 if(verdict==='fix'){
  const missing=checks.filter(c=>c.state==='fix'),tag=(await hash(missing.map(c=>c.key).join(','))).slice(0,8);
  // Q-355: the owner of several objects hears which one, and the row opens it (the object's id ends the key).
  const whose=review.role==='owner'&&review.property_id?'«'+(review.title||'Без названия')+'»: ':'';
  await note(db,review.user_id,whose+(whose?'чтобы':'Чтобы')+' пройти проверку, осталось: '+missing.map(c=>c.note.charAt(0).toLowerCase()+c.note.slice(1)).join('; ')+(auto?'. ИИ-администратор проверит снова сам.':'. После правки заявку посмотрит администратор.'),review.role+':review-fix:'+reviewId+':'+tag+(whose?':'+review.property_id:''),at).run();
  if(auto)return verdict;
 }
 const list=admins(config);if(list.length){
  const noRights=!!checks.find(c=>c.key==='rights')?.note.startsWith('Документа о праве нет'),noId=!!checks.find(c=>c.key==='identity')?.note.startsWith('Удостоверения нет');
  const kind=review.property_type||'',papers=[noRights?'документа о праве нет (будет «'+stayWords(kind).unchecked+'»)':'документ о праве приложен',noId?'удостоверения нет (личность будет «не подтверждена»)':'удостоверение приложено'];
  const reason=verdict==='escalate'?'ИИ просит вашего решения: '+checksSummary(checks,['risk']):verdict==='fix'?'Не хватает: '+checksSummary(checks,['fix']):review.role==='owner'?'Правила пройдены, '+papers.join(', ')+'. Проверьте поля, фото и описание'+(noRights&&noId?'':', сверьте ФИО с владельцем и получателем Kaspi')+' и решите':'Правила пройдены, '+papers[1]+'. '+(noId?'Проверьте анкету и решите':'Сверьте его с профилем и решите');
  await db.batch(list.map(admin=>note(db,admin,what+' ждёт проверки. '+reason+'. Управление сервисом → Работа → Проверки.','admin:review:'+reviewId+':'+admin,at)));
 }
 return verdict;
}
// Scheduler sweep: new requests nobody checked yet and requests waiting on the participant to add something.
// With «ИИ решает сам» the sweep also looks at the IDs waiting, at most LOOKS photo sets a run.
export const LOOKS=4;
export async function sweepReviews(db:D1Database,config:ReviewConfig={},lookCount=LOOKS){
 const pending=await rows(db,"SELECT id FROM participant_reviews WHERE status='pending' AND role IN ('owner','cleaner') AND (ai_checked_at IS NULL OR (ai_verdict='fix' AND ai_checked_at<? AND created_at>?)) ORDER BY created_at LIMIT 20",epoch()-RECHECK,epoch()-14*86400);
 // Test requests checked before they were approved at once (or that a person left waiting): picked again, a batch a sweep.
 const tests=await rows(db,"SELECT r.id FROM participant_reviews r JOIN profiles p ON p.id=r.user_id WHERE r.status='pending' AND r.role IN ('owner','cleaner') AND p.synthetic=1 AND r.ai_verdict IN ('approve','escalate') AND r.ai_checked_at<? ORDER BY r.created_at LIMIT 50",epoch()-RECHECK);
 const result:Record<string,number>={approve:0,fix:0,escalate:0},looks={left:lookCount};
 for(const r of [...pending,...tests]){const v=await autoReview(db,r.id,config,looks);if(v)result[v]++;}
 const ids=await sweepIdentities(db,config,looks,AI_REVIEWER);
 return {...result,ids:ids.confirmed};
}
