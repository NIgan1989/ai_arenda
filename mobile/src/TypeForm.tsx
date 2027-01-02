import {t} from '../../lib/i18n';
// «Анкета типа» (thread «Сделать формы под каждый тип жилья», 2026-11-28): step 2 of adding a place. The kind is known
// by now, so the form shows only its own sections: a home its size, day prices and keys; a hotel its room types; a bath
// its hours and heating; a hall its halls, price per guest and menu; a field or a table how many alike; a car place its
// boxes and services. The AI filled what it read from the story, «Проверьте» marks what it only guessed.
import React from 'react';
import {Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {Stepper} from './SheetParts';
import {VenueHoursRows} from './VenueHours';
import {amenities,categoryAmenities,checkinMethods,isAuto,isBath,isVenue,kindCategory,unitKinds,unitWords} from '../../lib/listings';
import {cleaningGuessed,formKind,venueCleaningMinutes,MAX_HALLS,MAX_ROOM_TYPES,MAX_UNITS,type FormExtras} from '../../lib/listing-forms';
import {MAX_SERVICES} from '../../lib/venue-services';
import type {ListingDraft} from '../../lib/listing-draft';
const R=T.radius,H=T.control;
const digits=(n:number)=>new Intl.NumberFormat('ru-RU').format(n);
const minutesText=(m:number)=>m%60?(m>60?t('{h} ч {m} мин',{h:Math.floor(m/60),m:m%60}):t('{m} мин',{m})):t('{h} ч',{h:m/60});

type Props={draft:ListingDraft;extras:FormExtras;patch:(v:Partial<ListingDraft>)=>void;onExtras:(v:Partial<FormExtras>)=>void;guessed:(key:string)=>boolean;feeLine?:string};
export function TypeForm({draft:d,extras:x,patch,onExtras,guessed,feeLine}:Props){
 const form=formKind(d.type),car=isAuto(d.type),heated=isBath(d.type),category=kindCategory(d.type),words=unitWords(d.type);
 const any=(...keys:string[])=>keys.some(guessed);
 // The main sections stay open; the rest fold into one line each and open by a tap, one at a time (audit 2026-12-02:
 // step 2 was one long form). A section the AI only guessed opens by itself, so «Проверьте» is never hidden.
 const [opened,setOpened]=React.useState('');
 const FOLD=['amenities','rules','cleaning','entry','menu','prep','services'];
 // D-088: a home's folded sections are flat rows «название · что внутри ›», as Vestiaire's steps, not boxes in the sheet.
 const flat=form==='stay';
 const NOTE:Record<string,string>={entry:t('время, как гостю войти'),cleaning:t('кто готовит после гостя'),amenities:t('что есть в жилье'),rules:t('питомцы, курение')};
 const sec=(id:string,title:string,body:React.ReactNode,guess=false)=>{const fold=FOLD.includes(id)&&!guess,on=!fold||opened===id;
  if(flat&&fold)return <View key={id} style={f.flat}><Pressable accessibilityRole="button" accessibilityState={{expanded:on}} accessibilityLabel={title+(NOTE[id]?', '+NOTE[id]:'')} onPress={()=>setOpened(v=>v===id?'':id)} style={({pressed})=>[f.flatHead,pressed&&{opacity:.6}]}><View style={f.grow1}><Text accessibilityRole="header" style={f.secTitle}>{title}</Text>{!!NOTE[id]&&!on&&<Text style={f.hint}>{NOTE[id]}</Text>}</View><Text style={f.secChev}>{on?'⌄':'›'}</Text></Pressable>{on&&<View style={f.flatBody}>{body}</View>}</View>;
  return <View key={id} style={flat?f.flatOpen:f.sec}>{fold?<Pressable accessibilityRole="button" accessibilityState={{expanded:on}} onPress={()=>setOpened(v=>v===id?'':id)} style={({pressed})=>[f.secHead,pressed&&{opacity:.6}]}><Text accessibilityRole="header" style={[f.secTitle,f.grow1]}>{title}</Text><Text style={f.secChev}>{on?'⌃':'⌄'}</Text></Pressable>:<Text accessibilityRole="header" style={f.secTitle}>{title}{guess?<Text style={f.guess}>{'  '}{t('Проверьте')}</Text>:null}</Text>}{on&&body}</View>;};
 const money=(label:string,value:number,onChange:(v:number)=>void,max=10000000)=><View style={f.tile} key={label}><Text style={f.label}>{label}</Text><TextInput accessibilityLabel={label} style={f.value} keyboardType="number-pad" returnKeyType="done" value={value?digits(value):''} placeholder="0" placeholderTextColor={C.muted} onChangeText={v=>onChange(Math.min(max,Number(v.replace(/[^\d]/g,''))||0))}/></View>;
 // The size of the home only as the owner said it (Q-022, Q-593): a default «5 этажей» looks like a filled field.
 const SAID=['area','floor','floors'];
 const num=(key:keyof ListingDraft,label:string,max=10000000)=>money(label,SAID.includes(key)&&!d.known.includes(key)?0:Number(d[key])||0,v=>patch({[key]:v} as Partial<ListingDraft>),max);
 const text=(label:string,value:string,onChange:(v:string)=>void,max=120,placeholder='')=><View style={f.field} key={label}><Text style={f.label}>{label}</Text><TextInput accessibilityLabel={label} style={f.input} value={value} maxLength={max} placeholder={placeholder} placeholderTextColor={C.muted} onChangeText={onChange}/></View>;
 const chip=(key:string,label:string,on:boolean,onPress:()=>void,radio=false)=><Pressable key={key} accessibilityRole={radio?'radio':'checkbox'} accessibilityState={{checked:on}} onPress={onPress} style={[f.chip,on&&f.chipOn]}><Text style={[f.chipText,on&&f.chipTextOn]}>{on&&!radio?'✓ ':''}{label}</Text></Pressable>;
 const link=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({pressed})=>[f.link,pressed&&{opacity:.55}]}><Text style={f.linkText}>{label}</Text></Pressable>;
 const remove=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={({pressed})=>pressed&&{opacity:.55}}><Text style={f.remove}>{t('Убрать')}</Text></Pressable>;
 const guests=(label:string,max=50,step=1)=><Stepper label={label} value={d.capacity} text={String(d.capacity)} min={1} max={max} step={step} onChange={v=>patch({capacity:v,beds:Math.max(d.beds,v)})}/>;

 const amenityList=sec('amenities',form==='bath'?t('Что внутри'):form==='hall'?t('Для праздника'):form==='stay'||form==='rooms'?t('Удобства'):t('Что есть'),<View style={f.chips}>{categoryAmenities[category].map(id=>{const on=d.amenities.includes(id);return chip(id,amenities[id],on,()=>patch({amenities:on?d.amenities.filter(a=>a!==id):[...d.amenities,id]}));})}</View>);
 const rules=form==='stay'||form==='rooms'?sec('rules',t('Правила'),<View style={f.chips}>{chip('pets',d.pets?t('Питомцы разрешены'):t('Без питомцев'),d.pets,()=>patch({pets:!d.pets}))}{chip('smoking',d.smoking?t('Курение разрешено'):t('Курение запрещено'),d.smoking,()=>patch({smoking:!d.smoking}))}</View>,any('pets','smoking')):form==='bath'?sec('rules',t('Правила'),<View style={f.chips}>{chip('smoking',d.smoking?t('Курение разрешено'):t('Курение запрещено'),d.smoking,()=>patch({smoking:!d.smoking}))}</View>):null;
 // Who cleans after the guests: an executor of the service for a fee, or the place's own people.
 const cleaning=sec('cleaning',form==='rooms'||form==='stay'?t('Уборка'):t('Уборка и персонал'),<>
  <View style={f.chips} accessibilityRole="radiogroup">{chip('service',t('Исполнитель сервиса'),!d.ownStaff,()=>patch({ownStaff:false}),true)}{chip('own',t('Свой персонал'),d.ownStaff,()=>patch({ownStaff:true}),true)}</View>
  {!d.ownStaff?<><View style={f.grid}>{num('cleaningFee',t('Уборка после гостя, ₸'),1000000)}</View>{cleaningGuessed(d)&&<Text style={f.hint}>{isVenue(d.type)?t('Проверьте: цена уборки {m} мин по сетке сервиса',{m:venueCleaningMinutes(d)}):t('Проверьте: цена по сетке сервиса для {n} комн.',{n:d.rooms||1})}</Text>}</>:<Text style={f.hint}>{t('Сервис не ищет исполнителей: после гостей готовят ваши люди.')}</Text>}
 </>,guessed('ownStaff'));
 const hours=x.hours?<View key="hours" style={f.sec}><VenueHoursRows kind={d.type} value={x.hours} busy={false} cleaningMinutes={d.cleaningMinutes} onChange={v=>onExtras({hours:v})}/></View>:null;
 const entry=sec('entry',t('Заезд и ключи'),<>
  <View style={f.grid}><View style={f.half}>{text(t('Заезд с'),d.checkinTime,v=>patch({checkinTime:v}),5,'14:00')}</View><View style={f.half}>{text(t('Выезд до'),d.checkoutTime,v=>patch({checkoutTime:v}),5,'12:00')}</View></View>
  <Text style={f.label}>{t('Как гость получит ключи')}</Text>
  <View style={f.chips}>{Object.entries(checkinMethods).filter(([id])=>form==='rooms'||id!=='reception').map(([id,label])=>chip(id,label,d.checkinMethod===id,()=>patch({checkinMethod:id}),true))}</View>
 </>,any('checkinMethod'));

 if(form==='rooms'){const put=(i:number,v:Partial<FormExtras['roomTypes'][number]>)=>onExtras({roomTypes:x.roomTypes.map((r,j)=>j===i?{...r,...v}:r)});
  return <View style={f.list}>
   {sec('rooms',t('Номера'),<>
    <Text style={f.hint}>{t('Одна строка на одинаковые номера. Гость увидит, сколько из них свободно.')}</Text>
    {x.roomTypes.map((r,i)=><View key={i} style={f.item}>
     <View style={f.itemHead}><View style={f.grow}>{text(t('Название номера'),r.name,v=>put(i,{name:v}),60,t('Стандарт, Люкс…'))}</View>{x.roomTypes.length>1&&remove(t('Убрать номер «{v}»',{v:r.name}),()=>onExtras({roomTypes:x.roomTypes.filter((_,j)=>j!==i)}))}</View>
     <View style={f.grid}><View style={f.half}><Stepper label={t('Таких номеров')} value={r.count} text={String(r.count)} min={1} max={MAX_UNITS} onChange={v=>put(i,{count:v})}/></View><View style={f.half}><Stepper label={t('Гостей в номере')} value={r.capacity} text={String(r.capacity)} min={1} max={20} onChange={v=>put(i,{capacity:v})}/></View></View>
     <View style={f.grid}>{money(t('Сутки, ₸'),r.price,v=>put(i,{price:v}))}</View>
    </View>)}
    {x.roomTypes.length<MAX_ROOM_TYPES&&link(t('+ Добавить тип номера'),()=>onExtras({roomTypes:[...x.roomTypes,{name:'',count:1,capacity:2,price:0}]}))}
   </>,any('price','capacity'))}
   {entry}{cleaning}{amenityList}{rules}
  </View>;}

 if(form==='hall'){const put=(i:number,v:Partial<FormExtras['halls'][number]>)=>onExtras({halls:x.halls.map((h,j)=>j===i?{...h,...v}:h)});
  return <View style={f.list}>
   {sec('halls',t('Залы'),<>
    {x.halls.map((h,i)=><View key={i} style={f.item}>
     <View style={f.itemHead}><View style={f.grow}>{text(t('Название зала'),h.name,v=>put(i,{name:v}),60,t('Большой зал'))}</View>{x.halls.length>1&&remove(t('Убрать зал «{v}»',{v:h.name}),()=>onExtras({halls:x.halls.filter((_,j)=>j!==i)}))}</View>
     {/* Typed, not stepped by ten from 2 (Q-839): 100, 120 or 150 guests in one go. */}
     <View style={f.grid}>{money(t('Вмещает гостей'),h.capacity,v=>{put(i,{capacity:v});if(i===0&&v>0)patch({capacity:v,beds:Math.max(d.beds,v)});},1000)}</View>
    </View>)}
    {x.halls.length<MAX_HALLS&&link(t('+ Добавить зал'),()=>onExtras({halls:[...x.halls,{name:'',capacity:50}]}))}
   </>,any('capacity'))}
   {sec('prices',t('Цена'),<><View style={f.grid}>{num('price',t('На гостя, ₸'),1000000)}{num('leastGuests',t('Минимум гостей'),1000)}</View><View style={f.grid}>{num('deposit',t('Депозит, ₸'))}</View></>,any('price'))}
   {hours}
   {sec('menu',t('Меню'),<TextInput accessibilityLabel={t('Меню')} multiline scrollEnabled={false} style={[f.input,f.area]} value={x.menu} maxLength={1500} placeholder={t('Салаты, бешбармак, горячее, десерт…')} placeholderTextColor={C.muted} onChangeText={v=>onExtras({menu:v})}/>)}
   {amenityList}{cleaning}
  </View>;}

 if(form==='auto'){const list=x.services,put=(i:number,v:Partial<FormExtras['services'][number]>)=>onExtras({services:list.map((s,j)=>j===i?{...s,...v}:s)});
  return <View style={f.list}>
   {sec('bays',t('Боксы'),<>
    <Stepper label={t('Всего боксов')} value={x.units} text={String(x.units)} min={1} max={MAX_UNITS} onChange={v=>onExtras({units:v,bookedBays:Math.min(x.bookedBays,v)})}/>
    <View style={f.chips} accessibilityRole="radiogroup">{chip('staffed',t('С мойщиками'),!x.selfService,()=>onExtras({selfService:false}),true)}{chip('self',t('Самообслуживание'),x.selfService,()=>onExtras({selfService:true}),true)}</View>
    {!x.selfService&&<Stepper label={t('Из них по записи')} value={x.bookedBays} text={x.bookedBays?t('{n} из {total}',{n:x.bookedBays,total:x.units}):t('нет, только очередь')} min={0} max={x.units} onChange={v=>onExtras({bookedBays:v})}/>}
    <Text style={f.hint}>{x.selfService?t('Без записи: гость видит посты и часы работы.'):t('Остальные боксы — живая очередь. Гость видит загрузку.')}</Text>
   </>)}
   {sec('services',t('Услуги'),<>
    {list.map((s,i)=><View key={i} style={f.item}>
     <View style={f.itemHead}><View style={f.grow}>{text(t('Услуга'),s.name,v=>put(i,{name:v}),60,t('Например, мойка кузова'))}</View>{list.length>1&&remove(t('Убрать услугу «{v}»',{v:s.name}),()=>onExtras({services:list.filter((_,j)=>j!==i)}))}</View>
     <Stepper label={t('Длится')} value={s.minutes} text={minutesText(s.minutes)} min={15} max={720} step={15} onChange={v=>put(i,{minutes:v})}/>
     {/* A price for each kind of car (2026-11-28, owner): a crossover and a jeep take longer; 0 is the price of a car. */}
     <View style={f.grid}>{money(t('Легковая'),s.price,v=>put(i,{price:v}),1000000)}{money(t('Кроссовер'),s.prices?.crossover||0,v=>put(i,{prices:{...s.prices,crossover:v||undefined}}),1000000)}{money(t('Джип, минивэн'),s.prices?.suv||0,v=>put(i,{prices:{...s.prices,suv:v||undefined}}),1000000)}</View>
    </View>)}
    {list.length<MAX_SERVICES&&link(t('+ Добавить услугу'),()=>onExtras({services:[...list,{name:'',minutes:30,price:0}]}))}
    <Text style={f.hint}>{t('Цены в тенге. Пусто у кроссовера или джипа — как у легковой.')}</Text>
   </>,!list.length)}
   {hours}{amenityList}
  </View>;}

 if(form==='bath'||form==='hourly'){const many=unitKinds.includes(d.type);
  return <View style={f.list}>
   {many&&sec('units',t(words.title),<Stepper label={t(words.count)} value={x.units} text={String(x.units)} min={1} max={MAX_UNITS} onChange={v=>onExtras({units:v})}/>)}
   {sec('prices',t('Гости и цена'),<>
    {!car&&guests(category==='sport'?t('Игроков'):t('Вмещает гостей'))}
    <View style={f.grid}>{num('hourlyPrice',t('Час, ₸'))}<View style={f.half}><Stepper label={t('Минимум часов')} value={d.minHours} text={t('{n} ч',{n:d.minHours})} min={1} max={24} onChange={v=>patch({minHours:v})}/></View></View>
    {form==='bath'&&<View style={f.grid}>{num('includedGuests',t('Гостей в цене · 0 — все'),50)}{num('extraGuestPrice',t('Доплата за гостя в час, ₸'),1000000)}</View>}
    <View style={f.grid}>{num('deposit',t('Депозит, ₸'))}</View>
   </>,any('capacity','hourlyPrice','minHours'))}
   {hours}
   {heated&&sec('prep',t('Подготовка'),<>
    <Stepper label={t('Затопить заранее')} value={d.prepMinutes||0} text={d.prepMinutes?minutesText(d.prepMinutes):t('не нужно')} min={0} max={360} step={30} onChange={v=>patch({prepMinutes:v})}/>
    <Text style={f.hint}>{t('Напомню затопить вовремя и не приму бронь, если до гостей осталось меньше.')}</Text>
   </>,guessed('prepMinutes'))}
   {amenityList}{rules}{cleaning}
  </View>;}

 // A home: a flat, a studio, a room, a house, a guest house.
 const house=d.type==='house'||d.type==='guesthouse',single=d.type==='room'||d.type==='studio';
 // D-043: the size and the prices of a home as rows «название — значение» (Rover, Klook): counters in the row, the
 // number typed at the right end, «—» or «не сдаю» instead of a zero.
 const plain=(id:string,title:string,body:React.ReactNode,guess=false)=><View key={id} style={f.plain}><Text accessibilityRole="header" style={f.caps}>{title}{guess?<Text style={f.guess}>{'  '}{t('Проверьте')}</Text>:null}</Text>{body}</View>;
 const count=(label:string,value:number,min:number,max:number,onChange:(v:number)=>void)=><View key={label} style={f.line}><Text style={f.lineLabel}>{label}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={t('{label}: меньше',{label})} disabled={value<=min} onPress={()=>onChange(Math.max(min,value-1))} style={[f.round,value<=min&&f.dim]}><Text style={f.roundText}>−</Text></Pressable>
  <Text accessibilityLiveRegion="polite" style={f.count}>{value}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={t('{label}: больше',{label})} disabled={value>=max} onPress={()=>onChange(Math.min(max,value+1))} style={[f.round,value>=max&&f.dim]}><Text style={f.roundText}>+</Text></Pressable>
 </View>;
 // D-102: a number typed in a box with its name over it and the unit inside; bare is the box's input alone.
 const bare=(key:keyof ListingDraft,label:string,max:number,empty='0')=>{const value=SAID.includes(key)&&!d.known.includes(key)?0:Number(d[key])||0;
  return <TextInput accessibilityLabel={label} style={f.boxInput} keyboardType="number-pad" returnKeyType="done" value={value?digits(value):''} placeholder={empty} placeholderTextColor={C.muted} onChangeText={v=>patch({[key]:Math.min(max,Number(v.replace(/[^\d]/g,''))||0)} as Partial<ListingDraft>)}/>;};
 const box=(key:keyof ListingDraft,label:string,max:number,unit='',note='',empty='0')=><View key={String(key)} style={f.half}>
  <View style={f.boxHead}><Text style={f.boxName}>{label}</Text>{!!note&&<Text numberOfLines={1} style={f.hint}>{note}</Text>}</View>
  <View style={f.boxRow}>{bare(key,label,max,empty)}{!!unit&&<Text style={f.unit}>{unit}</Text>}</View>
 </View>;
 return <View style={f.list}>
  {plain('size',t('Размер'),<>
   {!single&&count(t('Комнаты'),d.rooms,1,20,v=>patch({rooms:v}))}
   {count(t('Гостей'),d.capacity,1,50,v=>patch({capacity:v,beds:Math.max(d.beds,v)}))}
   {/* D-102: the area and the floor as two named fields side by side, «Этаж 3 из 9» instead of three boxes «м² / эт. / из». */}
   <View accessibilityLabel={house?t('Площадь и этажи'):t('Площадь и этаж')} style={f.pair}>{box('area',t('Площадь'),2000,t('м²'))}{house?box('floors',t('Этажей'),100):<View style={f.half}><View style={f.boxHead}><Text style={f.boxName}>{t('Этаж')}</Text></View><View style={f.boxRow}>{bare('floor',t('Этаж'),100,'3')}<Text style={f.unit}>{t('из')}</Text>{bare('floors',t('Этажей в доме'),100,'9')}</View></View>}</View>
  </>,any('rooms','capacity','area','floor'))}
  {plain('prices',t('Цены'),<>
   {/* D-102: a name over each field and ₸ inside it (Depop, Rover); «Час» and «Ночь» side by side. */}
   <View style={f.pair}>{box('price',t('Сутки'),10000000,'₸',t('обязательно'))}</View>
   <View style={f.pair}>{box('hourlyPrice',t('Час'),10000000,'₸','',t('не сдаю'))}{box('nightlyPrice',t('Ночь'),10000000,'₸','',t('не сдаю'))}</View>
   <View style={f.pair}>{box('deposit',t('Депозит'),10000000,'₸',t('вернёте после выезда'))}</View>
   {!!feeLine&&<Text style={[f.hint,f.lineNote]}>{feeLine}</Text>}
  </>,any('price'))}
  <Text accessibilityRole="header" style={[f.caps,f.more]}>{t('Ещё')}</Text>
  {entry}{cleaning}{amenityList}{rules}
 </View>;
}

