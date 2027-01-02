import {t as tr} from './i18n';
// «Формы под каждый тип» (thread of 2026-11-28): adding a place starts with its kind, then shows a form of that kind
// only. What each kind adds on top of the common listing — the room types of a hotel, the halls of a banquet hall, the
// fields or tables alike of a sport place, the boxes and services of a car place, the hours of every place taken by
// the hour — is filled right in the form, not later in the editor. The screen is mobile/src/PropertyQuick.tsx.
import {isAuto,isBanquet,isHourlyVenue,isVenue,kindCategory,roomKinds,unitKinds} from './listings';
import {SERVICE_STARTERS,type VenueService} from './venue-services';
import {venueHours,hhmm} from './venue-hours';
import {draftListingBody,draftTitle,type ListingDraft} from './listing-draft';
import {HOME_FEE_STEP,HOME_MIN_FEE,homePrice} from './home-cleaning';
type Row=Record<string,any>;

/** The forms: a home, a place sold by the room, a bath, a hall, a place taken by the hour, a car place. */
export type FormKind='stay'|'rooms'|'bath'|'hall'|'hourly'|'auto';
export function formKind(type?:string):FormKind{
 if(roomKinds.includes(type||''))return 'rooms';
 const c=kindCategory(type);
 return c==='bath'?'bath':c==='banquet'?'hall':c==='auto'?'auto':c==='leisure'||c==='sport'?'hourly':'stay';
}

export type RoomType={name:string;count:number;capacity:number;price:number};
export type Hall={name:string;capacity:number};
export type Hours={open:string;close:string;sessions:{label:string;from:string;to:string}[]};
/** What a kind adds to the common listing. */
export type FormExtras={type:string;roomTypes:RoomType[];halls:Hall[];units:number;services:VenueService[];bookedBays:number;selfService:boolean;hours:Hours|null;menu:string};
export const MAX_ROOM_TYPES=10,MAX_HALLS=12,MAX_UNITS=200;

/** The start of a kind's form, from what the story told: one room type, one hall, the usual services and hours.
 * The same kind keeps what the owner already filled; another kind starts its own form. */
export function startExtras(d:ListingDraft,prev?:FormExtras|null,text=''):FormExtras{
 if(prev&&prev.type===d.type)return prev;
 const told=unitsFromText(text,d.type);
 const h=venueHours(d.type,undefined);
 return {type:d.type,
  roomTypes:(d.type!=='hostel'&&roomTypesFromText(text,d.type,d))||[{name:d.type==='hostel'?tr('Место в общем номере'):tr('Стандарт'),count:Math.max(1,told),capacity:d.type==='hostel'?1:Math.max(1,d.capacity),price:d.price}],
  // A hall the story gave no size starts at fifty, like «+ Добавить зал» (Q-839), not at the two guests of a flat.
  halls:[{name:tr('Основной зал'),capacity:!d.known.includes('capacity')&&d.capacity<20?50:Math.max(1,d.capacity)}],
  units:Math.max(1,told),services:SERVICE_STARTERS[d.type]||[],bookedBays:1,selfService:false,
  hours:h?{open:hhmm(h.open),close:hhmm(h.close),sessions:h.sessions.map(s=>({label:s.label,from:hhmm(s.from),to:hhmm(s.to)}))}:null,
  menu:''};
}

