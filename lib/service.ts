import {kmBetween} from './cleaner-terms';
import {formatTitle} from './listing-title';
import {classOfRow} from './stay-class';
import {wordsOf,venueOr,TYPE_SQL} from './stay-words';
import {unreadyNote} from './unready';
import {reliabilityFor} from './reliability';
import {CHECKIN_LEAD_SECONDS,checkinOpensAt,checkinOpensLabel} from './checkin-window';
import {arrivalSteps,arrivalCodes,busyAround} from './arrival-ready';
import {afterReady,allowEarlyCheckin,extendCleaningBefore,shiftedStay,shiftReason,SHIFT_CHOICES,SHIFT_LIMIT} from './arrival-shift';
import {assessBookingRisk,riskSignals,saveRiskSql,riskLabel,riskFromRow} from './booking-risk';
import { DomainError, required, number, interval, quote, roles, assistantReply, type Role } from './domain';
import {accountHelp} from './account-help';
import { ratingsFor } from './stay-reviews';
import { markDeals } from './price-deal';
import { generateAnswer, assistantContext, type AIConfig,type AIToolExecutor } from './ai';
import { operationOverview } from './operations';
import { defaultPolicy,publicPolicy,policyInput,rentalPrice,placePrice,changeRentalPrice,mandateActive ,withGuests,hallRate,withRepeatDiscount,tooSoon,prepSeconds,prepWords} from './rental-policy';
import { parseRole,commandRole } from './access';
import {assistantBrief,defaultAssistantSettings} from './assistant';
import {defaultAccountSettings,accountSettingsInput,userSearchInput} from './account';
import {approvalCards} from './approvals';
import {hasContacts,hasContactWays,MIN_PHOTOS} from './listing-rules';
import {phoneOpens} from './chat-guard';
import {listingInput,jpegInput,propertyStatus,ownerHiddenStatus,cleanerStatus,categories,kindCategory,isAuto,isBanquet,isBath,isHourlyVenue,isVenue,occasions,occasionLabel,searchCategory} from './listings';
import {mediaKey,dataUrlBytes,mediaData} from './media-store';
import {CANCELLED_AFTER_ARRIVAL,NOT_LET_IN} from './stay-result';
import {readAdministratorState} from './administrator';
import {recordFinance,migrateFinanceEntity} from './finance';
import {payoutOf,payoutPhoneText,payChange} from './payout';
import {prepaySum,prepayLabel,prepayState,dueNow,payoutOpen,prepayOf} from './prepay';
import {placePrepay} from './prepay-db';
import {requireEvidence} from './evidence';
import {hash as operationHash} from './operation-core';
import {silenceSolved} from './silence-solved';
import {assertCalendarAvailable} from './external-calendar';
import {gapError} from './cleaning-gap';
import {cancellationTerms} from './cancellation';
import {sameWorldSql} from './synthetic';
import {assertPilotAllowed,cleanerAdmission,readPilotPolicy,pilotPropertyVisibleSql} from './pilot-governance';
import {mapCities} from './map-location';
import {publicPoint} from './map-workspace';
import {streetAddress} from './job-place';
import {createAIBudgetLifecycle} from './ai-budget';
import {aiDataPermission} from './ai-data-permission';
import {splitScreen,withScreen} from './assistant-screens';
import {administratorSearch,isPropertySearch,isSearchRefinement,mayNeedCatalog,previousAdministratorSearch} from './administrator-search';
import {readAdministratorProcesses,processReadIntent} from './administrator-process-read';
import {keysAnswer,keysQuestion} from './stay-path';
import {nowCardWhen} from './now-card';
import {accrueCommission,accrueAiBookingFee,recalcCommission} from './platform-billing';
import {offerPriceAdvice,ownerPriceSuggestions,decidePriceSuggestion} from './price-advice';
import {guestStayOffers,decideStayOffer} from './stay-offers';
import {guestFavorites} from './favorites';
import {staffPlaces} from './staff';
import {baysFor,bookingStarts,cardOf} from './bays';
import {bayPlan} from './bay-plan';
import {cleanerOffers} from './dispatch';
import {ownerClosedDays,ownerPlatformBusy} from './closed-days';
import {homePlaces,homeDeals} from './home-order';
import {homeOrderOf,homeCancel,tenge,HOME_DAMAGE_WINDOW} from './home-cleaning';
import {reportNamesFit,REPORT_NO_REMARKS,reportWithProblem} from './cleaning-report';
import {venuesFor} from './venue';
import {bedsFor,bedsOf,freeRooms,holdBeds,leadOf,pickRoom,roomCounts,roomState,roomsInside,roomsOf} from './room-units';
import {personSearch} from './phone-search';
import {carClassInput,carInput,freeStarts,minutesWords,serviceLine,serviceNamed,serviceQuote} from './venue-services';
import {showWaiting} from './show-waiting';
import {ownerForecasts,decideForecast} from './load-forecast';
import {ownerListingTips,decideListingTip} from './listing-quality';
import {ownerCleaningTips,decideCleaningTip} from './cleaning-price';
import {releaseStatements,releaseWindow} from './overdue-cleaning';
import {lateUntil,LATE_OPENS,noShowOpensAt,NO_SHOW_AFTER} from './late-arrival';
import {closeNoShow,similarFree,similarText} from './stay-watch';
import {reportNotLetIn,BLOCKED_TEXT,UNLISTED_METHOD} from './account-restrictions';
import {guaranteeReason,GUARANTEE_WAIT} from './guarantee-text';
import {notLetInWaitedSql,guaranteeOptions} from './checkin-guarantee';
import {verifiedPlaceSql} from './property-rights';
import {identityOf} from './identity-docs';
import {ruleFor,minutesLabel} from './decision-rules';
import {ownerWindows,decideCalendarWindow,openWindowFor,openWindowsFor,openWindowsIn,windowAt,windowQuote} from './calendar-windows';
import {languageOf} from './user-language';
import {cleaningWindow,movedNote} from './night-hours';
import {venueHours,venueHoursInput,sessionAt,fitsHours,hallTimesText,bathHoursText} from './venue-hours';
import {changeAsk,changeAnswered} from './change-words';
import {recordSpan} from './record-span';

