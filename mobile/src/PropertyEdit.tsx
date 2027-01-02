import {dateText,L,t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {C,type} from './styles';
import {PhotoGrid} from './PhotoGrid';
import {Photo} from './ListingMedia';
import {FlatCalendars} from './FlatCalendars';
import {RegularCleaner} from './RegularCleaner';
import {PropertyStaff} from './PropertyStaff';
import {VenueHalls} from './VenueHalls';
import {RoomCount,roomsLine} from './RoomCount';
import {SwipeConfirm} from './SwipeConfirm';
import {EditButton,EditChips,EditCount,EditField,EditHeading,EditNote,EditNumber,EditRow,EditSheet,EditSwitch,editDot} from './EditSheet';
import {menuIcons,type MenuIcon} from './AccountRows';
import {TitleField} from './TitleField';
import {EDIT_STEPS,banquetPrice,withBanquetPrice,editBody,editRequest,nextAdvice,needsReview,reviewRequest,stepForError,stepLine,stepNeeds,stepTitle,type EditBody,type EditStep} from '../../lib/listing-edit';
import {PostsOf} from './Posts';
import {bayPlan,LATE_CHOICES} from '../../lib/bay-plan';
import {MAX_SERVICES,minutesWords,SERVICE_STARTERS,type VenueService} from '../../lib/venue-services';
import {amenities,categoryAmenities,checkinMethods,isAuto,isBath,isBanquet,isHourlyVenue,isVenue,kindCategory,kindLabel,roomKinds,unitKinds,unitWords} from '../../lib/listings';
import {KindPicker} from './KindPicker';
import {StayClassPicker} from './StayClassPicker';
import {classOfRow,hasClass} from '../../lib/stay-class';
import {RightsSheet} from './RightDocs';
import {PREPAY_CHOICES,prepayNote,prepayState} from '../../lib/prepay';
import {REPEAT_CHOICES} from '../../lib/rental-policy';
import {AddressPin,type PinChoice} from './AddressPin';
import {AddressField} from './AddressSuggest';
type Row=Record<string,any>;
// The screens of the editor besides the eight steps: each is a sheet of its own with «‹» back to the list.
type Sub='calendars'|'cleaner'|'staff'|'halls'|'rooms'|'rights'|'kind'|'posts';
const ICONS:Record<EditStep,MenuIcon>={photos:'camera',flat:'properties',place:'pin',text:'file',amenities:'check',prices:'wallet',checkin:'key',rules:'shield'};
const SAVED:Record<EditStep|'publish',string>=L({photos:'Фото сохранены.',flat:'Сохранено.',place:'Адрес сохранён.',text:'Описание сохранено.',amenities:'Удобства сохранены.',prices:'Цены сохранены.',checkin:'Заезд сохранён.',rules:'Правила сохранены.',publish:'Готово.'});
// What to shoot, in the empty cells of the photos (Airbnb's photo tour): for a home, a bath and a hall.
/** Photo cells by the kind of place (Q-164: the new-place form uses them too). */
export const SLOTS=L({stay:['Комната','Кухня','Санузел','Вид из окна','Вход'],rooms:['Номер','Санузел','Вид из окна','Ресепшн','Вход'],bath:['Парная','Комната отдыха','Душ','Двор','Вход'],banquet:['Зал','Столы','Сцена','Вход','Парковка'],
 leisure:['Помещение','Зона отдыха','Оборудование','Вход','Парковка'],sport:['Поле или зал','Раздевалка','Инвентарь','Вход','Парковка'],auto:['Бокс','Оборудование','Зона ожидания','Въезд','Вывеска']});
const tenge=(v:number)=>new Intl.NumberFormat('ru-RU').format(v)+' ₸';
/** The line under «Час» (Q-226): what is wrong with the hour price, or the usual «0 — без почасовой». */
export function hourLine(hour:number,minHours:number,day:number){
 if(hour>0&&hour<100)return t('Час {v}: проверьте цену, гости видят её как есть.',{v:tenge(hour)});
 const least=Math.max(1,minHours||1);
 if(hour>0&&day>=100&&hour*least>=day)return t('{n} ч стоят {sum} — не дешевле суток ({day}). Гость возьмёт сутки.',{n:least,sum:tenge(hour*least),day:tenge(day)});
 return t('0 — без почасовой');
}
export const photoSlots=(type:string)=>roomKinds.includes(type)?SLOTS.rooms:SLOTS[kindCategory(type) as keyof typeof SLOTS];

// Editing a place in the app (board «Экраны старой версии», 2026-11-26; Turo «Your car»): a sheet of its own with the
// name in the head, the steps as rows with a black line icon and one grey line of what is there, a dot where
// something is missing. Each step opens its own sheet, its «Сохранить» pinned at the bottom; photos are saved as soon
// as they change. Removing the place is under «⋯». Same rules as the site (lib/listing-edit.ts).
export function PropertyEdit({property,onSave,onReview,onRemove,onClose,onOpenHall,onOpenBooking,step,call,bookings=[]}:{bookings?:Row[];onOpenBooking?:(id:string)=>void;property:Row;onSave:(body:Row)=>Promise<Row|undefined>;onReview?:(body:Row)=>Promise<unknown>;onRemove?:()=>Promise<unknown>;onClose:()=>void;onOpenHall?:(id:string)=>void|Promise<void>;step?:EditStep|Exclude<Sub,'kind'>|null;call?:(path:string,body:Row)=>Promise<Row>}){
 const [p,setP]=useState(property),[base,setBase]=useState<EditBody>(()=>editBody(property)),[draft,setDraft]=useState<EditBody>(base);
 const [open,setOpen]=useState<EditStep|null>(step&&EDIT_STEPS.some(x=>x.key===step)?step as EditStep:null),[sub,setSub]=useState<Sub|null>(step&&!EDIT_STEPS.some(x=>x.key===step)?step as Sub:null);
 const [busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(''),[held,setHeld]=useState(false),[sent,setSent]=useState(false);
 const pick=useRef<PinChoice|null>(null),pendingPick=useRef<boolean|null>(null),errorRu=useRef(''),photoPick=useRef<((camera:boolean)=>void)|null>(null),tried=useRef<string|null>(null);
 // The screen the editor was opened on (a tip, a row of the place's tabs): «‹» there goes back where the owner came from.
 const entry=useRef<string|null>(step||null);
 if(!open&&!sub)entry.current=null;
 const [classNote,setClassNote]=useState('');
 // Q-196: hiding a place with a booking ahead asks first and says that the booking stays.
 const [hideAsk,setHideAsk]=useState(false);
 const [access,setAccess]=useState(''),[accessState,setAccessState]=useState(''),[place,setPlace]=useState('');
 async function saveAccess():Promise<boolean>{if(!call||!p.id||!access.trim())return true;setAccessState('…');try{await call('access/save',{propertyId:p.id,instructions:access.trim(),expectedVersion:p.access_version||0});setP((o:Row)=>({...o,access_version:(o.access_version||0)+1}));setAccess('');setAccessState('');return true;}catch(r:any){setAccessState(r?.message||t('Не удалось сохранить инструкцию.'));return false;}}
 const [confirm,setConfirm]=useState(false),[removeError,setRemoveError]=useState('');
 // A save that failed keeps its changes: the owner fixes what the server asked for in another step and everything is saved together.
 // The server's own Russian words decide the step; the person reads them in their language (ApiError.ru).
 const fix=held&&error?stepForError(errorRu.current||error):null;
 // Without a pin that matches the address the review cannot pass: the row of the address says so with a dot.
 const unmapped=!!p.id&&p.mapped===false&&!!base.address.trim();
 // The next thing worth doing gets the dot on its row instead of a card of advice above the list.
 const next=nextAdvice(base).step;
 function go(step:EditStep){pick.current=null;tried.current=null;if(!held)setDraft(base);setError(held?error:'');setDone('');setOpen(step);}
 const back=(key:string,to:()=>void)=>()=>{if(entry.current===key){onClose();return;}entry.current=null;to();};
 const toList=()=>{setOpen(null);if(!held)setError('');};
 // Removing is confirmed with a swipe; the server deletes a place without history and archives one with bookings.
 async function remove(){if(!onRemove||busy)return;setBusy(true);setRemoveError('');try{await onRemove();}catch(x:any){setRemoveError(x?.message||t('Не удалось удалить.'));}finally{setBusy(false);}}
 // After the address is saved the service has already moved the pin by the new address when it found the house.
 // The owner's own choice on the map (or a house found while he typed) is saved on top; true when a pin now matches the address.
 async function savePin(saved:Row):Promise<boolean|null>{
  if(!call||!p.id)return null;
  try{const now=await call('map/spot',{propertyId:p.id}),choice=pick.current;
   if(choice?.point&&(choice.moved||!now.saved)){await call('map/location',{propertyId:p.id,longitude:choice.point[0],latitude:choice.point[1],version:now.version||0,confirmed:true});return true;}
   return !!now.saved||!!saved.mapped;}
  catch{return null;}
 }
 // stay: the step stays open after the save (the photos, saved as they change).
 async function commit(next:EditBody,what:EditStep|'publish',stay=false){
  if(busy||uploading)return;setBusy(true);setError('');
  try{const got=await onSave(editRequest(next,p)),said=String(got?.save_message||'');const fresh:Row|undefined=got?{...got,save_message:undefined}:got;let saved:Row=fresh||{...p,listing_version:(p.listing_version||0)+1};
   // Q-781: the whole phrase from «Уборк» — the date «28 дек.» has its own dot. What the save changed beyond the form (a cleaning taken off matching by «Свой персонал») is said after «Сохранено.».
   const also=(said.match(/Уборк[^]*?с подбора[^.]*\./g)||[]).map(v=>v.trim()).join(' ');const b=fresh?editBody(fresh):next;
   const pinned=what==='place'?await savePin(saved):null;if(pinned!==null)saved={...saved,mapped:pinned||saved.mapped};
   setP(saved);setBase(b);setDraft(b);
   // Q-227: a step opened straight from the place's card («Цена → Изменить цены») goes back to that card after «Сохранить».
   if(!stay&&what!=='publish'&&what!=='place'&&entry.current===what){setHeld(false);setError('');onClose();return;}
   if(!stay)setOpen(null);setHeld(false);setError('');
   setDone(what==='place'?(saved.address_check?(isVenue(base.details.type)?t('Адрес сохранён и отправлен на проверку. Действующие брони в силе, новые гости увидят объект после проверки.'):t('Адрес сохранён и отправлен на проверку. Действующие брони в силе, новые гости увидят жильё после проверки.')):saved.mapped?t('Адрес и метка на карте сохранены.'):t('Адрес сохранён, а дом на карте не нашёлся: откройте «Адрес» и передвиньте карту к дому.')):SAVED[what]+(also?' '+also:''));}
  catch(e:any){const message=e?.message||t('Не удалось сохранить.');errorRu.current=String(e?.ru||message);
   // Publishing waits for the administrator: the place is sent for review instead of failing, and is shown once approved.
   if(what==='publish'&&next.published&&onReview&&needsReview(errorRu.current)){try{const kept={...next,published:false};if(held){const fresh=await onSave(editRequest(kept,p));setP(fresh||p);const b=fresh?editBody(fresh):kept;setBase(b);setDraft(b);}await onReview(reviewRequest({id:p.id,title:next.title,city:next.city,address:next.address}));if(call&&p.id){try{const now=await call('map/spot',{propertyId:p.id});setP((o:Row)=>({...o,mapped:!!now.saved}));}catch{}}setSent(true);setHeld(false);setDone(t('Отправлено на проверку. Объявление покажется гостям само после одобрения администратора.'));setError('');setOpen(null);return;}catch(r:any){setError(r?.message||message);setHeld(true);setOpen(null);return;}}
   setError(message);setHeld(true);if(!stay)setOpen(null);}finally{setBusy(false);}
 }
 // The photos are saved by themselves once the uploads are done: a new set is tried once, so a refusal is not repeated.
 useEffect(()=>{
  if(open!=='photos'||uploading||busy)return;
  const key=draft.photos.join(',');
  if(key===base.photos.join(',')||key===tried.current)return;
  tried.current=key;void commit(draft,'photos',true);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[open,uploading,busy,draft.photos,base.photos]);
 // D-044: «Камера» / «Галерея» on the overview open the photos step and its picker at once.
 useEffect(()=>{if(open!=='photos'||pendingPick.current===null)return;const camera=pendingPick.current;pendingPick.current=null;const id=setTimeout(()=>photoPick.current?.(camera),0);return()=>clearTimeout(id);},[open]);
 const d=draft.details,r=draft.rental;
 const set=(v:Partial<EditBody>)=>setDraft(o=>({...o,...v}));
 const setD=(v:Partial<EditBody['details']>)=>setDraft(o=>({...o,details:{...o.details,...v}}));
 const setR=(v:Partial<EditBody['rental']>)=>setDraft(o=>({...o,rental:{...o.rental,...v}}));
 const toOverview=()=>setSub(null);

 if(sub==='calendars'&&p.id)return <FlatCalendars propertyId={p.id} onBack={back('calendars',toOverview)} onClose={onClose}/>;
 if(sub==='cleaner'&&p.id)return <RegularCleaner propertyId={p.id} onBack={back('cleaner',toOverview)} onClose={onClose} onChanged={name=>setP((o:Row)=>o.regular_cleaner_name===name?o:{...o,regular_cleaner_name:name||null})}/>;
 if(sub==='halls'&&p.id&&call)return <VenueHalls property={p} call={call} onBack={back('halls',toOverview)} onClose={onClose} onOpen={onOpenHall} onChanged={venue=>setP((o:Row)=>({...o,venue:venue?{id:venue.id,title:venue.title,halls:venue.halls.length}:undefined}))}/>;
 if(sub==='posts'&&p.id)return <EditSheet title={t('Посты')} onBack={back('posts',toOverview)} onClose={onClose}><PostsOf propertyId={p.id}/></EditSheet>;
 if(sub==='staff'&&p.id)return <PropertyStaff propertyId={p.id} kind={base.details.type} onBack={back('staff',toOverview)} onClose={onClose} onChanged={name=>setP((o:Row)=>({...o,staff_name:name}))}/>;
 if(sub==='rooms'&&p.id&&call)return <RoomCount property={p} call={call} onBack={back('rooms',toOverview)} onClose={onClose} onChanged={units=>setP((o:Row)=>({...o,units}))}/>;
 if(sub==='rights'&&p.id)return <RightsSheet propertyId={p.id} approved={!!p.verified} kind={base.details.type} onBack={back('rights',toOverview)} onClose={onClose}/>;
 // The type is a list of its own over the step «Жильё»: a choice closes it, the step saves it with the rest.
 if(sub==='kind')return <EditSheet title={t('Тип объекта')} onBack={toOverview} onClose={onClose}>
  <KindPicker inline staff={false} kind={d.type} ownStaff={draft.ownStaff} onChange={v=>{setDraft(o=>({...o,ownStaff:v.ownStaff??o.ownStaff,details:{...o.details,type:v.type??o.details.type}}));if(v.type)setSub(null);}}/>
 </EditSheet>;

 if(open){
  const title=stepTitle(draft.details.type,open),working=busy?t('Сохраняем…'):uploading?t('Загружаем фото…'):false;
  const save=<EditButton title={open==='place'?t('Сохранить адрес'):t('Сохранить')} busy={working||(accessState==='…'&&t('Сохраняем…'))} onPress={async()=>{if(open==='checkin'&&!(await saveAccess()))return;void commit(draft,open);}}/>;
  const foot=open==='photos'?<EditButton title={t('Добавить фото')} busy={working} disabled={draft.photos.length>=8} onPress={()=>photoPick.current?.(false)}/>:save;
  return <EditSheet title={title} onBack={back(open,toList)} onClose={onClose} busy={busy||uploading} foot={foot}>
   {open==='photos'&&<>
    <PhotoGrid photos={draft.photos} onChange={photos=>set({photos})} onBusy={setUploading} disabled={busy} pickRef={photoPick} slots={roomKinds.includes(d.type)?SLOTS.rooms:SLOTS[kindCategory(d.type) as keyof typeof SLOTS]||SLOTS.stay}/>
    {/* D-015: how ready the listing is, what is missing, and the photos in one strip. */}
  {(()=>{const miss=EDIT_STEPS.filter(s=>stepNeeds(base,s.key)||(s.key==='place'&&unmapped)),few=base.photos.length>0&&base.photos.length<5?5-base.photos.length:0,
    // Q-746: too few photos is a step not done yet: «7 из 8, 88%», never «100%» beside «Не хватает: ещё 1 фото».
    ok=EDIT_STEPS.length-miss.length-(few&&!miss.some(s=>s.key==='photos')?1:0),pct=Math.round(ok/EDIT_STEPS.length*100);
   const lack=[...(few?[t('ещё {n} фото',{n:few})]:[]),...miss.map(s=>stepTitle(base.details.type,s.key).toLowerCase())];
   return <View style={x.ready} accessible accessibilityLabel={t('Объявление готово на {pct}%',{pct})+(lack.length?'. '+t('Не хватает: {list}',{list:lack.join(', ')}):'')}>
    <View style={x.readyHead}><Text style={x.readyTitle}>{t('Объявление готово на {pct}%',{pct})}</Text><Text style={x.readyCount}>{t('{n} из {m} пунктов',{n:ok,m:EDIT_STEPS.length})}</Text></View>
    <View style={x.bar}><View style={[x.barFill,{width:`${pct}%`}]}/></View>
    {!!lack.length&&<Text style={x.readyLine}>{t('Не хватает: {list}',{list:lack.join(' · ')})}</Text>}
   </View>;})()}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={x.strip}>
   {base.photos.slice(0,8).map((id,i)=><Pressable key={id} accessibilityRole="button" accessibilityLabel={i===0?t('Обложка'):t('Фото {v}',{v:i+1})} onPress={()=>go('photos')} style={x.thumb}><Photo id={id} alt={i===0?t('Обложка'):t('Фото {v}',{v:i+1})} fill/></Pressable>)}
   <Pressable accessibilityRole="button" accessibilityLabel={t('Добавить фото')} onPress={()=>go('photos')} style={({pressed})=>[x.thumb,x.thumbAdd,pressed&&{opacity:.6}]}><Text style={x.thumbPlus}>+</Text><Text style={x.thumbText}>{base.photos.length?t('Ещё'):t('Фото')}</Text></Pressable>
  </ScrollView>
  {!!done&&!error&&<EditNote text={done} tone="done"/>}
   </>}
   {open==='flat'&&<View>
    <EditRow icon="properties" title={t('Тип объекта')} line={kindLabel(d.type)} onPress={()=>setSub('kind')}/>
    {/* «Класс жилья» (lib/stay-class.ts) is saved at once by its own tap, apart from the rest of the step. */}
    {hasClass(d.type)&&!!p.id&&!!call&&<View style={x.block}><Text style={x.label}>{t('Класс жилья')}{p.stay_class_by==='ai'||!p.stay_class?<Text style={x.hint}>{'  '}{t('ИИ предложил')}</Text>:null}</Text>
     <StayClassPicker value={p.stay_class||classOfRow(p,p.details)} locked={p.stay_class_by==='admin'} onChange={async v=>{const was=p.stay_class,by=p.stay_class_by;setP((o:Row)=>({...o,stay_class:v,stay_class_by:'owner'}));setClassNote('');
      try{await call('listing/class',{propertyId:p.id,stayClass:v,by:'owner'});setClassNote(t('Класс сохранён.'));}catch(x:any){setP((o:Row)=>({...o,stay_class:was,stay_class_by:by}));setClassNote(x?.message||t('Не удалось сохранить.'));}}}/>
     {!!classNote&&<EditNote text={classNote}/>}</View>}
    {isBanquet(d.type)?<>
     <EditNumber title={t('Вмещает гостей')} value={draft.capacity} max={1000} onChange={n=>setDraft(o=>({...o,capacity:Math.max(1,n),details:{...o.details,beds:Math.max(1,n)}}))}/>
     <EditNumber title={t('Площадь')} unit={t('м²')} value={d.area} max={2000} onChange={n=>setD({area:n})}/>
    </>:isAuto(d.type)?<>
     <EditNumber title={t('Площадь')} unit={t('м²')} value={d.area} max={2000} onChange={n=>setD({area:n})}/>
    </>:isHourlyVenue(d.type)?<>
     <EditCount title={t('Гостей')} value={draft.capacity} min={1} max={50} onChange={n=>setDraft(o=>({...o,capacity:n,details:{...o.details,beds:Math.max(o.details.beds,n)}}))}/>
     <EditNumber title={t('Площадь')} unit={t('м²')} value={d.area} max={2000} onChange={n=>setD({area:n})}/>
    </>:<>
     <EditCount title={t('Комнаты')} value={draft.rooms} min={1} max={20} onChange={n=>set({rooms:n})}/>
     <EditCount title={t('Гостей')} value={draft.capacity} min={1} max={50} onChange={n=>setDraft(o=>({...o,capacity:n,details:{...o.details,beds:Math.max(o.details.beds,n)}}))}/>
     <EditCount title={t('Спальных мест')} value={d.beds} min={1} max={50} onChange={n=>setD({beds:n})}/>
     <EditCount title={t('Санузлы')} value={d.bathrooms} min={1} max={20} onChange={n=>setD({bathrooms:n})}/>
     <EditNumber title={t('Площадь')} unit={t('м²')} value={d.area} max={2000} onChange={n=>setD({area:n})}/>
     <EditNumber title={t('Этаж')} value={d.floor??0} max={100} onChange={n=>setD({floor:n})}/>
     <EditNumber title={t('Этажей в доме')} value={d.floors??0} max={100} onChange={n=>setD({floors:n})}/>
    </>}
    <EditSwitch icon="users" title={t('Свой персонал')} line={draft.ownStaff?t('Уборки делают ваши люди'):t('Исполнителя подберёт сервис')} value={draft.ownStaff} onChange={v=>set({ownStaff:v})} last/>
   </View>}
   {open==='place'&&<>
    <AddressField kind="city" label={t('Город или село')} value={draft.city} max={80} onChange={v=>{setPlace('');set({city:v});}} onPick={c=>setPlace(c.id||'')}/>
    <AddressField kind="district" label={t('Район')} value={draft.district} city={draft.city} place={place} max={120} placeholder={t('Например, Центр')} onChange={v=>set({district:v})}/>
    <AddressField kind="street" label={t('Точный адрес')} value={draft.address} city={draft.city} place={place} max={300} placeholder={t('Улица, дом, номер')} onChange={v=>set({address:v})} onPick={c=>{if(c.district&&!draft.district.trim())set({district:c.district});}}/>
    <EditNote text={base.published&&(draft.address!==base.address||draft.city!==base.city||draft.district!==base.district)?(isVenue(d.type)?t('Новый адрес проверит администратор. До проверки новые гости не увидят объект, брони останутся в силе.'):t('Новый адрес проверит администратор. До проверки новые гости не увидят жильё, брони останутся в силе.')):t('Адрес увидит только гость с подтверждённой бронью.')}/>
    {!!call&&!!p.id&&<AddressPin propertyId={p.id} city={draft.city} district={draft.district} address={draft.address} place={place} call={call} onChoice={c=>{pick.current=c;}}/>}
   </>}
   {open==='text'&&<>
    {/* A hall of a venue keeps its own name («Малый зал»), as the server does (lib/service.ts saveListing). */}
    {p.venue?<EditField label={t('Название')} value={draft.title} onChange={v=>set({title:v})} max={120}/>:<TitleField label={t('Заголовок')} kind={d.type} rooms={draft.rooms} title={draft.title} place={{district:draft.district,city:draft.city}} onChange={v=>set({title:v})}/>}
    <EditField label={t('Описание')} value={draft.description} onChange={v=>set({description:v})} max={2500} multiline/>
    <Text style={x.hint}>{draft.description.trim().length<80&&<Text style={{color:editDot.missing}}>● </Text>}{draft.description.trim().length<80?t('{n} знаков · для показа гостям нужно от 80',{n:draft.description.trim().length}):t('{n} знаков',{n:draft.description.trim().length})}</Text>
   </>}
   {open==='amenities'&&<EditChips many value={d.amenities} options={categoryAmenities[kindCategory(d.type)].map(id=>[id,amenities[id]] as [string,string])} onChange={id=>setD({amenities:d.amenities.includes(id)?d.amenities.filter(a=>a!==id):[...d.amenities,id]})}/>}
   {open==='prices'&&isHourlyVenue(d.type)&&<View>
    {/* A bath is taken by the hour. The day price the service needs is twelve hours, kept in step with the hour. */}
    <EditNumber title={t('Час')} unit="₸" value={r.hourlyPrice} onChange={n=>setDraft(o=>({...o,price:Math.max(100,n*12),rental:{...o.rental,hourlyPrice:n}}))}/>
    {!isAuto(d.type)&&<EditCount title={t('Минимум часов')} value={r.minHours} min={1} max={24} onChange={n=>setR({minHours:n})}/>}
    {!isAuto(d.type)&&<><EditNumber title={t('Гостей в цене')} line={t('0 — цена не зависит')} value={r.includedGuests} max={50} onChange={n=>setR({includedGuests:n})}/>
    <EditNumber title={t('Доплата за гостя в час')} unit="₸" value={r.extraGuestPrice} max={1000000} onChange={n=>setR({extraGuestPrice:n})}/></>}
    <EditCount title={t('Подготовка перед гостями')} line={isBath(d.type)?t('Напомню затопить и не приму бронь раньше'):t('Напомню подготовить и не приму бронь раньше')} value={r.prepMinutes} text={r.prepMinutes?(r.prepMinutes%60?t('{prepMinutes} мин',{prepMinutes:r.prepMinutes}):t('{v} ч',{v:r.prepMinutes/60})):t('нет')} min={0} max={360} step={30} onChange={n=>setR({prepMinutes:n})}/>
    <EditNumber title={t('Депозит')} unit="₸" value={r.deposit} onChange={n=>setR({deposit:n})} last/>
   </View>}
   {open==='prices'&&isAuto(d.type)&&(()=>{const list=d.services||[],put=(i:number,v:Partial<VenueService>)=>setD({services:list.map((s,j)=>j===i?{...s,...v}:s)});return <>
    {/* «Услуги» of a car place (lib/venue-services.ts): the guest picks one, it holds the box for its minutes at its price. */}
    <EditHeading title={t('Услуги')}/>
    {list.map((s,i)=><View key={i}>
     <EditField label={t('Услуга {n}',{n:i+1})} value={s.name} onChange={v=>put(i,{name:v})} max={60} placeholder={t('Например, мойка кузова')}/>
     <EditCount title={t('Время')} value={s.minutes} text={minutesWords(s.minutes)} min={15} max={720} step={15} onChange={n=>put(i,{minutes:n})}/>
     <EditNumber title={t('Цена')} unit="₸" line={t('Легковая')} value={s.price} onChange={n=>put(i,{price:n})}/>
     {/* «Цена по классу машины»: 0 — как у легковой (lib/venue-services.ts servicePrice). */}
     <EditNumber title={t('Кроссовер')} unit="₸" line={t('0 — как легковая')} value={s.prices?.crossover||0} onChange={n=>put(i,{prices:{...s.prices,crossover:n}})}/>
     <EditNumber title={t('Джип, минивэн')} unit="₸" line={t('0 — как легковая')} value={s.prices?.suv||0} onChange={n=>put(i,{prices:{...s.prices,suv:n}})} last/>
     <EditButton line title={t('Убрать услугу')} onPress={()=>setD({services:list.filter((_,j)=>j!==i)})}/>
    </View>)}
    {!list.length&&!!SERVICE_STARTERS[d.type]&&<EditButton line title={t('Взять обычные услуги')} onPress={()=>setD({services:SERVICE_STARTERS[d.type]})}/>}
    {list.length<MAX_SERVICES&&<EditButton line title={t('Добавить услугу')} onPress={()=>setD({services:[...list,{name:'',minutes:30,price:3000}]})}/>}
    <EditNote text={t('Гость выбирает услугу, бокс занят на её время. Цена за час — для брони без услуги.')}/>
   </>;})()}
   {open==='prices'&&isAuto(d.type)&&(()=>{const total=Number(p.units?.total)||1,plan=bayPlan(d,total);return <View style={x.block}>
    {/* «Запись и живая очередь» (lib/bay-plan.ts): the first boxes take bookings, the rest are the queue. */}
    <Text style={x.label}>{t('Запись и очередь')}</Text>
    <EditSwitch icon="users" title={t('Самообслуживание')} line={plan.selfService?t('Записи нет, гости приезжают сами'):t('Мойщики на месте')} value={plan.selfService} onChange={v=>setD(v?{selfService:true}:{selfService:undefined})}/>
    {!plan.selfService&&<>
     <EditCount title={t('Боксов под запись')} line={t('Остальные — живая очередь')} value={plan.booked} text={t('{n} из {total}',{n:plan.booked,total})} min={0} max={total} onChange={n=>setD({bookedBays:n})}/>
     {plan.booked>0&&<EditChips label={t('Ждать опоздавшего')} value={plan.lateMinutes} options={LATE_CHOICES.map(n=>[n,t('{n} мин',{n})] as [number,string])} onChange={n=>setD({lateMinutes:n})}/>}
     {plan.booked>0&&<EditChips label={t('Как принимать запись')} value={plan.instant?1:0} options={[[1,t('Сразу')],[0,t('Заявкой')]]} onChange={n=>setD({instantConfirm:n?undefined:false})}/>}
     {plan.booked>0&&<Text style={x.hint}>{plan.instant?t('Гость выбирает свободное время, запись подтверждается сама.'):t('Гость оставляет заявку, а вы в «Постах» подтверждаете её или назначаете другое время.')}</Text>}
    </>}
    {(plan.selfService||plan.booked<total)&&<EditSwitch icon="eye" title={t('Показывать загрузку гостям')} line={plan.showLoad?t('Спросим про каждый бокс'):t('Гости видят только часы работы')} value={plan.showLoad} onChange={v=>setD({showLoad:v?undefined:false})} last/>}
    <EditNote text={plan.selfService?t('Гости видят посты и часы работы. Загрузка видна, только если её отмечают в «Постах».'):plan.booked<total?(plan.showLoad?t('Отмечайте боксы в «Постах»: гости видят свободные боксы и очередь.'):t('Гости видят «Живая очередь, без записи» и часы работы.')):t('Все боксы по записи. Уберите часть под живую очередь, если машины приезжают без записи.')}/>
   </View>;})()}
   {open==='prices'&&isBanquet(d.type)&&(()=>{const q=banquetPrice(draft);return <>
    {/* A hall is priced per guest with a least party; the service keeps it as the price of the slot (lib/listing-edit.ts). */}
    <View>
     <EditNumber title={t('На гостя')} unit="₸" value={q.perGuest} max={1000000} onChange={n=>setDraft(o=>withBanquetPrice(o,n,q.least))}/>
     <EditNumber title={t('Минимум гостей')} line={q.perGuest?t('Заказ от {v} ₸',{v:new Intl.NumberFormat('ru-RU').format(q.perGuest*q.least)}):undefined} value={q.least} max={1000} onChange={n=>setDraft(o=>withBanquetPrice(o,q.perGuest,Math.min(Math.max(1,n),o.capacity)))}/>
     <EditNumber title={t('Депозит')} unit="₸" value={r.deposit} onChange={n=>setR({deposit:n})} last/>
    </View>
    <EditField label={t('Меню')} value={d.menu||''} onChange={v=>setD({menu:v})} max={1500} placeholder={t('Бешбармак, казы, салаты, баурсаки, чай. Халяль. Свои напитки по согласованию.')} multiline/>
    <EditNote text={t('Гость видит меню до брони. Телефоны и ссылки не пишите.')}/>
   </>;})()}
   {open==='prices'&&!isVenue(d.type)&&<View>
    {/* Q-226: a price out of sense is said under its row before saving: no day price, an hour below 100 ₸ (a typo),
        the least hours dearer than the whole day. */}
    <EditNumber title={t('Сутки')} unit="₸" line={draft.price<100?t('Укажите цену суток: от 100 ₸.'):undefined} value={draft.price} onChange={n=>set({price:n})}/>
    <EditNumber title={t('Час')} unit="₸" line={hourLine(r.hourlyPrice,r.minHours,draft.price)} value={r.hourlyPrice} onChange={n=>setR({hourlyPrice:n})}/>
    {r.hourlyPrice>0&&<EditCount title={t('Минимум часов')} value={r.minHours} min={1} max={24} onChange={n=>setR({minHours:n})}/>}
    <EditNumber title={t('Ночь')} unit="₸" line={r.nightlyPrice>0&&draft.price>0&&r.nightlyPrice<draft.price?t('Ночь дешевле суток: гость возьмёт {from}–{to} за {night} вместо {day}. Поставьте цену ночи не ниже суток или 0.',{from:r.checkinTime||'14:00',to:r.checkoutTime||'12:00',night:new Intl.NumberFormat('ru-RU').format(r.nightlyPrice)+' ₸',day:new Intl.NumberFormat('ru-RU').format(draft.price)+' ₸'}):t('Заезд с {from}, выезд до {to} утром · 0 — без ночной',{from:r.checkinTime||'14:00',to:r.checkoutTime||'12:00'})} lines={3} value={r.nightlyPrice} onChange={n=>setR({nightlyPrice:n})}/>
    <EditNumber title={t('Депозит')} unit="₸" value={r.deposit} onChange={n=>setR({deposit:n})} last/>
   </View>}
   {open==='prices'&&<>
    {/* «Предоплата или оплата при заселении» (lib/prepay.ts): a new place is paid at the door until five completed stays. */}
    {/* Q-762: while prepayment is locked, the reason stands above the grey chips, read before a tap. */}
    {prepayState(r.prepayPercent,Number(p.prepay?.completed)||0).left>0&&<EditNote text={prepayNote(prepayState(r.prepayPercent,Number(p.prepay?.completed)||0))}/>}
    <EditChips label={t('Как гость платит')} value={r.prepayPercent} options={PREPAY_CHOICES.map(n=>[n,n?t('Предоплата {n}%',{n}):isVenue(d.type)?t('На месте'):t('При заселении')] as [number,string])} disabled={prepayState(r.prepayPercent,Number(p.prepay?.completed)||0).left>0} onChange={n=>setR({prepayPercent:n})}/>
    {!prepayState(r.prepayPercent,Number(p.prepay?.completed)||0).left&&<EditNote text={prepayNote(prepayState(r.prepayPercent,Number(p.prepay?.completed)||0))}/>}
    {/* «Скидка постоянного гостя» (lib/rental-policy.ts): a guest who already stayed books again in the app, not by phone. */}
    <EditChips label={t('Скидка постоянным гостям')} value={r.repeatDiscount} options={REPEAT_CHOICES.map(n=>[n,n?'−'+n+'%':t('Нет')] as [number,string])} onChange={n=>setR({repeatDiscount:n})}/>
    <EditNote text={isVenue(d.type)?t('Гость, который уже был у вас, забронирует снова через приложение, а не по телефону.'):t('Гость, который уже жил у вас, забронирует снова через приложение, а не по телефону.')}/>
   </>}
   {open==='checkin'&&<>
    {!isVenue(d.type)&&<View style={x.pair}><View style={x.half}><EditField label={t('Заезд с')} value={r.checkinTime} onChange={v=>setR({checkinTime:v})} max={5} placeholder="14:00" keyboard="numbers-and-punctuation"/></View><View style={x.half}><EditField label={t('Выезд до')} value={r.checkoutTime} onChange={v=>setR({checkoutTime:v})} max={5} placeholder="12:00" keyboard="numbers-and-punctuation"/></View></View>}
    {/* A car comes to its box: nothing to enter. A bath or a hall is opened by its administrator, never «хозяин». */}
    {!isAuto(d.type)&&<EditChips label={isVenue(d.type)?t('Как гости попадут внутрь'):t('Как гость получит ключи')} value={d.checkinMethod} options={isVenue(d.type)?[['meet',t('Встречает администратор')],['lockbox',checkinMethods.lockbox],['smartlock',checkinMethods.smartlock]]:Object.entries(checkinMethods) as [string,string][]} onChange={id=>setD({checkinMethod:id})}/>}
    <View><EditNumber title={isAuto(d.type)?t('Перерыв между машинами'):isVenue(d.type)?t('Перерыв между бронями'):t('Уборка между гостями')} unit={t('мин')} value={draft.cleaningMinutes} max={1440} onChange={n=>set({cleaningMinutes:n})} last/></View>
    {!!call&&!!p.id&&<>
     <EditField label={isAuto(d.type)?t('Как подъехать'):isVenue(d.type)?t('Инструкция для входа'):t('Инструкция для заселения')} value={access} onChange={setAccess} max={2500} placeholder={isAuto(d.type)?t('Въезд с улицы Ломова, боксы справа, администратор в первом боксе'):isVenue(d.type)?t('Вход со двора, звонок у двери, администратор встретит'):t('Подъезд 2, код домофона 45, ключ в сейфе у двери, код 1234')} multiline/>
     <EditNote text={accessState&&accessState!=='…'?accessState:p.access_version>0?t('Инструкция уже сохранена. Новая заменит её.'):isVenue(d.type)?t('Её увидят только гость перед приходом и исполнитель на уборке. Хранится зашифрованной.'):t('Её увидят только гость перед заездом и исполнитель на уборке. Хранится зашифрованной.')} tone={accessState&&accessState!=='…'?'error':undefined}/>
    </>}
   </>}
   {open==='rules'&&<>
    {/* The rules are strict words: what is allowed is said as a fact («Питомцы разрешены»), parties are not offered. */}
    <EditChips many value={(['pets','smoking'] as const).filter(k=>d[k])} options={([['pets',t('Питомцы разрешены')],['smoking',t('Курение разрешено')]] as ['pets'|'smoking',string][]).filter(([k])=>!isVenue(d.type)||k==='smoking')} onChange={k=>setD({[k]:!d[k]})}/>
    <EditField label={t('Правила и возврат депозита')} value={r.houseRules} onChange={v=>setR({houseRules:v})} max={2500} placeholder={isAuto(d.type)?t('Ценные вещи заберите из машины. Депозит вернём после осмотра бокса.'):isVenue(d.type)?t('Свои продукты по согласованию. Депозит вернём после осмотра в тот же день.'):t('Тишина после 23:00. Депозит вернём в день выезда после проверки.')} multiline/>
    <EditNote text={t('Не пишите здесь коды замков и личные контакты.')}/>
   </>}
   {!!error&&<EditNote text={error} tone="error"/>}
  </EditSheet>;
 }

 // Q-591: «на проверке» comes from the server (review_pending) as soon as the screen opens, not only after a press.
 const waiting=sent||!!p.review_pending;
 // Q-306: a home with a booking ahead is not removed (the server says 409 after the swipe): say it before, without the swipe.
 const nowSec=Math.floor(Date.now()/1000),aheadAll=bookings.filter(b=>b.property_id===p.id&&Number(b.occupied_until||b.end)>nowSec&&(b.status==='confirmed'||(b.status==='requested'&&Number(b.expires_at||0)>nowSec))).sort((a,b)=>Number(a.start)-Number(b.start));
 const ahead=aheadAll[0];
 // Q-998: every booking ahead is named («31 декабря, 2 января»), not only the nearest one.
 const aheadMany=aheadAll.length>1,aheadWhen=[...new Set(aheadAll.slice(0,4).map(b=>dateText(Number(b.start)*1000,{timeZone:'Asia/Almaty',day:'numeric',month:'long'})))].join(', ')+(aheadAll.length>4?' …':'');
 const hiddenAhead=!base.published?aheadWhen:'';
 const status=base.published?(p.address_check?{dot:editDot.wait,text:t('Адрес на проверке: новые гости пока не видят')}:unmapped?{dot:editDot.missing,text:t('Не на карте: поставьте метку в «Адрес»')}:{dot:editDot.ok,text:t('Гости видят на карте')})
  :waiting?{dot:editDot.wait,text:t('На проверке у администратора. Покажется гостям сам после одобрения.')}:{dot:editDot.off,text:hiddenAhead?(aheadMany?t('Скрыто от гостей · брони {when} остаются',{when:hiddenAhead}):t('Скрыто от гостей · бронь {when} остаётся',{when:hiddenAhead})):t('Скрыто от гостей')};
 const venue=isVenue(base.details.type);
 const extra:{key:Sub;icon:MenuIcon;title:string;line:string}[]=[
  ...(p.id&&call&&unitKinds.includes(base.details.type)?[{key:'rooms' as Sub,icon:'building' as MenuIcon,title:t(unitWords(base.details.type).title),line:roomsLine(p)}]:[]),
  /* Q-167: a car place has boxes («Посты»), not halls. */...(p.id&&call&&(venue||!!p.venue)&&!isAuto(base.details.type)?[{key:'halls' as Sub,icon:'building' as MenuIcon,title:t('Залы'),line:p.venue?t('{title} · залов: {halls}',{title:p.venue.title,halls:p.venue.halls}):t('Один зал')}]:[]),
  // The person on shift is named here, in the settings of the object, and nowhere else.
  // «Посты» of a car place (lib/bays.ts): the boxes marked by the person on shift, here for the owner too.
  ...(p.id&&isAuto(base.details.type)?[{key:'posts' as Sub,icon:'calendar' as MenuIcon,title:t('Посты'),line:t('Боксы и очередь сейчас')}]:[]),
  ...(p.id?[{key:'staff' as Sub,icon:'user' as MenuIcon,title:t('Сотрудники'),line:p.staff_name||t('Не назначены')}]:[]),
  // D-068: «Постоянный исполнитель» and the document are rows of the object's «Настройки»; here only what is not there.
  ...(p.id&&!isVenue(base.details.type)?[{key:'calendars' as Sub,icon:'calendar' as MenuIcon,title:t('Календари площадок'),line:t('Airbnb, Booking, Суточно')}]:[]),
 ];
 const aheadText=ahead?t('Есть бронь {when}. Сначала отмените её: «Открыть бронь» → «Ещё» → «Отменить бронь», затем удалите.',{when:dateText(Number(ahead.start)*1000,{timeZone:'Asia/Almaty',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}):'';
 return <EditSheet title={base.title||t('Без названия')} onBack={onClose} onClose={onClose} busy={busy}
  menu={onRemove?[{title:isVenue(base.details.type)?t('Удалить объект'):t('Удалить жильё'),icon:'trash',danger:true,onPress:()=>{setConfirm(true);setRemoveError('');}}]:undefined}
  foot={hideAsk&&ahead&&!confirm?<View style={x.confirm}>
   <Text style={x.confirmText}><Text style={x.strong}>{t('Скрыть от гостей?')} </Text>{aheadMany?t('Брони {when} остаются, новых заявок не будет.',{when:aheadWhen}):t('Бронь {when} остаётся, новых заявок не будет.',{when:aheadWhen})}</Text>
   <SwipeConfirm label={t('Проведите, чтобы скрыть')} disabled={busy} onConfirm={()=>{setHideAsk(false);void commit({...(held?draft:base),published:false},'publish');}}/>
   <EditButton line title={t('Не скрывать')} disabled={busy} onPress={()=>setHideAsk(false)}/>
  </View>:confirm?<View style={x.confirm}>
   <Text style={x.confirmText}><Text style={x.strong}>{t('Удалить «{title}»?',{title:base.title||t('без названия')})} </Text>{t('Гости больше его не увидят. Если по нему были брони, история броней и оплат сохранится.')}</Text>
   {!!aheadText&&<EditNote text={aheadText} tone="error"/>}
   {/* Q-487: the booking that holds the removal is one tap away, not to be looked for in «Лента дел». */}
   {!!ahead&&!!onOpenBooking&&<EditButton title={t('Открыть бронь')} disabled={busy} onPress={()=>onOpenBooking(String(ahead.id))}/>}
   {!!removeError&&<EditNote text={removeError} tone="error"/>}
   {!ahead&&<SwipeConfirm key={removeError} label={t('Проведите, чтобы удалить')} disabled={busy} onConfirm={()=>void remove()}/>}
   <EditButton line title={t('Не удалять')} disabled={busy} onPress={()=>{setConfirm(false);setRemoveError('');}}/>
  </View>:undefined}>
  {/* D-044: the photos first — the cover and «Камера» / «Галерея»; why to add more in one line under them. */}
  <View style={x.photoRow}>
   <Pressable accessibilityRole="button" accessibilityLabel={base.photos.length?t('Обложка · все фото'):t('Фото: добавить')} onPress={()=>go('photos')} style={({pressed})=>[x.cover,pressed&&{opacity:.7}]}>
    {base.photos[0]?<Photo id={base.photos[0]} alt={t('Обложка')} fill/>:null}
    <View style={x.coverTag}><Text style={x.coverTagText}>{base.photos.length?t('Обложка'):t('Нет фото')}</Text></View>
   </Pressable>
   {([[true,'camera',t('Камера')],[false,'plus',t('Галерея')]] as [boolean,string,string][]).map(([camera,icon,label])=><Pressable key={icon} accessibilityRole="button" accessibilityLabel={camera?t('Снять фото камерой'):t('Добавить фото из галереи')} disabled={base.photos.length>=8||busy} onPress={()=>{pendingPick.current=camera;go('photos');}} style={({pressed})=>[x.photoTile,(pressed||base.photos.length>=8)&&{opacity:.6}]}>
    {camera?<Image source={menuIcons.camera} style={x.photoIcon} accessibilityElementsHidden importantForAccessibility="no"/>:<Text style={x.thumbPlus}>+</Text>}
    <Text style={x.photoTileText}>{label}</Text>
   </Pressable>)}
  </View>
  {/* D-068: under the photos how ready the listing is and what to add, not only the count of photos. */}
  {(()=>{const miss=EDIT_STEPS.filter(s=>stepNeeds(base,s.key)||(s.key==='place'&&unmapped)),few=base.photos.length<5?5-base.photos.length:0,
    ok=EDIT_STEPS.length-miss.length-(few&&!miss.some(s=>s.key==='photos')?1:0),pct=Math.round(ok/EDIT_STEPS.length*100);
   // Q-852: an address written but not found on the map lacks only its pin, so the line asks for the pin, not the address.
   const pinOnly=(k:string)=>k==='place'&&unmapped&&!stepNeeds(base,'place');
   const lack=[...(few?[t('{n} фото',{n:few})]:[]),...miss.filter(s=>s.key!=='photos').map(s=>pinOnly(s.key)?t('метку на карте'):stepTitle(base.details.type,s.key).toLowerCase())];
   const ask=lack.length===1&&miss.length===1&&pinOnly(miss[0].key)&&!few?t('Поставьте метку на карте — гости выбирают чаще'):lack.length?t('Добавьте {list} — гости выбирают чаще',{list:lack.join(' и ')}):'';
   return <View style={x.readyMain} accessible accessibilityLabel={t('Объявление готово на {pct}%',{pct})+(ask?'. '+ask:'')}>
    <Text style={x.readyTitle}>{t('Объявление готово на {pct}%',{pct})}</Text>
    <View style={x.bar}><View style={[x.barFill,{width:`${pct}%`}]}/></View>
    <Text style={x.readyLine}>{ask||t('{n} фото из 8',{n:base.photos.length})}</Text>
   </View>;})()}
  <View>
   {/* Q-591: while the check is pending the switch does not send anything: the line says why, on two lines. */}
   <EditSwitch icon="eye" title={t('Показывать гостям')} line={status.text} lines={2} dot={status.dot} value={base.published} disabled={busy||(waiting&&!base.published)} onChange={v=>{if(waiting&&!base.published&&v)return;if(!v&&ahead){setHideAsk(true);return;}void commit({...(held?draft:base),published:v},'publish');}} last/>
  </View>
  {!!done&&!error&&<EditNote text={done} tone="done"/>}
  {!!error&&<View style={x.block}><EditNote text={fix?t('Не сохранилось: {error} Заполните это, и сохранится всё вместе.',{error}):t('Не сохранилось: {error}',{error})} tone="error"/>{!!fix&&<Pressable accessibilityRole="button" onPress={()=>go(fix)} hitSlop={8}><Text style={x.link}>{t('Заполнить')} ›</Text></Pressable>}</View>}
  <Text style={x.groupTitle}>{t('Для гостей')}</Text>
  <View>{EDIT_STEPS.filter(s=>s.key!=='photos').map((s,i,list)=>{const needs=stepNeeds(base,s.key)||(s.key==='place'&&unmapped)||fix===s.key,soon=next===s.key;
   // D-068: the value whole under the name; the description is its own text, not «Есть».
   const value=s.key==='place'&&unmapped?t('Нет метки на карте'):s.key==='text'&&base.description.trim().length>=80?base.description.trim():stepLine(base,s.key);
   return <EditRow key={s.key} icon={ICONS[s.key]} title={stepTitle(base.details.type,s.key)} line={value} dot={needs?editDot.missing:soon?editDot.wait:false} label={[stepTitle(base.details.type,s.key)+': '+stepLine(base,s.key),s.key==='place'&&unmapped?t('нет метки на карте'):needs?t('нужно заполнить'):''].filter(Boolean).join(', ')} onPress={()=>go(s.key)} last={i===list.length-1} stacked/>;})}</View>
  {extra.length>0&&<Text style={x.groupTitle}>{t('Работа')}</Text>}
  {extra.length>0&&<View style={x.group}>
   {extra.map((row,i)=><EditRow key={row.key} icon={row.icon} title={row.title} line={row.line} onPress={()=>{setDone('');setSub(row.key);}} last={i===extra.length-1} stacked/>)}
  </View>}
 </EditSheet>;
}
const x=StyleSheet.create({
 block:{gap:8,paddingVertical:8},
 ready:{borderWidth:1,borderColor:C.line,borderRadius:16,padding:12,gap:8,marginTop:12},
 readyMain:{gap:8,paddingVertical:12},
 readyHead:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:8},
 readyTitle:{...type.body,color:C.ink,fontWeight:'700',flex:1},readyCount:{...type.label,color:C.muted},
 bar:{height:4,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},barFill:{height:4,borderRadius:2,backgroundColor:C.ink},
 readyLine:{...type.label,color:C.muted},
 strip:{gap:8,paddingVertical:12},
 thumb:{width:72,height:72,borderRadius:12,overflow:'hidden',backgroundColor:C.line},
 thumbAdd:{backgroundColor:'transparent',borderWidth:1,borderColor:C.line,borderStyle:'dashed',alignItems:'center',justifyContent:'center'},
 thumbPlus:{fontSize:22,color:C.ink,lineHeight:24},
 photoRow:{flexDirection:'row',gap:8,marginTop:4},
 cover:{flex:2,height:112,borderRadius:12,overflow:'hidden',backgroundColor:C.line,justifyContent:'flex-end'},
 coverTag:{position:'absolute',left:8,bottom:8,paddingHorizontal:8,paddingVertical:2,borderRadius:999,backgroundColor:C.ink},coverTagText:{...type.caption,color:C.onAccent,fontWeight:'600'},
 photoTile:{flex:1,height:112,borderRadius:12,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',gap:4},
 photoIcon:{width:24,height:24,tintColor:C.ink},photoTileText:{...type.caption,color:C.ink,fontWeight:'600'},
 photoHint:{...type.caption,color:C.muted,marginTop:8},thumbText:{...type.label,color:C.muted},
 groupTitle:{...type.label,color:C.muted,fontWeight:'600',textTransform:'uppercase',letterSpacing:.5,marginTop:16,marginBottom:2},
 label:{...type.label,color:C.ink,fontWeight:'600'},hint:{...type.label,color:C.muted,fontWeight:'400'},
 pair:{flexDirection:'row',gap:12},half:{flex:1},
 group:{marginTop:12,borderTopWidth:8,borderTopColor:C.bg,marginHorizontal:-16,paddingHorizontal:16},
 link:{...type.label,color:C.ink,fontWeight:'600'},
 confirm:{gap:12},confirmText:{...type.label,color:C.ink},strong:{fontWeight:'600'},
});