// «4 стандартных двухместных номера по 9000 и 2 люкса по 16000» (owner audit 2026-12-19, Q-521): each «N … номер/люкс
// … по ЦЕНА» of the story is a room type of its own, with its count, places and price. The form used to keep one
// «Стандарт» with the last price of the story, and the owner published the standard at the price of the suite.
const ROOM_WORD='(номер|люкс|полулюкс|домик|коттедж|апартамент)[а-яё]*';
const PLACES:[RegExp,number][]=[[/одноместн/u,1],[/двухместн|двуxместн/u,2],[/тр[её]хместн/u,3],[/четыр[её]хместн/u,4],[/семейн/u,4]];
const ADJ:[RegExp,string][]=[[/стандарт/u,'Стандарт'],[/эконом/u,'Эконом'],[/комфорт/u,'Комфорт'],[/семейн/u,'Семейный'],[/бизнес/u,'Бизнес'],[/делюкс/u,'Делюкс']];
const cap=(s:string)=>s.charAt(0).toLocaleUpperCase('ru')+s.slice(1);
export function roomTypesFromText(text:string,type:string,d:{capacity:number;price:number}):RoomType[]|null{
 if(!roomKinds.includes(type))return null;
 const src=text.toLocaleLowerCase('ru').replace(/(\d)\s(?=\d{3}\b)/gu,'$1');
 const re=new RegExp('(?<![\\d.,])(\\d{1,3})\\s+((?:(?!(?:за|по|на|в)\\s)[а-яё-]+\\s+){0,3}?)'+ROOM_WORD+'(?:[\\s,]+(?:по|за)\\s*(\\d{1,7})\\s*(тыс)?)?','gu');
 const out:RoomType[]=[];
 for(const m of src.matchAll(re)){
  const count=Math.min(MAX_UNITS,Number(m[1])),words=m[2]||'',kind=m[3];
  if(!(count>=1))continue;
  const told=m[4]?Number(m[4])*(m[5]?1000:1):0,price=told>=100?told:0;
  const places=PLACES.find(([r])=>r.test(words))?.[1]||Math.max(1,d.capacity);
  const adj=ADJ.find(([r])=>r.test(words))?.[1];
  const name=kind==='номер'||kind==='апартамент'?(adj?tr(adj):''):tr(cap(kind));
  out.push({name,count,capacity:places,price});
 }
 if(!out.length||(out.length===1&&!out[0].price))return null;
 const seen=new Set<string>();
 return out.slice(0,MAX_ROOM_TYPES).map((r,i)=>{let name=r.name||(i===0?tr('Стандарт'):tr('Номер')+' '+(i+1));if(seen.has(name))name+=' '+(i+1);seen.add(name);return {...r,name,price:r.price||d.price};});
}

/** «4 бокса», «2 поля», «12 номеров» in the owner's story: how many alike the place has. */
export function unitsFromText(text:string,type:string):number{
 const word:Record<string,string>={field:'пол',court:'корт',billiard:'стол',gameclub:'(?:мест|компьютер|пк)',karaoke_room:'кабин',hotel:'номер',hostel:'(?:мест|кроват|коек|койк)',aparthotel:'(?:номер|апартамент)',resort:'(?:номер|домик|коттедж)'};
 const w=word[type]||(isAuto(type)?'(?:бокс|пост)':'');if(!w)return 0;
 const m=text.toLocaleLowerCase('ru').match(new RegExp('(?<![\\d.,])(\\d{1,3})\\s*(?:(?!(?:за|по|на|в)\\s)[а-яё-]+\\s+){0,3}?'+w,'u'));
 return m?Math.max(0,Math.min(MAX_UNITS,Number(m[1]))):0;
}

/** What still has to be filled, in the order of the form: step 1 is the kind's form, step 2 the address. */
/** Q-609: a story rarely names the price of the cleaning after a guest. With the service's executor chosen, the field is
 * filled from the service's own grid by rooms (lib/home-cleaning.ts) and left unconfirmed: the form marks it «Проверьте». */
export function withCleaningGuess(d:ListingDraft):ListingDraft{
 // Until the owner confirms it, the guess follows the rooms (a type picked first starts with one room).
 if(d.ownStaff||d.known.includes('cleaningFee'))return d;
 const fee=isVenue(d.type)?venueCleaningFee(venueCleaningMinutes(d)):homePrice({rooms:d.rooms||1});
 return fee===d.cleaningFee?d:{...d,cleaningFee:fee};
}
/** Q-628: a bath, a hall or another place is cleaned in minutes, not by rooms: our executor's half an hour by default
 * (lib/listing-draft.ts venueCleaning). The grid's one room is an hour and a half of work, so the price follows the minutes. */