type Row = Record<string, any>;
// The number is confirmed by SMS only once an SMS provider is connected (lib/sms.ts smsReady); until then nobody is asked to.
const SMS_CONFIRM = false;
const now = () => Math.floor(Date.now() / 1000);
const id = () => crypto.randomUUID();
const clockLabel=(at:number)=>new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(at*1000));
const HISTORY_TABLES=['bookings','cleaning_jobs','finance_entries','platform_commissions','access_receipts','administrator_issues','administrator_tasks','matching_offers','review_property_bindings'];
// How a car place is run (lib/bay-plan.ts), from its card; null for any other place.
async function autoPlan(db:D1Database,propertyId:string){
  const lead=await leadOf(db,propertyId),row=await db.prepare('SELECT details FROM property_details WHERE property_id=?').bind(lead).first<Row>();
  let details:Row={};try{details=JSON.parse(String(row?.details||'{}'))||{};}catch{/* no details */}
  return isAuto(details.type)?bayPlan(details,(await roomsOf(db,lead)).length):null;
}
const SETTINGS_TABLES=['property_details','property_locations','property_operations','property_policies','operation_rules','matching_preferences','property_access','calendar_exports','property_import_links','guest_favorites','property_staff','venue_halls','room_units','bay_live'];
// How far a stay may move its cleaning while the assigned cleaner keeps it: a late checkout or a few extra hours, not another day.
const KEEP_SHIFT=3*3600;
// The owner's Kaspi number is the owner's phone as a rule. Before the phone opens (a day before the check-in) a guest
// who prepays gets only the Kaspi pay link when the owner gave one; without a link the number is needed to pay at all.
const guestPayout=(pay:Row,open:boolean)=>open||!pay.link?pay:{...pay,phone:''};
// The phone of the other side of a booking opens a day before the check-in of a confirmed booking (lib/chat-guard.ts phoneOpens).
const PHONE_OPEN_SQL="(b.status='completed' OR (b.status='confirmed' AND CAST(strftime('%s','now') AS INTEGER)>=b.start-86400))";
// Q-805: one text for every role: a cleaner or an owner has no check-in to wait for.
// Q-816: the level of the risk says why in one or two reasons, so a new owner is not scared by a bare «Риск средний».
const riskWhy=(risk:{level:'low'|'medium'|'high';reasons?:string[]})=>{const why=risk.level==='low'?[]:(risk.reasons||[]).filter(r=>r!=='телефон подтверждён'&&!/без замечаний$/.test(r)).slice(0,2);return riskLabel[risk.level]+(why.length?': '+why.join(', '):'');};
const PROFILE_CONTACTS='Уберите из профиля телефон, ссылки и мессенджеры: участники связываются через чат сервиса.';
// What a kind of place is sold by, the same for a new booking and for a change of one (audit of 2026-11-22): a bath or
// a sauna by the hour only, a banquet hall or a cafe only by the lunch or the evening of one day, by the Kazakhstan clock.
// One card per lead (lib/room-units.ts): the first of its rooms found stands for it, with the count of rooms found.
export function collapseRooms(items:Row[],leads:Map<string,string>,counts:Map<string,number>,timed:boolean){
  const seen=new Map<string,Row>(),out:Row[]=[];
  for(const row of items){
    const {room_lead:_lead,...p}=row,lead=leads.get(String(p.id))||String(p.id),total=counts.get(lead)||1;
    if(total<2){out.push(p);continue;}
    const first=seen.get(lead);
    if(first){if(timed)first.units.free++;continue;}
    const card={...p,lead,units:timed?{total,free:1}:{total}};seen.set(lead,card);out.push(card);
  }
  return out;
}
// A company on a card of several beds or rooms: the card stays only when enough of them are free, and its price is
// that of one times as many as the company needs (bookingQuote prices it the same way).
export function sharedBeds(items:Row[],guests:number){
  return items.flatMap(p=>{
    const beds=bedsFor(Number(p.capacity)||1,guests);if(beds<2)return [p];
    if(p.units&&p.units.free!==undefined&&p.units.free<beds)return [];
    return [p.estimate?{...p,estimate:{...p.estimate,amount:p.estimate.amount*beds,rate:p.estimate.rate*beds,beds}}:p];
  });
}
/** The guest said «Я оплатил» and the owner has not answered yet: the transfer is «на проверке». */
export const onReview=(terms:Row|null|undefined)=>!!(terms?.payment_reported_at||terms?.deposit_reported_at);
// `stored`: the place's own «Время работы» (property_policies.venue_hours, lib/venue-hours.ts).
export function kindMode(kind:string,mode:unknown,start:number,end:number,stored?:unknown){
  if(isHourlyVenue(kind)){
    if(mode!==undefined&&mode!==null&&mode!==''&&mode!=='hourly')throw new DomainError(isBath(kind)?'Баню и сауну бронируют по часам.':'Это место бронируют по часам.');
    const hours=venueHours(kind,stored);if(hours&&!fitsHours(hours,start,end))throw new DomainError(bathHoursText(hours));
    return 'hourly';
  }
  if(isBanquet(kind)){
    // A hall is taken for one of its own times of events: «Той 15:00–24:00», «Поминки, 1-й заход 12:00–13:30»…
    const hours=venueHours(kind,stored)!;
    if((mode!==undefined&&mode!==null&&mode!==''&&mode!=='daily')||!sessionAt(hours,start,end))throw new DomainError(hallTimesText(hours));
    return 'daily';
  }
  return mode||'daily';
}
// The address a guest agreed to while the owner's new one is checked or offered (publication audit 2026-11-22):
// the guest's card shows it, and the new one only once it is offered to accept.
const agreedOf=(b:Row)=>{try{return b.agreed_row?JSON.parse(b.agreed_row):null;}catch{return null;}};
function agreedFor(b:Row):Row{const a=agreedOf(b);if(!a)return {agreed_row:undefined};return {agreed_row:undefined,city:a.city,district:a.district,address_change:{state:a.state,next:a.state==='offered'&&b.status==='confirmed'?[b.city,b.address].filter(Boolean).join(', '):null}};}
// A finished visit to a loft, a field or a car bay with its own staff keeps the break after it (occupied_until is set at the checkout):
// the place reopens by itself, but not before its staff has had the break. Homes and baths reopen as before.
const QUICK_TYPES=['leisure','sport','auto'].flatMap(c=>(categories as Record<string,{types:string[]}>)[c].types).map(t=>"'"+t+"'").join(',');
const quickDone=(b:string)=>`(${b}status='completed' AND ${b}occupied_until>? AND EXISTS(SELECT 1 FROM properties q JOIN property_details qd ON qd.property_id=q.id WHERE q.id=${b}property_id AND q.own_staff=1 AND json_extract(qd.details,'$.type') IN (${QUICK_TYPES})))`;
export class RentalService {
  constructor(public db: D1Database, public userId: string, private execution?:{propertyId:string;policyVersion:number}) {}
  // Set by the AI administrator when a clean report waited a day for the owner (Q-457): the cleaner is told who accepted.
  silentAccept=false;
  query(sql: string, ...args: any[]) { return this.db.prepare(sql).bind(...args); }
  async one(sql: string, ...args: any[]) { return this.query(sql, ...args).first<Row>(); }
  async all(sql: string, ...args: any[]) { return (await this.query(sql, ...args).all<Row>()).results; }
  async profile() { return this.one(`SELECT p.*,d.avatar_id,d.work_status,COALESCE(d.version,0) profile_version,COALESCE(x.bio,'') bio,COALESCE(x.languages,'') languages,COALESCE(x.avatar_visibility,'participants') avatar_visibility,COALESCE(x.show_presence,1) show_presence,COALESCE(x.show_receipts,1) show_receipts,(SELECT kind FROM account_restrictions r WHERE r.user_id=p.id) restriction FROM profiles p LEFT JOIN profile_details d ON d.user_id=p.id LEFT JOIN profile_preferences x ON x.user_id=p.id WHERE p.id=?`, this.userId); }
  async uploadMedia(body:Row,bucket?:R2Bucket){
    if(!await this.profile())throw new DomainError('Сначала заполните профиль.',403);
    if(body.kind==='property')await this.requireRole('owner');
    await this.query("DELETE FROM media WHERE user_id=? AND created_at<? AND NOT EXISTS(SELECT 1 FROM property_details d,json_each(d.photos) f WHERE f.value=media.id) AND NOT EXISTS(SELECT 1 FROM profile_details d WHERE d.avatar_id=media.id)",this.userId,now()-86400).run();
    const image=jpegInput(body.data,body.kind),mediaId=id(),key=bucket&&body.kind==='property'?mediaKey(mediaId):'';
    if(key)await bucket!.put(key,dataUrlBytes(image.data),{httpMetadata:{contentType:'image/jpeg'}});
    const r=await this.query('INSERT INTO media(id,user_id,kind,data,width,height,bytes,created_at,object_key) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM media WHERE user_id=?)<100',mediaId,this.userId,body.kind,key?'':image.data,image.width,image.height,image.bytes,now(),key,this.userId).run();
    if(!r.meta.changes){if(key)await bucket!.delete(key);throw new DomainError('Достигнут лимит фотографий. Удалите неиспользуемые снимки.',409);}
    return {id:mediaId,width:image.width,height:image.height};
  }
  async readMedia(mediaId:string,activeRole?:Role,bucket?:R2Bucket){
    const role=activeRole||(JSON.parse((await this.profile())?.roles||'[]').includes('owner')?'owner':JSON.parse((await this.profile())?.roles||'[]').includes('cleaner')?'cleaner':'guest');
    const m=await this.one(`SELECT m.data,m.object_key,m.width,m.height FROM media m WHERE m.id=? AND (m.user_id=? OR (m.kind='property' AND EXISTS(SELECT 1 FROM property_details d JOIN properties p ON p.id=d.property_id,json_each(d.photos) f WHERE f.value=m.id AND (p.demo_owner IS NULL OR p.demo_owner=?) AND ((p.published=1 AND ${pilotPropertyVisibleSql('p',this.userId)}) OR (?='cleaner' AND EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.property_id=p.id AND (j.assigned_to=? OR (j.status='open' AND j.end>?))))))) OR (m.kind='avatar' AND EXISTS(SELECT 1 FROM profile_details d LEFT JOIN profile_preferences x ON x.user_id=d.user_id WHERE d.avatar_id=m.id AND COALESCE(x.avatar_visibility,'participants')='participants' AND (
      (?='owner' AND (EXISTS(SELECT 1 FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id WHERE a.user_id=d.user_id AND j.owner_id=?) OR EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.assigned_to=d.user_id AND j.owner_id=?))) OR
      (?='guest' AND EXISTS(SELECT 1 FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? AND p.owner_id=d.user_id AND b.status='confirmed')) OR
      (?='cleaner' AND EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.assigned_to=? AND j.owner_id=d.user_id))
    ))))`,mediaId,this.userId,this.userId,role,this.userId,now(),role,this.userId,this.userId,role,this.userId,role,this.userId);
    if(!m)throw new DomainError('Фотография недоступна.',404);return this.mediaBody(m,bucket);
  }
  async mediaBody(m:Row,bucket?:R2Bucket){
    try{return {data:await mediaData(m,bucket),width:m.width,height:m.height};}catch{throw new DomainError('Хранилище фото сейчас недоступно.',503);}
  }
  async deleteMedia(mediaId:string,bucket?:R2Bucket){
    if(!await this.one('SELECT id FROM media WHERE id=? AND user_id=?',mediaId,this.userId))throw new DomainError('Фотография недоступна.',404);
    if(await this.one("SELECT d.property_id FROM property_details d,json_each(d.photos) f WHERE f.value=? UNION ALL SELECT user_id FROM profile_details WHERE avatar_id=?",mediaId,mediaId))throw new DomainError('Сначала уберите фотографию из объявления или профиля.',409);
    const gone=await this.query('DELETE FROM media WHERE id=? AND user_id=? RETURNING object_key',mediaId,this.userId).first<Row>();if(gone?.object_key)await bucket?.delete(gone.object_key).catch(()=>{});return {message:'Неиспользуемая фотография удалена.'};
  }
  async checkMedia(photoIds:string[],kind:string){for(const photoId of photoIds)if(!await this.one('SELECT id FROM media WHERE id=? AND user_id=? AND kind=?',photoId,this.userId,kind))throw new DomainError('Фотография не принадлежит вашему аккаунту или имеет другой тип.',403);}
  async editProfile(body:Row){
    const p=await this.profile();if(!p)throw new DomainError('Профиль не найден.',404);
    const version=number(body.expectedVersion,'Версия профиля',0,10000000),avatar=body.avatarId||null;
    if(p.profile_version!==version)throw new DomainError('Профиль уже изменился. Обновите форму.',409);
    if(avatar)await this.checkMedia([required(avatar,'Фото профиля',100)],'avatar');
    if(!['available','away'].includes(body.workStatus))throw new DomainError('Выберите доступность для заданий.');
    const name=required(body.name,'Имя',100),contact=required(body.contact,'Контакт',120),city=required(body.city,'Город',80),districts=String(body.districts||'').trim(),experience=String(body.experience||'').trim(),availability=String(body.availability||'').trim();
    if(districts.length>300||experience.length>1000||availability.length>300)throw new DomainError('Проверьте длину полей анкеты.');
    // Q-295: where and when a cleaner works lives in «Условия» on the map now; the form asks only for experience.
    if(JSON.parse(p.roles).includes('cleaner')&&!experience)throw new DomainError('Укажите опыт уборки.');
    const bio=String(body.bio??p.bio??'').trim(),languages=String(body.languages??p.languages??'').trim(),visibility=body.avatarVisibility??p.avatar_visibility??'participants';
    if(bio.length>500||languages.length>100||!['participants','self'].includes(visibility))throw new DomainError('Проверьте описание, языки и видимость профиля.');
    // Other participants read «О себе» and the cleaner's form: no phone, links or messengers there (lib/chat-guard.ts).
    if([bio,experience,availability,districts].some(hasContactWays))throw new DomainError(PROFILE_CONTACTS,422);
    const presence=body.showPresence===undefined?(p.show_presence??1):body.showPresence===true?1:0,receipts=body.showReceipts===undefined?(p.show_receipts??1):body.showReceipts===true?1:0;
    const revision=id(),r=await this.db.batch([
      this.query('INSERT INTO profile_details VALUES (?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET avatar_id=excluded.avatar_id,work_status=excluded.work_status,version=excluded.version,revision=excluded.revision,updated_at=excluded.updated_at WHERE profile_details.version=?',this.userId,avatar,body.workStatus,version+1,revision,now(),version),
      this.query('UPDATE profiles SET name=?,contact=?,city=?,districts=?,experience=?,availability=? WHERE id=? AND EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND revision=?)',name,contact,city,districts,experience,availability,this.userId,this.userId,revision),
      this.query('INSERT INTO profile_preferences SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND revision=?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio,languages=excluded.languages,avatar_visibility=excluded.avatar_visibility,show_presence=excluded.show_presence,show_receipts=excluded.show_receipts',this.userId,bio,languages,visibility,presence,receipts,this.userId,revision),
      // «Не на линии» answers the open personal offers with «нет», so they go to the next cleaner at once instead of
      // waiting out their ten minutes with a swipe that can only fail (Q-322). Q-803: not as a «no» — that would start the
      // ten-minute pause of Q-643, and the owner's regular cleaner back on the line would wait it out for nothing.
      ...(body.workStatus==='away'?[
        this.query("UPDATE notifications SET read=2 WHERE user_id=? AND read<2 AND dedupe IN (SELECT 'cleaner:offer:'||id FROM cleaning_offers WHERE worker_id=? AND status='offered') AND EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND revision=?)",this.userId,this.userId,this.userId,revision),
        this.query("UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE worker_id=? AND status='offered' AND EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND revision=?)",now(),this.userId,this.userId,revision)]:[])
    ]);
    if(!r[0].meta.changes)throw new DomainError('Профиль уже изменился. Обновите форму.',409);
    await this.audit(this.userId,'profile.form_updated').run();return {message:'Профиль сохранён.'};
  }
  async saveListing(propertyId:string|null,body:Row){
    await this.requireRole('owner');
    // A private address of a home cleaning (lib/home-order.ts) is never a listing.
    if(propertyId&&await this.one("SELECT 1 FROM property_details WHERE property_id=? AND json_extract(details,'$.type')='home'",propertyId))throw new DomainError('Это частный адрес для уборки на дом, он не сдаётся. Чтобы сдавать жильё, добавьте объект.',409);
    const value=listingInput(body),{p,details,photos,published,expectedVersion}=value;
    await this.checkMedia(photos,'property');
    const current=propertyId?await this.one('SELECT p.*,COALESCE(d.version,0) listing_version FROM properties p LEFT JOIN property_details d ON d.property_id=p.id WHERE p.id=? AND p.owner_id=? AND p.archived_at IS NULL',propertyId,this.userId):null;
    if(propertyId&&!current)throw new DomainError('Объявление не найдено.',404);
    if((current?.listing_version||0)!==expectedVersion)throw new DomainError('Объявление уже изменилось. Обновите форму.',409);
    // «Заголовок» in one format (lib/listing-title.ts): «2-комнатная · у набережной». A hall of a venue keeps its own name.
    if(!(propertyId&&await this.one('SELECT 1 FROM venue_halls WHERE property_id=?',propertyId)))p.title=formatTitle(p.title,(details as Row).type,p.rooms,p);
    if(current&&await this.one("SELECT id FROM bookings WHERE property_id=? AND guests>? AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND occupied_until>?",propertyId,p.capacity,now(),now()))throw new DomainError('Вместимость меньше числа гостей в действующей брони.',409);
    const currentPolicy=propertyId?await this.one('SELECT * FROM property_policies WHERE property_id=?',propertyId):null;
    const policyVersion=number(body.policyVersion??0,'Версия тарифов',0,10000000);
    if((currentPolicy?.version||0)!==policyVersion)throw new DomainError('Тарифы уже изменились. Обновите форму.',409);
    const shownBefore=!!current&&Number(current.published)===1&&!!published,moved=!!current&&(current.address!==p.address||current.city!==p.city||current.district!==p.district);
    // What guests read is checked on every save of a shown flat, by the same rules as the first review.
    if(shownBefore){
      const rules=String(body.rental?.houseRules||'');
      if((p.title!==current.title||p.description!==current.description||rules!==String(currentPolicy?.house_rules||''))&&hasContacts(p.title+' '+p.description+' '+rules)||hasContacts(String((details as Row).menu||'')))throw new DomainError('Уберите из названия, описания и правил телефон, ссылки и просьбы оплатить напрямую: гости бронируют и платят через сервис.',409);
      const before=JSON.parse((await this.one('SELECT photos FROM property_details WHERE property_id=?',propertyId))?.photos||'[]').length;
      if(photos.length<MIN_PHOTOS&&photos.length<before)throw new DomainError('Гости видят это жильё: оставьте не меньше '+MIN_PHOTOS+' фото или сначала скройте жильё.',409);
    }
    if(published){
      const admission=await readPilotPolicy(this.db);
      // A flat guests already see stays «shown» through an address change: the catalogue hides it by itself until the new
      // address is checked, and the request for that check is sent from the server. Only a first publication needs the pass.
      if(propertyId){if(!shownBefore)await assertPilotAllowed(this,'publish',propertyId);}else if(admission.require_owner_review||admission.require_phone)throw new DomainError('Сначала сохраните черновик, затем пройдите проверку в разделе «Управление → Допуск».',409);
    }
    // An older app does not send «Свой персонал»: the property keeps what it had.
    if(typeof body.ownStaff!=='boolean'&&current)p.ownStaff=Number(current.own_staff)?1:0;
    // Own staff cleans: the AI does not order cleanings, so there is no cleaning fee to pay an executor.
    const staffOn=!!p.ownStaff&&!Number(current?.own_staff);
    // Back to executors: there is no cleaning fee yet, so automatic confirmation stops until the owner sets one
    // (with no fee a confirmed booking would get no cleaning). The owner turns «ИИ» on again with the fee.
    const staffOff=!p.ownStaff&&!!Number(current?.own_staff)&&!(Number(currentPolicy?.cleaning_fee)>0);
    if(staffOn&&current&&await this.one("SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('in_progress','submitted')",propertyId))throw new DomainError('Сейчас идёт уборка исполнителем. Включите «Свой персонал» после её приёмки.',409);
    if(staffOn&&current&&await this.one('SELECT 1 FROM regular_cleaners WHERE property_id=?',propertyId))throw new DomainError('Сначала открепите постоянного исполнителя, потом включите «Свой персонал».',409);
    // A car place is found by the hour and booked by its services of 15 minutes and more: its least is one hour (Codex, PR #290).
    const rental={...(body.rental||{}),...(isAuto((details as Row).type)?{minHours:1}:{})},policy=policyInput({...rental,dailyPrice:p.price,autoConfirm:!staffOff&&!!currentPolicy?.auto_confirm,autoAssign:!staffOff&&!!currentPolicy?.auto_assign,cleaningFee:p.ownStaff?0:currentPolicy?.cleaning_fee||0,cleaningBudget:currentPolicy?.cleaning_budget||0,maxDiscountPercent:currentPolicy?.max_discount_percent||0,minimumRate:currentPolicy?.minimum_rate||0,repairBudget:currentPolicy?.repair_budget||0,autoExtension:!!currentPolicy?.auto_extension,maxExtensionHours:currentPolicy?.max_extension_hours||0,mandateUntil:currentPolicy?.mandate_until?new Date(currentPolicy.mandate_until*1000).toISOString():'',escalationContact:currentPolicy?.escalation_contact||''});
    // «Время работы» filled right in the form of a new place (lib/listing-forms.ts); an older form sends none and keeps what is stored.
    if(rental.venueHours!==undefined&&isVenue((details as Row).type))(policy as Row).venue_hours=venueHoursInput((details as Row).type,rental.venueHours);
    const key=propertyId||id(),revision=id(),gate='EXISTS(SELECT 1 FROM property_details WHERE property_id=? AND revision=?)';
    const statements=[];
    if(!propertyId)statements.push(this.query('INSERT INTO properties(id,owner_id,demo_owner,title,city,district,address,description,price,rooms,capacity,cleaning_minutes,published,created_at,own_staff) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',key,this.userId,null,p.title,p.city,p.district,p.address,p.description,p.price,p.rooms,p.capacity,p.cleaningMinutes,published,now(),p.ownStaff),this.query('INSERT INTO property_operations(property_id,updated_at) VALUES (?,?)',key,now()));
    statements.push(this.query('INSERT INTO property_details SELECT ?,?,?,?,?,? WHERE COALESCE((SELECT version FROM property_policies WHERE property_id=?),0)=? ON CONFLICT(property_id) DO UPDATE SET details=excluded.details,photos=excluded.photos,version=excluded.version,revision=excluded.revision,updated_at=excluded.updated_at WHERE property_details.version=?',key,JSON.stringify(details),JSON.stringify(photos),expectedVersion+1,revision,now(),key,policyVersion,expectedVersion));
    if(propertyId){
      statements.push(this.query(`UPDATE properties SET title=?,city=?,district=?,address=?,description=?,price=?,rooms=?,capacity=?,cleaning_minutes=?,${shownBefore?'':'published=?,'}own_staff=? WHERE id=? AND owner_id=? AND ${gate}`,p.title,p.city,p.district,p.address,p.description,p.price,p.rooms,p.capacity,p.cleaningMinutes,...(shownBefore?[]:[published]),p.ownStaff,key,this.userId,key,revision));
      // Q-1013: a shown place with no class set keeps the class guests saw: an edit of the guests or the rooms does not
      // move it to another class silently (the estimate is frozen as the AI's; the owner changes it in «Класс жилья»).
      if(shownBefore&&!current.stay_class){const before=classOfRow(current,(await this.one('SELECT details FROM property_details WHERE property_id=?',propertyId))?.details);
        if(before)statements.push(this.query(`UPDATE properties SET stay_class=?,stay_class_by='ai' WHERE id=? AND stay_class IS NULL AND ${gate}`,before,key,key,revision));}
      // «Свой персонал» switched on: planned cleanings by executors are cancelled and the assigned executor is told.
      if(staffOn){
        statements.push(this.query(`INSERT OR IGNORE INTO notifications SELECT ?||id,assigned_to,?,'cleaner:own-staff:'||id,0,? FROM cleaning_jobs WHERE property_id=? AND status='assigned' AND assigned_to IS NOT NULL AND ${gate}`,id()+':','Владелец перевёл «'+p.title+'» на свой персонал. Назначенная уборка отменена, оплата за неё не удерживается.',now(),key,key,revision));
        statements.push(this.query(`UPDATE applications SET status='rejected' WHERE status='pending' AND job_id IN (SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned')) AND ${gate}`,key,key,revision));
        // Q-1030: the cleaner it was offered to is not left with a live «Ответьте до …» that opens nothing: the offer's
        // notice goes to the archive and the cleaner hears why the cleaning is gone.
        statements.push(this.query(`UPDATE notifications SET read=2 WHERE read<2 AND dedupe IN (SELECT 'cleaner:offer:'||id FROM cleaning_offers WHERE status='offered' AND job_id IN (SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned'))) AND ${gate}`,key,key,revision));
        statements.push(this.query(`INSERT OR IGNORE INTO notifications SELECT ?||o.id,o.worker_id,?,'cleaner:offer-withdrawn:'||o.id,0,? FROM cleaning_offers o WHERE o.status='offered' AND o.job_id IN (SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned')) AND ${gate}`,id()+':','Владелец снял уборку «'+p.title+'»: её сделают его люди. Предложение больше не действует.',now(),key,key,revision));
        // Q-781: an offer of a cancelled cleaning does not stay «offered» with a cleaner.
        statements.push(this.query(`UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE status='offered' AND job_id IN (SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned')) AND ${gate}`,now(),key,key,revision));
        statements.push(this.query(`UPDATE cleaning_jobs SET status='cancelled' WHERE property_id=? AND status IN ('open','assigned') AND ${gate}`,key,key,revision));
      }
    }
    const dayMonthAlmaty=(at:number)=>new Date(at*1000).toLocaleDateString('ru-RU',{timeZone:'Asia/Almaty',day:'numeric',month:'short'});
    // Q-781: the owner hears which cleanings left the search and are now the staff's own work.
    const dropped=staffOn&&propertyId?await this.all("SELECT start FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned') ORDER BY start LIMIT 5",propertyId):[];
    const keys=Object.keys(policy);
    statements.push(this.query(`INSERT INTO property_policies(property_id,${keys.join(',')},version,revision,updated_at) SELECT ?,${keys.map(()=>'?').join(',')},?,?,? WHERE ${gate} ON CONFLICT(property_id) DO UPDATE SET ${keys.map(k=>`${k}=excluded.${k}`).join(',')},version=excluded.version,revision=excluded.revision,updated_at=excluded.updated_at`,key,...Object.values(policy),policyVersion+1,id(),now(),key,revision));
    statements.push(this.query(`INSERT INTO audit_events SELECT ?,?,?,?,? WHERE ${gate}`,id(),this.userId,key,propertyId?'property.listing_updated':'property.listing_created',now(),key,revision));
    const results=await this.db.batch(statements);if(!results[propertyId?0:2].meta.changes)throw new DomainError('Объявление уже изменилось. Обновите форму.',409);
    const paused=staffOff&&!!currentPolicy?.auto_confirm?' Автопилот приостановлен: укажите цену уборки и снова включите «ИИ».':'';
    // Guests who already booked hear about the new address; their bookings stay in force.
    // The exact address goes to confirmed guests only, as everywhere else.
    // A moved flat (publication audit 2026-11-22): the guests of every room keep the address they agreed to until a person
    // checked the new one and the guest accepted it; until then they may cancel for free (lib/participant-security.ts).
    // A hidden flat with bookings ahead is moved the same way: the bookings are there whether it is shown or not.
    let kept=0;
    if(moved){
      const rooms=JSON.stringify(await roomsOf(this.db,key)),t=now();
      const ahead=await this.all("SELECT id,guest_id,status FROM bookings WHERE property_id IN (SELECT value FROM json_each(?)) AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND occupied_until>?",rooms,t,t);
      const checked=!(await readPilotPolicy(this.db)).require_owner_review,state=checked?'offered':'review',old=[current.city,current.address].filter(Boolean).join(', '),next=[p.city,p.address].filter(Boolean).join(', ');
      const pin=await this.one('SELECT longitude,latitude FROM property_locations WHERE property_id=? AND address_fingerprint=?',key,[current.city,current.district,current.address].join('|'));
      if(ahead.length)await this.db.batch(ahead.flatMap((b:Row)=>[
        // The first agreed address stays through several changes; only the step goes back to the check.
        this.query('INSERT INTO booking_addresses(booking_id,city,district,address,longitude,latitude,state,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(booking_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at',b.id,current.city||'',current.district||'',current.address||'',pin?.longitude??null,pin?.latitude??null,state,t,t),
        this.query('INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',id(),b.guest_id,checked
          ?'Владелец изменил адрес «'+p.title+'»'+(b.status==='confirmed'?': '+next:'')+'. Откройте бронь: примите новый адрес или отмените бронь бесплатно.'
          :'Владелец меняет адрес «'+p.title+'». Новый адрес сначала проверит администратор.'+(b.status==='confirmed'?' Пока для вашей брони действует согласованный адрес: '+old+'.':'')+' После проверки вы сможете принять новый адрес или отменить бронь бесплатно.','guest:address:'+b.id+':'+revision,t)]));
      kept=ahead.length;
    }
    // An approved flat that waited for its photos shows itself once they are there (lib/show-waiting.ts).
    if(propertyId)await showWaiting(this.db,key);
    return {id:key,moved:shownBefore&&moved,message:(kept?'Адрес изменён. Гости действующих броней видят прежний адрес, пока новый не проверен и гость его не принял.':shownBefore&&moved?'Адрес изменён.':published?'Объявление опубликовано. Готовность и даты проверяются отдельно.':'Черновик сохранён. Гости его не видят.')+paused+(dropped.length?' '+(dropped.length===1?'Уборка '+dayMonthAlmaty(Number(dropped[0].start))+' снята с подбора: её делают ваши люди.':'Уборки ('+dropped.length+') сняты с подбора: их делают ваши люди.'):'')};
  }
  // Removing a flat: one with no history at all is deleted; otherwise it is archived (hidden from guests and
  // from the owner's lists) so bookings, cleanings and money records keep pointing at it.
  async removeProperty(propertyId:string){
    await this.requireRole('owner');
    const p=await this.one('SELECT * FROM properties WHERE id=? AND owner_id=? AND demo_owner IS NULL AND archived_at IS NULL',propertyId,this.userId);if(!p)throw new DomainError('Жильё не найдено.',404);
    const time=now(),ahead=await this.one("SELECT COUNT(*) n FROM bookings WHERE property_id=? AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND occupied_until>?",propertyId,time,time);
    if(ahead?.n)throw new DomainError('У жилья есть будущие брони ('+ahead.n+'). Сначала отмените их, затем удалите жильё.',409);
    // «Номера одного типа»: the card goes with its rooms, so the owner first leaves one room (lib/room-units.ts).
    if(await this.one('SELECT 1 x FROM room_units u JOIN properties r ON r.id=u.property_id WHERE u.lead_id=? AND r.archived_at IS NULL LIMIT 1',propertyId))throw new DomainError('В карточке несколько номеров. Сначала оставьте один номер, затем удалите её.',409);
    if(await this.one("SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned','in_progress','submitted') LIMIT 1",propertyId))throw new DomainError('По жилью есть незавершённая уборка. Отмените или завершите её, затем удалите жильё.',409);
    const history=await this.one(`SELECT ${HISTORY_TABLES.map(t=>`EXISTS(SELECT 1 FROM ${t} WHERE property_id=?)`).join(' OR ')} OR EXISTS(SELECT 1 FROM participant_reviews WHERE property_id=? AND status<>'pending') OR EXISTS(SELECT 1 FROM calendar_sources WHERE property_id=?) found`,...Array(HISTORY_TABLES.length+2).fill(propertyId));
    if(!history?.found){
     try{await this.db.batch([...SETTINGS_TABLES.map(t=>this.query(`DELETE FROM ${t} WHERE property_id=?`,propertyId)),this.query("DELETE FROM participant_reviews WHERE property_id=? AND status='pending'",propertyId),this.query('DELETE FROM properties WHERE id=? AND owner_id=?',propertyId,this.userId),this.audit(propertyId,'property.deleted')]);
      return {removed:'deleted',message:'Объявление «'+p.title+'» удалено.'};}
     catch(e:any){if(!/FOREIGN KEY|constraint/i.test(String(e?.message||e)))throw e;}
    }
    // The archive re-checks future stays and unfinished cleanings in the same write, and the rest only follows it,
    // so a booking or cleaning made after the checks above stops the removal instead of being orphaned.
    const archived='EXISTS(SELECT 1 FROM properties WHERE id=? AND archived_at=?)';
    const r=await this.db.batch([this.query(`UPDATE properties SET published=0,archived_at=? WHERE id=? AND owner_id=? AND archived_at IS NULL AND NOT EXISTS(SELECT 1 FROM bookings WHERE property_id=? AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND occupied_until>?) AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned','in_progress','submitted'))`,time,propertyId,this.userId,propertyId,time,time,propertyId),
     this.query(`UPDATE matching_preferences SET enabled=0,updated_at=? WHERE property_id=? AND ${archived}`,time,propertyId,propertyId,time),this.query(`UPDATE calendar_sources SET enabled=0 WHERE property_id=? AND ${archived}`,propertyId,propertyId,time),this.query(`UPDATE calendar_exports SET revoked_at=? WHERE property_id=? AND revoked_at IS NULL AND ${archived}`,time,propertyId,propertyId,time),this.query(`INSERT INTO audit_events SELECT ?,?,?,?,? WHERE ${archived}`,id(),this.userId,propertyId,'property.archived',time,propertyId,time)]);
    if(!r[0].meta.changes)throw new DomainError('Пока жильё удаляли, у него появилась бронь или уборка. Обновите данные и попробуйте снова.',409);
    return {removed:'archived',message:'Объявление «'+p.title+'» убрано: гости его больше не видят, история броней и оплат сохранена.'};
  }
  async enrichProperties(items:Row[],owner=false):Promise<Row[]>{
    if(!items.length)return [];
    // Every read below needs only the list, so they go to the base together: from the Worker each query is a trip,
    // and one after another they kept the map and the owner's places waiting (PR «Ускорить загрузку экранов»).
    // The owner's reliability travels with each flat; the owner's id itself stays private.
    // The owner sees whether the flat's pin still matches its address (a pin from an old address does not count).
    // Only the version of the check-in instruction travels to the owner (it says whether one is saved); the text stays encrypted.
    // A shown flat waiting for the check of a new address: the owner sees why new guests do not find it yet.
    // Approved by a person at the platform: the owner's proof of the right to let it is settled (lib/property-rights.ts).
    // A refused check of the current address and its reason stay on the owner's card with «Отправить на проверку снова».
    // «Заведение»: the halls of one place carry its name, for the guest and for the owner (lib/venue.ts).
    const [owners,ratings,details,operations,busy,pins,access,unchecked,approvedRows,refusedRows,venues,pendingRows,ahead]=await Promise.all([
      owner?Promise.resolve([] as Row[]):this.all('SELECT id,owner_id FROM properties WHERE id IN (SELECT value FROM json_each(?))',JSON.stringify(items.slice(0,500).map(p=>p.id))),
      ratingsFor(this.db,items.map(p=>p.id)),this.all(`SELECT d.*,${verifiedPlaceSql('d.property_id')} verified FROM property_details d WHERE d.property_id IN (SELECT value FROM json_each(?))`,JSON.stringify(items.map(p=>p.id))),this.all('SELECT * FROM property_operations WHERE property_id IN (SELECT value FROM json_each(?))',JSON.stringify(items.map(p=>p.id))),this.all("SELECT DISTINCT property_id FROM bookings WHERE (status='confirmed' OR (status='requested' AND expires_at>?)) AND start<=? AND occupied_until>?",now(),now(),now()),
      owner?this.all('SELECT property_id,address_fingerprint FROM property_locations WHERE property_id IN (SELECT value FROM json_each(?))',JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
      owner?this.all('SELECT property_id,version FROM property_access WHERE property_id IN (SELECT value FROM json_each(?))',JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
      owner?this.all("SELECT a.id FROM pilot_property_admissions a WHERE a.owner_reviewed=0 AND COALESCE((SELECT require_owner_review FROM pilot_policy WHERE id='global'),0)=1 AND a.id IN (SELECT value FROM json_each(?))",JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
      owner?this.all('SELECT id FROM pilot_property_admissions WHERE owner_reviewed=1 AND id IN (SELECT value FROM json_each(?))',JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
      owner?this.all("SELECT r.property_id,r.notes,r.method FROM participant_reviews r WHERE r.role='owner' AND r.status='rejected' AND substr(COALESCE(r.reference,''),1,26)<>'Проверка документа о праве' AND r.property_id IN (SELECT value FROM json_each(?)) AND r.property_revision=COALESCE((SELECT revision FROM review_property_bindings b WHERE b.property_id=r.property_id),0) AND NOT EXISTS(SELECT 1 FROM participant_reviews x WHERE x.property_id=r.property_id AND x.role='owner' AND x.rowid>r.rowid AND x.property_revision=r.property_revision AND substr(COALESCE(x.reference,''),1,26)<>'Проверка документа о праве')",JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
      venuesFor(this.db),
      // Q-591: a place already sent for review shows «На проверке» at once, not only after the owner presses the switch.
      // Only the review of its current address by this owner (Codex, PR #408): a stale one cannot pass and must not lock the switch.
      owner?this.all("SELECT DISTINCT r.property_id FROM participant_reviews r WHERE r.role='owner' AND r.status='pending' AND r.user_id=? AND r.property_id IN (SELECT value FROM json_each(?)) AND r.property_revision=COALESCE((SELECT revision FROM review_property_bindings b WHERE b.property_id=r.property_id),0)",this.userId,JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
      // Q-196: a place hidden from guests while a confirmed booking is still ahead is not a «Черновик» in «Все объекты».
      owner?this.all("SELECT property_id,MIN(start) start FROM bookings WHERE status='confirmed' AND occupied_until>? AND property_id IN (SELECT value FROM json_each(?)) GROUP BY property_id",now(),JSON.stringify(items.slice(0,500).map(p=>p.id))):Promise.resolve([] as Row[]),
    ]);
    const aheadOf=new Map(ahead.map(r=>[r.property_id,Number(r.start)]));
    const pendingIds=new Set(pendingRows.map(r=>r.property_id)),approvedIds=new Set(approvedRows.map(a=>a.id)),refused=new Map(refusedRows.map(r=>[r.property_id,r.notes||'']));
    // Q-361: taken off the map by the administrator is not «Проверка не пройдена»: no check was made.
    const unlistedIds=new Set(refusedRows.filter(r=>r.method===UNLISTED_METHOD).map(r=>r.property_id));
    // The load of a car place now (lib/bays.ts): what is free, the queue, the next booking.
    const [hosts,bays]=await Promise.all([reliabilityFor(this.db,'owner',owners.map(o=>o.owner_id)),baysFor(this.db,items.map(p=>{const d=details.find(d=>d.property_id===p.id);return {id:p.id,details:d?JSON.parse(d.details):{}};}))]);
    const hostOf=(id:string)=>hosts.get(owners.find(o=>o.id===id)?.owner_id);
    return items.map(p=>{const d=details.find(d=>d.property_id===p.id),op=operations.find(o=>o.property_id===p.id);return {...p,...(bays.has(p.id)?{bays:bays.get(p.id)}:{}),...(venues.has(p.id)?{venue:venues.get(p.id)}:{}),...(owner?{address_check:Number(p.published)===1&&!p.demo_owner&&unchecked.some(u=>u.id===p.id),mapped:pins.some(l=>l.property_id===p.id&&l.address_fingerprint===[p.city,p.district,p.address].join('|')),access_version:access.find(a=>a.property_id===p.id)?.version||0,approved:approvedIds.has(p.id),review_refused:refused.get(p.id)??null,review_unlisted:unlistedIds.has(p.id),review_pending:pendingIds.has(p.id),}:{host:hostOf(p.id)||null}),details:d?JSON.parse(d.details):{},photos:d?JSON.parse(d.photos):[],listing_version:d?.version||0,rating:ratings.get(p.id)||null,verified:!!d?.verified,display_status:ownerHiddenStatus(p,owner,refused.has(p.id)&&!unlistedIds.has(p.id),aheadOf.get(p.id),approvedIds.has(p.id))||propertyStatus(p,op,busy.some(b=>b.property_id===p.id),d?String(JSON.parse(d.details).type||''):''),...(owner?{}:{published:undefined})};});
  }
  async workerCard(userId:string){
    const p=await this.one('SELECT p.name,p.city,p.districts,p.experience,p.availability,d.avatar_id,d.work_status FROM profiles p LEFT JOIN profile_details d ON d.user_id=p.id WHERE p.id=?',userId);
    if(!p)return null;
    const [jobs,admission,reliability]=await Promise.all([this.all("SELECT start,end,status FROM cleaning_jobs WHERE assigned_to=? AND status IN ('assigned','in_progress','submitted')",userId),cleanerAdmission(this.db,userId),reliabilityFor(this.db,'cleaner',[userId])]);
    return {...p,display_status:cleanerStatus(p.work_status,jobs,now()),admission,reliability:reliability.get(userId)};
  }
  async accountState(role?:Role){
    // Read together: the profile screen waits for all five.
    const [identity,reliability,profile,worker,settings]=await Promise.all([identityOf(this.db,this.userId),role?reliabilityFor(this.db,role,[this.userId]):Promise.resolve(null),this.profile(),this.workerCard(this.userId),this.one('SELECT payment_provider,payment_notifications,version FROM account_preferences WHERE user_id=?',this.userId)]);
    return {identity,reliability:reliability?.get(this.userId),profile,workerStatus:worker?.display_status,settings:settings||defaultAccountSettings};
  }
  async saveAccountSettings(body:Row){
    const {provider,notifications,version}=accountSettingsInput(body);if(!await this.profile())throw new DomainError('Сначала заполните профиль.',403);
    if(!await this.one('SELECT user_id FROM account_preferences WHERE user_id=?',this.userId)&&version!==0)throw new DomainError('Обновите настройки аккаунта.',409);
    const r=await this.query('INSERT INTO account_preferences VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET payment_provider=excluded.payment_provider,payment_notifications=excluded.payment_notifications,version=excluded.version,updated_at=excluded.updated_at WHERE account_preferences.version=?',this.userId,provider,notifications,version+1,now(),version).run();
    if(!r.meta.changes)throw new DomainError('Настройки уже изменились. Обновите страницу.',409);
    await this.audit(this.userId,'account.preferences_updated').run();return {message:'Предпочтения оплаты сохранены. Подключение банка выполняется отдельно.',version:version+1};
  }
  async listUsers(platformAdmin:boolean,body:Row={}){
    if(!platformAdmin)throw new DomainError('Список всех пользователей доступен только администратору платформы.',403);
    const {role,search,kind,page,limit}=userSearchInput(body),who=personSearch(search),base="(?='' OR EXISTS(SELECT 1 FROM json_each(p.roles) WHERE value=?)) AND "+who.sql,args=[role,role,...who.args];
    // «Настоящие / Тестовые» (2026-12-14): the counts of both under the same role and search, and how many real people came in the last day and week.
    // Q-539: one participant by id (the owner opened from a place) gets the same full row as from «Люди».
    const only=String(body.id||'').slice(0,100);
    // D-059: «Ждут проверки» is the people with an ID or a place the administrator has not decided yet.
    const waitingSql="((EXISTS(SELECT 1 FROM identity_docs i WHERE i.user_id=p.id AND i.checked_at IS NULL) AND NOT EXISTS(SELECT 1 FROM identity_docs c WHERE c.user_id=p.id AND c.checked_at IS NOT NULL)) OR EXISTS(SELECT 1 FROM participant_reviews r WHERE r.user_id=p.id AND r.status='pending'))";
    const kindSql=kind==='real'?' AND COALESCE(p.synthetic,0)=0':kind==='test'?' AND p.synthetic=1':'';
    // D-078: «Без личности» is the people with no confirmed ID card.
    const noIdSql="NOT EXISTS(SELECT 1 FROM identity_docs c WHERE c.user_id=p.id AND c.checked_at IS NOT NULL)";
    const where=base+(only?' AND p.id=?':kindSql+(body.waiting?' AND '+waitingSql:'')+(body.noid?' AND '+noIdSql:'')),now=Math.floor(Date.now()/1000),found=only?[...args,only]:args;
    const [total,split]=await Promise.all([this.one(`SELECT COUNT(*) count FROM profiles p WHERE ${where}`,...found),
      this.one(`SELECT SUM(COALESCE(p.synthetic,0)=0) real,SUM(p.synthetic=1) test,SUM(COALESCE(p.synthetic,0)=0 AND p.created_at>?) real_day,SUM(COALESCE(p.synthetic,0)=0 AND p.created_at>?) real_week,SUM(${waitingSql}${kindSql}) waiting,SUM(${noIdSql}${kindSql}) noid FROM profiles p WHERE ${base}`,now-86400,now-7*86400,...args)]);
    const users=await this.all(`SELECT p.id,p.name,p.contact,p.city,p.roles,p.created_at,p.synthetic,(SELECT COUNT(*) FROM properties WHERE owner_id=p.id AND demo_owner IS NULL) property_count,(SELECT COUNT(*) FROM bookings WHERE guest_id=p.id) booking_count,(SELECT COUNT(*) FROM cleaning_jobs WHERE assigned_to=p.id) assignment_count,
      (SELECT MAX(checked_at) FROM identity_docs WHERE user_id=p.id) identity_checked,(SELECT MIN(created_at) FROM identity_docs WHERE user_id=p.id AND checked_at IS NULL AND NOT EXISTS(SELECT 1 FROM identity_docs c WHERE c.user_id=p.id AND c.checked_at IS NOT NULL)) identity_waiting,
      (SELECT MIN(created_at) FROM participant_reviews WHERE user_id=p.id AND status='pending') review_waiting,(SELECT pr.title FROM participant_reviews r JOIN properties pr ON pr.id=r.property_id WHERE r.user_id=p.id AND r.status='pending' ORDER BY r.created_at LIMIT 1) review_title,
      (SELECT MAX(expires_at) FROM auth_mobile_sessions WHERE user_id=p.id)-${30*86400} signed_in
      FROM profiles p WHERE ${where} ORDER BY p.created_at DESC,p.id LIMIT ? OFFSET ?`,...found,limit,page*limit);
    await this.audit(this.userId,JSON.stringify({action:'admin.users_viewed',role,kind,page})).run();
    const counts={real:Number(split?.real)||0,test:Number(split?.test)||0,realDay:Number(split?.real_day)||0,realWeek:Number(split?.real_week)||0,waiting:Number(split?.waiting)||0,noId:Number(split?.noid)||0};
    return {users:users.map(p=>({...p,roles:JSON.parse(p.roles)})),total:total?.count||0,counts,page,limit};
  }
  async authorizeWorkspace(value:unknown,path:string,body:Row={}){
    const role=parseRole(value);await this.requireRole(role);
    const allowed=commandRole(path,body);
    if(allowed&&!allowed.includes(role))throw new DomainError('Действие недоступно в этой роли. Переключите роль на экране входа.',403);
    return role;
  }
  async roleState(value:unknown,options:{catalog?:boolean}={}){
    const role=await this.authorizeWorkspace(value,'state'),state=await this.state(options.catalog!==false);
    const bookings=state.bookings.filter((b:Row)=>role==='owner'?b.owner_id===this.userId:role==='guest'&&b.guest_id===this.userId).map((b:Row):Row=>role==='owner'?{...b,agreed_row:undefined,stay_check:0}:{...b,...agreedFor(b),address:b.status==='confirmed'?(agreedOf(b)?.address??b.address):null,owner_contact:phoneOpens(b,state.serverTime)?b.owner_contact:null,stay_check:b.guest_id===this.userId?b.stay_check:0,guest_name:null,guest_contact:null});
    const jobs=role==='guest'?[]:state.jobs.filter((j:Row)=>role==='owner'?j.owner_id===this.userId:j.assigned_to===this.userId||(j.status==='open'&&j.end>state.serverTime)).map((j:Row)=>role==='owner'||j.assigned_to===this.userId&&j.status!=='cancelled'?j:{...j,address:null,owner_contact:null,report:'',checklist:'[]'});
    // Q-765: an open cleaning offered first to the owner's regular cleaner says so, not «Ждём откликов» from nobody.
    if(role==='owner'&&jobs.some((j:Row)=>j.status==='open')){
      const offers=await this.all("SELECT o.job_id,o.expires_at,COALESCE(pr.name,'') name FROM cleaning_offers o JOIN cleaning_jobs j ON j.id=o.job_id LEFT JOIN profiles pr ON pr.id=o.worker_id WHERE j.owner_id=? AND j.status='open' AND o.status='offered' AND o.expires_at>? AND EXISTS(SELECT 1 FROM regular_cleaners rc WHERE rc.property_id=j.property_id AND rc.cleaner_id=o.worker_id)",this.userId,now());
      for(const o of offers){const j=jobs.find((x:Row)=>x.id===o.job_id);if(j)j.regular_offer={name:o.name,until:Number(o.expires_at)};}
      // Q-785: no offer to the regular cleaner — the owner learns why (busy at that time, off the line, gave this one up)
      // instead of «Ждём откликов» that does not say the promised «Уборки приходят первыми» was skipped.
      const t0=now(),idle=jobs.filter((j:Row)=>j.status==='open'&&!j.regular_offer&&Number(j.end)>t0);
      if(idle.length){
        const regulars=await this.all("SELECT j.id job_id,rc.cleaner_id,COALESCE(pr.name,'') name,EXISTS(SELECT 1 FROM profile_details d WHERE d.user_id=rc.cleaner_id AND d.work_status='away') OR EXISTS(SELECT 1 FROM cleaner_autopilot a WHERE a.user_id=rc.cleaner_id AND a.paused_until>?) away,EXISTS(SELECT 1 FROM cleaning_jobs x WHERE x.assigned_to=rc.cleaner_id AND x.status IN ('assigned','in_progress','submitted') AND x.start<j.end AND x.end>j.start) busy,EXISTS(SELECT 1 FROM applications a WHERE a.job_id=j.id AND a.user_id=rc.cleaner_id AND a.status IN ('released','withdrawn','removed','rejected')) declined FROM cleaning_jobs j JOIN regular_cleaners rc ON rc.property_id=j.property_id LEFT JOIN profiles pr ON pr.id=rc.cleaner_id WHERE j.owner_id=? AND j.status='open' AND j.end>?",t0,this.userId,t0);
        for(const r of regulars){const j=idle.find((x:Row)=>x.id===r.job_id);const why=Number(r.declined)?'declined':Number(r.busy)?'busy':Number(r.away)?'away':'';if(j&&why)j.regular_wait={name:String(r.name||''),why};}
      }
    }
    const jobIds=new Set(jobs.map((j:Row)=>j.id));
    const entityIds=[...bookings,...jobs].map((item:Row)=>item.id);
    // The owner's advice, the guest's offers, the cleaner's offers, the shift, home cleanings and the administrator:
    // separate tables, so they are read in one round trip, started at once beside the reads below. Each helper still
    // expires its own old rows before reading them.
    const t=state.serverTime,none=Promise.resolve(undefined);
    const extras=Promise.all([
      role==='owner'?ownerPriceSuggestions(this.db,this.userId,t):none,
      role==='owner'?ownerWindows(this.db,this.userId,t):none,
      role==='owner'?ownerForecasts(this.db,this.userId,t):none,
      role==='owner'?ownerListingTips(this.db,this.userId,t):none,
      role==='owner'?ownerCleaningTips(this.db,this.userId,t):none,
      role==='guest'?guestStayOffers(this.db,this.userId,t):none,
      role==='guest'?guestFavorites(this.db,this.userId):none,
      // The owner's closed days (lib/closed-days.ts) for the calendar; the cleaner's own offers with their time to answer
      // and how many objects the cleaner is pinned to as «Постоянный исполнитель» (lib/dispatch.ts).
      // Q-302: with them the dates other platforms took (Airbnb, Booking), so the owner sees why guests cannot book them.
      role==='owner'?Promise.all([ownerClosedDays(this.db,this.userId,t),ownerPlatformBusy(this.db,this.userId,t)]):none,
      role==='cleaner'?cleanerOffers(this.db,this.userId,t):none,
      // «Смена»: how many objects this person marks guests for (lib/staff.ts), in any role.
      staffPlaces(this.db,this.userId),
      // The private addresses of home cleanings (lib/home-order.ts): a repeated order takes two taps, in any role.
      homePlaces(this),
      // What executors of the city really took home orders for: the price advice of a new order leans on it.
      role!=='cleaner'?homeDeals(this,String(state.profile?.city||'Павлодар')):none,
      readAdministratorState(this.db,this.userId,role),
    ]);
    // Awaited below; a failure of the reads in between must not leave it as an unhandled rejection meanwhile.
    extras.catch(()=>undefined);
    // What the screen needs besides the state is read together, not one query after another (each is a trip to the base).
    const workerIds=role==='owner'?[...new Set([...state.applications.map(a=>a.user_id),...jobs.map(j=>j.assigned_to).filter(Boolean)])] as string[]:[];
    // Q-654 (D-038): how far each responding cleaner is from the place, from the home point of their terms (km, straight line).
    const responseIds=role==='owner'?state.applications.map(a=>a.id):[];
    const [accountPreference,ownAdmission,workerCards,responseKm]=await Promise.all([
      this.one('SELECT payment_notifications FROM account_preferences WHERE user_id=?',this.userId),
      role==='cleaner'?cleanerAdmission(this.db,this.userId):Promise.resolve(undefined),
      Promise.all(workerIds.map(userId=>this.workerCard(userId))),
      responseIds.length?this.all(`SELECT a.id,c.home_longitude hx,c.home_latitude hy,l.longitude px,l.latitude py FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id
        JOIN property_locations l ON l.property_id=j.property_id JOIN cleaner_autopilot c ON c.user_id=a.user_id
        WHERE a.id IN (SELECT value FROM json_each(?)) AND c.home_longitude IS NOT NULL AND c.home_latitude IS NOT NULL`,JSON.stringify(responseIds)).catch(()=>[] as Row[]):Promise.resolve([] as Row[]),
    ]);
    const notifications=state.notifications.filter((n:Row)=>{
      if(accountPreference?.payment_notifications===0&&/:(paid|payment|deposit):/.test(n.dedupe))return false;
      if(/^(guest|owner|cleaner):/.test(n.dedupe))return n.dedupe.startsWith(role+':');
      // The service's own notices to the person (fees, warnings about deals outside the service): every role but the guest.
      if(n.dedupe.startsWith('service:'))return role!=='guest';
      // Q-649: an administrator's own signals (checks, IDs: lib/doc-checks.ts tellAdmins) are listed too, outside the guest's map.
      if(n.dedupe.startsWith('admin:'))return role!=='guest';
      const legacyRole=/^(booking|checkout-reported|application|submitted|overdue):/.test(n.dedupe)?'owner':/^(confirmed|paid):/.test(n.dedupe)?'guest':/^(assigned|approved):/.test(n.dedupe)?'cleaner':null;
      return legacyRole===role&&entityIds.some(entityId=>n.dedupe.includes(entityId));
    });
    const workers=new Map<string,Row|null>(workerIds.map((userId,i)=>[userId,workerCards[i]]));
    const kms=new Map<string,number>((responseKm as Row[]).map(r=>[String(r.id),Math.round(kmBetween({longitude:Number(r.hx),latitude:Number(r.hy)},{longitude:Number(r.px),latitude:Number(r.py)})*10)/10]));
    const result={...state,profile:state.profile?{...state.profile,display_status:cleanerStatus(state.profile.work_status,state.jobs.filter(j=>j.assigned_to===this.userId),state.serverTime),...(role==='cleaner'?{admission:ownAdmission}:{})}:null,activeRole:role,properties:role==='guest'?state.properties:[],ownProperties:role==='owner'?state.ownProperties:[],bookings,jobs:jobs.map((j:Row):Row=>({...j,worker:role==='owner'?workers.get(j.assigned_to):null})),
      notifications,applications:state.applications.filter(a=>jobIds.has(a.job_id)&&(role==='owner'||a.user_id===this.userId)).map(a=>({...a,worker:role==='owner'?workers.get(a.user_id):null,distance_km:kms.get(a.id)??null,
      // Training flats skip the platform check on the server, so their responses never wait for it.
      admission:a.job_demo?'not_required':role==='owner'?workers.get(a.user_id)?.admission:ownAdmission})),messages:state.messages.filter(m=>m.scope===role)};
    const [priceSuggestions,calendarWindows,loadForecasts,listingTips,cleaningTips,stayOffers,favorites,closedDays,offers,staffPlacesNow,homePlacesNow,homeDealsNow,administrator]=await extras;
    if(role==='owner')Object.assign(result,{priceSuggestions,calendarWindows,loadForecasts,listingTips,cleaningTips});
    if(role==='guest'){(result as Row).stayOffers=stayOffers;Object.assign(result,favorites);}
    if(role==='owner'){const [days,platforms]=closedDays as unknown as [Row[],Row[]];(result as Row).closedDays=days;(result as Row).platformBusy=platforms;}
    if(role==='cleaner')Object.assign(result,offers);
    (result as Row).staffPlaces=staffPlacesNow;
    (result as Row).homePlaces=homePlacesNow;
    if(role!=='cleaner')(result as Row).homeDeals=homeDealsNow;
    const assistantSettings={...defaultAssistantSettings};
    return {...result,administrator,approvals:approvalCards(result,role,this.userId,state.serverTime),assistantSettings,assistantBrief:assistantBrief(result,role,assistantSettings,state.serverTime),workspaces:{[role]:operationOverview(result,this.userId,role,state.serverTime)}};
  }
  async resolveAdministratorIssue(roleValue:unknown,body:Row){
    const role=await this.authorizeWorkspace(roleValue,'administrator/issues'),issue=await this.one('SELECT * FROM administrator_issues WHERE id=?',required(body.id,'Обращение',100));
    if(!issue||!(role==='owner'&&issue.owner_id===this.userId||issue.other_user===this.userId&&issue.other_role===role))throw new DomainError('Обращение недоступно для решения в этой роли.',403);
    // «Меня не заселили» is decided by a person at the platform (lib/pilot-governance.ts), never by the owner it is about:
    // its outcome decides the commission (lib/stay-result.ts) and the hold of the owner's places.
    if(String(issue.description).startsWith(NOT_LET_IN))throw new DomainError('Жалобу «Меня не заселили» разбирает администратор сервиса. Ответьте в обращении, решение примет он.',403);
    const resolution=required(body.resolution,'Как решено обращение',1500),version=number(body.expectedVersion,'Версия обращения',1,10000000);
    const auditId=id(),r=await this.db.batch([
      this.query("UPDATE administrator_issues SET status='resolved',resolution=?,resolved_at=?,version=version+1 WHERE id=? AND status='open' AND version=?",resolution,now(),issue.id,version),
      this.query('INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0',auditId,this.userId,issue.entity_id,JSON.stringify({action:'administrator.issue_resolved',issueId:issue.id,resolution}),now()),
      this.query('INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM audit_events WHERE id=?)',id(),issue.opened_by,'ИИ-администратор: по вашему обращению записано решение: '+resolution,issue.opened_role+':issue-resolved:'+issue.id,0,now(),auditId)
    ]);
    if(!r[0].meta.changes)throw new DomainError('Обращение уже изменилось. Обновите карточку.',409);
    return {message:'Решение сохранено, участник получит уведомление внутри сервиса.'};
  }
  administratorIssueStatement(entity:Row,kind:'booking'|'job',description:string){
    const owner=entity.owner_id===this.userId,role:Role=owner?'owner':kind==='booking'?'guest':'cleaner',other=owner?(kind==='booking'?entity.guest_id:entity.assigned_to):entity.owner_id;
    if(!other)throw new DomainError('У задания пока нет второго участника. Укажите проблему в состоянии жилья.',409);
    const issueId=id();
    return this.query('INSERT INTO administrator_issues(id,owner_id,property_id,entity_kind,entity_id,opened_by,opened_role,other_user,other_role,description,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',issueId,entity.owner_id,entity.property_id,kind,entity.id,this.userId,role,other,owner?(kind==='booking'?'guest':'cleaner'):'owner',description,now());
  }
  // One open issue per pair of participants and booking or cleaning: pressing «Есть проблема» again adds to it instead of
  // opening a second one, so the other side and the AI administrator follow a single thread. A cleaning that passed
  // to another cleaner gets a new thread: the next cleaner never reads, and is never sent into, the previous one's.
  async issueWrite(entity:Row,kind:'booking'|'job',description:string){
    const other=entity.owner_id===this.userId?(kind==='booking'?entity.guest_id:entity.assigned_to):entity.owner_id;
    const open=await this.one("SELECT id FROM administrator_issues WHERE entity_kind=? AND entity_id=? AND opened_by=? AND other_user IS ? AND status='open' ORDER BY created_at DESC LIMIT 1",kind,entity.id,this.userId,other??null);
    // The other side already has an open appeal on the same booking or cleaning: the answer joins it, signed, so the
    // administrator reads both accounts of one transfer in one place instead of two appeals.
    const theirs=!open&&other?await this.one("SELECT id FROM administrator_issues WHERE entity_kind=? AND entity_id=? AND opened_by=? AND other_user=? AND status='open' ORDER BY created_at DESC LIMIT 1",kind,entity.id,other,this.userId):null;
    if(theirs){const who=entity.owner_id===this.userId?'владелец':kind==='booking'?'гость':'исполнитель';return {added:true,reply:true,statement:this.query("UPDATE administrator_issues SET description=substr(description||char(10)||?||?,1,6000),version=version+1 WHERE id=? AND status='open'",'Ответ второй стороны ('+who+', '+new Date(now()*1000).toISOString().slice(0,16).replace('T',' ')+' UTC): ',description,theirs.id)};}
    if(!open)return {added:false,reply:false,statement:this.administratorIssueStatement(entity,kind,description)};
    return {added:true,reply:false,statement:this.query("UPDATE administrator_issues SET description=substr(description||char(10)||'Дополнение: '||?,1,6000),version=version+1 WHERE id=? AND status='open'",description,open.id)};
  }
  // Nobody took the cleaning in its time: the owner looks again on a new window, or says the flat was cleaned without a cleaner.
  async unclaimedAction(j:Row,body:Row){
    const t=now();
    if(j.status!=='open'||j.assigned_to||Number(j.end)>t)throw new DomainError('Срок уборки ещё не прошёл или исполнитель уже есть. Обновите карточку.',409);
    const version=body.expectedVersion===undefined?j.version:number(body.expectedVersion,'Версия задания',1,10000000);
    if(version!==j.version)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
    if(body.action==='repost'){
      // Q-754: the owner may name a later start (within a day) so that several cleanings reposted at once do not all ask
      // for the same hours: one cleaner holds one response for a time (Q-614), and the rest stayed without anybody.
      const later=body.start===undefined||body.start===null||body.start===''?t:Math.floor(Date.parse(String(body.start))/1000);
      if(!Number.isFinite(later)||later<t-300||later>t+86400)throw new DomainError('Новое время уборки: не раньше сейчас и не позже чем через сутки.');
      const window=await releaseWindow(this.db,j,Math.max(t,later));
      if(!window)throw new DomainError('Новое время не найти: гость уже в жилье или следующий заезд меньше чем через полчаса. Закройте уборку, если убрали, или отмените её.',409);
      const r=await this.db.batch([
        this.query("UPDATE cleaning_jobs SET start=?,end=?,overdue_step=0 WHERE id=? AND version=? AND status='open' AND assigned_to IS NULL",window.start,window.end,j.id,j.version),
        // Cleaners answered the old time, not this one: they answer again, nobody is assigned to dates they did not agree to.
        this.query("UPDATE applications SET status='rejected' WHERE job_id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND start=? AND end=?)",j.id,j.id,window.start,window.end),
        this.audit(j.id,'job.reposted')]);
      if(!r[0].meta.changes)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
      return {message:'Уборка снова в поиске до '+new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(window.end*1000))+'. Отклики появятся в карточке.'};
    }
    if(body.confirmed!==true)throw new DomainError('Подтвердите, что уборка выполнена.');
    const r=await this.db.batch([
      this.query("UPDATE cleaning_jobs SET status='completed',completed_at=?,report=CASE WHEN report='' THEN ? ELSE report END WHERE id=? AND version=? AND status='open' AND assigned_to IS NULL",t,'Убрано без исполнителя, закрыто владельцем.',j.id,j.version),
      this.query("UPDATE property_operations SET readiness='ready',version=version+1,updated_at=? WHERE property_id=? AND readiness IN ('cleaning','inspection','awaiting_cleaning') AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='completed') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND status IN ('in_progress','submitted'))",t,j.property_id,j.id,j.property_id),
      this.query("UPDATE applications SET status='rejected' WHERE job_id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='completed')",j.id,j.id),
      this.audit(j.id,'job.closed_without_cleaner')]);
    if(!r[0].meta.changes)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
    // Q-932: the guest who already said «я на месте» and paid is checked in at once, not at the next background tick.
    if(r[1].meta.changes){await afterReady(this.db,j.property_id);await this.arrivalsAfterReady(j.property_id);}
    return {message:'Уборка закрыта.'+(r[1].meta.changes?' Жильё отмечено готовым.':'')};
  }
  // An overdue cleaning (or one about to be): more time, a new cleaner, or the owner closes work that was done.
  async overdueAction(j:Row,body:Row){
    const owner=j.owner_id===this.userId,t=now(),title=j.title||'жильё';
    if(!['assigned','in_progress'].includes(j.status)||!j.assigned_to)throw new DomainError('Задание уже не в работе. Обновите карточку.',409);
    const version=body.expectedVersion===undefined?j.version:number(body.expectedVersion,'Версия задания',1,10000000);
    if(version!==j.version)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
    if(body.action==='extend'){
      const minutes=Number(body.minutes);if(![30,60,120].includes(minutes))throw new DomainError('Выберите 30 минут, 1 или 2 часа.');
      if(!owner&&j.end>t+1800)throw new DomainError('Продлить срок можно за полчаса до окончания уборки или позже.',409);
      const end=Math.max(Number(j.end),t)+minutes*60;
      const next=await this.one("SELECT start FROM bookings WHERE property_id=? AND status='confirmed' AND start>=? AND start<? AND (? IS NULL OR id<>?) ORDER BY start LIMIT 1",j.property_id,j.start,end,j.booking_id,j.booking_id);
      if(next)throw new DomainError('Следующий заезд в '+new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(next.start*1000))+', продлить уборку дальше нельзя.',409);
      // A stay booked in an outside calendar (Airbnb, Booking…) counts the same as ours, as for «Опаздываю».
      const outside=await this.one('SELECT x.start FROM external_blocks x JOIN calendar_sources c ON c.id=x.source_id WHERE x.property_id=? AND c.enabled=1 AND x.start<? AND x.end>? ORDER BY x.start LIMIT 1',j.property_id,end,Math.max(Number(j.end),t));
      if(outside)throw new DomainError('По внешнему календарю заезд в '+new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(Number(outside.start)*1000))+', продлить уборку дальше нельзя.',409);
      const label=minutes<60?minutes+' мин':minutes/60+' ч';
      const r=await this.db.batch([
        this.query("UPDATE cleaning_jobs SET end=?,overdue_step=0 WHERE id=? AND version=? AND status IN ('assigned','in_progress')",end,j.id,j.version),
        this.notify(owner?j.assigned_to:j.owner_id,owner?'Владелец продлил срок уборки «'+title+'» на '+label+'.':'Исполнитель попросил ещё '+label+' на уборку «'+title+'». Срок продлён, если не согласны, найдите замену в карточке уборки.','extended:'+j.id+':'+end,owner?'cleaner':'owner'),
        this.audit(j.id,'job.extended:'+minutes)
      ]);
      if(!r[0].meta.changes)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
      return {message:'Срок продлён на '+label+'.'};
    }
    if(body.action==='release'){
      if(owner&&j.end>t&&j.status==='in_progress')throw new DomainError('Исполнитель ещё в отведённом времени. Найти замену можно после срока.',409);
      const window=await releaseWindow(this.db,j,t);if(!window)throw new DomainError('До следующего заезда меньше получаса: нового исполнителя не найти. Продлите срок или закройте уборку.',409);
      // The owner takes a started cleaning away: the part already done is not lost, an issue with both sides records it.
      const started=owner&&j.status==='in_progress',issue=started?await this.issueWrite(j,'job','Начатая уборка передана другому исполнителю. Договоритесь об оплате сделанной части: исполнитель описывает, что успел, владелец отмечает, сколько перевёл.'):null;
      // Q-728: the owner took the cleaner off: their response counts as the owner's «no» (owner_rejected), so the
      // cancelled job does not call them to respond again. Q-717: the others who answered for the same time and were
      // only closed by that assignment (not by the owner) wait again, unless they are busy then.
      const mine=owner?await this.one('SELECT id FROM applications WHERE job_id=? AND user_id=?',j.id,j.assigned_to):null;
      const same=owner&&window.start===Number(j.start)&&window.end===Number(j.end);
      const when=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(window.start*1000));
      // Q-752: when the AI looks for the replacement itself (the same gate as the open-job dispatch, lib/dispatch.ts:
      // auto offers within the budget and the mandate, or another regular cleaner), the owner is not told to wait for responses.
      const aiFinds=!owner&&!!await this.one('SELECT 1 x FROM operation_rules r JOIN property_policies pp ON pp.property_id=r.property_id WHERE r.property_id=? AND r.auto_offers=1 AND ?<=pp.cleaning_budget AND (pp.mandate_until=0 OR pp.mandate_until>?) UNION ALL SELECT 1 FROM regular_cleaners WHERE property_id=? AND cleaner_id<>? LIMIT 1',j.property_id,Number(j.fee)||0,t,j.property_id,j.assigned_to);
      const r=await this.db.batch([...releaseStatements(this.db,j,window,t,owner?'rejected':'released'),
        ...(issue?[issue.statement]:[]),
        this.notify(owner?j.assigned_to:j.owner_id,owner?'Владелец снял вас с уборки «'+title+'» '+when+'.'+(started?' Вы уже начали работу: напишите в обращении по уборке, что успели сделать, чтобы договориться об оплате.':' Она больше не в ваших заданиях.'):(aiFinds?'Исполнитель отказался от уборки «'+title+'». ИИ ищет замену и сообщит, кто возьмёт.':'Исполнитель отказался от уборки «'+title+'». Уборка снова в поиске, выберите нового исполнителя из откликов.'),'released:'+j.id+':'+j.version,owner?'cleaner':'owner'),
        this.audit(j.id,owner?'job.reassign_requested':'job.released_by_cleaner'),
        ...(mine?[this.query("INSERT INTO audit_events SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND assigned_to IS NULL)",id(),this.userId,j.id,'job.application_rejected:'+mine.id,t,j.id),
          this.query("INSERT INTO audit_events SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND assigned_to IS NULL)",id(),this.userId,j.id,'job.owner_released:'+mine.id,t,j.id)]:[]),
        ...(same?[this.query("UPDATE applications SET status='pending' WHERE job_id=? AND user_id<>? AND status='rejected' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=applications.job_id AND e.action='job.closed_by_assign:'||applications.id) AND NOT EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=applications.job_id AND e.action='job.application_rejected:'||applications.id) AND NOT EXISTS(SELECT 1 FROM profile_details d WHERE d.user_id=applications.user_id AND d.work_status='away') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs o WHERE o.assigned_to=applications.user_id AND o.status IN ('assigned','in_progress') AND o.id<>applications.job_id AND o.start<? AND o.end>?) AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND assigned_to IS NULL)",j.id,j.assigned_to,window.end,window.start,j.id)]:[])]);
      if(!r[0].meta.changes)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
      const back=same?Number(r[r.length-1].meta.changes)||0:0;
      return {message:owner?(back?'Уборка снова в поиске. Откликнувшиеся раньше ждут вашего выбора в карточке: '+back+'.':'Уборка снова в поиске. Новые отклики появятся в карточке.'):'Вы отказались от задания. Владелец получит уведомление.'};
    }
    if(j.status!=='in_progress')throw new DomainError('Закрыть можно только начатую уборку.',409);
    if(body.confirmed!==true)throw new DomainError('Подтвердите, что уборка выполнена.');
    const note=typeof body.note==='string'&&body.note.trim()?body.note.trim().slice(0,500):'';
    const r=await this.db.batch([
      this.query("UPDATE cleaning_jobs SET status='completed',completed_at=?,report=CASE WHEN report='' THEN ? ELSE report END WHERE id=? AND version=? AND status='in_progress'",t,'Закрыто владельцем без отчёта исполнителя.'+(note?' '+note:''),j.id,j.version),
      this.query("UPDATE property_operations SET readiness='ready',version=version+1,updated_at=? WHERE property_id=? AND readiness IN ('cleaning','inspection','awaiting_cleaning') AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='completed') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND status IN ('in_progress','submitted'))",t,j.property_id,j.id,j.property_id),
      this.notify(j.assigned_to,'Владелец закрыл уборку «'+title+'» как выполненную.','closed:'+j.id,'cleaner'),
      this.audit(j.id,'job.closed_by_owner')
    ]);
    if(!r[0].meta.changes)throw new DomainError('Задание уже изменилось. Обновите карточку.',409);
    return {message:'Уборка закрыта как выполненная, жильё отмечено готовым.'};
  }
  async decideApproval(roleValue:unknown,body:Row){
    const role=parseRole(roleValue),state=await this.roleState(role),card=state.approvals.find(c=>c.id===body.id);
    if(!card)throw new DomainError('Согласование уже закрыто, истекло или недоступно. Обновите карточку.',409);
    if(!card.canDecide)throw new DomainError('Решение должна принять другая сторона.',403);
    if(body.revision!==card.revision)throw new DomainError('Условия изменились. Обновите карточку перед решением.',409);
    if(!['accept','reject','deposit'].includes(body.action)||body.action==='deposit'&&!card.depositLabel)throw new DomainError('Выберите принятие или отклонение.');
    const accept=body.action!=='reject';
    if(card.kind==='booking')return this.bookingAction(card.entityId,{action:accept?'confirm':'reject',withDeposit:body.action==='deposit',cleaningFee:body.cleaningFee??card.cleaningFee,expectedVersion:state.bookings.find(b=>b.id===card.entityId)?.terms?.version});
    if(card.kind==='change')return this.decideBookingChange(card.entityId,card.id.slice(7),role,{action:body.action});
    if(card.kind==='price')return decidePriceSuggestion(this,card.id.slice(6),accept);
    if(card.kind==='window')return decideCalendarWindow(this,card.id.slice(7),accept);
    if(card.kind==='forecast')return decideForecast(this,card.id.slice(9),accept);
    if(card.kind==='listing')return decideListingTip(this,card.id.slice(8),accept);
    if(card.kind==='cleaning-fee')return decideCleaningTip(this,card.id.slice(13),accept);
    if(card.kind==='stay')return decideStayOffer(this,card.id.slice(5),accept);
    // «Вы заселились?» (lib/approvals.ts): the guest's answer about a cancelled booking. The owner never sees it;
    // the administrator's morning summary counts the «yes» answers by owner (lib/admin-digest.ts).
    if(card.kind==='stay-check'){await this.audit(card.entityId,accept?'stay.checked:yes':'stay.checked:no').run();return {message:accept?'Спасибо, ответ записан. Владелец его не видит.':'Спасибо, ответ записан.'};}
    if(card.kind==='checkout')return this.bookingAction(card.entityId,{action:accept?'checkout':'dispute_checkout',reason:body.reason,expectedVersion:state.bookings.find(b=>b.id===card.entityId)?.terms?.version});
    const job=state.jobs.find(j=>j.id===card.entityId);
    return this.jobAction(card.entityId,{action:card.kind==='application'?(accept?'assign':'reject_application'):(accept?'approve':'revise'),applicationId:card.id.slice(12),reason:body.reason,expectedVersion:job?.version});
  }
  async saveAssistantSettings(roleValue:unknown,_body:Row){
    await this.authorizeWorkspace(roleValue,'assistant-settings');
    throw new DomainError('Настройки помощника управляются сервисом.',410);
  }

  async requireRole(role: Role) {
    const p = await this.profile();
    if (!p || !JSON.parse(p.roles).includes(role)) throw new DomainError('Заполните профиль и подключите нужную роль.', 403);
    // An account the platform administrator blocked does nothing (lib/account-restrictions.ts).
    if(p.restriction==='blocked')throw new DomainError(BLOCKED_TEXT,403);
    return p;
  }
  audit(entity: string, action: string) { return this.query('INSERT INTO audit_events VALUES (?,?,?,?,?)', id(), this.execution?'system:rental-policy':this.userId, entity, this.execution?JSON.stringify({action,onBehalfOf:this.userId,...this.execution}):action, now()); }
  notify(user: string, body: string, key: string, role:Role) { return this.query('INSERT OR IGNORE INTO notifications VALUES (?,?,?,?,?,?)', id(), user, body, role+':'+key, 0, now()); }
  async operationReceipt(kind:string,body:Row,payload:unknown){const key=body.requestKey?required(body.requestKey,'Ключ операции',120):id(),digest=await operationHash(JSON.stringify(payload)),previous=await this.one('SELECT * FROM operation_receipts WHERE user_id=? AND kind=? AND request_key=?',this.userId,kind,key);if(previous&&previous.payload_hash!==digest)throw new DomainError('Ключ операции уже использован с другими данными.',409);return {key,digest,previous:previous?JSON.parse(previous.result):null};}
  async state(includeCatalog=true) {
    // Q-133: «Новая заявка… Подтвердите её» whose request was answered, cancelled or expired is no longer a live matter;
    // it goes read, so it does not stand unread next to «Гость отменил бронь» / «Заявка истекла».
    await this.query("UPDATE notifications SET read=1 WHERE user_id=? AND read=0 AND substr(dedupe,1,14)='owner:booking:' AND instr(body,'Подтвердите')>0 AND NOT EXISTS(SELECT 1 FROM bookings b WHERE b.id=substr(notifications.dedupe,15) AND b.status='requested' AND b.expires_at>?)",this.userId,now()).run();
    const [profile, properties, ownProperties, bookings, jobs, applications, notifications, messages] = await Promise.all([
      this.profile(),
      includeCatalog?this.all('SELECT id,title,city,district,description,price,rooms,capacity,cleaning_minutes,stay_class,demo_owner,published FROM properties p WHERE published=1 AND (demo_owner IS NULL OR demo_owner=?) AND '+pilotPropertyVisibleSql('p',this.userId)+' AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id) ORDER BY created_at DESC', this.userId):Promise.resolve([]),
      this.all('SELECT p.*,EXISTS(SELECT 1 FROM calendar_sources cs WHERE cs.property_id=p.id AND cs.enabled=1 AND cs.url<>\'\' AND (cs.last_success IS NULL OR cs.last_success<unixepoch()-3600 OR cs.last_error<>\'\')) calendar_stale,(SELECT c.name FROM regular_cleaners r JOIN profiles c ON c.id=r.cleaner_id WHERE r.property_id=p.id) regular_cleaner_name,(SELECT group_concat(a.name,\', \') FROM property_staff x JOIN auth_accounts a ON a.id=x.staff_id WHERE x.property_id=p.id) staff_name,(SELECT MAX(x.end) FROM external_blocks x JOIN calendar_sources c ON c.id=x.source_id WHERE x.property_id=p.id AND c.external_property_id IN (\'aiqonaq:busy\',\'aiqonaq:busy:\'||p.id) AND x.start<=unixepoch() AND x.end>unixepoch()) busy_until,(SELECT COALESCE(SUM(v.shown),0) FROM property_views v WHERE v.property_id=p.id AND v.day>CAST((unixepoch()+18000)/86400 AS INTEGER)-7) views_week FROM properties p WHERE p.owner_id=? AND p.archived_at IS NULL AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id) ORDER BY p.created_at DESC', this.userId),
      // Q-522: the owner tells the rooms of one type apart — «Стандарт · №2 из 4» (the lead is №1, the copies by creation).
      this.all(`SELECT b.*,p.title||CASE WHEN p.owner_id=? AND EXISTS(SELECT 1 FROM room_units ru WHERE ru.property_id=p.id OR ru.lead_id=p.id) THEN ' · №'||(1+(SELECT COUNT(*) FROM room_units me JOIN room_units u2 ON u2.lead_id=me.lead_id WHERE me.property_id=p.id AND (u2.created_at<me.created_at OR u2.created_at=me.created_at AND u2.property_id<=me.property_id)))||' из '||(1+(SELECT COUNT(*) FROM room_units u3 WHERE u3.lead_id=COALESCE((SELECT lead_id FROM room_units WHERE property_id=p.id),p.id))) ELSE '' END title,(SELECT json_extract(details,'$.type') FROM property_details WHERE property_id=p.id) property_type,(SELECT json_extract(details,'$.checkinMethod') FROM property_details WHERE property_id=p.id) checkin_method,p.owner_id,p.city,p.district,p.demo_owner,(SELECT photos FROM property_details WHERE property_id=p.id) property_photos,
        CASE WHEN p.owner_id=? OR (b.guest_id=? AND b.status='confirmed') THEN p.address ELSE NULL END address,
        (SELECT json_object('state',a.state,'city',a.city,'district',a.district,'address',a.address) FROM booking_addresses a WHERE a.booking_id=b.id) agreed_row,
        (SELECT json_object('reason',g.reason,'reportedAt',g.reported_at,'replacedBy',g.replaced_by) FROM checkin_guarantees g WHERE g.booking_id=b.id) guarantee_row,
        CASE WHEN b.guest_id=? THEN (SELECT json_object('bookingId',g.booking_id,'title',gp.title,'refund',COALESCE(gt.refund_due,0)) FROM checkin_guarantees g JOIN bookings gb ON gb.id=g.booking_id JOIN properties gp ON gp.id=gb.property_id LEFT JOIN booking_terms gt ON gt.booking_id=gb.id WHERE g.replaced_by=b.id) ELSE NULL END replaces_row,
        (SELECT rating FROM stay_reviews r WHERE r.booking_id=b.id) review_rating,
        (SELECT json_object('verdict',verdict,'issues',json(issues),'note',note,'cleaner_photos',cleaner_photos,'created_at',created_at) FROM stay_handovers h WHERE h.booking_id=b.id) handover_row,
        (SELECT COUNT(*) FROM stay_photos f WHERE f.booking_id=b.id AND f.phase='checkin') checkin_photos,
        (SELECT COUNT(*) FROM payment_receipts r WHERE r.booking_id=b.id) receipts,
        (SELECT COUNT(*) FROM stay_photos f WHERE f.booking_id=b.id AND f.phase='handover' AND EXISTS(SELECT 1 FROM stay_handovers x WHERE x.booking_id=b.id)) handover_photos,
        CASE WHEN p.owner_id=? THEN (SELECT COUNT(*) FROM job_evidence e JOIN cleaning_jobs j ON j.id=e.job_id WHERE j.booking_id=b.id AND e.phase IN ('before','damage')) ELSE 0 END cleaner_photos,
        CASE WHEN p.owner_id=? THEN (SELECT COUNT(*) FROM job_evidence e JOIN cleaning_jobs j ON j.id=e.job_id WHERE j.booking_id=b.id AND e.phase='damage') ELSE 0 END cleaner_damage,
        CASE WHEN p.owner_id=? THEN NULLIF(TRIM(COALESCE((SELECT group_concat(d,' · ') FROM (SELECT substr(replace(i.description,char(10),' '),1,200) d FROM administrator_issues i JOIN cleaning_jobs j ON j.id=i.entity_id WHERE i.entity_kind='job' AND i.opened_role='cleaner' AND j.booking_id=b.id ORDER BY i.created_at DESC LIMIT 3)),'')||' · '||COALESCE((SELECT j.report FROM cleaning_jobs j WHERE j.booking_id=b.id AND j.status IN ('submitted','completed') AND j.report<>'' AND j.report<>'Всё сделано по чек-листу, замечаний нет.' AND substr(j.report,1,25)<>'Всё сделано по чек-листу.' ORDER BY j.submitted_at DESC LIMIT 1),''),' ·'),'') ELSE NULL END cleaner_note,
        CASE WHEN p.owner_id=? OR (b.guest_id=? AND ${PHONE_OPEN_SQL}) THEN o.contact ELSE NULL END owner_contact,
        CASE WHEN p.owner_id=? OR (b.guest_id=? AND b.status='confirmed') THEN (SELECT json_object('phone',phone,'recipient',recipient,'link',link,'changed_at',changed_at) FROM payout_details d WHERE d.user_id=p.owner_id AND d.phone<>'') ELSE NULL END owner_pay_row,
        CASE WHEN p.owner_id=? OR (b.guest_id=? AND b.status='confirmed') THEN (SELECT json_object('phone',phone,'recipient',recipient,'link',link,'locked_at',locked_at) FROM booking_payouts x WHERE x.booking_id=b.id) ELSE NULL END locked_pay_row,
        CASE WHEN p.owner_id=? THEN g.name ELSE NULL END guest_name,
        CASE WHEN p.owner_id=? AND ${PHONE_OPEN_SQL} THEN g.contact ELSE NULL END guest_contact,
        CASE WHEN p.owner_id=? THEN (SELECT json_object('level',level,'score',score,'reasons',reasons,'deposit_advice',deposit_advice,'phone_verified',phone_verified,'held',held) FROM booking_risks WHERE booking_id=b.id) ELSE NULL END risk_row,
        CASE WHEN b.status='cancelled' AND EXISTS(SELECT 1 FROM platform_commissions pc WHERE pc.booking_id=b.id) AND NOT EXISTS(SELECT 1 FROM audit_events a WHERE a.entity_id=b.id AND a.action LIKE 'stay.checked:%') AND NOT EXISTS(SELECT 1 FROM booking_terms rt WHERE rt.booking_id=b.id AND rt.refund_confirmed_at IS NOT NULL) THEN 1 ELSE 0 END stay_check,
        CASE WHEN b.status='cancelled' AND EXISTS(SELECT 1 FROM audit_events a WHERE a.entity_id=b.id AND a.action='booking.cancelled' AND a.actor_id=p.owner_id AND b.guest_id<>p.owner_id) THEN 1 ELSE 0 END owner_cancelled,
        CASE WHEN b.status='cancelled' THEN (SELECT a.action FROM audit_events a WHERE a.entity_id=b.id AND a.action IN ('booking.unpaid_released','booking.no_show_closed','booking.no_show_released') ORDER BY a.created_at DESC LIMIT 1) END ai_closed,
        CASE WHEN b.status='cancelled' THEN (SELECT MAX(a.created_at) FROM audit_events a WHERE a.entity_id=b.id AND (a.action='booking.rejected' OR substr(a.action,1,28)='{"action":"booking.rejected"')) ELSE NULL END owner_rejected_at
        FROM bookings b JOIN properties p ON p.id=b.property_id LEFT JOIN profiles o ON o.id=p.owner_id LEFT JOIN profiles g ON g.id=b.guest_id
        WHERE b.guest_id=? OR p.owner_id=? ORDER BY b.start DESC`, ...Array(18).fill(this.userId)),
      this.all(`SELECT j.*,EXISTS(SELECT 1 FROM regular_cleaners rc WHERE rc.property_id=j.property_id AND rc.cleaner_id=COALESCE(j.assigned_to,?)) regular,EXISTS(SELECT 1 FROM notifications nl WHERE nl.dedupe='owner:cleaner-late:'||j.id) late_said,EXISTS(SELECT 1 FROM property_policies pp WHERE pp.property_id=j.property_id AND pp.auto_assign=1 AND j.fee<=pp.cleaning_budget AND (pp.mandate_until IS NULL OR pp.mandate_until=0 OR pp.mandate_until>CAST(strftime('%s','now') AS INTEGER))) owner_auto,/* Q-977 */EXISTS(SELECT 1 FROM audit_events la WHERE la.entity_id=j.id AND la.action='job.cleaner_late' AND la.actor_id=j.assigned_to) cleaner_late,CASE WHEN j.owner_id=? OR j.assigned_to=? THEN (SELECT status FROM cleaning_holds h WHERE h.job_id=j.id AND h.cleaner_id=j.assigned_to AND h.status<>'returned') END guarantee,(j.booking_id IS NULL OR EXISTS(SELECT 1 FROM booking_terms t WHERE t.booking_id=j.booking_id AND t.actual_checkout IS NOT NULL)) checkout_confirmed,(j.status='cancelled' AND EXISTS(SELECT 1 FROM bookings bx WHERE bx.id=j.booking_id AND bx.status='cancelled')) booking_cancelled,CASE WHEN j.status IN ('assigned','in_progress') THEN (SELECT MIN(nb.start) FROM bookings nb WHERE nb.property_id=j.property_id AND nb.status='confirmed' AND nb.start>=j.start AND (j.booking_id IS NULL OR nb.id<>j.booking_id)) END next_arrival,COALESCE((SELECT require_photos FROM operation_rules r WHERE r.property_id=j.property_id),0) photos_required,p.title,p.city,p.district,p.rooms,p.capacity,p.cleaning_minutes,p.demo_owner,(SELECT photos FROM property_details WHERE property_id=p.id) property_photos,(SELECT details FROM property_details WHERE property_id=p.id) property_details,CASE WHEN j.status='open' THEN p.address END open_address,
        CASE WHEN j.owner_id=? OR j.assigned_to=? THEN p.address ELSE NULL END address,
        CASE WHEN j.owner_id=? OR j.assigned_to=? THEN o.contact ELSE NULL END owner_contact,
        (SELECT COUNT(*) FROM payment_receipts r WHERE r.job_id=j.id) receipts,
        CASE WHEN j.status='completed' THEN EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.assigned_to AND n.dedupe='cleaner:approved:'||j.id AND substr(n.body,1,16)='ИИ-администратор') ELSE 0 END ai_accepted,
        CASE WHEN j.status='submitted' THEN EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=j.owner_id AND n.dedupe='owner:administrator-review-issue:'||j.id||':'||j.version) ELSE 0 END review_issue,
        CASE WHEN j.owner_id=? AND j.assigned_to IS NOT NULL THEN (SELECT json_object('phone',phone,'recipient',recipient,'link',link,'changed_at',changed_at) FROM payout_details d WHERE d.user_id=j.assigned_to AND d.phone<>'') ELSE NULL END cleaner_pay_row
        FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id LEFT JOIN profiles o ON o.id=j.owner_id
        WHERE (j.owner_id=? OR j.assigned_to=? OR (j.status='open' AND j.end>? AND ${sameWorldSql('j.owner_id',this.userId)})) AND (p.demo_owner IS NULL OR p.demo_owner=?) ORDER BY j.start`, this.userId,this.userId,this.userId,this.userId,this.userId,this.userId,this.userId,this.userId,this.userId,this.userId,now(),this.userId),
      this.all(`SELECT a.*,p.name,p.experience,p.availability,p.districts,(SELECT pr.demo_owner FROM properties pr WHERE pr.id=j.property_id) job_demo,CASE WHEN a.status='rejected' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.action='job.application_rejected:'||a.id) THEN 1 ELSE 0 END owner_rejected,CASE WHEN a.status='rejected' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.action='job.owner_released:'||a.id) THEN 1 ELSE 0 END owner_released,CASE WHEN a.status='removed' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.actor_id=a.user_id AND e.action='job.cleaner_late') THEN 1 ELSE 0 END late_warned FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id JOIN profiles p ON p.id=a.user_id WHERE a.user_id=? OR j.owner_id=?`, this.userId,this.userId),
      this.all('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 40', this.userId),
      this.all('SELECT * FROM (SELECT * FROM messages WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT 100) ORDER BY created_at', this.userId).then(rows=>rows.map(m=>({...m,...splitScreen(m.body)}) as Row)),
    ]);
    const serverTime=now();
    // Only the rules of the places this person sees: the whole table would be read on every refresh of the app.
    const placeIds=JSON.stringify([...new Set([...properties,...ownProperties].map(p=>p.id).concat(bookings.map(b=>b.property_id)))]);
    // The rules and the money of the places go in one round trip to the base (each query is a trip from the Worker).
    const [[policies,operations,terms,changes],[financeBalances,jobPayments]]=await Promise.all([Promise.all([this.all('SELECT * FROM property_policies WHERE property_id IN (SELECT value FROM json_each(?))',placeIds),this.all('SELECT * FROM property_operations WHERE property_id IN (SELECT value FROM json_each(?))',placeIds),this.all('SELECT t.* FROM booking_terms t JOIN bookings b ON b.id=t.booking_id JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? OR p.owner_id=?',this.userId,this.userId),this.all('SELECT c.* FROM booking_changes c JOIN bookings b ON b.id=c.booking_id JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? OR p.owner_id=? ORDER BY c.created_at DESC',this.userId,this.userId)]),
      Promise.all([
      this.all("SELECT f.booking_id,SUM(CASE WHEN f.kind='deposit' THEN f.amount ELSE 0 END) deposit_received,SUM(CASE WHEN f.kind='deposit_return' THEN f.amount ELSE 0 END) deposit_returned,SUM(CASE WHEN f.kind='refund' THEN f.amount ELSE 0 END) refunded,COALESCE((SELECT CAST(substr(a.action,24) AS INTEGER) FROM audit_events a WHERE a.entity_id=f.booking_id AND substr(a.action,1,23)='booking.back_confirmed:' ORDER BY a.created_at DESC,a.rowid DESC LIMIT 1),0) back_confirmed FROM finance_entries f JOIN bookings b ON b.id=f.booking_id JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? OR p.owner_id=? GROUP BY f.booking_id",this.userId,this.userId),
      this.all("SELECT f.job_id,SUM(f.amount) paid FROM finance_entries f JOIN cleaning_jobs j ON j.id=f.job_id WHERE f.kind='job_payment' AND (j.owner_id=? OR j.assigned_to=?) GROUP BY f.job_id",this.userId,this.userId)
    ])]);
    const enrichedTerms:Row[]=terms.map(t=>{const f=financeBalances.find(f=>f.booking_id===t.booking_id),received=f?.deposit_received??(t.deposit_status==='owner_verified'?t.deposit:0),returned=f?.deposit_returned??(t.deposit_returned_at?t.deposit:0);return {...t,deposit_received_amount:received,deposit_returned_amount:returned,deposit_balance:Math.max(0,received-returned-(Number(t.deposit_kept)||0)),refunded_amount:f?.refunded||0,/* Q-969: what the guest already confirmed; a later return asks only about the new part. */back_confirmed:Number(f?.back_confirmed)||0};});
    const policyFor=(p:Row)=>policies.find(v=>v.property_id===p.id)||defaultPolicy;
    // What cancelling right now would cost, for the card: the same rule the cancel action applies.
    const cancelFor=(b:Row,as?:'guest')=>{const t=enrichedTerms.find(v=>v.booking_id===b.id);if(!t||!['requested','confirmed'].includes(b.status)||t.actual_checkin)return null;// Not let in and waited ten minutes (lib/checkin-guarantee.ts): the guest leaves by the owner's terms.
      const waited=(()=>{try{const g=b.guarantee_row?JSON.parse(b.guarantee_row):null;return !!g&&Number(g.reportedAt)+GUARANTEE_WAIT<=serverTime&&!t.checkin_reported_at;}catch{return false;}})();
      return cancellationTerms({by:as||(b.owner_id===this.userId||b.agreed_row||waited?'owner':'guest'),status:b.status,mode:t.billing_mode,rate:t.rate,units:t.units,amount:b.amount,paid:t.paid_amount,deposit:t.deposit_status==='owner_verified'?t.deposit:0,start:b.start,minHours:t.min_hours||policies.find(v=>v.property_id===b.property_id)?.min_hours||1,at:serverTime,banquet:!!t.occasion});};
    // Completed stays per own place: prepayments open after five of them (lib/prepay.ts).
    const [stayRows,guests,roomCountsOwn]=await Promise.all([
      ownProperties.length?this.all("SELECT b.property_id,COUNT(*) n FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id WHERE p.owner_id=? AND b.status='completed' AND t.actual_checkout IS NOT NULL AND b.guest_id<>p.owner_id GROUP BY b.property_id",this.userId):Promise.resolve([] as Row[]),
      reliabilityFor(this.db,'guest',bookings.filter(b=>b.owner_id===this.userId&&b.status==='requested').map(b=>b.guest_id)),
      ownProperties.length||properties.length?roomCounts(this.db):Promise.resolve(new Map<string,number>()),
    ]);
    const stays=new Map<string,number>(stayRows.map(r=>[r.property_id,Number(r.n)]));
    // The catalogue and the person's own places are read together.
    const [shownProperties,shownOwn]=await Promise.all([
      this.enrichProperties(properties.map(p=>({...p,...(roomCountsOwn.has(p.id)?{units:{total:roomCountsOwn.get(p.id)}}:{}),policy:publicPolicy(policyFor(p))}))),
      Promise.all(ownProperties.map(async p=>({...p,...(roomCountsOwn.has(p.id)?{units:{...await roomState(this.db,p.id),inside:await roomsInside(this.db,p.id)}}:{}),policy:policyFor(p),operation:operations.find(v=>v.property_id===p.id),prepay:prepayState(policyFor(p).prepay_percent,stays.get(p.id)||0)}))).then(list=>this.enrichProperties(list,true)),
    ]);
    const state={ profile, properties:shownProperties.map((p:Row):Row=>({...p,stay_class:classOfRow(p,p.details)})), ownProperties:shownOwn, bookings:bookings.map(({risk_row,handover_row,owner_pay_row,locked_pay_row,guarantee_row,replaces_row,...b}) => ({...b,guarantee:guarantee_row?JSON.parse(guarantee_row):null,replaces:replaces_row?JSON.parse(replaces_row):null,pay_change:payChange(locked_pay_row,owner_pay_row),owner_pay:owner_pay_row&&(b.owner_id===this.userId||payoutOpen({...b,terms:enrichedTerms.find(t=>t.booking_id===b.id)},serverTime))?guestPayout(JSON.parse(owner_pay_row),b.owner_id===this.userId||phoneOpens(b,serverTime)):null,risk:riskFromRow(risk_row?JSON.parse(risk_row):null),handover:handover_row?JSON.parse(handover_row):null,...(b.owner_id===this.userId?{guest_reliability:guests.get(b.guest_id)}:{}),status:b.status==='requested' && b.expires_at<=serverTime?'expired':b.status,terms:enrichedTerms.find(t=>t.booking_id===b.id),cancel_terms:cancelFor({...b,guarantee_row}),...(b.owner_id===this.userId?{no_show_terms:cancelFor(b,'guest')}:{}),changes:changes.filter(c=>c.booking_id===b.id).map(c=>({...c,status:c.status==='pending'&&c.expires_at<=serverTime?'expired':c.status})),readiness:operations.find(o=>o.property_id===b.property_id)?.readiness})), jobs:jobs.map(({open_address,cleaner_pay_row,...j}:Row):Row=>({...j,cleaner_pay:cleaner_pay_row?JSON.parse(cleaner_pay_row):null,street:streetAddress(open_address),settlement_paid:jobPayments.find(p=>p.job_id===j.id)?.paid??(j.settled_at?j.fee:0),checkout_confirmed:!j.booking_id||!!j.checkout_confirmed})), applications, notifications, messages, serverTime, integrations:{ai:false,telegram:false,whatsapp:false,payments:false} };
    return {...state,workspaces:Object.fromEntries(roles.map(role=>[role,operationOverview(state,this.userId,role,serverTime)]))};
  }
  async publicCatalog(options:{syntheticPreview?:boolean;rooms?:boolean}={}) {
    const visible=pilotPropertyVisibleSql('p',this.userId),visibility=options.syntheticPreview?"("+visible+" OR p.description LIKE 'СИНТЕТИЧЕСКОЕ ОБЪЯВЛЕНИЕ%')":visible;
    // The rooms of a card (lib/room-units.ts) are searched one by one, but listed only as their card.
    const rooms=options.rooms?'':' AND NOT EXISTS(SELECT 1 FROM room_units u WHERE u.property_id=p.id)';
    const properties=await this.all('SELECT id,title,city,district,description,price,rooms,capacity,cleaning_minutes,stay_class,CASE WHEN '+visible+' THEN 0 ELSE 1 END test_preview'+(options.rooms?',(SELECT u.lead_id FROM room_units u WHERE u.property_id=p.id) room_lead':'')+' FROM properties p WHERE published=1 AND demo_owner IS NULL AND '+visibility+rooms+' ORDER BY created_at DESC');
    const policies=await this.all('SELECT * FROM property_policies WHERE property_id IN (SELECT value FROM json_each(?))',JSON.stringify(properties.map(p=>p.id)));
    // The class a guest sees (lib/stay-class.ts): the one set for the place, else what the rules estimate from it.
    return {properties:(await this.enrichProperties(properties.map(p=>({...p,policy:publicPolicy(policies.find(v=>v.property_id===p.id))})))).map((p:Row):Row=>({...p,stay_class:classOfRow(p,p.details)}))};
  }
  async publicSearch(filters:Record<string,string>={},options:{syntheticPreview?:boolean;matching?:boolean;ignorePrep?:boolean;readyIds?:string[];arrival?:{around:number|null};exactKinds?:boolean}={}){
    const city=String(filters.city||'').trim(),mode=filters.mode||'daily',guests=number(filters.guests||1,'Гости',1,1000);
    if(city.length>80||!['daily','hourly','night'].includes(mode))throw new DomainError('Проверьте город и вид аренды.');
    const catalog=await this.publicCatalog({...options,rooms:true}),cities=[...new Set(catalog.properties.map(p=>String(p.city)))].sort();
    const cityKey=city.toLocaleLowerCase('ru'),exactCity=catalog.properties.some(p=>String(p.city).toLocaleLowerCase('ru')===cityKey);
    // Homes unless the bath category is asked for by name or by its types: a bath never shows among homes.
    const kinds=Array.isArray(filters.kinds)?filters.kinds:[],category=categories[filters.category]?filters.category:searchCategory(kinds);
    // A card of many alike (lib/room-units.ts) also takes a company larger than one of its beds or rooms: as many as it needs.
    const roomLead=new Map<string,string>(catalog.properties.filter(p=>p.room_lead).map(p=>[String(p.id),String(p.room_lead)])),roomTotal=new Map<string,number>();
    for(const lead of roomLead.values())roomTotal.set(lead,(roomTotal.get(lead)||1)+1);
    let items=catalog.properties.filter(p=>(!city||(exactCity?String(p.city).toLocaleLowerCase('ru')===cityKey:String(p.city).toLocaleLowerCase('ru').includes(cityKey)))&&(p.capacity>=guests||(roomTotal.get(roomLead.get(String(p.id))||String(p.id))||1)*p.capacity>=guests)&&(mode!=='hourly'||p.policy.hourly_price>0)&&kindCategory(p.details?.type)===category&&(!options.exactKinds||!kinds.length||(kinds as string[]).includes(p.details?.type)));
    let range:{start:number;end:number}|null=null,later:Row[]=[],arrivalSet:{steps:number[];at:number}|null=null;
    const arrivalOf=new Map<string,string>();
    if(filters.start||filters.end){
      range=interval(filters.start,filters.end);
      const {start,end}=range;
      // The arrival strip (lib/arrival-ready.ts): the same stays, cleanings and blocks, fetched once for every step of it.
      const steps=options.arrival?arrivalSteps(start,options.arrival.around,now()):[];
      const strip=options.arrival?await busyAround(this.db,steps[0],steps[steps.length-1]+end-start,now()):null;
      const [booked,cleaning,external,stale]=strip?[strip.filter(b=>{const p=items.find(p=>p.id===b.property_id);return !!p&&b.start<end+(Number(p.cleaning_minutes)||0)*60&&b.until>start;}),[],[],await this.all("SELECT DISTINCT property_id FROM calendar_sources WHERE enabled=1 AND url<>'' AND (last_success IS NULL OR last_success<? OR last_error<>'')",now()-3600)]:await Promise.all([
        this.all("SELECT DISTINCT b.property_id FROM bookings b JOIN properties p ON p.id=b.property_id WHERE (b.status='confirmed' OR (b.status='requested' AND b.expires_at>?) OR "+quickDone('b.')+") AND b.start<?+p.cleaning_minutes*60 AND b.occupied_until>?",now(),now(),end,start),
        this.all("SELECT DISTINCT j.property_id FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.status IN ('open','assigned','in_progress','submitted') AND MIN(j.start,COALESCE((SELECT end FROM bookings WHERE id=j.booking_id),j.start))<?+p.cleaning_minutes*60 AND j.end>?",end,start),
        this.all('SELECT DISTINCT x.property_id FROM external_blocks x JOIN calendar_sources s ON s.id=x.source_id JOIN properties p ON p.id=x.property_id WHERE s.enabled=1 AND x.start<?+p.cleaning_minutes*60 AND x.end>?',end,start),
        this.all("SELECT DISTINCT property_id FROM calendar_sources WHERE enabled=1 AND url<>'' AND (last_success IS NULL OR last_success<? OR last_error<>'')",now()-3600),
      ]);
      const occupied=new Set([...booked,...cleaning,...external,...stale].map(p=>p.property_id));
      // Every home of the city that passes all but the time, with its code for each step; the ones not free at the asked
      // time are priced at their first free step, so the guest sees «С 19:00» and what it costs.
      if(strip){
        const staleIds=new Set(stale.map(p=>p.property_id)),length=end-start,stripWindows=mode==='hourly'?await openWindowsIn(this.db,steps[0],steps[steps.length-1]+length):[];
        later=items.filter(p=>!staleIds.has(p.id)&&!['maintenance','blocked'].includes(p.display_status.code)).flatMap(p=>{
          const codes=arrivalCodes(p,strip.filter(b=>b.property_id===p.id),steps,length,now(),options.readyIds?.includes(p.id));
          // The first free step after the asked arrival; else the latest before it (the strip counts it at its own steps).
          let first=steps.findIndex((t,i)=>codes[i]!=='-'&&t>start);
          if(first<0)first=[...codes].map((c,i)=>c!=='-'?i:-1).filter(i=>i>=0).pop()??-1;
          arrivalOf.set(p.id,codes);
          if(first<0)return [];
          try{const at=steps[first],price=withGuests(windowQuote(placePrice(p,at,at+length,mode),p.policy.hourly_price,windowAt(stripWindows,p.id,at,at+length)),hallRate(String(p.details?.type||''),p.price,p.policy).policy,guests);return [{...p,arrival:codes,arrivalFrom:at,estimate:{amount:price.amount,periods:price.periods,rate:price.price,unitLabel:price.unitLabel,billingMode:price.billingMode,surcharge:Number((price as Row).guestSurcharge)||0,...(price.window?{window:price.window}:{})}}];}catch(error){if(error instanceof DomainError)return [];throw error;}
        });
        arrivalSet={steps,at:start};
      }
      items=items.filter(p=>!occupied.has(p.id)&&!['maintenance','blocked'].includes(p.display_status.code)&&(start>now()+60||p.display_status.code==='ready')
        // A place that is made ready before the guests is not offered sooner than that takes.
        &&(options.ignorePrep||options.readyIds?.includes(p.id)||!tooSoon(p.policy,start,now())));
      const windows=mode==='hourly'?await openWindowsFor(this.db,start,end):new Map();
      items=items.flatMap(p=>{try{const price=withGuests(windowQuote(placePrice(p,start,end,mode),p.policy.hourly_price,windows.get(p.id)),hallRate(String(p.details?.type||''),p.price,p.policy).policy,guests);return [{...p,estimate:{amount:price.amount,periods:price.periods,rate:price.price,unitLabel:price.unitLabel,billingMode:price.billingMode,surcharge:Number((price as Row).guestSurcharge)||0,...(price.window?{window:price.window}:{})}}];}catch(error){if(error instanceof DomainError)return [];throw error;}});
      // «Цена выгодная»: compared with the other free flats of the city for the same dates, before any budget or page cuts them.
      items=markDeals(items);
    }
    // Open calendar windows: guests see the discounted hourly price and until when it lasts.
    if(!range){const windows=await openWindowsFor(this.db,null,null);if(windows.size)items=items.map(p=>{const w=windows.get(p.id);return w&&w.hourly_to<p.policy.hourly_price?{...p,window:{percent:Math.round((1-w.hourly_to/p.policy.hourly_price)*100),start:w.start,end:w.end,hourly:w.hourly_to}}:p;});}
    const pageInput=number(filters.page||1,'Страница',1,100000),limit=number(filters.limit||24,'На странице',1,60),minPrice=number(filters.minPrice||0,'Минимальная цена',0,100000000),maxPrice=number(filters.maxPrice||100000000,'Максимальная цена',0,100000000),rooms=number(filters.rooms||0,'Комнаты',0,20),sort=filters.sort||'recommended';
    if(minPrice>maxPrice||!['recommended','price-asc','price-desc'].includes(sort)||filters.roomsExact&&!['0','1'].includes(filters.roomsExact))throw new DomainError('Проверьте цену, число комнат и сортировку.');
    const rate=(p:Row)=>range?p.estimate?.amount:(mode==='hourly'?p.policy.hourly_price:p.price);
    items=items.filter(p=>(!rooms||(filters.roomsExact==='1'?p.rooms===rooms:p.rooms>=rooms))&&rate(p)>=minPrice&&rate(p)<=maxPrice);
    if(sort!=='recommended')items.sort((a,b)=>(sort==='price-asc'?1:-1)*(rate(a)-rate(b))||String(a.id).localeCompare(String(b.id)));
    // «Номера одного типа»: one card per type of room, saying how many of its rooms are free at the asked time.
    if(roomLead.size){items=sharedBeds(collapseRooms(items,roomLead,roomTotal,!!range),guests);later=sharedBeds(collapseRooms(later,roomLead,roomTotal,!!range),guests);}
    // A car place whose load nobody marks goes after those that do (lib/bay-plan.ts «Загрузка не обновлялась»).
    if(sort==='recommended'&&items.some(p=>p.bays?.stale))items=[...items.filter(p=>!p.bays?.stale),...items.filter(p=>p.bays?.stale)];
    const total=items.length,totalPages=Math.max(1,Math.ceil(total/limit)),page=Math.min(pageInput,totalPages);
    let pageItems:Row[]=options.matching?items:items.slice((page-1)*limit,page*limit);
    // The strip: each found home carries its codes; the others free later are kept apart, off the found list.
    if(arrivalSet){const found=new Set(pageItems.map(p=>p.id));pageItems=pageItems.map(p=>({...p,arrival:arrivalOf.get(p.id)||''}));later=later.filter(p=>!found.has(p.id));}
    if(filters.map==='1'&&(pageItems.length||later.length)){const locations=options.matching?await this.all('SELECT l.*,p.city,p.district,p.address FROM property_locations l JOIN properties p ON p.id=l.property_id WHERE p.published=1'):await this.all('SELECT l.*,p.city,p.district,p.address FROM property_locations l JOIN properties p ON p.id=l.property_id WHERE p.id IN ('+pageItems.map(()=>'?').join(',')+')',...pageItems.map(p=>p.id));const placed=(p:Row)=>{const l=locations.find(l=>l.property_id===p.id);return {...p,location:l&&l.address_fingerprint===[l.city,l.district,l.address].join('|')?publicPoint(l):null};};pageItems=pageItems.map(placed);later=later.map(placed);}
    return {...(arrivalSet?{arrival:arrivalSet,later}:{}),properties:pageItems,total,page,limit,totalPages,cities,filters:{city,mode,guests,minPrice,maxPrice,rooms,sort,...(range?{start:range.start,end:range.end}:{})},availabilityChecked:!!range,...(filters.map==='1'?{center:mapCities[Object.keys(mapCities).find(c=>c.toLocaleLowerCase('ru')===city.toLocaleLowerCase('ru'))||'']||[67,48]}:{})};
  }
  async publicMedia(mediaId:string,bucket?:R2Bucket){
    const image=await this.one(`SELECT m.data,m.object_key,m.width,m.height FROM media m WHERE m.id=? AND m.kind='property' AND EXISTS(SELECT 1 FROM property_details d JOIN properties p ON p.id=d.property_id,json_each(d.photos) f WHERE f.value=m.id AND p.published=1 AND p.demo_owner IS NULL AND ${pilotPropertyVisibleSql('p')})`,required(mediaId,'Фото',100));
    if(!image)throw new DomainError('Фотография недоступна.',404);return this.mediaBody(image,bucket);
  }
  async connectRole(roleValue:unknown,body:Row={}){
    const role=parseRole(roleValue),profile=await this.profile();
    if(!profile)throw new DomainError('Сначала войдите или создайте аккаунт.',403);
    const name=required(role==='guest'?profile.name:body.name??profile.name,'Имя',100),contact=required(role==='guest'?profile.contact:body.contact??profile.contact,'Контакт',120),city=required(role==='guest'?profile.city:body.city??profile.city,'Город',80);
    const districts=String(body.districts??profile.districts??'').trim(),experience=String(body.experience??profile.experience??'').trim(),availability=String(body.availability??profile.availability??'').trim();
    if(role==='cleaner'&&(!experience||districts.length>300||experience.length>1000||availability.length>300))throw new DomainError('Для работы на уборках укажите опыт уборки.');
    if(role==='cleaner'&&[districts,experience,availability].some(hasContactWays))throw new DomainError(PROFILE_CONTACTS,422);
    await this.db.batch([
      this.query("UPDATE profiles SET roles=CASE WHEN EXISTS(SELECT 1 FROM json_each(roles) WHERE value='guest') THEN roles ELSE json_insert(roles,'$[#]','guest') END WHERE id=?",this.userId),
      this.query("UPDATE profiles SET name=?,contact=?,city=?,roles=CASE WHEN EXISTS(SELECT 1 FROM json_each(roles) WHERE value=?) THEN roles ELSE json_insert(roles,'$[#]',?) END,districts=CASE WHEN ?='cleaner' THEN ? ELSE districts END,experience=CASE WHEN ?='cleaner' THEN ? ELSE experience END,availability=CASE WHEN ?='cleaner' THEN ? ELSE availability END WHERE id=?",name,contact,city,role,role,role,districts,role,experience,role,availability,this.userId),
      this.query('UPDATE profile_details SET version=version+1,revision=?,updated_at=? WHERE user_id=?',id(),now(),this.userId),
      this.audit(this.userId,'role.connected:'+role),
    ]);
    return {message:'Рабочий профиль подключён.',role,profile:await this.profile()};
  }
  async savePolicy(propertyId:string,body:Row){
    const p=await this.one('SELECT * FROM properties WHERE id=? AND owner_id=?',propertyId,this.userId);if(!p)throw new DomainError('Жильё не найдено.',404);
    const current=await this.one('SELECT * FROM property_policies WHERE property_id=?',propertyId),expected=number(body.expectedVersion,'Версия правил',0,1000000);
    if((current?.version||0)!==expected)throw new DomainError('Правила уже изменились. Обновите карточку.',409);
    // Own staff cleans: no cleaning fee for executors, whatever the form sends.
    const policy=policyInput({...body,...(Number(p.own_staff)?{cleaningFee:0}:{}),autoAssign:body.autoAssign??!!current?.auto_assign,maxDiscountPercent:body.maxDiscountPercent??current?.max_discount_percent??0,minimumRate:body.minimumRate??current?.minimum_rate??0,repairBudget:body.repairBudget??current?.repair_budget??0,autoExtension:body.autoExtension??!!current?.auto_extension,maxExtensionHours:body.maxExtensionHours??current?.max_extension_hours??0,mandateUntil:body.mandateUntil??(current?.mandate_until?new Date(current.mandate_until*1000).toISOString():''),escalationContact:body.escalationContact??current?.escalation_contact??''}) as Row;
    // «Время работы» of a hall, cafe, bath or sauna (lib/venue-hours.ts); an older app sends none and keeps what is stored.
    if(body.venueHours!==undefined)policy.venue_hours=venueHoursInput((await this.one("SELECT json_extract(details,'$.type') type FROM property_details WHERE property_id=?",propertyId))?.type,body.venueHours);
    const price=number(body.dailyPrice,'Цена за сутки',100,10000000),revision=id(),keys=Object.keys(policy);
    const result=await this.db.batch([
      this.query(`INSERT INTO property_policies(property_id,${keys.join(',')},version,revision,updated_at) VALUES (?,${keys.map(()=>'?').join(',')},?,?,?) ON CONFLICT(property_id) DO UPDATE SET ${keys.map(k=>`${k}=excluded.${k}`).join(',')},version=excluded.version,revision=excluded.revision,updated_at=excluded.updated_at WHERE property_policies.version=?`,propertyId,...Object.values(policy),expected+1,revision,now(),expected),
      this.query('UPDATE properties SET price=? WHERE id=? AND owner_id=? AND EXISTS(SELECT 1 FROM property_policies WHERE property_id=? AND revision=?)',price,propertyId,this.userId,propertyId,revision),
      this.query('INSERT INTO audit_events SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM property_policies WHERE property_id=? AND revision=?)',id(),this.userId,propertyId,JSON.stringify({action:'property.policy_updated',policy,dailyPrice:price,version:expected+1}),now(),propertyId,revision)
    ]);
    if(!result[0].meta.changes)throw new DomainError('Правила уже изменились. Обновите карточку.',409);
    return {message:'Тарифы, правила и полномочия сохранены.',version:expected+1};
  }
  async readinessAction(propertyId:string,body:Row){
    const op=await this.one('SELECT o.* FROM property_operations o JOIN properties p ON p.id=o.property_id WHERE p.id=? AND p.owner_id=?',propertyId,this.userId);if(!op)throw new DomainError('Жильё не найдено.',404);
    // «Жильё готово» in one tap: the owner's confirmation is the note, no text to type.
    const readiness=required(body.readiness,'Состояние',30),note=readiness==='ready'&&!String(body.note||'').trim()?'Владелец отметил: жильё убрано и готово к заезду.':required(body.note,'Результат проверки или причина',1000);
    if(!['ready','inspection','maintenance','blocked'].includes(readiness))throw new DomainError('Недопустимое состояние.');
    if((readiness==='ready'||readiness==='inspection')&&op.active_booking_id)throw new DomainError('Сначала подтвердите выезд проживающего гостя.',409);
    if(readiness==='ready'&&body.inspected!==true)throw new DomainError('Подтвердите, что уборка и проверка жилья выполнены.');
    // Closing a home that guests already booked: the owner decides about those stays first. Kept stays remain valid
    // (the home has to be ready again by the arrival); cancelled ones follow the owner's cancellation rule, a full refund.
    const closing=readiness==='maintenance'||readiness==='blocked';
    const upcoming=closing?await this.all("SELECT b.id,b.start FROM bookings b LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.property_id=? AND (b.status='confirmed' OR (b.status='requested' AND b.expires_at>?)) AND b.end>? AND t.actual_checkin IS NULL ORDER BY b.start",propertyId,now(),now()):[];
    const day=(v:number)=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(v*1000));
    if(upcoming.length&&body.bookings!=='keep'&&body.bookings!=='cancel')throw new DomainError('У жилья есть брони: '+upcoming.length+', ближайший заезд '+day(upcoming[0].start)+'. Решите, оставить их в силе или отменить с полным возвратом гостям.',409);
    const pending=await this.all("SELECT id,status,assigned_to FROM cleaning_jobs WHERE property_id=? AND (status IN ('in_progress','submitted') OR (status IN ('open','assigned') AND start<=?))",propertyId,now());
    // Q-931: a cleaning nobody took is no reason to refuse: the owner who cleaned and says «Жильё готово» closes it as
    // «Убрали сами» (the notices about the guest at the door ask exactly that). A cleaner at work or a report still blocks.
    const unclaimed=pending.filter(j=>j.status==='open'&&!j.assigned_to);
    if(readiness==='ready'&&pending.length>unclaimed.length)throw new DomainError('Сначала завершите и примите запланированную уборку.',409);
    const expected=body.expectedVersion===undefined?op.version:number(body.expectedVersion,'Версия состояния',1,10000000);
    // Codex PR #435: the cleaning closes only when the readiness itself was written (a stale version changes nothing).
    const written="EXISTS(SELECT 1 FROM property_operations WHERE property_id=? AND version=? AND readiness='ready')";
    const closeUnclaimed=readiness==='ready'?unclaimed.flatMap(j=>[
      this.query("UPDATE cleaning_jobs SET status='completed',completed_at=?,report=CASE WHEN report='' THEN ? ELSE report END WHERE id=? AND status='open' AND assigned_to IS NULL AND "+written,now(),'Убрано без исполнителя, закрыто владельцем.',j.id,propertyId,expected+1),
      this.query("UPDATE applications SET status='rejected' WHERE job_id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='completed')",j.id,j.id),
      this.query("INSERT INTO audit_events SELECT ?,?,?,'job.closed_without_cleaner',? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='completed')",id(),this.userId,j.id,now(),j.id)]):[];
    const result=await this.db.batch([this.query('UPDATE property_operations SET readiness=?,note=?,version=version+1,updated_at=? WHERE property_id=? AND version=?',readiness,note,now(),propertyId,expected),this.audit(propertyId,'property.readiness_requested'),...closeUnclaimed]);
    if(!result[0].meta.changes)throw new DomainError('Состояние уже изменилось. Обновите карточку.',409);
    if(upcoming.length){
      let cancelled=0;
      if(body.bookings==='cancel')for(const b of upcoming){try{await this.bookingAction(b.id,{action:'cancel',reason:note});cancelled++;}catch(error){if(!(error instanceof DomainError))throw error;}}
      const kept=upcoming.length-cancelled;
      return {message:'Состояние жилья сохранено.'+(cancelled?' Отменено броней: '+cancelled+', гости получили сообщение о полном возврате.':'')+(kept?' Броней в силе: '+kept+'. К заезду '+day(upcoming.find((_,i)=>i>=cancelled)?.start||upcoming[0].start)+' снова отметьте «Жильё готово», иначе гость не сможет заселиться.':''),priceSuggestion:null};
    }
    // Cleaned early: the rest of the cleaning time is free again, and the owner may let the next guest in early.
    if(readiness==='ready'){await afterReady(this.db,propertyId);await this.arrivalsAfterReady(propertyId);}
    const advice=readiness==='ready'?await this.priceAdviceAfterReady(propertyId):null;
    const place=isVenue((await this.one("SELECT json_extract(details,'$.type') type FROM property_details WHERE property_id=?",propertyId))?.type);
    return {message:readiness==='ready'?(place?'Место готово к следующей брони.':'Готовность жилья подтверждена.')+(unclaimed.length?' Уборка без исполнителя закрыта: убрали сами.':'')+(advice?' ИИ-администратор предлагает новую цену, решение за вами.':''):(place?'Состояние места сохранено.':'Состояние жилья сохранено.'),priceSuggestion:advice};
  }
  // The flat is ready for the next guest: the moment for the AI administrator's price advice.
  // The advice is optional, so a failure here never undoes the owner's action.
  // One word is enough for the check-in (2026-12-02): the guest's «Я на месте» waits only for what the owner alone can
  // confirm (the money in the bank, the home ready). The moment the last of them comes, the stay starts by itself,
  // and nobody swipes «Подтвердить заселение» after the guest already said it.
  async arrivalByGuestWord(bookingId:string,ownerId:string):Promise<boolean>{
    try{await new RentalService(this.db,ownerId).bookingAction(bookingId,{action:'checkin'});
      // Q-928: a signal of the guest at the door, handed to the service administrator, closes with «Решено».
      try{await silenceSolved(this.db,bookingId);}catch(error){console.error('Silence close failed',error instanceof Error?error.message:'');}
      return true;}
    catch(error){if(!(error instanceof DomainError))throw error;return false;}
  }
  async arrivalsAfterReady(propertyId:string):Promise<void>{
    const waiting=await this.all("SELECT b.id,b.guest_id,b.end,p.owner_id,p.title FROM bookings b JOIN properties p ON p.id=b.property_id JOIN booking_terms t ON t.booking_id=b.id WHERE b.property_id=? AND b.status='confirmed' AND b.end>? AND t.checkin_reported_at IS NOT NULL AND t.actual_checkin IS NULL AND b.payment_status='owner_verified' AND t.deposit_status<>'pending' ORDER BY b.start LIMIT 1",propertyId,now());
    // Q-949: the guest at the door may have closed the app: both hear that the stay began the moment the home is ready.
    for(const b of waiting)if(await this.arrivalByGuestWord(b.id,b.owner_id)){
      const title=String(b.title||'жильё'),leave=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(Number(b.end)*1000));
      await this.db.batch([this.notify(b.guest_id,'«'+title+'» готово, вы заселены. Выезд в '+leave+'.','ready-checkin:'+b.id,'guest'),this.notify(b.owner_id,'Гость заселён в «'+title+'»: жильё готово, заселение открыто по его слову «я на месте».','ready-checkin:'+b.id,'owner')]);
    }
  }
  async priceAdviceAfterReady(propertyId:string){
    try{return await offerPriceAdvice(this.db,propertyId);}catch(error){console.error('Price advice failed',error instanceof Error?error.message:'');return null;}
  }
  // «Очередь» of a car place (2026-11-28): the free starts of one day for one service, every 15 minutes, any free box of
  // the card counted (lib/room-units.ts). The guest sees only these; a busy time is never offered.
  async serviceSlots(body:Row){
    const asked=required(body.propertyId,'Жильё',100),p=await this.one('SELECT p.id FROM properties p WHERE p.id=? AND p.published=1 AND (p.demo_owner IS NULL OR p.demo_owner=?)',asked,this.userId);
    if(!p)throw new DomainError('Жильё недоступно.',404);
    const c=await cardOf(this.db,p.id),kind=String(c.details.type||''),service=isAuto(kind)?serviceNamed(c.details,body.service):null;
    if(!service)throw new DomainError('Такой услуги здесь нет. Выберите услугу из списка.',409);
    const day=Math.floor((Number(body.day)+18000)/86400)*86400-18000;if(!Number.isFinite(day))throw new DomainError('Выберите день.');
    // Only the boxes that take bookings (lib/bay-plan.ts): the rest are the live queue. A box under repair offers nothing,
    // one not marked ready nothing in the next minute (as bookingQuote, Codex PR #292).
    return {service:service.name,minutes:service.minutes,day,starts:await bookingStarts(this.db,c,service.minutes,day,now())};
  }
  // One guest does not hold the same time in two homes without paying (createBooking). The quote tells it before the
  // swipe (Q-368): the request sheet shows «На эти даты у вас бронь …» instead of a 409 after the whole form.
  async heldByGuest(propertyId:string,start:number,end:number,kind:string,replacing=''):Promise<Row|undefined>{
    if(!this.userId)return undefined;
    return (await this.all("SELECT b.id,p.title,json_extract(d.details,'$.type') kind FROM bookings b JOIN properties p ON p.id=b.property_id LEFT JOIN property_details d ON d.property_id=p.id WHERE b.guest_id=? AND b.property_id<>? AND b.id<>? AND b.start<? AND b.end>? AND ((b.status='requested' AND b.expires_at>?) OR (b.status='confirmed' AND b.payment_status<>'owner_verified')) LIMIT 20",this.userId,propertyId,replacing,end,start,now())).find(h=>kindCategory(String(h.kind||''))===kindCategory(kind));
  }
  // Q-1016: «снова» only when this cleaner had given this cleaning up before (their own response released or withdrawn).
  private async regularTakes(j:Row,again=false){
    try{await assertPilotAllowed(this,'assignment',j.property_id,this.userId);}catch{return false;}
    const at=now(),auditId=id(),r=await this.db.batch([
      this.query("UPDATE cleaning_jobs SET assigned_to=?,status='assigned' WHERE id=? AND status='open' AND end>? AND version=? AND EXISTS(SELECT 1 FROM regular_cleaners WHERE property_id=cleaning_jobs.property_id AND cleaner_id=?) AND EXISTS(SELECT 1 FROM applications WHERE job_id=cleaning_jobs.id AND user_id=? AND status='pending') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs o WHERE o.id<>cleaning_jobs.id AND o.assigned_to=? AND o.status IN ('assigned','in_progress','submitted') AND o.start<cleaning_jobs.end AND o.end>cleaning_jobs.start)",this.userId,j.id,at,j.version,this.userId,this.userId,this.userId),
      this.query('INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0',auditId,this.userId,j.id,JSON.stringify({action:'job.assigned',regular:true}),at),
      this.query("INSERT INTO audit_events SELECT lower(hex(randomblob(16))),?,job_id,'job.closed_by_assign:'||id,? FROM applications WHERE job_id=? AND status='pending' AND user_id<>? AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",this.userId,at,j.id,this.userId,auditId),
      this.query("UPDATE applications SET status=CASE WHEN user_id=? THEN 'accepted' ELSE 'rejected' END WHERE job_id=? AND status NOT IN ('released','removed') AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",this.userId,j.id,auditId),
      this.query("UPDATE notifications SET read=2 WHERE read<2 AND dedupe IN (SELECT 'cleaner:offer:'||id FROM cleaning_offers WHERE job_id=? AND status='offered') AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",j.id,auditId),
      this.query("UPDATE cleaning_offers SET status='superseded',decided_at=? WHERE job_id=? AND status='offered' AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",at,j.id,auditId),
      this.query("INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM audit_events WHERE id=?)",id(),j.owner_id,'Постоянный исполнитель '+(String((await this.profile())?.name||'').trim()||'')+(again?' снова взял уборку «':' взял уборку «')+(j.title||'жильё')+'» и назначен на неё. Ничего делать не нужно.','owner:regular-assigned:'+j.id+':'+j.version,at,auditId),
    ]);
    return !!r[0].meta.changes;
  }
  async bookingQuote(body:Row,options:{ownerReady?:boolean}={}) {
    // «Номера одного типа» (lib/room-units.ts): a card of many rooms books its first free room.
    const asked=required(body.propertyId,'Жильё',100),card=await this.one('SELECT cleaning_minutes FROM properties WHERE id=?',asked);
    // A car place takes bookings only into its boxes «по записи» (lib/bay-plan.ts); a place without them is the live queue.
    const plan=card?await autoPlan(this.db,asked):null;
    if(plan&&plan.booked===0)throw new DomainError(plan.selfService?'Это мойка самообслуживания: записи нет, приезжайте в часы работы.':'Здесь только живая очередь: записи нет, приезжайте в часы работы.',409);
    const span=card?interval(body.start,body.end):null,room=span?await pickRoom(this.db,asked,span.start,span.end+(Number(card!.cleaning_minutes)||0)*60,plan?.booked):asked;
    const p=await this.one('SELECT p.*,EXISTS(SELECT 1 FROM account_restrictions r WHERE r.user_id=p.owner_id) restricted FROM properties p WHERE p.id=? AND p.published=1 AND (p.demo_owner IS NULL OR p.demo_owner=?)',room,this.userId);
    if(!p) throw new DomainError('Жильё недоступно.',404);
    await assertPilotAllowed(this,'booking',p.id);
    // An owner on hold after a guest's «Меня не заселили», or blocked, takes no new bookings.
    if(p.restricted)throw new DomainError('Этот объект временно не принимает новые брони. Выберите другой.',409);
    const {start,end}=interval(body.start,body.end), askedGuests=number(body.guests,'Гости',1,1000), occupiedUntil=end+p.cleaning_minutes*60;
    // «Несколько мест одной бронью» (lib/room-units.ts BEDS): a company larger than one bed or room of a card of many alike
    // takes as many free ones as it needs, each at its own price; the booking stands on the first, the others are held.
    let beds=1,bedRooms:string[]=[];
    if(askedGuests>p.capacity){
     const lead=await leadOf(this.db,p.id),all=await roomsOf(this.db,lead);
     if(all.length<2)number(askedGuests,'Гости',1,p.capacity);
     beds=bedsFor(p.capacity,askedGuests);
     if(beds>all.length)throw new DomainError('Здесь '+all.length+' '+(p.capacity>1?'номеров':'мест')+', всего на '+all.length*p.capacity+' гостей.',409);
     bedRooms=(await freeRooms(this.db,lead,start,occupiedUntil,true)).filter(id=>id!==p.id).slice(0,beds-1);
     if(bedRooms.length<beds-1)throw new DomainError('На это время свободно '+(bedRooms.length+1)+' из '+beds+' нужных '+(p.capacity>1?'номеров':'мест')+'. Выберите другое время или меньше гостей.',409);
    }
    const guests=askedGuests;
    const policy={...defaultPolicy,...await this.one('SELECT * FROM property_policies WHERE property_id=?',p.id)},op=await this.one('SELECT readiness FROM property_operations WHERE property_id=?',p.id);
    if(op&&(['maintenance','blocked'].includes(op.readiness)||(start<=now()+60&&op.readiness!=='ready')))throw new DomainError('Жильё сейчас не готово к новым заездам.',409);
    // The owner needs time to get the place ready (to heat a bath): nothing starts sooner, unless the owner says it is ready.
    if(!options.ownerReady&&tooSoon(policy,start,now()))throw new DomainError('Это место готовят к приходу гостей '+prepWords(Number(policy.prep_minutes))+'. Ближайшее начало — '+clockLabel(Math.ceil((now()+prepSeconds(policy))/1800)*1800)+'.',409);
    const detailsRow=await this.one("SELECT details FROM property_details WHERE property_id=?",p.id);let details:Row={};try{details=JSON.parse(String(detailsRow?.details||'{}'))||{};}catch{/* no details */}
    const kind=String(details.type||'apartment'),mode=kindMode(kind,body.billingMode,start,end,policy.venue_hours);
    // «Авто»: a booking for one of the place's services costs that service and holds the box for its minutes (lib/venue-services.ts).
    const service=isAuto(kind)&&body.service?serviceNamed(details,body.service):null;
    if(isAuto(kind)&&body.service&&!service)throw new DomainError('Такой услуги здесь нет. Выберите услугу из списка.',409);
    const car=service?carInput(body.car):'',carClass=carClassInput(body.carClass);
    const hall=hallRate(kind,p.price,policy),base=service?serviceQuote(service,start,end,carClass):rentalPrice(hall.price,hall.policy,start,end,mode),guestPricing=service?base:withGuests(windowQuote(base,policy.hourly_price,base.billingMode==='hourly'?await openWindowFor(this.db,p.id,start,end):null),hall.policy,Math.min(guests,p.capacity));
    // «Скидка постоянного гостя»: the guest already stayed with this owner through the service (lib/rental-policy.ts).
    const regular=Number(policy.repeat_discount)>0&&!!this.userId&&this.userId!==p.owner_id&&!!await this.one("SELECT b.id FROM bookings b JOIN properties x ON x.id=b.property_id WHERE b.guest_id=? AND x.owner_id=? AND b.status='completed' LIMIT 1",this.userId,p.owner_id);
    const single=regular?withRepeatDiscount(guestPricing,policy.repeat_discount):guestPricing;
    // Several beds or rooms: each costs what one does, so the rate of a period is the rate of one times their number.
    const pricing=beds>1?{...single,price:single.price*beds,amount:single.amount*beds,beds}:single;
    await assertCalendarAvailable(this.db,p.id,start,occupiedUntil);
    const occupied=await this.one("SELECT id FROM bookings WHERE property_id=? AND (status='confirmed' OR (status='requested' AND expires_at>?) OR "+quickDone('bookings.')+") AND start<? AND occupied_until>?",p.id,now(),now(),occupiedUntil,start);
    // A cleaning moved to the morning after a night checkout holds the place from the checkout on (lib/night-hours.ts).
    const cleaning=await this.one("SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned','in_progress','submitted') AND MIN(start,COALESCE((SELECT end FROM bookings WHERE id=cleaning_jobs.booking_id),start))<? AND end>?",p.id,occupiedUntil,start);
    if(occupied||cleaning) throw new DomainError('Этот интервал уже занят, включая время уборки. Выберите другое время.',409);
    // How this guest pays the owner (lib/prepay.ts): the owner's share, or at the arrival while the place is new.
    const prepay=await placePrepay(this.db,p.id,policy.prepay_percent),payment={prepayPercent:prepay.percent,prepay:prepaySum(pricing.amount,prepay.percent),label:prepayLabel(prepay.percent,isVenue(kind)),newPlace:prepay.left>0};
    const mine=await this.heldByGuest(p.id,start,end,String(kind||''));
    return {propertyId:p.id,title:p.title,kind,start,end,guests,...pricing,held:mine?{id:String(mine.id),title:String(mine.title||'')}:null,...(service?{service:service.name,serviceLine:serviceLine(service,car,carClass),carClass,...(car?{car}:{})}:{}),cleaningMinutes:p.cleaning_minutes,occupiedUntil,...(beds>1?{beds,bedRooms}:{}),currency:'KZT',quotedAt:now(),policy:publicPolicy(policy),payment,
      // Q-627: the AI does not confirm a request for a place not marked ready close to the arrival, so the guest is not promised «сразу».
      unready:!!unreadyNote((await this.one('SELECT readiness FROM property_operations WHERE property_id=?',p.id))?.readiness,start,now())};
  }
  async saveProfile(body: Row) {
    const name=required(body.name,'Имя',100), contact=required(body.contact,'Контакт',120), city=required(body.city,'Город',80);
    const selected=Array.isArray(body.roles)?body.roles.filter((r:Role)=>roles.includes(r)):[];
    if (!selected.length) throw new DomainError('Выберите хотя бы одну роль.');
    const districts=String(body.districts||'').slice(0,300), experience=String(body.experience||'').slice(0,1000), availability=String(body.availability||'').slice(0,300);
    if(selected.includes('cleaner') && !experience.trim()) throw new DomainError('Для анкеты исполнителя укажите опыт уборки.');
    if([districts,experience,availability].some(hasContactWays))throw new DomainError(PROFILE_CONTACTS,422);
    await this.db.batch([this.query(`INSERT INTO profiles(id,name,contact,city,roles,districts,experience,availability,created_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,contact=excluded.contact,city=excluded.city,roles=excluded.roles,districts=excluded.districts,experience=excluded.experience,availability=excluded.availability`,this.userId,name,contact,city,JSON.stringify(selected),districts,experience,availability,now()),this.query('UPDATE profile_details SET version=version+1,revision=?,updated_at=? WHERE user_id=?',id(),now(),this.userId),this.audit(this.userId,'profile.updated')]);
    return {message:'Профиль сохранён. Роли подключены.'};
  }
  async createProperty(body:Row) {
    await this.requireRole('owner');
    const propertyId=id(),admission=await readPilotPolicy(this.db),published=admission.require_owner_review||admission.require_phone?0:1;
    await this.db.batch([this.query('INSERT INTO properties(id,owner_id,demo_owner,title,city,district,address,description,price,rooms,capacity,cleaning_minutes,published,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',propertyId,this.userId,null,required(body.title,'Название',120),required(body.city,'Город',80),required(body.district,'Район',120),required(body.address,'Точный адрес',300),required(body.description,'Описание и правила',2500),number(body.price,'Цена за сутки',100,10000000),number(body.rooms,'Комнаты',1,20),number(body.capacity,'Вместимость',1,50),number(body.cleaningMinutes,'Время уборки',30,1440),published,now()),this.query('INSERT INTO property_operations(property_id,updated_at) VALUES (?,?)',propertyId,now()),this.audit(propertyId,'property.created')]);
    return {id:propertyId,message:published?'Жильё добавлено в каталог. Точный адрес скрыт до подтверждения брони.':'Жильё сохранено черновиком. Пройдите проверку перед публикацией.'};
  }
  // `ownerReady`: the owner has already said the place will be ready for this start (an accepted quick request),
  // so the preparation time no longer stops the booking. Set only by the server, never from the request body.
  async createBooking(body:Row,options:{ownerReady?:boolean;replacing?:string}={}) {
    // Two guests send a request for the same type of room at once: both are given the same first free room and one
    // write loses (booking_overlap). A card of many rooms then tries its next free room, so the second guest is refused
    // only when no room is left (audit «Запуск», point 2).
    for(let attempt=0;;attempt++){
      try{return await this.createBookingOnce(body,options);}
      catch(error){
        const pid=String(body?.propertyId||'');
        if(attempt<3&&/booking_overlap/.test(String((error as Error)?.message??error))&&await this.one('SELECT 1 x FROM room_units WHERE lead_id=? OR property_id=? LIMIT 1',pid,pid))continue;
        throw error;
      }
    }
  }
  private async createBookingOnce(body:Row,options:{ownerReady?:boolean;replacing?:string}={}) {
    await this.requireRole('guest');
    const key=required(body.requestKey,'Ключ запроса',100), existing=await this.one('SELECT id FROM bookings WHERE guest_id=? AND request_key=?',this.userId,key);
    if(existing) return {id:existing.id,message:'Эта заявка уже сохранена.'};
    // A guest sends a request only with a photo of the ID attached (lib/identity-docs.ts); a person checks it later.
    const checked=await this.bookingQuote(body,{ownerReady:options.ownerReady===true}), {start,end,guests,amount}=checked;
    // An owner who has not paid the service for over a week takes no new bookings (lib/service-dues.ts).
    if(await this.one('SELECT 1 x FROM service_billing sb JOIN properties p ON p.owner_id=sb.user_id WHERE p.id=? AND sb.paused_at IS NOT NULL',String(body.propertyId||'')))throw new DomainError('Этот объект временно не принимает новые брони. Выберите другой.',409);
    if(body.expectedAmount!==undefined && body.expectedAmount!==amount) throw new DomainError('Стоимость изменилась. Проверьте новый расчёт перед отправкой заявки.',409);
    if(body.expectedPolicyVersion!==undefined&&body.expectedPolicyVersion!==checked.policy.version)throw new DomainError('Условия проживания изменились. Проверьте новый расчёт.',409);
    if(checked.policy.version>0&&body.acceptTerms!==true)throw new DomainError('Подтвердите согласие с показанными правилами проживания.');
    const bookingId=id(), p={id:checked.propertyId,cleaning_minutes:checked.cleaningMinutes};
    const owner=await this.one('SELECT owner_id,price FROM properties WHERE id=?',p.id);
    if(owner?.owner_id===this.userId)throw new DomainError('Это ваше жильё: забронировать его как гость нельзя. Чтобы закрыть даты, нажмите «Закрыть заезды» в правилах жилья.',403);
    // One guest does not hold the same time in two homes without paying: the first request is paid or cancelled first.
    // `replacing`: the booking the guest was not let in to (lib/checkin-guarantee.ts); it is cancelled right after this one.
    // Only a place of the same kind holds the time (Q-161): a car wash at 10:30 does not stop karaoke at 10:30.
    const held=await this.heldByGuest(p.id,start,end,String(checked.kind||''),options.replacing||'');
    if(held)throw new DomainError('На это время у вас уже есть бронь «'+held.title+'». Чтобы взять '+(isVenue(checked.kind)?'другое место':'другое жильё')+', сначала отмените её в «Мои брони».',409);
    // Without the owner's Kaspi the guest would have nowhere to pay (Q-156, Q-468): neither the autopilot nor an instant
    // place confirms by itself, the request waits for the owner, who is told why.
    const payout=!!(await payoutOf(this.db,owner!.owner_id));
    const policyNow=await this.one('SELECT * FROM property_policies WHERE property_id=?',p.id),wouldMandate=!!policyNow?.auto_confirm&&mandateActive(policyNow)&&policyNow.version===checked.policy.version,mandated=wouldMandate&&payout,noKaspi=wouldMandate&&!payout;
    // «Подтверждать запись сразу» of a car place (lib/bay-plan.ts): only free times are offered, so a booking needs no answer.
    const instant=isAuto(checked.kind)&&!wouldMandate&&!!(await autoPlan(this.db,p.id))?.instant&&payout;
    // The owner already answered «Готов» to a quick request for exactly this stay (lib/smart-matching.ts): that answer is the
    // confirmation, the owner is not asked a second time for 15 minutes (guest audit 2026-12-04, 3).
    const accepted=options.ownerReady===true&&!mandated&&!instant,autoConfirm=mandated||instant||accepted;
    // The owner's own time to answer a request («Автопилот: решения и сроки»).
    const answer=(await ruleFor(this.db,owner!.owner_id,'request')).minutes;
    const signals=await riskSignals(this.db,this.userId,{start,end,billingMode:checked.billingMode,price:isVenue(checked.kind)?amount:Number(owner!.price||0),deposit:checked.policy.deposit});
    // A guest moved by «Гарантия заселения» books at the last minute because the first owner did not let them in,
    // not by their own choice: the short lead is not held against them.
    if(options.replacing)signals.lead=Math.max(signals.lead,86400);
    signals.venue=isVenue(checked.kind);
    const risk=assessBookingRisk(signals);
    // Under autopilot a high risk is not confirmed automatically: the owner decides.
    risk.held=autoConfirm&&risk.level==='high';
    // A home not ready with the arrival close: the owner is told in the request, the autopilot leaves the decision to them.
    const unready=accepted?'':unreadyNote((await this.one('SELECT readiness FROM property_operations WHERE property_id=?',p.id))?.readiness,start,now(),isVenue(checked.kind));
    // A banquet always has an occasion: it marks the booking as a banquet and tells the owner what to get ready for.
    const occasion=isBanquet(checked.kind)?(Object.hasOwn(occasions,String(body.occasion))?String(body.occasion):'other'):'',served=String((checked as Row).serviceLine||''),event=occasion?' '+(occasion==='other'?'Банкет':occasionLabel(occasion))+', '+recordSpan(start,end)+', гостей: '+guests+'.':served?' Услуга: '+served+', '+recordSpan(start,end)+'.':'';
    // «Принял бронь» is said only once the confirmation is written: the autopilot may be switched off in between (audit 2026-11-22).
    const accepting=autoConfirm&&!risk.held&&!unready;
    await this.db.batch([
      this.query('INSERT INTO bookings(id,property_id,guest_id,start,end,occupied_until,guests,amount,status,expires_at,payment_status,request_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',bookingId,p.id,this.userId,start,end,end+p.cleaning_minutes*60,guests,amount,'requested',now()+answer*60,'unpaid',key,now()),
      this.query('INSERT INTO booking_terms(booking_id,billing_mode,rate,units,amount,deposit,deposit_status,house_rules,policy_version,original_end,min_hours,occasion,prepay_percent,discount_percent,service) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',bookingId,checked.billingMode,checked.price,checked.periods,amount,checked.policy.deposit,checked.policy.deposit?'pending':'not_required',checked.policy.house_rules,checked.policy.version,end,served?1:Math.max(1,Number(checked.policy.min_hours)||1),occasion,checked.payment.prepayPercent,Number((checked as Row).repeat?.percent)||0,served),
      ...(accepting?[]:[this.notify(owner!.owner_id,noKaspi?`ИИ-администратор не подтвердил заявку на «${checked.title}» сам: не указан ваш Kaspi, гостю некуда платить. Укажите номер в «Реквизиты для оплаты» и решите в течение ${minutesLabel(answer)}.`:risk.held?`ИИ-администратор не подтвердил заявку на «${checked.title}» сам: ${riskLabel.high.toLowerCase()} (${risk.reasons.slice(0,2).join(', ')}).${unready?' '+unready+'.':''} Решите в течение ${minutesLabel(answer)}.`:autoConfirm&&unready?`ИИ-администратор не подтвердил заявку на «${checked.title}» сам: ${unready[0].toLowerCase()+unready.slice(1)}. Отметьте «Жильё готово», если успеете, или решите сами в течение ${minutesLabel(answer)}.`:autoConfirm?`ИИ-администратор принял бронь на «${checked.title}» по вашим правилам.${event} ${riskLabel[risk.level]}.`:`Новая заявка на «${checked.title}».${event} ${riskLabel[risk.level]}.${unready?' '+unready+'.':''} Подтвердите её в течение ${minutesLabel(answer)}.`,`booking:${bookingId}`,'owner')]),this.audit(bookingId,'booking.requested'),
      saveRiskSql(this.db,bookingId,p.id,this.userId,owner!.owner_id,risk),
      ...holdBeds(this.db,bookingId,owner!.owner_id,(checked as Row).bedRooms||[],start,end+p.cleaning_minutes*60),
      // «Подтвердите телефон» is not sent while the number cannot be confirmed by SMS (no provider yet): the profile says
      // «Пока ничего делать не нужно», and the notice led there to nothing (guest audit 2026-12-04, 8).
      ...(SMS_CONFIRM&&!risk.phone&&risk.level!=='low'&&!(autoConfirm&&!risk.held&&!unready)?[this.notify(this.userId,'Подтвердите телефон в профиле: владельцу так спокойнее, и заявку на «'+checked.title+'» подтвердят быстрее.','phone-ask:'+this.userId,'guest')]:[])
    ]);
    const policy=policyNow!;
    if(autoConfirm&&!risk.held&&!unready){
      // The owner was told the AI accepted it; if the confirmation fails after all, the owner decides and is told so.
      try{await (instant||accepted?new RentalService(this.db,owner!.owner_id):new RentalService(this.db,owner!.owner_id,{propertyId:p.id,policyVersion:policy.version})).bookingAction(bookingId,{action:'confirm',cleaningFee:policy.cleaning_fee});
        await this.notify(owner!.owner_id,accepted?`Бронь на «${checked.title}» подтверждена по вашему ответу «Готов».${event} ${riskWhy(risk)}.`:`ИИ-администратор принял бронь на «${checked.title}» по вашим правилам.${event} ${riskWhy(risk)}.`,`booking:${bookingId}`,'owner').run();}
      catch(error){if(!(error instanceof DomainError))throw error;await this.notify(owner!.owner_id,`ИИ-администратор не смог подтвердить заявку на «${checked.title}» сам: ${error.message} Решите в течение ${minutesLabel(answer)}.`,`booking-held:${bookingId}`,'owner').run();return {id:bookingId,amount,message:'Заявка отправлена. Интервал зарезервирован на '+minutesLabel(answer)+' до решения владельца.'};}
      return {id:bookingId,amount,message:accepted?'Бронь подтверждена: владелец уже ответил «Готов». Оплата и депозит учитываются отдельно.':'Бронь подтверждена автоматически по правилам владельца. Оплата и депозит учитываются отдельно.'};}
    return {id:bookingId,amount,message:'Заявка отправлена. Интервал зарезервирован на '+minutesLabel(answer)+' до решения владельца.'};
  }
  /** What came in as deposit for a booking, by the journal. */
  // Q-168: after the owner's cancellation, free places nearby for the same dates, not dearer (lib/checkin-guarantee.ts).
  async replacementNotice(bookingId:string,title:string,t:number){
    const b=await this.one(`SELECT b.id,b.property_id,b.guest_id,b.start,b."end",b.guests,b.amount,p.owner_id,p.city,(SELECT json_extract(details,'$.type') FROM property_details WHERE property_id=p.id) type,bt.billing_mode
      FROM bookings b JOIN properties p ON p.id=b.property_id LEFT JOIN booking_terms bt ON bt.booking_id=b.id WHERE b.id=?`,bookingId);
    if(!b)return;
    const options=await guaranteeOptions(this,b,t);
    const list=options.map(o=>'«'+o.title+'»'+(o.district?' ('+o.district+')':'')+' — '+o.amount.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸').join('; ');
    // Q-889: one notice, not two in the same second: the places go into the guest's notice of the cancellation.
    const text=list?'Свободно рядом и не дороже на те же даты: '+list+'. В брони: «Подобрать другое жильё».':'Другое жильё на эти даты — в брони «Подобрать другое жильё».';
    const added=await this.query("UPDATE notifications SET body=body||' '||? WHERE user_id=? AND dedupe=? AND instr(body,'Подобрать другое жильё')=0",text,b.guest_id,'guest:cancelled:'+bookingId).run();
    if(!added.meta.changes)await this.notify(b.guest_id,'Взамен '+title+': '+text.charAt(0).toLowerCase()+text.slice(1),'cancelled-options:'+bookingId,'guest').run();
  }
  async depositIn(bookingId:string){return Number((await this.one("SELECT COALESCE(SUM(amount),0) n FROM finance_entries WHERE booking_id=? AND kind='deposit'",bookingId))?.n)||0;}
  /** «Деньги получены» on a cancelled booking: the transfer the guest reported before cancelling did arrive. It is
   *  recorded as named, and what the cancellation rules return of it is added to what the owner gives back. */
  async receivedAfterCancel(b:Row,terms:Row){
    const pay=terms.payment_reported_at?Number(terms.payment_reported_amount)||0:0,deposit=terms.deposit_reported_at?Number(terms.deposit_reported_amount)||0:0;
    await migrateFinanceEntity(this,'booking',b.id);
    if(pay)await recordFinance(this,{kind:'payment',bookingId:b.id,amount:Math.min(pay,b.amount),confirmed:true,note:'Перевод гостя до отмены найден владельцем',requestKey:'paid-after-cancel:'+b.id+':'+terms.version});
    if(deposit)await recordFinance(this,{kind:'deposit',bookingId:b.id,amount:Math.min(deposit,Number(terms.deposit)||deposit),confirmed:true,note:'Депозит гостя до отмены найден владельцем',requestKey:'deposit-after-cancel:'+b.id+':'+terms.version});
    const back=Number(terms.refund_if_received)||0,sum=(n:number)=>n.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸',total=back+deposit;
    await this.db.batch([
      this.query('UPDATE booking_terms SET refund_due=COALESCE(refund_due,0)+refund_if_received,refund_recorded_at=CASE WHEN refund_if_received>0 THEN NULL ELSE refund_recorded_at END,refund_if_received=0,payment_reported_at=NULL,deposit_reported_at=NULL,payment_reported_amount=0,deposit_reported_amount=0,version=version+1 WHERE booking_id=?',b.id),
      this.notify(b.guest_id,'Владелец нашёл ваш перевод '+sum(pay+deposit)+' за «'+b.title+'».'+(total?' По правилам отмены вам вернут '+sum(total)+'.':' По правилам отмены он остаётся владельцу.'),'paid-after-cancel:'+b.id,'guest'),
      this.audit(b.id,'booking.paid_after_cancel')]);
    return {message:'Перевод учтён.'+(total?' Верните гостю '+sum(total)+(deposit?' (из них депозит '+sum(deposit)+')':'')+' и отметьте возврат в брони.':'')};
  }
  async bookingAction(bookingId:string,body:Row) {
    const b=await this.one('SELECT b.*,p.owner_id,p.cleaning_minutes,p.title,'+TYPE_SQL+' FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=? AND (b.guest_id=? OR p.owner_id=?)',bookingId,this.userId,this.userId);
    if(!b) throw new DomainError('Бронь не найдена.',404);
    if(this.execution){
      const mandate=await this.one('SELECT * FROM property_policies WHERE property_id=?',b.property_id);
      const scoped=this.execution.propertyId===b.property_id&&!!mandate?.auto_confirm&&mandateActive(mandate)&&mandate.version===this.execution.policyVersion;
      // Under autopilot the guest's own report of leaving frees the flat; the owner is told and keeps the deposit decision.
      const checkout=body.action==='checkout'&&!!mandate?.auto_assign&&!!(await this.one('SELECT checkout_reported_at FROM booking_terms WHERE booking_id=? AND checkout_reported_at IS NOT NULL',bookingId));
      // The guest's report of arrival lets the AI confirm the check-in; payment and deposit are still checked below.
      const checkin=body.action==='checkin'&&!!mandate?.auto_assign&&!!(await this.one('SELECT checkin_reported_at FROM booking_terms WHERE booking_id=? AND checkin_reported_at IS NOT NULL',bookingId));
      if(!scoped||!(checkout||checkin||body.action==='confirm'&&body.cleaningFee===mandate.cleaning_fee&&body.cleaningFee<=mandate.cleaning_budget))throw new DomainError('Автоматическое действие выходит за полномочия владельца.',403);
    }
    const owner=b.owner_id===this.userId;
    const terms=await this.one('SELECT * FROM booking_terms WHERE booking_id=?',bookingId),op=await this.one('SELECT * FROM property_operations WHERE property_id=?',b.property_id);
    if(body.expectedVersion!==undefined&&body.expectedVersion!==terms?.version)throw new DomainError('Бронь изменилась. Обновите карточку.',409);
    if(['record_deposit_return','record_refund'].includes(body.action)){
      if(!owner)throw new DomainError('Фактический расчёт отмечает владелец.',403);
      if(body.confirmed!==true)throw new DomainError('Подтвердите, что перевод уже выполнен вне сервиса.');
      number(body.expectedVersion,'Версия брони',1,10000000);
      const deposit=body.action==='record_deposit_return';
      if(deposit?!['completed','cancelled','expired'].includes(b.status)||(await migrateFinanceEntity(this,'booking',bookingId),!await this.depositIn(bookingId)):!['cancelled','expired'].includes(b.status)||!terms?.paid_amount)throw new DomainError('Для этой брони такой расчёт не ожидается.',409);
      const note=required(body.note||(deposit?'Владелец отметил возврат депозита':'Владелец отметил возврат оплаты'),'Основание отметки расчёта',1000);await migrateFinanceEntity(this,'booking',bookingId);
      const balance=await this.one("SELECT COALESCE(SUM(CASE WHEN kind=? THEN amount WHEN kind=? THEN -amount ELSE 0 END),0) n FROM finance_entries WHERE booking_id=?",deposit?'deposit':'payment',deposit?'deposit_return':'refund',bookingId),remaining=balance?.n||0;
      // After a cancellation the guest is owed what the offer's rules left, not always everything paid.
      const refunded=deposit||terms?.refund_due==null?0:(await this.one("SELECT COALESCE(SUM(amount),0) n FROM finance_entries WHERE booking_id=? AND kind='refund'",bookingId))?.n||0;
      const due=deposit?Math.max(0,remaining-(Number(terms?.deposit_kept)||0)):terms?.refund_due==null?remaining:Math.min(remaining,Math.max(0,terms.refund_due-refunded));
      if(!due)return {message:'Расчёт уже полностью отмечен.'};
      return recordFinance(this,{kind:deposit?'deposit_return':'refund',bookingId,amount:due,confirmed:true,note,requestKey:body.action+':'+bookingId+':'+terms?.version});
    }
    // Damage found after the stay: the owner keeps a part of the deposit once, says why, and returns the rest.
    // The guest sees the sum and the reason and can object through «Есть проблема».
    if(body.action==='keep_deposit'){
      if(!owner)throw new DomainError('Удержание из депозита отмечает владелец.',403);
      if(b.status!=='completed'||terms?.deposit_status!=='owner_verified')throw new DomainError('Удержать часть депозита можно после выезда гостя, пока депозит у вас.',409);
      if(terms.deposit_kept)throw new DomainError('Удержание по этой брони уже отмечено.',409);
      await migrateFinanceEntity(this,'booking',bookingId);
      const left=(await this.one("SELECT COALESCE(SUM(CASE WHEN kind='deposit' THEN amount WHEN kind='deposit_return' THEN -amount ELSE 0 END),0) n FROM finance_entries WHERE booking_id=?",bookingId))?.n||0;
      if(!left)throw new DomainError('Депозит уже возвращён полностью.',409);
      const amount=number(body.amount,'Сумма удержания',1,left),reason=required(body.reason,'Причина удержания',1000),t=now(),money=(n:number)=>n.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸';
      const r=await this.db.batch([
        this.query("UPDATE booking_terms SET deposit_kept=?,deposit_kept_note=?,deposit_returned_at=CASE WHEN ?>=? THEN ? ELSE deposit_returned_at END,version=version+1 WHERE booking_id=? AND deposit_kept=0 AND version=?",amount,reason,amount,left,t,bookingId,terms.version),
        this.notify(b.guest_id,'Владелец удержал из депозита за «'+b.title+'» '+money(amount)+'. Причина: '+reason+(/[.!?…]$/.test(reason.trim())?'':'.')+(left>amount?' Остальные '+money(left-amount)+' владелец вернёт.':'')+' Если не согласны, нажмите «Есть проблема» в брони.',`deposit-kept:${bookingId}`,'guest'),
        this.audit(bookingId,'booking.deposit_kept:'+amount),
        // Q-911: «Всё хорошо» and a kept deposit never stand side by side: the handover turns into a remark with the same reason.
        this.query("UPDATE stay_handovers SET verdict='issues',issues=?,note=? WHERE booking_id=? AND verdict='ok' AND EXISTS(SELECT 1 FROM booking_terms WHERE booking_id=? AND deposit_kept=?)",JSON.stringify(['damage']),reason.slice(0,500),bookingId,bookingId,amount)]);
      if(!r[0].meta.changes)throw new DomainError('Бронь изменилась. Обновите карточку.',409);
      return {message:'Удержание '+money(amount)+' отмечено, гость видит причину.'+(left>amount?' Верните гостю остаток: '+money(left-amount)+'.':'')};
    }
    if(body.action==='deposit_received'){
      if(!owner)throw new DomainError('Депозит подтверждает владелец.',403);
      if(b.status!=='confirmed'||!terms?.deposit)throw new DomainError('Для этой брони депозит не ожидается.',409);
      await migrateFinanceEntity(this,'booking',bookingId);const balance=await this.one("SELECT COALESCE(SUM(CASE WHEN kind='deposit' THEN amount WHEN kind='deposit_return' THEN -amount ELSE 0 END),0) n FROM finance_entries WHERE booking_id=?",bookingId),remaining=Math.max(0,terms.deposit-(balance?.n||0));if(!remaining)return {message:'Депозит уже учтён.'};
      const amount=body.upTo!==undefined?Math.min(remaining,number(body.upTo,'Сумма',1,remaining)):remaining;
      return recordFinance(this,{kind:'deposit',bookingId,amount,confirmed:true,note:'Поступление депозита проверено владельцем',requestKey:'deposit:'+bookingId+':'+terms.version});
    }
    if(body.action==='report_checkout'){
      if(b.guest_id!==this.userId)throw new DomainError(venueOr(b,'Сообщить о выезде может гость.','Сообщить '+wordsOf(b).ofLeave+' может гость.'),403);
      if(b.status!=='confirmed'||b.start>now())throw new DomainError(venueOr(b,'Проживание ещё не началось или уже завершено.','Бронь ещё не началась или уже завершена.'),409);
      // The owner's «Выезд гостя» says who confirms without the owner and after how long (lib/decision-rules.ts).
      const left=await ruleFor(this.db,b.owner_id,'guest_left'),wait=left.minutes===30?'полчаса':minutesLabel(left.minutes);
      await this.db.batch([this.query('UPDATE booking_terms SET checkout_reported_at=?,version=version+1 WHERE booking_id=? AND checkout_reported_at IS NULL',now(),bookingId),this.audit(bookingId,'booking.checkout_reported')]);
      // One word is enough (2026-12-02): with «Выезд гостя» on, the guest's «Я выехал» frees the home at once, and the
      // owner does not swipe «Гость выехал» after the guest said it. The owner hears it and checks the home after.
      if(left.on)try{await new RentalService(this.db,b.owner_id).bookingAction(bookingId,{action:'checkout',byGuest:true});return {message:wordsOf(b).leaveOk+'. Спасибо, что выбрали нас!'+(Number(terms?.deposit)>0&&terms?.deposit_status==='owner_verified'?' Депозит владелец вернёт после проверки.':'')};}
      catch(error){if(!(error instanceof DomainError))throw error;}
      await this.notify(b.owner_id,venueOr(b,'Гость сообщил о выезде. Проверьте освобождение жилья.','Гость сообщил '+wordsOf(b).ofLeave+' в «'+b.title+'». Проверьте и подтвердите.'),'checkout-reported:'+bookingId,'owner').run();
      if(!left.on)return {message:venueOr(b,'Спасибо, выезд отмечен. Владелец подтвердит его.','Спасибо, отметили. Владелец подтвердит.')};
      return {message:venueOr(b,'Спасибо, выезд отмечен. Владелец подтвердит его; если он не ответит за '+wait+', ИИ-администратор подтвердит сам.','Спасибо, отметили. Владелец подтвердит; если он не ответит за '+wait+', ИИ-администратор подтвердит сам.')};
    }
    if(body.action==='report_late'){
      if(b.guest_id!==this.userId)throw new DomainError('Сообщить о задержке может гость.',403);
      if(b.status!=='confirmed'||terms?.actual_checkin||terms?.checkin_reported_at||b.end<=now())throw new DomainError('Сейчас нельзя перенести заезд по этой брони.',409);
      if(b.start-LATE_OPENS>now())throw new DomainError('Сообщить о задержке можно за 3 часа до заезда.',409);
      const until=lateUntil({start:b.start,end:b.end,arrival_eta:terms?.arrival_eta,late_count:terms?.late_count},now());
      if(!until)throw new DomainError(venueOr(b,'Больше переносить заезд нельзя. Напишите владельцу в чате брони.','Перенести время на час нельзя: бронь закончится раньше. Напишите владельцу в чате брони.'),409);
      const r=await this.db.batch([
        this.query('UPDATE booking_terms SET arrival_eta=?,late_count=late_count+1,version=version+1 WHERE booking_id=? AND late_count=? AND actual_checkin IS NULL',until,bookingId,terms?.late_count||0),
        // A new arrival time starts the AI's questions about the arrival over.
        this.query('UPDATE stay_watch SET arrival_step=0,updated_at=? WHERE booking_id=? AND changes()>0',now(),bookingId),
        this.notify(b.owner_id,'Гость задерживается: приедет в «'+b.title+'» к '+clockLabel(until)+'. Бронь сохраняется.','guest-late:'+bookingId+':'+((terms?.late_count||0)+1),'owner'),
        this.audit(bookingId,'booking.guest_late')]);
      if(!r[0].meta.changes)throw new DomainError('Бронь изменилась. Обновите карточку.',409);
      return {message:'Владелец предупреждён: вы приедете к '+clockLabel(until)+'. Бронь сохраняется.'};
    }
    // «Принять новый адрес»: the owner moved the flat, a person checked the new address, and the guest agrees to it
    // (publication audit 2026-11-22). Declining is a free cancellation (the «cancel» action below).
    if(body.action==='address_accept'){
      if(b.guest_id!==this.userId)throw new DomainError('Новый адрес принимает гость.',403);
      if(!['requested','confirmed'].includes(b.status))throw new DomainError('Эта бронь уже закрыта.',409);
      const r=await this.db.batch([
        this.query("DELETE FROM booking_addresses WHERE booking_id=? AND state='offered'",bookingId),
        this.query("INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) SELECT ?,?,?,?,0,? WHERE changes()>0",id(),b.owner_id,'Гость принял новый адрес «'+b.title+'». Бронь в силе.','owner:address-accepted:'+bookingId+':'+now(),now()),
        this.audit(bookingId,'booking.address_accepted')]);
      if(!r[0].meta.changes)throw new DomainError('Новый адрес ещё проверяется или уже принят. Обновите карточку.',409);
      return {message:'Новый адрес принят. Бронь в силе.'};
    }
    // «Не могу попасть»: the guest is at the door, said «Я оплатил», and the owner has not checked the transfer yet.
    // The owner hears it at once and the service administrator sees it as an appeal; the access stays closed until
    // the money is confirmed (audit «Запуск», point 1). Lighter than «Меня не заселили»: nothing is hidden from the map.
    if(body.action==='door_help'){
      if(b.guest_id!==this.userId)throw new DomainError('Позвать на помощь может гость.',403);
      if(b.status!=='confirmed'||terms?.actual_checkin||b.end<=now())throw new DomainError('По этой брони заселение уже отмечено или бронь не подтверждена.',409);
      if(now()<checkinOpensAt(b.start,terms?.early_checkin_at))throw new DomainError('Позвать на помощь можно с 15 минут до заезда.',409);
      if(b.payment_status==='owner_verified'&&terms?.deposit_status!=='pending')throw new DomainError('Оплата уже подтверждена. Если вас не пускают, нажмите «Меня не заселили».',409);
      if(!onReview(terms)||!dueNow({...b,terms},now()).reported)throw new DomainError('Сначала переведите владельцу всё, что осталось, и проведите «Я оплатил». Если вас не пускают, нажмите «Меня не заселили».',409);
      const sum=(Number(terms?.payment_reported_amount)||0)+(Number(terms?.deposit_reported_amount)||0),money=(n:number)=>n.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸';
      const asked=await this.one('SELECT 1 x FROM notifications WHERE user_id=? AND dedupe=?',b.owner_id,'owner:door-help:'+bookingId+':'+terms?.payment_reported_at+':'+terms?.deposit_reported_at);
      if(asked)return {message:'Владелец и администратор сервиса уже знают, что вы ждёте. Доступ откроется, когда владелец подтвердит перевод.'};
      const write=await this.issueWrite(b,'booking','Гость у двери и не может попасть: перевод '+money(sum)+' на проверке, владелец ещё не подтвердил деньги.');
      await this.db.batch([write.statement,
        this.query('UPDATE booking_terms SET checkin_reported_at=COALESCE(checkin_reported_at,?),version=version+1 WHERE booking_id=? AND actual_checkin IS NULL',now(),bookingId),
        this.notify(b.owner_id,'Срочно: гость ждёт у «'+b.title+'» и не может попасть. Он сообщил о переводе '+money(sum)+'. Проверьте банк и нажмите в брони «Деньги получены» или «Перевод не пришёл».','door-help:'+bookingId+':'+terms?.payment_reported_at+':'+terms?.deposit_reported_at,'owner'),
        this.audit(bookingId,'booking.door_help')]);
      return {message:'Владелец получил срочное сообщение, администратор сервиса видит обращение. Доступ откроется, когда владелец подтвердит перевод. Платить заново не нужно.'};
    }
    // «Меня не заселили»: the guest is at the door and nobody lets them in (lib/account-restrictions.ts).
    if(body.action==='not_let_in'){
      if(b.guest_id!==this.userId)throw new DomainError('Сообщить об этом может гость.',403);
      if(b.status!=='confirmed'||terms?.actual_checkin)throw new DomainError('По этой брони заселение уже отмечено или бронь не подтверждена. Если что-то не так, нажмите «Есть проблема».',409);
      if(now()<checkinOpensAt(b.start,terms?.early_checkin_at))throw new DomainError('Сообщить, что вас не заселили, можно с 15 минут до заезда.',409);
      if(now()>b.end+86400)throw new DomainError('Бронь уже закончилась. Нажмите «Есть проблема» в брони.',409);
      return reportNotLetIn(this,b,terms,String(body.text||''),guaranteeReason(body.reason));
    }
    // The home is ready before the next guest: «Можно заселиться раньше» (lib/arrival-shift.ts).
    if(body.action==='early_checkin'){
      if(!owner)throw new DomainError('Пустить гостя раньше может владелец.',403);
      return allowEarlyCheckin(this.db,b,terms,op);
    }
    // The cleaning runs late: the owner asks the guest to come later. A booking change the guest accepts or declines.
    if(body.action==='shift_arrival'){
      if(!owner)throw new DomainError('Сдвинуть заезд может владелец.',403);
      const by=Number(body.minutes)*60;
      if(!SHIFT_CHOICES.includes(by/60))throw new DomainError('Выберите, на сколько сдвинуть заезд.');
      if(b.status!=='confirmed'||terms?.actual_checkin||b.start<=now())throw new DomainError('Сдвинуть можно только заезд, который ещё не начался.',409);
      const next=shiftedStay(b,terms?.billing_mode||'daily',by),iso=(v:number)=>new Date(v*1000).toISOString();
      const q=await this.bookingChangeQuote(bookingId,'owner',{start:iso(next.start),end:iso(next.end)});
      return this.proposeBookingChange(bookingId,'owner',{start:iso(next.start),end:iso(next.end),expectedAmount:q.amount,baseVersion:q.baseVersion,policyVersion:q.policyVersion,acceptTerms:true,reason:shiftReason(b.title||'жильё',by,next.start),requestKey:'shift:'+bookingId+':'+b.start+':'+by});
    }
    // Direct settlement: the guest transfers the stay and the deposit to the owner outside the service and says so here.
    // Nothing is counted as paid until the owner has seen the money and confirmed («received»).
    if(body.action==='report_paid'){
      if(b.guest_id!==this.userId)throw new DomainError('Сообщить об оплате может гость.',403);
      if(b.status!=='confirmed')throw new DomainError('Оплата нужна после подтверждения брони.',409);
      // What is due now (lib/prepay.ts): the prepayment before the arrival, the rest and the deposit at it.
      const due=dueNow({...b,terms:{...terms,deposit_received_amount:await this.depositIn(bookingId)}},now()),left=due.left,deposit=due.deposit,sum=(n:number)=>n.toLocaleString('ru-RU').replace(/ | /g,' ')+' ₸';
      if(!left&&!deposit&&due.phase==='prepay'&&b.amount>(Number(terms?.paid_amount)||0))throw new DomainError((prepayOf(terms)?'Предоплата уже учтена, остальное':'По этой брони оплата')+' — при заселении: реквизиты откроются за 15 минут до '+wordsOf(b).arriveGen+'.',409);
      if(!left&&!deposit)return {message:'Владелец уже подтвердил оплату.'};
      if((!left||terms?.payment_reported_at)&&(!deposit||terms?.deposit_reported_at))return {message:'Владелец уже знает о переводе. Он проверит поступление и подтвердит.'};
      const what=left&&deposit?sum(left+deposit)+' ('+wordsOf(b).stay.toLowerCase()+' '+sum(left)+' и депозит '+sum(deposit)+')':left?sum(left):'депозит '+sum(deposit),t=now();
      const r=await this.db.batch([
        this.query('UPDATE booking_terms SET payment_reported_at=CASE WHEN ?>0 THEN COALESCE(payment_reported_at,?) ELSE payment_reported_at END,payment_reported_amount=CASE WHEN ?>0 AND payment_reported_at IS NULL THEN ? ELSE payment_reported_amount END,deposit_reported_at=CASE WHEN ?>0 THEN COALESCE(deposit_reported_at,?) ELSE deposit_reported_at END,deposit_reported_amount=CASE WHEN ?>0 AND deposit_reported_at IS NULL THEN ? ELSE deposit_reported_amount END,version=version+1 WHERE booking_id=? AND version=?',left,t,left,left,deposit,t,deposit,deposit,bookingId,terms?.version),
        this.notify(b.owner_id,'Гость сообщил, что перевёл вам '+what+' за «'+b.title+'»'+((await this.one('SELECT 1 x FROM payment_receipts WHERE booking_id=?',bookingId))?' и приложил чек':'')+'. Проверьте поступление в банке и подтвердите в брони.',`paid-reported:${bookingId}:${terms?.version}`,'owner'),
        this.audit(bookingId,'booking.paid_reported')]);
      if(!r[0].meta.changes)throw new DomainError('Бронь изменилась. Обновите карточку.',409);
      return {message:'Владелец получил сообщение о переводе. Когда он увидит деньги, оплата подтвердится.'};
    }
    // «Деньги получены»: the stay and the deposit confirmed in one swipe, each as its own journal entry.
    if(body.action==='received'){
      if(!owner)throw new DomainError('Получение денег подтверждает владелец.',403);
      // A transfer the guest reported before cancelling is still checked: it is recorded, and what goes back is added.
      if(b.status==='cancelled'&&onReview(terms))return this.receivedAfterCancel(b,terms!);
      if(b.status!=='confirmed')throw new DomainError('Сначала подтвердите бронь.');
      const done:string[]=[];
      // Before the arrival only the prepayment is due (lib/prepay.ts): that much is recorded, the rest at the door.
      // A sum the guest named («Я оплатил») is recorded as named, even after the price moved (lib/prepay.ts).
      const due=dueNow({...b,terms:{...terms,deposit_received_amount:await this.depositIn(bookingId)}},now()),upTo=due.phase==='prepay'||Number(terms?.payment_reported_amount)>0?due.left:undefined;
      for(const action of ['paid','deposit_received']){
        if(action==='deposit_received'&&(!terms?.deposit||!due.deposit))continue;
        if(action==='paid'&&upTo===0)continue;
        const r=await this.bookingAction(bookingId,{action,...(upTo!==undefined&&action==='paid'?{upTo}:{}),...(action==='deposit_received'?{upTo:due.deposit}:{})}) as Row;if(r?.id)done.push(action);
      }
      // The guest already said «я на месте»: the owner's one swipe also starts the stay (2026-12-02).
      if(b.status==='confirmed'&&terms?.checkin_reported_at&&!terms?.actual_checkin&&await this.arrivalByGuestWord(bookingId,b.owner_id))return {message:'Оплата подтверждена. '+wordsOf(b).guestIn+'.'};
      return {message:done.length?'Оплата подтверждена, гость это видит.':'Оплата уже была подтверждена.'};
    }
    // The owner looked at the bank and the transfer is not there: the guest is told and can say «Я оплатил» again.
    if(body.action==='not_received'){
      if(!owner)throw new DomainError('Ответить на сообщение об оплате может владелец.',403);
      const cancelled=b.status==='cancelled'&&onReview(terms);
      if(!cancelled&&(b.status!=='confirmed'||!terms?.payment_reported_at&&!terms?.deposit_reported_at))throw new DomainError('Гость не сообщал о переводе по этой брони.',409);
      // Paying again is offered only when the money has not left the guest's bank: a late bank would take it twice.
      const r=await this.db.batch([
        this.query('UPDATE booking_terms SET payment_reported_at=NULL,deposit_reported_at=NULL,payment_reported_amount=0,deposit_reported_amount=0,refund_if_received=0,version=version+1 WHERE booking_id=? AND version=?',bookingId,terms!.version),
        this.notify(b.guest_id,cancelled?'Владелец проверил банк и не видит ваш перевод за «'+b.title+'». Бронь отменена, переводить заново не нужно. Если деньги списались, сверьте номер получателя по чеку и напишите владельцу в чат брони.':'Владелец проверил банк и не видит перевод за «'+b.title+'». Сверьте номер получателя и сумму по чеку и напишите владельцу в чат. Переводите заново, только если деньги не списались с вашего счёта.',`not-received:${bookingId}:${terms!.version}`,'guest'),
        this.audit(bookingId,'booking.payment_not_received')]);
      if(!r[0].meta.changes)throw new DomainError('Бронь изменилась. Обновите карточку.',409);
      return {message:'Гость получил сообщение, что перевод не пришёл.'};
    }
    if(body.action==='report_checkin'){
      if(b.guest_id!==this.userId)throw new DomainError(venueOr(b,'Сообщить о заселении может гость.','Сообщить '+wordsOf(b).ofArrive+' может гость.'),403);
      if(b.status!=='confirmed'||b.end<=now()||terms?.actual_checkin)throw new DomainError(venueOr(b,'Сейчас нельзя сообщить о заселении по этой брони.','Сейчас нельзя сообщить '+wordsOf(b).ofArrive+' по этой брони.'),409);
      if(checkinOpensAt(b.start,terms?.early_checkin_at)>now())throw new DomainError(venueOr(b,'Сообщить о заселении можно за 15 минут до заезда: ','Сообщить '+wordsOf(b).ofArrive+' можно за 15 минут до '+wordsOf(b).arriveGen+': ')+checkinOpensLabel(b.start,now(),terms?.early_checkin_at)+'.',409);
      // Q-950: at a home not yet ready the guest is not in: the owner hears that the guest waits at the door for it.
      const notReady=['awaiting_cleaning','cleaning','inspection'].includes(String((await this.one('SELECT readiness FROM property_operations WHERE property_id=?',b.property_id))?.readiness||''));
      await this.db.batch([this.query('UPDATE booking_terms SET checkin_reported_at=?,version=version+1 WHERE booking_id=? AND checkin_reported_at IS NULL AND actual_checkin IS NULL',now(),bookingId),this.notify(b.owner_id,notReady?'Гость у двери «'+b.title+'» и ждёт готовности. Уберите и нажмите «'+wordsOf(b).ready+'»: заселение отметится само.':venueOr(b,'Гость сообщил, что заселился в «'+b.title+'».','Гость сообщил '+wordsOf(b).ofArrive+' в «'+b.title+'».'),'checkin-reported:'+bookingId,'owner'),this.audit(bookingId,'booking.checkin_reported')]);
      // The answer says what is really awaited: the guest's payment, or the home marked ready.
      const unpaid=b.payment_status!=='owner_verified'?venueOr(b,'проживание','бронь'):terms?.deposit_status==='pending'?'депозит':'';
      // Paid and the home is ready: the guest's word starts the stay at once, the owner only hears it (2026-12-02).
      if(!unpaid&&await this.arrivalByGuestWord(bookingId,b.owner_id))return {message:wordsOf(b).arriveOk+'. Хорошего отдыха!'};
      // The guest already said «Я оплатил»: they are not asked to pay again (audit «Запуск», point 1).
      if(unpaid&&dueNow({...b,terms},now()).reported)return {message:'Спасибо! Ваш перевод на проверке: владелец сверяет банк. Платить заново не нужно. Доступ откроется, когда владелец подтвердит деньги. Если ответа долго нет, нажмите в брони «Не получается заселиться».'};
      return {message:unpaid?'Спасибо! Осталось перевести владельцу '+(unpaid==='депозит'?'депозит':'оплату')+' по реквизитам из карточки брони и провести «Я оплатил»: когда владелец увидит деньги, всё отметится само.':venueOr(b,'Спасибо, отметили. Жильё ещё не отмечено готовым: заселение отметится само, как только владелец подтвердит готовность.','Спасибо, отметили. Готовность ещё не отмечена: всё отметится само, как только владелец её подтвердит.')};
    }
    // «Гость не приехал» (2026-12-02): the owner closes a stay the guest did not come to, by the cancellation rules. The AI
    // never does it for a prepaid stay (lib/stay-watch.ts), so this is the owner's way; it opens once the guest was asked.
    if(body.action==='no_show'){
      if(!owner)throw new DomainError('Неявку отмечает владелец.',403);
      if(b.status!=='confirmed'||terms?.actual_checkin||terms?.checkin_reported_at)throw new DomainError('Эту бронь уже нельзя отметить как неявку.',409);
      // A transfer the guest reported is checked first (Codex, PR #348): only then is it known how much goes back.
      if(terms?.payment_reported_at||terms?.deposit_reported_at)throw new DomainError('Сначала проверьте перевод гостя: «Деньги получены» или «Перевод не пришёл».',409);
      const from=noShowOpensAt({start:b.start,arrival_eta:terms?.arrival_eta,billing_mode:terms?.billing_mode});
      // The offer (5.11) lets the owner mark a no-show up to 48 hours after the stay's end (Q-062).
      if(now()>Number(b.end)+NO_SHOW_AFTER)throw new DomainError('Отметить неявку можно в течение 48 часов после окончания брони.',409);
      if(now()<from)throw new DomainError('Отметить неявку можно с '+new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(from*1000))+'.',409);
      if(!await closeNoShow(this.db,bookingId,now(),this.userId,false))throw new DomainError('Эту бронь уже нельзя отметить как неявку.',409);
      return {message:'Неявка отмечена, бронь закрыта.'};
    }
    if(body.action==='checkin'){
      if(!owner)throw new DomainError(venueOr(b,'Заселение подтверждает владелец.',wordsOf(b).arrive+' подтверждает владелец.'),403);
      if(terms?.actual_checkin&&!terms.actual_checkout&&op?.active_booking_id===bookingId)return {message:'Заселение уже подтверждено.'};
      if(b.status!=='confirmed'||b.end<=now()||terms?.actual_checkout)throw new DomainError(venueOr(b,'Сейчас нельзя подтвердить заселение по этой брони.','Сейчас нельзя подтвердить '+wordsOf(b).arriveAcc+' по этой брони.'),409);
      if(checkinOpensAt(b.start,terms?.early_checkin_at)>now())throw new DomainError(venueOr(b,'Подтвердить заселение можно за 15 минут до заезда: ','Подтвердить '+wordsOf(b).arriveAcc+' можно за 15 минут до '+wordsOf(b).arriveGen+': ')+checkinOpensLabel(b.start,now(),terms?.early_checkin_at)+'.',409);
      // A car wash is paid on site after the service (Q-155): «Машина заехала» in «Посты» (lib/bays.ts) starts it unpaid.
      const onSite=body.payOnSite===true&&isAuto(b.property_type);
      if(!onSite&&(b.payment_status!=='owner_verified'||terms?.deposit_status==='pending'))throw new DomainError(venueOr(b,'Сначала проверьте оплату проживания и предусмотренный депозит.','Сначала проверьте оплату брони и предусмотренный депозит.'),409);
      // Under execution the mandate and the guest's report are checked again inside the write.
      const checkinGate=this.execution?" AND t.checkin_reported_at IS NOT NULL AND EXISTS(SELECT 1 FROM property_policies pp WHERE pp.property_id=b.property_id AND pp.version=? AND pp.auto_confirm=1 AND pp.auto_assign=1 AND (pp.mandate_until=0 OR pp.mandate_until>?))":'';
      const result=await this.db.batch([this.query("UPDATE property_operations SET readiness='occupied',active_booking_id=?,version=version+1,updated_at=? WHERE property_id=? AND readiness='ready' AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM bookings b JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=? AND b.status='confirmed' AND MIN(b.start-"+CHECKIN_LEAD_SECONDS+",COALESCE(t.early_checkin_at,b.start))<=? AND b.end>? AND (?=1 OR (b.payment_status='owner_verified' AND t.deposit_status<>'pending')) AND t.actual_checkout IS NULL"+checkinGate+")",bookingId,now(),b.property_id,bookingId,now(),now(),onSite?1:0,...(this.execution?[this.execution.policyVersion,now()]:[])),this.query('UPDATE booking_terms SET actual_checkin=?,version=version+1 WHERE booking_id=? AND actual_checkin IS NULL AND EXISTS(SELECT 1 FROM property_operations WHERE property_id=? AND active_booking_id=?)',now(),bookingId,b.property_id,bookingId),this.audit(bookingId,'booking.checkin_requested')]);
      if(!result[0].meta.changes){
        // Q-088: the reason by name: a cleaning to finish, or another guest inside.
        const state=await this.one('SELECT readiness,active_booking_id FROM property_operations WHERE property_id=?',b.property_id);
        if(state?.active_booking_id&&state.active_booking_id!==bookingId)throw new DomainError(venueOr(b,'В жилье ещё другой гость: сначала отметьте его выезд.','В объекте ещё другие гости: сначала отметьте их уход.'),409);
        if(['awaiting_cleaning','cleaning','inspection'].includes(state?.readiness))throw new DomainError(venueOr(b,'Жильё ждёт уборки. Закажите уборку или отметьте, что жильё убрано и готово.','Объект ждёт уборки. Закажите уборку или отметьте, что объект готов.'),409);
        throw new DomainError(venueOr(b,'Жильё не готово или в нём ещё проживает другой гость.','Объект не готов или в нём ещё другие гости.'),409);}return {message:venueOr(b,'Фактическое заселение подтверждено.',wordsOf(b).arriveOk+'.')};
    }
    if(body.action==='dispute_checkout'){
      if(!owner)throw new DomainError('Освобождение жилья проверяет владелец.',403);
      const reason=required(body.reason,'Причина',1000);
      const r=await this.query("UPDATE booking_terms SET checkout_reported_at=NULL,version=version+1 WHERE booking_id=? AND checkout_reported_at IS NOT NULL AND actual_checkout IS NULL AND version=? AND EXISTS(SELECT 1 FROM bookings WHERE id=? AND status='confirmed')",bookingId,body.expectedVersion??terms?.version,bookingId).run();
      if(!r.meta.changes)throw new DomainError('Сообщение уже рассмотрено. Обновите данные.',409);
      await this.db.batch([this.notify(b.guest_id,venueOr(b,'Выезд пока не подтверждён: ',wordsOf(b).leaveNotOk+': ')+reason,'checkout-disputed:'+bookingId+':'+(terms?.version||0),'guest'),this.audit(bookingId,'booking.checkout_disputed:'+reason)]);
      return {message:'Гостю передана причина. Жильё остаётся занятым до подтверждения выезда.'};
    }
    if(body.action==='checkout'){
      if(!owner)throw new DomainError('Освобождение жилья подтверждает владелец.',403);
      if(terms?.actual_checkout)return {message:'Выезд уже подтверждён.'};
      if(b.status!=='confirmed'||b.start>now()||(op?.active_booking_id&&op.active_booking_id!==bookingId))throw new DomainError(venueOr(b,'Сейчас нельзя подтвердить выезд по этой брони.','Сейчас нельзя подтвердить '+wordsOf(b).leaveLow+' по этой брони.'),409);
      const t=now(),checkedOut="EXISTS(SELECT 1 FROM booking_terms bt JOIN bookings b ON b.id=bt.booking_id WHERE b.id=? AND b.status='completed' AND bt.actual_checkout IS NULL)";
      // The guest's own «Я выехал» (report_checkout): the words say who freed the home.
      const byGuest=body.byGuest===true&&!!terms?.checkout_reported_at;
      const quickTurn=isHourlyVenue(b.property_type)&&!isBath(b.property_type),ownStaffHere=quickTurn&&!!Number((await this.one('SELECT own_staff FROM properties WHERE id=?',b.property_id))?.own_staff);
      // A cleaning that goes back to the search after a late checkout keeps to the day too (lib/night-hours.ts).
      const again=await cleaningWindow(this.db,b.property_id,bookingId,t,Number(b.cleaning_minutes)*60,isVenue(b.property_type));
      const keepCleaner=`booking_id=? AND status='assigned' AND assigned_to IS NOT NULL AND start<? AND start>=? AND NOT EXISTS(SELECT 1 FROM cleaning_jobs o WHERE o.id<>cleaning_jobs.id AND o.assigned_to=cleaning_jobs.assigned_to AND o.status IN ('assigned','in_progress','submitted') AND o.start<?+(cleaning_jobs.end-cleaning_jobs.start) AND o.end>?) AND NOT EXISTS(SELECT 1 FROM bookings nb WHERE nb.property_id=cleaning_jobs.property_id AND nb.id<>? AND (nb.status='confirmed' OR (nb.status='requested' AND nb.expires_at>?)) AND nb.start<?+(cleaning_jobs.end-cleaning_jobs.start) AND nb.occupied_until>?) AND ${checkedOut}`;
      const keepArgs=[bookingId,t-60,t-KEEP_SHIFT,t,t,bookingId,t,t,t,bookingId];
      const result=await this.db.batch([
        // Under execution the mandate and the guest's report are checked again inside the batch,
        // so a revoked autopilot or a disputed report stops the automatic checkout.
        this.query("UPDATE bookings SET status='completed',occupied_until=CASE WHEN ?=1 THEN MAX(end,?)+(SELECT cleaning_minutes*60 FROM properties WHERE id=bookings.property_id) ELSE occupied_until END WHERE id=? AND status='confirmed' AND EXISTS(SELECT 1 FROM booking_terms WHERE booking_id=? AND actual_checkout IS NULL AND version=? AND (?=0 OR checkout_reported_at IS NOT NULL)) AND (?=0 OR EXISTS(SELECT 1 FROM property_policies WHERE property_id=? AND version=? AND auto_confirm=1 AND auto_assign=1 AND (mandate_until=0 OR mandate_until>?)))",quickTurn&&ownStaffHere?1:0,t,bookingId,bookingId,body.expectedVersion??terms?.version,this.execution?1:0,this.execution?1:0,b.property_id,this.execution?.policyVersion??0,t),
        // A loft, a field or a car bay with its own staff is tidied inside the break between bookings: it is ready for the
        // next visitor at once, the owner does not tap «Место готово» after every car (simulation of 2026-11-28).
        this.query("UPDATE property_operations SET readiness=CASE WHEN readiness IN ('maintenance','blocked') THEN readiness WHEN ?=1 AND EXISTS(SELECT 1 FROM properties WHERE id=property_operations.property_id AND own_staff=1) THEN 'ready' ELSE 'awaiting_cleaning' END,active_booking_id=NULL,version=version+1,updated_at=? WHERE property_id=? AND (active_booking_id IS NULL OR active_booking_id=?) AND EXISTS(SELECT 1 FROM booking_terms t JOIN bookings b ON b.id=t.booking_id WHERE b.id=? AND b.status='completed' AND t.actual_checkout IS NULL)",quickTurn?1:0,t,b.property_id,bookingId,bookingId),
        // The signal the performer waits for (2026-11-28): the checkout is confirmed by the owner or the owner's autopilot,
        // never by the performer, and the performer hears «Можно начинать». A cleaning whose time already passed hears
        // below that it starts now (or goes back to the search).
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?||id,assigned_to,?,'cleaner:checkout-go:'||id,0,? FROM cleaning_jobs WHERE booking_id=? AND status='assigned' AND assigned_to IS NOT NULL AND start>=? AND ${checkedOut}`,id()+':','Можно начинать уборку «'+b.title+'»: '+(byGuest?'гость отметил выезд.':'выезд гостя подтвердил '+(this.execution?'автопилот владельца':'владелец')+'.'),t,bookingId,t-60,bookingId),
        // Own staff cleans here: nobody reports the cleaning in the service, so the flat is ready only when the owner says so
        // (one tap, «Жильё готово»), never by itself right after the guest leaves.
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?,owner_id,?,'owner:own-staff-clean:'||?,0,? FROM properties WHERE id=? AND own_staff=1 AND ${checkedOut}`,id(),venueOr(b,'Гость выехал из «'+b.title+'». Отметьте приёмку в карточке брони и, когда ваш персонал уберёт, нажмите «Жильё готово»: тогда следующего гостя можно будет заселить.',quickTurn?wordsOf(b).guestOut+' из «'+b.title+'». Место снова открыто для броней: перерыв на уборку вашим персоналом уже заложен между бронями. Отметьте приёмку в карточке брони.':wordsOf(b).guestOut+' из «'+b.title+'». Отметьте приёмку в карточке брони и, когда ваш персонал уберёт, нажмите «'+wordsOf(b).ready+'»: тогда можно принимать следующих гостей.'),bookingId,t,b.property_id,bookingId),
        // Nobody cleans after this guest (the owner cancelled the cleaning, or none was ordered) and no own staff: the
        // owner hears it at once, since the next guest is let in only when the home is marked ready (28.11, Торайгырова 64).
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?,owner_id,?,'owner:no-cleaning-after:'||?,0,? FROM properties WHERE id=? AND own_staff=0 AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned','in_progress','submitted')) AND ${checkedOut}`,id(),venueOr(b,'Гость выехал из «'+b.title+'», уборки нет. Закажите уборку или отметьте готовность: до этого следующего гостя не заселить.',wordsOf(b).guestOut+' из «'+b.title+'», а уборки после этого нет. Уберите сами и нажмите «'+wordsOf(b).ready+'» или создайте уборку.'),bookingId,t,b.property_id,b.property_id,bookingId),
        // The guest left after the cleaning's planned start: the assigned cleaner keeps the job and it simply moves to now,
        // with the same length. Only when the new time clashes with the cleaner's other work or the next stay is the
        // assignment released below, as before.
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?||id,assigned_to,?,'cleaner:checkout-shift:'||id||':'||version,0,? FROM cleaning_jobs WHERE ${keepCleaner}`,id()+':','Гость освободил «'+b.title+'» позже плана. Уборка остаётся за вами и начинается сейчас. Если не успеваете, откажитесь в карточке задания.',t,...keepArgs),
        this.query(`UPDATE cleaning_jobs SET end=?+(end-start),start=? WHERE ${keepCleaner}`,t,t,...keepArgs),
        this.query("INSERT OR IGNORE INTO notifications SELECT ?,assigned_to,?,'cleaner:checkout-reschedule:'||id||':'||version,0,? FROM cleaning_jobs WHERE booking_id=? AND status='assigned' AND start<? AND EXISTS(SELECT 1 FROM booking_terms bt JOIN bookings b ON b.id=bt.booking_id WHERE b.id=? AND b.status='completed' AND bt.actual_checkout IS NULL)",id(),'ИИ-администратор: гость освободил жильё позже начала уборки. Прежнее назначение снято; проверьте новое время и откликнитесь заново.',t,bookingId,t-60,bookingId),
        this.query("UPDATE applications SET status='rejected' WHERE status NOT IN ('released','removed') AND job_id IN(SELECT id FROM cleaning_jobs WHERE booking_id=? AND status IN ('open','assigned') AND start<?) AND EXISTS(SELECT 1 FROM booking_terms bt JOIN bookings b ON b.id=bt.booking_id WHERE b.id=? AND b.status='completed' AND bt.actual_checkout IS NULL)",bookingId,t-60,bookingId),
        this.query("UPDATE cleaning_jobs SET start=?,end=?,assigned_to=NULL,status='open' WHERE booking_id=? AND status IN ('open','assigned') AND start<? AND EXISTS(SELECT 1 FROM booking_terms bt JOIN bookings b ON b.id=bt.booking_id WHERE b.id=? AND b.status='completed' AND bt.actual_checkout IS NULL)",again.start,again.end,bookingId,t-60,bookingId),
        // The guest left earlier than planned (Q-110, 2026-12-09): a cleaning still searched for moves up to now (the night
        // rule kept), so the home is cleaned and back in the search today, not after the planned checkout. An assigned
        // cleaner keeps the time agreed and hears that the home is already free.
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?||id,assigned_to,?,'cleaner:checkout-early:'||id,0,? FROM cleaning_jobs WHERE booking_id=? AND status='assigned' AND assigned_to IS NOT NULL AND start>?+1800 AND ${checkedOut}`,id()+':','Гость уже освободил «'+b.title+'». Уборка остаётся в своё время; если можете раньше, напишите владельцу в чате задания.',t,bookingId,t,bookingId),
        // Those who answered for the old time are asked again, not assigned to the new one silently (Codex, PR #360).
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?||a.id,a.user_id,?,'cleaner:checkout-early-moved:'||a.id,0,? FROM applications a WHERE a.status='pending' AND a.job_id IN (SELECT id FROM cleaning_jobs WHERE booking_id=? AND status='open' AND assigned_to IS NULL AND start>?+900) AND ${checkedOut}`,id()+':','Уборку «'+b.title+'» перенесли раньше: гость уже выехал. Если можете в новое время, откликнитесь снова.',t,bookingId,again.start,bookingId),
        this.query(`UPDATE applications SET status='rejected' WHERE status='pending' AND job_id IN (SELECT id FROM cleaning_jobs WHERE booking_id=? AND status='open' AND assigned_to IS NULL AND start>?+900) AND ${checkedOut}`,bookingId,again.start,bookingId),
        this.query(`UPDATE cleaning_jobs SET start=?,end=? WHERE booking_id=? AND status='open' AND assigned_to IS NULL AND start>?+900 AND ${checkedOut}`,again.start,again.end,bookingId,again.start,bookingId),
        this.query('UPDATE booking_terms SET actual_checkout=? WHERE booking_id=? AND actual_checkout IS NULL AND EXISTS(SELECT 1 FROM bookings WHERE id=? AND status=\'completed\')',t,bookingId,bookingId),this.audit(bookingId,'booking.checkout_confirmed')]);
      if(!result[0].meta.changes)throw new DomainError('Выезд уже обрабатывается. Обновите данные.',409);if(!byGuest)await this.notify(b.guest_id,this.execution?venueOr(b,'Выезд подтверждён. Спасибо, что выбрали нас.',wordsOf(b).leaveOk+'. Спасибо, что выбрали нас.'):venueOr(b,'Владелец подтвердил освобождение жилья. Проживание завершено.','Владелец подтвердил '+wordsOf(b).leaveLow+'. '+wordsOf(b).done+'.'),'checkout-confirmed:'+bookingId,'guest').run();
      // «Как гость оставил жильё?»: one tap for the owner, the executor's photos come in by themselves (lib/stay-handover.ts).
      // Q-089 (вернуть 09.12): one notice about the checkout, and the reminders written before it about this booking
      // (plan a cleaning, check the checkout) go to the archive.
      // Q-844: own staff got one notice that already asks for the handover, so no second one in the same second.
      const lone=await this.one('SELECT id FROM notifications WHERE user_id=? AND dedupe IN (?,?) AND read=0',b.owner_id,'owner:no-cleaning-after:'+bookingId,'owner:own-staff-clean:'+bookingId);
      await this.query("UPDATE notifications SET read=2 WHERE user_id=? AND read<2 AND dedupe LIKE 'owner:administrator:%' AND instr(dedupe,?)>0 AND (instr(dedupe,'\"missing-cleaning\"')>0 OR instr(dedupe,'\"checkout\"')>0 OR instr(dedupe,'\"checkout-reported\"')>0)",b.owner_id,'"booking","'+bookingId+'"').run();
      // With «уборки нет» already said, the question «Как он оставил жильё?» stays in the booking card only.
      if(!lone)await this.notify(b.owner_id,venueOr(b,(byGuest?'Гость отметил выезд из «':'Гость выехал из «')+b.title+'». Как он оставил жильё? Отметьте приёмку в карточке брони: «Всё хорошо» или замечания с фото.',wordsOf(b).guestOut+' из «'+b.title+'». Отметьте приёмку в карточке брони: «Всё хорошо» или замечания с фото.'),'handover-ask:'+bookingId,'owner').run();return {message:venueOr(b,'Выезд подтверждён. Жильё ожидает уборки и проверки.',wordsOf(b).leaveOk+(quickTurn&&ownStaffHere?'. Место снова открыто для броней.':'. Объект ожидает уборки и проверки.'))};
    }
    if(body.action==='confirm') {
      await assertPilotAllowed(this,'booking',b.property_id,undefined,true);
      if(!owner) throw new DomainError('Подтвердить может только владелец.',403);
      await assertCalendarAvailable(this.db,b.property_id,b.start,b.occupied_until,'owner');
      // Own staff cleans this property: no cleaning job for executors after the stay.
      const ownStaff=!!Number((await this.one('SELECT own_staff FROM properties WHERE id=?',b.property_id))?.own_staff);
      const fee=ownStaff?0:number(body.cleaningFee||0,'Стоимость уборки',0,1000000);
      if(b.status!=='requested'||b.expires_at<=now()) throw new DomainError('Срок заявки истёк или статус уже изменился.',409);
      // A high booking risk is never confirmed on the owner's behalf: the owner decides.
      const policyGate=this.execution?" AND EXISTS(SELECT 1 FROM property_policies WHERE property_id=bookings.property_id AND version=? AND auto_confirm=1 AND cleaning_fee=? AND cleaning_fee<=cleaning_budget AND (mandate_until=0 OR mandate_until>?)) AND NOT EXISTS(SELECT 1 FROM booking_risks WHERE booking_id=bookings.id AND level='high')":'';
      const auditId=id(),auditAction=this.execution?JSON.stringify({action:'booking.confirmed',onBehalfOf:this.userId,...this.execution}):'booking.confirmed';
      const statements=[this.query("UPDATE bookings SET status='confirmed' WHERE id=? AND status='requested' AND expires_at>? AND EXISTS(SELECT 1 FROM booking_terms WHERE booking_id=? AND version=?)"+policyGate,bookingId,now(),bookingId,terms?.version,...(this.execution?[this.execution.policyVersion,fee,now()]:[])),this.query('INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0',auditId,this.execution?'system:rental-policy':this.userId,bookingId,auditAction,now()),this.query("INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM audit_events WHERE id=?)",id(),b.guest_id,`Бронь «${b.title}» подтверждена. Адрес доступен в карточке.`+(b.payment_status!=='owner_verified'?(prepayOf(terms)>=100?' Переведите владельцу '+venueOr(b,'оплату проживания','оплату брони')+(terms?.deposit?' и депозит':'')+' по реквизитам из карточки брони до '+wordsOf(b).arriveGen+' и проведите «Я оплатил».':prepayOf(terms)?' Переведите владельцу предоплату '+prepayOf(terms)+'% по реквизитам из карточки брони и проведите «Я оплатил». Остальное'+(terms?.deposit?' и депозит':'')+venueOr(b,' — при заселении.',' — на месте.'):venueOr(b,' Оплата при заселении',' Оплата на месте')+': реквизиты владельца откроются в карточке брони за 15 минут до '+wordsOf(b).arriveGen+'. Не переводите деньги заранее и по другим реквизитам.'):''),'guest:confirmed:'+bookingId,0,now(),auditId)];
      statements.push(accrueCommission(this.db,bookingId,auditId,now()));
      // «Автопилот» is paid per booking the AI confirmed itself (hybrid tariff, lib/platform-billing.ts).
      if(this.execution)statements.push(accrueAiBookingFee(this.db,bookingId,auditId,now()));
      // «С депозитом»: the owner follows the AI's risk advice and asks for a refundable deposit.
      const depositAsked=body.withDeposit===true&&!this.execution?Number((await this.one('SELECT deposit_advice FROM booking_risks WHERE booking_id=?',bookingId))?.deposit_advice||0):0;
      if(body.withDeposit===true&&(!depositAsked||terms?.deposit))throw new DomainError('Для этой заявки депозит уже предусмотрен или не нужен.',409);
      if(depositAsked)statements.push(
        this.query("UPDATE booking_terms SET deposit=?,deposit_status='pending',version=version+1 WHERE booking_id=? AND deposit=0 AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",depositAsked,bookingId,auditId),
        this.query("INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM audit_events WHERE id=?)",id(),b.guest_id,`Владелец «${b.title}» просит возвратный депозит ${new Intl.NumberFormat('ru-RU').format(depositAsked)} ₸. Его вносят при заселении вместе с оплатой, он вернётся после выезда, если всё в порядке. Не согласны — отмените бронь.`,'guest:deposit-asked:'+bookingId,0,now(),auditId));
      // Nobody cleans at night (lib/night-hours.ts): after a night checkout the cleaning goes to the morning when the next guest allows it.
      const window=fee>0?await cleaningWindow(this.db,b.property_id,bookingId,Number(b.end),Number(b.occupied_until)-Number(b.end),isVenue(b.property_type)):null,jobId=id();
      if(fee>0&&window) statements.push(this.query("INSERT OR IGNORE INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,assigned_to,checklist,report,created_at) SELECT ?,property_id,?,?,?,?,?,?,'open',NULL,'[]','',? FROM bookings WHERE id=? AND status='confirmed' AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",jobId,this.userId,bookingId,window.start,window.end,fee,venueOr(b,'Уборка после выезда: сменить бельё, проверить санузел и кухню, вынести мусор.','Уборка после брони: убрать место, проверить санузел, вынести мусор.'),now(),bookingId,auditId));
      if(window?.moved) statements.push(this.query("INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=?)",id(),b.owner_id,movedNote(b.title,window.start),'owner:night-moved:'+jobId,now(),jobId));
      const results=await this.db.batch(statements);
      if(!results[0].meta.changes) throw new DomainError('Срок заявки истёк или статус уже изменился.',409);
      if(depositAsked)return {message:'Бронь подтверждена. Депозит '+new Intl.NumberFormat('ru-RU').format(depositAsked)+' ₸ гость внесёт при заселении вместе с оплатой.'+(fee>0?' Задание на уборку опубликовано.':'')};
      return {message:fee>0?'Бронь подтверждена, задание на уборку опубликовано.':'Бронь подтверждена.'};
    }
    if(body.action==='reject'){
      if(!owner)throw new DomainError('Заявку рассматривает владелец.',403);
      const r=await this.query("UPDATE bookings SET status='cancelled' WHERE id=? AND status='requested' AND expires_at>? AND EXISTS(SELECT 1 FROM booking_terms WHERE booking_id=? AND version=?)",bookingId,now(),bookingId,terms?.version).run();
      if(!r.meta.changes)throw new DomainError('Заявка уже рассмотрена или срок истёк.',409);
      // Q-893: as when a request runs out, the guest hears of similar free places right away, not only «Выберите другой».
      let similar='';try{similar=similarText(await similarFree(this.db,bookingId));}catch{/* the notice goes without them */}
      await this.db.batch([this.notify(b.guest_id,'Владелец отклонил заявку на «'+b.title+'».'+(similar||' Выберите другой вариант.'),'booking-rejected:'+bookingId,'guest'),this.audit(bookingId,'booking.rejected')]);
      return {message:'Заявка отклонена. Гость уведомлён в приложении.'};
    }
    if(body.action==='cancel') {
      if(op?.active_booking_id===bookingId)throw new DomainError('Сначала подтвердите фактический выезд гостя.',409);
      if(!['requested','confirmed'].includes(b.status))throw new DomainError('Эта бронь уже закрыта.',409);
      // The money side is fixed by the guest offer at the moment of cancelling and told to both sides in tenge.
      const policy=terms?.min_hours?null:await this.one('SELECT min_hours FROM property_policies WHERE property_id=?',b.property_id),t=now();
      if(terms?.paid_amount||terms?.deposit)await migrateFinanceEntity(this,'booking',bookingId);
      // The deposit goes back as far as it really came in, a part of it too, less what was already returned or kept.
      const depositHeld=terms?.deposit?Math.max(0,(await this.one("SELECT COALESCE(SUM(CASE WHEN kind='deposit' THEN amount WHEN kind='deposit_return' THEN -amount ELSE 0 END),0) n FROM finance_entries WHERE booking_id=?",bookingId))?.n-(Number(terms.deposit_kept)||0)):0;
      // The owner changed the address after the guest agreed: the guest may leave for free, as if the owner cancelled.
      const moved=!owner&&!!await this.one('SELECT 1 x FROM booking_addresses WHERE booking_id=?',bookingId);
      // «Гарантия заселения» (lib/checkin-guarantee.ts): the guest was not let in and waited ten minutes; leaving is free, as if the owner cancelled.
      const notLetIn=!owner&&!!await this.one(`SELECT 1 x WHERE ${notLetInWaitedSql('?')}`,bookingId,t);
      const rules={by:(owner||moved||notLetIn?'owner':'guest') as 'owner'|'guest',status:b.status,mode:terms?.billing_mode||'daily',rate:terms?.rate||0,units:terms?.units||1,amount:b.amount,paid:terms?.paid_amount||0,deposit:depositHeld,start:b.start,minHours:terms?.min_hours||policy?.min_hours||1,at:t,banquet:!!terms?.occasion};
      const c=cancellationTerms(rules);
      // «Я оплатил» not yet checked: the transfer stays «на проверке». If the owner finds it, it goes back by the same rules.
      const toldPay=terms?.payment_reported_at?Number(terms.payment_reported_amount)||0:0,toldDeposit=terms?.deposit_reported_at?Number(terms.deposit_reported_amount)||0:0;
      const ifReceived=toldPay?cancellationTerms({...rules,paid:rules.paid+toldPay}).refund-c.refund:0;
      const money=(n:number)=>n.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸',deposit=c.deposit?' Депозит '+money(c.deposit)+' возвращается полностью.':'';
      const told=toldPay+toldDeposit,backIfIn=ifReceived+toldDeposit;
      const reviewGuest=told?' Вы сообщили о переводе '+money(told)+': владелец проверит поступление. Если деньги пришли, он вернёт '+money(backIfIn)+'. Переводить заново не нужно.':'';
      const reviewOwner=told?' Гость сообщил о переводе '+money(told)+' до отмены. Проверьте банк: если деньги пришли, нажмите в брони «Деньги получены» и верните гостю '+money(backIfIn)+'; если нет, нажмите «Перевод не пришёл».':'';
      const who=owner?'Владелец отменил бронь':moved?'Гость отменил бронь из-за смены адреса':notLetIn?'Гостя не заселили, и он отменил бронь':'Гость отменил бронь',title='«'+b.title+'»';
      // The guest said they came in, the owner did not confirm it and cancels: the settling-in stays owed
      // (lib/stay-result.ts); if the guest was not there, the owner disputes the charge and a person decides.
      const afterArrival=owner&&b.status==='confirmed'&&!!terms?.checkin_reported_at&&!terms?.actual_checkin;
      const tariffNote=afterArrival?' Гость сообщил, что заселился, поэтому заселение учитывается в тарифе. Если гостя не было, оспорьте начисление в «Мои данные и обращения»: решение примет сотрудник сервиса.':'';
      const forGuest0=!terms?.paid_amount&&!c.deposit?(told?reviewGuest.trim():'Оплаты не было, возвращать нечего.'):c.withheld?'Отмена позже бесплатного срока: по правилам сервиса владельцу остаётся '+money(c.withheld)+', вам вернут '+money(c.refund)+'.'+deposit:'Вам вернут всю оплату: '+money(c.refund)+'.'+deposit;
      const forOwner0=!terms?.paid_amount&&!c.deposit?(told?reviewOwner.trim():'Оплаты не было, возвращать нечего.'):c.withheld?'По правилам отмены у вас остаётся '+money(c.withheld)+(c.refund?', гостю нужно вернуть '+money(c.refund):'')+'.'+deposit:'Верните гостю всю оплату: '+money(c.refund)+'.'+deposit;
      const forGuest=forGuest0+(terms?.paid_amount||c.deposit?reviewGuest:''),forOwner=forOwner0+(terms?.paid_amount||c.deposit?reviewOwner:'');
      const jobText='Бронь '+title+' отменена, уборка после неё не нужна. Задание снято.';
      const moneyNote=!!(terms?.paid_amount||c.deposit||told||tariffNote);
      const r=await this.db.batch([
        this.query("UPDATE bookings SET status='cancelled' WHERE id=? AND status IN ('requested','confirmed')",bookingId),
        // Only when this request did the cancelling (a guest who cancelled a moment earlier keeps it free); written
        // right after the update, so changes() is still its count and the next statement sees the same answer.
        ...(afterArrival?[this.query('INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0',id(),this.userId,bookingId,CANCELLED_AFTER_ARRIVAL,t)]:[]),
        // Written once, by the request that cancelled (a concurrent second cancel finds it set). The target is cumulative:
        // refunds recorded before the cancellation count towards it, because paid_amount is already net of them.
        this.query("UPDATE booking_terms SET refund_due=?+COALESCE((SELECT SUM(amount) FROM finance_entries WHERE booking_id=booking_terms.booking_id AND kind='refund'),0),refund_recorded_at=CASE WHEN ?=0 THEN ? ELSE NULL END,refund_if_received=? WHERE booking_id=? AND refund_due IS NULL AND changes()>0",c.refund,c.refund,t,ifReceived,bookingId),
        // Whoever was going to clean after this stay hears about it: the assigned cleaner and everyone still waiting for an answer.
        this.query("INSERT OR IGNORE INTO notifications SELECT ?||j.id,j.assigned_to,?,'cleaner:booking-cancelled:'||j.id,0,? FROM cleaning_jobs j WHERE j.booking_id=? AND j.status='assigned' AND j.assigned_to IS NOT NULL",id()+':',jobText,t,bookingId),
        this.query("INSERT OR IGNORE INTO notifications SELECT ?||a.id,a.user_id,?,'cleaner:booking-cancelled:'||j.id||':'||a.user_id,0,? FROM applications a JOIN cleaning_jobs j ON j.id=a.job_id WHERE j.booking_id=? AND j.status='open' AND a.status='pending'",id()+':',jobText,t,bookingId),
        this.query("UPDATE cleaning_jobs SET status='cancelled' WHERE booking_id=? AND status IN ('open','assigned')",bookingId),
        // Audit 2026-12-06 (11): the one who cancelled sees the answer on the screen; a notice about their own act is
        // written only when it holds money to follow (a refund, a transfer on check, the tariff note).
        ...(!owner&&!moneyNote?[]:[this.notify(b.guest_id,(owner?who+' '+title+'. ':'Бронь '+title+' отменена. ')+forGuest,`cancelled:${bookingId}`,'guest')]),
        ...(owner&&!moneyNote?[]:[this.notify(b.owner_id,(owner?'Бронь '+title+' отменена. ':who+' '+title+'. ')+forOwner+tariffNote,`cancelled:${bookingId}`,'owner')]),
        this.audit(bookingId,'booking.cancelled')]);
      if(!r[0].meta.changes)throw new DomainError('Бронь изменилась. Обновите карточку.',409);
      // The owner cancelled a confirmed stay that has not ended (Q-168): the guarantee of settling in holds, so the guest
      // hears of free places nearby, not dearer, for the same dates. A failed search never undoes the cancellation.
      if(owner&&b.status==='confirmed'&&Number(b.end)>t)try{await this.replacementNotice(bookingId,title,t);}catch{}
      return {message:'Бронь отменена. '+(owner?forOwner+tariffNote:forGuest),cancel:c};
    }
    if(body.action==='paid'&&owner) {
      if(b.status!=='confirmed') throw new DomainError('Сначала подтвердите бронь.');
      if(body.expectedAmount!==undefined&&body.expectedAmount!==b.amount)throw new DomainError('Стоимость брони изменилась. Проверьте сумму заново.',409);
      await migrateFinanceEntity(this,'booking',bookingId);const balance=await this.one("SELECT COALESCE(SUM(CASE WHEN kind='payment' THEN amount WHEN kind='refund' THEN -amount ELSE 0 END),0) n FROM finance_entries WHERE booking_id=?",bookingId),remaining=Math.max(0,b.amount-(balance?.n||0));if(!remaining)return {message:'Полная оплата уже учтена.'};
      // «Деньги получены» before the arrival records only the prepayment (lib/prepay.ts).
      const amount=body.upTo!==undefined?Math.min(remaining,number(body.upTo,'Сумма',1,remaining)):remaining;
      return recordFinance(this,{kind:'payment',bookingId,amount,confirmed:true,note:'Поступление проживания проверено владельцем',requestKey:'paid:'+bookingId+':'+terms?.version});
    }
    // After a refund or a returned deposit the guest closes the money in one tap, or says it did not arrive: the second
    // opens an appeal on this transfer that the service administrator sees (audit 2026-11-22, «Возвраты и споры»).
    if(body.action==='refund_received'||body.action==='refund_missing'){
      if(b.guest_id!==this.userId)throw new DomainError('Ответить о возврате может гость.',403);
      const back=await this.one("SELECT COALESCE(SUM(CASE WHEN kind='refund' THEN amount ELSE 0 END),0) refund,COALESCE(SUM(CASE WHEN kind='deposit_return' THEN amount ELSE 0 END),0) deposit,MAX(CASE WHEN kind IN ('refund','deposit_return') THEN created_at END) at FROM finance_entries WHERE booking_id=?",bookingId);
      const total=(Number(back?.refund)||0)+(Number(back?.deposit)||0),sum=(n:number)=>n.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸';
      if(!total)throw new DomainError('Владелец ещё не отмечал возврат по этой брони.',409);
      if(body.action==='refund_received'){
        await this.db.batch([this.query('UPDATE booking_terms SET refund_confirmed_at=?,version=version+1 WHERE booking_id=?',now(),bookingId),
          this.notify(b.owner_id,'Гость подтвердил, что получил возврат '+sum(total)+' за «'+b.title+'».','refund-confirmed:'+bookingId+':'+back?.at,'owner'),this.audit(bookingId,'booking.refund_confirmed'),/* Q-969 (Codex): the sum the guest confirmed, kept as is. */this.audit(bookingId,'booking.back_confirmed:'+total)]);
        return {message:'Спасибо! Расчёт по брони закрыт.'};
      }
      const issue='Гость не получил возврат '+sum(total)+': владелец отметил его в сервисе, но денег нет.'+(body.issue?' '+required(body.issue,'Пояснение',1000):'');
      const write=await this.issueWrite(b,'booking',issue);
      await this.db.batch([write.statement,this.query('UPDATE booking_terms SET refund_confirmed_at=NULL,version=version+1 WHERE booking_id=?',bookingId),
        this.notify(b.owner_id,'Гость пишет, что не получил возврат '+sum(total)+' за «'+b.title+'». Проверьте перевод и приложите чек возврата в брони.','refund-missing:'+bookingId+':'+now(),'owner'),this.audit(bookingId,'booking.refund_missing'),/* Codex: a disputed return is not confirmed any more. */this.audit(bookingId,'booking.back_confirmed:0')]);
      return {message:'Обращение по возврату открыто. Владелец получил сообщение, администратор сервиса видит его.'};
    }
    if(body.action==='issue') {
      const issue=required(body.issue,'Описание проблемы',1500);
      const receipt=await this.operationReceipt('booking_issue',body,[bookingId,issue]);if(receipt.previous)return receipt.previous;
      const issueWrite=await this.issueWrite(b,'booking',issue),result={message:issueWrite.added?'Дополнение записано в открытое обращение.':'Сообщение отправлено второй стороне и администратору сервиса. Ответ придёт в уведомления. Срочно — «Позвонить» в брони.'};
      await this.db.batch([issueWrite.statement,this.notify(owner?b.guest_id:b.owner_id,owner&&(issueWrite.added||body.reply)?`Владелец ответил по «${b.title}»: ${issue}`:`Обращение по «${b.title}»: ${issue}`,'issue:'+bookingId+':'+id(),owner?'guest':'owner'),this.audit(bookingId,'booking.issue'),this.query('INSERT INTO operation_receipts VALUES (?,?,?,?,?,?)',this.userId,'booking_issue',receipt.key,receipt.digest,JSON.stringify(result),now())]);
      return result;
    }
    throw new DomainError('Действие недоступно.',403);
  }
  async changeContext(bookingId:string,roleValue:unknown){
    const role=parseRole(roleValue);if(role==='cleaner')throw new DomainError('Изменения проживания доступны гостю и владельцу.',403);await this.requireRole(role);
    const b=await this.one(`SELECT b.*,p.owner_id,p.price,p.cleaning_minutes,p.title,p.capacity,${TYPE_SQL} FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=? AND ${role==='owner'?'p.owner_id':'b.guest_id'}=?`,bookingId,this.userId);
    if(!b)throw new DomainError('Бронь не найдена.',404);
    const terms=await this.one('SELECT * FROM booking_terms WHERE booking_id=?',bookingId),policy=await this.one('SELECT * FROM property_policies WHERE property_id=?',b.property_id);
    if(b.status!=='confirmed'||!terms||terms.actual_checkout||terms.checkout_reported_at)throw new DomainError('Изменение доступно только для действующего проживания до сообщения о выезде.',409);
    if(!policy)throw new DomainError('Сначала владелец должен настроить тарифы.',409);
    return {role,b,terms,policy};
  }
  async bookingChangeQuote(bookingId:string,roleValue:unknown,body:Row){
    const {role,b,terms,policy}=await this.changeContext(bookingId,roleValue);
    if(await bedsOf(this.db,bookingId)>1)throw new DomainError('Бронь нескольких мест изменить нельзя. Отмените её и забронируйте заново.',409);
    const start=Math.floor(Date.parse(String(body.start))/1000),end=Math.floor(Date.parse(String(body.end))/1000),t=now();
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end<=t||end-start>90*86400)throw new DomainError('Проверьте даты проживания: выезд должен быть в будущем, срок — до 90 дней.');
    if(terms.actual_checkin&&start!==b.start)throw new DomainError('После заселения время заезда изменить нельзя.');
    if(!terms.actual_checkin&&start<t-60&&start!==b.start)throw new DomainError('Новый заезд должен быть в будущем.');
    // The same rule as at the booking: a bath stays by the hour, a hall moves only to another of its own times of events (kindMode).
    const kind=(await this.one("SELECT json_extract(details,'$.type') type FROM property_details WHERE property_id=?",b.property_id))?.type||'apartment';
    // A new number of guests is agreed in the same change: checked against the capacity and priced like at the booking.
    const guests=body.guests===undefined||body.guests===null||body.guests===''?Number(b.guests):number(body.guests,'Гости',1,Math.max(1,Number(b.capacity)||1));
    const mode=kindMode(kind,body.billingMode||terms.billing_mode,start,end,policy.venue_hours);
    // A car place's service (lib/venue-services.ts) moves whole: the same minutes at the agreed price of the service (Codex, PR #290).
    const served=isAuto(kind)&&!!terms.service,held=Number(b.end)-Number(b.start);
    if(served&&end-start!==held)throw new DomainError('Услугу можно только перенести: она занимает '+minutesWords(Math.round(held/60))+'. Выберите новое время начала.');
    const pricing=served?{billingMode:'hourly',periods:1,price:Number(terms.rate),amount:Number(terms.rate)*Math.max(1,Number(terms.units)||1),unitLabel:String(terms.service).split(' · ')[0],extraHours:0,extraRate:0}:(()=>{const hall=hallRate(kind,b.price,policy);return withGuests(changeRentalPrice(hall.price,hall.policy,start,end,mode),hall.policy,guests);})();
    const discount=number(body.discountPercent??terms.discount_percent??0,'Скидка, %',0,50);
    if(role==='guest'&&discount!==(terms.discount_percent||0))throw new DomainError('Скидку предлагает владелец.',403);
    // The discount already in the terms (a regular guest's, lib/rental-policy.ts) stays with the booking whatever the owner's limit.
    if(discount>policy.max_discount_percent&&discount!==(terms.discount_percent||0))throw new DomainError('Скидка превышает установленный владельцем предел.');
    // An owner asking the guest to come a little later (a late cleaning, «Сдвинуть заезд») keeps the agreed price: the
    // guest pays nothing more and gets nothing less for the owner's delay. The rule depends only on the terms, so the
    // proposal and the guest's acceptance compute the same amount.
    const ownerDelay=role==='owner'&&guests===Number(b.guests)&&start>b.start&&start-b.start<=SHIFT_LIMIT&&mode===terms.billing_mode&&discount===(terms.discount_percent||0)&&(end===b.end||end-start===b.end-b.start);
    const amount=ownerDelay?Number(b.amount):Math.ceil(pricing.amount*(100-discount)/100);
    if(!ownerDelay&&policy.minimum_rate&&amount<policy.minimum_rate*pricing.periods)throw new DomainError('Стоимость ниже минимальной разрешённой ставки.');
    if(amount<terms.paid_amount)throw new DomainError('Новая сумма меньше подтверждённой оплаты. Сначала согласуйте возврат с владельцем; автоматический возврат не подключён.',409);
    // A transfer the guest reported and the owner has not checked yet counts too: a lower price would make the owner
    // confirm less than the guest sent (audit «Запуск», point 8). The owner checks the bank first.
    const told=terms.payment_reported_at?Number(terms.paid_amount||0)+Number(terms.payment_reported_amount||0):0;
    if(amount<told)throw new DomainError('Гость сообщил о переводе '+Number(terms.payment_reported_amount).toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸, а новая сумма меньше уже отправленных денег. Сначала владелец проверяет перевод, затем согласуйте изменение.',409);
    if(start===b.start&&end===b.end&&amount===b.amount&&mode===terms.billing_mode&&guests===Number(b.guests))throw new DomainError('Условия не изменились.');
    const occupiedUntil=end+b.cleaning_minutes*60;
    await assertCalendarAvailable(this.db,b.property_id,start,occupiedUntil);
    const occupied=await this.one("SELECT id FROM bookings WHERE property_id=? AND id<>? AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND start<? AND occupied_until>?",b.property_id,bookingId,t,occupiedUntil,start);
    const cleaning=await this.one("SELECT id FROM cleaning_jobs WHERE property_id=? AND (booking_id IS NULL OR booking_id<>?) AND status IN ('open','assigned','in_progress','submitted') AND MIN(start,COALESCE((SELECT end FROM bookings WHERE id=cleaning_jobs.booking_id),start))<? AND end>?",b.property_id,bookingId,occupiedUntil,start);
    const started=await this.one("SELECT id FROM cleaning_jobs WHERE booking_id=? AND status IN ('in_progress','submitted','completed')",bookingId);
    if(occupied||cleaning||started)throw new DomainError('Изменение пересекает другую бронь или уборку.',409);
    const op=await this.one('SELECT * FROM property_operations WHERE property_id=?',b.property_id);
    if(op&&['maintenance','blocked'].includes(op.readiness))throw new DomainError('Заезды в это жильё закрыты.',409);
    const automatic=role==='guest'&&guests===Number(b.guests)&&!!policy.auto_extension&&mandateActive(policy)&&terms.policy_version===policy.version&&start===b.start&&end>b.end&&end-(terms.original_end||b.end)<=policy.max_extension_hours*3600&&mode===terms.billing_mode&&discount===(terms.discount_percent||0);
    return {bookingId,guests,start,end,occupiedUntil,billingMode:pricing.billingMode,rate:pricing.price,units:pricing.periods,extraHours:pricing.extraHours,extraRate:pricing.extraRate,discountPercent:discount,amount,previousAmount:b.amount,paidAmount:terms.paid_amount,amountDue:Math.max(0,amount-terms.paid_amount),baseVersion:terms.version,policyVersion:policy.version,automatic,cleanerReconfirmation:end!==b.end&&!!await this.one("SELECT id FROM cleaning_jobs WHERE booking_id=? AND assigned_to IS NOT NULL AND status='assigned' AND abs(start-?)>?",bookingId,end,KEEP_SHIFT),currency:'KZT'};
  }
  async proposeBookingChange(bookingId:string,roleValue:unknown,body:Row){
    const role=parseRole(roleValue);await this.changeContext(bookingId,role);
    const key=required(body.requestKey,'Ключ запроса',100),existing=await this.one('SELECT id,booking_id FROM booking_changes WHERE proposed_by=? AND request_key=?',this.userId,key);
    if(existing){if(existing.booking_id!==bookingId)throw new DomainError('Ключ уже использован.',409);return {id:existing.id,message:'Это предложение уже сохранено.'};}
    const q=await this.bookingChangeQuote(bookingId,role,body);
    if(body.expectedAmount!==q.amount||body.baseVersion!==q.baseVersion||body.policyVersion!==q.policyVersion)throw new DomainError('Условия изменились. Повторите расчёт.',409);
    if(body.acceptTerms!==true)throw new DomainError('Подтвердите согласие с рассчитанными условиями.');
    const reason=required(body.reason,'Причина изменения',1000),changeId=id(),{b}=await this.changeContext(bookingId,role);
    // The other side gets the same time to answer as the owner has for a booking request (15 minutes unless the owner chose another).
    const wait=(await ruleFor(this.db,b.owner_id,'request')).minutes;
    await this.db.batch([
      this.query('INSERT INTO booking_changes(id,booking_id,proposed_by,proposer_role,request_key,base_version,policy_version,start,end,occupied_until,billing_mode,rate,units,discount_percent,amount,reason,expires_at,created_at,guests) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',changeId,bookingId,this.userId,role,key,q.baseVersion,q.policyVersion,q.start,q.end,q.occupiedUntil,q.billingMode,q.rate,q.units,q.discountPercent,q.amount,reason,now()+wait*60,now(),q.guests===Number(b.guests)?null:q.guests),
      // One notice with the place, the time and the money (Q-265); the booking's id in the key holds back the AI
      // administrator's reminder about the same request for its first 15 minutes (lib/administrator-runtime.ts).
      ...(q.automatic?[]:[this.notify(role==='owner'?b.guest_id:b.owner_id,changeAsk(b,{start:q.start,end:q.end,amount:q.amount,expires_at:now()+wait*60},role),'change:'+changeId+':'+bookingId,role==='owner'?'guest':'owner')]),this.audit(bookingId,'booking.change_proposed:'+changeId)
    ]);
    if(q.automatic){try{const result=await new RentalService(this.db,b.owner_id).decideBookingChange(bookingId,changeId,'owner',{action:'accept'},true);return {id:changeId,...result};}catch(error){if(!(error instanceof DomainError))throw error;}
      // Not accepted by the owner's rules after all: the owner is asked as with any proposal.
      await this.notify(b.owner_id,changeAsk(b,{start:q.start,end:q.end,amount:q.amount,expires_at:now()+wait*60},role),'change:'+changeId+':'+bookingId,'owner').run();}
    return {id:changeId,message:'Предложение отправлено, ответ ждём '+minutesLabel(wait)+'. Пока вторая сторона не согласилась, действуют прежние даты.'};
  }
  async decideBookingChange(bookingId:string,changeId:string,roleValue:unknown,body:Row,automatic=false){
    const {role,b,terms,policy}=await this.changeContext(bookingId,roleValue),c=await this.one('SELECT * FROM booking_changes WHERE id=? AND booking_id=?',changeId,bookingId);
    if(!c)throw new DomainError('Предложение не найдено.',404);
    if(c.proposer_role===role)throw new DomainError('Предложение должна подтвердить другая сторона.',403);
    if(c.status==='accepted'&&body.action==='accept')return {id:changeId,message:'Изменение уже применено.'};
    if(c.status!=='pending'||c.expires_at<=now())throw new DomainError('Предложение уже закрыто или срок истёк.',409);
    if(body.action==='reject'){const r=await this.query("UPDATE booking_changes SET status='rejected',decided_at=? WHERE id=? AND status='pending' AND expires_at>?",now(),changeId,now()).run();if(!r.meta.changes)throw new DomainError('Предложение уже рассмотрено или срок истёк.',409);await this.db.batch([this.audit(bookingId,'booking.change_rejected:'+changeId),this.notify(c.proposed_by,changeAnswered(b,c,role,false),'change-rejected:'+changeId+':'+bookingId,c.proposer_role)]);return {message:'Предложение отклонено. Прежние условия сохранены.'};}
    if(body.action!=='accept')throw new DomainError('Выберите принятие или отклонение.');
    if(c.base_version!==terms.version||c.policy_version!==policy.version)throw new DomainError('Условия брони или правила владельца изменились. Нужен новый расчёт.',409);
    // Validate as the proposer, so only an owner can originate a discount.
    const q=await new RentalService(this.db,c.proposed_by).bookingChangeQuote(bookingId,c.proposer_role,{start:new Date(c.start*1000).toISOString(),end:new Date(c.end*1000).toISOString(),billingMode:c.billing_mode,discountPercent:c.discount_percent,...(c.guests?{guests:c.guests}:{})});
    if(q.amount!==c.amount||q.baseVersion!==c.base_version||q.policyVersion!==c.policy_version)throw new DomainError('Стоимость изменилась. Нужен новый расчёт.',409);
    if(automatic&&(!q.automatic||role!=='owner'))throw new DomainError('Автоматическое изменение выходит за полномочия владельца.',403);
    const job=await this.one("SELECT * FROM cleaning_jobs WHERE booking_id=? AND status IN ('open','assigned')",bookingId),movesCleaning=b.end!==c.end;
    // The new checkout keeps to the night rule too: a night one moves the cleaning to the morning (lib/night-hours.ts).
    const w=job&&movesCleaning?await cleaningWindow(this.db,b.property_id,bookingId,Number(c.end),Number(c.occupied_until)-Number(c.end),isVenue(b.property_type)):{start:Number(c.end),end:Number(c.occupied_until)};
    const gate="EXISTS(SELECT 1 FROM booking_changes c JOIN booking_terms t ON t.booking_id=c.booking_id WHERE c.id=? AND c.status='accepted' AND t.version=c.base_version)";
    const statements=[
      this.query("UPDATE booking_changes SET status='accepted',decided_at=? WHERE id=? AND status='pending' AND expires_at>? AND EXISTS(SELECT 1 FROM booking_terms WHERE booking_id=? AND version=? AND actual_checkout IS NULL AND checkout_reported_at IS NULL AND paid_amount<=?) AND EXISTS(SELECT 1 FROM property_policies WHERE property_id=? AND version=? AND (?=0 OR mandate_until=0 OR mandate_until>?)) AND EXISTS(SELECT 1 FROM bookings WHERE id=? AND status='confirmed')",now(),changeId,now(),bookingId,c.base_version,c.amount,b.property_id,c.policy_version,automatic?1:0,now(),bookingId),
      this.query(`UPDATE bookings SET guests=COALESCE((SELECT guests FROM booking_changes WHERE id=?),guests),start=?,end=?,occupied_until=?,amount=?,payment_status=CASE WHEN ?>=(SELECT paid_amount FROM booking_terms WHERE booking_id=?) AND ?>(SELECT paid_amount FROM booking_terms WHERE booking_id=?) THEN 'unpaid' ELSE payment_status END WHERE id=? AND ${gate}`,changeId,c.start,c.end,c.occupied_until,c.amount,c.amount,bookingId,c.amount,bookingId,bookingId,changeId)
    ];
    // The service's commission follows the agreed price (audit «Оплата услуг», point 4).
    statements.push(...recalcCommission(this.db,bookingId,c.amount,changeId,this.userId,now()));
    // A later arrival gives the cleaning before it the time it needs (lib/arrival-shift.ts).
    if(c.start>b.start)statements.push(extendCleaningBefore(this.db,b,c.start,gate,changeId));
    // The assigned cleaner keeps the job at its new time unless that time clashes with the cleaner's other work;
    // the cleaner is told and can step back in the job card. A clash, or a move of more than three hours, still asks again.
    const keeps=!!job?.assigned_to&&movesCleaning&&job.status==='assigned'&&Math.abs(w.start-job.start)<=KEEP_SHIFT&&!await this.one("SELECT id FROM cleaning_jobs WHERE id<>? AND assigned_to=? AND status IN ('assigned','in_progress','submitted') AND start<? AND end>?",job.id,job.assigned_to,w.end,w.start);
    if(job&&movesCleaning&&keeps){
      const at=(v:number)=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(v*1000));
      statements.push(this.query(`UPDATE cleaning_jobs SET start=?,end=? WHERE id=? AND status='assigned' AND assigned_to=? AND ${gate}`,w.start,w.end,job.id,job.assigned_to,changeId),
        this.query(`INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE ${gate}`,id(),job.assigned_to,'Гость изменил даты: уборка «'+(b.title||'жильё')+'» теперь с '+at(w.start)+' до '+at(w.end)+'. Вы остаётесь назначены. Если время не подходит, откажитесь в карточке задания.','cleaner:reschedule:'+changeId,0,now(),changeId));
    }else if(job&&movesCleaning){
      statements.push(this.query(`UPDATE cleaning_jobs SET start=?,end=?,assigned_to=NULL,status='open' WHERE id=? AND status IN ('open','assigned') AND ${gate}`,c.end,c.occupied_until,job.id,changeId),this.query(`UPDATE applications SET status='rejected' WHERE job_id=? AND status NOT IN ('released','removed') AND ${gate}`,job.id,changeId));
      if(job.assigned_to)statements.push(this.query(`INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,?,? WHERE ${gate}`,id(),job.assigned_to,'Время уборки изменилось и совпало с другой вашей уборкой. Назначение снято: проверьте новое время и откликнитесь повторно.','cleaner:reschedule:'+changeId,0,now(),changeId));
    }
    statements.push(
      this.query(`INSERT INTO audit_events SELECT ?,?,?,?,? WHERE ${gate}`,id(),automatic?'system:rental-policy':this.userId,bookingId,JSON.stringify({action:'booking.change_accepted',changeId,onBehalfOf:automatic?b.owner_id:null,policyVersion:policy.version,pricing:{rate:q.rate,units:q.units,extraHours:q.extraHours,extraRate:q.extraRate,discountPercent:q.discountPercent,amount:q.amount}}),now(),changeId),
      this.query(`UPDATE booking_terms SET payment_reported_at=CASE WHEN ?>amount THEN NULL ELSE payment_reported_at END,amount=?,rate=?,units=?,billing_mode=?,discount_percent=?,version=version+1 WHERE booking_id=? AND ${gate}`,c.amount,c.amount,c.rate,c.units,c.billing_mode,c.discount_percent,bookingId,changeId)
    );
    const result=await this.db.batch(statements);if(!result[0].meta.changes||!result[1].meta.changes)throw new DomainError('Предложение уже изменилось. Обновите данные.',409);
    // The proposer hears the answer; the one who answered is not told about their own decision (Q-265), except the owner
    // when the AI accepted for him or the cleaner has to be agreed again.
    const cleaningNote=job&&movesCleaning?(keeps?' Уборка перенесена, исполнитель остаётся тот же.':' Исполнителя уборки нужно согласовать заново.'):'';
    const told=[this.notify(c.proposed_by,changeAnswered(b,c,role,true)+(c.proposer_role==='owner'?cleaningNote:''),'change-accepted:'+changeId+':'+bookingId,c.proposer_role)];
    if(c.proposer_role!=='owner'&&(automatic||cleaningNote))told.push(this.notify(b.owner_id,(automatic?'ИИ-администратор принял по вашим правилам: '+changeAnswered(b,c,'owner',true).replace(/^Владелец согласился: /,''):venueOr(b,'Календарь обновлён.','Календарь обновлён.'))+cleaningNote,'change-accepted:'+changeId+':'+bookingId,'owner'));
    await this.db.batch(told);
    return {id:changeId,message:automatic?'Продление применено автоматически в пределах полномочий владельца. Доплата учитывается отдельно.':'Изменение согласовано и применено. Проверьте остаток к оплате.'};
  }
  async createJob(body:Row) {
    await this.requireRole('owner');
    const p=await this.one('SELECT * FROM properties WHERE id=? AND owner_id=?',required(body.propertyId,'Жильё',100),this.userId);
    if(!p) throw new DomainError('Выберите своё жильё.',403);
    if(Number(p.own_staff))throw new DomainError('Здесь убирает свой персонал. Чтобы заказать исполнителя, выключите «Свой персонал» в настройках жилья.',409);
    const fee=number(body.fee,'Вознаграждение',100,1000000),description=required(body.description,'Условия',2000),requestKey=body.requestKey?required(body.requestKey,'Ключ операции',120):id(),digest=await operationHash(JSON.stringify([p.id,Date.parse(body.start),Date.parse(body.end),fee,description]));
    const previous=await this.one("SELECT * FROM operation_receipts WHERE user_id=? AND kind='create_job' AND request_key=?",this.userId,requestKey);if(previous){if(previous.payload_hash!==digest)throw new DomainError('Ключ задания уже использован с другими условиями.',409);return JSON.parse(previous.result);}
    const {start,end}=interval(body.start,body.end), jobId=id(),result={id:jobId,message:'Задание опубликовано. Исполнители могут откликаться.'};
    await assertCalendarAvailable(this.db,p.id,start,end);
    // Q-087: say which stay takes the time and until when the place is free, instead of the database's «booking_overlap».
    // Q-397: a stay begun without a check-in does not hold the time; the cleaning is for that guest at the door (migration 0126).
    const stay=await this.one("SELECT start,occupied_until FROM bookings b WHERE property_id=? AND (status='confirmed' OR (status='requested' AND expires_at>unixepoch())) AND start<? AND occupied_until>? AND NOT (status='confirmed' AND start<=unixepoch() AND NOT EXISTS(SELECT 1 FROM booking_terms t WHERE t.booking_id=b.id AND t.actual_checkin IS NOT NULL)) ORDER BY start LIMIT 1",p.id,end,start);
    if(stay)throw new DomainError(gapError(Number(stay.start),Number(stay.occupied_until),start),409);
    if(await this.one("SELECT id FROM cleaning_jobs WHERE property_id=? AND status IN ('open','assigned','in_progress','submitted') AND start<? AND end>?",p.id,end,start))throw new DomainError('У жилья уже есть уборка на это время.',409);
    await this.db.batch([this.query('INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,assigned_to,checklist,report,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',jobId,p.id,this.userId,null,start,end,fee,description,'open',null,'[]','',now()),this.audit(jobId,'job.created'),this.query('INSERT INTO operation_receipts VALUES (?,?,?,?,?,?)',this.userId,'create_job',requestKey,digest,JSON.stringify(result),now())]);
    return result;
  }
  async jobAction(jobId:string,body:Row) {
    const j=await this.one('SELECT j.*,p.demo_owner,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.id=? AND (p.demo_owner IS NULL OR p.demo_owner=?)',jobId,this.userId);
    if(!j) throw new DomainError('Задание не найдено.',404);
    if(this.execution){
      const policy=await this.one('SELECT * FROM property_policies WHERE property_id=?',j.property_id);
      // Under autopilot (both automations on) the AI may also accept a report it checked.
      const allowed=body.action==='assign'||body.action==='approve'&&!!policy?.auto_confirm;
      if(!allowed||j.owner_id!==this.userId||this.execution.propertyId!==j.property_id||policy?.version!==this.execution.policyVersion||!policy.auto_assign||!mandateActive(policy)||j.fee>policy.cleaning_budget)throw new DomainError('Автоназначение выходит за полномочия владельца.',403);
    }
    if(body.expectedVersion!==undefined&&body.expectedVersion!==j.version)throw new DomainError('Задание изменилось. Обновите карточку перед решением.',409);
    // «Деньги получены»: the performer confirms the transfer the owner marked.
    if(body.action==='payment_received'){
      if(j.assigned_to!==this.userId)throw new DomainError('Получение оплаты подтверждает исполнитель.',403);
      // «Заказчик» is the person of a home order only; a cleaning the owner ordered for an object, with or without a booking, has «владелец» (Q-126, 2026-12-09).
      if(!j.settled_at)throw new DomainError(!homeOrderOf(j.description)?'Владелец ещё не отметил оплату этой уборки.':'Заказчик ещё не отметил оплату этой уборки.',409);
      if(j.payment_received_at)return {message:'Получение оплаты уже подтверждено.'};
      await this.db.batch([this.query('UPDATE cleaning_jobs SET payment_received_at=? WHERE id=? AND payment_received_at IS NULL',now(),jobId),this.notify(j.owner_id,'Исполнитель подтвердил, что получил оплату за уборку «'+j.title+'».','payment-received:'+jobId,'owner'),this.audit(jobId,'job.payment_received')]);
      return {message:!homeOrderOf(j.description)?'Спасибо! Владелец видит, что деньги дошли.':'Спасибо! Заказчик видит, что деньги дошли.'};
    }
    if(body.action==='record_job_payment'){
      if(j.owner_id!==this.userId)throw new DomainError('Оплату исполнителю отмечает владелец.',403);
      // A late cancellation of a home order leaves a part of the sum owed to the performer (cancel_fee).
      const late=j.status==='cancelled'&&j.cancel_fee>0,due=late?j.cancel_fee:j.fee;
      if(j.status!=='completed'&&!late||body.confirmed!==true)throw new DomainError('Сначала примите работу и подтвердите выполненный перевод.',409);
      number(body.expectedVersion,'Версия задания',1,10000000);await migrateFinanceEntity(this,'job',jobId);
      const balance=await this.one("SELECT COALESCE(SUM(amount),0) n FROM finance_entries WHERE job_id=? AND kind='job_payment'",jobId),remaining=Math.max(0,due-(balance?.n||0));if(!remaining)return {message:'Оплата уборки уже полностью отмечена.'};
      return recordFinance(this,{kind:'job_payment',jobId,amount:remaining,confirmed:true,note:required(body.note||(late?'Заказчик отметил оплату за позднюю отмену':'Владелец отметил оплату уборки'),'Основание отметки расчёта',1000),requestKey:'job-paid:'+jobId+':'+j.version});
    }
    if(body.action==='apply') {
      await this.requireRole('cleaner');
      if((await this.profile())?.work_status==='away')throw new DomainError('В профиле выключен приём заданий. Включите его перед откликом.',409);
      if(j.status!=='open'||j.end<=now()) throw new DomainError('Задание уже недоступно.',409);
      // Gave this job up once (Q-040): it is not taken back by a new response.
      // Q-782: the regular cleaner of the place may take a cleaning they gave up back, while it is still open.
      const regular=!!await this.one('SELECT 1 x FROM regular_cleaners WHERE property_id=? AND cleaner_id=?',j.property_id,this.userId);
      const left=await this.one("SELECT status FROM applications WHERE job_id=? AND user_id=? AND (status='removed' OR status='released' AND ?=0)",jobId,this.userId,regular?1:0);
      // Nor after the owner's «Отклонить» (Q-377): the same person came back to the owner with a new response.
      if(await this.one("SELECT 1 FROM applications a WHERE a.job_id=? AND a.user_id=? AND a.status='rejected' AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.action='job.application_rejected:'||a.id)",jobId,this.userId))throw new DomainError('Владелец уже отклонил ваш отклик на эту уборку. Посмотрите другие уборки в «Найти задания».',409);
      if(left)throw new DomainError(left.status==='removed'?'ИИ-администратор снял вас с этой уборки: она не началась вовремя. Посмотрите другие уборки в «Найти задания».':'Вы отказались от этого задания. Посмотрите другие уборки в «Найти задания».',409);
      // Busy with an assigned cleaning at this time (Q-426): the owner would only hit 409 on «Выбрать».
      const busy=await this.one("SELECT p.title,j.start,j.end FROM cleaning_jobs j LEFT JOIN properties p ON p.id=j.property_id WHERE j.id<>? AND j.assigned_to=? AND j.status IN ('assigned','in_progress','submitted') AND j.start<? AND j.end>? ORDER BY j.start LIMIT 1",jobId,this.userId,j.end,j.start);
      if(busy)throw new DomainError('Это время занято вашей уборкой «'+(busy.title||'жильё')+'» '+clockLabel(busy.start)+'–'+clockLabel(busy.end)+'.',409);
      // Nor by a waiting response to another open cleaning at this time (Q-614): «Все задания» let a second response
      // through, and when the owner chose the first one the second went quietly to «Отменённые».
      const held=await this.one("SELECT oj.start FROM applications a JOIN cleaning_jobs oj ON oj.id=a.job_id WHERE a.user_id=? AND a.status='pending' AND oj.status='open' AND oj.id<>? AND oj.start<? AND oj.end>? ORDER BY oj.start LIMIT 1",this.userId,jobId,j.end,j.start);
      if(held)throw new DomainError('Это время пересекается с вашим откликом на '+clockLabel(held.start)+'. Сначала отзовите его.',409);
      // Q-952: with the owner's autopilot it chooses: the owner is not asked to look at the profile.
      const again=!!await this.one("SELECT 1 x FROM applications WHERE job_id=? AND user_id=? AND status IN ('released','withdrawn')",jobId,this.userId);
      const ownerAuto=!regular&&!!await this.one('SELECT 1 x FROM property_policies WHERE property_id=? AND auto_assign=1 AND ?<=cleaning_budget AND (mandate_until IS NULL OR mandate_until=0 OR mandate_until>?)',j.property_id,j.fee,now());
      const results=await this.db.batch([this.query("INSERT INTO applications SELECT ?,id,?,'pending',? FROM cleaning_jobs WHERE id=? AND status='open' AND end>? AND NOT EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND work_status='away') ON CONFLICT(job_id,user_id) DO UPDATE SET status='pending',created_at=excluded.created_at WHERE applications.status IN ('rejected','withdrawn') OR applications.status='released' AND ?=1",id(),this.userId,now(),jobId,now(),this.userId,regular?1:0),...(regular?[]:[this.notify(j.owner_id,(ownerAuto?'Новый отклик на уборку «'+j.title+'». Исполнителя выберет автопилот, назначение придёт уведомлением.':'Новый отклик на уборку «'+j.title+'». Посмотрите анкету исполнителя.'),'application:'+jobId+':'+this.userId+':'+j.start,'owner')]),this.audit(jobId,'job.application')]);
      if(!results[0].meta.changes && !await this.one('SELECT id FROM applications WHERE job_id=? AND user_id=?',jobId,this.userId)) throw new DomainError('Задание больше недоступно.',409);
      // Q-804: the regular cleaner who gave the cleaning up and came back is still the owner's choice made in advance:
      // the response is the assignment, as their «да» to an offer (lib/dispatch.ts), and an offer to someone else goes.
      // Q-1016: one notice for one deal: the assignment says it (regularTakes); only a response that did not assign is told.
      if(regular&&results[0].meta.changes&&await this.regularTakes(j,again))return {message:again?'Уборка снова ваша. Адрес и контакт владельца в задании.':'Уборка ваша. Адрес и контакт владельца в задании.',assigned:true};
      if(regular&&results[0].meta.changes)await this.notify(j.owner_id,(again?'Ваш постоянный исполнитель снова откликнулся на уборку «':'Ваш постоянный исполнитель откликнулся на уборку «')+j.title+'».','application:'+jobId+':'+this.userId+':'+j.start,'owner').run();
      return {message:'Отклик отправлен. Назначение появится после подтверждения владельцем.'};
    }
    // Changed their mind before the owner answered: the application is taken back, nothing counts against the cleaner.
    if(body.action==='withdraw'){
      const r=await this.db.batch([
        this.query("UPDATE applications SET status='withdrawn' WHERE job_id=? AND user_id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open')",jobId,this.userId,jobId),
        this.query("INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE changes()>0",id(),j.owner_id,'Исполнитель отозвал отклик на уборку «'+j.title+'». Остальные отклики на месте.','owner:application-withdrawn:'+jobId+':'+this.userId+':'+now(),now()),
        this.audit(jobId,'job.application_withdrawn')]);
      if(!r[0].meta.changes)throw new DomainError(j.assigned_to===this.userId?'Вас уже назначили. Если не сможете прийти, откажитесь от задания.':'Отклик уже рассмотрен или отозван.',409);
      return {message:'Отклик отозван.'};
    }
    if(body.action==='reject_application'&&j.owner_id===this.userId){
      const a=await this.one("SELECT * FROM applications WHERE id=? AND job_id=? AND status='pending'",required(body.applicationId,'Отклик',100),jobId);
      if(!a)throw new DomainError('Отклик уже рассмотрен.',409);
      const r=await this.query("UPDATE applications SET status='rejected' WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND version=? AND end>?)",a.id,jobId,j.version,now()).run();
      if(!r.meta.changes)throw new DomainError('Условия задания изменились. Обновите карточку.',409);
      // A live offer of the same cleaning to the same cleaner goes out with the response (Q-377), its notice into the archive.
      await this.db.batch([this.notify(a.user_id,'Ваш отклик на уборку «'+(j.title||'жильё')+'» отклонён.','application-rejected:'+a.id+':'+a.created_at,'cleaner'),this.audit(jobId,'job.application_rejected:'+a.id),
        this.query("UPDATE notifications SET read=2 WHERE read<2 AND dedupe IN (SELECT 'cleaner:offer:'||id FROM cleaning_offers WHERE job_id=? AND worker_id=? AND status='offered')",jobId,a.user_id),
        this.query("UPDATE cleaning_offers SET status='declined',decided_at=? WHERE job_id=? AND worker_id=? AND status='offered'",now(),jobId,a.user_id)]);
      return {message:'Отклик отклонён. Исполнитель уведомлён в приложении.'};
    }
    if(body.action==='assign' && j.owner_id===this.userId) {
      const a=await this.one("SELECT * FROM applications WHERE id=? AND job_id=? AND status='pending'",required(body.applicationId,'Отклик',100),jobId);
      if(!a) throw new DomainError('Отклик недоступен.',409);
      if((await this.one('SELECT work_status FROM profile_details WHERE user_id=?',a.user_id))?.work_status==='away')throw new DomainError('Исполнитель сейчас не принимает новые задания.',409);
      await assertPilotAllowed(this,'assignment',j.property_id,a.user_id);
      const mandateGate=this.execution?" AND EXISTS(SELECT 1 FROM property_policies WHERE property_id=cleaning_jobs.property_id AND version=? AND auto_assign=1 AND cleaning_jobs.fee<=cleaning_budget AND (mandate_until=0 OR mandate_until>?))":'';
      const auditId=id(),auditAction=this.execution?JSON.stringify({action:'job.assigned',onBehalfOf:this.userId,...this.execution}):'job.assigned';
      const results=await this.db.batch([
        this.query("UPDATE cleaning_jobs SET assigned_to=?,status='assigned' WHERE id=? AND status='open' AND end>? AND version=? AND NOT EXISTS(SELECT 1 FROM profile_details WHERE user_id=? AND work_status='away') AND EXISTS(SELECT 1 FROM applications WHERE id=? AND job_id=cleaning_jobs.id AND user_id=? AND status='pending')"+mandateGate,a.user_id,jobId,now(),j.version,a.user_id,a.id,a.user_id,...(this.execution?[this.execution.policyVersion,now()]:[])),
        this.query('INSERT INTO audit_events SELECT ?,?,?,?,? WHERE changes()>0',auditId,this.execution?'system:rental-policy':this.userId,jobId,auditAction,now()),
        // Q-717: which responses were still waiting when the assignment closed them; only those wait again if the owner takes the cleaner off.
        this.query("INSERT INTO audit_events SELECT lower(hex(randomblob(16))),?,job_id,'job.closed_by_assign:'||id,? FROM applications WHERE job_id=? AND status='pending' AND user_id<>? AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",this.userId,now(),jobId,a.user_id,auditId),
        this.query("UPDATE applications SET status=CASE WHEN user_id=(SELECT assigned_to FROM cleaning_jobs WHERE id=?) THEN 'accepted' ELSE 'rejected' END WHERE job_id=? AND status NOT IN ('released','removed') AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",jobId,jobId,auditId),
        // Q-952: the owner's «Новый отклик… Посмотрите анкету» about this cleaning is done once someone is assigned (substr: D1 limits LIKE).
        this.query("UPDATE notifications SET read=1 WHERE read=0 AND user_id=? AND substr(dedupe,1,?)=? AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",j.owner_id,('owner:application:'+jobId+':').length,'owner:application:'+jobId+':',auditId),
        // Q-119: the others whose responses this choice closed are told, instead of their response silently gone.
        this.query("INSERT OR IGNORE INTO notifications SELECT lower(hex(randomblob(16))),a.user_id,?,'cleaner:assign-other:'||?||':'||a.user_id,0,? FROM applications a WHERE a.job_id=? AND a.status='rejected' AND a.user_id<>? AND EXISTS(SELECT 1 FROM audit_events e WHERE e.entity_id=a.job_id AND e.action='job.closed_by_assign:'||a.id) AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",'Владелец выбрал другого исполнителя на уборку «'+j.title+'», '+new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(Number(j.start)*1000))+'. Другие задания рядом — на карте.',jobId,now(),jobId,a.user_id,auditId),
        this.query("INSERT OR IGNORE INTO notifications SELECT ?,assigned_to,?,?,0,? FROM cleaning_jobs WHERE id=? AND assigned_to=? AND status='assigned' AND EXISTS(SELECT 1 FROM audit_events WHERE id=?)",id(),(!homeOrderOf(j.description)?'Вас назначили на уборку «'+j.title+'». Адрес и чат с владельцем в задании.':'Вас назначили на уборку «'+j.title+'». Адрес и контакт заказчика доступны в задании.'),'cleaner:assigned:'+jobId+':'+a.user_id+':'+j.start,now(),jobId,a.user_id,auditId)
      ]);
      if(!results[0].meta.changes) throw new DomainError('Исполнитель уже назначен или задание истекло.',409);
      // The person is busy at that time now (Q-378): their waiting responses to overlapping cleanings are taken back, and
      // those owners are told to choose someone else, instead of «Выбрать» → 409 and a response nobody can act on.
      const clash=await this.all("SELECT a.id,a.job_id,oj.owner_id,p.title FROM applications a JOIN cleaning_jobs oj ON oj.id=a.job_id LEFT JOIN properties p ON p.id=oj.property_id WHERE a.user_id=? AND a.status='pending' AND oj.status='open' AND oj.id<>? AND oj.start<? AND oj.end>?",a.user_id,jobId,j.end,j.start);
      if(clash.length)await this.db.batch(clash.flatMap(c=>[
        this.query("UPDATE applications SET status='withdrawn' WHERE id=? AND status='pending'",c.id),
        this.query("INSERT OR IGNORE INTO notifications SELECT ?,?,?,?,0,? WHERE changes()>0",id(),c.owner_id,'Исполнитель, откликнувшийся на уборку «'+(c.title||'жильё')+'», занят в это время другой уборкой. Его отклик снят, выберите другого исполнителя.','owner:application-busy:'+c.id,now()),
        this.query("UPDATE cleaning_offers SET status='declined',decided_at=? WHERE job_id=? AND worker_id=? AND status='offered'",now(),c.job_id,a.user_id)
      ]));
      return {message:'Исполнитель назначен.'};
    }
    // At the door after guests the performer never decides that the guest has left (2026-11-28): the checkout is the
    // owner's, or the owner's autopilot by the guest's own «Я выехал». The performer only says what they see:
    // «Я на месте» (at_door; «vacant» of older app builds means the same) or «Гость ещё здесь» (guest_here). Neither
    // frees the home or counts as the guest's report; the owner gets one tap («Гость выехал») or a choice.
    if((body.action==='at_door'||body.action==='vacant'||body.action==='guest_here')&&j.assigned_to===this.userId){
      const here=body.action==='guest_here',t=now(),title=j.title||'жильё';
      if(j.status!=='assigned'||!j.booking_id)throw new DomainError('Сообщить владельцу можно по назначенной уборке после гостей, до её начала.',409);
      const b=await this.one('SELECT b.id,b.guest_id,b.end,b.status,t.actual_checkout FROM bookings b JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=?',j.booking_id);
      if(b?.status==='completed'||b?.actual_checkout)return {message:'Выезд уже подтверждён, можно начинать уборку.'};
      if(!b||b.status!=='confirmed')throw new DomainError('Бронь уже закрыта. Обновите задание.',409);
      if(t<Math.min(Number(b.end),Number(j.start))-1800)throw new DomainError('Гость живёт до '+clockLabel(Number(b.end))+'. Сообщить владельцу можно за полчаса до этого времени.',409);
      if(here?j.guest_here_at:j.arrived_at)return {message:here?'Владелец уже знает, что гость ещё в жилье. Его решение придёт сюда.':'Владелец уже знает, что вы на месте. Сигнал «Можно начинать» придёт сюда.'};
      const r=await this.db.batch([
        this.query(here?"UPDATE cleaning_jobs SET guest_here_at=?,arrived_at=COALESCE(arrived_at,?) WHERE id=? AND assigned_to=? AND status='assigned' AND version=? AND guest_here_at IS NULL":"UPDATE cleaning_jobs SET arrived_at=? WHERE id=? AND assigned_to=? AND status='assigned' AND version=? AND arrived_at IS NULL",...(here?[t,t]:[t]),jobId,this.userId,j.version),
        here?this.notify(j.owner_id,'Исполнитель у двери «'+title+'»: гость ещё в жилье. Решите в карточке уборки: подождать 30 минут или отпустить исполнителя. Когда гость уйдёт, подтвердите выезд.','guest-here:'+jobId+':'+t,'owner')
          :this.notify(j.owner_id,'Исполнитель на месте в «'+title+'» и ждёт вашего сигнала. Гость выехал? Подтвердите выезд, и уборка начнётся.','cleaner-at-door:'+jobId+':'+j.version,'owner'),
        // After the end of the stay the guest is reminded, in their own words, how to say they left; the reminder is all.
        ...(!here&&t>=Number(b.end)?[this.notify(b.guest_id,'Исполнитель пришёл на уборку «'+title+'». Если вы уже выехали, проведите «я выехал» в брони.','cleaner-at-door:'+b.id,'guest')]:[]),
        this.audit(jobId,here?'job.guest_still_here':'job.cleaner_at_door')]);
      if(!r[0].meta.changes)throw new DomainError('Задание изменилось. Обновите карточку.',409);
      return {message:here?'Владелец знает, что гость ещё в жилье. Его решение придёт сюда.':'Владелец знает, что вы на месте. Сигнал «Можно начинать» придёт сюда.'};
    }
    // The owner's answer to «Гость ещё здесь»: wait half an hour (the cleaning moves when the next guest leaves room for
    // it) or let the performer go (the cleaning goes back to the search and starts after the checkout; not the performer's refusal).
    if((body.action==='wait_guest'||body.action==='let_go')&&j.owner_id===this.userId){
      const t=now(),title=j.title||'жильё';
      if(j.status!=='assigned'||!j.booking_id||!j.assigned_to)throw new DomainError('Решение нужно по назначенной уборке после гостей, до её начала.',409);
      if(await this.one("SELECT 1 FROM booking_terms WHERE booking_id=? AND actual_checkout IS NOT NULL",j.booking_id))throw new DomainError('Выезд уже подтверждён. Обновите карточку.',409);
      if(body.action==='let_go'){
        const r=await this.db.batch([
          this.query("UPDATE cleaning_jobs SET status='open',assigned_to=NULL,overdue_step=0 WHERE id=? AND version=? AND status='assigned'",jobId,j.version),
          this.query("UPDATE applications SET status='rejected' WHERE job_id=? AND user_id=? AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='open' AND assigned_to IS NULL)",jobId,j.assigned_to,jobId),
          this.notify(j.assigned_to,'Владелец отпустил вас с уборки «'+title+'»: гость ещё в жилье. Это не считается вашим отказом.','let-go:'+jobId+':'+j.version,'cleaner'),
          this.audit(jobId,'job.cleaner_let_go')]);
        if(!r[0].meta.changes)throw new DomainError('Задание изменилось. Обновите карточку.',409);
        return {message:'Исполнитель свободен. Уборка снова в поиске и начнётся после выезда гостя.'};
      }
      const start=Math.max(Number(j.start),t)+1800,end=start+(Number(j.end)-Number(j.start));
      const next=await this.one("SELECT start FROM bookings WHERE property_id=? AND id<>? AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND start<? AND occupied_until>? ORDER BY start LIMIT 1",j.property_id,j.booking_id,t,end,start);
      if(next)throw new DomainError('Следующий гость заезжает в '+clockLabel(Number(next.start))+': подождать полчаса нельзя. Свяжитесь с гостем или отпустите исполнителя.',409);
      if(await this.one('SELECT x.id FROM external_blocks x JOIN calendar_sources c ON c.id=x.source_id WHERE x.property_id=? AND c.enabled=1 AND x.start<? AND x.end>? LIMIT 1',j.property_id,end,Number(j.end)))throw new DomainError('Следующий гость по внешнему календарю заезжает раньше: подождать полчаса нельзя.',409);
      let r;
      try{r=await this.db.batch([
        // The owner answered: the wait at the door counts again from the new start, so the reminders of lib/owner-silence.ts
        // (doorWaits) do not call the owner silent during the half hour they agreed to.
        this.query("UPDATE cleaning_jobs SET start=?,end=?,overdue_step=0,guest_here_at=NULL,arrived_at=CASE WHEN arrived_at IS NULL THEN NULL ELSE ? END WHERE id=? AND version=? AND status='assigned'",start,end,start,jobId,j.version),
        this.notify(j.assigned_to,'Владелец просит подождать: гость ещё собирается. Уборка «'+title+'» с '+clockLabel(start)+'. Сигнал «Можно начинать» придёт сюда.','wait-guest:'+jobId+':'+start,'cleaner'),
        this.audit(jobId,'job.wait_for_guest')]);}
      catch(error){if(/cleaner_overlap/.test(String((error as Error)?.message)))throw new DomainError('У исполнителя после этого другая уборка: подождать полчаса нельзя. Отпустите исполнителя.',409);throw error;}
      if(!r[0].meta.changes)throw new DomainError('Задание изменилось. Обновите карточку.',409);
      return {message:'Исполнитель подождёт. Уборка с '+clockLabel(start)+'.'};
    }
    // «Опаздываю на 30 минут»: once per cleaning, before the cleaner is overdue to start; the job moves by half an hour
    // when the next guest leaves room for it, and the owner is told the new time.
    if(body.action==='late'&&j.assigned_to===this.userId){
      const t=now(),shift=1800;
      if(j.status!=='assigned')throw new DomainError('Предупредить об опоздании можно до начала уборки.',409);
      if(t<Number(j.start)-3*3600||t>Number(j.start)+45*60)throw new DomainError('Предупредить об опоздании можно за 3 часа до начала уборки и до 45 минут после.',409);
      if(await this.one('SELECT id FROM notifications WHERE dedupe=?','owner:cleaner-late:'+jobId))throw new DomainError('Об опоздании на эту уборку вы уже предупреждали. Если не успеваете, откажитесь от задания.',409);
      const start=Math.max(Number(j.start),t)+shift,end=start+(Number(j.end)-Number(j.start));
      const next=await this.one("SELECT start FROM bookings WHERE property_id=? AND id<>COALESCE(?,'') AND (status='confirmed' OR (status='requested' AND expires_at>?)) AND start<? AND occupied_until>? ORDER BY start LIMIT 1",j.property_id,j.booking_id,t,end,start);
      if(next)throw new DomainError('Следующий гость заезжает в '+clockLabel(Number(next.start))+': опоздать на полчаса нельзя. Если не успеваете, откажитесь от задания, и ИИ найдёт замену.',409);
      // A stay from another site's calendar counts as a next guest too (only the stretch the cleaning moves into).
      if(await this.one('SELECT x.id FROM external_blocks x JOIN calendar_sources c ON c.id=x.source_id WHERE x.property_id=? AND c.enabled=1 AND x.start<? AND x.end>? LIMIT 1',j.property_id,end,Number(j.end)))throw new DomainError('Следующий гость по внешнему календарю заезжает раньше: опоздать на полчаса нельзя. Если не успеваете, откажитесь от задания, и ИИ найдёт замену.',409);
      let r;
      try{r=await this.db.batch([
        this.query("UPDATE cleaning_jobs SET start=?,end=?,overdue_step=0 WHERE id=? AND version=? AND status='assigned' AND assigned_to=?",start,end,jobId,j.version,this.userId),
        this.notify(j.owner_id,'Исполнитель опаздывает на уборку «'+(j.title||'жильё')+'»: начнёт к '+clockLabel(start)+'. Время уборки сдвинуто.','cleaner-late:'+jobId,'owner'),
        this.audit(jobId,'job.cleaner_late')]);}
      catch(error){if(/cleaner_overlap/.test(String((error as Error)?.message)))throw new DomainError('Новое время совпадает с другой вашей уборкой. Если не успеваете, откажитесь от одного задания.',409);throw error;}
      if(!r[0].meta.changes)throw new DomainError('Задание изменилось. Обновите карточку.',409);
      return {message:'Владелец предупреждён: вы начнёте к '+clockLabel(start)+'.'};
    }
    // «Выезжаю» и «Я на месте»: уборка без брони (заказ на дом, своя уборка владельца). Заказчик дома и ждёт:
    // он узнаёт об этом сразу и видит на карте. После гостей приезд отмечает «Я на месте» (at_door).
    if((body.action==='on_way'||body.action==='arrived')&&j.assigned_to===this.userId){
      const arrived=body.action==='arrived',t=now();
      if(j.booking_id)throw new DomainError('Для уборки после гостей отметьте «Я на месте» в задании.',409);
      if(j.status!=='assigned')throw new DomainError('Отметить приезд можно по назначенной уборке до её начала.',409);
      if(arrived?j.arrived_at:j.on_way_at||j.arrived_at)return {message:arrived?(homeOrderOf(j.description)?'Заказчик':'Владелец')+' уже знает, что вы на месте.':(homeOrderOf(j.description)?'Заказчик':'Владелец')+' уже знает, что вы выехали.'};
      if(t<Number(j.start)-(arrived?3600:3*3600))throw new DomainError(arrived?'Отметить «Я на месте» можно не раньше чем за час до уборки.':'Отметить выезд можно не раньше чем за 3 часа до уборки.',409);
      const r=await this.db.batch([
        this.query(arrived?"UPDATE cleaning_jobs SET arrived_at=? WHERE id=? AND assigned_to=? AND status='assigned' AND version=? AND arrived_at IS NULL":"UPDATE cleaning_jobs SET on_way_at=? WHERE id=? AND assigned_to=? AND status='assigned' AND version=? AND on_way_at IS NULL",t,jobId,this.userId,j.version),
        this.notify(j.owner_id,arrived?(homeOrderOf(j.description)?'Исполнитель на месте: «'+(j.title||'уборка')+'». Откройте дверь, и он начнёт уборку.':'Исполнитель на месте: «'+(j.title||'уборка')+'» и сейчас начнёт уборку. Если нужно открыть дверь, напишите ему в карточке уборки.'):'Исполнитель выехал на уборку «'+(j.title||'уборка')+'». Начало в '+clockLabel(Number(j.start))+'.',(arrived?'cleaner-arrived:':'cleaner-on-way:')+jobId+':'+j.version,'owner'),
        this.audit(jobId,arrived?'job.cleaner_arrived':'job.cleaner_on_way')]);
      if(!r[0].meta.changes)throw new DomainError('Задание изменилось. Обновите карточку.',409);
      return {message:arrived?(homeOrderOf(j.description)?'Заказчик':'Владелец')+' знает, что вы на месте. Начните уборку, когда вас впустят.':(homeOrderOf(j.description)?'Заказчик':'Владелец')+' знает, что вы выехали.'};
    }
    if(body.action==='start' && j.assigned_to===this.userId) {
      if(j.start>now()+3600) throw new DomainError('Начать работу можно не раньше чем за час до задания.');
      // A cleaning without a stay on a home the owner closed «на обслуживание» is the cleaning after the works (Q-123):
      // the home turns to «cleaning» with the start, instead of a dead end at the door.
      const opened=await this.query("UPDATE property_operations SET readiness='cleaning',version=version+1,updated_at=? WHERE property_id=? AND readiness='maintenance' AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND assigned_to=? AND status='assigned' AND version=? AND booking_id IS NULL)",now(),j.property_id,jobId,this.userId,j.version).run();
      const r=await this.db.batch([this.query("UPDATE cleaning_jobs SET status='in_progress',arrived_at=CASE WHEN booking_id IS NULL THEN COALESCE(arrived_at,?) ELSE arrived_at END WHERE id=? AND assigned_to=? AND status='assigned' AND version=?",now(),jobId,this.userId,j.version),this.query("UPDATE property_operations SET readiness='cleaning',version=version+1,updated_at=? WHERE property_id=? AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='in_progress')",now(),j.property_id,jobId),this.audit(jobId,'job.start_requested')]).catch(async error=>{
        if(opened.meta.changes)await this.query("UPDATE property_operations SET readiness='maintenance',version=version+1,updated_at=? WHERE property_id=? AND readiness='cleaning' AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND status IN ('in_progress','submitted'))",now(),j.property_id,j.property_id).run();
        throw error;
      });
      if(!r[0].meta.changes) throw new DomainError('Статус задания изменился.',409);return {message:'Начало работы отмечено.'};
    }
    if(body.action==='submit' && j.assigned_to===this.userId) {
      await requireEvidence(this,jobId);
      const checklist=Array.isArray(body.checklist)?body.checklist:[];
      // A home cleaning has its own list by its kind (lib/home-cleaning.ts homeChecklist), never shorter than the usual four.
      if(checklist.length<4||checklist.length>12||checklist.some((v:any)=>v!==true)) throw new DomainError('Подтвердите все пункты чек-листа.');
      // The app sends the names of the points it showed (a home cleaning has its own list, a home after guests the room list): they are kept as they were
      // confirmed, so the customer reads exactly what the performer ticked. The site's four ticks stay four ticks.
      const named=Array.isArray(body.items)?body.items.map(String):null;
      if(named&&(named.length!==checklist.length||!reportNamesFit(j.description,named)))throw new DomainError('Чек-лист изменился. Откройте отчёт заново.',409);
      const kept=named||checklist;
      let report=required(body.report,'Отчёт о работе',1500);
      // Q-1000: a report without the cleaner's own words after a reported problem does not say «замечаний нет»: the customer
      // reads the problem on the acceptance, before the swipe «принять работу».
      if(report===REPORT_NO_REMARKS){const told=await this.one("SELECT description FROM administrator_issues WHERE entity_kind='job' AND entity_id=? AND opened_by=? ORDER BY created_at DESC LIMIT 1",jobId,this.userId);if(told?.description)report=reportWithProblem(String(told.description));}
      if(j.status!=='in_progress')throw new DomainError('Сначала отметьте начало работы.',409);
      const r=await this.db.batch([this.query("UPDATE cleaning_jobs SET status='submitted',checklist=?,report=? WHERE id=? AND assigned_to=? AND status='in_progress' AND version=?",JSON.stringify(kept),report,jobId,this.userId,j.version),this.query("UPDATE property_operations SET readiness='inspection',version=version+1,updated_at=? WHERE property_id=? AND readiness='cleaning' AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='submitted')",now(),j.property_id,jobId),this.notify(j.owner_id,'Уборка отправлена на проверку. Прочитайте отчёт и примите работу.','submitted:'+jobId+':'+j.version,'owner'),this.audit(jobId,'job.submitted')]);
      if(!r[0].meta.changes) throw new DomainError('Статус задания изменился.',409);
      return {message:!homeOrderOf(j.description)?'Отчёт отправлен владельцу на проверку.':'Отчёт отправлен заказчику на проверку.'};
    }
    if(body.action==='revise'&&j.owner_id===this.userId){
      const reason=required(body.reason,'Что нужно доработать',1000);
      // A report sent in time and returned after the window is not late (Q-180): the rework gets its own hour, up to the
      // next confirmed arrival, and the overdue steps start over.
      const t=now(),next=await this.one("SELECT start FROM bookings WHERE property_id=? AND status='confirmed' AND start>? AND (? IS NULL OR id<>?) ORDER BY start LIMIT 1",j.property_id,Number(j.end),j.booking_id,j.booking_id);
      // …and not into the cleaner's next cleaning (cleaner_assignment_guard).
      const busy=j.assigned_to?await this.one("SELECT MIN(start) start FROM cleaning_jobs WHERE assigned_to=? AND id<>? AND status IN ('assigned','in_progress','submitted') AND start>=?",j.assigned_to,jobId,Number(j.end)):null;
      const end=Math.max(Number(j.end),Math.min(t+3600,next?Number(next.start):Infinity,busy?.start?Number(busy.start):Infinity));
      const r=await this.query("UPDATE cleaning_jobs SET status='in_progress',end=?,overdue_step=0 WHERE id=? AND status='submitted' AND version=?",end,jobId,j.version).run();
      if(!r.meta.changes)throw new DomainError('Отчёт уже рассмотрен. Обновите карточку.',409);
      const until=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(end*1000));
      const fresh=await this.one('SELECT version FROM cleaning_jobs WHERE id=?',jobId);
      await this.db.batch([this.query("UPDATE property_operations SET readiness='cleaning',version=version+1,updated_at=? WHERE property_id=? AND active_booking_id IS NULL AND readiness='inspection' AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='in_progress' AND version=?)",now(),j.property_id,jobId,fresh?.version??j.version+1),this.notify(j.assigned_to,'Доработайте уборку до '+until+': '+reason,'revision:'+jobId+':'+j.version,'cleaner'),this.audit(jobId,'job.revision_requested:'+reason)]);
      return {message:'Отчёт возвращён на доработку до '+until+'. Жильё не отмечено готовым.'};
    }
    if(body.action==='approve' && j.owner_id===this.userId) {
      await requireEvidence(this,jobId);
      // The owner pays the performer directly; the service only shows where to transfer and keeps both marks.
      const tenge=(n:number)=>n.toLocaleString('ru-RU').replace(/\u00a0|\u202f/g,' ')+' ₸',payTo=j.assigned_to?await payoutOf(this.db,j.assigned_to):null;
      const approveGate=this.execution?" AND EXISTS(SELECT 1 FROM property_policies WHERE property_id=cleaning_jobs.property_id AND version=? AND auto_assign=1 AND auto_confirm=1 AND (mandate_until=0 OR mandate_until>?))":'';
      const r=await this.db.batch([this.query("UPDATE cleaning_jobs SET status='completed' WHERE id=? AND status='submitted' AND version=?"+approveGate,jobId,j.version,...(this.execution?[this.execution.policyVersion,now()]:[])),this.query("UPDATE property_operations SET readiness='ready',version=version+1,updated_at=? WHERE property_id=? AND readiness='inspection' AND active_booking_id IS NULL AND EXISTS(SELECT 1 FROM cleaning_jobs WHERE id=? AND status='completed') AND NOT EXISTS(SELECT 1 FROM cleaning_jobs WHERE property_id=? AND (status IN ('in_progress','submitted') OR (status IN ('open','assigned') AND start<=?)))",now(),j.property_id,jobId,j.property_id,now()),this.notify(j.assigned_to,(this.execution?'ИИ-администратор принял уборку по фотоотчёту.':(this.silentAccept?'ИИ-администратор принял вашу уборку: '+(!homeOrderOf(j.description)?'владелец':'заказчик')+' сутки не отвечал на отчёт.':!homeOrderOf(j.description)?'Владелец принял уборку.':'Заказчик принял уборку.'))+(j.fee>0&&this.silentAccept?' '+(!homeOrderOf(j.description)?'Владелец':'Заказчик')+' должен перевести вам '+tenge(j.fee)+' напрямую, я напомню ему.'+(payTo?'':' Укажите номер Kaspi — кнопка «Указать» на главной.'):'')+(j.fee>0&&!this.silentAccept?(!homeOrderOf(j.description)?' Владелец переведёт вам '+tenge(j.fee)+' напрямую и отметит оплату.':' Заказчик переведёт вам '+tenge(j.fee)+' напрямую и отметит оплату.')+(payTo?'':' Укажите номер Kaspi — кнопка «Указать» на главной.'):''),'approved:'+jobId,'cleaner'),this.audit(jobId,'job.completed')]);
      if(!r[0].meta.changes) throw new DomainError('Нет отчёта для приёмки.',409);
      if((await this.one('SELECT readiness FROM property_operations WHERE property_id=?',j.property_id))?.readiness==='ready'){await afterReady(this.db,j.property_id);await this.arrivalsAfterReady(j.property_id);}
      const advice=await this.priceAdviceAfterReady(j.property_id);
      return {message:'Работа принята.'+(j.fee>0&&j.assigned_to&&j.assigned_to!==j.owner_id?' Переведите исполнителю '+tenge(j.fee)+' напрямую'+(payTo?' на Kaspi '+payoutPhoneText(payTo.phone)+' ('+payTo.recipient+')':'')+' и отметьте «Оплатил уборку».':'')+(advice?' ИИ-администратор посмотрел спрос и предлагает новую цену, решение за вами.':''),priceSuggestion:advice};
    }
    if(body.action==='cancel'&&j.owner_id===this.userId){
      // A home order has terms the customer read before confirming (lib/home-cleaning.ts homeCancel): free until two
      // hours before the start or while nobody took it, later the performer is owed a part of the sum.
      const home=j.booking_id===null&&!!homeOrderOf(j.description),t=now(),terms=home?homeCancel(j,t):{fee:0};
      const reason=home?String(body.reason||'').trim().slice(0,1000)||'Заказчик отменил заказ':required(body.reason,'Причина отмены',1000);
      if(home&&body.expectedFee!==undefined&&Number(body.expectedFee)!==terms.fee)throw new DomainError(terms.fee?'Бесплатный срок отмены уже прошёл: исполнителю положено '+tenge(terms.fee)+'. Подтвердите отмену ещё раз.':'Условия отмены изменились. Обновите карточку.',409);
      // Started work is never cancelled (audit of 2026-11-22: the performer lost the report and the pay). The owner
      // closes it as done, gives it to another performer (the started part is then settled in an issue), or extends it.
      if(j.status==='in_progress')throw new DomainError('Уборка уже начата, отменить её нельзя. Если работа сделана, закройте уборку как выполненную; если исполнитель не справляется, передайте её другому, тогда оплату сделанной части обсудите в обращении.',409);
      const r=await this.query("UPDATE cleaning_jobs SET status='cancelled',cancel_fee=?,cancelled_at=? WHERE id=? AND status IN ('open','assigned')"+(home?' AND version=?':''),terms.fee,t,jobId,...(home?[j.version]:[])).run();
      if(!r.meta.changes)throw new DomainError(home&&['open','assigned'].includes(j.status)?'Заказ изменился. Обновите карточку.':'Начатую работу нельзя отменить этим действием.',409);
      const said=home?'Заказчик отменил уборку «'+(j.title||'дом')+'». '+(terms.fee?'Отмена позже бесплатного срока: вам положено '+tenge(terms.fee)+' за отложенное время.':'Отмена в бесплатный срок.'):'Владелец отменил уборку «'+(j.title||'жильё')+'». Причина: '+reason;
      await this.db.batch([this.audit(jobId,'job.cancelled:'+reason),...(j.assigned_to?[this.notify(j.assigned_to,said,'cancelled:'+jobId,'cleaner')]:[])]);
      // The cleaning after a stay that has not ended: nobody will clean after this guest, the owner hears it plainly.
      const afterStay=!home&&!!j.booking_id&&!!(await this.one("SELECT 1 FROM bookings b LEFT JOIN booking_terms t ON t.booking_id=b.id WHERE b.id=? AND b.status='confirmed' AND t.actual_checkout IS NULL",j.booking_id));
      return {message:home?(terms.fee?'Заказ отменён. Исполнителю положено '+tenge(terms.fee)+': переведите и отметьте оплату в карточке.':'Заказ отменён бесплатно.'):afterStay?'Уборка отменена: после выезда гостя убирать будет некому. Уберите сами или своим персоналом и нажмите «Жильё готово», иначе следующего гостя не заселить.':'Задание отменено. Готовность жилья нужно проверить отдельно.',cancelFee:terms.fee};
    }
    // After the work is accepted the customer rates the performer once: the average is shown to the next customers.
    if(body.action==='rate'&&j.owner_id===this.userId){
      const rating=number(body.rating,'Оценка',1,5),note=String(body.note??'').trim();
      if(note.length>1000)throw new DomainError('Сократите отзыв до 1000 знаков.');
      if(j.status!=='completed'||!j.assigned_to||j.assigned_to===j.owner_id)throw new DomainError('Оценить исполнителя можно после приёмки работы.',409);
      const r=await this.query("UPDATE cleaning_jobs SET rating=?,rating_note=?,rated_at=? WHERE id=? AND status='completed' AND rating IS NULL",rating,note,now(),jobId).run();
      if(!r.meta.changes)throw new DomainError('Вы уже оценили эту уборку.',409);
      await this.db.batch([this.notify(j.assigned_to,(homeOrderOf(j.description)?'Заказчик':'Владелец')+' оценил уборку «'+(j.title||'жильё')+'»: '+'★'.repeat(rating)+'☆'.repeat(5-rating)+(note?' «'+note+'»':''),'rated:'+jobId,'cleaner'),this.audit(jobId,'job.rated:'+rating)]);
      return {message:'Спасибо за оценку! Её увидят другие владельцы.'};
    }
    // Damage found at the acceptance or within two days after it: the photos are already saved (operations/evidence,
    // phase damage), the complaint opens an issue both the performer and the AI administrator see.
    if(body.action==='damage'&&j.owner_id===this.userId){
      const text=required(body.text,'Что повреждено',1500);
      if(!j.assigned_to||j.assigned_to===j.owner_id||!['submitted','completed'].includes(j.status))throw new DomainError('Сообщить об ущербе можно после отчёта исполнителя.',409);
      if(j.status==='completed'&&j.completed_at&&j.completed_at<now()-HOME_DAMAGE_WINDOW)throw new DomainError('Срок прошёл: об ущербе можно сообщить в течение двух суток после приёмки.',409);
      const photos=Number((await this.one("SELECT COUNT(*) n FROM job_evidence WHERE job_id=? AND user_id=? AND phase='damage'",jobId,this.userId))?.n||0);
      if(!photos)throw new DomainError('Добавьте хотя бы одно фото повреждения.');
      const issue='Ущерб при уборке: '+text+' (фото: '+photos+')';
      const receipt=await this.operationReceipt('job_issue',body,[jobId,issue]);if(receipt.previous)return receipt.previous;
      const issueWrite=await this.issueWrite(j,'job',issue),result={message:'Жалоба отправлена исполнителю. ИИ-администратор следит за ответом и подключит администратора сервиса, если вы не договоритесь.'};
      await this.db.batch([issueWrite.statement,this.notify(j.assigned_to,(homeOrderOf(j.description)?'Заказчик':'Владелец')+' сообщил об ущербе при уборке «'+(j.title||'жильё')+'»: '+text+'. Фото в карточке задания.','damage-claimed:'+jobId+':'+id(),'cleaner'),this.audit(jobId,'job.damage_claimed'),this.query('INSERT INTO operation_receipts VALUES (?,?,?,?,?,?)',this.userId,'job_issue',receipt.key,receipt.digest,JSON.stringify(result),now())]);
      return result;
    }
    if(body.action==='repost'&&j.owner_id===this.userId||j.status==='open'&&body.action==='close'&&j.owner_id===this.userId)return this.unclaimedAction(j,body);
    if(['extend','release','close'].includes(body.action)&&(j.owner_id===this.userId||j.assigned_to===this.userId&&body.action!=='close'))return this.overdueAction(j,body);
    if(body.action==='issue' && (j.owner_id===this.userId||j.assigned_to===this.userId)) {
      const issue=required(body.issue,'Описание',1500);
      const receipt=await this.operationReceipt('job_issue',body,[jobId,issue]);if(receipt.previous)return receipt.previous;
      // Q-321: the other side reads which home it is about (an owner has several) and the sender hears who got it.
      // Q-699: an answer to the other side's open appeal is said as an answer, not as a new problem.
      const issueWrite=await this.issueWrite(j,'job',issue),mine=j.owner_id===this.userId,result={message:issueWrite.reply?(mine?'Ответ отправлен исполнителю и администратору сервиса.':'Ответ отправлен владельцу и администратору сервиса.'):issueWrite.added?'Дополнение записано в открытое обращение. ИИ-администратор проследит за ответом.':'Сообщение отправлено. ИИ-администратор проследит за ответом.'};
      const told=issueWrite.reply?(mine?(homeOrderOf(j.description)?'Заказчик':'Владелец')+' ответил по уборке «'+(j.title||'жильё')+'»: ':'Исполнитель ответил на вашу жалобу по «'+(j.title||'жильё')+'»: '):'Проблема по уборке «'+(j.title||'жильё')+'»: ';
      await this.db.batch([issueWrite.statement,this.notify(mine?j.assigned_to:j.owner_id,told+issue,'issue:'+jobId+':'+id(),j.owner_id===this.userId?'cleaner':'owner'),this.audit(jobId,'job.issue'),this.query('INSERT INTO operation_receipts VALUES (?,?,?,?,?,?)',this.userId,'job_issue',receipt.key,receipt.digest,JSON.stringify(result),now())]);
      return result;
    }
    throw new DomainError('Нет доступа к этому действию.',403);
  }
  async chat(body:Row,config:AIConfig={},toolExecutor?:AIToolExecutor) {
    const text=required(body.text,'Сообщение',2000), role=await this.authorizeWorkspace(body.role,'chat');
    const reply=assistantReply(text,role,!!await this.profile()), ts=Date.now();
    const permission=await aiDataPermission(this);
    let search:Record<string,any>|undefined;
    const previous=role==='guest'?await previousAdministratorSearch(this):null;
    const current=body.searchFilters&&typeof body.searchFilters==='object'?body.searchFilters:{};
    const readSearch=async()=>{
      const inherited=previous&&!isPropertySearch(text)?{...previous.filters}:null;
      if(inherited?.start&&Date.parse(inherited.start+(inherited.start.length===16?'+05:00':''))<=Date.now()){delete inherited.start;delete inherited.end;}
      return administratorSearch(this,text,inherited||current,{syntheticPreview:config.TEST_DATA_ONLY==='1'});
    };
    let mode='scenario',errorCode:string|undefined,commands:Row[]=[],fromAccount=false,screen:string|undefined;
    if(role==='guest'&&(isPropertySearch(text)||previous&&isSearchRefinement(text))){
      const found=await readSearch();
      reply.text=found.text;reply.action='properties';search=found.result;
    }else if(role==='guest'&&keysQuestion(text)){
      // «Где взять ключи?»: from the guest's nearest request or booking and its way of check-in, at once (lib/stay-path.ts).
      const at=now(),b=await this.one("SELECT p.title,b.start,b.status,(SELECT details FROM property_details WHERE property_id=b.property_id) details FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.guest_id=? AND b.status IN ('requested','confirmed') AND b.end>? AND NOT EXISTS(SELECT 1 FROM booking_terms bt WHERE bt.booking_id=b.id AND bt.actual_checkout IS NOT NULL) ORDER BY b.start LIMIT 1",this.userId,at);
      let method:unknown='';try{method=JSON.parse(String(b?.details||'{}')).checkinMethod;}catch{/* No details: the general words. */}
      reply.text=keysAnswer(b,method,start=>nowCardWhen(start,at));fromAccount=true;if(b)screen='bookings';
    }else if(accountHelp(text,role)){
      // Q-882: deletion, password, language, role, notices: a rule answers with the screen, the AI is not needed.
      const help=accountHelp(text,role)!;reply.text=help.text;screen=help.screen;
    }else if(processReadIntent(text,role)){
      // Answered from the person's own bookings and cleaning jobs: no model is needed and none is asked.
      reply.text=(await readAdministratorProcesses(this,role,text)).text;reply.action=role==='cleaner'?'jobs':'bookings';fromAccount=true;
    }else if(permission.allowed&&config.OPENAI_API_KEY&&config.OPENAI_MODEL){
      const history=(await this.all('SELECT sender,body FROM (SELECT sender,body,created_at FROM messages WHERE user_id=? AND scope=? ORDER BY created_at DESC LIMIT 8) ORDER BY created_at',this.userId,role)).map(m=>({...m,body:splitScreen(m.body).body}));
      const context=assistantContext(await this.roleState(role),role);
      const budget=createAIBudgetLifecycle(this.db,this.userId,config);
      const generated=await generateAnswer(config,text,role,history as {sender:string;body:string}[],reply.text,context,toolExecutor,{...budget,beforeRequest:async body=>{if(!(await aiDataPermission(this)).allowed)throw new DomainError('Передача данных отозвана. Поиск и формы доступны.');await budget.beforeRequest(body);}},role==='guest'&&mayNeedCatalog(text)?readSearch:undefined,()=>readAdministratorProcesses(this,role),await languageOf(this.db,this.userId));
      reply.text=generated.text;
      mode=generated.mode;errorCode=generated.errorCode;commands=generated.commands||[];screen=generated.screen;
      if(generated.search){search=generated.search;reply.action='properties';}
    }
    const answerId=id();
    await this.db.batch([
      this.query('INSERT INTO messages VALUES (?,?,?,?,?,?)',id(),this.userId,role,'user',text,ts),
      this.query('INSERT INTO messages VALUES (?,?,?,?,?,?)',answerId,this.userId,role,'assistant',withScreen(reply.text,screen||null),ts+1),
      ...(search?[this.query('INSERT INTO administrator_search_results VALUES (?,?)',answerId,JSON.stringify(search))]:[])
    ]);
    return {...reply,mode,commands,...(screen?{screen}:{}),permissionRequired:!permission.allowed,...(fromAccount?{fromAccount}:{}),...(search?{search}:{}),...(errorCode?{errorCode}:{})};
  }
  async demo() {
    const existing=await this.one('SELECT id FROM properties WHERE demo_owner=? LIMIT 1',this.userId);
    if(existing) return {message:'Учебные данные уже добавлены. Они видны только вам.'};
    const p1=id(),p2=id(),job=id(), t=now(), tomorrow=Math.ceil((t+86400)/3600)*3600;
    const statements=[
      this.query('INSERT OR IGNORE INTO profiles(id,name,contact,city,roles,districts,experience,availability,created_at) VALUES (?,?,?,?,?,?,?,?,?)',this.userId,'Тестовый пользователь','Тестовый контакт','Павлодар',JSON.stringify(roles),'Центр, Набережная','Учебная анкета','По согласованию',t),
      this.query('INSERT INTO properties(id,owner_id,demo_owner,title,city,district,address,description,price,rooms,capacity,cleaning_minutes,published,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',p1,this.userId,this.userId,'Светлая квартира у набережной','Павлодар','Набережная','Учебный адрес, квартира 12','Демонстрационный объект. Одна спальня, кухня, Wi-Fi. Без курения. Реальное заселение невозможно.',18500,2,4,90,1,t),
      this.query('INSERT INTO properties(id,owner_id,demo_owner,title,city,district,address,description,price,rooms,capacity,cleaning_minutes,published,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',p2,this.userId,this.userId,'Уютная студия в центре','Павлодар','Центр','Учебный адрес, квартира 24','Демонстрационный объект. Студия для двоих с рабочим местом. Реальное заселение невозможно.',14000,1,2,60,1,t+1),
      this.query('INSERT INTO cleaning_jobs(id,property_id,owner_id,booking_id,start,end,fee,description,status,assigned_to,checklist,report,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',job,p1,this.userId,null,tomorrow,tomorrow+5400,4500,'Учебное задание: уборка после выезда, смена белья. Средства на объекте.','open',null,'[]','',t),
      this.audit(p1,'demo.created')
    ];
    statements.push(this.query('INSERT INTO property_operations(property_id,updated_at) VALUES (?,?),(?,?)',p1,t,p2,t));
    await this.db.batch(statements);
    return {message:'Добавлены учебные объекты и уборка. Данные изолированы от других пользователей.'};
  }
  async maintenance() {
    await this.query("UPDATE bookings SET status='expired' WHERE status='requested' AND expires_at<=?",now()).run();
    const overdue=await this.all("SELECT id,owner_id,assigned_to FROM cleaning_jobs WHERE status IN ('open','assigned','in_progress') AND end<?",now());
    if(overdue.length) await this.db.batch(overdue.map(j=>this.notify(j.owner_id,'Срок уборки истёк. Проверьте выполнение и при необходимости найдите замену.','overdue:'+j.id,'owner')));
    return {message:'Сроки проверены.', overdue:overdue.length};
  }
}
