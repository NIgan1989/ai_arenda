import {dateText,t,tLine} from '../../lib/i18n';
import React,{useState} from 'react';
import {View,Text,TextInput,Pressable,ScrollView,StyleSheet,Image} from 'react-native';
import {C,s,type} from './styles';
import {T} from './tokens';
import {BANQUET_SLOTS,banquetSlot,banquetWhen,plural,stayWhen} from '../../lib/map-search-request';
import {hallRate} from '../../lib/rental-policy';
import {Photo,m} from './ListingMedia';
import {PhotoTap} from './PhotoGallery';
import {amenities,isAuto,isBanquet,isVenue} from '../../lib/listings';
import {bayLines,queueOnly} from '../../lib/bay-plan';
import {placeWords} from '../../lib/place-words';
import {money,type Row} from './model';
import {MapLink,recordStyles} from './RecordCard';
import {Heart} from './Favorites';
import {ShareButton} from './ShareStay';
import {ReliabilityBadge} from './Reliability';
import {RowIcon,menuIcons,type MenuIcon} from './AccountRows';
import {StayQuestions} from './StayPath';
import {PlaceReviews} from './PlaceReviews';
import {classLabel} from '../../lib/stay-class';
import type {Reliability} from '../../lib/reliability-text';
export function SmallButton({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button,s.secondary,disabled&&s.disabled]}><Text style={[s.buttonText,s.secondaryText]}>{title}</Text></Pressable>;}
// The state of a place: a coloured dot and plain words, without a coloured plate.
// A state in words: a tick when it is good, a dot only when it asks for attention, nothing for the plain ones.
export function Badge({status}:{status?:Row}){if(!status)return null;const mark=status.tone==='good'?<Text style={{color:C.success}}>✓ </Text>:status.tone==='warning'||status.tone==='danger'?<Text style={{color:status.tone==='danger'?C.danger:C.warning}}>● </Text>:null;return <Text style={l.state}>{mark}{t(status.label)}</Text>;}
export function Field({label,value,onChange,numeric=false,multiline=false,maxLength=300,disabled=false}:{label:string;value:any;onChange:(v:string)=>void;numeric?:boolean;multiline?:boolean;maxLength?:number;disabled?:boolean}){return <View><Text style={s.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} style={[s.field,multiline&&{minHeight:90,textAlignVertical:'top'}]} value={String(value??'')} onChangeText={onChange} keyboardType={numeric?'number-pad':'default'} multiline={multiline} maxLength={maxLength} editable={!disabled}/></View>;}
export function Toggle({label,checked,onPress,disabled=false}:{label:string;checked:boolean;onPress:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="checkbox" accessibilityState={{checked,disabled}} disabled={disabled} onPress={onPress} style={[s.keyval,disabled&&s.disabled]}><Text style={s.text}>{checked?'☑':'☐'}{label}</Text></Pressable>;}
// chooseTitle: the main button of a guest's card when the dates are already chosen («Забронировать» from the map's results).
// bar: the page of the place on its own (opened from the map): the price and the main button are fixed under it (PlaceBar).
export function PropertyListing({property:p,owner,onChoose,onEdit,onSettings,chooseTitle,onMap,favorite,onFavorite,onShare,host,bar=false}:{onShare?:()=>void;host?:Reliability|null;bar?:boolean;property:Row;owner:boolean;onChoose:()=>void;onEdit:()=>void;onSettings:()=>void;chooseTitle?:string;onMap?:()=>void;favorite?:boolean;onFavorite?:()=>void}){
 const [index,setIndex]=useState(0),[wide,setWide]=useState(0),[expanded,setExpanded]=useState(false),photos=p.photos||[],d=p.details||{},policy=p.policy||{},w=placeWords(p),venue=isVenue(d.type),i=Math.min(index,Math.max(0,photos.length-1)),guestPage=bar&&!owner&&!venue&&!(d.type==='hostel'&&Number(p.capacity)<=1);
 // D-061 (Turo, AllTrails): the page of a place has no frame inside the sheet: the photo is as wide as the sheet.
 return <View style={bar?l.page:s.card}>{photos.length>1?<View onLayout={e=>setWide(Math.round(e.nativeEvent.layout.width))} style={[l.photos,bar&&l.photosPage]}>{!!wide&&<ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={64} onScroll={e=>setIndex(Math.round(e.nativeEvent.contentOffset.x/wide))}>{photos.map((id:string,k:number)=><PhotoTap key={id+':'+k} ids={photos} index={k} title={p.title} style={{width:wide,aspectRatio:1.5}}><Photo id={Math.abs(k-i)<=1?id:null} alt={t('{title}, фото {v}',{title:p.title,v:(k+1)})} fill/></PhotoTap>)}</ScrollView>}<Text accessibilityElementsHidden style={l.count}>{i+1} / {photos.length}</Text></View>:bar?<View style={[l.photos,l.photosPage]}><PhotoTap ids={photos} title={p.title}><Photo id={photos[0]} alt={t('{title}, фото {v}',{title:p.title,v:1})}/></PhotoTap></View>:<PhotoTap ids={photos} title={p.title}><Photo id={photos[0]} alt={t('{title}, фото {v}',{title:p.title,v:1})}/></PhotoTap>}{/* D-040 (2026-12-23, agreed): ♡ and «Поделиться» on the photo, «★ 4,7 · класс · район · на карте» in one row, the facts as chips. */}{(!!onFavorite||!!onShare)&&<View style={[l.onPhoto,bar&&l.onPhotoPage]}>{!!onShare&&<ShareButton title={p.title} onPress={onShare}/>}{!!onFavorite&&<Heart on={!!favorite} title={p.title} onPress={onFavorite}/>}</View>}<Text accessibilityRole="header" style={s.cardTitle}>{p.title}</Text><View style={recordStyles.whereRow}><Text style={[s.meta,recordStyles.whereText]}>{[p.rating?.count>0?'★ '+String(p.rating.average).replace('.',',')+' ('+p.rating.count+')':'',/* Codex PR #430: the facts cells leave out the type, so the guest page names it here (квартира, дом, комната). */guestPage?String(w.kind||'').split('\n')[0].split(' · ')[0]:'',classLabel(p.stay_class),p.district||p.city].filter(Boolean).join(' · ')}</Text>{!!onMap&&<MapLink onPress={onMap}/>}</View>{/* D-061: the facts in one grey line, not four pills. */}{guestPage?<FactCells property={p}/>:!!w.kind&&<Text numberOfLines={2} style={s.meta}>{factsLine(w.kind)}</Text>}<View style={l.states}>{p.bays?bayLines(p.bays).map((line,k)=><Text key={k} style={[l.state,k>0&&l.stateQuiet]}>{line}</Text>):<Badge status={venue&&p.display_status?{...p.display_status,label:String(p.display_status.label).replace('к заселению',isAuto(d.type)?'к приёму машин':'к приходу гостей').replace('Проживают гости',isAuto(d.type)?'Бокс занят':'Гости на месте')}:p.display_status}/>}{!!p.demo_owner&&<Text style={l.state}>{t('Учебный объект')}</Text>}{!!p.verified&&<Text accessibilityLabel={venue?t('Место проверено: администратор сервиса сверил документы места'):t('Жильё проверено: администратор сервиса сверил документ о праве сдавать')} style={l.state}>✓ {venue?t('Место проверено'):t('Жильё проверено')}</Text>}{!p.verified&&!p.demo_owner&&<Text accessibilityLabel={venue?t('Место не проверено: сервис не сверял документы места, бронирование на ваш риск'):t('Жильё не проверено: сервис не сверял документ о праве сдавать, бронирование на ваш риск')} style={[l.state,l.stateQuiet]}>{venue?t('Место не проверено'):t('Жильё не проверено')}</Text>}</View>{!guestPage&&<Text numberOfLines={expanded?undefined:3} style={s.text}>{p.description}</Text>}{owner&&<Text style={s.meta}>{(d.amenities||[]).map((id:string)=>amenities[id]).join(' · ')}</Text>}{!!host&&(guestPage?<HostRow host={host}/>:<View style={{marginTop:12}}><ReliabilityBadge value={host} title={t('Владелец')} subtleAttention plain/></View>)}{guestPage&&<AmenityGrid ids={d.amenities||[]}/>}{guestPage&&!!p.description&&<Text numberOfLines={expanded?undefined:3} style={s.text}>{p.description}</Text>}{!owner&&!venue&&<View style={l.guarantee}><RowIcon icon="shield"/><View style={l.guaranteeText}><Text style={l.guaranteeTitle}>{t('Гарантия заселения')}</Text><Text style={s.meta}>{t('Не заселили: за 10 минут найдём жильё рядом')}</Text></View></View>}{!owner&&!venue&&<StayQuestions property={p}/>}<PlaceReviews id={String(p.id||'')} rated={Number(p.rating?.count)>0}/>{expanded&&<>{/* Codex PR #430: the page shows six amenities, the opened section all of them. */}{guestPage&&(d.amenities||[]).length>6&&<Text style={s.meta}>{(d.amenities||[]).map((id:string)=>amenities[id]).filter(Boolean).join(' · ')}</Text>}<Text style={s.text}>{w.terms.join('\n')}</Text><Text style={s.meta}>{w.extra.join('\n')}</Text><Text style={s.cardTitle}>{w.rulesTitle}</Text><Text style={s.text}>{policy.house_rules||t('Правила уточняются перед заявкой.')}</Text>{!!d.type&&<Text style={s.meta}>{w.allowed}</Text>}<Text style={s.meta}>{owner?t('Точный адрес: {address}',{address:p.address}):w.addressNote}</Text>{p.display_status?.reservedNow&&<Text style={s.meta}>{t('На текущее время есть бронь.')}</Text>}</>}<Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(!expanded)} style={({pressed})=>[l.more,pressed&&s.disabled]}><View style={l.moreBody}><Text style={l.moreText}>{expanded?t('Свернуть'):guestPage?t('Все удобства и правила'):t('Условия и удобства')}</Text>{!owner&&!guestPage&&!expanded&&!!(d.amenities||[]).length&&<Text numberOfLines={1} style={s.meta}>{(d.amenities||[]).map((id:string)=>amenities[id]).join(' · ')}</Text>}</View><Text style={[l.chevron,expanded&&l.chevronUp]}>⌄</Text></Pressable>{!bar&&<><View style={m.divider}/><Text style={s.price}>{w.price}</Text><Text style={s.meta}>{w.priceNote}</Text>{!(owner&&Number(p.own_staff))&&!(!owner&&queueOnly(p.bays))&&<SmallButton title={owner?t('Создать уборку'):chooseTitle||w.choose} onPress={onChoose}/>}</>}{owner&&<><SmallButton title={t('Редактировать объявление')} onPress={onEdit}/><SmallButton title={t('Полномочия и готовность')} onPress={onSettings}/></>}</View>;
}
// D-080 (2026-12-29, agreed): the facts of a home in four cells (TikTok, Airbnb) instead of one cut grey line:
// guests, sleeping places, area, bathrooms; a cell without a value is left out.
function FactCells({property:p}:{property:Row}){
 const d=p.details||{},n=(v:any)=>Number(v)||0;
 const cells=[n(p.capacity)?[String(n(p.capacity)),plural(n(p.capacity),t('гость'),t('гостя'),t('гостей'))+' '+t('макс.'),'users']:null,
  n(d.beds)?[String(n(d.beds)),plural(n(d.beds),t('спальное место'),t('спальных места'),t('спальных мест')),'properties']:null,
  n(p.area||d.area)?[String(n(p.area||d.area))+' м²',n(p.rooms)?t('{rooms} комн.',{rooms:n(p.rooms)}):t('площадь'),'building']:null,
  n(d.bathrooms)?[String(n(d.bathrooms)),plural(n(d.bathrooms),t('санузел'),t('санузла'),t('санузлов')),'brush']:null].filter(Boolean) as string[][];
 if(!cells.length)return null;
 return <View accessibilityLabel={cells.map(c=>c.join(' ')).join(', ')} style={l.facts}>{cells.map(c=><View key={c[1]} style={l.fact}>{/* Q-904: each cell has its icon, as in the D-080 board. */}<Image source={menuIcons[c[2] as MenuIcon]} style={l.factIcon} accessibilityElementsHidden importantForAccessibility="no"/><Text style={l.factValue}>{c[0]}</Text><Text numberOfLines={2} style={l.factLabel}>{c[1]}</Text></View>)}</View>;
}
// Q-904 (D-080): the owner in one row: a round initial, «Владелец · ★ 4,7» and the facts in grey under it.
function HostRow({host}:{host:Reliability}){
 const score=host.score===null?'':' · ★ '+host.score.toFixed(1).replace('.',',');
 const facts=[...host.facts.map(tLine),host.identity===undefined?'':host.identity?t('личность подтверждена'):t('личность не подтверждена')].filter(Boolean).join(' · ');
 return <View accessible accessibilityLabel={t('Владелец')+score+(facts?'. '+facts:'')} style={l.host}><View style={l.hostAvatar}><Text style={l.hostAvatarText}>{t('В')}</Text></View><View style={l.grow}><Text numberOfLines={1} style={l.hostTitle}>{t('Владелец')+score}</Text>{!!facts&&<Text numberOfLines={1} style={l.factLabel}>{facts}</Text>}</View></View>;
}
// D-080: the amenities in two columns right on the page, without opening «Условия и удобства».
function AmenityGrid({ids}:{ids:string[]}){
 const names=ids.map(id=>amenities[id]).filter(Boolean).slice(0,6);
 if(!names.length)return null;
 return <View style={l.amen}><Text style={l.amenTitle}>{t('Удобства')}</Text><View style={l.amenGrid}>{names.map(name=><Text key={name} numberOfLines={1} style={l.amenItem}>✓ {name}</Text>)}</View></View>;
}
// The bottom of a place's own page, as in Airbnb: the price and the stay on the left, one dark button on the right.
// With the searched stay it shows that stay's price; without the searched price it shows the rate with its unit and then the dates.
// The asked time of a hall as it is sent (Codex, PR #312): «5 декабря, вечер 18:00–00:00» for the search's own slots,
// otherwise the day and the real start and end, so a hall's own session (12:00–13:30) is never shown as another one.
function hallWhen(start:string,end:string){const slot=BANQUET_SLOTS[banquetSlot(start)],from=start.slice(11,16),to=end.slice(11,16);
 return from===slot.from&&to===slot.to?banquetWhen(start):stayWhen(start,start,'daily')+', '+from+'–'+to;}
