import {dateText,t as tr} from '../../lib/i18n';
import {onCardChange} from './billing-events';
import {background} from './loading';
import {ReliabilityBadge} from './Reliability';
import type {Reliability} from '../../lib/reliability-text';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import React,{createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Thinking} from './Thinking';
import {AccessibilityInfo,Animated,AppState,BackHandler,Image,PanResponder,Platform,Pressable,ScrollView,StyleSheet,Switch,Text,View,useWindowDimensions} from 'react-native';
const backIcon=require('../assets/ui/chevron.png');
import {NO_BUDGET,plural} from '../../lib/map-search-request';
import {API_URL,ApiError,isOffline,request} from './api';
import {SwipeRow,type SwipeAction} from './ChatSwipe';
import {GuestPreview} from './GuestPreview';
import {shareStay} from './ShareStay';
import {Photo} from './ListingMedia';
import {date,money,uid,type Role,type Row} from './model';
import {isLiveApplication,leftForGood} from '../../lib/application-status';
import {windowBadge} from '../../lib/window-badge';
import {ownerRequestTab} from '../../lib/booking-filters';
import {dealBadge} from '../../lib/price-deal';
import {C,type as fonts} from './styles';
import {T} from './tokens';
import {LiveMap,type HeatPoint,type MapLine,type MapPin} from './LiveMap';
import {dateShort,ownerPin,travellers,withAiResult} from './owner-map';
import {ownerPrice} from '../../lib/place-words';
import {bestJob,clashOf,clock as jobClock,dayTitle,cleanerPin,dayRoute,distance,kmLabel,routeLines,routeSummary} from './cleaner-map';
import {JobList} from './JobList';
import {JobObject} from './JobObject';
import {dealChain,marginLabel,ownerDeal,ownerMargin,ownerPinAct,pinAct,threadChain} from './pin-deal';
import {cleanerThreads,guestThreads,ownerThreads,threadWhen} from '../../lib/process-threads';
import {journalToday,latestMove} from '../../lib/ai-move-marks';
import {TripHead,useTrip} from './Navigator';
import {SwipeConfirm} from './SwipeConfirm';
import {ROAD_BEAMS,beamOrigin,beams,mapMood,moodJoy,roadBeams,roadKey,type BeamRoads,type PinTone} from './map-motion';
import {MOOD_COLOR,MapMood} from './MapMood';
import {OwnerToday,ownerDay,timeLabel} from './OwnerToday';
import {cleanerWeek} from './CleanerEarnings';
import {BlockHead,DarkButton,DayLine,IconRow,NowFrame,PinRow,PlaceRow,QuietButton,SheetTabs,TimeRow,type Dot} from './MainParts';
import {CleanerOffer} from './CleanerOffer';
import {recordSpan} from '../../lib/record-span';
import {changeTitle,lengthDelta,moneyDelta} from '../../lib/change-words';
import {getHere,locate,openLocationSettings,useHere} from './here';
import {hereNote,isFresh,nearestCity,type HereAction,type HereNote} from './here-rules';
import {countdown,mapCities,validPoint,type MapPoint} from './map-math';
import {timeLeft} from './time-left';
import {MapSheetHead} from './MapSheetHead';
import {AiLine} from './AiLine';
import {headLine} from './head-line';
import {ownerJobTab} from '../../lib/job-filters';
import {GUARANTEE_REASONS,GUARANTEE_WAIT,guaranteeReason} from '../../lib/guarantee-text';
import {AutopilotThreads,type FeedNeed} from './AutopilotThreads';
import {DESK_PANEL,isDesk,useDesk} from './desk';
import {AutopilotHandoff} from './AutopilotHandoff';
import {PlacePicker,RolePlate,type PickPlace} from './RolePlate';
import {arrivalClock,homeState,ownerPlaceLine,placeMark,staffCleanups,takenNow,unreadyArrival} from './own-place';
import {cleaningAsk,BATH_TYPES as BATH_KINDS,allKinds,kindCategoryOf,isQuiet,occasionTitle,categoryOf,withKind,kindChoice,PAST_TEXT,nearPlace,placeMissedNote,pinPrice,askFirst,understoodNote,notUnderstoodNote,chipDraft,freshDraft,guestRequestFromText,matchingBody,newDraft,shownReasons,type Category,type GuestDraft} from './ai-request';
import type {HeadAction} from './head-line';
import {Action,Grip,SheetHeading,SheetRow,Stage,h,handleHeight,topInset} from './SheetParts';
import {GuestForm} from './GuestForm';
import {useFormCount} from './useFormCount';
import {noteFirstAnswer} from './RoleIntro';
import type {FormCount} from './form-count';
import {GuestTokens} from './GuestTokens';
import {blamedTokens,guestTokens,whenWords,type Section} from './guest-tokens';
import {GuestResults,emptyAnswer} from './GuestResults';
import {KindIcon} from './KindIcon';
import {KindDrop} from './KindDrop';
import {narrowed as narrowFlats,rotateEquals,foundLine} from './guest-helpers';
import {AgainRow,Heart,useFavorites} from './Favorites';
import {favouredFirst,markOf} from './favorites';
import {ArrivalStrip} from './ArrivalStrip';
import {arrivalOf,cardWords,countsAt,homeAt,pinWords,shiftDraft,clock as arrivalClockOf} from './arrival';
import {PriceTip,isAdviceTip,isRequestTip} from './PriceTip';
import {isBanquet,isHourlyVenue,isVenue,kindCategory,kindLabel} from '../../lib/listings';
import {guestPin,guestTrips,guestMoneyWaits,guestRefundAwaited,guestDepositAwaited} from '../../lib/guest-trips';
import type {HubTab} from '../../lib/property-hub';
import {arriveFrom,cleanerLine,cleanerStep,goEarly,leaveBy,tooEarly} from '../../lib/job-steps';
import {autopilotPick,ownerResponses,ownerWaiting} from '../../lib/now-card';
import {CleanerPlate,OwnerPlate,PlateRow,WeekLoad,WeekPick,type CleanerDrop,type OwnerDrop} from './OwnerPlate';
import {AiJournal,type JournalEntry} from './AiJournal';
import {CleanerTermsForm,DEFAULT_TERMS,termBlocker,termsLine,type Terms} from './CleanerTerms';
import {termsFit} from '../../lib/cleaner-terms';
import {FlatHub,FlatHubHead} from './FlatHub';
import {menuIcons,type MenuIcon} from './AccountRows';
import {FeedHead,FeedRow,UndoBar,useDeferred,type FeedItem} from './OwnerFeed';
import {guestIssues,issueText} from '../../lib/guest-issues';
import {payDue} from '../../lib/guest-trips';
import {RevealProvider,useKeyboardOpen,useKeyboardReveal} from './Keyboard';
import {readSkipped,saveSkipped} from './skipped-jobs';
import {ECHO_WINDOW,pinStates,recallMap,rememberMap,stageOf,targetPin,withEchoes,type MapTarget} from './map-memory';
import {wordsOf} from '../../lib/stay-words';
// Q-898: one Almaty day (UTC+5), as the times on the screen.
// Q-965: requests in «Нужны вы» go by the time they run out: the one that burns first is answered first.
// Q-966: the tag of a deal names the object as its state does («№2 · Заявка · 13 мин»).
const numbered=<A extends {label:string}>(act:A|null,no:string|undefined)=>act?(no&&!act.label.startsWith(no)?{...act,label:no+' · '+act.label}:act):undefined;
// Q-978: «2 янв.», not «2.01», where a day is named in words next to it.
const dayWord=(at:number,clock:number)=>{const l=timeLabel(at,clock);return /\d\.\d/.test(l)?dateShort(at):l;};
export const soonestAsk=(a:Row,b:Row)=>Number(a.expires_at)-Number(b.expires_at);
const sameDay=(at:number,clock:number)=>Math.floor((Number(at)+18000)/86400)===Math.floor((Number(clock)+18000)/86400);

// Map-first home screen, like a taxi app: a full-screen map and one bottom sheet.
// Collapsed, the sheet holds only the head (AI line, chips, the "Сейчас" card); expanded, the controls of the role.
// Every action goes through the same server rules as the web workspace: people only confirm facts.
// extra.lines: beams from the guest's search point to the objects being asked (guest);
// extra.heat and extra.sparks: demand around the owner's objects and guests asking right now (owner).
type MapExtra={lines?:MapLine[];heat?:HeatPoint[];sparks?:MapPoint[]};
type Publish=(pins:MapPin[],focusKey:string,extra?:MapExtra)=>void;
// The stay a guest books from the map: Kazakhstan time, as the request form keeps it.
// amount: the searched price of this stay, shown at the bottom of the place's page; the booking itself asks for a fresh quote.
export type MapStay={mode:'daily'|'hourly'|'nightly';start:string;end:string;guests:number;occasion?:string;amount?:number;host?:Reliability|null};
// showNow: whether the "Сейчас" card has its place in the sheet as it is now (see MapHome).
type Common={chatRooms?:Row[];demand?:boolean;setFloat?:(bar:ReactNode|null)=>void;onDropOpen?:(open:boolean)=>void;setFoot?:(bar:ReactNode|null)=>void;setScanning:(on:boolean)=>void;setQuiet:(on:boolean)=>void;accountId:string;data:Row;mapData:Row|null;city:string;publish:Publish;selected:string;setSelected:(key:string)=>void;focus:string;setFocus:(key:string)=>void;snap:number;showNow:boolean;expand:(snap:number)=>void;onHead:(height:number)=>void;onReach:(bottom:number)=>void;onAsk:(text:string)=>void;onIntent:(intent:string,stay?:MapStay)=>void;onBook:(property:Row,stay:MapStay)=>void;onChanged:()=>Promise<unknown>;onOpenProcess:(kind:'booking'|'job',id:string)=>void;onOpenPage:(id:string)=>void;onEdit?:(id:string,step:string|null)=>void;onChat?:(kind:'booking'|'job',id:string,call?:boolean)=>void;onAct?:(path:string,body:Row)=>Promise<boolean>;flyMe:()=>void;notify:(text:string)=>void};
const liveRequests=new Map<string,string>();
// The least room above an open card of a deal, under the buttons of the map, in which the pin of that deal is shown.
const SPOT_ROOM=72;
const NOT_ON_MAP='Этого нет на карте сейчас: у объекта не отмечено место или он в другом городе.';
// What the guest searched for outlives a visit to another page (a flat's details, the check of a booking):
// coming back to the map within ten minutes shows the same conditions and the same list.
// A city the guest chose themselves (in the line, in the conditions) is never moved to where the phone is.
const chosenCity=new Set<string>();
const guestSearches=new Map<string,{draft:GuestDraft;preview:Row|null;foundAt:number}>(),SEARCH_KEEP=600000;
// Q-033: the search a visitor made before «Войдите…» is the new account's: «На часы» 13:00–16:00 stays, not the default day.
const searchOf=(accountId:string)=>{let kept=guestSearches.get(accountId);const visitor=accountId?guestSearches.get(''):undefined;
 if(!kept&&visitor&&Date.now()-visitor.foundAt<SEARCH_KEEP){kept=visitor;guestSearches.set(accountId,visitor);guestSearches.delete('');}return kept;};
// Q-696: «Подобрать другое жильё» after an expired request, a refusal or the owner's cancel keeps the stay of that
// booking (hours or days, the start, guests) as the search, and leaves its home out of the list until its end.
const avoided=new Map<string,{id:string;until:number}>(),rebooked=new Set<(accountId:string)=>void>();
export function rebookSearch(accountId:string,b:Row){
 const at=(s:number)=>new Date((s+18000)*1000).toISOString().slice(0,16),hourly=(b.terms?.billing_mode||b.billing_mode)==='hourly';
 const draft:GuestDraft={...newDraft(String(b.city||'')),mode:hourly?'hourly':'daily',start:at(Number(b.start)),end:at(Number(b.end)),guests:Number(b.guests)||1};
 if(!draft.city)return;
 guestSearches.set(accountId,{draft,preview:null,foundAt:Date.now()});avoided.set(accountId,{id:String(b.property_id),until:Number(b.end)});
 // The map stays mounted under other pages: the open guest panel takes the new search now (Codex, PR #400).
 for(const on of rebooked)on(accountId);
}
const short=(amount:unknown)=>typeof amount==='number'&&amount>0?pinPrice(amount):tr('Жильё');
// «На ночь» books the tariff the search priced the home by: the owner's nightly price, or started days.
const tariffOf=(draft:GuestDraft,property:Row):MapStay['mode']=>draft.mode==='night'?(property.estimate?.billingMode==='nightly'?'nightly':'daily'):draft.mode;
// The guest's current search on the map (Q-057): a home opened from «Избранное» or the catalogue is booked on these dates
// and guests, not on the default «today, one guest». Undefined when there is no recent search or its time has passed.
export function searchedStay(accountId:string,property:Row):MapStay|undefined{
 const kept=searchOf(accountId);if(!kept||Date.now()-kept.foundAt>SEARCH_KEEP)return undefined;
 const d=kept.draft;if(!d?.start||!d?.end||Date.parse(d.end.slice(0,16)+':00+05:00')<=Date.now())return undefined;
 // Only a tariff this place takes (Codex, PR #359): a bath or a hall is never booked on a day search, a home by the hour
 // only with its own hourly price; otherwise the card asks for dates as before.
 const type=String(property.details?.type||property.type||''),mode=tariffOf(d,property);
 if(isHourlyVenue(type)?mode!=='hourly':isBanquet(type)||(mode==='hourly'&&!(Number(property.policy?.hourly_price)>0))||(mode==='nightly'&&!(Number(property.policy?.nightly_price)>0)))return undefined;
 return {mode,start:d.start,end:d.end,guests:d.guests,...(d.occasion?{occasion:d.occasion}:{})};
}
const pointOf=(item:Row):MapPoint|null=>validPoint([item.location?.longitude,item.location?.latitude]);
// The guest's point, rounded as a picked one is: owners never get it, the search gets it to about a kilometre.
const nearOf=(point:MapPoint)=>({longitude:Math.round(point[0]*100)/100,latitude:Math.round(point[1]*100)/100,radius:5000});
// A refusal for unaccepted terms (428) brings the offer sheet itself (api.ts): no red line under it before the answer (audit 2026-12-02).
const message=(error:unknown)=>error instanceof ApiError&&error.status===428?'':error instanceof Error?error.message:tr('Действие не подтверждено. Обновите данные.');
// The server's clock, as of the last refresh of the state: a wrong clock on the phone must not change what is "now".
const serverNow=(data:Row)=>Number(data.serverTime)||Date.now()/1000;

function usePoll(task:()=>Promise<unknown>,ms:number,enabled:boolean){
 const latest=useRef(task);latest.current=task;
 useEffect(()=>{
  if(!enabled)return;let live=true,timer:ReturnType<typeof setTimeout>|undefined;
  const tick=async()=>{if(AppState.currentState==='active'){try{await background(()=>latest.current());}catch{/* The panel shows its own error state. */}}if(live)timer=setTimeout(tick,ms);};
  void tick();return()=>{live=false;if(timer)clearTimeout(timer);};
 },[enabled,ms]);
}
// Reports the height of the sheet's collapsed content, so the collapsed sheet is exactly as tall as its head.
function HeadSlot({onHeight,children}:{onHeight:(height:number)=>void;children:ReactNode}){
 useEffect(()=>()=>onHeight(0),[]);
 return <View style={h.head} onLayout={e=>onHeight(Math.round(e.nativeEvent.layout.height))}>{children}</View>;
}
// D-077 (Dott): an offer under the cleaner's next cleaning is one row with the time to answer in a ring («2:42»), the sum,
// where and when, and «Открыть» — not a cut line «Предложение · 30 декабря, 14:13 2…».
function OfferLine({fee,place,until,skew,onPress}:{fee:string;place:string;until:number;skew:number;onPress:()=>void}){
 const now=useNow(true)+skew,rest=Math.max(0,Math.round(until-now)),left=Math.floor(rest/60)+':'+String(rest%60).padStart(2,'0');
 return <Pressable accessibilityRole="button" accessibilityLabel={tr('Предложение · {fee}',{fee})+'. '+place+'. '+tr('На ответ осталось {v}',{v:left})} onPress={onPress} style={({pressed})=>[ol.row,pressed&&{opacity:.7}]}>
  <View style={[ol.ring,rest<60&&ol.ringHot]}><Text style={ol.ringText}>{left}</Text></View>
  <View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={ol.title}>{tr('Предложение · {fee}',{fee})}</Text><Text numberOfLines={1} style={ol.line}>{place}</Text></View>
  <View style={ol.open}><Text style={ol.openText}>{tr('Открыть')}</Text></View>
 </Pressable>;
}
// D-077 (Q-860): the card «Сейчас» names the cleaning short, in one line: «3-комнатная №3», not «3-комнатная · ТЕСТ Павлодар №3».
const shortJob=(title:unknown)=>{const text=String(title||''),no=text.match(/№\s*\d+/)?.[0]?.replace(/\s+/g,'');const head=text.split(' · ')[0];return no&&head&&!head.includes(no)?head+' '+no:text;};
function useNow(active:boolean){const [now,setNow]=useState(Date.now()/1000);useEffect(()=>{if(!active)return;const timer=setInterval(()=>setNow(Date.now()/1000),1000);return()=>clearInterval(timer);},[active]);return now;}

