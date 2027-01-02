import {forms,t} from '../../lib/i18n';
// Adding a place in the app (thread «Сделать формы под каждый тип жилья», 2026-11-28): first the kind, then a form of
// that kind only, then the address, the photos and publishing. Three steps:
//  1. «Что вы сдаёте?» — the owner tells about the place in his own words; the AI shows at once which kind it read
//     (the rules while he types, the model on «Далее»), or he picks the kind from the list.
//  2. The form of the kind (TypeForm): only its own fields, filled from the story; room types, halls, services, boxes
//     and hours right here, not later in the editor.
//  3. «Где и как выглядит» — the address, the photos, the class, the title and text, who answers the guests.
// Same reading as on the site: lib/listing-draft.ts; what the kinds add: lib/listing-forms.ts.
import {homeAskFromText,type HomeAsk} from '../../lib/home-ask';
import React,{useEffect,useMemo,useState} from 'react';
import {Platform,ScrollView,View,Text,TextInput,Pressable,StyleSheet,useWindowDimensions} from 'react-native';
import {Thinking} from './Thinking';
import {AddressField} from './AddressSuggest';
import {request} from './api';
import {houseNumber,splitAddress} from '../../lib/address-text';
import {C,type} from './styles';
import {AiMark} from './AiMark';
import {T} from './tokens';
import {Photo} from './ListingMedia';
import {PhotoGrid} from './PhotoGrid';
import {photoSlots} from './PropertyEdit';
import {KindIcon} from './KindIcon';
import {defaultOwnStaff,isBanquet,isBath,isHourlyVenue,isVenue,kindCategory,propertyTypes,roomKinds} from '../../lib/listings';
import {KindPicker} from './KindPicker';
import {TitleField} from './TitleField';
import {StayClassPicker} from './StayClassPicker';
import {TypeForm} from './TypeForm';
import {classLabel,hasClass,suggestClass,type ClassGuess} from '../../lib/stay-class';
import {RightDocs} from './RightDocs';
import {needsReview,reviewRequest} from '../../lib/listing-edit';
import {DRAFT_EXAMPLE,DRAFT_EXAMPLE_BATH,draftDescription,draftRules,draftTitle,emptyDraft,HALL_BREAK,mergeModelDraft,readListingText,type ListingDraft} from '../../lib/listing-draft';
import {formKind,formPlan,missingFields,withCleaningGuess,publishedLine,startExtras,type FormExtras} from '../../lib/listing-forms';
import {feeOf,useOwnerFee} from './RecordCard';
type Row=Record<string,any>;
// pinned: every card has its pin on the map (false: the address was not found; undefined: the pin was not asked for).
// pinId: the first card left without a pin, the one «Поставить метку на карте» opens.
type Saved={id:string;message:string;published:boolean;placed?:boolean;pinned?:boolean;pinId?:string;cards:number};
const R=T.radius,H=T.control;
const digits=(n:number)=>new Intl.NumberFormat('ru-RU').format(n);
const money=(n:number)=>digits(n)+' ₸';
const percent=(bp:number)=>String(bp/100).replace('.',',')+'%';