export const venueCleaningMinutes=(d:ListingDraft)=>d.known.includes('cleaningMinutes')&&d.cleaningMinutes>0?d.cleaningMinutes:30;
export const venueCleaningFee=(minutes:number)=>Math.max(HOME_MIN_FEE,Math.round(homePrice({rooms:1})*minutes/90/HOME_FEE_STEP)*HOME_FEE_STEP);
export const cleaningGuessed=(d:ListingDraft)=>!d.ownStaff&&d.cleaningFee>=100&&!d.known.includes('cleaningFee');
export function missingFields(d:ListingDraft,x:FormExtras):{step:1|2;label:string}[]{
 const out:{step:1|2;label:string}[]=[],form=formKind(d.type);
 if(form==='rooms'){
  if(x.roomTypes.some(r=>!r.name.trim()))out.push({step:1,label:tr('Название номера')});
  if(x.roomTypes.some(r=>!(r.price>=100)))out.push({step:1,label:tr('Цена номера')});
 }else if(form==='hall'){
  if(x.halls.some(h=>!h.name.trim()))out.push({step:1,label:tr('Название зала')});
  if(x.halls.some(h=>!(h.capacity>=1)))out.push({step:1,label:tr('Вмещает гостей')});
  if(!(d.price>=100))out.push({step:1,label:tr('Цена на гостя')});
 }else if(form==='auto'){
  if(!x.services.length||x.services.some(s=>!s.name.trim()||!(s.price>=100)))out.push({step:1,label:tr('Услуги и цены')});
 }else if(isHourlyVenue(d.type)){if(!(d.hourlyPrice>=100))out.push({step:1,label:tr('Цена за час')});}
 else if(!(d.price>=100))out.push({step:1,label:tr('Цена за сутки')});
 if(!d.ownStaff&&!(d.cleaningFee>=100))out.push({step:1,label:tr('Цена уборки')});
 if(!String(d.address||'').trim())out.push({step:2,label:tr('Адрес')});
 if(!String(d.district||'').trim())out.push({step:2,label:tr('Район')});
 return out;
}

/** One card to save and what follows it: how many alike it stands for. */
// What the owner reads after «Опубликовать». «Гости уже видят его на карте» is true only when every card got its pin:
// when the address was not found or the map did not answer, guests find the place in the list, not on the map, and
// the owner is told to set the pin.
export function publishedLine(type:string,pinned:boolean):string{
 const sort=isBanquet(type)?0:isVenue(type)?1:2;
 if(pinned)return tr(['Зал опубликован, гости уже видят его на карте.','Объект опубликован, гости уже видят его на карте.','Жильё опубликовано, гости уже видят его на карте.'][sort]);
 return tr(['Зал опубликован, гости видят его в списке.','Объект опубликован, гости видят его в списке.','Жильё опубликовано, гости видят его в списке.'][sort])+' '+tr('На карте появится, когда поставите метку: адрес найти не удалось.');
}
export type CardPlan={body:Row;units:number};
/** The cards the form saves: a hotel one per room type, every other kind one; a hall's further halls come after. */
export function formPlan(d:ListingDraft,x:FormExtras,photos:string[],published:boolean):{cards:CardPlan[];halls:{name:string;body:Row}[];venueTitle:string}{
 const form=formKind(d.type),title=draftTitle(d);
 const withExtras=(body:Row):Row=>{
  const details={...body.details},rental={...body.rental};
  // A car place is found by the hour (lib/service.ts publicSearch): without an hourly price of its own, the hour of its
  // cheapest service is the price (Codex, PR #301).
  if(isAuto(d.type)&&!(Number(rental.hourlyPrice)>=100)&&x.services.length)rental.hourlyPrice=Math.max(100,Math.min(...x.services.map(s=>Math.round(s.price*60/Math.max(15,s.minutes)))));
  if(isAuto(d.type)){details.services=x.services.map(s=>({...s,name:s.name.trim()}));if(x.selfService)details.selfService=true;else details.bookedBays=Math.max(0,Math.min(x.units,x.bookedBays));}
  if(isBanquet(d.type)&&x.menu.trim())details.menu=x.menu.trim().slice(0,1500);
  if(isVenue(d.type)&&x.hours)rental.venueHours=x.hours;
  return {...body,details,rental};
 };
 if(form==='rooms')return {cards:x.roomTypes.map(r=>{const named=x.roomTypes.length>1||r.name.trim()!==tr('Стандарт');
  return {body:withExtras(draftListingBody({...d,title:named?title+' · '+r.name.trim():d.title,capacity:r.capacity,beds:Math.max(r.capacity,1),price:r.price,rooms:1},photos,published)),units:Math.max(1,Math.min(MAX_UNITS,r.count))};}),halls:[],venueTitle:''};
 if(form==='hall'){const [first,...rest]=x.halls,hall=(h:Hall,name:string)=>withExtras(draftListingBody({...d,title:name,capacity:h.capacity,beds:Math.max(d.beds,h.capacity)},photos,published));
  return {cards:[{body:hall(first,rest.length?title+' · '+first.name.trim():d.title),units:1}],halls:rest.map(h=>({name:h.name.trim(),body:hall(h,h.name.trim())})),venueTitle:title};}
 return {cards:[{body:withExtras(draftListingBody(d,photos,published)),units:unitKinds.includes(d.type)?Math.max(1,Math.min(MAX_UNITS,x.units)):1}],halls:[],venueTitle:''};
}