// The stay at the price, with its hours (guest audit 2026-12-04, 7): «4 дек., 20:00 – 5 дек., 12:00», one day «4 дек., 14:00–16:00».
function stayHours(start:string,end:string){
 const day=(iso:string)=>dateText(Date.parse(iso.slice(0,16)+':00+05:00'),{timeZone:'Asia/Almaty',day:'numeric',month:'short'}),hm=(iso:string)=>iso.slice(11,16);
 if(day(start)===day(end))return day(start)+', '+hm(start)+'–'+hm(end);
 // Two days fit one line under the price (queue Q-479): «18–19 дек., 14:00–12:00»; across months «31 дек. – 1 янв., 14:00–12:00».
 const a=/^(\d+) (.+)$/.exec(day(start)),b=/^(\d+) (.+)$/.exec(day(end));
 return (a&&b&&a[2]===b[2]?a[1]+'–'+b[1]+' '+a[2]:day(start)+' – '+day(end))+', '+hm(start)+'–'+hm(end);
}
export function PlaceBar({property:p,stay,busy,onChoose}:{property:Row;stay?:{start:string;end:string;mode?:string;amount?:number;guests?:number};busy:boolean;onChoose:()=>void}){
 // A car place without boxes «по записи» (lib/bay-plan.ts): nothing to book, the guest just comes.
 if(queueOnly(p.bays))return <View style={l.bar}><View style={l.barText}><Text style={l.barPrice}>{p.bays.selfService?t('Самообслуживание'):t('Живая очередь')}</Text><Text numberOfLines={2} style={l.barWhen}>{t('Без записи: приезжайте в часы работы')}</Text></View></View>;
 // A hall (2026-11-29): its day and time of the event, not «5–6 декабря», and the guests the sum is for: «100 гостей × 9 000 ₸».
 const hall=isBanquet(p.details?.type),rate=hall?hallRate(String(p.details?.type),Number(p.price)||0,p.policy||{}).policy:null,heads=hall&&stay?Math.max(Number(stay.guests)||0,Number(rate!.included_guests)||1):0;
 // Q-713: the deposit is said before the dates are chosen too (from «Избранное»), as on the card from the search.
 const w=placeWords(p),dates=stay?(hall?hallWhen(stay.start,stay.end):/T\d\d:\d\d/.test(stay.start)&&/T\d\d:\d\d/.test(stay.end)?stayHours(stay.start,stay.end):stayWhen(stay.start,stay.end,stay.mode||'daily')):'',total=Number(stay?.amount)>0,price=total?money(Number(stay!.amount)):w.price,deposit=Number(p.policy?.deposit)||0,when=total?(hall?[dates,t('{guests} × {price}',{guests:heads+' '+plural(heads,'гость','гостя','гостей'),price:money(Number(rate!.extra_guest_price)||0)})].join('\n'):[dates,deposit?t('Депозит {v}, вернётся после выезда',{v:money(deposit)}):''].filter(Boolean).join('\n')):[[w.priceNote,dates].filter(Boolean).join(' · '),!hall&&deposit?t('Депозит {v}, вернётся после выезда',{v:money(deposit)}):''].filter(Boolean).join('\n'),title=stay?t('Забронировать'):w.choose;
 return <View style={l.bar}><View style={l.barText}><Text style={l.barPrice}>{price}</Text><Text numberOfLines={hall||deposit?5:2} style={l.barWhen}>{when}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={title+': '+p.title} disabled={busy} onPress={onChoose} style={({pressed})=>[l.barButton,(pressed||busy)&&s.disabled]}><Text style={l.barButtonText}>{title}</Text></Pressable></View>;
}
const l=StyleSheet.create({
 onPhoto:{position:'absolute',top:28,right:28,flexDirection:'row',gap:8,zIndex:2},
 facts:{flexDirection:'row',gap:8},fact:{flex:1,minWidth:0,paddingVertical:8,paddingHorizontal:8,borderRadius:T.radius.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 factValue:{...type.body,color:C.ink,fontWeight:'600'},factIcon:{width:16,height:16,tintColor:C.ink,marginBottom:4},
 host:{flexDirection:'row',alignItems:'center',gap:12,marginTop:12,paddingVertical:12,borderTopWidth:StyleSheet.hairlineWidth,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:C.line},hostAvatar:{width:40,height:40,borderRadius:T.radius.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},hostAvatarText:{...type.label,color:C.ink,fontWeight:'600'},hostTitle:{...type.body,color:C.ink,fontWeight:'600'},grow:{flex:1,minWidth:0},factLabel:{...type.caption,color:C.muted},
 amen:{marginTop:12,gap:8},amenTitle:{...type.body,color:C.ink,fontWeight:'600'},amenGrid:{flexDirection:'row',flexWrap:'wrap',rowGap:6},amenItem:{width:'50%',...type.label,color:C.ink},
 page:{marginTop:4,gap:12},onPhotoPage:{top:12,right:12},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},
 chip:{...type.caption,color:C.ink,paddingHorizontal:8,paddingVertical:4,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,overflow:'hidden'},
 // «Гарантия заселения» (concept 2026-11-27): one quiet row instead of an advert.
 guarantee:{flexDirection:'row',alignItems:'center',gap:12,marginTop:12,paddingTop:12,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},guaranteeText:{flex:1,minWidth:0},guaranteeTitle:{...type.body,color:C.ink,fontWeight:'500'},
 photos:{borderRadius:16,overflow:'hidden',backgroundColor:C.surfaceAlt},
 // Q-807 (D-061): on the page of a place the photo goes from edge to edge of the sheet, past its 16 px padding.
 photosPage:{marginHorizontal:-16,borderRadius:0},count:{position:'absolute',right:12,bottom:12,...type.caption,color:C.onAccent,fontWeight:'600',paddingHorizontal:8,paddingVertical:4,borderRadius:T.radius.full,backgroundColor:'rgba(33,32,28,0.6)',overflow:'hidden'},
 states:{flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:4},state:{...type.caption,color:C.inkSoft,fontWeight:'600'},warn:{color:C.warning},stateQuiet:{color:C.muted,fontWeight:'400'},
 more:{flexDirection:'row',alignItems:'center',minHeight:56,marginTop:12,borderTopWidth:1,borderTopColor:C.line,borderBottomWidth:1,borderBottomColor:C.line},moreBody:{flex:1,minWidth:0,paddingVertical:8},moreText:{...type.body,color:C.ink,fontWeight:'600'},
 chevron:{...type.label,color:C.muted},chevronUp:{transform:[{rotate:'180deg'}]},
 bar:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:20,paddingTop:12,paddingBottom:20,borderTopWidth:1,borderTopColor:C.line,backgroundColor:C.surface},
 barText:{flex:1,minWidth:0},barPrice:{...type.subtitle,color:C.ink,fontWeight:'600'},barWhen:{...type.label,color:C.inkSoft},
 barButton:{minHeight:T.control.primary,paddingHorizontal:24,borderRadius:T.radius.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},barButtonText:{...type.body,color:C.onAccent,fontWeight:'600'},
});
// Q-890: «Апартаменты · 2 комн. · 37 м²\nДо 3 гостей · 3 спальных места» → one line of facts, each part after « · ».
export const factsLine=(kind:string)=>String(kind).split(/\n| · /).map(x=>x.trim()).filter(Boolean).join(' · ');