// D-014: the first choice of a new place, as rows with line icons (Lemonade): a family of kinds, then its list.
const FAMILIES:[string,string,string,string][]=[['stay',/* i18n */'Жильё','на часы и сутки','apartment'],['bath','Баня или сауна','по часам','banya'],['hall','Зал или площадка','банкеты, мероприятия','banquet'],['rooms','Гостиница или база','номера по типам и количеству','hotel'],['other','Другое','спорт, отдых, авто','other']];
const familyOf=(id:string):((kind:string)=>boolean)|undefined=>!id?undefined:id==='stay'?k=>kindCategory(k)==='stay'&&!roomKinds.includes(k):id==='rooms'?k=>roomKinds.includes(k):id==='bath'?k=>kindCategory(k)==='bath':id==='hall'?k=>kindCategory(k)==='banquet':k=>['leisure','sport','auto'].includes(kindCategory(k));
export function PropertyQuick({onReady,city,onSave,onUpdate,call,onGuestMode,onPlace,onReview,onClose,onMap,onPin,onDone,onHome,onUnderstand,onTop,onClassGuess,onClass}:{onReady?:(id:string)=>Promise<unknown>;onClassGuess?:(body:Row)=>Promise<Row>;onClass?:(body:Row)=>Promise<unknown>;city:string;onHome?:(ask?:HomeAsk)=>void;onSave:(body:Row)=>Promise<Row>;onUpdate?:(id:string,body:Row)=>Promise<unknown>;call?:(path:string,body:Row)=>Promise<any>;onGuestMode:(body:Row)=>Promise<unknown>;onPlace?:(body:Row)=>Promise<unknown>;onReview?:(body:Row)=>Promise<unknown>;onClose:()=>void;onMap?:(id:string)=>void;onPin?:(id:string)=>void;onDone:(saved:Saved)=>void;onUnderstand?:(text:string)=>Promise<Row|null>;onTop?:()=>void;onPriceHint?:(body:Row)=>Promise<Row>}){
 // Q-939: the height of step 2's own scroll, leaving room for the sheet's head and the pinned «Назад / Далее».
 // D-102: the form takes the sheet down to the pinned foot at the bottom of the screen (it stopped at ~730 px of 844).
 const {height:screenHeight}=useWindowDimensions(),formHeight=Math.max(320,screenHeight-250);
 const [step,setStep]=useState(0),[text,setText]=useState(''),[draft,setDraft]=useState<ListingDraft>(()=>emptyDraft(city)),[found,setFound]=useState<string[]>([]);
 const [extras,setExtras]=useState<FormExtras|null>(null);
 const [photos,setPhotos]=useState<string[]>([]),[uploading,setUploading]=useState(false),[mode,setMode]=useState<'auto'|'manual'>('auto'),[open,setOpen]=useState('');
 const [family,setFamily]=useState(''),[describe,setDescribe]=useState(false);
 const [busy,setBusy]=useState(false),[reading,setReading]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState<Saved|null>(null);
 const [place,setPlace]=useState('');
 // «Жильё готово к заезду?» right after publishing (owner audit 2026-12-04, 1): a new place starts «Требует проверки»,
 // and the only other way to say it is ready was four levels deep in its settings.
 const [ready,setReady]=useState<''|'busy'|'done'|'later'>(''),[readyError,setReadyError]=useState('');
 // Step 1: the kind the owner picked from the list wins over the one read from his words; the list opens by a tap.
 const [picked,setPicked]=useState(''),[listOpen,setListOpen]=useState(false),[readText,setReadText]=useState<string|null>(null);
 const ruleKind=useMemo(()=>{if(!text.trim())return '';const r=readListingText(text,emptyDraft(city));return r.found.includes('type')?r.draft.type:'';},[text]);
 const shownKind=picked||(readText===text&&draft.known.includes('type')?draft.type:ruleKind);
 // «Класс жилья» (lib/stay-class.ts): the rules guess at once from the story, the space and the amenities; with photos the
 // server lets the model look at the renovation. The owner's tap is his choice; untouched, the AI's guess is saved as the AI's.
 const [chosenClass,setChosenClass]=useState<string|null>(null),[photoGuess,setPhotoGuess]=useState<ClassGuess&{key:string}|null>(null);
 const classFacts={type:draft.type,area:draft.area,capacity:draft.capacity,rooms:draft.rooms,amenities:draft.amenities,text};
 const classKey=[draft.type,draft.area,draft.capacity,draft.amenities.join(','),photos.slice(0,3).join(',')].join('|');
 const ruleGuess=useMemo(()=>hasClass(draft.type)?suggestClass(classFacts):null,[classKey,text]);
 const classGuess=hasClass(draft.type)?(photoGuess?.key===classKey?photoGuess:ruleGuess):null;
 const stayClass=hasClass(draft.type)?chosenClass||classGuess?.stayClass||null:null;
 useEffect(()=>{if(step!==2||!photos.length||!onClassGuess||!hasClass(draft.type)||photoGuess?.key===classKey)return;let live=true;const key=classKey;
  onClassGuess({...classFacts,photos:photos.slice(0,3)}).then(v=>{if(live&&v?.from==='photos'&&v.stayClass)setPhotoGuess({stayClass:v.stayClass,reasons:v.reasons||[],from:'photos',key});}).catch(()=>{});
  return()=>{live=false;};},[step,classKey]);
 // A field the owner sets himself is known: it loses its «Проверьте».
 const patch=(value:Partial<ListingDraft>)=>{setDraft(d=>({...d,...value,known:[...new Set([...d.known,...Object.keys(value)])]}));};
 // Q-609: the unconfirmed cleaning price follows the rooms until the owner types it.
 useEffect(()=>{setDraft(d=>withCleaningGuess(d));},[draft.rooms,draft.ownStaff,draft.known.length,draft.type,draft.cleaningMinutes]);
 // Q-594: an address read from the story leaves «Район» empty; the address book knows the district of a found house.
 // It is put in unconfirmed (the section says «Проверьте»); a district the owner typed is never replaced.
 useEffect(()=>{
  const address=String(draft.address||'').trim();
  if(step!==2||!address||String(draft.district||'').trim())return;
  let live=true;
  const q=new URLSearchParams({kind:'street',q:address.slice(0,120),...(draft.city?{city:String(draft.city).trim()}:{}),...(place?{place}:{})});
  // Only the very house of the address: «Абая 6» also suggests 60, whose district is not this one.
  const house=splitAddress(address).house;
  if(!house)return;
  request('/api/public/address?'+q.toString()).then((data:any)=>{const hit=(Array.isArray(data?.items)?data.items:[]).find((x:any)=>x?.kind==='house'&&x?.district&&houseNumber(x.house)===house);
   if(live&&hit)setDraft(d=>String(d.district||'').trim()||String(d.address||'').trim()!==address?d:{...d,district:String(hit.district)});}).catch(()=>{/* the owner types it */});
  return ()=>{live=false;};
 },[step,draft.address,draft.city,place]);
 // «Проверьте» marks what the AI guessed from a story; a kind picked from the list with no story has nothing guessed.
 const guessed=(key:string)=>found.length>0&&!draft.known.includes(key);
 const ex=extras&&extras.type===draft.type?extras:startExtras(draft,extras);
 const putExtras=(v:Partial<FormExtras>)=>setExtras({...ex,...v});
 // Не объявление, а уборка своего жилья (lib/home-ask.ts): форма ведёт в заказ уборки с тем, что уже понято из текста.
 // «Нет, это объявление»: человек сам решает, если ИИ ошибся. Новый текст спрашивает заново.
 const [listing,setListing]=useState('');
 const homeAsk=useMemo(()=>onHome&&listing!==text?homeAskFromText(text):null,[text,onHome,listing]);
 // A hotel or a base meets its guests at the reception unless the story says otherwise.
 const withKind=(d:ListingDraft,kind:string,staffFound:boolean)=>{const next=kind&&kind!==d.type||kind&&!d.known.includes('type')?{...d,type:kind,ownStaff:staffFound?d.ownStaff:defaultOwnStaff(kind),known:[...new Set([...d.known,'type'])]}:d;
  // A hall takes fifty guests and twenty at least unless the story says otherwise (Q-839: the «2 гостя» of a flat
  // made the owner tap «+» ten times); the break between events is half an hour (Q-837: the 90 minutes of a flat
  // left one event a day in the hall's own times).
  const big=isBanquet(next.type)&&!next.known.includes('capacity')&&next.capacity<20?{...next,capacity:50,beds:Math.max(next.beds,50)}:next;
  const gap=isBanquet(big.type)&&!big.known.includes('cleaningMinutes')?{...big,cleaningMinutes:HALL_BREAK}:big;
  const hall=isBanquet(gap.type)&&!(gap.leastGuests||0)?{...gap,leastGuests:Math.min(20,gap.capacity)}:gap;
  return roomKinds.includes(hall.type)&&!hall.known.includes('checkinMethod')?{...hall,checkinMethod:'reception'}:hall;};
 // «Далее» on step 1: the rules read at once; the model, when the server has one and the owner allowed it, fills what
 // they missed. A kind nobody could read opens the list: the form of step 2 depends on it.
 async function next(){if(reading)return;if(homeAsk&&onHome){onHome(homeAsk);return;}
  setError('');
  if(readText!==text&&text.trim()){
   // A new story is read anew: what the form held came from the old one.
   const rules=readListingText(text,emptyDraft(city));let read_=rules;setReading(true);
   try{const ai=onUnderstand?await onUnderstand(text.slice(0,2000)):null;if(ai?.status==='ok')read_=mergeModelDraft(rules.draft,rules.found,ai.fields);}catch{/* the rules' reading stays */}
   setReading(false);setFound(read_.found);setReadText(text);
   const d=withCleaningGuess(withKind(read_.draft,picked,read_.found.includes('ownStaff')));setDraft(d);
   if(!d.known.includes('type')){setListOpen(true);setError(t('Не понял, что это за объект. Выберите тип из списка.'));return;}
   setExtras(startExtras(d,null,text));setStep(1);setOpen('');onTop?.();return;
  }
  const kind=picked||(draft.known.includes('type')?draft.type:'');
  if(!kind){setListOpen(true);setError(t('Выберите тип из списка или расскажите об объекте.'));return;}
  const d=withCleaningGuess(withKind(text.trim()||draft.known.includes('type')?draft:emptyDraft(city),kind,found.includes('ownStaff')));setDraft(d);setExtras(e=>startExtras(d,e,text));setStep(1);setOpen('');onTop?.();
 }
 // D-043: a kind picked from the list with no story opens its form at once, without a «Выбрано вами · Далее» screen.
 function startWith(kind:string){setError('');const d=withCleaningGuess(withKind(draft.known.includes('type')?draft:emptyDraft(city),kind,false));setDraft(d);setExtras(e=>startExtras(d,e,''));setStep(1);setOpen('');onTop?.();}
 const missing=missingFields(draft,ex);
 function toPlace(){const left=missing.filter(m=>m.step===1);if(left.length){setError(t('Заполните: {v}.',{v:left.map(m=>m.label).join(', ')}));return;}setError('');setStep(2);onTop?.();}
 async function save(){
  if(busy||uploading)return;
  if(missing.length){setError(t('Заполните: {v}.',{v:missing.map(m=>m.label).join(', ')}));return;}
  setBusy(true);setError('');
  try{
   let published=photos.length>0,review=false;
   const plan=formPlan(draft,ex,photos,published),ids:string[]=[];
   // The first card decides the publication: without the platform's check every card stays a draft.
   for(const [i,card] of plan.cards.entries()){
    let result:Row;const body={...card.body,published};
    try{result=await onSave(body);}
    catch(e:any){if(i>0||!published||!/провер|допуск/i.test(String(e?.ru??e?.message)))throw e;published=false;result=await onSave({...body,published:false});
     if(onReview&&needsReview(String(e?.ru??e?.message))){try{await onReview(reviewRequest({id:result.id,title:draftTitle(draft),city:draft.city,address:draft.address}));review=true;}catch{/* the owner can still ask from «Допуск» */}}}
    ids.push(result.id);
    // «N одинаковых»: rooms of one type, fields, tables, boxes (lib/room-units.ts).
    if(card.units>1&&call){try{await call('rooms/count',{propertyId:result.id,count:card.units});}catch{/* the count can be set later in the editor */}}
   }
   // The further halls of a banquet hall (lib/venue.ts): each a copy of the first with its own name and capacity.
   if(call&&onUpdate)for(const h of plan.halls){
    try{const r=await call('venue/hall',{propertyId:ids[0],title:h.name,venueTitle:plan.venueTitle});
     try{await onUpdate(r.id,{...h.body,title:h.name,published,expectedVersion:1,policyVersion:1});}catch{try{await onUpdate(r.id,{...h.body,title:h.name,published:false,expectedVersion:1,policyVersion:1});}catch{/* the hall stays a draft copy */}}
     ids.push(r.id);}catch{/* a hall can be added later in the editor */}
   }
   // Every card goes on the map by its address right away; the owner only checks the pin. The class goes with it: the
   // owner's choice, or the AI's guess he did not change.
   let placed=false,pins=0,pinId='',note='';
   for(const id of ids){
    if(stayClass&&onClass){try{await onClass({propertyId:id,stayClass,by:chosenClass?'owner':'ai'});}catch{/* the class can be set later in the editor */}}
    // saved: the pin was put now; current: the card already had the pin of this address (a copy of the first card).
    let pin=false;
    try{const spot=(await onPlace?.({propertyId:id,...(place?{place}:{})})) as Row|undefined;placed=!!spot?.saved||placed;pin=!!(spot?.saved||spot?.current);}catch{/* the map pin can be set later */}
    if(pin)pins++;else if(!pinId)pinId=id;
    try{await onGuestMode({propertyId:id,mode,cleaningFee:!draft.ownStaff&&draft.cleaningFee>=100?draft.cleaningFee:undefined});}catch(e:any){note=' '+(e?.message||'');}
   }
   const what=ids.length>1?t('Карточек: {n}.',{n:ids.length})+' ':'';
   const pinned=onPlace?pins===ids.length:undefined;
   setSaved({id:ids[0],cards:ids.length,published,placed,pinned,pinId:pinId||undefined,message:what+(published?publishedLine(draft.type,pinned!==false):review?t('Сохранено черновиком и отправлено на проверку администратору: после проверки появится на карте само.'):photos.length?t('Сохранено черновиком: чтобы показать гостям, пройдите проверку в «Управление → Допуск».'):t('Сохранено черновиком. Добавьте фото, чтобы показать гостям.'))+note});setStep(3);onTop?.();
  }catch(e:any){setError(e?.message||t(['Не удалось сохранить зал.','Не удалось сохранить объект.','Не удалось сохранить жильё.'][sort]));}finally{setBusy(false);}
 }
 const form=formKind(draft.type),hall=isBanquet(draft.type),venue=isVenue(draft.type);
 const sort=hall?0:venue?1:2;
 // «Сколько стоят сутки?»: what stays to the owner after the service's fee (lib/service-dues.ts rates).
 const fee=useOwnerFee(step===1&&form==='stay');
 const cut=fee&&draft.price>=100?feeOf(draft.price,fee,Date.now()/1000):0,free=!!fee?.freeUntil&&fee.freeUntil>Date.now()/1000;
 const feeLine=fee&&draft.price>=100?(free?t('Бесплатный старт: комиссии нет, вы получите {v}.',{v:money(draft.price)}):cut>0?t('Комиссия сервиса {rate}: вы получите {v} за сутки.',{rate:percent(fee.rate),v:money(draft.price-cut)}):t('Комиссия пока не берётся: вы получите {v} за сутки.',{v:money(draft.price)})):'';
 const priceLine=form==='rooms'?(()=>{const p=ex.roomTypes.map(r=>r.price).filter(v=>v>=100);return p.length?t('от {v} / сутки',{v:money(Math.min(...p))}):'';})():form==='auto'?(ex.services.length?t('Услуги от {v}',{v:money(Math.min(...ex.services.map(s=>s.price||0)))}):''):hall?(draft.price>=100?t('{v} за гостя',{v:money(draft.price)}):''):isHourlyVenue(draft.type)?(draft.hourlyPrice>=100?t('{v} / час · от {minHours} ч',{v:money(draft.hourlyPrice),minHours:draft.minHours}):''):[draft.price>=100&&t('{v} / сутки',{v:money(draft.price)}),draft.hourlyPrice>=100&&t('{v} / час',{v:money(draft.hourlyPrice)}),draft.nightlyPrice>=100&&t('{v} / ночь',{v:money(draft.nightlyPrice)})].filter(Boolean).join(' · ');
 // One line per thing on step 3: what the AI filled and a tap to open that line and fix it.
 const row=(id:string,label:string,value:string,guess:boolean,content:React.ReactNode)=>{const on=open===id;return <View key={id} style={[q.row,on&&q.rowOn]}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:on}} accessibilityLabel={label+': '+(value||t('не указано'))} onPress={()=>setOpen(on?'':id)} style={({pressed})=>[q.rowHead,pressed&&{opacity:.6}]}>
   <View style={{flex:1,minWidth:0,gap:2}}><Text style={q.rowLabel}>{label}{guess?<Text style={q.guess}>{'  '}{t('Проверьте')}</Text>:null}</Text><Text style={[q.rowValue,!value&&q.rowEmpty]} numberOfLines={on?1:2}>{value||t('не указано')}</Text></View>
   <Text style={q.rowGo}>{on?t('Готово'):t('Изменить')}</Text>
  </Pressable>
  {on&&<View style={q.rowBody}>{content}</View>}
 </View>;};
 const textLine=draftDescription(draft).replace(/\s+/g,' ').slice(0,90);
 const heading=(title:string,sub?:string,note?:string)=><View style={q.heading}><Text accessibilityRole="header" style={q.title}>{title}</Text>{!!sub&&<Text style={q.sub}>{sub}</Text>}{!!note&&<Text style={q.hint}>{note}</Text>}</View>;
 const foot=(back:(()=>void)|null,label:string,onNext:()=>void,off:boolean,working?:string)=><View style={q.foot}>
  {step===0&&<View style={q.seg} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{[0,1,2].map(i=><View key={i} style={[q.segBar,i<=step&&q.segOn]}/>)}</View>}
  <View style={q.footRow}>
   {back?<Pressable accessibilityRole="button" onPress={back} disabled={busy} hitSlop={12} style={({pressed})=>pressed&&{opacity:.55}}><Text style={q.back}>{t('Назад')}</Text></Pressable>:<View/>}
   <Pressable accessibilityRole="button" accessibilityState={{disabled:off,busy:!!working}} disabled={off||!!working} onPress={onNext} style={({pressed})=>[q.next,off&&q.nextOff,pressed&&{opacity:.85}]}>{working?<View style={q.readingRow}><Thinking size="sm" color={C.onAccent}/><Text style={q.nextText}>{working}</Text></View>:<Text style={q.nextText}>{label}</Text>}</Pressable>
  </View>
 </View>;
 const go=(n:number)=>()=>{setStep(n);setError('');onTop?.();};
 // D-043: the step bars at the top with «Шаг N из 3 · что здесь», the kind as a line with «сменить».
 const stepHead=(what:string,kind?:boolean)=><View style={q.stepHead}>
  <View style={q.seg} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{[0,1,2].map(i=><View key={i} style={[q.segBar,i<=step&&q.segOn]}/>)}</View>
  {/* D-088: «Шаг 2 из 3 · Размер и цены» whole as the title, the kind under it with «сменить». */}
  <Text accessibilityRole="header" style={q.stepTitle}>{t('Шаг {n} из 3 · {what}',{n:step+1,what})}</Text>
  {kind&&<View style={q.stepLine}><Text style={q.hint} numberOfLines={1}>{propertyTypes[draft.type as keyof typeof propertyTypes]+' ·'}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Выбрать другой тип')} onPress={()=>{setStep(0);setListOpen(true);setError('');onTop?.();}} hitSlop={8}><Text style={q.stepChange}>{t('сменить')}</Text></Pressable></View>}
 </View>;
 const kindName=propertyTypes[shownKind as keyof typeof propertyTypes]||'';

 return <View style={q.sheet}>
  {/* One close (the ✕ of the sheet) and no «Шаг N из 3» over the step bars (audit 2026-12-02). */}

  {step===0&&<View style={q.body}>
   {/* D-014: the kind in one tap, as rows with line icons; telling about it in words for the AI is the line under them. */}
   {heading(t('Что вы сдаёте?'),t('Выберите тип — форма подстроится под него'))}
   {!text.trim()&&!picked&&!listOpen&&!describe&&<View accessibilityRole="radiogroup">{FAMILIES.map(([id,rawTitle,rawLine,icon])=>{const title=t(rawTitle),line=t(rawLine);return <Pressable key={id} accessibilityRole="button" accessibilityLabel={title+', '+line} onPress={()=>{setFamily(id);setListOpen(true);}} style={({pressed})=>[q.family,pressed&&{opacity:.6}]}><View style={q.familyIcon}><KindIcon id={icon} size={22} color={C.ink}/></View><View style={{flex:1,minWidth:0}}><Text style={q.kindName}>{title}</Text><Text style={q.hint}>{line}</Text></View><Text style={q.rowGo}>›</Text></Pressable>;})}
    <View style={q.or}><View style={q.orLine}/><Text style={q.hint}>{t('или')}</Text><View style={q.orLine}/></View>
    <Pressable accessibilityRole="button" onPress={()=>setDescribe(true)} style={({pressed})=>[q.describe,pressed&&{opacity:.6}]}><AiMark/><Text style={[q.hint,{flex:1}]}>{t('Опишите словами — ИИ заполнит форму')}</Text></Pressable></View>}
   {(describe||!!text.trim())&&!listOpen&&<View style={q.line}><TextInput accessibilityLabel={t('Расскажите об объекте')} style={q.lineInput} multiline editable={!reading} value={text} onChangeText={setText} maxLength={2000} placeholder={t('Например: баня на дровах в Зелёной роще, до 8 человек, 6 000 в час')} placeholderTextColor={C.muted} textAlignVertical="top"/>
    <View style={q.lineBar}><View style={q.grid}><Pressable accessibilityRole="button" onPress={()=>setText(DRAFT_EXAMPLE)} style={q.chip}><Text style={q.chipText}>{t('Пример: жильё')}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setText(DRAFT_EXAMPLE_BATH)} style={q.chip}><Text style={q.chipText}>{t('Пример: баня')}</Text></Pressable></View><Text style={q.hint}>{text.length?text.length+' / 2000':''}</Text></View></View>}
   {!!kindName&&!listOpen&&<View accessibilityLiveRegion="polite" style={q.kind}>
    {picked?<KindIcon id={shownKind} size={24} color={C.ink}/>:<AiMark/>}
    <View style={{flex:1,minWidth:0}}><Text style={q.kindName}>{kindName}</Text><Text style={q.hint}>{picked?t('Выбрано вами'):t('Понял из рассказа')}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Выбрать другой тип')} onPress={()=>setListOpen(true)} hitSlop={8}><Text style={q.rowGo}>{t('Другой тип')}</Text></Pressable>
   </View>}
   {/* Q-612: the link to the list is only for the story; under the list of kinds it would be a second «или». */}
   {!kindName&&!listOpen&&(describe||!!text.trim())&&<Pressable accessibilityRole="button" onPress={()=>setListOpen(true)} style={({pressed})=>[q.homeLink,pressed&&{opacity:.55}]}><Text style={q.homeLinkText}>{t('Или')}{' '}<Text style={q.homeLinkGo}>{t('выберите тип из списка ›')}</Text></Text></Pressable>}
   {!!error&&<Text accessibilityRole="alert" style={q.error}>{error}</Text>}
   {listOpen&&<View style={q.listBox}><KindPicker inline staff={false} kind={shownKind} ownStaff={false} only={familyOf(family)} onChange={v=>{if(v.type){setPicked(v.type);setListOpen(false);setFamily('');setError('');if(!text.trim())startWith(v.type);}}}/><Pressable accessibilityRole="button" onPress={()=>{setListOpen(false);setFamily('');}} hitSlop={8} style={q.homeLink}><Text style={q.homeLinkGo}>{t('‹ Все типы')}</Text></Pressable></View>}
   {!!onHome&&!homeAsk&&!listOpen&&<Pressable accessibilityRole="button" accessibilityLabel={t('Не сдаёте жильё, нужна только уборка? Заказать уборку дома')} onPress={()=>onHome()} style={({pressed})=>[q.homeLink,pressed&&{opacity:.55}]}><Text style={q.homeLinkText}>{t('Не сдаёте, нужна только уборка?')}{' '}<Text style={q.homeLinkGo}>{t('Заказать уборку дома ›')}</Text></Text></Pressable>}
   {!!homeAsk&&<View accessibilityLiveRegion="polite" style={q.homeAsk}><Text style={q.homeAskTitle}>{t('Похоже, вам нужна уборка своего жилья')}</Text><Text style={q.homeAskText}>{homeAsk.address?t('Объявление не нужно: закажем уборку по адресу {address}. Цену поставите сами, ИИ подскажет.',{address:homeAsk.address}):t('Объявление не нужно: закажем уборку. Цену поставите сами, ИИ подскажет.')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Нет, это объявление для сдачи')} onPress={()=>setListing(text)} hitSlop={8}><Text style={q.homeLinkGo}>{t('Нет, это объявление ›')}</Text></Pressable></View>}
   {(!!text.trim()||!!picked||describe)&&foot(null,homeAsk?t('Заказать уборку'):t('Далее'),()=>void next(),!text.trim()&&!picked,reading?t('ИИ читает рассказ…'):undefined)}
  </View>}

  {step===1&&<View style={q.body}>
   {/* Q-939 (D-088): the form scrolls on its own and «Назад / Далее» with what is missing stay pinned under it, so
       on a 390×844 phone the owner sees both without scrolling to the end. */}
   <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:formHeight}} contentContainerStyle={q.body}>
    {stepHead(form==='stay'?t('Размер и цены'):t('Условия'),true)}
    {found.length>0&&<Text style={q.sub}>{t('ИИ заполнил по рассказу {n}. Проверьте отмеченное.',{n:found.length+' '+forms(found.length,'поле','поля','полей')})}</Text>}
    <TypeForm draft={draft} extras={ex} patch={patch} onExtras={putExtras} guessed={guessed} feeLine={feeLine}/>
   </ScrollView>
   <View style={q.pinned}>
    {!!error&&<Text accessibilityRole="alert" style={q.error}>{error}</Text>}
    {/* D-088: what is still missing stands over «Далее», not only after a tap. */}
    {!error&&missing.some(m=>m.step===1)&&<Text style={[q.hint,q.center]}>{t('Укажите: {v}',{v:missing.filter(m=>m.step===1).map(m=>m.label.charAt(0).toLowerCase()+m.label.slice(1)).join(', ')})}</Text>}
    {foot(go(0),t('Далее'),toPlace,missing.some(m=>m.step===1))}
   </View>
  </View>}

  {step===2&&<View style={q.body}>
   {stepHead(t('Адрес и фото'))}
   {heading(t('Где и как выглядит'),t('Адрес, фото и текст объявления'))}
   <View style={q.sec}>
    <Text style={q.secTitle}>{t('Адрес')}{(guessed('address')||guessed('district'))&&draft.address?<Text style={q.guess}>{'  '}{t('Проверьте')}</Text>:null}</Text>
    <AddressField kind="city" label={t('Город или село')} value={String(draft.city||'')} max={80} labelStyle={q.tileLabel} inputStyle={q.input} style={q.field} onChange={v=>{setPlace('');patch({city:v});}} onPick={c=>setPlace(c.id||'')}/>
    <AddressField kind="street" label={t('Точный адрес · только для гостя с бронью')} value={String(draft.address||'')} city={String(draft.city||'')} place={place} max={300} placeholder={t('Улица, дом, номер')} labelStyle={q.tileLabel} inputStyle={q.input} style={q.field} onChange={v=>patch({address:v})} onPick={c=>{if(c.district&&!String(draft.district||'').trim())patch({district:c.district});}}/>
    <AddressField kind="district" label={t('Район')} value={String(draft.district||'')} city={String(draft.city||'')} place={place} max={120} placeholder={t('Например, Центр')} labelStyle={q.tileLabel} inputStyle={q.input} style={q.field} onChange={v=>patch({district:v})}/>
    {!!error&&!String(draft.district||'').trim()&&<Text accessibilityRole="alert" style={q.error}>{t('Укажите район: начните вводить и выберите из списка.')}</Text>}
   </View>
   <View style={q.sec}><Text style={q.secTitle}>{t('Фото')}</Text><PhotoGrid photos={photos} onChange={setPhotos} onBusy={setUploading} slots={photoSlots(draft.type)}/>{!photos.length&&<Text style={q.hint}>{t(['Без фото зал сохранится черновиком.','Без фото объект сохранится черновиком.','Без фото жильё сохранится черновиком.'][sort])}</Text>}</View>
   <View style={q.preview}>
    {!!photos[0]&&<View style={[q.cover,q.coverPhoto]}><Photo id={photos[0]} alt={t('Обложка')}/></View>}
    <View style={q.previewBody}><Text style={q.previewTitle}>{draftTitle(draft)}</Text><Text style={q.sub}>{[draft.district||t('Район не указан'),draft.city].filter(Boolean).join(' · ')}</Text><Text style={q.price}>{priceLine||t('Цена не указана')}</Text></View>
   </View>
   <View style={q.rows}>
    {row('title',t('Заголовок'),draftTitle(draft),false,<TitleField kind={draft.type} rooms={draft.rooms} title={draft.title} place={{district:draft.district,city:draft.city}} onChange={v=>patch({title:v})}/>)}
    {!!stayClass&&row('class',t('Класс'),classLabel(stayClass),!chosenClass,<StayClassPicker value={stayClass} guess={classGuess?.stayClass} reasons={classGuess?.reasons} onChange={v=>{setChosenClass(v);setOpen('');}}/>)}
    {row('text',t('Текст объявления'),textLine,false,<>
     <View style={q.field}><Text style={q.tileLabel}>{t('Описание · ИИ написал сам')}</Text><TextInput accessibilityLabel={t('Описание')} multiline scrollEnabled={false} style={[q.input,q.area]} value={draftDescription(draft)} maxLength={2500} onChangeText={v=>setDraft(d=>({...d,description:v}))}/></View>
     <View style={q.field}><Text style={q.tileLabel}>{venue?t('Правила'):t('Правила проживания')}</Text><TextInput accessibilityLabel={venue?t('Правила'):t('Правила проживания')} multiline scrollEnabled={false} style={[q.input,q.area]} value={draftRules(draft)} maxLength={2500} onChangeText={v=>setDraft(d=>({...d,houseRules:v}))}/></View>
    </>)}
   </View>
   <Text style={q.h}>{t('Кто отвечает гостям')}</Text>
   <View style={q.grid} accessibilityRole="radiogroup">
    <Pressable accessibilityRole="radio" accessibilityState={{checked:mode==='auto'}} onPress={()=>setMode('auto')} style={[q.mode,mode==='auto'&&q.modeOn]}><Text style={q.modeTitle}>{t('ИИ')}</Text><Text style={q.hint}>{draft.ownStaff?t('Отвечает за минуту и подтверждает бронь'):t('Отвечает за минуту, подтверждает бронь и заказывает уборку')}</Text></Pressable>
    <Pressable accessibilityRole="radio" accessibilityState={{checked:mode==='manual'}} onPress={()=>setMode('manual')} style={[q.mode,mode==='manual'&&q.modeOn]}><Text style={q.modeTitle}>{t('Я сам')}</Text><Text style={q.hint}>{t('Запросы приходят вам, вы решаете')}</Text></Pressable>
   </View>
   {!!error&&<Text accessibilityRole="alert" style={q.error}>{error}</Text>}
   {foot(go(1),photos.length?t('Опубликовать'):t('Сохранить черновик'),()=>void save(),uploading,busy?t('Сохраняем…'):undefined)}
  </View>}

  {step===3&&saved&&<View style={q.body}>
   <View style={q.doneMark}><Text style={q.doneMarkText}>✓</Text></View>
   {heading(draftTitle(draft),saved.message,(saved.placed?t('Метку на карте ИИ поставил сам по адресу.')+' ':'')+(mode==='auto'?(draft.ownStaff?t('Гостям отвечает ИИ: он подтвердит бронь по вашим ценам.'):t('Гостям отвечает ИИ: он подтвердит бронь по вашим ценам и закажет уборку.')):t('Запросы гостей будут приходить вам.')))}
   {/* «Право сдавать жильё» right here, not only in the place's card on the map: the owner finds it while the place is fresh. */}
   <RightDocs propertyId={saved.id} approved={false} kind={draft.type}/>
   {/* Q-025: one next step at a time — a card without a pin first gets its pin, the readiness comes after. */}
   {saved.published&&onReady&&ready!=='later'&&!(saved.pinned===false&&onPin)&&<View style={q.readyBox}>
    <Text style={q.readyTitle}>{ready==='done'?(venue?t('Отмечено: готово принимать гостей'):t('Отмечено: готово к заезду')):isBath(draft.type)?t('Баня готова принимать гостей?'):venue?t('Место готово принимать гостей?'):t('Жильё готово к заезду?')}</Text>
    {ready!=='done'&&<Text style={q.hint}>{isBath(draft.type)?t('Убрано, затоплено ко времени брони. Без этой отметки гостей не пустить.'):venue?t('Убрано, всё на месте. Без этой отметки гостей не пустить.'):t('Убрано, бельё и ключи на месте. Без этой отметки гостя нельзя заселить.')}</Text>}
    {ready!=='done'&&<Text style={q.hint}>{t('Пока не отмечено, гости ждут ответа до 15 минут.')}</Text>}
    {!!readyError&&<Text accessibilityRole="alert" style={q.error}>{readyError}</Text>}
    {ready!=='done'&&<View style={q.grid}>
     <Pressable accessibilityRole="button" disabled={ready==='busy'} onPress={()=>{setReady('busy');setReadyError('');onReady(saved.id).then(()=>setReady('done')).catch(e=>{setReady('');setReadyError(e instanceof Error?e.message:String(e));});}} style={({pressed})=>[q.next,q.grow,pressed&&{opacity:.85}]}><Text style={q.nextText}>{ready==='busy'?t('Сохраняем…'):t('Да, готово')}</Text></Pressable>
     <Pressable accessibilityRole="button" onPress={()=>setReady('later')} style={({pressed})=>[q.outline,q.grow,pressed&&{opacity:.85}]}><Text style={q.outlineText}>{t('Позже')}</Text></Pressable>
    </View>}
   </View>}
   <View style={q.seg} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{[0,1,2].map(i=><View key={i} style={[q.segBar,q.segOn]}/>)}</View>
   {/* Without a pin the map has nothing to show: the main button opens the address of the new card, where the pin is set. */}
   {saved.pinned===false&&onPin?<Pressable accessibilityRole="button" onPress={()=>onPin(saved.pinId||saved.id)} style={({pressed})=>[q.next,q.wide,pressed&&{opacity:.85}]}><Text style={q.nextText}>{t('Поставить метку на карте')}</Text></Pressable>
   :onMap&&<Pressable accessibilityRole="button" onPress={()=>onMap(saved.id)} style={({pressed})=>[q.next,q.wide,pressed&&{opacity:.85}]}><Text style={q.nextText}>{saved.placed?t('Метка по адресу: посмотреть'):t('Показать на карте')}</Text></Pressable>}
   <Pressable accessibilityRole="button" onPress={()=>onDone(saved)} style={({pressed})=>[onMap||saved.pinned===false&&onPin?q.outline:q.next,q.wide,pressed&&{opacity:.85}]}><Text style={onMap||saved.pinned===false&&onPin?q.outlineText:q.nextText}>{t('Готово')}</Text></Pressable>
  </View>}
 </View>;
}