const f=StyleSheet.create({
 list:{gap:12},
 sec:{borderRadius:R.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,padding:12,gap:12},
 secTitle:{color:C.ink,...type.body,fontWeight:'600'},secHead:{flexDirection:'row',alignItems:'center',minHeight:H.compact,gap:8},grow1:{flex:1},secChev:{...type.body,color:C.muted},guess:{color:C.warning,...type.caption,fontWeight:'600'},
 item:{gap:8,paddingTop:12,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.lineStrong},itemHead:{flexDirection:'row',alignItems:'flex-end',gap:12},grow:{flex:1,minWidth:0},
 grid:{flexDirection:'row',gap:8},half:{flex:1},
 tile:{flex:1,minHeight:76,padding:12,borderRadius:R.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,justifyContent:'space-between'},
 label:{color:C.muted,...type.caption,fontWeight:'600'},value:{color:C.ink,...type.subtitle,fontWeight:'600',padding:0,...(Platform.OS==='web'?({outlineStyle:'none'} as object):null)},
 field:{gap:4},input:{minHeight:H.field,borderRadius:R.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface,paddingHorizontal:16,paddingVertical:12,color:C.ink,...type.body},
 area:{minHeight:96,textAlignVertical:'top',...type.label},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8},
 chip:{minHeight:H.compact,justifyContent:'center',paddingHorizontal:16,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface},
 chipOn:{backgroundColor:C.ink,borderColor:C.ink},chipText:{color:C.ink,...type.label},chipTextOn:{color:C.onAccent,fontWeight:'600'},
 hint:{color:C.muted,...type.caption},
 plain:{gap:0},caps:{color:C.muted,...type.caption,fontWeight:'600',textTransform:'uppercase',letterSpacing:.5,paddingBottom:4},
 line:{flexDirection:'row',alignItems:'center',gap:8,minHeight:56,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.lineStrong},
 lineLabel:{flex:1,minWidth:0,color:C.ink,...type.body},lineLabelKeep:{minWidth:64,flexShrink:0},lineInputNarrow:{width:64,maxWidth:64,minWidth:56,paddingHorizontal:8},lineNote:{paddingTop:8},
 lineInput:{minWidth:56,maxWidth:140,textAlign:'right',color:C.ink,...type.body,fontWeight:'600',paddingVertical:8,...(Platform.OS==='web'?({outlineStyle:'none'} as object):null)},
 unit:{color:C.muted,...type.body},
 pair:{flexDirection:'row',gap:10,paddingTop:12},boxHead:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:8,marginBottom:6},boxName:{color:C.ink,...type.label,fontWeight:'600',marginBottom:0},
 boxRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:46,paddingHorizontal:12,borderRadius:R.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface},
 boxInput:{flex:1,minWidth:0,color:C.ink,...type.body,paddingVertical:10,...(Platform.OS==='web'?({outlineStyle:'none'} as object):null)},
 box:{width:120,maxWidth:120,minHeight:44,paddingHorizontal:12,borderRadius:R.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface},
 lineText:{flex:1,minWidth:0,gap:2},lineName:{color:C.ink,...type.body},
 flat:{borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.lineStrong},flatHead:{flexDirection:'row',alignItems:'center',gap:8,minHeight:60,paddingVertical:8},flatBody:{gap:12,paddingBottom:16},flatOpen:{gap:12},more:{paddingTop:12,paddingBottom:0},
 round:{width:36,height:36,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},roundText:{color:C.ink,...type.body},dim:{opacity:.35},
 count:{minWidth:28,textAlign:'center',color:C.ink,...type.body,fontWeight:'600'},
 link:{paddingVertical:8},linkText:{color:C.ink,...type.label,fontWeight:'600',textDecorationLine:'underline'},
 remove:{color:C.danger,...type.label,fontWeight:'600',paddingBottom:12},
});