// The guest's answer on top of the map: back, the conditions in a capsule (a tap changes them), the filters, and the quick
// steps under them (concept of 2026-11-25, as Airbnb and Vrbo).
// The guest's top bar (2026-11-30, the approved concept «всё в одной плашке»): one plate with four round buttons of one
// size and the city between them. The avatar (drawn by the screen over the plate's first slot) opens the menu, the house
// the types, the city its list, the clock the day and the hours, the three lines every other condition. What opens drops
// under the plate; the button of what is open is dark.
type CityRow={city:string;count:number};
type Drop=''|'kind'|'city'|'time'|'filter';
// The width of the plate's first slot: the avatar (or «Войти») stands there.
const PlateInset=createContext(44);
const clockIcon=require('../assets/menu/clock.png');
// Audit 2026-12-06 (13): «Условия поиска» is the filter's sliders, as on the owner's plate; three bars read as a menu.
const slidersIcon=require('../assets/menu/sliders.png');
// A part of the form in the dropped card: it scrolls, its button stays at the bottom.
function DropForm({only,draft,onChange,onSubmit,busy,count,onNearMe,onPickPoint,onClose}:{only:'when'|'rest';draft:GuestDraft;onChange:(next:GuestDraft)=>void;onSubmit:()=>void;busy:boolean;count:FormCount|null;onNearMe?:()=>void;onPickPoint:()=>void;onClose?:()=>void}){
 const [foot,setFoot]=useState<ReactNode>(null),{height}=useWindowDimensions();
 // D-035 (Turo, Klook): «Условия поиска» take the whole screen under the top bar, with a title and a cross; every
 // condition is in sight and «Показать N» stays at the bottom. The time drop stays a short card.
 const whole=only==='rest';
 // Sized from where the card really starts on screen (desktop header, safe area), so «Показать» never falls below it (Codex).
 const inset=useSafeAreaInsets(),box=useRef<View>(null),[top,setTop]=useState(84),tall=Math.max(320,height-top-16-inset.bottom);
 return <View ref={box} onLayout={whole?()=>box.current?.measureInWindow((_x,y)=>{if(Number.isFinite(y)&&y>0)setTop(Math.round(y));}):undefined} style={[h.cityList,h.dropForm,whole?{height:tall,maxHeight:tall}:{maxHeight:Math.max(280,Math.min(560,height-240))}]}>{whole&&<View style={w.dropHead}><Text accessibilityRole="header" style={w.dropTitle}>{tr('Условия поиска')}</Text>{!!onClose&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Закрыть условия поиска')} hitSlop={8} onPress={onClose} style={({pressed})=>[w.dropClose,pressed&&{opacity:.6}]}><Text style={w.dropCloseText}>✕</Text></Pressable>}</View>}<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={h.dropBody}><GuestForm only={only} draft={draft} onChange={onChange} onNearMe={onNearMe} onPickPoint={onPickPoint} onSubmit={onSubmit} busy={busy} count={count} onFoot={setFoot}/></ScrollView>{!!foot&&<View style={h.dropFoot}>{foot}</View>}</View>;
}
function GuestFloatBar({title,when,busy,chips,choice,city,cities,drop,form,kinds,onDrop,onCity}:{title:string;when:string;busy:boolean;chips:ReactNode;choice:{id:string;title:string};city:string;cities:CityRow[];drop:Drop;form:ReactNode;kinds:ReactNode;onDrop:(drop:Drop)=>void;onCity:(city:string)=>void}){
 const [all,setAll]=useState(false),inset=useContext(PlateInset);
 // Cities with places come first; the rest of Kazakhstan opens by its own row (and at once when no city has a place yet).
 const live=cities.filter(c=>c.count>0||c.city===city),rest=cities.filter(c=>!live.includes(c)),whole=all||!live.length;
 const row=(c:CityRow)=>{const on=c.city===city;return <Pressable key={c.city} accessibilityRole="radio" accessibilityLabel={c.city+(c.count?', '+c.count+' '+plural(c.count,'объект','объекта','объектов'):'')} accessibilityState={{checked:on}} onPress={()=>{onDrop('');if(!on)onCity(c.city);}} style={({pressed})=>[h.cityRow,pressed&&h.dim]}><Text numberOfLines={1} style={[h.cityName,on&&h.cityOn]}>{c.city}</Text>{c.count>0&&<Text style={h.capLine}>{c.count}</Text>}{on&&<Text style={h.cityMark}>✓</Text>}</Pressable>;};
 const toggle=(d:Drop)=>onDrop(drop===d?'':d);
 return <>{!!drop&&<Pressable accessibilityLabel={tr('Закрыть')} onPress={()=>onDrop('')} style={StyleSheet.absoluteFill}/>}<View style={h.capRow}><View style={[h.capsule,h.capsuleRow,h.capJoin]}>
   <View style={{width:inset}}/>
   <Pressable accessibilityRole="button" accessibilityLabel={tr('Категория: {title}. Выбрать',{title:choice.title})} accessibilityState={{expanded:drop==='kind',disabled:busy}} disabled={busy} onPress={()=>toggle('kind')} style={({pressed})=>[h.capKind,pressed&&h.dim]}><View style={[h.capDot,drop==='kind'&&h.capDotOn]}><KindIcon id={choice.id} size={22} color={drop==='kind'?C.surface:C.ink}/></View></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr('Город: {v}. Выбрать',{v:title})} accessibilityState={{expanded:drop==='city',disabled:busy}} disabled={busy} onPress={()=>toggle('city')} style={({pressed})=>[h.grow,h.capWords,pressed&&h.dim]}><View style={h.capCity}><Text numberOfLines={1} style={[h.capTitle,{flexShrink:1}]}>{title}</Text><Image source={backIcon} style={[h.capChevron,drop==='city'&&{transform:[{rotate:'-90deg'}]}]} accessibilityIgnoresInvertColors/></View></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr('Дата и время')+(when?': '+when:'')} accessibilityState={{expanded:drop==='time',disabled:busy}} disabled={busy} onPress={()=>toggle('time')} style={({pressed})=>[h.capKind,pressed&&h.dim]}><View style={[h.capDot,drop==='time'&&h.capDotOn]}><Image source={clockIcon} style={[h.capIcon,drop==='time'&&{tintColor:C.surface}]} accessibilityIgnoresInvertColors/></View></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={tr('Условия поиска')} accessibilityState={{expanded:drop==='filter',disabled:busy}} disabled={busy} onPress={()=>toggle('filter')} style={({pressed})=>[h.capKind,pressed&&h.dim]}><View style={[h.capDot,drop==='filter'&&h.capDotOn]}><Image source={slidersIcon} style={[h.capIcon,drop==='filter'&&{tintColor:C.surface}]} accessibilityIgnoresInvertColors/></View></Pressable>
  </View></View>
  {drop==='city'&&<View style={h.cityList}><ScrollView accessibilityRole="radiogroup" accessibilityLabel={tr('Город')} keyboardShouldPersistTaps="handled">{live.map(row)}{!whole&&rest.length>0&&<Pressable accessibilityRole="button" accessibilityState={{expanded:false}} onPress={()=>setAll(true)} style={({pressed})=>[h.cityRow,pressed&&h.dim]}><Text style={[h.cityName,h.cityOn]}>{tr('Все города Казахстана')}</Text><Text style={h.capLine}>{rest.length}</Text></Pressable>}{whole&&rest.map(row)}</ScrollView></View>}
  {drop==='kind'&&kinds}
  {(drop==='time'||drop==='filter')&&form}
  {!drop&&chips}</>;
}
function GuestPanel({setFloat,onDropOpen,setFoot,setScanning,setQuiet,accountId,data,mapData,publish,selected,setSelected,setFocus,snap,showNow,expand,onHead,onReach,onAsk,onIntent,onBook,onChanged,onOpenProcess,onOpenPage,onChat,picking,setPicking,mapCenter,city,setCity,aimed,flyMe,notify,held,route,onRouteDone}:Common&{route?:{id:string;n:number}|null;onRouteDone?:()=>void;held:{point:MapPoint;n:number}|null;aimed:boolean;picking:boolean;setPicking:(value:boolean)=>void;mapCenter:React.RefObject<MapPoint|null>;setCity:(city:string)=>void}){
 // «На карте» from a page wins over the search the guest left: the panel starts clean in the target's city.
 const kept=useRef(aimed?undefined:searchOf(accountId)).current,foundAt=useRef(kept?.foundAt||0),recent=!!kept?.preview&&Date.now()-kept.foundAt<SEARCH_KEEP;
 const [draft,setDraft]=useState<GuestDraft>(()=>kept?.draft||newDraft(city));
 useEffect(()=>{const on=(id:string)=>{const next=id===accountId?guestSearches.get(id):undefined;if(next){setDraft(next.draft);setPreview(null);}};rebooked.add(on);return()=>{rebooked.delete(on);};},[accountId]);
 // hint.ask: text the request rules could not read; the guest can still send it to the AI administrator.
 const [asked,setAsked]=useState(''),[lastAsk,setLastAsk]=useState(''),[hint,setHint]=useState<{text:string;ask?:string;error?:boolean}|null>(null),[refine,setRefine]=useState<Section|'all'|''>('');
 const [preview,setPreview]=useState<Row|null>(recent?kept!.preview:null),[requestId,setRequestId]=useState(()=>liveRequests.get(accountId)||''),[live,setLive]=useState<Row|null>(null);
 const [error,setError]=useState(''),[working,setWorking]=useState(false),[index,setIndex]=useState(0),[acceptedKey,setAcceptedKey]=useState(''),[skew,setSkew]=useState(0);
 const lock=useRef(false),requestKey=useRef(''),pickThenFind=useRef(false),bookedFlat=useRef<Row|null>(null),askedFrom=useRef<MapPoint|null>(null);
 // «Заезд» under the map: the arrival the pins speak for (null: the searched one), and the arrival the strip was built round.
 const [arriveAt,setArriveAt]=useState<number|null>(null),around=useRef(kept?.draft?kept.draft.start+'+05:00':''),foundKey=useRef(''),shiftTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),latestDraft=useRef(draft);latestDraft.current=draft;
 const active=!!requestId&&(!live||['searching','ready','booking'].includes(live.status)),now=useNow(active)+skew;
 // «Избранное»: the hearts and the homes of earlier stays; they come first in what the search finds.
 // Without an account a heart asks to sign in (App.tsx), instead of failing on the server.
 // A home the guest already asked for or booked says so on its card, and is not offered as «Лучший выбор» again (guest audit 2026-12-02).
 const heldRows=(data.bookings||[]).filter((b:Row)=>(!data.user?.id||b.guest_id===data.user.id)&&['requested','confirmed'].includes(b.status)&&(Number(b.end)>Date.now()/1000||b.status==='confirmed'&&!!b.terms?.actual_checkin&&!b.terms?.actual_checkout));
 // Q-635: a home whose owner turned this guest down for overlapping dates in the last day goes to the end of the
 // results with «Владелец отказал на эти даты», so the guest does not send the same request again and wait 15 minutes.
 const askedSpan=(()=>{const a=Date.parse(draft.start+'+05:00')/1000,z=Date.parse(draft.end+'+05:00')/1000;return Number.isFinite(a)&&Number.isFinite(z)?[a,z]:null;})();
 const refused:string[]=askedSpan?(data.bookings||[]).filter((b:Row)=>(!data.user?.id||b.guest_id===data.user.id)&&b.status==='cancelled'&&Number(b.owner_rejected_at)>Date.now()/1000-86400&&Number(b.start)<askedSpan[1]&&Number(b.end)>askedSpan[0]).map((b:Row)=>String(b.property_id)):[];
 const myHeld:Record<string,string>={...Object.fromEntries(refused.map(id=>[id,tr('Владелец отказал на эти даты')])),...Object.fromEntries(heldRows.map((b:Row)=>[String(b.property_id),b.status==='requested'?tr('Ваша заявка'):tr('Ваша бронь')]))};
 // Audit 2026-12-06 (3): the card of a home with the guest's own booking says that booking, not the price and the selling lines.
 const myHeldWhen:Record<string,string>=Object.fromEntries(heldRows.map((b:Row)=>[String(b.property_id),recordSpan(b.start,b.end)+' · '+money(Number(b.amount)||0)+' · '+(b.status==='requested'?tr('Ждёт ответа владельца'):(b.terms?.actual_checkin||b.terms?.checkin_reported_at)?(guestPin(b,serverNow(data))?.label||tr('Бронь подтверждена')):tr('Бронь подтверждена'))]));
 const {mine,toggle}=useFavorites(data,onChanged),heart=(id:string)=>{if(!accountId){onIntent('favorite:'+id);return;}void toggle(id).then(text=>{if(text)setError(text);});};
 // Any change of the conditions makes the shown results stale.
 const change=(next:GuestDraft,own=true)=>{if(next.city!==draft.city){setCity(next.city);if(own)chosenCity.add(accountId);}setDraft(next);setPreview(null);setError('');setHint(null);};
 // A lost connection is already said by the line at the top of the screen; the sheet does not repeat it.
 async function guarded(task:()=>Promise<void>){if(lock.current)return;lock.current=true;setWorking(true);setError('');try{await task();}catch(e){if(!isOffline(e))setError(message(e));}finally{lock.current=false;setWorking(false);}}
 // A search never starts in the past: a stay left from an earlier hour moves forward first.
 // shift: the same search moved along the arrival strip; the map keeps its view and the sheet stays as it is.
 const find=(conditions:GuestDraft=draft,shift=false)=>guarded(async()=>{
  const next=freshDraft(conditions);
  if(next.maxPrice&&Number(next.maxPrice)<100)throw new Error(tr('Бюджет: от 100 ₸. Или оставьте поле пустым.'));
  if(next.priority==='closer'&&!next.near)throw new Error(tr('Чтобы искать ближе, сначала укажите точку на карте.'));
  setDraft(next);
  if(!shift){around.current=next.start+'+05:00';clearTimeout(shiftTimer.current);setArriveAt(null);}
  const result=await request('/api/public/matching?q='+encodeURIComponent(JSON.stringify({...matchingBody(next),around:around.current})));
  foundAt.current=Date.now();
  foundKey.current=JSON.stringify(matchingBody(next));
  if((result.properties||[]).length)noteFirstAnswer();
  const properties=rotateEquals(favouredFirst(result.properties||[],mine),Math.floor(Date.now()/3600000),p=>mine.favorites.includes(p.id));
  setPreview(old=>({...result,properties,frame:shift&&old?old.frame||old.serverTime:result.serverTime}));
  if(shift)return;
  setRefine('');setSelected('');expand(1);
 });
 // A step of the strip: the pins answer at once from what the search already said; a moment later the search runs for
 // that arrival, so the cards, their prices and «Забронировать» are for it too.
 const arriveBy=(t:number)=>{setArriveAt(t);clearTimeout(shiftTimer.current);// A search still running holds the lock: the latest step waits for it instead of being dropped.
  const run=()=>{if(lock.current){shiftTimer.current=setTimeout(run,300);return;}void find(shiftDraft(latestDraft.current,t),true);};
  shiftTimer.current=setTimeout(run,700);};
 useEffect(()=>()=>clearTimeout(shiftTimer.current),[]);
 // «Снова туда же»: the home is priced for the stay in the line first, so the card books the tariff the search would
 // (the night price too). Busy or not fitting on these conditions: the card opens without dates, and the guest picks them.
 const again=(home:Row)=>guarded(async()=>{
  const d=freshDraft({...draft,district:'',maxPrice:'',kinds:[],rooms:'',features:[],now:false,near:null,priority:'balanced'});
  let found:Row|undefined;
  try{found=((await request('/api/public/matching?q='+encodeURIComponent(JSON.stringify(matchingBody({...d,city:home.city||d.city})))))?.properties||[]).find((p:Row)=>p.id===home.id);}catch(e){if(isOffline(e))throw e;}
  if(found)onIntent('property:'+home.id,{mode:tariffOf(d,found),start:d.start,end:d.end,guests:d.guests});else onIntent('property:'+home.id);
 });
 // The AI line: free text becomes the same conditions the form builds, then the usual search runs.
 // The text is read by rules, not by a model; what the rules cut or cannot take is said, never guessed.
 // said: what the model made of a phrase the rules could not read; it is shown, so the guest sees what is searched.
 const take=(parsed:ReturnType<typeof guestRequestFromText>,said='',text='')=>{
  setLastAsk(text);
  // Understood: the conditions line now says it, so the line is free for the next request (as on the site).
  setPreview(null);setAsked('');if(parsed.draft.city!==draft.city){setCity(parsed.draft.city);chosenCity.add(accountId);}setDraft(parsed.draft);
  // A day or an hour that has passed is never moved to another one: the guest is asked for the date.
  if(parsed.past){setHint({text:[PAST_TEXT[parsed.past],parsed.note,tr('Укажите, когда нужно жильё.')].filter(Boolean).join(' '),error:true});setRefine('when');expand(2);return;}
  const note=[said,parsed.note].filter(Boolean).join(' ');
  setHint(note?{text:note}:null);
  // «Рядом»: where the guest is, if the phone knows it and it is in the searched city; otherwise the guest shows it on the map.
  const fix=getHere().fix;
  if(parsed.nearby&&!parsed.draft.near&&fix&&nearestCity(fix.point)===parsed.draft.city){void find({...parsed.draft,near:nearOf(fix.point)});return;}
  if(parsed.nearby&&!parsed.draft.near){pickThenFind.current=true;setPicking(true);expand(0);return;}
  // «У вокзала»: the landmark is found on the map and the search looks around it; not found is said, and the whole city is searched.
  // Without an account the landmark is not looked up (the service pays for each lookup): the whole city is searched, and it is said.
  if(parsed.place&&!accountId){setHint({text:[note,tr('Искать у ориентира смогу после входа. Пока показываю весь город.')].filter(Boolean).join(' ')});void find({...parsed.draft,near:null,priority:parsed.draft.priority==='closer'?'balanced':parsed.draft.priority});return;}
  if(parsed.place&&!lock.current){
   const asked=parsed.place;lock.current=true;setWorking(true);
   void (async()=>{
    let spot:Row|null=null;
    try{spot=await request('/api/operations/search/place',{city:parsed.draft.city,place:asked},undefined,undefined,'guest');}catch{/* Said below as not found. */}
    lock.current=false;setWorking(false);
    if(spot?.found){void find(nearPlace(parsed.draft,spot,asked));return;}
    setHint({text:[note,placeMissedNote(asked)].filter(Boolean).join(' ')});
    void find({...parsed.draft,near:null,priority:parsed.draft.priority==='closer'?'balanced':parsed.draft.priority});
   })();
   return;
  }
  void find(nearNow(parsed.draft));
 };
 const ask=(text:string)=>{
  // «Уборка завтра» is not a place to stay: it is the home cleaning order, the same as the «Уборка» row of the picker.
  if(cleaningAsk(text)){setAsked('');onIntent('home-cleaning');return;}
  const cities=Object.keys(mapCities),parsed=guestRequestFromText(text,draft,cities);
  setError('');
  if(parsed.understood){take(parsed,'',text);return;}
  // Nothing but what the search cannot check yet («с баней»): said at once, the model could not put it in other words either.
  if(parsed.note){setHint({text:tr('{note} Напишите день, срок, тип жилья или бюджет.',{note:parsed.note}),ask:text});return;}
  // What the rules could not read goes to the model, which says it in the words the rules do read; those words then
  // pass the same rules. No model on the server, no permission or no answer: the guest is told, never guessed for.
  if(lock.current)return;
  // The model reads free text only for someone signed in; without an account the guest is asked for the usual words.
  if(!accountId){const kind=categoryOf(draft);setHint({text:tr('Не понял запрос. Напишите, например: {example} ИИ разберёт любой текст после входа.',{example:kind==='banquet'?tr('«5 декабря на 150 гостей».'):kind==='auto'?tr('«завтра в 10:00 на час».'):kind!=='stay'?tr('«сегодня в 18:00 на 3 часа».'):tr('«завтра на сутки до 15 000».')})});return;}
  lock.current=true;setWorking(true);setHint({text:tr('ИИ разбирает запрос…')});
  void (async()=>{
   let ai:Row|null=null;
   try{ai=await request('/api/operations/search/understand',{text:text.slice(0,300)},undefined,undefined,'guest');}catch{/* Said below as «не понял». */}
   lock.current=false;setWorking(false);
   const again=ai?.status==='ok'?guestRequestFromText(String(ai.phrase),draft,cities):null;
   if(again?.understood){take(again,understoodNote(String(ai!.phrase),ai!.dropped),text);return;}
   setHint({text:notUnderstoodNote(ai?.status,ai?.dropped,categoryOf(draft)),ask:text});
  })();
 };
 // «Сейчас»: the nearest first, counted from where the guest is when the phone knows it and it is in the searched city.
 const nearNow=(next:GuestDraft):GuestDraft=>{const fix=getHere().fix;return next.now&&!next.near&&fix&&nearestCity(fix.point)===next.city?{...next,near:{...nearOf(fix.point),radius:15000},priority:'closer'}:next;};
 const chip=(action:HeadAction)=>{if(action!=='now'&&action!=='night'&&action!=='daily'&&action!=='hourly'&&action!=='weekend'&&action!=='evening'&&action!=='tomorrow'&&action!=='toi'&&action!=='party'&&action!=='memorial')return;const next=nearNow(chipDraft(action,draft));setAsked('');setLastAsk('');setHint(null);setError('');setDraft(next);setPreview(null);void find(next);};
 // «Забронировать»: the price in the list is for the searched time. If that time has passed while the list was open, the search runs again first.
 const bookFlat=(property:Row)=>{if(freshDraft(draft).start!==draft.start){setHint({text:tr('Время начала уже прошло. Обновил варианты на ближайшее время.')});setSelected('');void find(draft);return;}// One button. A home that confirms by itself is booked at once; a home whose owner answers quick requests is asked
  // first, together with the next best ones, so a refusal or silence already has the next offer coming.
  // Without an account the button asks to sign in first (App.tsx); the booking then goes on with the same stay.
  if(askFirst(property)&&accountId){void begin(property.id);return;}
  onBook(property,stayOf(property));};
 // The searched stay for one place (with the event of a banquet), and its page opened with that stay and its searched price.
 const stayOf=(property:Row):MapStay=>({mode:tariffOf(draft,property),start:draft.start,end:draft.end,guests:draft.guests,...(draft.occasion?{occasion:draft.occasion}:{})});
 // The owner's reliability found by the search goes with it: the page says it too, as the short card did.
 // A card of many alike may show a free room while the first one is taken: its page is the page of the first (lead).
 // Q-602: the card of a home the guest already asked for or booked opens that booking, not the page with «Забронировать».
 // The last row, as myHeld and myHeldWhen keep it (Object.fromEntries): the card opens the booking it shows.
 const openFlat=(property:Row)=>{const own=[...heldRows].reverse().find((b:Row)=>String(b.property_id)===String(property.id)||String(b.property_id)===String(property.lead||''));if(own){onOpenProcess('booking',String(own.id));return;}openListing(property);};
 // Q-603: a home opened from «Избранное» or the list carries no owner's rating: it is taken from the same home elsewhere
 // in what the guest already has, so the owner reads the same on every way in.
 const hostFor=(property:Row)=>property.host||[...(mapData?.properties||[]),...(data.properties||[])].find((x:Row)=>x.id===property.id&&x.host)?.host;
 const openListing=(property:Row)=>onIntent('property:'+(property.lead||property.id),{...stayOf(property),...(Number(property.estimate?.amount)>0?{amount:Number(property.estimate.amount)}:{}),...(hostFor(property)?{host:hostFor(property)}:{})});
 // What narrows a search beyond the place, the time and the guests. An empty result offers to drop these and look again.
 const narrowed=!!(draft.district||draft.maxPrice||draft.features.length||draft.priority!=='balanced'||draft.near||(categoryOf(draft)!=='stay'?draft.kinds.length<allKinds(categoryOf(draft)).length:draft.kinds.length)||draft.rooms||draft.now);
 const retry=(next:GuestDraft)=>{setHint(null);setError('');setDraft(next);setPreview(null);void find(next);};
 const widen=()=>retry({...draft,district:'',maxPrice:'',features:[],priority:'balanced',near:null,kinds:allKinds(categoryOf(draft)),rooms:'',now:false});
 // «Изменить условия» of the results and «Условия» among the tokens: every condition as a list. A token opens its own
 // part of the form; a second tap on it closes the form again.
 const openPart=(part:Section|'all')=>{if(snap>0&&refine===part){setRefine('');expand(preview?1:0);}else{setRefine(part);expand(2);}},toggleRefine=()=>openPart('all');
 // «Помогайки»: the steps that narrow the answer on the phone, each with the card that was in view when it was taken;
 // the ones taken back are not offered again. A new answer starts clean.
 const desk=useDesk();
 const [listOpen,setListOpen]=useState(false),[floatChips,setFloatChips]=useState<ReactNode>(null),[catOpen,setCatOpen]=useState(false);
 const [steps,setSteps]=useState<{id:string;at:string}[]>([]),[tried,setTried]=useState<string[]>([]),[anchor,setAnchor]=useState('');
 useEffect(()=>{setSteps([]);setTried([]);setAnchor('');},[preview?.frame||preview?.serverTime]);
 const stepIds=steps.map(v=>v.id);
 const here=useHere();
 const meInCity=!!here.fix&&nearestCity(here.fix.point)===draft.city;
 // What the steps leave of the answer: the cards, the pins and the one line of the closed sheet show the same places.
 const from=meInCity&&here.fix?nearOf(here.fix.point):null,shownAll:Row[]=preview?(stepIds.length?narrowFlats(preview.properties||[],stepIds,{draft,from}):preview.properties||[]):[],skipped=avoided.get(accountId),shown=skipped&&skipped.until>Date.now()/1000?shownAll.filter((p:Row)=>String(p.id)!==skipped.id):shownAll,
  // Q-707: the list under the map leaves out the home whose owner cancelled, as the pins do (not only the pins).
  listed:Row|null=preview&&skipped&&skipped.until>Date.now()/1000?{...preview,properties:(preview.properties||[]).filter((p:Row)=>String(p.id)!==skipped.id)}:preview;
 const stepOn=(id:string,at:string)=>{setAnchor('');setSelected('');setSteps(list=>[...list,{id,at}]);},stepBack=()=>{const last=steps[steps.length-1];if(!last)return;setSelected('');setAnchor(last.at);setTried(list=>[...list,last.id]);setSteps(list=>list.slice(0,-1));};
 // The conditions as tokens; an empty answer blames the ones that leave nothing free.
 const tokens=guestTokens(freshDraft(draft)),blamed=preview&&!(preview.properties||[]).length?blamedTokens(preview.empty,tokens):[];
 useEffect(()=>{if(requestId||preview)expand(1);if(kept&&kept.draft.city!==city)setCity(kept.draft.city);},[]);
 useEffect(()=>{guestSearches.set(accountId,{draft,preview,foundAt:foundAt.current});},[draft,preview]);
 // A flat chosen in the list or on the map is shown in the opened sheet, which never closes for it.
 // A phone shorter than 700px opens the sheet fully, so that «Забронировать» is on screen.
 const lowScreen=useWindowDimensions().height<700;
 useEffect(()=>{if(!selected||!(preview||requestId))return;const need=preview&&!requestId&&lowScreen?2:1;if(snap<need)expand(need);},[selected]);
 useEffect(()=>{if(!picking)pickThenFind.current=false;},[picking]);
 const begin=(prefer?:string)=>guarded(async()=>{
  requestKey.current||=uid();
  // The beams start where the guest is, if the phone told us (here.ts): no new prompt here.
  askedFrom.current=null;
  const fix=getHere().fix;
  if(fix&&fix.accuracy<=1500)askedFrom.current=fix.point;
  const result=await request('/api/operations/matching/begin',{...matchingBody(freshDraft(draft)),...(prefer?{prefer}:{}),requestKey:requestKey.current,consent:true},undefined,undefined,'guest');
  liveRequests.set(accountId,result.id);setSkew(result.serverTime-Date.now()/1000);setLive(result);setRequestId(result.id);setIndex(0);setAccepted(false);expand(1);
 });
 const reset=()=>{askedFrom.current=null;liveRequests.delete(accountId);requestKey.current='';setRequestId('');setLive(null);setPreview(null);setAccepted(false);setIndex(0);};
 const cancel=()=>guarded(async()=>{if(active)await request('/api/operations/matching/cancel',{id:requestId},undefined,undefined,'guest');reset();});
 usePoll(async()=>{
  try{const result=await request('/api/operations/matching/state',{id:requestId},undefined,undefined,'guest');setSkew(result.serverTime-Date.now()/1000);setLive(result);}
  catch(e){if(e instanceof ApiError&&e.status===404)reset();else if(e instanceof ApiError)setError(message(e));}
 },3000,active);
 const offers:Row[]=live?.properties||[],offer=offers[Math.min(index,Math.max(0,offers.length-1))];
 // Consent belongs to one offer and its terms; a different offer shown after a poll is not accepted.
 const offerKey=offer?offer.offerId+':'+offer.estimate.amount+':'+offer.policy.version:'',accepted=!!offerKey&&acceptedKey===offerKey,setAccepted=(value:boolean|((v:boolean)=>boolean))=>setAcceptedKey((typeof value==='function'?value(accepted):value)?offerKey:'');
 const book=()=>guarded(async()=>{
  if(!offer||!live)return;
  bookedFlat.current=offer;
  await request('/api/operations/matching/book',{id:live.id,offerId:offer.offerId,start:live.filters.start,end:live.filters.end,guests:Number(live.filters.guests),billingMode:live.filters.mode,expectedAmount:offer.estimate.amount,expectedPolicyVersion:offer.policy.version,acceptTerms:true},undefined,'match:'+live.id,'guest');
  const state=await request('/api/operations/matching/state',{id:live.id},undefined,undefined,'guest');setLive(state);await onChanged();
 });
 // The guest's own confirmed stays stand on the map among the homes and say the next step (guest-trips.ts);
 // «Маршрут» leads to the home on our own map, the same way the cleaner is led (Navigator.tsx).
 const mapSkew=mapData?.serverTime&&mapData?.receivedAt?Number(mapData.serverTime)-Number(mapData.receivedAt):0,nav=useTrip('guest',mapSkew);
 // The fresher of the two answers (Q-371): the map search can be a minute older than /api/state, and the line said «16 мин» of a 15-minute window.
 const stayNow=Math.max(serverNow(data),mapData?serverNow(mapData):0);
 // «Вы заселились?» on a cancelled booking (lib/approvals.ts stay-check) waits for the guest in «Мои брони» (2026-11-27):
 // it counts in this line, and the line is shown for it even when no other booking is going.
 const stayChecks=(data.approvals||[]).filter((c:Row)=>c.kind==='stay-check'&&c.canDecide).length;
 // Q-775: a cancelled booking whose refund or deposit the guest has not confirmed waits for the guest too: the line is
 // shown for it, counts it and opens it, saying «проверьте возврат 3 500 ₸».
 const refunds=(data.bookings||[]).filter((b:Row)=>b.guest_id===data.user?.id&&guestMoneyWaits(b)>0);
 const tripThreads=guestThreads(data,stayNow,data.paymentMode),tripWaiting=tripThreads.filter(t=>t.yours).length+stayChecks+refunds.filter((b:Row)=>!tripThreads.some(t=>t.yours&&t.id===b.id)).length;
 // One booking waits for the guest: the line names what it waits for and opens that booking at once, not the list
 // where it hid among the finished ones (2026-11-29: «1 ждёт вас» led to «Завершённые» with nothing to do in sight).
 const waitingOne=tripWaiting===1?(tripThreads.find(t=>t.yours)?.id||refunds[0]?.id||String((data.approvals||[]).find((c:Row)=>c.kind==='stay-check'&&c.canDecide)?.id||'').replace(/^stay-check:/,'')):'';
 // The stay the guest is at now (arrival passed or within 15 minutes, not left) wins over a past stay to rate (Q-678):
 // at the door of the second booking the line named and opened the first one with «Оцените проживание».
 const hereNow=tripThreads.filter(t=>!t.finished).map(t=>(data.bookings||[]).find((b:Row)=>b.id===t.id)).find((b:Row|undefined)=>!!b&&Number(b.start)<=stayNow+900&&!b.terms?.actual_checkout&&!b.terms?.checkout_reported_at&&!['cancelled','completed','expired','rejected','requested'].includes(String(b.status)));
 const tripOne=hereNow&&(!waitingOne||tripThreads.find(t=>t.id===waitingOne)?.finished)?String(hereNow.id):waitingOne;
 const tripOneThread=tripOne?tripThreads.find(t=>t.id===tripOne):undefined;
 // Q-924: money still with the owner is said before «оцените»: a finished stay with its deposit held says «ждём депозит 5 000 ₸».
 const tripRefund=tripOne&&(!tripOneThread||tripOneThread.finished)?refunds.find((b:Row)=>b.id===tripOne):undefined;
 const refundWhat=(b:Row)=>guestDepositAwaited(b)?tr('ждём депозит {sum}',{sum:money(guestMoneyWaits(b))}):guestRefundAwaited(b)?tr('ждём возврат {sum}',{sum:money(guestMoneyWaits(b))}):tr('проверьте возврат {sum}',{sum:money(guestMoneyWaits(b))});
 const tripWhat=tripRefund?refundWhat(tripRefund):tripOneThread?(tripOneThread.finished?tr('оцените «{title}»',{title:tripOneThread.title}):tr('ждёт вас: «{title}»',{title:tripOneThread.title})):tripOne?tr('вы заселились?'):'';
 const openTrips=()=>tripOne?onOpenProcess('booking',tripOne):onOpenPage('bookings');
 // The nearest booking says its time, not «ждёт вас: «2-комнатная · ТЕС…»» (guest audit 2026-12-02): the answer of the owner,
 // the arrival, the leaving. The title is in the card it opens.
 const going=tripThreads.filter(t=>!t.finished).sort((a,b)=>a.at-b.at),nearest=hereNow||(going.length?(data.bookings||[]).find((b:Row)=>b.id===going[0].id):null);
 const nearText=!nearest?'':(()=>{const w=wordsOf(nearest),terms=nearest.terms||{};
  if(nearest.status==='requested')return tr('ответ владельца через {n} мин',{n:Math.max(1,Math.floor((Number(nearest.expires_at)-stayNow)/60))});
  if(terms.checkout_reported_at)return tr('{leave} отмечен',{leave:w.leave});
  if(terms.actual_checkin)return w.leave.toLowerCase()+' '+threadWhen(Number(nearest.end),stayNow);
  if(terms.checkin_reported_at)return tr('ждём владельца');
  // «оплатите» only while nothing is paid or reported (Q-056): after «я оплатил» the transfer is being checked, after the
  // owner's «получено» the line names the arrival alone, so nobody pays twice.
  const verified=nearest.payment_status==='owner_verified',lead=verified?'':terms.payment_reported_at?tr('перевод на проверке')+' · ':tripThreads.find(t=>t.id===nearest.id)?.yours?tr('оплатите')+' · ':'';
  return lead+w.arrive.toLowerCase()+' '+threadWhen(Number(nearest.start),stayNow);})();
 // Audit 2026-12-06 (2): only past or lapsed bookings: no «· 0», the line says there is nothing current.
 // Q-993: several things wait: the first in words («проверьте возврат 12 500 ₸ · ещё 2»), not a bare «· 3».
 const tripMany=refunds.length?refundWhat(refunds[0])+' · '+tr('ещё {n}',{n:tripWaiting-1}):tr('ждут вас: {n}',{n:tripWaiting});
 const tripCount=going.length||tripWaiting,tripText=' · '+(tripOneThread?.finished?tripWhat:nearText?nearText+(going.length>1?' · '+tr('ещё {n}',{n:going.length-1}):''):tripWhat||(tripWaiting>1?tripMany:tripCount?String(tripCount):tr('нет текущих')));
 const stays:(MapPin&{id:string;start:number;canGo:boolean;propertyId:string})[]=(mapData?.processes||[]).flatMap((p:Row)=>{
  const own=p.kind==='booking'?(data.bookings||[]).find((b:Row)=>b.id===p.id):null,point=pointOf(p),state=own?guestPin(own,stayNow,data.paymentMode):null;
  return own&&point&&state?[{key:'booking:'+p.id,id:String(p.id),propertyId:String(own.property_id),point,title:p.title,label:state.label,tone:state.tone,act:pinAct('guest',tripThreads,data,stayNow,t=>t.id===p.id)||undefined,chain:(t=>t?threadChain(t):undefined)(tripThreads.find(t=>t.id===p.id)),start:Number(own.start),canGo:p.location?.precision==='exact'&&own.status==='confirmed'&&!own.terms?.actual_checkout&&own.start<stayNow+86400&&own.end>stayNow}]:[];
 }).sort((a:{start:number},b:{start:number})=>a.start-b.start);
 const staysKey=stays.map(v=>v.key+v.label+(v.act?.label||'')+(v.chain?.states.join('')||'')).join();
 // A way that is not built is said over the map, with the address, and the booking opens again (guest audit 2026-12-02, 17).
 const go=(stay:{id:string;title?:string;point:MapPoint})=>{setSelected('');expand(0);void nav.start({kind:'booking',id:stay.id,title:stay.title||tr('Жильё'),target:stay.point}).then(failed=>{if(!failed)return;const address=String((data.bookings||[]).find((x:Row)=>x.id===stay.id)?.address||'');notify(address?tr('Маршрут не построился: {why} Адрес: {address}',{why:failed,address}):failed);onOpenProcess('booking',stay.id);});};
 // «Маршрут» from the card of a booking or a row of «Мои брони» (App.tsx, 2026-11-29): the way starts as soon as the
 // stay is on the map. A map answer older than this visit may not have the booking yet, so only a fresh one says no.
 const routeSeen=useRef(0),routeAt=useRef(Date.now()/1000);
 useEffect(()=>{
  if(!route||routeSeen.current===route.n)return;
  // A booking in another city is not in this city's map: the map moves there first, as «На карте» does.
  const own=(data.bookings||[]).find((x:Row)=>x.id===route.id),where=String(own?.city||'');
  if(where&&mapCities[where]&&where!==city){setCity(where);return;}
  const v=stays.find(x=>x.id===route.id),fresh=!!mapData&&Number(mapData.receivedAt)>=routeAt.current-1&&(!where||!mapCities[where]||mapData.city===where);
  if(v?.canGo){routeSeen.current=route.n;onRouteDone?.();go(v);return;}
  if(fresh){routeSeen.current=route.n;onRouteDone?.();notify(tr('Маршрут откроется за сутки до заезда, когда владелец подтвердит бронь и точку жилья.'));}
 },[route?.n,staysKey,mapData?.receivedAt,city]);
 // Each beam goes along the roads, like a route: the first few are asked from the server one by one, the rest stay straight.
 const [roads,setRoads]=useState<BeamRoads>({}),roadAsked=useRef(new Set<string>());
 const askRoads=(lines:MapLine[])=>{
  const fresh=lines.map((line,i)=>({line,i,key:roadKey(line)})).filter(v=>!roadAsked.current.has(v.key));if(!fresh.length)return;
  for(const v of fresh)roadAsked.current.add(v.key);
  void (async()=>{for(const v of fresh){
   let path:[number,number][]|null=null;
   if(v.i<ROAD_BEAMS)try{path=(await request('/api/operations/map/beam',{propertyId:v.line.key.replace(/^beam:/,''),longitude:v.line.from[0],latitude:v.line.from[1]},undefined,undefined,'guest')).path||null;}catch{/* The beam stays straight. */}
   setRoads(known=>({...known,[v.key]:path}));
  }})();
 };
 // Pins follow the stage: catalogue, checked candidates, then owners who are answering.
 const stageKey=(requestId?'live':preview?'preview:'+(preview.frame||preview.serverTime)+':'+stepIds.join():'base:'+draft.city)+':'+mine.favorites.length;
 // The arrival the pins speak for, and the homes free only later on the guest's other conditions («С 19:00»).
 const arrival=arrivalOf(preview),at=arrival?arriveAt!==null&&arrival.steps.includes(arriveAt)?arriveAt:arrival.at:0;
 const later:Row[]=arrival&&!stepIds.length?(preview?.later||[]).filter((p:Row)=>!shown.some(x=>x.id===p.id)):[];
 const counts=arrival?countsAt([...shown,...later],arrival):[];
 // A pin «С 19:00» tapped on the map moves the arrival there; the card of that home opens once the search answers for it.
 // Q-551: the arrival is not moved for the whole search without a word: the picked home says when it is free, and the
 // search moves there only by the guest's tap on «Искать с …».
 const laterPick=(()=>{if(!arrival||!selected)return null;const p=[...shown,...later].find(x=>x.id===selected);if(!p)return null;const state=homeAt(p,arrival,at);return state.state==='later'&&state.from&&state.from!==at?{title:String(p.title||''),from:state.from}:null;})();
 // What the card of a found home says about its readiness at the searched arrival.
 const readiness=(p:Row)=>{if(!arrival)return null;const state=homeAt(p,arrival,arrival.at);return state.state==='ready'||state.state==='check'?{text:cardWords(state,arrival.at),check:state.state==='check'}:null;};
 // Prices the guest has opened turn grey on the map, as on Airbnb; the set lives as long as the map does.
 const [opened,setOpened]=useState<string[]>([]);
 useEffect(()=>{if(selected&&!opened.includes(selected))setOpened(v=>[...v,selected]);},[selected]);
 useEffect(()=>{
  // The guest's map says the price alone, as Airbnb and Vrbo do (the user's rule of 2026-11-25): no heart, no sign, no «+N».
  // A home whose owner the guest waits for breathes on the map, as the car on its way in a taxi app.
  const clockNow=serverNow(data),waiting=new Set((data.bookings||[]).filter((b:Row)=>b.guest_id===data.user?.id&&b.status==='requested'&&Number(b.expires_at)>clockNow).map((b:Row)=>b.property_id));
  const pin=(p:Row,tone:MapPin['tone']):MapPin[]=>{const point=pointOf(p),amount=p.estimate?.amount??p.price;return point?[{key:p.id,point,title:p.title,label:short(amount),tone:waiting.has(p.id)&&(tone==='home'||tone==='booking')?'pending':tone,plain:true,seen:opened.includes(p.id),rank:typeof amount==='number'?amount:0}]:[];};
  // On the way the map shows only the way: the home, the guest's point and the road between them.
  if(nav.trip){
   const target=stays.filter(v=>v.id===nav.trip!.id).map(({id,start,canGo,propertyId,...m})=>m),me:MapPin[]=nav.here&&nav.status!=='arrived'?[{key:'me',point:nav.here.point,title:tr('Вы'),label:tr('Вы'),tone:'active'}]:[];
   const path=nav.state?.path;
   publish([...target,...me],'nav:'+nav.trip.id+':'+nav.rerouted,{lines:path&&path.length>1?[{key:'nav:'+nav.trip.id,from:path[0],to:path[path.length-1],tone:'nav',path}]:[]});
  }
  // A booking made: the flat that was booked stays on the map, green, and the rest leave it.
  else if(requestId&&live?.status==='booked'){const flat=bookedFlat.current;publish(flat?pin(flat,'booked').map(p=>({...p,label:tr('✓ Бронь')})):[],'booked:'+live.id);}
  // A flat being asked carries the end of its owner's time to answer, moved to this phone's clock.
  else if(requestId&&live){
   // Beams start at the searched point; a request restored after a restart starts them at the middle of the map.
   const near=live.filters?.near,from=beamOrigin(near?[Number(near.longitude),Number(near.latitude)]:null,askedFrom.current);
   const asked=[...(live.pendingProperties||[]).flatMap((p:Row)=>pin(p,'pending').map(m=>Number(p.askExpiresAt)?{...m,until:Number(p.askExpiresAt)}:m)),...offers.flatMap(p=>pin(p,'offer'))];
   const straight=live.status==='searching'||live.status==='ready'||live.status==='booking'?beams(from,asked):[];
   askRoads(straight);
   publish(asked,'live:'+live.id+':'+offers.length+':'+(live.pendingProperties||[]).length,{lines:roadBeams(straight,roads)});
  }
  else if(preview){
   // With the arrival strip each pin says what the home is at the chosen arrival: its price when it is ready then.
   const found:MapPin[]=[...shown,...later].flatMap((p:Row)=>pin(p,p.quickRequest?'booking':'home').map(m=>{
    if(!arrival)return p.match?.best&&!isQuiet(draft)?{...m,best:true}:m;
    const state=homeAt(p,arrival,at),away=state.state==='later'||state.state==='busy';
     // The price stays the label; a home not ready at the chosen arrival is only quieter.
    return {...m,...(away?{dim:true}:{})};
   }));
   // Searched around a point held on the map: thin beams from that point to what was found, so the guest sees the zone.
   const held0=heldAt.current,from=held0&&draft.near&&nearOf(held0).longitude===draft.near.longitude&&nearOf(held0).latitude===draft.near.latitude?held0:null;
   // The guest's own confirmed stays stand on the map over the answer, with their next step («Заезд 19:38»), never as an
   // ordinary price among the others (guest audit 2026-12-04, 10).
   const own=stays.map(({id,start,canGo,propertyId,...m})=>m),homes=found.filter(m=>!stays.some(v=>v.propertyId===m.key));
   publish([...homes,...own],stageKey+':'+staysKey,{lines:from?homes.slice(0,8).map(m=>({key:'beam:'+m.key,from,to:m.point,tone:'answer' as const})):[]});
  }
  // The guest's own stays are not on the map: they are in «Мои брони» under the line (the concept of 2026-11-25).
  else publish([...(mapData?.properties||[]).filter((p:Row)=>!stays.some(v=>v.propertyId===p.id)).flatMap((p:Row)=>pin(p,'home')),...stays.map(({id,start,canGo,propertyId,...m})=>m)],stageKey+':'+(mapData?.properties?.length||0)+':'+staysKey);
 },[requestId,live,preview,shown.map((p:Row)=>p.id).join(),mapData,data.bookings,draft.city,staysKey,nav.trip,nav.here,nav.route,nav.rerouted,roads,mine.favorites.join(),at,opened.join()]);
 // Where the guest is: on the first point from the phone the search moves to the guest's city, and once that city's
 // homes are on the map, the map flies to the guest. Anything the guest is already doing (a search, a request, a trip,
 // «На карте» from a page) wins: then the point is only a dot on the map.
 const placed=useRef<'no'|'city'|'done'>('no');
 useEffect(()=>{
  if(placed.current==='done'||!here.fix)return;
  if(aimed||recent||requestId||preview||draft.near||nav.trip||chosenCity.has(accountId)){placed.current='done';return;}
  const near=nearestCity(here.fix.point);
  // Far from every city of the service: the map flies to the guest instead of keeping another city on screen. It waits
  // for the first answer of the map, so the framing of those pins (a new focusKey) does not take the view away again.
  if(!near){if(!mapData)return;placed.current='done';flyMe();if(here.fix.accuracy<=5000)notify(tr('Рядом с вами жилья сервиса пока нет. Нужен город — напишите его в строке, например «Алматы завтра».'));return;}
  // The city moves only once the map of the current one has answered, and never away from the guest's own stays there.
  if(placed.current==='no'){if(!mapData)return;placed.current='city';if(near!==draft.city){if(stays.length){placed.current='done';return;}change({...draft,city:near,district:'',near:null},false);notify(tr('Вы в городе {near}. Нужен другой город — напишите его в строке, например «Астана завтра».',{near}));return;}}
  if(mapData&&mapData.city===near){placed.current='done';flyMe();}
 },[here.fix,mapData]);
 // A finger held on the map: the search runs around that point (5 km), in the city it lies in. The exact point is only
 // drawn on this phone; the search gets it rounded, as a point picked under the marker.
 const heldAt=useRef<MapPoint|null>(null);
 useEffect(()=>{
  if(!held)return;
  if(requestId||nav.trip){notify(tr('Сначала завершите текущий подбор или поездку.'));return;}
  if(lock.current){notify(tr('Секунду: ещё ищем по прошлой точке.'));return;}
  const where=nearestCity(held.point);
  if(!where){notify(tr('Здесь пока нет жилья сервиса. Удерживайте палец на месте в городе.'));return;}
  if(where!==draft.city){setCity(where);chosenCity.add(accountId);}
  heldAt.current=held.point;
  // A point held in «Где ищем?» answers that question: the marker mode ends here.
  if(picking){pickThenFind.current=false;setPicking(false);}
  notify(tr('Ищем жильё в 5 км от этой точки.'));
  void find({...draft,city:where,district:where===draft.city?draft.district:'',near:nearOf(held.point)});
 },[held?.n]);
 // The radar on the map runs while flats are searched and while owners are being asked.
 const scanning=(working&&!requestId)||(!!requestId&&(!live||live.status==='searching'));
 useEffect(()=>{setScanning(scanning);return()=>setScanning(false);},[scanning]);
 // A memorial meal: the map keeps still, nothing on it plays joy.
 useEffect(()=>{setQuiet(isQuiet(draft));return()=>setQuiet(false);},[draft.occasion]);
 useEffect(()=>{if(offers.length&&selected){const at=offers.findIndex(p=>p.id===selected);if(at>=0&&at!==index){setIndex(at);setAccepted(false);}}},[selected]);

 const pickView=<View style={h.block}><Text style={h.title}>{tr('Где ищем?')}</Text><Text style={h.note}>{tr('Передвиньте карту так, чтобы метка стояла в нужном месте. Или просто удерживайте палец на нужном месте карты. Владельцам точка не передаётся, для подбора она округляется.')}</Text><Action title={tr('Искать рядом с этой точкой')} onPress={()=>{const c=mapCenter.current,near=c?{longitude:Math.round(c[0]*100)/100,latitude:Math.round(c[1]*100)/100,radius:5000}:null,search=pickThenFind.current&&!!near;pickThenFind.current=false;if(near)change({...draft,near});setPicking(false);if(search)void find({...draft,near});else expand(1);}}/><Action secondary title={tr('Отмена')} onPress={()=>{const fromLine=pickThenFind.current;pickThenFind.current=false;setPicking(false);expand(fromLine?0:1);}}/></View>;

 // The home «Забронировать» was pressed on is kept in the request itself, so it survives a change of role or a restart.
 const preferId=typeof live?.filters?.prefer==='string'?live.filters.prefer:'';
 // Nobody answered in time: an ordinary request to that owner, for the stay the request was made for, priced again
 // by the same search (the night price too). Not free any more: its card opens, and the guest picks the dates.
 const direct=()=>guarded(async()=>{
  const filters=live!.filters,id=preferId,local=(iso:string)=>new Date(Date.parse(iso)+5*3600000).toISOString().slice(0,16);
  let found:Row|undefined;
  try{const {prefer,...conditions}=filters;found=((await request('/api/public/matching?q='+encodeURIComponent(JSON.stringify(conditions))))?.properties||[]).find((p:Row)=>p.id===id);}catch(e){if(isOffline(e))throw e;}
  reset();
  if(found)onBook(found,{mode:filters.mode==='night'?(found.estimate?.billingMode==='nightly'?'nightly':'daily'):filters.mode,start:local(filters.start),end:local(filters.end),guests:Number(filters.guests),...(filters.occasion?{occasion:String(filters.occasion)}:{})});
  else onIntent('property:'+id);
 });
 const renderLive=()=>{
  const status=live?.status||'searching',booked=status==='booked',step=booked?3:status==='ready'||status==='booking'?2:1;
  const booking=booked?(data.bookings||[]).find((b:Row)=>b.id===live?.bookingId):null;
  return <View style={h.block}><Stage steps={[tr('Условия'),tr('Владельцы'),tr('Предложение'),tr('Бронь')]} current={step}/>{!live&&<View style={h.row}><Thinking size="sm"/><Text style={h.note}>{tr('Восстанавливаем ваш подбор…')}</Text></View>}{live&&status==='searching'&&<><Text accessibilityRole="header" style={h.cardTitle}>{tr('Спрашиваем владельцев')}</Text><View style={h.row}><Thinking size="sm"/><Text style={h.note}>{tr('Ждём ответа владельцев: {pending} из {sent}.',{pending:live.pending,sent:live.sent})}</Text></View><Text style={h.timer} accessibilityLabel={tr('До конца подбора {v}',{v:countdown(live.expiresAt-now)})}>{countdown(live.expiresAt-now)}</Text>{/* Who was asked and who has answered: one row per home, the same homes that pulse on the map. */}<View>{offers.map(p=><View key={p.id} style={h.asked}><View style={[h.askedDot,{backgroundColor:C.success}]}/><Text numberOfLines={1} style={[h.eventTitle,h.grow]}>{p.title}</Text><Text style={h.reason}>{tr('Готов принять')}</Text></View>)}{(live.pendingProperties||[]).map((p:Row)=><View key={p.id} style={h.asked}><View style={[h.askedDot,{backgroundColor:C.gold}]}/><Text numberOfLines={1} style={[h.eventTitle,h.grow]}>{p.title}</Text><Text style={h.note}>{tr('ждём…')}</Text></View>)}</View><Text style={h.note}>{tr('Бронь на этом шаге не создаётся.')}</Text></>}{live&&(status==='ready'||status==='booking')&&offer&&<><Text accessibilityRole="header" style={h.cardTitle}>{tr('Владелец подтвердил готовность')}</Text>{offers.length>1&&<View style={h.row}><Action secondary title={tr('← Назад')} disabled={index===0} onPress={()=>{setIndex(index-1);setAccepted(false);setSelected(offers[index-1].id);}}/><Text style={h.note}>{tr('{n} из {all}',{n:index+1,all:offers.length})}</Text><Action secondary title={tr('Ещё →')} disabled={index>=offers.length-1} onPress={()=>{setIndex(index+1);setAccepted(false);setSelected(offers[index+1].id);}}/></View>}<View style={h.card}>{!!offer.photos?.[0]&&<Photo id={offer.photos[0]} alt={tr('{title}, фото',{title:offer.title})}/>}<Text style={h.cardTitle}>{offer.title}</Text><Text style={h.note}>{[offer.city,offer.district].filter(Boolean).join(' · ')}</Text><Text style={h.price}>{money(offer.estimate.amount)}</Text>{!!windowBadge(offer.estimate.window)&&<Text style={h.reason}>✦ {windowBadge(offer.estimate.window)}</Text>}{!!dealBadge(offer.estimate.deal)&&<Text style={h.reason}>✦ {dealBadge(offer.estimate.deal)}</Text>}{!!offer.host&&<View style={{marginTop:8}}><ReliabilityBadge value={offer.host} title={tr('Владелец')}/></View>}<Text style={h.note}>{date(Date.parse(live.filters.start)/1000)} → {date(Date.parse(live.filters.end)/1000)}{tr(' · гостей: {n}',{n:live.filters.guests})}{'\n'}{tr('Депозит отдельно: {v}',{v:offer.policy?.deposit?money(offer.policy.deposit):tr('не требуется')})}</Text>{shownReasons(offer.match?.reasons,{maxPrice:String(live.filters.maxPrice)===NO_BUDGET?'':String(live.filters.maxPrice||'')},BATH_KINDS.includes(offer.details?.type)).map((reason:string)=><Text key={reason} style={h.reason}>✓ {reason}</Text>)}{!!offer.policy?.house_rules&&<Text style={h.note}>{tr('Правила: {v}',{v:offer.policy.house_rules})}</Text>}<Text style={h.timerSmall}>{tr('Предложение действует ещё {v}',{v:countdown(offer.offerExpiresAt-now)})}</Text><SwipeConfirm label={status==='booking'?tr('Оформляем…'):tr('Проведите: забронировать')} disabled={working||status==='booking'} onConfirm={book}/><Text style={h.note}>{tr('Проводя кнопку, вы соглашаетесь со стоимостью, депозитом и правилами жилья.')}</Text></View><Text style={h.note}>{tr('Сейчас платить не нужно. Бронь подтвердится сразу: владелец уже ответил «Готов». Когда и как платить, будет в карточке брони.')}</Text></>}{live&&booked&&<><Text accessibilityRole="header" style={h.cardTitle}>{booking?.status==='confirmed'?tr('Бронь подтверждена'):tr('Заявка отправлена владельцу')}</Text><Text style={h.note}>{booking?.status==='confirmed'?tr('Адрес, оплата и инструкция «Как заселиться» — в карточке брони.'):tr('После подтверждения в карточке брони появятся точный адрес, как получить ключи и номер Kaspi владельца для оплаты.')}</Text><Action title={booking?tr('Открыть бронь'):tr('Мои брони')} onPress={()=>booking?onOpenProcess('booking',booking.id):onOpenPage('bookings')}/><Action secondary title={tr('Новый подбор')} onPress={reset}/></>}{live&&['empty','expired','cancelled'].includes(status)&&<><Text accessibilityRole="header" style={h.cardTitle}>{status==='empty'?tr('Сейчас никто не подтвердил'):status==='expired'?tr('Время подбора вышло'):tr('Подбор отменён')}</Text><Text style={h.note}>{status==='empty'?''+(preferId?tr('Владельцы не ответили за отведённое время. Можно отправить обычную заявку: владелец ответит, когда увидит её.'):tr('Подходящие владельцы не ответили или отказали. Попробуйте изменить время, бюджет или район.'))+'':tr('Условия сохранены. Можно запустить подбор заново.')}</Text>{!!preferId&&<Action title={tr('Отправить заявку владельцу')} disabled={working} onPress={()=>void direct()}/>}<Action secondary={!!preferId} title={tr('Изменить условия')} onPress={reset}/></>}{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{active&&<Action secondary danger title={tr('Отменить подбор')} disabled={working||status==='booking'} onPress={cancel}/>}</View>;
 };

 // Under the line the collapsed sheet shows one thing: a message, the flat tapped on the map, or the "Сейчас" card.
 const picked=snap===0&&!preview&&selected?(mapData?.properties||[]).find((p:Row)=>p.id===selected):null;
 // The guest's own stay tapped on the map, or the nearest one that can be reached now.
 const stay=snap===0?stays.find(v=>v.key===selected)||null:null,near=stays.find(v=>v.canGo)||null;
 const trips=guestTrips(data,serverNow(data));
 // A token or «Условия» was tapped: the sheet is the form alone, the bookings and the quick chips wait under the collapsed sheet.
 const formOnly=!!refine&&snap>0;
 // Where the sheet stood before the category picker opened: it returns there when the picker closes.
 const before=useRef(0);
 // As in the concept of 2026-11-25 (Bolt, Freenow): the line, one plate «где · когда» with the category at its start, one button.
 const plateOn=(snap===0||!!preview)&&!formOnly&&blamed.length===0;
 const pickKind=(c:Category,k:string|null)=>{setAsked('');setLastAsk('');const next=withKind(draft,c,k);change(next);/* Another category is another map: its places are shown at once, not the homes left from before. */if(categoryOf(next)!==categoryOf(draft))void find(next);};
 const head=<MapSheetHead role="guest" text={asked} onText={setAsked} onSend={ask} onChip={chip} chips={!formOnly} quick={false} category={categoryOf(draft)} kind={draft.kinds.length===1?draft.kinds[0]:''} choice={kindChoice(draft)} recent={lastAsk} onKind={pickKind} pickerOpen={catOpen} onPicker={open=>{if(open){before.current=snap;if(snap<2)expand(2);}else{setCatOpen(false);if(before.current<2&&snap===2)expand(before.current);}}} busy={working} conditions={formOnly||catOpen?null:plateOn?(category:ReactNode)=><GuestTokens tokens={tokens} blamed={blamed} open={snap>0?(refine||(preview?'':'all')):''} line busy={working} lead={category} onOpen={openPart} onClear={token=>retry({...draft,...token.clear})}/>:<GuestTokens tokens={tokens} blamed={blamed} open={snap>0?(refine||(preview?'':'all')):''} busy={working} onOpen={openPart} onClear={token=>retry({...draft,...token.clear})}/>} now={null} onNow={()=>{}}>{/* As in the concept: under the plate «where · when · how many», one button that searches. */}{/* With the sheet open the form below has its own pinned button: one dark button on the screen. */}{!preview&&!picked&&!stay&&!formOnly&&snap===0&&<Action title={working?tr('Ищем…'):tr('Показать варианты')} disabled={working} onPress={()=>void find()}/>}{!!hint&&<View style={h.picked}><Text accessibilityRole={hint.error?'alert':undefined} accessibilityLiveRegion="polite" style={hint.error?h.error:h.note}>{hint.text}</Text>{!!hint.ask&&<Action secondary title={tr('Спросить ИИ-администратора')} onPress={()=>onAsk(hint.ask!)}/>}</View>}{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{!!nav.error&&<Text accessibilityRole="alert" style={h.error}>{nav.error}</Text>}{stay&&<View style={h.listRow}><View style={h.grow}><Text numberOfLines={1} style={h.eventTitle}>{stay.title}</Text><Text numberOfLines={1} style={h.note}>{stay.label}</Text></View>{stay.canGo&&<Action title={tr('Маршрут')} onPress={()=>go(stay)}/>}<Action secondary title={tr('Открыть')} onPress={()=>onOpenProcess('booking',stay.id)}/></View>}{/* The guest's own bookings in one line, as in the concept: the feed of them is on the page «Мои брони». */}{!preview&&!picked&&!stay&&!formOnly&&(tripThreads.length>0||stayChecks>0||refunds.length>0)&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Мои брони')+(tripWaiting?'. '+(tripWhat||tr('Ждёт вас: {n}',{n:tripWaiting})):'')} onPress={openTrips} style={({pressed})=>[h.tripsLine,pressed&&h.dim]}>{tripWaiting>0&&<View style={h.tripsDot}/>}<Text style={h.tripsTitle}>{tr('Мои брони')}</Text><Text numberOfLines={1} style={[h.note,h.grow]}>{tripText}</Text><Text style={h.tripsGo}>›</Text></Pressable>}{/* The sheet is down over an answer: the whole of it in one line, and one tap to the cards. */}{!!preview&&snap===0&&shown.length>0&&!stay&&<Pressable accessibilityRole="button" accessibilityLabel={tr('{v}. Показать',{v:foundLine(shown,plural)})} onPress={()=>expand(1)} style={({pressed})=>[h.listRow,pressed&&h.dim]}><Text numberOfLines={1} style={[h.eventTitle,h.grow]}>{foundLine(shown,plural)}</Text><Text style={[h.note,{color:C.accent,fontWeight:'600'}]}>{tr('Показать')}</Text></Pressable>}{picked&&<View style={h.listRow}><Heart plain on={mine.favorites.includes(picked.id)} title={picked.title} onPress={()=>heart(picked.id)}/><View style={h.grow}><Text numberOfLines={1} style={h.eventTitle}>{picked.title}</Text><Text numberOfLines={1} style={h.note}>{[typeof picked.price==='number'?tr('{v} за сутки',{v:money(picked.price)}):'',picked.district].filter(Boolean).join(' · ')}</Text></View><Action secondary title={tr('Открыть')} onPress={()=>onIntent('property:'+picked.id)}/></View>}</MapSheetHead>;
 // The form and the results live in the opened sheet only; a running request to owners keeps its place in any state.
 // While the form is open, its button counts what the conditions find (useFormCount.ts).
 const formCountRaw=useFormCount(draft,!requestId&&snap!==0&&!(preview&&!refine)&&!working);
 // Audit 2026-12-02 (11): the form over the found list says the list's own number while the conditions are the same, one number on the screen.
 const formCountNow=formCountRaw&&preview&&foundKey.current===JSON.stringify(matchingBody(freshDraft(draft)))?{...formCountRaw,total:shown.length}:formCountRaw;
 // Codex PR #415: the row of a home free later stands in the floating panel too (the usual results view).
 const laterRow=!!laterPick&&!stay&&!formOnly&&<IconRow icon="clock" title={tr('{v} свободно с {t}',{v:laterPick.title,t:arrivalClockOf(laterPick.from)})} value={tr('На ваше время занято')} onPress={()=>arriveBy(laterPick.from)} right={<View style={h.rowPill}><Text style={h.rowPillText}>{tr('Искать с {t}',{t:arrivalClockOf(laterPick.from)})}</Text></View>}/>;
 const body=requestId?renderLive():snap===0||catOpen?null:preview&&!refine
  ?<>{/* The arrival as one row over the results; its hours open on their own sheet. */}{snap<2&&!!preview&&!!arrival&&!stay&&!picked&&!formOnly&&counts.some(n=>n>0)&&<ArrivalStrip arrival={arrival} at={at} asked={Date.parse(around.current)/1000} counts={counts} onPick={arriveBy}/>}{laterRow}<GuestResults refused={refused} preview={listed!} draft={draft} readiness={readiness} mine={mine} held={myHeld} heldWhen={myHeldWhen} onFavorite={heart} selected={selected} onSelect={setSelected} onFocus={setFocus} onBook={bookFlat} onOpen={openFlat} onRefine={toggleRefine} onWiden={narrowed?widen:undefined} onTry={patch=>retry({...draft,...patch})} onBookEdge={onReach} busy={working} steps={stepIds} tried={tried} from={from} onStep={stepOn} onBack={stepBack} anchor={anchor} full={snap===2&&!selected} catalog={data.properties||[]} onMap={listOpen?()=>{setListOpen(false);expand(0);}:undefined} onFoot={setFoot}/></>
  :<GuestForm key={refine||'all'} only={refine||'all'} draft={draft} onChange={change} onNearMe={meInCity?()=>change({...draft,near:nearOf(here.fix!.point)}):undefined} onPickPoint={()=>{setPicking(true);expand(0);}} onSubmit={()=>void find()} busy={working} count={formCountNow} onFoot={setFoot}/>;
 // The answer as in the concept of 2026-11-25 (Airbnb, Vrbo): the sheet steps aside, the conditions stand on top of the map
 // with the quick steps under them, one card floats at the bottom. «Список» opens every answer in the sheet, «На карте» returns.
 // The guest's map is always this answer (concept of 2026-11-26): the top bar with the type and the city, the homes on
 // the map and one card at the bottom. Only the filter, the type picker, the list, a running request, a trip and picking
 // a point take the sheet.
 const floatOn=!refine&&!catOpen&&!requestId&&!picking&&!nav.trip&&!listOpen,found=!!preview&&shown.length>0;
 // Audit 2026-12-02 (12): the plate stays over the full list too, so the avatar never hangs alone over the map.
 const plateShown=floatOn||(listOpen&&!refine&&!catOpen&&!requestId&&!picking&&!nav.trip);
 // Nothing to show yet: the search runs by itself, for the conditions the guest has (a new city, a closed filter, a new type).
 useEffect(()=>{if(floatOn&&!preview&&!lock.current&&!error)void find();},[floatOn,preview,error]);
 // The filter or the list pulled down (one step is enough, 2026-11-26): it closes and the map returns with its card,
 // never the half-open sheet of the old results. What the filter changed is searched.
 useEffect(()=>{if(snap<2&&(refine||listOpen)){setRefine('');setListOpen(false);}},[snap]);
 // The cities of the plate: how many places each has in the catalogue (the list starts with those that have any).
 const cityRows=useMemo(()=>{const n=new Map<string,number>();for(const p of (data.properties||[]) as Row[])if(mapCities[p.city])n.set(p.city,(n.get(p.city)||0)+1);return Object.keys(mapCities).map(c=>({city:c,count:n.get(c)||0})).sort((a,b)=>b.count-a.count);},[data.properties]),cityKey=cityRows.map(c=>c.count).join();
 // What dropped under the plate. The day, the hours and the other conditions are changed on a copy: the search runs
 // once, when the card closes (its button or a tap outside), not at every tap inside it.
 const [drop,setDrop]=useState<Drop>(''),[pending,setPending]=useState<GuestDraft|null>(null);
 // Moving from one panel to another keeps what the first one changed (Q-055): the new copy starts from it, not from the
 // draft of this render, which does not hold the change yet.
 const dropTo=(next:Drop)=>{const moved=pending&&JSON.stringify(pending)!==JSON.stringify(draft)?pending:null;if(moved)change(moved);setPending(next==='time'||next==='filter'?moved||draft:null);setDrop(next);};
 const dropCount=useFormCount(pending||draft,!!pending&&!working);
 const capsule=tokens.filter(t=>t.id==='city'||t.id==='district').map(t=>t.title).join(', '),capsuleLine=tokens.filter(t=>t.id!=='city'&&t.id!=='district').map(t=>t.title).join(' · ');
 // The map with its card has no half-open sheet: a search that ends (find opens the sheet) or a held point puts it down.
 useEffect(()=>{if(floatOn&&snap!==0)expand(0);},[floatOn,snap]);
 useEffect(()=>{
  if(!plateShown){setFloat?.(null);return;}
  setFloat?.(<GuestFloatBar title={capsule} when={tokens.find(t=>t.id==='when')?.title||''} busy={working} chips={found?floatChips:null} choice={kindChoice(draft)} city={draft.city} cities={cityRows} drop={drop} onDrop={dropTo} onCity={next=>change({...draft,city:next,district:'',near:null})} kinds={<KindDrop category={categoryOf(draft)} kind={draft.kinds.length===1?draft.kinds[0]:''} busy={working} onPick={(c,k)=>{setDrop('');setSelected('');pickKind(c,k);}}/>}
   form={pending?<DropForm key={drop} only={drop==='time'?'when':'rest'} draft={pending} onChange={setPending} onSubmit={()=>dropTo('')} busy={working} count={dropCount} onNearMe={meInCity?()=>setPending({...pending,near:nearOf(here.fix!.point)}):undefined} onPickPoint={()=>{dropTo('');setPicking(true);expand(0);}} onClose={()=>dropTo('')}/>:null}/>);
 },[plateShown,capsule,working,floatChips,found,kindChoice(draft).id,draft,cityKey,drop,pending,dropCount]);
 // The plate left the screen (a sheet, a trip, picking a point): nothing stays dropped.
 useEffect(()=>{if(!plateShown&&drop){setDrop('');setPending(null);}},[plateShown]);
 // What dropped under the plate is never covered by a new notice: the notice waits until it closes (audit 2026-12-02, 12).
 useEffect(()=>{onDropOpen?.(!!drop);return()=>onDropOpen?.(false);},[drop]);
 useEffect(()=>()=>setFloat?.(null),[]);
 // Under the map: the guest's own stay or bookings in one line, then the homes; while searching or with nothing found, one card says so.
 const empty=preview&&!found?emptyAnswer(preview.empty,draft,narrowed):null;
 // D-001: with homes found, «Мои брони», the count and the cards are one white sheet under the map, not pills floating over it.
 const oneSheet=found&&!desk;
 const floatHead=floatOn?<View style={[h.floatHead,oneSheet&&h.floatSheet]}>{oneSheet&&<View style={h.sheetGrip}/>}
  {stay?<View style={[h.floatCard,h.listRow]}><View style={h.grow}><Text numberOfLines={1} style={h.eventTitle}>{stay.title}</Text><Text numberOfLines={1} style={h.note}>{stay.label}</Text></View>{stay.canGo&&<Action title={tr('Маршрут')} onPress={()=>go(stay)}/>}<Action secondary title={tr('Открыть')} onPress={()=>onOpenProcess('booking',stay.id)}/></View>
   :(tripThreads.length>0||stayChecks>0||refunds.length>0)&&!selected&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Мои брони')+(tripWaiting?'. '+(tripWhat||tr('Ждёт вас: {n}',{n:tripWaiting})):'')} onPress={openTrips} style={({pressed})=>[h.tripsLine,oneSheet?h.tripsInSheet:h.floatTrips,pressed&&h.dim]}>{tripWaiting>0&&<View style={h.tripsDot}/>}<Text style={h.tripsTitle}>{tr('Мои брони')}</Text><Text numberOfLines={1} style={[h.note,h.grow]}>{tripText}</Text><Text style={h.tripsGo}>›</Text></Pressable>}
  {(!!hint||!!error)&&<View style={[h.floatCard,h.picked]}>{!!hint&&<Text accessibilityRole={hint.error?'alert':undefined} accessibilityLiveRegion="polite" style={hint.error?h.error:h.note}>{hint.text}</Text>}{!!hint?.ask&&<Action secondary title={tr('Спросить ИИ-администратора')} onPress={()=>onAsk(hint.ask!)}/>}{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{!!error&&<Action secondary title={tr('Изменить условия')} onPress={()=>openPart('all')}/>}</View>}
  {!!laterRow&&<View style={h.floatCard}>{laterRow}</View>}
  {/* On a computer the panel has room for the whole list under the conditions; the map beside it shows every pin. */}
  {found?desk?<GuestResults refused={refused} preview={listed!} draft={draft} readiness={readiness} mine={mine} held={myHeld} heldWhen={myHeldWhen} onFavorite={heart} selected={selected} onSelect={setSelected} onFocus={setFocus} onBook={bookFlat} onOpen={openFlat} onRefine={toggleRefine} onWiden={narrowed?widen:undefined} onTry={patch=>retry({...draft,...patch})} busy={working} steps={stepIds} tried={tried} from={from} onStep={stepOn} onBack={stepBack} anchor={anchor} full catalog={data.properties||[]} onChips={setFloatChips}/>:<><View style={h.sheetCountRow}><Text numberOfLines={1} style={[h.sheetCount,h.grow]}>{shown.length+' '+plural(shown.length,'вариант','варианта','вариантов')}<Text style={h.note}>{'  ·  '+whenWords(draft)}</Text></Text><Pressable accessibilityRole="button" accessibilityLabel={tr('Список: {n}',{n:shown.length})} onPress={()=>{setListOpen(true);setSelected('');expand(2);}} hitSlop={8} style={({pressed})=>[h.sheetListLink,pressed&&h.dim]}><Text style={h.sheetListText}>☰  {tr('Список')}</Text></Pressable></View><GuestResults refused={refused} preview={listed!} draft={draft} readiness={readiness} mine={mine} held={myHeld} heldWhen={myHeldWhen} onFavorite={heart} selected={selected} onSelect={setSelected} onFocus={setFocus} onBook={bookFlat} onOpen={openFlat} onRefine={toggleRefine} onWiden={narrowed?widen:undefined} onTry={patch=>retry({...draft,...patch})} busy={working} steps={stepIds} tried={tried} from={from} onStep={stepOn} onBack={stepBack} anchor={anchor} float onChips={setFloatChips}/></>
   :empty?<View style={[h.floatCard,h.picked]}><Text accessibilityRole="header" style={h.cardTitle}>{empty.title}</Text>{!!empty.note&&<Text style={h.note}>{empty.note}</Text>}{empty.action?<Action title={empty.action.title} disabled={working} onPress={()=>retry({...draft,...empty.action!.patch})}/>:narrowed?<Action title={tr('Показать без уточнений')} disabled={working} onPress={widen}/>:null}<Action secondary title={tr('Изменить условия')} onPress={()=>openPart('all')}/></View>
   :!error&&<View style={[h.floatCard,h.row]}><Thinking size="sm"/><Text style={h.note}>{tr('Ищем варианты…')}</Text></View>}
 </View>:null;
 return <View style={h.block}><HeadSlot onHeight={onHead}>{picking?pickView:nav.trip?<TripHead modes nav={nav} onOpen={()=>{const id=nav.trip!.id;nav.close();onOpenProcess('booking',id);}} onChat={onChat?()=>onChat('booking',nav.trip!.id):undefined} onCall={onChat?()=>onChat('booking',nav.trip!.id,true):undefined}/>:requestId||listOpen?null:floatHead||head}</HeadSlot>{!picking&&!floatOn&&body}</View>;
}

// The line of the AI under the opened sheet of the owner and of the cleaner (concept of 2026-11-27): the question is
// asked where the person ends reading, as the field of a chat; the folded sheet keeps only the one deal.
function AskLine({role,text,onText,onSend}:{role:Role;text:string;onText:(v:string)=>void;onSend:(v:string)=>void}){
 const line=headLine(role,Date.now(),'stay');
 return <View style={{marginTop:4}}><AiLine value={text} onChangeText={onText} onSend={onSend} placeholder={line.placeholder} shortPlaceholder={line.shortPlaceholder} label={line.label}/></View>;
}
// «Автопилот · 4 действия сегодня ›»: what the AI did alone today, from the journal of the menu (/api/account); a tap
// opens that journal. Read when the sheet opens and once a minute after.
// on (D-057): the owner's row carries the switch of the autopilot; it opens the autopilot's screen, where the choice is made.
function AutopilotLine({role,who='',onOpen,on}:{role:'owner'|'cleaner';who?:string;onOpen:()=>void;on?:boolean}){
 const [today,setToday]=useState<number|null>(null),[last,setLast]=useState('');
 usePoll(async()=>{try{const a:Row=await request('/api/account',undefined,undefined,undefined,role);const list:Row[]=Array.isArray(a?.aiJournal)?a.aiJournal:[];setToday(journalToday(list as {at:number}[],Number(a?.serverTime)||Date.now()/1000));setLast(String(list[0]?.text||''));}catch{/* The line stays without its number. */}},60000,true);
 // The owner's row also says who answers guests («отвечает ИИ») instead of the day's count, which the screen itself shows: the choice itself is the first block of
 // the autopilot's screen (OwnerAutopilot.tsx), so it has one entry and no row of its own (2026-12-10).
 const did=today===null?'':today?plural(today,'{n} действие сегодня','{n} действия сегодня','{n} действий сегодня').replace('{n}',String(today)):last?tr('сегодня пока ничего'):'';
 const value=who||did;
 return <IconRow stack={on!==undefined} icon="shanyrak" title={role==='owner'?tr('Автопилот'):tr('Что сделал ИИ')} value={on===undefined?value:[on?tr('Включён'):tr('Выключен'),value].filter(Boolean).join(' · ')} label={tr('Автопилот: что сделал ИИ')+(value?'. '+value:'')} onPress={onOpen}
  right={on===undefined?undefined:<Switch accessibilityLabel={tr('Автопилот')} value={on} onValueChange={()=>onOpen()} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface}/>}/>;
}
// «1 в работе · 1 ищем»: the owner's cleanings as one line; «нет текущих» when all are in the past.
function ownerCleanings(jobs:Row[]){
 // Q-753: «в работе» only for the started ones (and those on the check); an assigned one not begun yet is «назначено».
 // Q-766 (вернуть 25.12): an accepted cleaning not paid yet is «к оплате», not «в работе».
 const now=jobs.filter(j=>ownerJobTab(j)==='now'),need=now.filter(j=>j.status==='open'&&!j.assigned_to).length,set=now.filter(j=>j.status==='assigned').length,pay=now.filter(j=>j.status==='completed'||j.status==='cancelled').length,work=now.length-need-set-pay;
 return [work?tr('в работе: {n}',{n:work}):'',set?tr('назначено: {n}',{n:set}):'',need?tr('ищем: {n}',{n:need}):'',pay?tr('к оплате: {n}',{n:pay}):''].filter(Boolean).join(' · ')||tr('нет текущих');
}

// The owner's sheet, tab «Автопилот»: what the autopilot did by itself, the newest first. The guests' requests are not
// here: they live under their button of the top plate.
function PilotFeed({role='owner',onOpenProcess,onOpenPage}:{role?:'owner'|'cleaner';onOpenProcess:(kind:'booking'|'job',id:string)=>void;onOpenPage:(id:string)=>void}){
 const [list,setList]=useState<JournalEntry[]|null>(null),[at,setAt]=useState(Date.now()/1000);
 usePoll(async()=>{try{const a:Row=await request('/api/account',undefined,undefined,undefined,role);setList(Array.isArray(a?.aiJournal)?a.aiJournal:[]);setAt(Number(a?.serverTime)||Date.now()/1000);}catch{/* The feed stays as it was. */}},60000,true);
 return <View>{list===null?null:list.length?<AiJournal icons entries={list.slice(0,8)} now={at} onOpen={open=>open.kind==='booking'||open.kind==='job'?()=>onOpenProcess(open.kind as 'booking'|'job',open.id):undefined}/>:<Text style={h.note}>{tr('Автопилот сегодня ничего не делал.')}</Text>}<IconRow icon="shanyrak" title={tr('Весь журнал и правила')} onPress={()=>onOpenPage('account:autopilot')}/></View>;
}
// «Готово к работе» (audit 2026-12-02): until the Kaspi number and the card for the service are given, one row says
// what is missing and opens it in one tap. Without Kaspi a guest does not see where to pay.
// unpinned: a listed place the map cannot show (its address was not found): guests do not see it on the map, and after
// the «Готово» of the new place nothing reminded the owner (owner audit 2026-12-04, 10).
// head: the row brings its own «Нужны вы» when nothing else is needed, so the title never stands empty (Q-510).
// refused: a place the administrator did not approve (Q-590): the remark is on the place itself, so the row opens it.
// only (D-057): 'money' — the Kaspi/card row alone, framed on top of the day; 'rest' — the pin and the refused check alone.
type ServiceBill={card:boolean;due:number;payBy:number|null;paused:boolean};
// The service bill of the owner (Q-506): polled once by the panel and given to both rows of ReadyLine.
function useServiceBill(on:boolean){
 const [bill,setBill]=useState<ServiceBill|null>(null);
 usePoll(async()=>{try{const v:Row=await request('/api/operations/service-billing/state',undefined,undefined,undefined,'owner');setBill({card:!!v?.card,due:Number(v?.due)||0,payBy:Number(v?.payBy)||null,paused:!!v?.paused});}catch{/* Unknown: the row asks only for Kaspi. */}},120000,on);
 useEffect(()=>onCardChange(card=>setBill(b=>b?{...b,card}:b)),[]);
 return bill;
}
// A debt with its deadline, or the pause itself, is what the owner must do now (Q-506): «К оплате 140 ₸ до 25 декабря»,
// «Новые брони остановлены». Without it the folded feed said «Всё по плану» while new bookings were stopped.
function billDebt(bill:ServiceBill|null){return !!bill&&(bill.paused||(!!bill.payBy&&bill.due>0));}
// door (Q-815): a confirmed stay within a day at a place without «Как заселиться»: the row asks how the guest gets in.
function ReadyLine({payout,bill,onOpenPage,unpinned,onPin,bare,onPhotos,refused,onRefused,door,onDoor,head=false,only,framed=false}:{payout:Row|null|undefined;bill:ServiceBill|null;onOpenPage:(id:string)=>void;unpinned?:Row;onPin?:(id:string)=>void;bare?:Row;onPhotos?:(id:string)=>void;refused?:Row;onRefused?:(id:string)=>void;door?:{flat:Row;when:string;venue?:boolean};onDoor?:(id:string)=>void;head?:boolean;only?:'money'|'rest';framed?:boolean}){
 const noKaspi=!payout?.phone,noCard=bill?.card===false,debt=billDebt(bill);
 const pin=unpinned&&onPin?<IconRow icon="pin" title={tr('Поставьте метку')} value={String(unpinned.title||'')} label={tr('Объекта нет на карте: поставьте метку')} onPress={()=>onPin(String(unpinned.id))}/>:null;
 // Q-524: an object without a photo is not shown to guests: its next step is a row here, not a quiet «Всё по плану».
 const shot=bare&&onPhotos&&bare.id!==unpinned?.id?<IconRow icon="camera" title={tr('Добавьте фото')} value={tr('{v} · гости не видят без фото',{v:String(bare.title||'')})} label={tr('Объект не виден гостям: добавьте фото')} onPress={()=>onPhotos(String(bare.id))}/>:null;
 const fix=refused&&onRefused?<IconRow icon="alert" title={tr('Проверка не пройдена')} value={String(refused.title||'')} label={tr('Проверка не пройдена: откройте объект')} onPress={()=>onRefused(String(refused.id))}/>:null;
 const entry=door&&onDoor?<IconRow icon="key" title={door.venue?tr('Как гости попадут внутрь'):tr('Как гостю войти')} value={String(door.flat.title||'')+' · '+(door.venue?tr('начало {when}',{when:door.when}):tr('заезд {when}',{when:door.when}))} label={tr('Нет инструкции заселения: напишите, как гостю войти')} onPress={()=>onDoor(String(door.flat.id))}/>:null;
 const title=head?<FeedHead title={tr('Нужны вы')}/>:null;
 if(only==='rest')return pin||fix||entry||shot?<>{title}{entry}{fix}{pin}{shot}</>:null;
 const pay=debt&&bill?<IconRow stack plate={framed} icon="wallet" title={bill.paused?tr('Новые брони остановлены'):tr('К оплате {v}',{v:money(bill.due)})} value={bill.paused?tr('Оплатите {v}, чтобы снять паузу',{v:money(bill.due)}):tr('до {date}, иначе пауза',{date:dateText(bill.payBy!*1000,{timeZone:'Asia/Qyzylorda',day:'numeric',month:'long'})})} label={bill.paused?tr('Новые брони остановлены до оплаты услуг сервиса'):tr('К оплате {v}',{v:money(bill.due)})} right={<View style={h.rowPill}><Text style={h.rowPillText}>{bill.card?tr('Оплатить'):tr('Привязать карту')}</Text></View>} onPress={()=>onOpenPage('account:billing')}/>:null;
 if(!noKaspi&&!noCard&&!pay)return only||!(pin||fix||entry||shot)?null:<>{title}{entry}{fix}{pin}{shot}</>;
 const what=[noKaspi?tr('Kaspi'):'',noCard?tr('карта для оплаты сервиса'):''].filter(Boolean).join(' · ');
 // D-005: Kaspi is a thing to do in «Нужны вы», with what it blocks, not a grey line «Перед работой».
 const row=noKaspi||(noCard&&!pay)?<IconRow stack plate={framed} icon={noKaspi?'bank':'wallet'} title={noKaspi?tr('Укажите Kaspi'):tr('Привяжите карту')} value={noKaspi?tr('Без него заявку не принять'):tr('Для оплаты сервиса')} label={tr('Перед работой нужно: {v}',{v:what})} right={<View style={[h.rowPill,framed&&h.rowPillDark]}><Text style={[h.rowPillText,framed&&h.rowPillTextDark]}>{framed?tr('Указать'):tr('Добавить')}</Text></View>} onPress={()=>onOpenPage(noKaspi?'account:payout':'account:billing')}/>:null;
 if(only==='money')return <>{pay}{row}</>;
 return <>{title}{entry}{fix}{pin}{shot}{pay}{row}</>;
}
const noTip=()=>false;
// D-096 (2027-01-02, agreed): the second line of a feed row does not say again what its title says: «Выезд гостя» is not
// followed by «Ждём выезда гостя», «Ждём оплату · 8 500 ₸» by «Ждём от гостя 3 500 ₸ + депозит 5 000 ₸» (only the parts).
export function feedLine(title:string,line?:string){
 const l=String(line||'').trim();if(!l)return '';
 const paid=/^Ждём от гостя\s+/i.exec(l);if(paid&&/^Ждём оплату/i.test(title))return l.slice(paid[0].length);
 const stem=(v:string)=>v.toLocaleLowerCase('ru').replace(/^ждём\s+/,'').split(/[\s·]+/)[0].slice(0,5);
 // Codex PR #451: only the repeated first part goes; the time, the steps and what follows stay.
 if(!stem(l)||stem(l)!==stem(title))return l;
 return l.split(' · ').slice(1).join(' · ');
}
// What the screen knows of the owner's places for the top plate: its words, the places and the choice of one.
type OwnerPlateData={title:string;line:string;caret:boolean;places:PickPlace[];selected:string;onPick:(id:string)=>void;chats?:ReactNode};
function OwnerPanel({chatRooms=[],demand=false,accountId,data,mapData,publish,snap,showNow,expand,onHead,onAsk,onIntent,onChanged,onOpenProcess,onOpenPage,onEdit,onChat,onAct,selected,setSelected,setFocus,plate,setTop}:Common&{plate?:OwnerPlateData;setTop?:(bar:ReactNode|null)=>void}){
 const [asked,setAsked]=useState(''),[tab,setTab]=useState<HubTab>('today'),[drop,setDrop]=useState<OwnerDrop>('');
 const bill=useServiceBill(true);
 // «Лента дел» (2026-12-09): the row pulled aside, the request opened under its row, the part of the object's card that is open.
 const [fed,setFed]=useState(''),[shown,setShown]=useState(''),[hub,setHub]=useState<HubTab|''>(''),deferred=useDeferred();
 const [inbox,setInbox]=useState<Row|null>(null),[error,setError]=useState(''),[working,setWorking]=useState(false),[skew,setSkew]=useState(0);
 // A row of the places under the plate slides (2026-12-02): to the left «Просмотр» opens the page a guest sees, to the right
 // «Поделиться» sends its guest link (a draft, not shown to guests yet, offers «Изменить» instead). A tap still flies to it.
 const [swiped,setSwiped]=useState(''),[preview,setPreview]=useState<Row|null>(null);
 // A guest at the door who cannot get in comes before everything else: ten minutes to answer, then the guest sees other
 // places nearby (lib/checkin-guarantee.ts). Gone once someone is inside or the guest moved.
 const door=(data.bookings||[]).find((b:Row)=>b.guarantee&&!b.guarantee.replacedBy&&b.status==='confirmed'&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&(data.ownProperties||[]).some((p:Row)=>p.id===b.property_id));
 const lock=useRef(false),seen=useRef(0),now=useNow(!!inbox?.offers?.length||!!door)+skew;
 // An answer just sent shows on the flat's pin for a few seconds: «Ответ отправлен» after «Готов», the price again after a refusal.
 const [answered,setAnswered]=useState<Record<string,number>>({});
 const [saved,setSaved]=useState('');
 useEffect(()=>{const keys=Object.keys(answered);if(!keys.length)return;const timer=setTimeout(()=>setAnswered({}),5000);return()=>clearTimeout(timer);},[answered]);
 const apply=(result:Row)=>{setSkew(result.serverTime-Date.now()/1000);setInbox(result);/* A new request opens under its button of the plate (without the plate, the sheet rises as before). */if(result.offers.length>seen.current)expand(1);seen.current=result.offers.length;};
 // Not before the terms are accepted: the server answers 428 then (tester 2026-12-07, Q-032).
 usePoll(async()=>{if((data as Row).legal?.missing?.length)return;try{apply(await request('/api/operations/matching/inbox',{},undefined,undefined,'owner'));setError('');}catch(e){if(e instanceof ApiError)setError(message(e));}},3000,true);
 async function act(action:string,body:Row){if(lock.current)return;lock.current=true;setWorking(true);setError('');setSaved('');try{const property=action==='respond'?(inbox?.offers||[]).find((o:Row)=>o.id===body.offerId)?.property_id:'';const result=await request('/api/operations/matching/'+action,body,undefined,undefined,'owner');apply(result);if(action==='preference'&&result.message)setSaved(result.message);if(property&&body.decision==='accept')setAnswered(v=>({...v,[property]:Date.now()}));if(action==='respond')await onChanged();}catch(e){setError(message(e));}finally{lock.current=false;setWorking(false);}}
 const offers:Row[]=(inbox?.offers||[]).filter((o:Row)=>o.expires_at>now),processes:Row[]=mapData?.processes||[];
 useEffect(()=>{
  // Server time: the pin counts it down by the server's clock, as the request sheet does (Q-347).
  const asked=new Map(offers.map(o=>[o.property_id,Number(o.expires_at)]));
  // Each object says its most urgent state; the AI's price advice puts the AI ring on it.
  const advice=new Map<string,{from:number;to:number}>((data.approvals||[]).filter((c:Row)=>c.kind==='price'&&c.price?.propertyId&&c.canDecide).map((c:Row)=>[c.price.propertyId,{from:Number(c.price.from),to:Number(c.price.to)}]));
  const clock=serverNow(mapData||data),threads=ownerThreads(data,clock),cleanups=new Set(staffCleanups(data.ownProperties||[],data.bookings||[],data.jobs||[],clock).map(p=>p.id));
  const own=(mapData?.properties||[]).flatMap((p:Row):MapPin[]=>{const point=pointOf(p),sent=!!answered[p.id]&&!asked.has(p.id),aiMove=latestMove(mapData?.aiMarks,[{kind:'property',id:String(p.id)}],clock),deal=ownerDeal(data,p.id,clock),calm=withAiResult(ownerPin({...p,display_status:p.display_status||(data.properties||[]).find((x:Row)=>x.id===p.id)?.display_status},processes,clock,advice.get(p.id)),aiMove?.move);
   // The deal of the place has come to its end: the calm pin says «Готово ✓» for a while instead of the price.
   const spare=calm.tone==='alert'||calm.tone==='active'||calm.tone==='pending'?'':marginLabel(ownerMargin(data,p.id,clock));
   // Its own staff has not marked it ready after the guests (Q-401): not «Готово ✓», the owner still has to clean it.
   const unready=deal?.finished&&calm.tone==='home'&&cleanups.has(p.id);
   // Q-663: the owner marked the transfer, the cleaner has not confirmed it came: not «Готово ✓» yet.
   const unconfirmed=deal?.finished&&calm.tone==='home'&&(data.jobs||[]).some((j:Row)=>j.property_id===p.id&&j.status==='completed'&&!!j.settled_at&&!j.payment_received_at&&!j.guarantee&&Number(j.fee)>0&&!!j.assigned_to&&j.assigned_to!==j.owner_id&&Number(j.settled_at)>clock-2*86400);
   const state=spare?{label:spare,tone:'job' as const}:unready?{label:tr('Ждёт уборки'),tone:'pending' as const}:unconfirmed?{label:tr('Ждём подтверждения'),tone:'pending' as const}:deal?.finished&&calm.tone==='home'?{label:tr('Готово ✓'),tone:'booked' as const}:calm,quiet=asked.has(p.id)||sent;
   // D-056: each object says which one it is and its state («№1 · Заявка»), the owner tells his places apart at a glance.
   const no=String(p.title||'').match(/№\s*\d+/)?.[0]?.replace(/\s+/g,''),said=asked.has(p.id)?tr('Запрос'):sent?tr('Ответ отправлен'):state.label;
   return point?[{key:'property:'+p.id,point,round:true,title:p.title,act:quiet?undefined:numbered(ownerPinAct(threads,data,p.id,clock),no),chain:deal?dealChain(deal):undefined,label:no&&said?no+' · '+said:said,rank:typeof p.price==='number'?p.price:0,tone:asked.has(p.id)?'pending':sent?'offer':state.tone,best:!asked.has(p.id)&&!sent&&state.best,until:asked.get(p.id),progress:asked.has(p.id)||sent?undefined:state.progress,ai:aiMove}]:[];});
  const moving=travellers(mapData?.journeys||[]).map((t):MapPin=>({...t,title:t.label,tone:'active'}));
  // Demand: the heat of the city, and sparks over the busiest places while guests are asking owners right now.
  const cells:Row[]=mapData?.demand?.cells||[],searching=Number(mapData?.demand?.searching)||0;
  publish([...own,...moving],'owner:'+(mapData?.properties?.length||0),demand?{heat:cells.map(c=>({point:[c.longitude,c.latitude] as MapPoint,weight:c.weight})),sparks:searching?cells.slice(0,Math.min(3,searching)).map(c=>[c.longitude,c.latitude] as MapPoint):[]}:{});
 },[mapData,inbox,answered,data.approvals,data.bookings,data.jobs,data.applications,demand]);
 const searching=Number(mapData?.demand?.searching)||0;
 const clock=Date.now()/1000+skew,flats:Row[]=data.ownProperties||[],quickOn=(inbox?.preferences||[]).filter((p:Row)=>p.enabled).length,quickAuto=(inbox?.preferences||[]).filter((p:Row)=>p.mode==='auto').length;
 const day=ownerDay(data,serverNow(data)),cards=data.approvals||[];
 // A flat chosen by its pin or its row: one row with «Открыть», as the guest's; its card of four tabs opens after it.
 const flat=selected.startsWith('property:')?flats.find(p=>'property:'+p.id===selected):undefined;
 useEffect(()=>{setTab('today');setHub('');},[flat?.id]);
 const placeOf=(p:Row)=>(mapData?.properties||[]).find((x:Row)=>x.id===p.id)||p;
 // ── The top plate (OwnerPlate.tsx) and what drops under it ──
 const uid=String(data.user?.id||''),waits=ownerWaiting(data,uid,clock);
 const asks:Row[]=(data.bookings||[]).filter((b:Row)=>b.owner_id===uid&&b.status==='requested'&&b.expires_at>clock).sort(soonestAsk),replies=ownerResponses(data,uid,clock);
 const booked=(data.bookings||[]).filter((b:Row)=>b.owner_id===uid&&ownerRequestTab(b,uid,clock)==='booked').length;
 // Q-310: «Ждут вас: N» counts the rows of «Нужны вы»: one row per cleaning with responses (not per response), and a
 // deal that already has its own row (a request, a guest's change, responses) is not counted again from the day's threads.
 const changed=new Set((data.bookings||[]).filter((b:Row)=>b.owner_id===uid&&b.status==='confirmed'&&(b.changes||[]).some((c:Row)=>c.status==='pending'&&c.proposer_role==='guest'&&Number(c.expires_at)>clock)).map((b:Row)=>String(b.id)));
 const ownRows=day.yours.filter((y:Row)=>!(y.kind==='booking'&&(asks.some(b=>b.id===y.id)||changed.has(String(y.id))))&&!(y.kind==='job'&&replies.some(r=>r.job.id===y.id))).length;
 // «Отметьте готовность» is a row of «Нужны вы» too (Q-414), and not while a cleaning of the place is under way (Q-413).
 const unready=unreadyArrival(flats.map(p=>({...p,...placeOf(p),display_status:placeOf(p).display_status||p.display_status})),data.bookings||[],clock,6,(data.jobs||[]).filter((j:Row)=>j.owner_id===uid));
 // Q-914: the cleaning before this arrival still has nobody: the row says so, not «отметьте готовность».
 const unreadyNoCleaner=!!unready&&(data.jobs||[]).some((j:Row)=>j.owner_id===uid&&j.property_id===unready.property.id&&j.status==='open'&&!j.assigned_to&&Number(j.start)<Number(unready.start));
 // Q-933: the search has time (the arrival at least its length plus half an hour away, its hour come or not): «Ищем исполнителя», no alarm.
 const unreadySearching=unreadyNoCleaner&&(data.jobs||[]).some((j:Row)=>j.owner_id===uid&&j.property_id===unready!.property.id&&j.status==='open'&&!j.assigned_to&&Number(j.end)>clock&&Number(j.end)<=Number(unready!.start)&&Number(unready!.start)-clock>=Number(j.end)-Number(j.start)+1800);
 const waiting=offers.length+waits-replies.reduce((n,r)=>n+r.count,0)+replies.filter(r=>!autopilotPick(data,r.job,r.applications,clock)).length+(unready?1:0),target=flat||(flats.length===1?flats[0]:undefined);
 const go=(run:()=>void)=>()=>{setDrop('');run();};
 // «Уборки» under the plate: the cleanings that are not over yet, the nearest first; ordering one and the page of them all.
 const cleanings:Row[]=(data.jobs||[]).filter((j:Row)=>j.owner_id===uid&&['open','assigned','in_progress','submitted'].includes(j.status)&&(j.status!=='open'||Number(j.end)>clock)).sort((a:Row,b:Row)=>Number(a.start)-Number(b.start)).slice(0,6);
 const guestAsk=(o:Row)=><NowFrame key={o.id} dot="wait" kicker={tr('Гость ждёт ответа')} timer={timeLeft(o.expires_at-now)} title={o.title} line={[date(Date.parse(o.filters.start)/1000)+' → '+date(Date.parse(o.filters.end)/1000),tr('гостей: {n}',{n:o.filters.guests}),money(o.amount)].join(' · ')}>{/* One swipe answers «Готов»; the words on the track are the promise the owner gives with it. */}<SwipeConfirm label={tr('Проведите: свободно и готово')} disabled={working} onConfirm={()=>act('respond',{offerId:o.id,decision:'accept',ready:true})}/><QuietButton title={tr('Отказать')} disabled={working} onPress={()=>act('respond',{offerId:o.id,decision:'decline'})}/></NowFrame>;
 const week=useMemo(()=>{const base=serverNow(data),start=Math.floor((base+18000)/86400)*86400-18000;return Array.from({length:7},(_,i)=>{const noon=start+i*86400+50400;const busy=flats.filter(p=>(data.bookings||[]).some((b:Row)=>b.property_id===p.id&&b.status==='confirmed'&&Number(b.start)<=noon+43200&&noon-43200<Number(b.end))).length;return {label:new Date((noon+18000)*1000).toLocaleDateString('ru-RU',{weekday:'short',timeZone:'UTC'}),date:new Date((noon+18000)*1000).getUTCDate(),busy,share:flats.length?busy/flats.length:0};});},[data.bookings,flats.length]);
 const listed=(p:Row)=>Number(p.published)!==0&&!p.demo_owner;
 const placeRight=(p:Row):SwipeAction[]=>[{key:'guest',label:tr('Просмотр'),icon:'eye',tone:'ink',onPress:()=>{setDrop('');setPreview({...p,...placeOf(p),photos:(placeOf(p).photos||p.photos||[])});}}];
 const placeLeft=(p:Row):SwipeAction[]=>[listed(p)?{key:'share',label:tr('Поделиться'),icon:'share',tone:'ink',onPress:()=>void shareStay(p,API_URL)}:{key:'edit',label:tr('Изменить'),icon:'edit',tone:'grey',onPress:()=>{setDrop('');onEdit?.(p.id,null);}}];
 // Under the plate: the owner's places and nothing else. A row flies to the place and opens its card, the same one as its pin.
 // D-013: the places by urgency: a request waiting for an answer comes first, under «Нужны вы», with «Ответить» in its row.
 const askOf=(id:string)=>(data.bookings||[]).filter((b:Row)=>'property:'+b.property_id===id&&b.status==='requested'&&Number(b.expires_at)>serverNow(data)).sort((a:Row,b:Row)=>Number(a.expires_at)-Number(b.expires_at))[0];
 const urgentPlaces=plate?plate.places.filter(p=>!!askOf(p.id)):[],calmPlaces=plate?plate.places.filter(p=>!askOf(p.id)):[];
 const placeRow=(p:PickPlace)=>{if(!plate)return null;const own=flats.find(f=>'property:'+f.id===p.id),ask=askOf(p.id);return <SwipeRow key={p.id} id={p.id} open={swiped} onOpen={setSwiped} bg={C.surface} size={104} left={own?placeLeft(own):[]} right={own?placeRight(own):[]}><PlateRow photo={p.photo||null} strong={plate!.selected===p.id||!!ask} mark={plate!.selected===p.id} title={p.title} note={ask?tr('Заявка · ответить за {t}',{t:timeLeft(Number(ask.expires_at)-serverNow(data))}):p.state} noteTone={ask?C.warning:undefined} dot={ask?undefined:p.dot} pill={!!ask} right={ask?tr('Ответить'):undefined} onRight={ask?go(()=>onOpenProcess('booking',String(ask.id))):undefined} onPress={go(()=>{plate.onPick(p.id);expand(1);})}/></SwipeRow>;};
 const dropped=!plate||drop!=='places'?null:<>{plate.places.length>1&&<PlateRow blank="⌂" strong={!plate.selected} mark={!plate.selected} title={tr('Все объекты')} note={(rooms=>flats.length+' '+plural(flats.length,'объект','объекта','объектов')+(rooms>flats.length?' · '+rooms+' '+plural(rooms,'номер','номера','номеров'):''))(flats.reduce((n,p)=>n+Math.max(1,Number(p.units?.total)||1),0))} onPress={go(()=>plate.onPick(''))}/>}{urgentPlaces.length>0&&<FeedHead title={tr('Нужны вы')}/>}{urgentPlaces.map(placeRow)}{urgentPlaces.length>0&&calmPlaces.length>0&&<FeedHead title={tr('Остальные')}/>}{calmPlaces.map(placeRow)}{!flats.length&&<Text style={h.note}>{tr('Объектов пока нет.')}</Text>}<IconRow icon="plus" title={tr('Добавить объект')} onPress={go(()=>onOpenPage('add-property'))}/></>;
 const plateLine=door?tr('Гость не может заселиться'):offers[0]?tr('Заявка ждёт · {t}',{t:timeLeft(offers[0].expires_at-now)}):waiting+ownRows>0?tr('Ждут вас: {n}',{n:waiting+ownRows}):plate?.line||'';
 const inset=useContext(PlateInset);
 useEffect(()=>{if(!plate||!setTop)return;setTop(<><OwnerPlate inset={inset} title={plate.title} line={plateLine} alert={waiting>0||!!door||plateLine!==plate.line} caret={plate.caret} drop={drop} onDrop={d=>{setSwiped('');setDrop(d);}} right={plate.chats}>{dropped}</OwnerPlate><GuestPreview property={preview} onClose={()=>setPreview(null)} onShare={preview&&listed(preview)?()=>void shareStay(preview,API_URL):undefined}/></>);},
  [swiped,preview,inset,plate?.title,plate?.line,plateLine,plate?.selected,plate?.chats,plate?.places.map(p=>p.id+p.state).join(),waiting,drop,mapData?.properties?.length]);
 useEffect(()=>()=>setTop?.(null),[]);
 if(flat&&snap===0){const m=placeOf(flat);return <View style={h.block}><HeadSlot onHeight={onHead}><PinRow photo={(m.photos||flat.photos||[])[0]} title={flat.title} line={[ownerFlatLine(flat,m,data.bookings||[],clock,data.jobs||[]),isVenue(flat.details?.type)?ownerPrice(flat).line:typeof flat.price==='number'?tr('{v} за сутки',{v:money(flat.price)}):''].filter(Boolean).join(' · ')} onOpen={()=>expand(1)}/></HeadSlot></View>;}
 // The card of one object is one list (2026-12-09): what waits and the day first, then «Календарь», «Цена» and
 // «Настройки» as rows that open in place, then how a guest sees it. No tabs, nothing said twice.
 if(flat){const venue=isVenue(flat.details?.type),home=flat.details?.type==='home',parts:[HubTab,MenuIcon,string,string][]=home?[]:[['calendar','calendar',tr('Календарь'),tr('Брони, цены по дням, закрытые дни')],['price','wallet',tr('Цена'),ownerPrice(flat).line||(typeof flat.price==='number'?tr('{v} за сутки',{v:money(flat.price)}):'')],['settings','sliders',tr('Настройки'),tr('Объявление, готовность, автопилот')]];
  return <View style={h.block}><HeadSlot onHeight={onHead}><FlatHubHead list flat={flat} data={data} now={serverNow(data)} tab={tab} open={snap>0} onTab={next=>{setTab(next);if(snap===0)expand(1);}} onBack={()=>{setSelected('');expand(0);}} onOpen={onOpenProcess}/></HeadSlot>
   {snap>0&&<FlatHub list flat={flat} data={data} now={serverNow(data)} tab="today" onOpen={onOpenProcess} onEdit={step=>step==='job'?onIntent(flat.details?.type==='home'?'home-cleaning:'+flat.id:'job:'+flat.id):onEdit?.(flat.id,step)} onChanged={onChanged}/>}
   {snap>0&&<View>{parts.map(([id,icon,title,value])=><View key={id}><IconRow icon={icon} title={title} value={hub===id?'':value} label={title} onPress={()=>setHub(v=>v===id?'':id)}/>{hub===id&&<View style={{paddingBottom:12}}><FlatHub flat={flat} data={data} now={serverNow(data)} tab={id} onOpen={onOpenProcess} onEdit={step=>onEdit?.(flat.id,step)} onChanged={onChanged}/></View>}</View>)}
    {!home&&<IconRow icon="eye" title={tr('Как видит гость')} onPress={()=>setPreview({...flat,...placeOf(flat),photos:(placeOf(flat).photos||flat.photos||[])})}/>}
    {!home&&listed(flat)&&<IconRow icon="send" title={tr('Поделиться ссылкой')} onPress={()=>void shareStay(flat,API_URL)}/>}
    <IconRow icon="brush" title={tr('Прошлые уборки')} value={venue?tr('этого объекта'):tr('этого жилья')} onPress={()=>onOpenPage('cleaning:'+flat.id)}/></View>}
  </View>;}
 // ── «Лента дел» (2026-12-09) ──────────────────────────────────────────────────────────────────────────────────
 // One feed instead of the tabs: «Нужны вы» (what only the owner can do), «Сегодня» (the day by the clock, the autopilot's
 // steps too), «Дальше» (the week, the lists, the autopilot). Every thing has one row and is opened from it alone.
 const base=serverNow(data),ZONE=5*3600,dayOf=(t:number)=>Math.floor((t+ZONE)/86400),today=dayOf(base);
 const threads=ownerThreads(data,base,8*86400);
 // D-076: a cleaning still looking for its cleaner is dated by its own start (12:30), not by when it was posted (12:07).
 const whenOf=(t:Row)=>{const step=t.steps?.[t.current];if(t.kind==='job'&&!t.finished&&step?.key==='pick'){const start=Number((data.jobs||[]).find((j:Row)=>j.id===t.id)?.start);if(start)return start;}return Number(step?.at)||Number(t.at);};
 const gone=deferred.held?.key||'';
 const hold=(item:FeedItem)=>{if(item.main){setFed('');deferred.hold(item.key,item.main.said,item.main.run);}};
 // Q-636: a refusal waits five seconds under «Отменить» as the main step does; a slip of the finger costs the guest a stay.
 const later=(key:string,said:string,run:()=>void|Promise<unknown>)=>{setFed('');deferred.hold(key,said,run);};
 const cardOf=(id:string)=>cards.find((c:Row)=>c.id===id&&c.canDecide);
 const decide=async(card:Row,action:string)=>{setError('');try{await request('/api/approvals',{id:card.id,revision:card.revision,action,reason:'',cleaningFee:Number(card.cleaningFee)||0},undefined,Date.now().toString(36)+':'+card.id+':'+action,'owner');}catch(e){setError(message(e));}await onChanged();};
 const chat=(kind:'booking'|'job',id:string):SwipeAction[]=>onChat?[{key:'chat',label:tr('Чат'),icon:'chat',tone:'grey',onPress:()=>onChat(kind,id)}]:[];
 const needs:FeedItem[]=[];
 if(door)needs.push({key:'door:'+door.id,badge:'!',tone:'alert',title:tr('Гость не может заселиться'),line:String(door.title||''),meta:doorLeftOf(door,now),onPress:()=>onOpenProcess('booking',door.id),rare:chat('booking',door.id)});
 // Q-1020: a late cancellation of a cleaning owes its fee to the cleaner: one row until the transfer is marked.
 for(const j of (data.jobs||[]).filter((j:Row)=>j.owner_id===uid&&j.status==='cancelled'&&j.assigned_to&&j.assigned_to!==uid&&Number(j.cancel_fee)>(Number(j.settlement_paid)||0)&&!j.settled_at&&clock-Number(j.cancelled_at||j.end)<30*86400))
  needs.push({key:'cancel-fee:'+j.id,badge:'₸',tone:'wait',title:tr('Оплатить за отмену')+' · '+String(j.title||tr('уборка')),line:money(Number(j.cancel_fee))+' · '+tr('уборку отменили поздно'),onPress:()=>onOpenProcess('job',String(j.id)),rare:chat('job',String(j.id))});
 // Q-731: the guest's open appeal on a booking of this owner is a thing to do, not only a notice in the menu.
 for(const {issue,booking} of guestIssues(data.administrator?.issues,data.bookings,uid))needs.push({key:'issue:'+issue.id,badge:'!',tone:'alert',title:tr('Гость сообщил о проблеме')+' · '+String(booking.title||''),line:issueText(issue),meta:tr('ответьте'),onPress:()=>onIntent('answer-guest:'+booking.id),rare:[{key:'open',label:tr('Бронь'),icon:'eye',tone:'grey',onPress:()=>onOpenProcess('booking',booking.id)},...chat('booking',booking.id)]});
 for(const o of offers)needs.push({key:'offer:'+o.id,badge:'?',tone:'wait',title:tr('Запрос гостя')+' · '+o.title,line:[date(Date.parse(o.filters.start)/1000)+' → '+date(Date.parse(o.filters.end)/1000),tr('гостей: {n}',{n:o.filters.guests}),money(o.amount)].join(' · '),meta:timeLeft(o.expires_at-now),onPress:()=>setShown(v=>v==='offer:'+o.id?'':'offer:'+o.id),
  main:{label:tr('Готов принять'),said:tr('Ответ «свободно и готово» отправлен гостю'),run:()=>act('respond',{offerId:o.id,decision:'accept',ready:true})},
  rare:[{key:'no',label:tr('Отказать'),icon:'cross',tone:'danger',onPress:()=>later('offer:'+o.id,tr('Отказ отправлен гостю'),()=>act('respond',{offerId:o.id,decision:'decline'}))}]});
 for(const b of asks){const card=cardOf('booking:'+b.id),swipe=!!card&&!card.depositLabel&&!!data.payout?.phone;
  // D-057: the thing to do first, then the object («Ответить на заявку» / «Студия №1 · 26 дек., 12:11–14:11 · 3 500 ₸»).
  needs.push({key:'ask:'+b.id,badge:timeLeft(Number(b.expires_at)-clock)||'!',tone:'wait',title:tr('Ответить на заявку'),line:[String(b.title||''),recordSpan(Number(b.start),Number(b.end)),money(Number(b.amount)||0)].filter(Boolean).join(' · '),onPress:()=>onOpenProcess('booking',b.id),
   main:swipe?{label:tr('Принять'),said:tr('Заявка принята: {title}',{title:String(b.title||'')}),run:()=>decide(card!,'accept')}:undefined,
   cta:{label:tr('Ответить'),run:()=>onOpenProcess('booking',b.id)},
   rare:[...chat('booking',b.id),...(card?[{key:'no',label:tr('Отказать'),icon:'cross' as const,tone:'danger' as const,onPress:()=>later('ask:'+b.id,tr('Заявка отклонена: {title}',{title:String(b.title||'')}),()=>decide(card,'reject'))}]:[])]});}
 // Q-1031: a guest of a current or coming booking wrote and the owner has not read it: one row with the words; a tap opens the chat.
 // Codex PR #446: only while the guest's own message is the last one: an answer of the autopilot (sent as the owner)
 // or the owner's own reply leaves no row, and the row never quotes the AI's words as the guest's.
 for(const r of chatRooms){const b=r.kind==='booking'&&Number(r.unread)>0&&r.latest&&String(r.latest.sender_id||'')!==''&&String(r.latest.sender_id)!==uid&&String(r.latest.sender_id)!=='ai'?(data.bookings||[]).find((x:Row)=>String(x.id)===String(r.entityId)&&x.owner_id===uid&&['requested','confirmed'].includes(String(x.status))&&Number(x.end)>clock):null;if(!b||!onChat||b.guest_id&&String(r.latest.sender_id)!==String(b.guest_id))continue;
  const said=r.latest&&!r.latest.photo&&!r.latest.voice&&!r.latest.place?String(r.latest.body||'').trim().slice(0,80):'';
  needs.push({key:'asked:'+b.id,badge:String(Number(r.unread)>9?'9+':r.unread),tone:'wait',title:tr('Гость спрашивает')+' · '+String(b.title||''),line:said?'«'+said+'»':tr('Новое сообщение в чате брони'),meta:tr('ответьте'),onPress:()=>onChat('booking',String(b.id)),rare:[...chat('booking',String(b.id)),{key:'open',label:tr('Бронь'),icon:'eye',tone:'grey',onPress:()=>onOpenProcess('booking',String(b.id))}]});}
 // A guest asks to change or extend a stay (Q-262): the owner answers here within the 15 minutes, a swipe accepts.
 const changeRows:{b:Row;c:Row}[]=(data.bookings||[]).filter((b:Row)=>b.owner_id===uid&&b.status==='confirmed').flatMap((b:Row)=>(b.changes||[]).filter((c:Row)=>c.status==='pending'&&c.proposer_role==='guest'&&Number(c.expires_at)>clock).map((c:Row)=>({b,c})));
 for(const {b,c} of changeRows){const card=cardOf('change:'+c.id),length=lengthDelta(b as any,c as any),diff=moneyDelta(b as any,c as any);
  needs.push({key:'change:'+c.id,badge:'?',tone:'wait',title:tr(changeTitle(b as any,c as any))+' · '+String(b.title||''),line:[recordSpan(Number(c.start),Number(c.end))+(length?' ('+length+')':''),diff||money(Number(c.amount)||0)].join(' · '),meta:timeLeft(Number(c.expires_at)-clock),onPress:()=>onOpenProcess('booking',b.id),
   main:card?{label:tr('Принять'),said:tr('Новые условия приняты: {title}',{title:String(b.title||'')}),run:()=>decide(card,'accept')}:undefined,
   rare:[...chat('booking',b.id),...(card?[{key:'no',label:tr('Отказать'),icon:'cross' as const,tone:'danger' as const,onPress:()=>later('change:'+c.id,tr('Новые условия отклонены: {title}',{title:String(b.title||'')}),()=>decide(card,'reject'))}]:[])]});}
 for(const r of replies){const one=r.applications.length===1?r.applications[0]:null,card=one?cardOf('application:'+one.id):undefined,name=one?.worker?.name||one?.name||tr('исполнитель');
  needs.push({key:'reply:'+r.job.id,badge:String(r.count),tone:'wait',title:tr('Отклики на уборку: {n}',{n:r.count}),line:[String(r.job.title||''),timeLabel(Number(r.job.start),clock),money(Number(r.job.fee)||0)].filter(Boolean).join(' · '),
   // Q-719: with the autopilot the row says who it will assign and when, and it is not counted in «Ждут вас».
   ...(autopilotPick(data,r.job,r.applications,clock)?{tone:'ai' as const,meta:autopilotPick(data,r.job,r.applications,clock)}:{}),onPress:()=>onOpenProcess('job',r.job.id),
   main:card?{label:tr('Назначить'),said:tr('Назначен: {name}',{name}),run:()=>decide(card,'accept')}:undefined,rare:chat('job',r.job.id)});}
 // A place of its own staff after its guests (Q-401): one row with «Баня готова» (undo bar first), as the booking card has.
 for(const p of staffCleanups(flats,data.bookings||[],data.jobs||[],clock)){
  const w=wordsOf({property_type:String((p.details as Row|undefined)?.type||'')});
  needs.push({key:'ready:'+p.id,badge:'!',tone:'wait',title:tr('Уборка')+' · '+String(p.title||''),line:tr('Гости ушли · отметьте, когда будет готово'),onPress:()=>setSelected('property:'+p.id),
   main:onAct?{label:tr(w.ready),said:tr('Отмечено: {what}',{what:w.readyLow}),run:async()=>{await onAct('properties/'+p.id+'/readiness',{readiness:'ready',inspected:true});}}:undefined});
 }
 for(const t of threads.filter(t=>t.yours)){
  if(t.kind==='booking'&&(asks.some(b=>b.id===t.id)||door?.id===t.id||changeRows.some(x=>x.b.id===t.id)))continue;
  if(t.kind==='job'&&replies.some(r=>r.job.id===t.id))continue;
  const b=t.kind==='booking'?(data.bookings||[]).find((x:Row)=>x.id===t.id):null,pay=b&&b.status==='confirmed'?payDue(b,clock):null,due=pay?.sum||0;
  // Q-639: how much to look for in the bank is said before «Деньги получены», with the deposit apart.
  const paid=due>0&&pay?.reported?(pay.deposit>0?tr('Гость перевёл {sum} (жильё {stay} + депозит {deposit}) · проверьте Kaspi',{sum:money(due),stay:money(due-pay.deposit),deposit:money(pay.deposit)}):tr('Гость перевёл {sum} · проверьте Kaspi',{sum:money(due)})):'';
  needs.push({key:t.kind+':'+t.id,badge:t.kind==='job'?'✓':'!',tone:'wait',title:tr(t.tag)+' · '+t.title,line:paid||t.line,onPress:()=>onOpenProcess(t.kind,t.id),
   main:due>0&&onAct?{label:tr('Деньги получены'),said:tr('Получено от гостя: {sum}',{sum:money(due)}),run:async()=>{await onAct('bookings/'+t.id,{action:'received'});}}:undefined,rare:chat(t.kind,t.id)});}
 const tips=cards.filter((c:Row)=>isAdviceTip(c as any)).length;
 // D-076 (Linear): cleanings that all wait for their cleaner are one row «Ищем исполнителей · N» with «время · №» under it.
 const picking=threads.filter(t=>!t.yours&&!t.finished&&t.kind==='job'&&t.steps?.[t.current]?.key==='pick'&&dayOf(whenOf(t))<=today).sort((a,b)=>whenOf(a)-whenOf(b));
 const pickGroup=picking.length>1;
 const pickRow:FeedItem|null=pickGroup?{key:'pick:today',badge:String(picking.length),tone:'calm',title:tr('Ищем исполнителей · {n}',{n:picking.length}),line:picking.slice(0,5).map(t=>timeLabel(whenOf(t),base)+' · '+(String(t.title).match(/№\s*\d+/)?.[0]||t.title)).join('\n'),lines:5,onPress:()=>onOpenPage('cleaning')}:null;
 // D-076 (Q-859): a booking's row says what is awaited and the sum, not the bare step («Ждём оплату · 8 500 ₸», «Гость до 12:00»).
 const waitTitle=(t:Row,key?:string)=>{const b=t.kind==='booking'?(data.bookings||[]).find((x:Row)=>x.id===t.id):null;if(!b)return '';
  // Codex (PR #426): only what is due now (prepayment before the arrival), as the step's own note says.
  if(key==='pay'){const due=b.status==='confirmed'?payDue(b,base).sum:0;return due>0?tr('Ждём оплату · {sum}',{sum:money(due)}):'';}
  return key==='stay'?tr('Гость до {when}',{when:timeLabel(Number(b.end),base)}):'';};
 const todayRows:(FeedItem&{at?:number})[]=threads.filter(t=>!t.yours&&dayOf(whenOf(t))<=today&&!(pickGroup&&picking.includes(t))).sort((a,b)=>whenOf(a)-whenOf(b)).slice(0,12).map(t=>{const step=t.steps[t.current],ai=step?.by==='ai';
  // A closed booking is not «✓ Готово» (Q-393): the home still waits for its cleaning.
  const closed=t.finished&&t.kind==='booking';
  // D-057: the step first and whole, the object and the details under it («Выезд гостя» / «3-комн. №3 · затем уборка»).
  return {key:t.kind+':'+t.id,badge:t.finished&&!closed?'✓':timeLabel(whenOf(t),base),tone:t.finished&&!closed?'ok':ai?'ai':'calm',title:closed?tr('Бронь закрыта'):t.finished?tr('Готово'):waitTitle(t,step?.key)||step?.label||tr(t.tag),at:whenOf(t),line:[t.title,feedLine(closed?tr('Бронь закрыта'):t.finished?tr('Готово'):waitTitle(t,step?.key)||step?.label||tr(t.tag),t.line)].filter(Boolean).join(' · '),lines:2,meta:ai&&!t.finished?tr('автопилот'):'',onPress:()=>onOpenProcess(t.kind,t.id),rare:chat(t.kind,t.id),cta:onChat&&!(ai&&!t.finished)?{label:tr('Чат'),run:()=>onChat(t.kind,t.id)}:undefined};});
 if(pickRow){const at=whenOf(picking[0]),later=todayRows.findIndex(r=>r.key!==pickRow.key&&(r.at||0)>at);todayRows.splice(later<0?todayRows.length:later,0,pickRow);}
 const ahead=threads.filter(t=>!t.finished&&dayOf(whenOf(t))>today&&dayOf(whenOf(t))<=today+7),arrivals=ahead.filter(t=>t.kind==='booking').length;
 const live=needs.filter(n=>n.key!==gone),shownToday=todayRows.filter(n=>n.key!==gone);
 const feedRow=(item:FeedItem)=><View key={item.key}><FeedRow item={item} open={fed} onOpen={setFed} onMain={hold}/>{shown===item.key&&item.key.startsWith('offer:')&&(()=>{const o=offers.find(x=>'offer:'+x.id===item.key);return o?<View style={{paddingVertical:8}}>{guestAsk(o)}<Text style={h.note}>{tr('Ответ не создаёт бронь и не меняет цену. Если гость выберет ваше жильё, придёт заявка.')}</Text></View>:null;})()}</View>;
 const undo=deferred.held?<UndoBar said={deferred.held.said} onUndo={deferred.undo}/>:null;
 const first=Array.isArray(data.ownProperties)&&!flats.length;
 const staleCal=flats.find(f=>Number(f.calendar_stale)>0);
 const calm=first?<NowFrame dot="calm" kicker={tr('Сейчас')} title={tr('Добавьте первое жильё')}><DarkButton title={tr('Добавить объект')} onPress={()=>onOpenPage('add-property')}/></NowFrame>
  // A home not marked ready with guests within 6 hours is not «Всё по плану» (owner audit 2026-12-07, Q-019).
  :unready?<DayLine border={false} icon="calendar" title={unreadyNoCleaner?(unreadySearching?tr('Ищем исполнителя'):tr('Нет исполнителя')):tr('Отметьте готовность')} value={tr('заезд {when}',{when:arrivalClock(unready.start,clock)})+' · '+String(unready.property.title||'')} onPress={()=>{setSelected('property:'+unready.property.id);expand(1);}}/>
  // Q-301: a platform calendar that did not refresh stops every request to the place; the owner sees it here, not only in a push.
  :staleCal&&onEdit?<DayLine border={false} icon="calendar" title={tr('Календарь площадки не обновился')} value={String(staleCal.title||'')+' · '+tr('заявки стоят')} onPress={()=>onEdit(String(staleCal.id),'calendars')}/>
  :null;
 // A place with no point is not shown to guests, published or still waiting for its check (Q-589): the check itself asks
 // for the point, so the row is there before the approval too. A refused check is a row of its own (Q-590).
 // Q-608: a refused object without a pin keeps «Поставьте метку»: the administrator usually asks for the pin itself.
 // Q-748: a private home ordered only for a cleaning («Мой дом») is not let: no Kaspi for guests, no pin (its address is text).
 const renting=flats.filter(f=>f.details?.type!=='home');
 const unpinned=mapData?.properties?renting.find(f=>!f.demo_owner&&!pointOf(placeOf(f))):undefined;
 const refusedFlat=flats.find(f=>f.review_refused!=null&&Number(f.published)===0);
 const bareFlat=renting.find(f=>!f.demo_owner&&!(placeOf(f).photos||f.photos||[]).length);
 // Q-815: a confirmed stay in the next 24 h at a place with no «Как заселиться» (access_version 0), not «Мой дом».
 // Q-840: guests who already said «я на месте» are inside, so «Как гостю войти» is no longer asked, like `door` above.
 const doorStay=(data.bookings||[]).filter((b:Row)=>b.status==='confirmed'&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&Number(b.start)>clock-3600&&Number(b.start)<clock+86400).sort((x:Row,y:Row)=>Number(x.start)-Number(y.start)).find((b:Row)=>{const f=renting.find(f=>f.id===b.property_id);return !!f&&!f.demo_owner&&!Number(f.access_version);});
 const entryFlat=doorStay?renting.find(f=>f.id===doorStay.property_id)!:undefined,entryVenue=!!entryFlat&&isVenue(entryFlat.details?.type);
 const entryDoor=doorStay&&entryFlat?{flat:entryFlat,when:arrivalClock(doorStay.start,clock),venue:entryVenue}:undefined;
 const openFlat=(id:string)=>{setSelected('property:'+id);expand(1);};
 const setup=renting.length>0?<ReadyLine only="rest" bill={bill} payout={data.payout} onOpenPage={onOpenPage} unpinned={unpinned} onPin={id=>onEdit?.(id,'place')} bare={bareFlat} onPhotos={id=>onEdit?.(id,'photos')} refused={refusedFlat} onRefused={openFlat} door={entryDoor} onDoor={onEdit?id=>onEdit(id,'checkin'):undefined} head={!live.length&&!unready}/>:null;
 // D-056/D-057: Kaspi (or the card) is its own row in full words: framed on top of the day, a row under «Нужны вы» folded.
 const kaspiLine=(framed:boolean)=>renting.length>0?<ReadyLine only="money" bill={bill} framed={framed} payout={data.payout} onOpenPage={onOpenPage}/>:null;
 // Folded with nothing else to do, the place's own step stands first instead of «Всё по плану» (Q-589, Q-590).
 const placeStep=!live.length&&!unready?(entryDoor&&onEdit?<DayLine border={false} icon="key" title={entryDoor.venue?tr('Как гости попадут внутрь'):tr('Как гостю войти')} value={String(entryDoor.flat.title||'')+' · '+(entryDoor.venue?tr('начало {when}',{when:entryDoor.when}):tr('заезд {when}',{when:entryDoor.when}))} onPress={()=>onEdit(String(entryDoor.flat.id),'checkin')}/>:refusedFlat&&!(unpinned&&onEdit&&unpinned.id===refusedFlat.id)?<DayLine border={false} icon="alert" title={tr('Проверка не пройдена')} value={String(refusedFlat.title||'')} onPress={()=>openFlat(String(refusedFlat.id))}/>
  :unpinned&&onEdit?<DayLine border={false} icon="pin" title={tr('Поставьте метку')} value={String(unpinned.title||'')} onPress={()=>onEdit(String(unpinned.id),'place')}/>:null):null;
 const ask=<AskLine role="owner" text={asked} onText={setAsked} onSend={text=>{setAsked('');onAsk(text);}}/>;
 const dayValue=[day.line,live.length>1?tr('ждут вас: {n}',{n:live.length}):''].filter(Boolean).join(' · ');
 // Folded: the one most pressing thing as its row, and the line of the day that opens the feed.
 if(snap===0)return <View style={h.block}><HeadSlot onHeight={onHead}><View style={{gap:4}}>{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{undo}{(live.length>0||!!unready||!!staleCal)&&<FeedHead title={tr('Нужны вы')}/>}{live[0]?feedRow(live[0]):calm||placeStep}{kaspiLine(false)}{!first&&<DayLine border={false} icon="calendar" title={live.length||unready||staleCal||placeStep||billDebt(bill)?tr('Сегодня'):tr('Всё по плану')} value={dayValue} onPress={()=>expand(1)}/>}</View></HeadSlot></View>;
 const cleaning=ownerCleanings(data.jobs||[]);
 // Short, so the day fits next to its summary on 390 px (Q-407: «Среда, 16 де…»).
 // D-057: the day as a title with its summary under it, both whole («Пт, 25 декабря» / «1 заезд · 1 уборка»).
 const dayTitle=new Date((base+ZONE)*1000).toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'long',timeZone:'UTC'});
 return <View style={h.block}><HeadSlot onHeight={onHead}><View style={{gap:2}}><Text accessibilityRole="header" numberOfLines={1} style={h.title}>{dayTitle.charAt(0).toLocaleUpperCase('ru')+dayTitle.slice(1)}</Text>{!!day.line&&<Text numberOfLines={2} style={h.note}>{day.line}</Text>}</View></HeadSlot>
  {!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{undo}
  {first?calm:<View>
   {kaspiLine(true)}
   {(live.length>0||!!unready)&&<FeedHead title={tr('Нужны вы')}/>}{live.map(feedRow)}{unready&&calm}{setup}
   <FeedHead title={tr('Сегодня')}/>{shownToday.length?shownToday.map(feedRow):<Text style={[h.note,{paddingVertical:8}]}>{live.length?(quickAuto>0?tr('Остальное сегодня ведёт автопилот.'):tr('Остального на сегодня нет.')):tr('Сегодня заездов, выездов и уборок нет.')}</Text>}
   <FeedHead title={tr('Дальше')}/>
   <IconRow icon="calendar" title={tr('Неделя и календарь')} value={ahead.length?[arrivals?plural(arrivals,'{n} заезд','{n} заезда','{n} заездов').replace('{n}',String(arrivals)):'',ahead.length-arrivals?plural(ahead.length-arrivals,'{n} уборка','{n} уборки','{n} уборок').replace('{n}',String(ahead.length-arrivals)):''].filter(Boolean).join(' · '):shownToday.length?tr('после сегодня пусто'):tr('пока пусто')} onPress={()=>onOpenPage('calendar')}/>
   <IconRow icon="bookings" title={tr('Брони')} value={booked?tr('впереди: {n}',{n:booked}):tr('архив')} onPress={()=>onOpenPage('bookings')}/>
   {flats.length>0&&<IconRow icon="brush" title={tr('Уборки')} value={cleaning} onPress={()=>onOpenPage('cleaning')}/>}
   {tips>0&&<PriceTip inline role="owner" cards={cards} pick={isAdviceTip} onChanged={onChanged} onEdit={onEdit}/>}
   {flats.length>0&&<AutopilotLine role="owner" on={!!inbox&&quickAuto>0} who={!inbox?'':quickAuto&&quickAuto<flats.length?tr('ИИ ведёт {n} из {all}',{n:quickAuto,all:flats.length}):quickAuto?tr('отвечает ИИ'):quickOn?tr('ответы гостям ведёте сами'):tr('ответы выключены')} onOpen={()=>onOpenPage('account:autopilot')}/>}
   {/* D-057: no second «Включить автопилот» under the switch; only «Передать ИИ ещё N» while some homes are on it. */}
   {flats.length>0&&quickAuto>0&&<AutopilotHandoff role="owner" accountId={accountId} stamp={flats.map(p=>p.id+':'+(p.policy?.version??'')+':'+(p.policy?.cleaning_fee??'')+':'+(p.policy?.auto_confirm??'')).join('|')} tick={Number(data.serverTime)||0} compact onExpand={()=>expand(2)} onChanged={onChanged} onSetup={id=>{if(id)onEdit?.(id,'prices');}}/>}
  </View>}{ask}</View>;
}
const doorLeftOf=(door:Row,now:number)=>{const left=kindCategory(door.property_type||'apartment')==='stay'?Number(door.guarantee.reportedAt)+GUARANTEE_WAIT-now:0;return left>0?countdown(left):'';};

// What the screen knows for the cleaner's top plate: whether the cleaner is on the line and the switch of it.
type CleanerPlateData={on:boolean;busy:boolean;can:boolean;onSwitch:(on:boolean)=>void};
function CleanerPanel({setFoot,accountId,data,mapData,city,publish,snap,showNow,expand,onHead,onAsk,onChanged,onOpenProcess,onOpenPage,onChat,selected,setSelected,setFocus,plate,setTop}:Common&{plate?:CleanerPlateData;setTop?:(bar:ReactNode|null)=>void}){
 const [asked,setAsked]=useState(''),clock=serverNow(data),[sheetTab,setSheetTab]=useState<'day'|'near'|'week'>('day');
 const [drop,setDrop]=useState<CleanerDrop>(''),inset=useContext(PlateInset),[pickDay,setPickDay]=useState(0),[pilotTab,setPilotTab]=useState<'pilot'|'near'>('pilot');
 // «Условия» (CleanerTerms.tsx, lib/cleaner-terms.ts): read once, each chip saves them; they dim what does not fit.
 const [terms,setTerms]=useState<Terms|null>(null),[pilotLive,setPilotLive]=useState(false),[pausedUntil,setPausedUntil]=useState(0),[backBusy,setBackBusy]=useState(false),[termsBusy,setTermsBusy]=useState(false),[termsError,setTermsError]=useState(''),[termsTry,setTermsTry]=useState(0);
 const readTerms=(state:Row)=>{const r=state?.rules;setTerms(r?{...DEFAULT_TERMS,radiusKm:Number(r.radiusKm)||0,home:r.home||null,kinds:Array.isArray(r.kinds)?r.kinds:[],sizes:Number(r.sizes)||3,days:Number(r.days),fromMinute:Number(r.fromMinute),toMinute:Number(r.toMinute),minFee:Number(r.minFee)||0,maxPerDay:Number(r.maxPerDay)||4,askNewOwner:!!r.askNewOwner}:DEFAULT_TERMS);setPilotLive(!!state?.live);setPausedUntil(Number(r?.pausedUntil)||0);};
 useEffect(()=>{if(!plate)return;let live=true;request('/api/operations/autopilot/state',undefined,undefined,undefined,'cleaner').then(v=>{if(live){readTerms(v);setTermsError('');}}).catch(()=>{/* Unread terms are never saved over: the window says so and offers to read again. */if(live)setTermsError(tr('Не удалось загрузить {what}. Проверьте интернет.',{what:tr('условия')}));});return()=>{live=false;};},[!!plate,termsTry]);
 // The pause of «Не могу сегодня» is set on the autopilot screen: read again now and then, so the plate follows it (Q-597).
 usePoll(async()=>{try{const v:Row=await request('/api/operations/autopilot/state',undefined,undefined,undefined,'cleaner');setPausedUntil(Number(v?.rules?.pausedUntil)||0);}catch{/* The plate stays as it was. */}},60000,!!plate);
 async function saveTerms(patch:Partial<Terms>){
  if(!terms||termsBusy)return;const before=terms,next={...terms,...patch};
  setTerms(next);setTermsBusy(true);setTermsError('');
  // The districts give way to the distance: the terms are saved without them.
  try{const r=await request('/api/operations/autopilot/rules',{...next,districts:[]},undefined,undefined,'cleaner');if(r?.state)readTerms(r.state);}catch(e){setTerms(before);setTermsError(message(e));}finally{setTermsBusy(false);}
 }
 async function setRadius(km:number){
  if(!km){await saveTerms({radiusKm:0,home:null});return;}
  setTermsError('');const fix=getHere().fix||(await locate({ask:'always'})).fix;
  if(!fix){setTermsError(tr('Чтобы считать расстояние, разрешите приложению геолокацию.'));return;}
  await saveTerms({radiusKm:km,home:{longitude:fix.point[0],latitude:fix.point[1]}});
 }
 const termsKey=terms?JSON.stringify(terms):'';
 const [error,setError]=useState(''),[working,setWorking]=useState(''),lock=useRef(false);
 const userId=data.user?.id,jobs:Row[]=data.jobs||[],applications:Row[]=data.applications||[];
 const mine=jobs.filter(j=>j.assigned_to===userId&&['assigned','in_progress','submitted'].includes(j.status)).sort((a,b)=>a.start-b.start);
 // The day's route: the cleaning under way, then today's in time order (cleaner-map.ts); the first assigned stop is where to go next.
 const route=dayRoute(jobs,userId,clock),routeIds=route.map(r=>r.id+':'+r.status).join(),order=new Map(route.map(r=>[r.id,r.order]));
 const located=new Map<string,MapPoint|null>((mapData?.processes||[]).map((p:Row)=>[p.id,pointOf(p)]));
 const next=route.find(r=>r.status==='assigned'&&located.get(r.id))?.id,summary=routeSummary(route.map(r=>({fee:Number(mine.find(j=>j.id===r.id)?.fee)||0,point:located.get(r.id)})));
 // «Поехали» leads on our own map (Navigator.tsx): the sheet folds down to the turn ahead, the map shows the road and the cleaner's point.
 const skew=mapData?.serverTime&&mapData?.receivedAt?Number(mapData.serverTime)-Number(mapData.receivedAt):0,nav=useTrip('cleaner',skew);
 const go=(j:Row)=>{const point=located.get(j.id);if(!point)return;expand(0);void nav.start({kind:'job',id:j.id,title:j.title,target:point});};
 const applied=(id:string)=>applications.some(a=>a.job_id===id&&a.user_id===userId&&isLiveApplication(a.status));
 // A job the cleaner gave up is not offered, pinned or listed for them again (Q-040, 2026-12-09).
 // Q-782: the regular cleaner of the place may take back a cleaning they gave up, while nobody else has it.
 const gaveUp=(id:string)=>applications.some(a=>a.job_id===id&&a.user_id===userId&&leftForGood(a.status,a.owner_rejected)&&!(a.status==='released'&&Number(jobs.find(j=>j.id===id)?.regular)));
 const open=jobs.filter(j=>j.status==='open'&&j.end>clock&&j.owner_id!==userId&&!gaveUp(j.id)).sort((a,b)=>a.start-b.start);
 // "Рядом" is the city the map shows (the cleaner's own): the same open jobs as the pins, matched the way the server matches them.
 // Jobs in other cities are one tap away, on the page of all jobs.
 const nearby=open.filter(j=>String(j.city||'').toLocaleLowerCase('ru').includes(city.trim().toLocaleLowerCase('ru'))),nearbyIds=nearby.map(j=>j.id).join();
 // With the plate the terms narrow what is offered: a job that does not fit stays on the map, dimmed, and is one tap
 // away on the page of all jobs.
 const kindOf=(j:Row)=>{try{return String((typeof j.property_details==='string'?JSON.parse(j.property_details||'{}'):j.property_details||{}).type||'');}catch{return '';}};
 const fits=(j:Row)=>{if(!plate||!terms)return true;const at=located.get(j.id);return termsFit(terms,{fee:j.fee,start:j.start,end:j.end,type:kindOf(j),rooms:j.rooms,point:at?{longitude:at[0],latitude:at[1]}:null});};
 const fitting=nearby.filter(fits),fittingIds=fitting.map(j=>j.id).join();
 // Q-1057: at zero the form names the term that hides the jobs nearby.
 const blocker=plate&&terms&&!fitting.length?termBlocker(terms,nearby,(x,j)=>{const at=located.get(j.id);return termsFit(x,{fee:j.fee,start:j.start,end:j.end,type:kindOf(j),rooms:j.rooms,point:at?{longitude:at[0],latitude:at[1]}:null});}):'';
 // «Новое задание» (CleanerOffer.tsx): the best paid open job nearby the cleaner has not answered or skipped, while no cleaning is under way.
 const [skipped,setSkipped]=useState<string[]>([]);
 useEffect(()=>{let live=true;void readSkipped(userId||'').then(v=>{if(live&&v.length)setSkipped(prev=>[...new Set([...v,...prev])]);});return()=>{live=false;};},[userId]);
 const skip=(id:string)=>setSkipped(prev=>{const next=[...prev.filter(v=>v!==id),id];void saveSkipped(userId||'',next);return next;});
 // Choosing among many (2026-12-02): a job that overlaps the person's own cleaning is never offered (the server would not
 // assign it); of the rest the card shows the nearest and soonest (cleaner-map.ts bestJob), the money breaks a tie.
 const hereNow=useHere(),from:MapPoint|null=hereNow.fix?.point||(terms?.home?[terms.home.longitude,terms.home.latitude]:null);
 // Q-498: a personal offer may be a job the map has no pin for yet: its own point still gives the distance.
 const metres=(j:Row)=>{const at=located.get(j.id)||pointOf(j);return from&&at?distance(from,at):null;},clash=(j:Row)=>clashOf(j,jobs,userId||'',applied);
 // Q-820: one count of «Рядом» for the plate and the tab: fitting jobs without own responses and clashes.
 const free=fitting.filter(j=>!applied(j.id)&&!clash(j));
 const kmOf=(j:Row)=>{const m=metres(j);return m==null?'':kmLabel(m);};
 // Q-645: «Сегодня не работаю» — the card offers no job before the pause ends, only from the day the person works again.
 const pool=fitting.filter(j=>!applied(j.id)&&!gaveUp(j.id)&&!skipped.includes(j.id)&&!clash(j)&&!(plate?.on&&pausedUntil>clock&&Number(j.start)<pausedUntil)),first=bestJob(pool,metres);
 const offers=first?[first,...pool.filter(j=>j.id!==first.id).sort((a,b)=>a.start-b.start)]:[];
 // The object of a job (JobObject.tsx): opened from the card, a row of «Рядом» or the job's pin on the map.
 const [objectId,setObjectId]=useState(''),objectJob=objectId?jobs.find(j=>j.id===objectId)||null:null;
 // Q-1028: when one's response made the cleaning one's own (the regular cleaner), the object gives way to the cleaning.
 useEffect(()=>{if(objectJob&&objectJob.assigned_to===userId&&objectJob.status!=='open'){const id=String(objectJob.id);setObjectId('');onOpenProcess('job',id);}},[objectJob?.status,objectJob?.assigned_to]);
 const openObject=(j:Row)=>{if(j.status==='open'&&j.owner_id!==userId){setError('');setObjectId(j.id);}else onOpenProcess('job',j.id);};
 // Q-1007: a tap on the pin of one's own cleaning that the card on top does not lead with opens that cleaning (time,
 // address, its step), instead of only lighting the pin while the sheet keeps the other stop.
 useEffect(()=>{if(!selected?.startsWith('job:'))return;const j=jobs.find(x=>'job:'+x.id===selected);if(!j)return;if(j.status==='open'&&j.owner_id!==userId){setSelected('');setObjectId(j.id);}else if(j.assigned_to===userId&&j.id!==leadJob&&['assigned','in_progress','submitted'].includes(j.status)){setSelected('');onOpenProcess('job',j.id);}},[selected]);
 // A cleaning offered to this person with a time to answer (lib/dispatch.ts) comes first, wherever it is: it waits for
 // this answer only. Its card counts the time down and leaves when the time is up or the answer is given.
 const [passed,setPassed]=useState<string[]>([]);
 // Q-797: a personal offer whose time ran out does not vanish silently: for a few seconds its place says why.
 const [lapsed,setLapsed]=useState(false);
 useEffect(()=>{if(!lapsed)return;const id=setTimeout(()=>setLapsed(false),8000);return ()=>clearTimeout(id);},[lapsed]);
 const personal=((data as Row).cleaningOffers||[]).filter((o:Row)=>!passed.includes(o.id)&&Number(o.expires_at)>clock&&jobs.some(j=>j.id===o.job_id)) as Row[];
 // Q-415: a personal offer stays during a cleaning under way, as the row «Предложение · ответ до …» under it, so it does not burn out unseen.
 const idle=!mine.some(j=>j.status==='in_progress')&&!nav.trip,proposal=!nav.trip?personal[0]:undefined;
 const offer=proposal?jobs.find(j=>j.id===proposal.job_id):idle?offers[0]:undefined;
 // «Сейчас» (concept «Один стандарт», 2026-11-26): an offer made to this person with its time first, then what waits for
 // the cleaner's decision, the cleaning under way, the next stop of the day, a new job nearby, else a calm card.
 // The person's own cleanings of the day have their own card (cleaner audit 2026-12-02: a cleaning under way showed
 // «Нужно ваше решение · Решить»): the cleaning under way comes before any decision, and a decision never repeats it.
 const yours=cleanerThreads(data,clock).filter(t=>t.yours&&!(t.kind==='job'&&mine.some(j=>j.id===t.id&&j.status!=='submitted'))),doing=mine.find(j=>j.status==='in_progress'),coming=mine.find(j=>j.id===next)||mine.find(j=>j.status==='assigned');
 // An own cleaning within the hour stays on top of a new offer (cleaner audit 2026-12-04: an offer for tomorrow hid «Поехали»
 // five minutes before a cleaning); the offer then waits in a row under it, with its time.
 const soonOwn=!!coming&&coming.status==='assigned'&&Number(coming.start)-clock<3600;
 // D-058: an offer made to this person with its time leads always (DoorDash, Waymo): the next own cleaning, even within
 // the hour, stays under it as one row with its «Поехали» (soonRow), so neither is missed.
 // Q-793: but an own cleaning within the hour, or one the cleaner is already at the door of, keeps the top (as the audit of
 // 2026-12-04 asked): the offer then waits in the row «Предложение · ответ до …» under it. D-058 stays for a later own cleaning.
 const holdOwn=soonOwn||!!coming?.arrived_at;
 const lead=proposal&&offer&&!doing&&!holdOwn?'offer':doing?'doing':yours[0]?'decision':coming?'next':offer?'offer':'calm';
 const soonRow=lead==='offer'&&!!proposal&&!!coming&&coming.status==='assigned';
 const offerId=lead==='offer'&&offer?offer.id:'';
 // A personal offer waiting for an answer draws its way on the map even under the next own cleaning (D-039).
 const offeredId=proposal&&offer?String(offer.id):'';
 // The job the card on top already leads with keeps its button there only: one «Поехали» on the screen (audit 2026-12-04).
 const leadJob=lead==='doing'?doing?.id:lead==='next'?coming?.id:undefined;
 useEffect(()=>{
  // Each job says what to do now; the day's stops carry their number and are joined by the route line in order.
  const shown=(mapData?.processes||[]).filter((p:Row)=>p.kind==='job'&&(p.status!=='open'||nearby.some(j=>j.id===p.id)&&!gaveUp(String(p.id))));
  const at=serverNow(mapData||data),byId=new Map(jobs.map(j=>[j.id,j])),threads=cleanerThreads(data,at);
  const pins=shown.flatMap((p:Row):MapPin[]=>{const point=pointOf(p);if(!point)return [];const state=cleanerPin({...p,...byId.get(p.id)},route.find(r=>r.id===p.id),at,applied(p.id),!data.payout?.phone);const thread=threads.find(t=>t.id===p.id);const busyHere=p.status==='open'&&!!byId.get(p.id)&&!!clashOf(byId.get(p.id)!,jobs,userId||'',applied);/* Q-1008: a cleaning that clashes with the person's own is not a live price: pale, «занято», as the «Рядом» count. */return [{key:'job:'+p.id,point,title:p.title,...state,...(busyHere?{label:tr('занято'),seen:true}:{}),best:p.id===offerId,dim:p.status==='open'&&(!fitting.some(j=>j.id===p.id)||!!byId.get(p.id)&&!!clashOf(byId.get(p.id)!,jobs,userId||'',applied)),when:busyHere?tr('занято'):p.status==='open'&&byId.get(p.id)?dayTitle(byId.get(p.id)!.start,at).toLocaleLowerCase('ru')+' '+jobClock(byId.get(p.id)!.start):undefined,chain:thread&&p.status!=='open'?threadChain(thread):undefined,ai:latestMove(mapData?.aiMarks,[{kind:'job',id:String(p.id)}],at)}];});
  const placed=new Map<string,MapPoint|null>(shown.map((p:Row)=>[p.id,pointOf(p)]));
  // On a trip the map shows only the way: the object, the cleaner's point and the road between them; it frames them at the start and after a new route.
  if(nav.trip){
   const target=pins.filter((p:MapPin)=>p.key==='job:'+nav.trip!.id),me:MapPin[]=nav.here&&nav.status!=='arrived'?[{key:'me',point:nav.here.point,title:tr('Вы'),label:tr('Вы'),tone:'active'}]:[];
   const path=nav.state?.path;
   publish([...target,...me],'nav:'+nav.trip.id+':'+nav.rerouted,{lines:path&&path.length>1?[{key:'nav:'+nav.trip.id,from:path[0],to:path[path.length-1],tone:'nav',path}]:[]});
   return;
  }
  // The chosen distance is a ring around the cleaner's point (48 short lines, drawn the same on both maps).
  const ring:MapLine[]=plate&&terms?.radiusKm&&terms.home?Array.from({length:48},(_,i)=>{const at=(k:number):MapPoint=>{const a=k/48*2*Math.PI,lat=terms.home!.latitude+terms.radiusKm/111.32*Math.sin(a);return [terms.home!.longitude+terms.radiusKm/(111.32*Math.cos(terms.home!.latitude*Math.PI/180))*Math.cos(a),lat];};return {key:'reach:'+terms.radiusKm+':'+i,from:at(i),to:at(i+1),tone:'route' as const};}):[];
  // D-039 (DoorDash Dasher): an offer shows its way on the map, from the cleaner's point to the offered object, so the
  // cleaner sees how far it is before swiping; without a live position the line starts at the home point of «Условия», marked «Вы».
  const offerAt=offeredId?located.get(offeredId)||pointOf((mapData?.processes||[]).find((p:Row)=>p.id===offeredId)||{}):null,offerLine:MapLine[]=offerAt&&from?[{key:'offer:'+offeredId,from,to:offerAt,tone:'nav'}]:[];
  const meOffer:MapPin[]=offerLine.length&&from&&!hereNow.fix?[{key:'me',point:from,title:tr('Вы'),label:tr('Вы'),tone:'active'}]:[];
  publish([...pins,...meOffer],'cleaner:'+(mapData?.processes?.length||0)+(offerLine.length?':offer:'+offeredId:''),{lines:[...offerLine,...routeLines(route.map(r=>placed.get(r.id))),...ring]});
 },[mapData,nearbyIds,fittingIds,terms?.radiusKm,terms?.home?.longitude,terms?.home?.latitude,data.applications,data.jobs,routeIds,nav.trip,nav.here,nav.route,nav.rerouted,offerId,offeredId,from?.[0],from?.[1]]);
 // The offered job's pin is the chosen one on the map: dark, with the ✦, as the order in a taxi app. It runs after the
 // pins are published, which clears the focus of a new set of pins.
 useEffect(()=>{setFocus(offerId?'job:'+offerId:'');},[offerId,mapData]);
 // The step of a job taken right on the map: an answer to an open one, the start of the one the guest has left.
 async function act(id:string,action:'apply'|'withdraw'|'start'|'arrived'|'at_door'){if(lock.current)return;lock.current=true;setWorking(id);setError('');try{await request('/api/jobs/'+id,{action},undefined,'map-'+action+':'+id,'cleaner');await onChanged();}catch(e){setError(message(e));}finally{lock.current=false;setWorking('');}}
 const apply=(id:string)=>act(id,'apply');
 // The answer to an offer made to this person: «да» takes it (a pinned cleaner is assigned at once), «нет» passes it on.
 async function answer(o:Row,action:'accept'|'decline'){if(lock.current)return;lock.current=true;setWorking(o.job_id);setError('');try{await request('/api/operations/dispatch/offer',{id:o.id,action},undefined,'offer-'+action+':'+o.id,'cleaner');setPassed(v=>[...v,o.id]);if(action==='decline'){skip(o.job_id);skip('x:'+o.job_id);}await onChanged();}catch(e){setError(message(e));}finally{lock.current=false;setWorking('');}}
 // As a taxi order in the concept: while there is a new job, the collapsed sheet is its card alone; the AI line and the
 // rest are one pull of the sheet away, with the card on top of them.
 // Codex PR #417: the notice of a lapsed offer comes before the next card, which would otherwise replace it silently.
 const offerCard=lapsed?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={h.note}>{tr('Время ответа вышло · уборку предложили другому')}</Text>:offer?(proposal?<CleanerOffer job={offer} offer={proposal} onFoot={setFoot} left={0} busy={!!working} distance={kmOf(offer)} onApply={()=>void answer(proposal,'accept')} onSkip={()=>void answer(proposal,'decline')} onExpire={()=>{setPassed(v=>[...v,proposal.id]);setLapsed(true);}} onOpen={()=>{setError('');setObjectId(offer.id);}}/>
  :<CleanerOffer job={offer} left={offers.length-1} busy={!!working} distance={kmOf(offer)} onApply={()=>apply(offer.id)} onSkip={()=>skip(offer.id)} onOpen={()=>openObject(offer)} onMore={()=>{setPilotTab('near');setSheetTab('near');expand(2);}}/>):null;
 const stopNow=(j:Row)=>{
  // One main button a stop: the step that is due (start, report); before it, the way there.
  const step=cleanerStep(j,undefined,userId,clock),isNext=j.id===next,late=j.status==='assigned'&&Number(j.start)<clock;
  // Q-794: after «я на месте» the cleaner stands at the door while the guest is still inside: no way there, no second «я на месте».
  const here=j.status==='assigned'&&!!j.arrived_at&&step?.id!=='start';
  return <NowFrame dot={j.status==='in_progress'?'ok':late?'alert':'ink'} kicker={j.status==='in_progress'?tr('Сейчас · уборка идёт'):step?.id==='start'&&j.arrived_at?tr('Сейчас · начните уборку'):here?tr('Вы на месте · ждём выезда гостя'):tooEarly(j,clock)?tr('Следующая уборка'):tr('Сейчас · следующая уборка')} title={(order.get(j.id)?order.get(j.id)+' · ':'')+shortJob(j.title)} line={[dayTitle(j.start,clock)+' '+jobClock(j.start)+'–'+jobClock(j.end),j.status==='assigned'&&!j.checkout_confirmed&&!here?tr('ждём выезда гостя'):'',money(j.fee),j.status==='assigned'&&!j.arrived_at&&goEarly(j,clock)?leaveBy(j,clock):''].filter(Boolean).join(' · ')}>{/* Q-042 (вернуть 23.12): an assigned cleaner without Kaspi is asked before the work, inside the card of the cleaning, not after «Сдать отчёт». */}{/* Q-958: the row «Владелец ждёт Kaspi» below already asks for it. */}{j.owner_id!==userId&&!data.payout?.phone&&!kaspiOwed&&<IconRow icon="wallet" title={tr('Укажите Kaspi для оплаты')} onPress={()=>onOpenPage('account:payout')} right={<View style={h.rowPill}><Text style={h.rowPillText}>{tr('Указать')}</Text></View>}/>}{step?.id==='start'?<DarkButton title={step.label} onPress={()=>onOpenProcess('job',j.id)}/>:step?.id==='report'?<DarkButton title={step.label} onPress={()=>onOpenProcess('job',j.id)}/>:isNext&&!here&&!goEarly(j,clock)?<DarkButton title={tr('Поехали')} disabled={!!nav.trip} onPress={()=>go(j)}/>:<DarkButton title={tr('Открыть задание')} onPress={()=>onOpenProcess('job',j.id)}/>}</NowFrame>;
 };
 const decision=yours[0];
 // Q-723: once the cleaner answered (lib/service.ts issueWrite appends «Ответ второй стороны (исполнитель…»), the
 // complaint is the administrator's to decide: it is not «ваш шаг» any more and does not hide Kaspi or payment.
 const claimed=(()=>{for(const i of (data.administrator?.issues||[]) as Row[]){if(i.status!=='open'||i.entity_kind!=='job'||i.opened_role!=='owner'||i.opened_by===userId||answeredClaim(i))continue;const job=jobs.find(j=>j.id===i.entity_id&&j.assigned_to===userId&&j.owner_id!==userId);if(job)return {issue:i,job};}return null;})();
 // D-052: Kaspi asked before the work (Q-042); off the line it is a row under «Выйти на линию».
 const needKaspi=!data.payout?.phone&&(applications.some(a=>a.user_id===userId&&isLiveApplication(a.status))||jobs.some(j=>j.assigned_to===userId&&j.owner_id!==userId&&['assigned','in_progress','submitted','completed'].includes(j.status)&&!j.settled_at));
 const answeredJob=jobs.find(j=>j.status==='open'&&applications.some(x=>x.job_id===j.id&&x.user_id===userId&&isLiveApplication(x.status)&&x.status!=='held'));
 const handedJob=jobs.filter(j=>j.assigned_to===userId&&j.owner_id!==userId&&(j.status==='submitted'||j.status==='completed'&&Number(j.fee)>0&&!j.settled_at&&!j.payment_received_at&&!j.guarantee)).sort((a,b)=>Number(b.end)-Number(a.end))[0];
 // D-058: the next cleaning under the offer is one row «12:21 · Следующая уборка · Поехали», Kaspi a row in full words.
 const nextRow=soonRow&&coming?<TimeRow now last time={timeLabel(coming.start,clock)} title={tr('Следующая уборка')+' · '+coming.title} line={/* Q-898: a cleaning not today says its day and both times, not «до 13:31» */[sameDay(coming.start,clock)?(jobClock(coming.end)?tr('до {t}',{t:jobClock(coming.end)}):''):recordSpan(coming.start,coming.end),money(coming.fee)].filter(Boolean).join(' · ')} button={located.get(coming.id)&&!goEarly(coming,clock)?tr('Поехали'):tr('Открыть')} onButton={()=>located.get(coming.id)&&!goEarly(coming,clock)?go(coming):onOpenProcess('job',coming.id)} busy={!!working||!!nav.trip} onPress={()=>onOpenProcess('job',coming.id)}/>:null;
 // D-097 (2027-01-02, agreed): an own cleaning within the hour keeps the top, but as one row with «Поехали», so the offer
 // it holds back is seen whole under it (its swipe is pinned below and was the only trace of it).
 const heldOffer=lead==='next'&&!!proposal&&!!offer&&!!coming&&coming.status==='assigned'&&!coming.arrived_at&&!nav.trip&&!lapsed;
 const heldRow=heldOffer&&coming?<TimeRow now last time={timeLabel(coming.start,clock)} title={tr('Сейчас')+' · '+coming.title} line={/* Q-898: a cleaning not today says its day and both times, not «до 13:31» */[sameDay(coming.start,clock)?(jobClock(coming.end)?tr('до {t}',{t:jobClock(coming.end)}):''):recordSpan(coming.start,coming.end),money(coming.fee)].filter(Boolean).join(' · ')} button={located.get(coming.id)&&!goEarly(coming,clock)?tr('Поехали'):tr('Открыть')} onButton={()=>located.get(coming.id)&&!goEarly(coming,clock)?go(coming):onOpenProcess('job',coming.id)} busy={!!working||!!nav.trip} onPress={()=>onOpenProcess('job',coming.id)}/>:null;
 const kaspiRow=(lead==='offer'||heldOffer)&&!data.payout?.phone?<IconRow icon="wallet" title={tr('Укажите Kaspi для оплаты')} onPress={()=>onOpenPage('account:payout')} right={<View style={h.rowPill}><Text style={h.rowPillText}>{tr('Указать')}</Text></View>}/>:null;
 // Q-853: the cleaner's own wait (a report on the check, an answer to the owner) stays one row over a new job.
 // Q-918: the owner marked the transfer: the cleaner's «деньги пришли?» stays a row over a new offer, not only in the bell.
 const paidJob=jobs.filter(j=>j.assigned_to===userId&&j.owner_id!==userId&&j.status==='completed'&&Number(j.fee)>0&&!j.payment_received_at&&!j.guarantee&&(!!j.settled_at||Number(j.settlement_paid)>=Number(j.fee))).sort((a,b)=>Number(b.end)-Number(a.end))[0];
 // Q-1018: a late cancellation owes the cleaner its fee: the money is a row of the main screen until «получено»,
 // not only a notice and the tab «Отменённые».
 const feeJob=paidJob?undefined:jobs.filter(j=>j.assigned_to===userId&&j.owner_id!==userId&&j.status==='cancelled'&&Number(j.cancel_fee)>0&&!j.payment_received_at&&clock-Number(j.cancelled_at||j.end)<30*86400).sort((a,b)=>Number(b.cancelled_at||0)-Number(a.cancelled_at||0))[0];
 const feeTitle=feeJob?(feeJob.settled_at?tr('Деньги пришли? {v}',{v:money(Number(feeJob.cancel_fee))}):!data.payout?.phone?tr('За отмену {v} · укажите Kaspi',{v:money(Number(feeJob.cancel_fee))}):tr('За отмену {v} · ждём перевод',{v:money(Number(feeJob.cancel_fee))})):'';
 const feeOpen=()=>feeJob&&(!feeJob.settled_at&&!data.payout?.phone?onOpenPage('account:payout'):onOpenProcess('job',feeJob.id));
 // Q-895: the wait shows under the next own cleaning too, while that one is more than an hour away.
 const waitJob=paidJob||feeJob||handedJob||answeredJob;
 // Q-935: the owner accepted the cleaning and the cleaner has no Kaspi: the row asks for it, the owner waits for it.
 const kaspiOwed=!paidJob&&!!handedJob&&handedJob.status==='completed'&&!data.payout?.phone;
 // Q-937: «Ждёте владельца» names the day and the time of the cleaning answered, so two jobs of one place are not mixed up.
 const answeredWhen=!paidJob&&!handedJob&&answeredJob?(sameDay(answeredJob.start,clock)?tr('сегодня {time}',{time:jobClock(answeredJob.start)}):threadWhen(Number(answeredJob.start),clock)):'';
 const waitRow=(lead==='offer'||lead==='next'&&!holdOwn)&&waitJob?feeJob&&waitJob===feeJob?<IconRow icon="wallet" title={feeTitle} value={String(feeJob.title||tr('уборка'))} onPress={feeOpen} right={<View style={h.rowPill}><Text style={h.rowPillText}>{feeJob.settled_at?tr('Подтвердить'):!data.payout?.phone?tr('Указать'):tr('Открыть')}</Text></View>}/>:<IconRow stack icon={kaspiOwed?'wallet':'check'} title={paidJob?tr('Деньги пришли? {v}',{v:money(paidJob.fee)}):kaspiOwed?tr('Владелец ждёт Kaspi · {v}',{v:money(handedJob.fee)}):handedJob?(handedJob.status==='submitted'?tr('Отчёт на приёмке'):tr('Ждём перевод {v}',{v:money(handedJob.fee)})):tr('Ждёте владельца')} value={String(waitJob.title||tr('уборка'))+(answeredWhen?' · '+answeredWhen:'')} onPress={()=>kaspiOwed?onOpenPage('account:payout'):onOpenProcess('job',waitJob.id)} right={<View style={h.rowPill}><Text style={h.rowPillText}>{paidJob?tr('Подтвердить'):kaspiOwed?tr('Указать'):tr('Открыть')}</Text></View>}/>:null;
 const nowCard=lead==='offer'?<>{waitRow}{offerCard}{nextRow}{!kaspiOwed&&kaspiRow}</>:lead==='decision'&&decision?<NowFrame dot="wait" kicker={tr('Сейчас · ваш шаг')} title={tr(decision.tag)+' · '+decision.title} line={decision.line}><DarkButton title={decision.steps[decision.current]?.key==='pay'?tr('Подтвердить'):tr('Открыть')} onPress={()=>onOpenProcess(decision.kind,decision.id)}/></NowFrame>
  :lead==='doing'&&doing?stopNow(doing):lead==='next'&&heldRow?<>{heldRow}{kaspiRow}{waitRow}</>:lead==='next'&&coming?<>{stopNow(coming)}{waitRow}</>
  // Q-684: the owner's complaint about damage is the cleaner's step on the main screen, not only a notice.
  :claimed?<NowFrame dot="alert" kicker={tr('Сейчас · ваш шаг')} title={tr('Владелец сообщил об ущербе · {title}',{title:String(claimed.job.title||tr('уборка'))})} line={String(claimed.issue.description||'').split('\n')[0].slice(0,120)}><DarkButton title={tr('Ответить')} onPress={()=>onOpenProcess('job',claimed.job.id)}/></NowFrame>
  // Q-042: Kaspi is asked before the work, not after the acceptance: a cleaner who answered a job or was assigned
  // and has no Kaspi sees it as the step of «Сейчас», so the owner knows where to pay.
  :needKaspi?<NowFrame dot="wait" kicker={tr('Сейчас · ваш шаг')} title={tr('Укажите Kaspi')} line={tr('На этот номер владелец переведёт оплату за принятую уборку.')}><DarkButton title={tr('Указать Kaspi')} onPress={()=>onOpenPage('account:payout')}/></NowFrame>
  // Q-127: an answered job or an accepted offer waits for the owner: «Сейчас» says so, not «Новых заданий нет».
  :feeJob?<NowFrame dot="wait" kicker={feeJob.settled_at||!data.payout?.phone?tr('Сейчас · ваш шаг'):tr('Сейчас · ждём владельца')} title={feeTitle} line={String(feeJob.title||tr('уборка'))+' · '+tr('заказ отменён поздно, плата за отмену ваша')}><DarkButton title={feeJob.settled_at?tr('Подтвердить'):!data.payout?.phone?tr('Указать Kaspi'):tr('Открыть')} onPress={feeOpen}/></NowFrame>
  :answeredJob?<NowFrame dot="wait" kicker={tr('Сейчас · ждём владельца')} title={tr('Вы откликнулись · {title}',{title:String(answeredJob.title||tr('уборка'))})} line={recordSpan(answeredJob.start,answeredJob.end)+' · '+money(answeredJob.fee)}><DarkButton title={tr('Открыть')} onPress={()=>onOpenProcess('job',answeredJob.id)}/></NowFrame>
  // Q-043: a report on the owner's check, or an accepted cleaning not paid yet, waits for the owner: «Сейчас» says so.
  :handedJob?<NowFrame dot="wait" kicker={kaspiOwed?tr('Сейчас · ваш шаг'):tr('Сейчас · ждём владельца')} title={(handedJob.status==='submitted'?tr('Отчёт на приёмке'):kaspiOwed?tr('Укажите Kaspi'):tr('Ждём перевод {v}',{v:money(handedJob.fee)}))+' · '+String(handedJob.title||tr('уборка'))} line={handedJob.status==='submitted'?tr('Владелец проверяет фото и принимает уборку'):kaspiOwed?tr('Уборка принята · владелец ждёт, куда перевести {v}',{v:money(handedJob.fee)}):tr('Уборка принята · владелец переведёт на ваш Kaspi')}><DarkButton title={kaspiOwed?tr('Указать'):tr('Открыть')} onPress={()=>kaspiOwed?onOpenPage('account:payout'):onOpenProcess('job',handedJob.id)}/></NowFrame>
  // Q-296: jobs that are on the map but outside the terms are not «no jobs»: say so and lead to the terms.
  :nearby.length&&!fitting.length?<NowFrame dot="calm" kicker={tr('Сейчас')} title={tr('По вашим условиям заданий нет')} line={tr('На карте ещё {n} · измените условия, чтобы их видеть',{n:nearby.length})}><DarkButton title={tr('Изменить условия')} onPress={()=>setDrop('terms')}/></NowFrame>
  // Q-829: jobs the cleaner skipped or turned down as an offer are still open on the map: «Сейчас» does not say there are none.
  :free.length?<NowFrame dot="calm" kicker={tr('Сейчас')} title={tr('Задания рядом · {n}',{n:free.length})} line={tr('Вы их пропустили или отказались от предложения. Откликнуться можно в «Рядом».')}><DarkButton title={tr('Рядом')} onPress={()=>{setPilotTab('near');setSheetTab('near');expand(2);}}/></NowFrame>
  :<NowFrame dot="calm" kicker={tr('Сейчас')} title={tr('Новых заданий рядом нет')} line={tr('{city}: открытых заданий сейчас нет. Адрес виден только назначенному исполнителю.',{city})}/>;
 const week=cleanerWeek(jobs,userId||'',clock);

 // ── The top plate (CleanerPlate in OwnerPlate.tsx) and what drops under it: the day in its order, the terms. ──
 const shut=(run:()=>void)=>()=>{setDrop('');run();};
 const dayRow=(j:Row,i:number,list:Row[],close:boolean)=>{
  const step=cleanerStep(j,undefined,userId,clock),isNext=j.id===next,wrap=(run:()=>void)=>close?shut(run):run;
  const button=j.id===leadJob?null:step?.id==='start'?{title:step.label,run:wrap(()=>onOpenProcess('job',j.id))}:step?.id==='report'?{title:step.label,run:wrap(()=>onOpenProcess('job',j.id))}:isNext&&!goEarly(j,clock)?{title:tr('Поехали'),run:wrap(()=>go(j))}:null;
  return <TimeRow key={j.id} now={isNext||j.status==='in_progress'} last={i===list.length-1} time={timeLabel(j.start,Number(j.start))/* Q-956: the day is picked above, the row shows only the clock. */} title={(order.get(j.id)?order.get(j.id)+' · ':'')+j.title} line={cleanerLine(j,clock)} button={button?.title} onButton={button?.run} busy={!!working||(!!nav.trip&&button?.title===tr('Поехали'))} onPress={wrap(()=>onOpenProcess('job',j.id))}/>;
 };
 // The calendar: the week as seven days, the picked day with its cleanings in time order and the step of each.
 const zone=18000,dayOf=(t:number)=>Math.floor((Number(t)+zone)/86400),today=dayOf(clock),dayNames=[tr('Чт'),tr('Пт'),tr('Сб'),tr('Вс'),tr('Пн'),tr('Вт'),tr('Ср')];
 const own=jobs.filter(j=>j.assigned_to===userId&&j.status!=='cancelled').sort((a,b)=>a.start-b.start);
 const weekDays=Array.from({length:7},(_,i)=>{const d=today+i,list=own.filter(j=>dayOf(j.start)===d);return {label:dayNames[((d%7)+7)%7],date:new Date(d*86400000).getUTCDate(),count:list.length,list,sum:list.reduce((n,j)=>n+(Number(j.fee)||0),0)};});
 const shownDay=weekDays[pickDay]||weekDays[0],weekSum=weekDays.reduce((n,d)=>n+d.sum,0);
 const dropped=!plate?null:drop==='day'?<>{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}<WeekPick days={weekDays} value={pickDay} onPick={setPickDay}/>
   <Text accessibilityRole="header" style={h.label}>{/* D-089: the picked day by name, so «1 уборка · 3 000 ₸» is not a second copy of the plate. */}{(pickDay===0?tr('Сегодня')+' · ':'')+''}{shownDay.count?plural(shownDay.count,'{n} уборка','{n} уборки','{n} уборок').replace('{n}',String(shownDay.count))+' · '+money(shownDay.sum):tr('Свободно')}</Text>
   {shownDay.list.map((j,i,list)=>dayRow(j,i,list,true))}
   {/* The same names and sums as the menu (cleaner audit 2026-12-02: «Неделя» here counted the plan, «Заработок» the paid week). */}<IconRow icon="wallet" title={tr('Заработок')} value={/* Q-1004: the same number as the head of «Заработок»: «ожидается» while nothing of the week is accepted yet. */!week.sum&&week.ahead>0?tr('{v} ожидается',{v:money(week.ahead)}):tr('{v} за неделю',{v:money(week.sum)})} onPress={shut(()=>onOpenPage('account:money'))}/><IconRow icon="calendar" title={tr('Календарь')} onPress={shut(()=>onOpenPage('calendar'))}/></>
  :drop==='terms'?<CleanerTermsForm terms={terms} live={pilotLive} busy={termsBusy} error={termsError} fitting={fitting.length} blocker={blocker} onChange={patch=>void saveTerms(patch)} onRadius={km=>void setRadius(km)} onAutopilot={shut(()=>onOpenPage('account:autopilot'))} onRetry={()=>{setTermsError('');setTermsTry(n=>n+1);}} onShow={shut(()=>{setPilotTab('near');expand(2);})} onClose={()=>setDrop('')}/>:null;
 // The plate says what the day holds, the same as its calendar (cleaner audit 2026-12-02: «Сегодня заданий нет» over a
 // day with a cleaning accepted that morning). A personal offer is said shortly, with its time to answer.
 const todayDone=weekDays[0]?.count?plural(weekDays[0].count,'{n} уборка','{n} уборки','{n} уборок').replace('{n}',String(weekDays[0].count))+' · '+money(weekDays[0].sum):'';
 // A cleaning sent for acceptance is behind the cleaner, never «ближайшая» (cleaner audit 2026-12-04); responses and «yes»
 // to offers that wait for their owner are said when nothing is assigned.
 // Q-853: a report on the owner's check is not money of the day yet: the plate says «На приёмке: N» until it is accepted.
 const onCheck=mine.filter(j=>j.status==='submitted').length;
 const ahead=mine.filter(j=>j.status!=='submitted'),waitingOwner=open.filter(j=>applied(j.id)).length;
 // «Не могу сегодня» (Q-597): the plate says the day is off until tomorrow; the switch brings the cleaner back on the line.
 const away=!!plate?.on&&pausedUntil>clock;
 async function comeBack(){if(backBusy)return;setBackBusy(true);setError('');try{const r=await request('/api/operations/autopilot/back',{},undefined,undefined,'cleaner');if(r?.state)readTerms(r.state);else setPausedUntil(0);}catch(e){setError(message(e));}finally{setBackBusy(false);}}
 // Q-385: a new cleaner waits for the platform's check: the plate says so, and what is missing, not «Ждут назначения» alone.
 const review=String(data.profile?.admission||''),reviewLine=review==='pending'?(data.profile?.avatar_id?tr('Анкета на проверке'):tr('Анкета на проверке: добавьте фото профиля')):review==='expired'?tr('Срок проверки анкеты истёк'):review==='rejected'?tr('Анкета не прошла проверку'):'';
 const plateLine=!plate?'':away?tr('До завтра предложения не придут. Включите, чтобы вернуться'):proposal?(free.length?plural(free.length,'Рядом {n} задание','Рядом {n} задания','Рядом {n} заданий').replace('{n}',String(free.length)):tr('Вам предлагают уборку')):plate.on?summary||(ahead[0]?tr('Ближайшая уборка: {t}',{t:dayWord(ahead[0].start,clock)}):reviewLine||(waitingOwner?tr('Ждут назначения: {n}',{n:waitingOwner}):onCheck?tr('На приёмке: {n}',{n:onCheck}):todayDone?tr('Сегодня: {v}',{v:todayDone}):(terms&&termsLine(terms))||tr('Сегодня заданий нет'))):tr('Задания не придут');
 useEffect(()=>{if(!plate||!setTop)return;setTop(<CleanerPlate inset={inset} quiet={!plate.on&&!away} on={plate.on&&!away} busy={plate.busy||backBusy} can={plate.can} title={away?tr('Сегодня не работаю'):plate.on?tr('На линии'):tr('Не на линии')} line={plateLine} alert={!!proposal} drop={drop} onDrop={setDrop} onSwitch={v=>{if(away&&v)void comeBack();else plate.onSwitch(v);}}>{dropped}</CleanerPlate>);},
  [inset,plate?.on,plate?.busy,plate?.can,plateLine,away,backBusy,!!proposal,drop,pickDay,weekSum,termsKey,termsBusy,termsError,pilotLive,fittingIds,working,error,routeIds,own.map(j=>j.id+j.status).join(),mine.map(j=>j.id+j.status).join(),next,week.sum,nav.trip?.id,data.profile?.profile_version]);
 useEffect(()=>()=>setTop?.(null),[]);
 if(nav.trip)return <View style={h.block}><HeadSlot onHeight={onHead}>{(()=>{const id=nav.trip!.id,j=jobs.find(x=>x.id===id);return <TripHead nav={nav} address={j?.address||j?.open_address} detail={j?[j.title,money(j.fee)].join(' · '):undefined} onOpen={()=>{nav.close();onOpenProcess('job',id);}} onChat={j&&onChat&&j.assigned_to===userId?()=>onChat('job',id):undefined} onCall={j&&onChat&&j.assigned_to===userId?()=>onChat('job',id,true):undefined} arriveNote={j?arriveFrom(j,clock):''} onArrived={j&&j.status==='assigned'&&!j.arrived_at&&!tooEarly(j,clock)?async()=>{/* After guests the door is «at_door» (lib/service.ts); «arrived» is for a home order (cleaner audit 2026-12-04: the swipe always failed). */await act(id,j.booking_id?'at_door':'arrived');nav.close();onOpenProcess('job',id);}:undefined}/>;})()}</HeadSlot></View>;
 const navError=!!nav.error&&<Text accessibilityRole="alert" style={h.error}>{nav.error}</Text>;
 const objectClash=objectJob?clash(objectJob):undefined;
 const objectOffer=objectJob&&proposal&&proposal.job_id===objectJob.id?proposal:undefined;
 const objectSheet=<JobObject job={objectJob} visible={!!objectJob} busy={!!working} offerUntil={objectOffer?Number(objectOffer.expires_at):undefined} offerTakes={!!Number(objectOffer?.regular)} applied={!!objectJob&&applied(objectJob.id)} metres={objectJob?kmOf(objectJob):''} error={error} clash={objectClash?(objectClash.status==='open'?tr('Это время пересекается с вашим откликом {time}. Чтобы откликнуться, сначала отзовите его.',{time:jobClock(objectClash.start)}):tr('Это время занято вашей уборкой {time}. Откликнуться нельзя.',{time:jobClock(objectClash.start)})):undefined} onApply={()=>{if(objectOffer){setObjectId('');void answer(objectOffer,'accept');}else if(objectJob)void apply(objectJob.id);}} onWithdraw={()=>{if(objectJob)void act(objectJob.id,'withdraw');}} onClose={()=>{setObjectId('');setError('');}} onMore={()=>{const id=objectId;setObjectId('');onOpenProcess('job',id);}}/>;
  // D-026, D-052: off the line the sheet says so in large type with how many jobs are near and one dark «Выйти на линию»,
  // the terms the offers come by under it, and the cleaner's own step (Kaspi) as a row below, also when the sheet is folded.
  const offline=!!plate&&!plate.on&&!away,cheapest=fitting.length?Math.min(...fitting.map(j=>Number(j.fee)||0).filter(Boolean)):0,own0=ahead[0];
  // Q-736: off the line the big card replaces the nearest open job too (it is not an offer then); only a personal
  // offer, the cleaner's own step or own cleaning stays on top, with one row under it to come back on the line.
  const showOff=offline&&!claimed&&(lead==='calm'||(lead==='offer'&&!proposal));
  const offRow=offline&&!showOff&&!!plate?<IconRow icon="zap" title={tr('Вы не на линии')} value={tr('Предложения не приходят')} onPress={()=>{if(!plate.busy&&plate.can)plate.onSwitch(true);}} right={<View style={h.rowPill}><Text style={h.rowPillText}>{tr('Выйти на линию')}</Text></View>}/>:null;
  const offCard=!plate?null:<View style={{gap:12}}>
   <View style={h.offHead}><View style={h.offRing}><Image source={menuIcons.zap} style={h.offIcon} accessibilityIgnoresInvertColors/></View><View style={{flex:1,minWidth:0,gap:2}}>
    <Text accessibilityRole="header" style={h.offTitle}>{tr('Вы не на линии')}</Text>
    <Text style={h.note}>{tr('Предложения не приходят.')+' '+(free.length?[plural(free.length,'Рядом {n} задание','Рядом {n} задания','Рядом {n} заданий').replace('{n}',String(free.length)),cheapest?tr('от {v}',{v:money(cheapest)}):''].filter(Boolean).join(' · '):tr('Рядом заданий нет'))}</Text>
   </View></View>
   {!!own0&&<IconRow icon="clock" title={timeLabel(own0.start,clock)+' · '+own0.title} value={money(own0.fee)} onPress={()=>onOpenProcess('job',own0.id)}/>}
   <DarkButton title={tr('Выйти на линию')} disabled={plate.busy||!plate.can} onPress={()=>plate.onSwitch(true)}/>
   <Text style={[h.note,{textAlign:'center'}]}>{tr('Принимаю: {v}',{v:(terms&&termsLine(terms))||tr('весь город')})}</Text>
   {needKaspi&&<View style={h.offStep}><View style={h.offRing}><Image source={menuIcons.alert} style={h.offIcon} accessibilityIgnoresInvertColors/></View><View style={{flex:1,minWidth:0}}><Text style={h.offStepTitle}>{tr('Укажите Kaspi')}</Text><Text numberOfLines={1} style={h.note}>{tr('Владелец переведёт оплату на этот номер')}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={tr('Указать Kaspi')} onPress={()=>onOpenPage('account:payout')} style={({pressed})=>[h.offStepButton,pressed&&{opacity:.6}]}><Text style={h.offStepButtonText}>{tr('Указать')}</Text></Pressable></View>}
  </View>;
 // The folded sheet: the one deal and the one line of the day (the AI line is at the bottom of the opened sheet).
 if(snap===0)return <View style={h.block}><HeadSlot onHeight={onHead}><View style={{gap:4}}>{navError}{/* An answer or a step sent from the folded sheet that failed says so here too. */}{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{showOff?offCard:<>{nowCard}{offRow}</>}{lead!=='offer'&&!!proposal&&!!offer&&<OfferLine fee={money(proposal.fee)} place={[String(String(offer.title||'').match(/№\s*\d+/)?.[0]||offer.title||''),dayTitle(Number(offer.start),clock)+' '+jobClock(Number(offer.start)),kmOf(offer)].filter(Boolean).join(' · ')} until={Number(proposal.expires_at)} skew={clock-Date.now()/1000} onPress={()=>{/* Q-869: «Открыть» shows the offer itself (its photos, sum, time and the swipe), not the sheet on one's own cleaning with the swipe under it. */setError('');openObject(offer);}}/>}{!plate&&<DayLine icon="calendar" title={tr('Мой день')} value={summary||tr('Сегодня спокойно')} onPress={()=>expand(1)}/>}</View></HeadSlot>{objectSheet}</View>;
 // The opened sheet (concept «Главный экран исполнителя», 2026-11-27): one row of tabs instead of the chips; the deal of
 // the folded sheet stays on top of «Мой день», so opening the sheet never changes what is first. «Рядом»: the jobs as
 // rows, a tap opens the job with its swipe «беру». «Неделя»: the days with their cleanings and the money.
 const tabs=<SheetTabs value={sheetTab} onChange={setSheetTab} tabs={[{id:'day',title:tr('Мой день'),count:mine.length||undefined},{id:'near',title:tr('Рядом'),count:free.length||undefined},{id:'week',title:tr('Неделя')}]}/>;
 const ask=<AskLine role="cleaner" text={asked} onText={setAsked} onSend={text=>{setAsked('');onAsk(text);}}/>;
 const body=sheetTab==='near'?<View><JobList jobs={nearby} now={clock} metres={metres} clashOf={clash} applied={applied} passed={id=>skipped.includes('x:'+id)?'declined':skipped.includes(id)} onOpen={openObject} empty={tr('{city}: открытых заданий сейчас нет. Адрес виден только назначенному исполнителю.',{city})}/><IconRow icon="briefcase" title={tr('Все задания')} value={open.length?String(open.length):undefined} onPress={()=>onOpenPage('jobs')}/></View>
  :sheetTab==='week'?<View><WeekDays jobs={jobs} applications={data.applications||[]} userId={userId||''} now={clock} onOpen={()=>onOpenPage('calendar')}/><IconRow icon="calendar" title={tr('График')} onPress={()=>onOpenPage('calendar')}/><IconRow icon="wallet" title={tr('Заработок за неделю')} value={!week.sum&&week.ahead>0?tr('{v} ожидается',{v:money(week.ahead)}):money(week.sum)} onPress={()=>onOpenPage('account:money')}/></View>
  :<>{nowCard}{lead!=='offer'&&offerCard}{mine.length>0&&<View><BlockHead title={route.length?tr('Мой день'):tr('Ваше задание')}/>{!!summary&&<Text style={[h.note,{marginBottom:8}]}>{summary}</Text>}{mine.map((j,i)=>{
    const step=cleanerStep(j,undefined,userId,clock),isNext=j.id===next;
    const button=j.id===leadJob?null:step?.id==='start'?{title:step.label,run:()=>onOpenProcess('job',j.id)}:step?.id==='report'?{title:step.label,run:()=>onOpenProcess('job',j.id)}:isNext&&!goEarly(j,clock)?{title:tr('Поехали'),run:()=>go(j)}:null;
    return <TimeRow key={j.id} now={isNext||j.status==='in_progress'} last={i===mine.length-1} time={timeLabel(j.start,clock)} title={(order.get(j.id)?order.get(j.id)+' · ':'')+j.title} line={cleanerLine(j,clock)} button={button?.title} onButton={button?.run} busy={!!working||(!!nav.trip&&button?.title===tr('Поехали'))} onPress={()=>onOpenProcess('job',j.id)}/>;
   })}</View>}<View><AutopilotLine role="cleaner" onOpen={()=>onOpenPage('account:autopilot')}/></View><AutopilotHandoff role="cleaner" accountId={accountId} tick={Number(data.serverTime)||0} compact onExpand={()=>expand(2)} onChanged={onChanged} onSetup={()=>onOpenPage('account')}/></>;
 // With the top plate the day and the week live under its calendar, so the sheet keeps what is not there: what the
 // autopilot did by itself and the open jobs nearby. The deal of the folded sheet stays on top.
 if(plate){
  const nearList=<View><JobList jobs={fitting} now={clock} metres={metres} clashOf={clash} applied={applied} passed={id=>skipped.includes('x:'+id)?'declined':skipped.includes(id)} onOpen={openObject} empty={nearby.length?tr('По вашим условиям сейчас ничего нет. Остальные задания есть в списке ниже.'):tr('{city}: открытых заданий сейчас нет. Адрес виден только назначенному исполнителю.',{city})}/><IconRow icon="briefcase" title={tr('Все задания')} value={open.length?String(open.length):undefined} onPress={()=>onOpenPage('jobs')}/></View>;
  return <View style={h.block}><HeadSlot onHeight={onHead}><SheetTabs value={pilotTab} onChange={setPilotTab} tabs={[{id:'pilot',title:tr('Сейчас')},{id:'near',title:tr('Рядом'),count:free.length||undefined}]}/></HeadSlot>{navError}{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{pilotTab==='near'?nearList:<>{showOff?offCard:<>{nowCard}{offRow}{lead!=='offer'&&offerCard}</>}{/* Autopilot in one place (cleaner audit 2026-12-02): its switch is «Автопилот берёт сам» under «Условия»; what it did is said here only while it is on. */}{pilotLive&&<><PilotFeed role="cleaner" onOpenProcess={onOpenProcess} onOpenPage={onOpenPage}/><AutopilotHandoff role="cleaner" accountId={accountId} tick={Number(data.serverTime)||0} compact onExpand={()=>expand(2)} onChanged={onChanged} onSetup={()=>onOpenPage('account')}/></>}</>}{ask}{objectSheet}</View>;
 }
 return <View style={h.block}><HeadSlot onHeight={onHead}>{tabs}</HeadSlot>{navError}{!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}{body}{ask}{objectSheet}</View>;
}

// «Неделя» of the cleaner: seven days from today, each with its cleanings and their money, as the days of ClickUp.
function WeekDays({jobs,applications=[],userId,now,onOpen}:{jobs:Row[];applications?:Row[];userId:string;now:number;onOpen:()=>void}){
 const zone=5*3600,dayOf=(t:number)=>Math.floor((t+zone)/86400),today=dayOf(now);
 const names=[tr('Чт'),tr('Пт'),tr('Сб'),tr('Вс'),tr('Пн'),tr('Вт'),tr('Ср')];
 const mine=jobs.filter(j=>j.assigned_to===userId&&j.status!=='cancelled');
 // Q-563: a day with one's own responses still waiting for the owner (the autopilot's too) is not «Свободно».
 const asked=jobs.filter(j=>j.status==='open'&&!j.assigned_to&&applications.some(a=>a.job_id===j.id&&a.user_id===userId&&a.status==='pending'));
 const days=Array.from({length:7},(_,i)=>{const d=today+i,list=mine.filter(j=>dayOf(Number(j.start))===d),wait=asked.filter(j=>dayOf(Number(j.start))===d);return {d,list,wait,sum:list.reduce((s,j)=>s+(Number(j.fee)||0),0),date:new Date(d*86400*1000).getUTCDate()};});
 return <View>{days.map((x,i)=><TimeRow key={x.d} now={i===0} last={i===6} time={names[((x.d%7)+7)%7]+' '+x.date} title={x.list.length?plural(x.list.length,'{n} уборка','{n} уборки','{n} уборок').replace('{n}',String(x.list.length))+' · '+money(x.sum):x.wait.length?tr('Ждёт владельца · откликов: {n}',{n:x.wait.length}):tr('Свободно')} line={x.list.length?x.list.map(j=>j.title).join(', '):x.wait.length?x.wait.map(j=>j.title).join(', '):undefined} onPress={x.list.length||x.wait.length?onOpen:undefined}/>)}</View>;
}

type Props = {
  role: Role;
  accountId: string;
  data: Row;
  menu?: ReactNode;
  // The owner's and the cleaner's top plate (RolePlate.tsx) in place of the round menu button: the photo opens the menu.
  account?: { avatarId?: string | null; avatarName?: string; adminWaiting?: number; open: boolean; busy: boolean; onProfile: () => void };
  chats?: ReactNode;
  // The rows of the chats (discussion/inbox): an unread question of a guest is a thing to do on the owner's feed (Q-1031).
  inbox?: Row[];
  onChanged: () => Promise<unknown>;
  onOpenProcess: (kind: 'booking' | 'job', id: string) => void;
  onOpenPage: (id: string) => void;
  onAsk: (text: string) => void;
  onIntent: (intent: string, stay?: MapStay) => void;
  onBook: (property: Row, stay: MapStay) => void;
  onEdit?: (id: string, step: string | null) => void;
  // The chat of a booking or a cleaning from the trip head (Navigator.tsx); call: start the call in the app at once.
  onChat?: (kind: 'booking' | 'job', id: string, call?: boolean) => void;
  // A step of a booking or a cleaning done by a pull of its row in the owner's feed (App's «swiped»): true when it went through.
  onAct?: (path: string, body: Row) => Promise<boolean>;
  // «На карте» on a page: the pin to bring into view and choose; onTargetDone when it was shown (or cannot be).
  target?: MapTarget | null;
  onTargetDone?: () => void;
  // «Маршрут» from a booking's card (guest): the booking to lead to; n tells one ask from the next.
  route?: { id: string; n: number } | null;
  onRouteDone?: () => void;
  // The card of one booking or cleaning is open over the map: the map shows where it is. cover: how much of the
  // map that card hides, from the bottom, so the pin stands in the part that is still seen.
  spot?: MapTarget | null;
  cover?: number;
  // Guest: something dropped under the plate is open (App holds a new notice back meanwhile).
  onDropOpen?: (open: boolean) => void;
};

// The owner's line of an object: the state of the home from the server with its bookings (own-place.ts).
function ownerFlatLine(p: Row, m: Row, bookings: Row[], now: number, jobs: Row[] = []) {
  const status = m.display_status || p.display_status, code = String(status?.code || '');
  const line = ownerPlaceLine(homeState(String(p.id), code, tr(status?.label || 'Статус уточняется'), jobs, now), code, placeMark(String(p.id), bookings, now, isVenue((m.details || p.details)?.type)));
  // Q-301: requests to a place whose platform calendar did not refresh are stopped; its line says so first.
  return Number(p.calendar_stale) > 0 ? tr('Календарь не обновился · заявки стоят') + ' · ' + line : line;
}

// The screen itself: the map, the avatar button over it, and the sheet with its three positions
// (0: only the head, 1: a little over half of the screen, 2: almost all of it).
export const answeredClaim=(issue:Row)=>/Ответ второй стороны \((исполнитель|гость)/.test(String(issue.description||''));
export function MapHome({ role, accountId, data, inbox, menu, account, chats, onChanged, onOpenProcess, onOpenPage, onAsk, onIntent, onBook, onEdit, onChat, onAct, target, onTargetDone, route, onRouteDone, spot, cover = 0, onDropOpen }: Props) {
  // What the map kept from the last visit of this account in this role (map-memory.ts): the view, the chosen pin,
  // the last map answer and how each pin looked. A pin asked for by «На карте» wins over the remembered view.
  const scope = accountId + ':' + role;
  const kept = useRef(recallMap(scope)).current;
  const echoes = useRef(kept ? { stage: kept.stage, pins: { ...kept.pins } } : null);
  const aim = useRef(target ? targetPin(role, target, data) : null);
  const restore = useRef(kept?.view && !aim.current ? { view: kept.view, key: kept.viewKey } : null).current;
  const screen = useWindowDimensions();
  // A wide browser window (src/desk.ts): the sheet is a panel on the left of the map, as tall as the window.
  const desk = isDesk(screen.width);
  const [height, setHeight] = useState(0);
  const [top, setTop] = useState(0);
  const [snap, setSnap] = useState(0);
  // D-056: the guests' demand is a layer the owner turns on by the button at the map's side; off, it does not cover the city.
  const [demand, setDemand] = useState(false);
  const typing = useKeyboardOpen();
  const [head, setHead] = useState(0);
  const [reach, setReach] = useState(0);
  const [pins, setPins] = useState<MapPin[]>([]);
  const [focusKey, setFocusKey] = useState('');
  const [selected, setSelected] = useState(aim.current ? '' : kept?.selected || '');
  const [notice, setNotice] = useState('');
  // The pin of the carousel card in view; a new set of pins forgets it.
  const [focus, setFocus] = useState('');
  const [lines, setLines] = useState<MapLine[]>([]);
  const [heat, setHeat] = useState<HeatPoint[]>([]);
  const [sparks, setSparks] = useState<MapPoint[]>([]);
  const shownKey = useRef('');
  const [mapData, setMapData] = useState<Row | null>(kept?.data || null);
  const [picking, setPicking] = useState(false);
  const [scanning, setScanning] = useState(false);
  // The guest's answer as in the concept of 2026-11-25 (Airbnb, Vrbo): no sheet, the conditions on top of the map,
  // one card floating at the bottom. The guest's panel hands its top bar here; null is the usual sheet.
  const [floatBar, setFloatBar] = useState<ReactNode | null>(null);
  // The owner's top plate with what drops under it (OwnerPanel builds it, OwnerPlate.tsx).
  const [topBar, setTopBar] = useState<ReactNode | null>(null);
  // The guest form's «Показать N вариантов» stands under the sheet's scroll, always in sight (GuestForm onFoot).
  const [footBar, setFootBar] = useState<ReactNode | null>(null);
  // The owner's «Что показать на карте» and the cleaner's switch of new offers, set at once while it is saved.
  const [placesOpen, setPlacesOpen] = useState(false);
  const [away, setAway] = useState<boolean | null>(null);
  const [switching, setSwitching] = useState(false);
  // The plate stays over a booking card and the request sheet too (audit 2026-12-02, 12): never the avatar alone.
  const plateUp = role === 'guest' && !!floatBar;
  // The sheet itself floats only over the bare map: under the full list (snap 2) and under a card it stays a sheet.
  const floating = plateUp && snap !== 2 && !(spot && cover > 0);
  const host = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const mapCenter = useRef<MapPoint | null>(null);
  const sheet = useRef(new Animated.Value(0)).current;
  // The sheet settles like a spring with a light overshoot, as in the live map concept; with «reduce motion» it simply moves.
  const [calm, setCalm] = useState(false);
  const [quiet, setQuiet] = useState(false);
  useEffect(() => { let live = true; AccessibilityInfo.isReduceMotionEnabled().then(v => { if (live) setCalm(v); }).catch(() => {}); const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', v => setCalm(v)); return () => { live = false; sub?.remove(); }; }, []);
  const calmRef = useRef(calm); calmRef.current = calm;
  const settle = (to: number) => calmRef.current ? Animated.timing(sheet, { toValue: to, duration: T.motion.base, useNativeDriver: false }).start() : Animated.spring(sheet, { toValue: to, stiffness: 260, damping: 24, mass: 1, overshootClamping: false, restDisplacementThreshold: 0.5, restSpeedThreshold: 0.5, useNativeDriver: false }).start();

  // Collapsed, the sheet is as tall as its head, and its top edge stays in the lower half of the screen.
  // A phone shorter than 700px never has the "Сейчас" card there, so a head taller than that is a message with
  // its button: the sheet may rise to 36% of the screen for it instead of hiding the button under the tabs.
  // A head that needs even more scrolls inside the sheet instead of being cut.
  const wanted = (floating ? 0 : handleHeight) + head + 12;
  const topEdge = screen.height >= 700 ? 0.5 : 0.36;
  // While the keyboard is open the map above it is short: the half-screen rule would squeeze the line being typed in
  // to a strip. The sheet then stands on the keyboard with its whole head (the line, the chips), the map above it.
  const cap = typing ? Math.round(height * 0.88) : Math.max(handleHeight + T.control.primary + 24, Math.round(top + height - screen.height * topEdge));
  const collapsed = head ? Math.min(cap, wanted) : Math.max(132, Math.round(height * 0.2));
  // The answer is shown down to «Забронировать» of the card in view or of the chosen flat: the half-open sheet grows for
  // it, so the button is never under the tabs. The results say where that is, and take it back when they go.
  const full = Math.max(collapsed, Math.round(height * 0.88));
  const fit = role === 'guest' && reach ? handleHeight + reach + 16 : 0;
  const heights = [collapsed, Math.min(full, Math.max(collapsed, Math.round(height * 0.55), fit)), full];
  const sheetHeight = height ? heights[snap] : 0;
  const scrollable = desk || snap > 0 || !head || wanted > collapsed;
  // The "Сейчас" card is in the collapsed sheet on a phone tall enough for it (700px, as on the site). A shorter one keeps
  // the map: the collapsed sheet is the line and the chips, and the card is shown when the sheet is opened.
  const showNow = screen.height >= 700 ? snap === 0 : snap > 0;
  // On a computer the panel is always as tall as the window: the owner's and the cleaner's sheet stands opened.
  useEffect(() => { if (desk && role !== 'guest' && snap === 0) setSnap(1); }, [desk, role, snap]);

  // The keyboard moves the sheet with it, evenly: no spring overshoot while it rises or hides.
  const typedBefore = useRef(typing);
  useEffect(() => {
    if (!sheetHeight) return;
    if (typedBefore.current !== typing) { typedBefore.current = typing; Animated.timing(sheet, { toValue: sheetHeight, duration: T.motion.base, useNativeDriver: false }).start(); return; }
    settle(sheetHeight);
  }, [sheetHeight, sheet, typing]);
  useEffect(() => {
    if (snap === 0) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [snap]);
  // What is chosen replaces the list in the same scroll view: it is shown from its top, not from where the list was.
  // Back to the list, the sheet returns to where the guest left it, so the next card is compared from the same place.
  const scrollY = useRef(0), listY = useRef(0), wasSelected = useRef(selected);
  // The field typed in (the search line, the district) and its suggestions come above the keyboard.
  const reveal = useKeyboardReveal(scroll, scrollY);
  useEffect(() => {
    const before = wasSelected.current;
    wasSelected.current = selected;
    if (!before && selected) listY.current = scrollY.current;
    const y = before && !selected ? listY.current : 0;
    if (!y) { scroll.current?.scrollTo({ y: 0, animated: false }); return; }
    // The list is laid out again first; the offset is set once it is there.
    const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  // The sheet follows the finger and settles in the nearest position. The handle always drags it;
  // the rest of a collapsed sheet does too, because there is nothing to scroll there.
  const live = useRef({ snap, heights, bodyDrags: false });
  live.current = { snap, heights, bodyDrags: snap === 0 && !scrollable && !picking };
  const drag = useRef(
    (() => {
      const follow = (dy: number) => {
        const { snap: at, heights: all } = live.current;
        sheet.setValue(Math.max(all[0] - 16, Math.min(all[2], all[at] - dy)));
      };
      const release = (dy: number, vy: number) => {
        const { snap: at, heights: all } = live.current;
        const next = dy < -24 || vy < -0.5 ? Math.min(2, at + 1) : dy > 24 || vy > 0.5 ? Math.max(0, at - 1) : at;
        settle(all[next]);
        if (next !== at) setSnap(next);
      };
      const vertical = (dx: number, dy: number, slop: number) => Math.abs(dy) > slop && Math.abs(dy) > Math.abs(dx) * 1.5;
      const handlers = {
        onPanResponderMove: (_e: unknown, g: { dy: number }) => follow(g.dy),
        onPanResponderRelease: (_e: unknown, g: { dy: number; vy: number }) => release(g.dy, g.vy),
        onPanResponderTerminate: () => release(0, 0)
      };
      return {
        handle: PanResponder.create({ onMoveShouldSetPanResponder: (_e, g) => vertical(g.dx, g.dy, 6), ...handlers }),
        // Capture: a swipe that starts on the "Сейчас" card or on a chip moves the sheet too.
        body: PanResponder.create({ onMoveShouldSetPanResponderCapture: (_e, g) => live.current.bodyDrags && vertical(g.dx, g.dy, 12), ...handlers })
      };
    })()
  ).current;

  // Android's back button closes what is open on this screen before it leaves the app.
  useEffect(() => {
    // One step at a time: the point picker, then the open card (back to the list it came from), then the sheet.
    if (Platform.OS !== 'android' || (snap === 0 && !picking && !selected)) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (picking) setPicking(false);
      else if (selected) setSelected('');
      else setSnap(0);
      return true;
    });
    return () => back.remove();
  }, [snap, picking, selected]);

  // One city drives the map query, the viewport and the guest's request, so a picked point always lies in the searched city.
  const [city, setCity] = useState<string>(() => {
    // A guest opens the map where the phone last saw them, before the city of the profile (often left as it was at
    // sign-up). Pavlodar is only the last resort, when neither the phone nor the profile names a city of the service.
    const fix = role === 'guest' ? getHere().fix : null;
    const wanted = aim.current?.city || kept?.city || (fix && nearestCity(fix.point)) || data.profile?.city;
    return mapCities[wanted] ? wanted : mapCities[data.profile?.city] ? data.profile.city : 'Павлодар'; // The query keeps the Russian name the catalog is keyed by; only labels are translated (Q-666).
  });
  const [cornerWidth, setCornerWidth] = useState(44);
  const cityRef = useRef(city);
  cityRef.current = city;
  const loadMap = async () => {
    const asked = cityRef.current;
    // Without an account the map is the public one: the same homes at the same rough points, nothing of anybody's deals.
    const result = accountId ? await request('/api/operations/map/search', { filters: { city: asked } }, undefined, undefined, role) : await request('/api/public/catalog?map=1&limit=60&city=' + encodeURIComponent(asked));
    if (cityRef.current !== asked) return;
    const next = { ...result, city: asked, receivedAt: Date.now() / 1000 };
    setMapData(next);
    rememberMap(scope, { data: next, city: asked });
  };
  // Someone on the way moves on the map: it refreshes every 10 seconds while they do, otherwise every 30.
  usePoll(loadMap, mapData?.journeys?.some((j: Row) => j.longitude != null) ? 10000 : 30000, true);
  // Q-850: an accepted request, a cancelled booking or a taken cleaning changes the pins at once, not at the next
  // 30-second poll: the map is asked again whenever a deal of the account changes its step.
  const dealSteps = [...(data?.bookings || []).map((b: Row) => b.id + ':' + b.status), ...(data?.jobs || []).map((j: Row) => j.id + ':' + j.status)].join(',');
  const seenSteps = useRef(dealSteps);
  useEffect(() => {
    if (seenSteps.current === dealSteps) return;
    seenSteps.current = dealSteps;
    loadMap().catch(() => {});
  }, [dealSteps]);
  const firstCity = useRef(true);
  useEffect(() => {
    if (firstCity.current) {
      firstCity.current = false;
      return;
    }
    setMapData(null);
    loadMap().catch(() => {});
  }, [city]);
  // A remembered answer is for the city it was asked in.
  useEffect(() => {
    if (mapData && mapData.city !== city) setMapData(null);
  }, []);

  const publish: Publish = (next, key, extra = {}) => {
    const stage = stageOf(key);
    setPins(withEchoes(next, echoes.current, stage));
    rememberMap(scope, { stage, pins: pinStates(next) });
    setLines(extra.lines || []);
    setHeat(extra.heat || []);
    setSparks(extra.sparks || []);
    if (key !== shownKey.current) setFocus('');
    shownKey.current = key;
    setFocusKey(key);
  };
  // The chosen pin is kept for the return; so is the view, with the set of pins it was looking at.
  useEffect(() => {
    rememberMap(scope, { selected });
  }, [selected]);
  useEffect(() => {
    const timer = setTimeout(() => {
      echoes.current = null;
    }, ECHO_WINDOW);
    return () => clearTimeout(timer);
  }, []);
  // «На карте»: once the pin is on the map it is chosen and the map flies to it. A pin that does not come within a few
  // seconds (no place on the map yet, or not in this role's map) is said in one line instead.
  useEffect(() => {
    const t = aim.current;
    if (!target) return;
    if (!t) {
      setNotice(tr(NOT_ON_MAP));
      onTargetDone?.();
      return;
    }
    if (t.city && mapCities[t.city] && t.city !== cityRef.current) setCity(t.city);
    const timer = setTimeout(() => {
      if (aim.current !== t) return;
      aim.current = null;
      setNotice(tr(NOT_ON_MAP));
      onTargetDone?.();
    }, 8000);
    return () => clearTimeout(timer);
  }, []);
  const openedAt = useRef(Date.now() / 1000).current;
  useEffect(() => {
    const t = aim.current;
    if (!t) return;
    if (pins.some(p => p.key === t.key)) {
      aim.current = null;
      setSelected(t.key);
      setFocus(t.key);
      onTargetDone?.();
    } else if (mapData && mapData.receivedAt >= openedAt && (!t.city || !mapCities[t.city] || mapData.city === t.city)) {
      // The map has answered after this visit began and the pin is not among its pins.
      aim.current = null;
      setNotice(tr(NOT_ON_MAP));
      onTargetDone?.();
    }
  }, [pins]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  // The mood of the map: what its pins say taken together (map-motion.ts). A pin that turns green plays the joy once.
  const mood = role === 'cleaner' ? 'calm' : mapMood(pins);
  const [joy, setJoy] = useState(0);
  const tones = useRef<Record<string, PinTone>>({});
  useEffect(() => {
    if (moodJoy(tones.current, pins)) setJoy(n => n + 1);
    tones.current = Object.fromEntries(pins.map(p => [p.key, p.tone || 'home']));
  }, [pins]);
  // The pin of the booking or cleaning whose card is open: the map flies to it and lifts it, without choosing it.
  // Its own pin first (the guest's booking, the performer's job), then the pin of its home.
  const spotKey = (spot ? [spot.kind + ':' + spot.id, targetPin(role, spot, data)?.key || ''] : []).find(key => key && pins.some(p => p.key === key)) || '';
  // The map waits for the measured height of the card, so it flies once, to the place that stays in view. A card that
  // leaves no room above it for a pin (it may take up to 92% of the screen) is not flown to: the pin would be under it.
  const spotted = !!spotKey && cover > 0 && height - cover - topInset >= SPOT_ROOM;
  // That card stands in place of this sheet: the sheet steps back, so its edge never shows from behind a shorter card,
  // and the light of the mood moves to the top edge of the card.
  const covered = !!spot && cover > 0;
  const veil = useRef(new Animated.Value(1)).current, cardEdge = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (covered) cardEdge.setValue(cover);
    Animated.timing(veil, { toValue: covered ? 0 : 1, duration: calmRef.current ? 0 : T.motion.base, useNativeDriver: false }).start();
  }, [covered, cover]);
  const common: Common = { chatRooms: inbox, demand, setFloat: setFloatBar, onDropOpen, setFoot: setFootBar, setScanning, setQuiet, accountId, data, mapData, city, publish, selected, setSelected, focus, setFocus, snap, showNow, expand: setSnap, onHead: setHead, onReach: setReach, onAsk, onIntent, onBook, onChanged, onOpenProcess, onOpenPage, onEdit, onChat, onAct, flyMe: () => setMeFly(n => n + 1), notify: setNotice };
  const center = mapCities[city] || validPoint(mapData?.center) || mapCities['Павлодар'];

  // Where the person is (here.ts). The first visit of the map asks the phone (the system prompt appears only if it was
  // never shown); «Где я» asks again and flies to the person. What the phone could not tell is said over the map with
  // a way out: Settings, another try, or (for a guest) the point put on the map by hand. Meanwhile the map shows the city.
  const here = useHere();
  const [meFly, setMeFly] = useState(0);
  const [seeking, setSeeking] = useState(false);
  const [hereTip, setHereTip] = useState<HereNote | null>(null);
  // A finger held on the map (guest only): GuestPanel searches around that point.
  const [held, setHeld] = useState<{ point: MapPoint; n: number } | null>(null);
  useEffect(() => {
    if (isFresh(getHere().fix)) return;
    setSeeking(true);
    void locate({ ask: 'first' }).finally(() => setSeeking(false));
  }, []);
  const findMe = async () => {
    setHereTip(null);
    setSeeking(true);
    try {
      const found = await locate({ ask: 'always' });
      if (found.fix) {
        setMeFly(n => n + 1);
        if (found.status !== 'found') setNotice(tr('Показываем место, где телефон видел вас недавно. Уточняем…'));
      } else setHereTip(hereNote(found.status, city, role === 'guest', Platform.OS));
    } finally {
      setSeeking(false);
    }
  };
  // Back from Settings with access allowed: the tip goes and the map flies to the person.
  useEffect(() => {
    if (here.fix && hereTip) {
      setHereTip(null);
      setMeFly(n => n + 1);
    }
  }, [here.fix]);
  useEffect(() => {
    if (!hereTip) return;
    const timer = setTimeout(() => setHereTip(null), 12000);
    return () => clearTimeout(timer);
  }, [hereTip]);
  // Picking a point starts where the guest is, when that is in the searched city.
  useEffect(() => {
    if (picking && here.fix && nearestCity(here.fix.point) === city) setMeFly(n => n + 1);
  }, [picking]);
  const hereAct = (action: HereAction) => {
    setHereTip(null);
    if (action === 'settings') openLocationSettings();
    else if (action === 'retry') void findMe();
    else {
      setPicking(true);
      setSnap(0);
    }
  };
  // The top plate of the owner and the cleaner (concept 2026-11-26): what the map shows, changed in one tap.
  const clockNow = serverNow(data), plateWidth = Math.min(320, screen.width - 136);
  const ownFlats: Row[] = role === 'owner' ? data.ownProperties || [] : [];
  const placeOf = (p: Row) => (mapData?.properties || []).find((x: Row) => x.id === p.id) || p;
  // A booked object is not shown «Готово к заселению» with a green dot: the request or the booking and its payment are said.
  const flatDot = (p: Row) => { const status = placeOf(p).display_status || p.display_status, tone = status?.tone, mark = status?.code === 'ready' ? placeMark(p.id, data.bookings || [], clockNow) : null; return mark ? (mark.tone === 'booked' ? C.ink : C.warning) : tone === 'ready' || tone === 'good' ? C.success : tone === 'danger' ? C.danger : tone === 'warning' || tone === 'warn' ? C.warning : C.muted; };
  const flatState = (p: Row) => ownerFlatLine(p, placeOf(p), data.bookings || [], clockNow, data.jobs || []);
  const chosenFlat = role === 'owner' && selected.startsWith('property:') ? ownFlats.find(p => 'property:' + p.id === selected) : undefined;
  // Taken from the bookings themselves (own-place.ts), not from the pins' tones: an arrival tomorrow is not a guest.
  // A card of rooms alike counts its rooms (owner audit 2026-12-19, Q-523): «занято 2 из 6», not «0 из 2» for a hotel of six.
  // «Занято» is a guest inside, as for a single place (units.inside from the server), not a stay later today.
  const roomsIn = (p: Row) => Math.max(1, Number(p.units?.total) || 1);
  const living = ownFlats.reduce((n, p) => n + (roomsIn(p) > 1 ? Math.min(roomsIn(p), Number(p.units?.inside) || 0) : takenNow(p.id, data.bookings || [], clockNow) ? 1 : 0), 0), roomsTotal = ownFlats.reduce((n, p) => n + roomsIn(p), 0), ownerLine = ownerDay(data, clockNow).line;
  const workOn = away === null ? (data.profile?.work_status || 'available') !== 'away' : !away;
  const todayLine = role === 'cleaner' ? routeSummary(dayRoute(data.jobs || [], data.user?.id, clockNow).map(r => ({ fee: Number((data.jobs || []).find((j: Row) => j.id === r.id)?.fee) || 0 }))) : '';
  // The profile may have changed in the menu since the last load (its privacy switches): on a version conflict the switch
  // reads the profile again and saves once more; any other failure reloads, so the next tap starts from the server's state.
  async function setWork(on: boolean) {
    const p = data.profile;
    if (!p || switching) return;
    setSwitching(true); setAway(!on); setNotice('');
    const save = (q: Row) => request('/api/profile/edit', { name: q.name, contact: q.contact, city: q.city, districts: q.districts, experience: q.experience, availability: q.availability, avatarId: q.avatar_id || null, workStatus: on ? 'available' : 'away', expectedVersion: q.profile_version || 0 });
    try {
      try { await save(p); } catch (e) {
        if (!(e instanceof ApiError && e.status === 409)) throw e;
        const fresh = (await request('/api/account'))?.profile;
        if (!fresh) throw e;
        await save(fresh);
      }
      await onChanged();
    } catch (e) { setNotice(e instanceof Error ? e.message : tr('Не удалось сохранить.')); await onChanged().catch(() => undefined); } finally { setAway(null); setSwitching(false); }
  }
  // «Что показать на карте»: the chosen object is selected and the map flies to it, as «На карте» does; one in another city
  // loads that city first (the aim effect above selects it when its pin comes), one without a place says so.
  const pickPlace = (id: string) => {
    setPlacesOpen(false);
    const flat = ownFlats.find(p => 'property:' + p.id === id), where = String(flat?.city || '');
    if (!flat) { setSelected(''); setFocus(''); return; }
    if (!pins.some(p => p.key === id) && mapCities[where] && where !== cityRef.current) { aim.current = { key: id, city: where }; setCity(where); return; }
    setSelected(id); setFocus('');
    if (pins.some(p => p.key === id)) setTimeout(() => setFocus(id), 0); else setNotice(tr(NOT_ON_MAP));
  };
  // Q-523 (вернуть 19.12): a card of rooms alike says its rooms in «Все объекты»: «4 номера · свободно 2 · …».
  const roomsLine = (p: Row) => { const n = roomsIn(p); return n > 1 ? n + ' ' + plural(n, 'номер', 'номера', 'номеров') + ' · ' + tr('свободно {n}', { n: Math.max(0, n - Math.min(n, Number(p.units?.inside) || 0)) }) + ' · ' : ''; };
  const pickPlaces: PickPlace[] = ownFlats.map(p => ({ id: 'property:' + p.id, title: p.title, photo: (placeOf(p).photos || p.photos || [])[0], dot: flatDot(p), state: roomsLine(p) + flatState(p), price: ownerPrice(p.details ? p : placeOf(p)).line || undefined }));
  const ownerPlate = role === 'owner' ? { title: chosenFlat ? chosenFlat.title : ownFlats.length === 1 ? ownFlats[0].title : ownFlats.length ? tr('Все объекты') : tr('Объекты'), line: chosenFlat ? flatState(chosenFlat) : !ownFlats.length ? tr('Нет объектов') : (ownFlats.length === 1 ? flatState(ownFlats[0]) : [tr('{a} из {b} заняты', { a: living, b: roomsTotal }), ownerLine === tr('спокойно') ? '' : ownerLine].filter(Boolean).join(' · ')), caret: true, places: pickPlaces, selected: chosenFlat ? 'property:' + chosenFlat.id : '', onPick: pickPlace, chats } : undefined;
  const plate = !account || plateUp ? null : role === 'owner' ? (
    <RolePlate {...account} width={plateWidth} caret={ownFlats.length > 1} expanded={placesOpen}
      title={chosenFlat ? chosenFlat.title : ownFlats.length === 1 ? ownFlats[0].title : ownFlats.length ? tr('Все объекты') : tr('Объекты')}
      line={chosenFlat ? flatState(chosenFlat) : !ownFlats.length ? tr('Нет объектов') : (ownFlats.length === 1 ? flatState(ownFlats[0]) : [tr('{a} из {b} заняты', { a: living, b: roomsTotal }), ownerLine === tr('спокойно') ? '' : ownerLine].filter(Boolean).join(' · '))}
      dot={chosenFlat ? flatDot(chosenFlat) : undefined}
      onPress={() => { if (!ownFlats.length) { onOpenPage('properties'); return; } if (ownFlats.length === 1) { pickPlace('property:' + ownFlats[0].id); return; } setPlacesOpen(true); }} />
  ) : role === 'cleaner' ? (
    <RolePlate {...account} width={plateWidth} dot={workOn ? C.success : C.muted}
      title={workOn ? tr('На линии') : tr('Не на линии')}
      line={workOn ? todayLine || tr('Сегодня заданий нет') : tr('Задания не придут')}
      onPress={() => setSnap(1)}
      toggle={data.profile ? { on: workOn, label: tr('Принимаю предложения'), busy: switching || account.busy, onChange: v => void setWork(v) } : undefined} />
  ) : null;
  // The avatar (or the owner's and the cleaner's plate) in the top left corner; on a computer it heads the panel.
  // On the guest's map the avatar is the first button of the search plate: drawn over the plate's first slot, without a plate of its own.
  // The same plate stays over an open deal too: no older plate in its place (audit 2026-12-02).
  const topOn = (role === 'owner' || role === 'cleaner') && !desk && !!topBar;
  const inPlate = !desk && !!menu && (topOn || (plateUp && !plate));
  const corner = !!plate && !plateUp && !topOn ? <View style={[h.menu, h.plate]}>{plate}</View> : !!menu && <View onLayout={e => setCornerWidth(Math.round(e.nativeEvent.layout.width))} style={inPlate ? h.menuIn : [h.menu, { width: 'auto' }]}>{menu}</View>;
  // The guest's bell and chats stand in the column of the map controls, at the right edge: the top row is the plate's.
  const sideChats = (role === 'guest' || (topOn && role !== 'owner')) && !desk && !!chats;
  const HERE_LABEL: Record<HereAction, string> = { settings: tr('Открыть настройки'), retry: tr('Ещё раз'), pick: tr('Указать на карте') };

  return (
    <View
      ref={host}
      style={h.host}
      onLayout={e => {
        setHeight(Math.round(e.nativeEvent.layout.height));
        host.current?.measureInWindow((_x, y) => setTop(Math.round(y) || 0));
      }}
    >{(map => desk ? <View style={d.map}>{map}</View> : map)(<><LiveMap
        center={center}
        pins={pins}
        selected={selected}
        focus={spotted ? spotKey : focus}
        lines={lines}
        heat={heat}
        sparks={sparks}
        onSelect={setSelected}
        onAct={act => onOpenProcess(act.kind, act.id)}
        visit={spotted}
        bottomInset={desk ? 0 : spotted ? cover : Math.min(sheetHeight, Math.round(height * 0.5))}
        topInset={topInset}
        focusKey={focusKey}
        picking={picking}
        scanning={scanning}
        onCenter={c => {
          mapCenter.current = c;
        }}
        restore={restore}
        me={here.fix}
        locating={seeking}
        onLocate={() => void findMe()}
        areaLabel={role === 'guest' ? tr('К области поиска') : undefined}
        meFly={meFly}
        side={sideChats ? chats : role === 'owner' && !desk ? <Pressable accessibilityRole="switch" accessibilityState={{ checked: demand }} accessibilityLabel={tr('Спрос гостей')} onPress={() => setDemand(v => !v)} style={({ pressed }) => [d.layer, demand && d.layerOn, pressed && { opacity: 0.6 }]}><Image source={menuIcons.chart} style={[d.layerIcon, demand && { tintColor: C.surface }]} /></Pressable> : undefined}
        onLongPress={role === 'guest' ? point => { setHeld({ point, n: Date.now() }); setSnap(1); } : undefined}
        onView={view => rememberMap(scope, shownKey.current ? { view, viewKey: shownKey.current } : { view })}
      />{seeking && !here.fix && !notice && !picking && (
        <View accessibilityLiveRegion="polite" style={w.seek}><Thinking size="sm" /><Text style={w.seekText}>{tr('Ищем вас на карте…')}</Text></View>
      )}{!!hereTip && !picking && (
        <View accessibilityLiveRegion="polite" style={w.tip}><Text style={w.tipText}>{hereTip.text}</Text><View style={w.tipRow}>{hereTip.actions.map(a => (
              <Pressable key={a} accessibilityRole="button" onPress={() => hereAct(a)} style={({ pressed }) => [w.tipButton, pressed && { opacity: 0.6 }]}><Text style={w.tipButtonText}>{HERE_LABEL[a]}</Text></Pressable>
            ))}</View></View>
      )}{!!notice && (
        <Text accessibilityLiveRegion="polite" style={h.mapNotice}>{notice}</Text>
      )}{role === 'guest' && !selected && <PriceTip role={role} cards={data.approvals || []} onChanged={onChanged} onEdit={onEdit} />}</>)}{/* Without an account the round slot widens for the «Войти» word. */}{!desk && !inPlate && corner}{/* The bell and the chats share one pill in the corner. */}{!!chats && !sideChats && <View style={[h.chats, { width: 'auto', flexDirection: 'row' }]}>{chats}</View>}{(topOn || (plateUp && !desk)) && <View pointerEvents="box-none" style={h.floatBar}><PlateInset.Provider value={cornerWidth}>{topOn ? topBar : floatBar}</PlateInset.Provider></View>}{inPlate && corner}{role === 'owner' && <PlacePicker visible={placesOpen} places={pickPlaces} all={ownFlats.length + ' ' + plural(ownFlats.length, 'объект', 'объекта', 'объектов')} selected={chosenFlat ? 'property:' + chosenFlat.id : ''} onClose={() => setPlacesOpen(false)} onPick={pickPlace} />}{!picking && !desk && <MapMood mood={mood} joy={joy} still={calm || quiet} bottom={covered ? cardEdge : sheet} />}<Animated.View style={desk ? [h.sheet, d.panel, { opacity: veil }] : [h.sheet, snap === 2 && !floating && h.sheetSolid, floating && h.sheetFloat, { height: sheet, opacity: veil }]} accessibilityViewIsModal={false}>{desk && corner}{desk && plateUp && <View style={d.floatBar}>{floatBar}</View>}<View {...drag.handle.panHandlers} style={floating || desk ? h.gone : undefined}><Pressable
            accessibilityRole="button"
            accessibilityLabel={snap === 0 ? tr('Развернуть панель') : tr('Свернуть панель')}
            onPress={() => setSnap(snap === 0 ? 1 : 0)}
            style={h.handleArea}
          ><Grip color={mood === 'calm' ? undefined : MOOD_COLOR[mood]} /></Pressable></View><View style={h.grow} {...drag.body.panHandlers}><ScrollView ref={scroll} scrollEnabled={scrollable} onScroll={e => { scrollY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={64} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[h.sheetContent, floating && !desk && h.sheetContentFloat]} showsVerticalScrollIndicator={false}><RevealProvider value={reveal}>{role === 'guest' ? (
              <GuestPanel {...common} route={route} onRouteDone={onRouteDone} held={held} aimed={!!aim.current} picking={picking} setPicking={setPicking} mapCenter={mapCenter} setCity={setCity} />
            ) : role === 'owner' ? (
              <OwnerPanel {...common} setTop={desk ? undefined : setTopBar} plate={desk ? undefined : ownerPlate} />
            ) : (
              <CleanerPanel {...common} setTop={desk ? undefined : setTopBar} plate={desk || !account ? undefined : { on: workOn, busy: switching || account.busy, can: !!data.profile, onSwitch: v => void setWork(v) }} />
            )}</RevealProvider></ScrollView></View>{!!footBar && !floating && <View style={w.foot}>{footBar}</View>}</Animated.View></View>
  );
}

// The site on a computer (src/desk.ts): the panel on the left under the avatar, the map and what floats over it on the right.
const d = StyleSheet.create({
  map: { position: 'absolute', top: 0, right: 0, bottom: 0, left: DESK_PANEL },
  panel: { top: 0, right: 'auto', width: DESK_PANEL, paddingTop: 68, backgroundColor: C.surface, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopWidth: 0, borderRightWidth: 1, borderColor: C.line, shadowOpacity: 0, elevation: 0 },
  floatBar: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  layer: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: T.radius.full },
  layerOn: { backgroundColor: C.ink },
  layerIcon: { width: 20, height: 20, tintColor: C.ink }
});

const w = StyleSheet.create({
  dropHead: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  dropTitle: { fontSize: 17, lineHeight: 22, color: C.ink, fontWeight: '600' },
  dropClose: { position: 'absolute', right: 8, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surfaceAlt },
  dropCloseText: { fontSize: 16, lineHeight: 20, color: C.ink },
  foot: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.surface },
  seek: { position: 'absolute', top: 68, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: T.radius.full, backgroundColor: C.glassStrong, borderWidth: 1, borderColor: C.glassLine, shadowColor: C.ink, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 3 },
  seekText: { fontSize: T.font.label[0], lineHeight: T.font.label[1], color: C.ink, fontWeight: '600' },
  tip: { position: 'absolute', top: 68, left: 16, right: 68, gap: 8, padding: 12, borderRadius: T.radius.lg, backgroundColor: C.glassStrong, borderWidth: 1, borderColor: C.glassLine, shadowColor: C.ink, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 3 },
  tipText: { fontSize: T.font.label[0], lineHeight: T.font.label[1], color: C.ink },
  tipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipButton: { minHeight: T.control.compact, paddingHorizontal: 12, borderRadius: T.radius.full, backgroundColor: C.accentSoft, borderWidth: 1, borderColor: C.accentLine, alignItems: 'center', justifyContent: 'center' },
  tipButtonText: { fontSize: T.font.label[0], lineHeight: T.font.label[1], color: C.accent, fontWeight: '600' }
});
const ol = StyleSheet.create({
 row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
 ring: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
 ringHot: { borderColor: C.danger },
 ringText: { ...fonts.label, color: C.ink, fontWeight: '700' },
 title: { ...fonts.body, color: C.ink, fontWeight: '600' },
 line: { ...fonts.caption, color: C.muted },
 open: { minHeight: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
 openText: { ...fonts.label, color: C.surface, fontWeight: '600' }
});