// Monochrome as the apps on Mobbin: ink for what is chosen and for the main button, neutral lines, no tinted boxes.
const q=StyleSheet.create({
 family:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},familyIcon:{width:40,height:40,borderRadius:24,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 or:{flexDirection:'row',alignItems:'center',gap:12,marginVertical:12},orLine:{flex:1,height:StyleSheet.hairlineWidth,backgroundColor:C.lineStrong},
 describe:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,paddingHorizontal:16,borderRadius:T.radius.md,borderWidth:1,borderColor:C.lineStrong},
 // D-088: the form lies on the sheet itself, no card with a frame inside the sheet.
 sheet:{backgroundColor:C.surface,gap:16},
 top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 pill:{minHeight:36,paddingHorizontal:16,borderRadius:R.full,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,justifyContent:'center'},pillText:{color:C.ink,...type.label,fontWeight:'600'},
 heading:{gap:4},title:{color:C.ink,...type.title,fontWeight:'600',letterSpacing:-.3},sub:{color:C.muted,...type.label},
 error:{color:C.danger,backgroundColor:C.dangerSoft,borderRadius:R.md,padding:12,...type.label},
 body:{gap:12},
 pinned:{gap:8,paddingTop:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 line:{borderWidth:1,borderColor:C.lineStrong,borderRadius:R.lg,backgroundColor:C.surface,overflow:'hidden'},
 lineInput:{minHeight:136,padding:16,color:C.ink,...type.body},
 lineBar:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:12,paddingBottom:12},
 hint:{color:C.muted,...type.caption},
 homeLink:{paddingVertical:8},homeAsk:{gap:4,padding:12,borderRadius:R.lg,borderWidth:1,borderColor:C.line},homeAskTitle:{color:C.ink,...type.label,fontWeight:'600'},homeAskText:{color:C.inkSoft,...type.caption},homeLinkText:{color:C.inkSoft,...type.label},homeLinkGo:{color:C.ink,fontWeight:'600'},
 foot:{gap:16,marginTop:8},seg:{flexDirection:'row',gap:4},segBar:{flex:1,height:4,borderRadius:R.full,backgroundColor:C.line},segOn:{backgroundColor:C.ink},
 stepHead:{gap:8},stepLine:{flexDirection:'row',alignItems:'center',gap:4},stepTitle:{color:C.ink,...type.subtitle,fontWeight:'600',marginTop:4},center:{textAlign:'center'},stepKind:{color:C.ink,...type.caption,fontWeight:'600',maxWidth:140},stepChange:{color:C.ink,...type.caption,fontWeight:'600',textDecorationLine:'underline'},
 footRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:16},
 back:{color:C.ink,...type.body,fontWeight:'600',textDecorationLine:'underline'},
 next:{minHeight:H.primary,minWidth:132,borderRadius:R.full,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:24},nextOff:{backgroundColor:C.lineStrong},
 nextText:{color:C.onAccent,...type.body,fontWeight:'600'},wide:{alignSelf:'stretch'},
 outline:{minHeight:H.primary,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',paddingHorizontal:20},outlineText:{color:C.ink,...type.body,fontWeight:'600'},
 bigRow:{flexDirection:'row',alignItems:'baseline',justifyContent:'center',gap:8,paddingVertical:16},
 big:{maxWidth:'80%',color:C.ink,...type.display,fontWeight:'600',letterSpacing:-1,textAlign:'center',padding:0,...(Platform.OS==='web'?({outlineStyle:'none'} as object):null)},bigUnit:{color:C.ink,...type.display,fontWeight:'600'},
 sum:{borderRadius:R.lg,borderWidth:1.5,borderColor:C.ink,paddingHorizontal:16,paddingVertical:12,gap:4},
 sumRow:{flexDirection:'row',justifyContent:'space-between',gap:12},sumTotal:{borderTopWidth:1,borderTopColor:C.line,paddingTop:8,marginTop:4},
 sumText:{color:C.ink,...type.body},sumMuted:{color:C.muted,...type.body,flexShrink:1},sumStrong:{color:C.ink,...type.body,fontWeight:'600'},
 advice:{flexDirection:'row',alignItems:'flex-start',gap:12,paddingVertical:12},adviceText:{flex:1,color:C.ink,...type.label,paddingTop:4},
 preview:{borderRadius:R.lg,borderWidth:1,borderColor:C.line,overflow:'hidden'},
 cover:{minHeight:56,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},coverPhoto:{aspectRatio:16/9},coverEmpty:{color:C.inkSoft,...type.label,fontWeight:'600',textAlign:'center',padding:16},
 previewBody:{padding:12,gap:4},previewTitle:{color:C.ink,...type.subtitle,fontWeight:'600',padding:0},price:{color:C.ink,...type.body,fontWeight:'600'},
 readingRow:{flexDirection:'row',alignItems:'center',gap:12},
 h:{color:C.muted,...type.caption,fontWeight:'600',marginTop:8},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8},
 chip:{minHeight:H.compact,justifyContent:'center',paddingHorizontal:16,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface},
 chipOn:{backgroundColor:C.ink,borderColor:C.ink},chipText:{color:C.ink,...type.label},chipTextOn:{color:C.onAccent,fontWeight:'600'},
 grid:{flexDirection:'row',gap:8},half:{flex:1},
 tile:{flex:1,minHeight:76,padding:12,borderRadius:R.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,justifyContent:'space-between'},
 tileLabel:{color:C.muted,...type.caption,fontWeight:'600'},guess:{color:C.warning,...type.caption},
 tileValue:{color:C.ink,...type.subtitle,fontWeight:'600',padding:0},
 field:{gap:4},input:{minHeight:H.field,borderRadius:R.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface,paddingHorizontal:16,paddingVertical:12,color:C.ink,...type.body},
 area:{minHeight:112,textAlignVertical:'top',...type.label},
 rows:{borderRadius:R.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,overflow:'hidden'},
 row:{borderTopWidth:1,borderTopColor:C.line},rowOn:{backgroundColor:C.bg},
 rowHead:{flexDirection:'row',alignItems:'center',gap:12,minHeight:60,paddingHorizontal:16,paddingVertical:8},
 rowLabel:{color:C.muted,...type.caption,fontWeight:'600'},rowValue:{color:C.ink,...type.body},rowEmpty:{color:C.danger},
 rowGo:{color:C.ink,...type.label,fontWeight:'600',textDecorationLine:'underline'},rowBody:{gap:12,paddingHorizontal:16,paddingBottom:16},
 mode:{flex:1,padding:12,borderRadius:R.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,gap:4},modeOn:{borderColor:C.ink,borderWidth:2,padding:12},
 modeTitle:{color:C.ink,...type.body,fontWeight:'600'},
 kind:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:R.lg,borderWidth:1.5,borderColor:C.ink},kindName:{color:C.ink,...type.body,fontWeight:'600'},kindHead:{flexDirection:'row',alignItems:'center',gap:12},
 listBox:{borderRadius:R.lg,borderWidth:1,borderColor:C.line,padding:12},
 sec:{borderRadius:R.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,padding:12,gap:12},secTitle:{color:C.ink,...type.body,fontWeight:'600'},
 readyBox:{borderWidth:1,borderColor:C.line,borderRadius:R.lg,padding:12,gap:8},readyTitle:{color:C.ink,...type.body,fontWeight:'600'},grow:{flex:1},
 doneMark:{width:56,height:56,borderRadius:R.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},doneMarkText:{color:C.onAccent,...type.title,fontWeight:'600'}
});
