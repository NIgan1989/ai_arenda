import {cleaningGap} from '../lib/cleaning-gap';
import {readTicks,saveTicks} from './src/report-ticks';
import {tidyAddress} from '../lib/address-text';
import {dateText,forms,lang,t,t as tr,tParts} from '../lib/i18n';
import React,{Fragment,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Thinking} from './src/Thinking';
import {cancelVoice} from './src/useVoice';
import {SwipeConfirm} from './src/SwipeConfirm';
import {ConfirmSheet,type ConfirmAsk} from './src/ConfirmSheet';
import {PopRow,PopSheet,SheetPane} from './src/PopSheet';
import {LegalAccept,type LegalState} from './src/LegalAccept';
import {JobPhotos,JobPhotoPair,JobRating,DamageClaim,photoPlaces} from './src/JobPhotos';
import {groupRecords,recordGroupLabels,recordGroup} from '../lib/record-groups';
import {isLiveApplication,canReapply} from '../lib/application-status';
import {busyWith,clashLastRows,heldBy} from '../lib/job-steps';
import {receiptMemo,guestMemo} from '../lib/payout-words';
import {bookingTab,bookingTabs,ownerRequestTab,ownerRequestTabs} from '../lib/booking-filters';
import {historyOf,pruneHistory,splitAt} from '../lib/conversation-history';
import {OverviewBoard,HistoryFold} from './src/OverviewBoard';
import {ownerJobTab,ownerJobTabs,cleanerJobTab,cleanerJobTabs,tabCounts,firstTab} from '../lib/job-filters';
import {ListTabs} from './src/ListTabs';
import {remindText} from './src/CleanerEarnings';
import {useFonts} from 'expo-font';
import {BrandEmpty,BrandMoment,celebrate} from './src/BrandMoments';
import {recordSpan} from '../lib/record-span';
import {checkinOpen} from '../lib/checkin-window';
import {CheckinGuarantee,OwnerGuarantee,guaranteeChoices} from './src/CheckinGuarantee';
import {bedsLine,isAuto,isHourlyVenue,kindCategory,kindLabel} from '../lib/listings';
import {servicesOf} from '../lib/venue-services';
import {lateOpen,lateNote,lateLabel,noShowOpensAt,NO_SHOW_AFTER} from '../lib/late-arrival';
// How often the background refresh of the app also brings the catalogue of places (see load).
const CATALOG_EVERY=5*60*1000;
// The stay as «Задерживаюсь на час» reads it (lib/late-arrival.ts).
const lateStay=(b:Record<string,any>)=>({start:b.start,end:b.end,arrival_eta:b.terms?.arrival_eta,late_count:b.terms?.late_count});
import { Animated,AppState,BackHandler,Image,KeyboardAvoidingView,Linking,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View } from 'react-native';
import { SafeAreaProvider,SafeAreaView } from 'react-native-safe-area-context';
import {NativeChats,type NativeChatInitial} from './src/NativeChats';
import {IssueForm,KeepDepositForm} from './src/CardForms';
import {StayRequest,CleaningRequest,HomeCleaningOrder} from './src/StayRequest';
import {KeyboardBar,RevealProvider,useKeyboardReveal} from './src/Keyboard';
import {AnswerSuggest} from './src/AddressSuggest';
import {HOME_TYPE,HOME_DAMAGE_WINDOW,homeCancel,homeCancelLine,homeChecklist,homeOrderOf} from '../lib/home-cleaning';
import {REPORT_ITEMS,REPORT_ROOMS,ROOM_ITEMS,VENUE_ITEMS,ownerList} from '../lib/cleaning-report';
import {targetPin,type MapTarget} from './src/map-memory';
import {DealCard,DealFootContext,RecordFacts} from './src/RecordCard';
import {bookingThread,cleaningThread,cleanerThreads,guestThreads,jobThread,ownerThreads,threadClock} from '../lib/process-threads';
import {guestLine} from '../lib/guest-line';
import {missedStay,payDue,guestMoneyWaits,stayEnd} from '../lib/guest-trips';
import {canRate,rateClosed} from '../lib/review-window';
import {prepayLabel,prepayOf} from '../lib/prepay';
import {PayTo,Receipts} from './src/PayoutDetails';
import {isHome,wordsOf} from '../lib/stay-words';
import {useProcessLinks} from './src/use-process-links';
import {registerPush,setupNotifications,usePushTaps} from './src/NativePush';
import {resolveProcessLink} from './src/deep-links';
import { PasskeyOfferHost,offerPasskey,passkeyError,passkeyWords,signInWithPasskey } from './src/PasskeyOffer';
import {RoleIntroHost,setIntroCovered,useFirstIntro} from './src/RoleIntro';
import {PaidStartHost,paidStartNotice,usePaidStart} from './src/PaidStart';
import { passkeyAvailable,readPasskeyNote } from './src/passkey';
import { API_URL,ApiError,StaleSessionError,getSessionGeneration,isOffline,onLegalRequired,onServerReach,request,restoreLastRole,restoreSession,saveLastRole,saveSession,setWorkspaceRole } from './src/api';
import { baseQuestions,cleanerQuestions,date,dateSpan,empty,labels,money,parseDate,propertyQuestions,uid,type Flow,type Message,type Question,type Role,type Row } from './src/model';
import { C,s,type } from './src/styles';
import { T } from './src/tokens';
import {ActivityClockProvider,ActivityTimer} from './src/ActivityTimer';
import {ApprovalCard} from './src/ApprovalCard';
import {StayCheck} from './src/StayCheck';
import type {Approval} from '../lib/approvals';
import {PropertyControl,upcomingStays,readinessLabels} from './src/PropertyControl';
import {BookingChanges} from './src/BookingChanges';
import {StayReview} from './src/StayReview';
import {GuestRateRow,PastFold} from './src/GuestBookingRows';
import {StayHandover,CheckinPhotos,StayEvidence,handoverLine} from './src/StayHandover';
import {handoverState} from '../lib/stay-handover-text';
import {MapChatsButton,MapNoticesButton,SignInButton} from './src/WorkspaceNavigation';
import {sheetName} from '../lib/sheet-title';
import {OwnProperties} from './src/OwnProperties';
import {PropertyListing,PlaceBar} from './src/PropertyListing';
// The line above a place opened from the map, in the words of its kind.
// The head of a place's own page: what it is, as the guest calls it.
const placeName=(type?:string)=>type==='banya'?tr('Баня'):type==='sauna'?tr('Сауна'):type==='banquet'?tr('Зал'):type==='cafe'?tr('Кафе'):kindCategory(type)!=='stay'?kindLabel(type):tr('Жильё');
const placeSaid=(type?:string)=>type==='banya'?tr('Баня, выбранная на карте.'):type==='sauna'?tr('Сауна, выбранная на карте.'):type==='banquet'?tr('Зал, выбранный на карте.'):type==='cafe'?tr('Кафе, выбранное на карте.'):kindCategory(type)!=='stay'?tr('{v}: место, выбранное на карте.',{v:kindLabel(type)}):tr('Жильё, выбранное на карте.');
import {PropertyEdit} from './src/PropertyEdit';
import {PropertyQuick} from './src/PropertyQuick';
import {AddressField} from './src/AddressSuggest';
import {CleanerCard} from './src/ProfileEditor';
import {AccountControl} from './src/AccountControl';
import {NoticeToast} from './src/Notices';
import {freshEvents,noticeOpen,noticeRoom,reviewFlat,roleEvents} from '../lib/notice-feed';
import {missedOnOpen} from './src/missed-outcome';
import {RentalCalendar} from './src/RentalCalendar';
import {RoleEntry,roleNames,rolePages,intentRole} from './src/RoleEntry';
import {MapAccountButton,RolePlate,RoleSheet,hideRolePlate,showRolePlate} from './src/RoleSwitch';
import {useFavorites} from './src/Favorites';
import {parseStayLink,shareStay} from './src/ShareStay';
import {readInviteLink} from '../lib/invite-text';
import {FavoriteList} from './src/FavoriteList';
import {MapHome,rebookSearch,searchedStay,type MapStay} from './src/MapHome';
import {useDesk} from './src/desk';
import {stayISO,occasionTitle} from './src/ai-request';
import {banquetWhen} from '../lib/map-search-request';
import {OfflineNotice} from './src/OfflineNotice';
import {CallCenter} from './src/Calls';
import {EntrySplash,EntryStatusBar} from './src/EntrySplash';
import {LoadingBar} from './src/LoadingBar';
import {ApplicantPick,CleanerNextBox,WorkerRow,applicantStyles} from './src/ApplicantPick';
import {JobPlace} from './src/JobPlace';
import {OwnerResponses} from './src/OwnerResponses';
import {autopilotPick,ownerResponses} from '../lib/now-card';
import {OverdueHelp} from './src/OverdueHelp';
import {isUnclaimed} from '../lib/overdue-text';
import {CheckinGuide} from './src/CheckinGuide';
import {StayPath} from './src/StayPath';
import {stayQuestions} from '../lib/stay-path';
import {JobProblem} from './src/JobProblem';
import {menuIcons,RowIcon} from './src/AccountRows';
import {PageTransition} from './src/PageTransition';
import {background,entryReady,markGesture} from './src/loading';
import {getHere,startHere} from './src/here';
import {startLang,useLang} from './src/lang';
import {nearestCity} from './src/here-rules';
import {refundLeft,FREE_DAILY,FREE_HOURLY} from '../lib/cancellation';
import {Photo,preferPublicMedia} from './src/ListingMedia';
import {guestIssues,issueText} from '../lib/guest-issues';
// «Нужна уборка у меня дома» в поле ИИ на карте сразу открывает заказ уборки дома, а не общий ответ (Q-157).
const HOME_ASK=/уборк\S* (?:на дом|дома|у меня дома|в мо\S+ (?:квартир|дом))|убрать(?:ся)? (?:у меня|дома|дом)|уборк\S* (?:у меня|своего|моего) (?:дом|жиль)/i;

// What cancelling costs, in the words of the confirmation: the server counts it by the guest offer (lib/cancellation.ts).
// A transfer the guest reported («Я оплатил») and the owner has not checked yet is money too: it is never «Оплаты не было»
// (guest audit 2026-12-04, 1). The words are those the server sends after the cancel (lib/service.ts, reviewGuest).
// A cleaning that makes the home ready for this guest: one not after them. The cleaning after this same guest (the next
// morning) left «Жильё готово» hidden, and a paid guest at the door could not be let in (owner audit 2026-12-04, 1).
// The latest answer of the other side appended to an issue (lib/service.ts issueWrite «Ответ второй стороны (…):»).
const otherAnswer=(issue:Row)=>String(issue.description||'').split('\n').filter(l=>l.startsWith('Ответ второй стороны (')).pop()?.replace(/^Ответ второй стороны \([^)]*\):\s*/,'')||'';/* Codex PR #443: the owner's answer to the cleaner's report counts too. */
// Q-845: what the owner owes a guest whose paid booking the owner cancelled: the payment and a deposit received.
const ownedBack=(b:Row)=>(Number(b.terms?.paid_amount)||0)+(b.terms?.deposit_status==='owner_verified'?Number(b.terms?.deposit)||0:0);
// Q-970: with the guest already at the door (`doorAt` = now), a cleaning nobody took whose time has come does not hide
// «Жильё готово»: the owner who cleaned closes it in one swipe (lib/service.ts closes it as «Убрали сами», Q-931).
function cleaningBefore(jobs:Row[]|undefined,b:Row,doorAt=0){
 return (jobs||[]).some((j:Row)=>j.property_id===b.property_id&&j.booking_id!==b.id&&Number(j.start)<Number(b.start)&&['open','assigned','in_progress','submitted'].includes(j.status)&&!(doorAt>0&&j.status==='open'&&!j.assigned_to&&Number(j.start)<=doorAt));
}
function cancelLine(c:Row|null|undefined,owner:boolean,terms:Row|null|undefined){
 const paid=Number(terms?.paid_amount)||0,told=(terms?.payment_reported_at?Number(terms.payment_reported_amount)||0:0)+(terms?.deposit_reported_at?Number(terms.deposit_reported_amount)||0:0);
 const review=told?(owner?tr('Гость сообщил о переводе {sum}. Проверьте банк: если деньги пришли, верните их гостю по правилам отмены',{sum:money(told)}):tr('Вы сообщили о переводе {sum}. Владелец проверит поступление и вернёт деньги по правилам отмены. Переводить заново не нужно',{sum:money(told)})):'';
 // The deposit is spoken of only once the owner has it: an unpaid one has nothing to return (guest audit 2026-12-04).
 const held=c?.deposit&&terms?.deposit_status==='owner_verified'?Number(c.deposit):0;
 if(!c||(!paid&&!held))return review||tr('Оплаты не было, возвращать нечего');
 if(!paid)return tr('Депозит {sum} возвращается полностью',{sum:money(held)})+(review?'. '+review:'');
 const deposit=held?'. '+tr('Депозит {sum} возвращается полностью',{sum:money(held)}):'',kept=money(c.withheld),back=money(c.refund),more=review?'. '+review:'';
 if(c.withheld)return (owner?(c.refund?tr('У вас остаётся {kept}, гостю нужно вернуть {back}',{kept,back}):tr('У вас остаётся {kept}',{kept})):c.refund?tr('Бесплатная отмена уже закончилась: владельцу остаётся {kept}, вам вернут {back}',{kept,back}):tr('Бесплатная отмена уже закончилась: владельцу остаётся {kept}',{kept}))+deposit+more;
 return (owner?tr('Гостю нужно вернуть всю оплату: {back}',{back}):tr('Вам вернут всю оплату: {back}',{back}))+deposit+more;
}

function Button({title,onPress,secondary=false,disabled=false,dark=false}:{title:string;onPress:()=>void;secondary?:boolean;disabled?:boolean;dark?:boolean}){
  const [focused,setFocused]=useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} onFocus={(e:any)=>{if(Platform.OS!=='web'||e?.target?.matches?.(':focus-visible'))setFocused(true);}} onBlur={()=>setFocused(false)} style={({pressed})=>[s.button,secondary&&s.secondary,dark&&{backgroundColor:C.ink,borderColor:C.ink},focused&&s.focusRing,(disabled||pressed)&&s.disabled]}><Text style={[s.buttonText,secondary&&s.secondaryText]}>{title}</Text></Pressable>;
}
// The free cancellation of a stay as the guest offer says it (lib/cancellation.ts): a request is free until the owner
// confirms it; a confirmed stay is free until a day before (two hours before an hourly one), a hall always.
export function freeCancelLine(quote:Row,mode:string,now=Math.floor(Date.now()/1000)){
  if(['banquet','cafe'].includes(quote?.kind))return tr('Отмена бесплатно: вся оплата возвращается');
  const until=Number(quote?.start)-(mode==='hourly'?FREE_HOURLY:FREE_DAILY);
  // What a later cancellation costs is said before the swipe, not first in the cancel sheet (guest audit 2026-12-04, 5).
  return (until>now?tr('Отмена бесплатно до {v}',{v:date(until)}):tr('Отмена бесплатно, пока владелец не подтвердил'))+'. '+tr('Позже владелец оставит себе до 30% стоимости');
}
// A questionnaire saved by an older version (dates, a change, a profile typed in the chat) is not opened again: it used
// to open «Сводка» on start with its questions, and «Стоп» left that sheet and the chat under it (2026-11-27). Everything
// is filled in on its own form now, so the app always starts on the map.
const keptFlow=(_flow:Flow|null|undefined):Flow|null=>null;
function BookingReview({flow,photo,busy,done,result,onConfirm,onEdit}:{flow:Flow;photo?:string;busy:boolean;done?:boolean;result?:string;onConfirm:(quote:Row)=>void;onEdit:()=>void}){
  const [quote,setQuote]=useState<Row|null>(null),[error,setError]=useState(''),[checking,setChecking]=useState(false),[attempt,setAttempt]=useState(0);
  const [more,setMore]=useState(false),[how,setHow]=useState(false);
  // D-081 (2026-12-29, agreed): the total and the swipe are pinned under the sheet (Turo), not below the fold.
  // Q-368: the guest already holds these dates elsewhere (quote.held): say so before the swipe and give no swipe.
  const held=quote?.held?String(quote.held.title||''):'';
  const footing=useContext(DealFootContext),pinFoot=footing?.set,ready=!!quote&&!error&&!checking&&!done&&!held;
  useEffect(()=>{
    if(!pinFoot)return;
    if(!ready){pinFoot('booking-review',null);return;}
    const q=quote!,a=!!q.policy?.auto_confirm&&!q.unready,hallKind=['banquet','cafe'].includes(q.kind),bathKind=hallKind||isHourlyVenue(q.kind);
    pinFoot('booking-review',<View style={rv.foot}><View style={rv.footTop}><Text style={rv.footSum}>{money(q.amount)}</Text><Text numberOfLines={1} style={rv.footNote}>{hallKind||bathKind?tr('Итого'):tr('итого за жильё')}{' · '}{a?tr('обычно подтверждается сразу'):tr('сейчас платить не нужно')}</Text></View>
      <SwipeConfirm label={a?tr('Проведите: забронировать за {v}',{v:money(q.amount)}):tr('Проведите: отправить заявку')} disabled={busy} onConfirm={()=>onConfirm(q)}/>
      <Text style={rv.agree}>{tr('Проводя, вы соглашаетесь с датами, ценой, депозитом и правилами.')}</Text></View>);
  },[pinFoot,ready,quote,busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>()=>pinFoot?.('booking-review',null),[pinFoot]);
  useEffect(()=>{let active=true;if(done)return;setChecking(true);setError('');request('/api/quote',{...flow.answers,...flow.extra}).then(value=>{if(active)setQuote(value);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setChecking(false);});return()=>{active=false;};},[flow,attempt,done]);
  if(done)return result===tr('Изменено')||result==='Изменено'?null:<View style={s.card}><Text style={s.badge}>{result||tr('Сохранено')}</Text><Text style={s.meta}>{tr('Заявка и её статус доступны в «Мои брони».')}</Text></View>;
  // The final action confirms the dates, price, deposit and house rules shown in the review.
  // A home that confirms by itself still leaves a risky request to its owner (lib/service.ts risk.held), so «сразу» is not promised.
  const guests=Number(quote?.guests)||1,auto=!!quote?.policy?.auto_confirm&&!quote?.unready,deposit=Number(quote?.policy?.deposit)||0;
  const hall=['banquet','cafe'].includes(quote?.kind),bath=hall||isHourlyVenue(quote?.kind),extra=Number(quote?.extraGuests)||0;
  // A banquet hall: the slot of the day, what it is for, the price per guest and the least order.
  const perGuest=Number(quote?.policy?.extra_guest_price)||0,least=Number(quote?.policy?.included_guests)||0,occasion=hall?occasionTitle(String(flow.answers.occasion||'')):'';
  const guestsText=guests+' '+forms(guests,'гость','гостя','гостей'),depositSum=money(deposit),minutes=quote?.cleaningMinutes;
  // The place comes first with its photo, as on the big rental apps: the guest sees what is being booked.
  // As in the concept (Mobbin: Airbnb, Booking): the place with its photo, then one row for each thing the guest checks,
  // each with its own button, the free cancellation as a green line and the send by a swipe.
  const unit=tr('Итого');
  const when=quote?(hall?[occasion&&flow.answers.occasion!=='other'?occasion:'',banquetWhen(new Date((Number(quote.start)+18000)*1000).toISOString().slice(0,16))].filter(Boolean).join(' · '):date(quote.start)+' → '+date(quote.end)):'';
  const cancelParts=quote?freeCancelLine(quote,String(flow.answers.billingMode||'')).split('. '):[];
  const rated=Number(quote?.rating?.count)>0?'★ '+Number(quote!.rating.average).toFixed(1).replace('.',',')+' ('+quote!.rating.count+')':'';
  return <View style={[s.card,rv.card]}><View style={rv.head}>{!!photo&&<View style={rv.thumb}><Photo id={photo} alt={tr('{title}, фото',{title:String(quote?.title||'')})} fill/></View>}<View style={rv.title}><Text accessibilityRole="header" numberOfLines={2} style={rv.name}>{quote?.title||tr('Условия бронирования')}</Text>{/* D-100 (2027-01-02, agreed): the guests are their own row below, not repeated under the title. */}{!!quote&&!!rated&&<Text numberOfLines={1} style={rv.sub}>{rated}</Text>}</View></View>
    {checking&&<View style={s.progressRow}><Thinking size="sm"/><Text style={s.meta}>{tr('Проверяем стоимость и свободный интервал…')}</Text></View>}
    {!!error&&<><Text accessibilityRole="alert" style={s.error}>{error}</Text><Button title={tr('Проверить ещё раз')} secondary disabled={busy||checking} onPress={()=>setAttempt(v=>v+1)}/></>}
    {quote&&!error&&!checking&&<>
      {/* D-041 (2026-12-23, agreed): the cancellation terms first, in a frame; then «Ваша бронь» (dates, guests with
          «Изменить»), «Расчёт» (price × units, the total, the deposit apart) and «Оплата и ключи», «Правила дома» as rows. */}
      {!!held&&<Text accessibilityRole="alert" style={s.error}>{tr('На эти даты у вас уже есть бронь «{v}». Чтобы взять другое, сначала отмените её в «Мои брони».',{v:held})}</Text>}
      {/* Q-905 (D-081): with the total pinned below, no «Ваша бронь» header and no repeated total or «платить не нужно» here. */}
      {!pinFoot&&<Text accessibilityRole="header" style={rv.section}>{tr('Ваша бронь')}</Text>}
      {/* D-100: dates as one full-width row with «Изменить» (Rover, DoorDash), not a frame of two wrapped columns. */}<View style={rv.row}>{!hall&&recordSpan(quote.start).split(', ')[0]!==recordSpan(quote.end).split(', ')[0]?<View style={rv.grow}><Text style={rv.key}>{tr('Даты')}</Text><Text style={rv.value}>{recordSpan(quote.start,quote.end).replace(' – ',' → ')+' · '+quote.periods+' '+tr(quote.unitLabel==='начатые сутки (24 часа)'?'сутки':String(quote.unitLabel||''))}</Text></View>:<View style={rv.grow}><Text style={rv.key}>{hall?tr('Дата'):tr('Даты')}</Text><Text style={rv.value}>{hall?when:recordSpan(quote.start,quote.end)+(quote.unitLabel==='начатый час'?' · '+tr('{n} ч',{n:quote.periods}):'')}</Text></View>}<Pressable accessibilityRole="button" accessibilityLabel={tr('Изменить даты')+': '+when} disabled={busy} onPress={onEdit} style={({pressed})=>[rv.link,pressed&&rv.pressed]}><Text style={rv.linkText}>{tr('Изменить')}</Text></Pressable></View>
      <View style={rv.row}><View style={rv.grow}><Text style={rv.key}>{tr('Гости')}</Text><Text style={rv.value}>{guestsText}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={tr('Изменить гостей')} disabled={busy} onPress={onEdit} style={({pressed})=>[rv.link,pressed&&rv.pressed]}><Text style={rv.linkText}>{tr('Изменить')}</Text></Pressable></View>
      <Text accessibilityRole="header" style={rv.section}>{tr('Расчёт')}</Text>
      {!hall&&<View style={rv.row}><Text style={[rv.line,rv.grow]}>{quote.unitLabel==='начатый час'?(bath&&Number(quote.guestSurcharge)>0?tr('{n} ч × {rate}',{n:quote.periods,rate:money(Number(quote.price)-Number(quote.guestSurcharge))})+' + '+tr('{v} за гостей',{v:money(Number(quote.guestSurcharge)*Number(quote.periods))}):money(quote.price)+' × '+tr('{n} ч',{n:quote.periods})):money(quote.price)+' × '+quote.periods+' · '+tr(quote.unitLabel==='начатые сутки (24 часа)'?'сутки':quote.unitLabel)}</Text><Text style={rv.sum}>{money(Number(quote.price)*Number(quote.periods))}</Text></View>}
      {Number(quote.beds)>1&&<Text style={rv.note}>{bedsLine(quote.kind,Number(quote.beds),money(Math.round(Number(quote.amount)/Number(quote.beds))))}</Text>}
      {!!quote.repeat&&<Text style={rv.note}>{tr('Скидка постоянного гостя −{n}%',{n:quote.repeat.percent})}{' · '+tr('без неё {price}',{price:money(quote.repeat.regular*Number(quote.periods))})}</Text>}
      {hall&&perGuest>0&&<Text style={s.meta}>{tr('{price} за гостя × {n}.',{price:money(perGuest),n:Math.max(guests,least)})}{guests<least?' '+tr('Наименьший заказ зала: {least} гостей.',{least}):''}{' '}{tr('При отмене вся оплата возвращается: заведение может заявить только расходы на ваш заказ, подтверждённые документами.')}</Text>}
      {bath&&!hall&&extra>0&&<Text style={s.meta}>{/* Q-194: the surcharge is already inside the sum above, said so it is not read as one more. */tr('В цену входят {included} гостя · за ещё {extra}: {sum}, уже в сумме.',{included:guests-extra,extra,sum:money(Number(quote.guestSurcharge)*Number(quote.periods))})}</Text>}
      {(!pinFoot||hall)&&<View style={rv.row}><Text style={[rv.total,rv.grow]}>{hall?tr('Итого'):bath?tr('Итого'):tr('Итого за жильё')}</Text><Text style={rv.total}>{money(quote.amount)}</Text></View>}
      {deposit>0&&<View style={rv.row}><Text style={[rv.line,rv.grow]}>{hall?tr('Депозит · вернётся после мероприятия'):bath?tr('Депозит · вернётся после ухода'):tr('Депозит · вернётся после выезда')}</Text><Text style={rv.sum}>{depositSum}</Text></View>}
      {/* D-100: the cancellation terms as a row with a shield under the calculation, not a frame on top. */}
      <View style={rv.row}><RowIcon icon="shield"/><View style={rv.grow}><Text style={rv.cancelTitle}>{cancelParts[0]}</Text>{!!cancelParts[1]&&<Text style={rv.note}>{cancelParts[1]}</Text>}</View></View>
      {!pinFoot&&<View style={rv.calm}><Text style={rv.calmText}>{auto?tr('Обычно бронь подтверждается сразу, иначе владелец ответит за 15 минут.'):tr('Сейчас платить не нужно. Владелец ответит за 15 минут.')}</Text></View>}
      {/* 2026-12-01: how to pay and what comes next, before the guest sends (the tester asked about a card and «реквизиты»). */}
      {!hall&&!bath&&<><Pressable accessibilityRole="button" accessibilityLabel={tr('Оплата и ключи')} accessibilityState={{expanded:how}} disabled={busy} onPress={()=>setHow(v=>!v)} style={({pressed})=>[rv.row,pressed&&rv.pressed]}><View style={rv.grow}><Text style={rv.value}>{tr('Оплата и ключи')}</Text><Text style={rv.note}>{tr('Перевод владельцу в Kaspi, карта не нужна')}</Text></View><Text style={rv.chev}>{how?'⌃':'›'}</Text></Pressable>
      {how&&<View style={rv.more}>{stayQuestions({policy:quote.policy||{},details:{}}).filter((_,i)=>i!==0&&i!==4).map(item=><View key={item.q} style={{gap:2}}><Text style={[s.meta,{color:C.ink,fontWeight:'600'}]}>{item.q}</Text><Text style={s.meta}>{item.a}</Text></View>)}</View>}</>}
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Правила дома')} accessibilityState={{expanded:more}} disabled={busy} onPress={()=>setMore(v=>!v)} style={({pressed})=>[rv.row,pressed&&rv.pressed]}><View style={rv.grow}><Text style={rv.value}>{tr('Правила дома')}</Text>{!!quote.policy?.house_rules&&<Text numberOfLines={1} style={rv.note}>{String(quote.policy.house_rules)}</Text>}</View><Text style={rv.chev}>{more?'⌃':'›'}</Text></Pressable>
      {more&&<View style={rv.more}>{!hall&&<Text style={s.meta}>{bath?tr('После вас {minutes} мин. на уборку.',{minutes}):tr('После выезда {minutes} мин. на подготовку жилья.',{minutes})}</Text>}{!!quote.policy.house_rules&&<Text style={s.meta}>{quote.policy.house_rules}</Text>}</View>}
      {/* One gesture sends the request, as every main confirmation of the app («Проведите»). */}
      {!pinFoot&&!held&&<><SwipeConfirm label={auto?tr('Проведите: забронировать за {v}',{v:money(quote.amount)}):tr('Проведите: отправить заявку')} disabled={busy} onConfirm={()=>onConfirm(quote)}/>
      <Text style={rv.agree}>{hall?tr('Проводя кнопку, вы соглашаетесь с датой, ценой на гостя, депозитом и правилами зала.'):bath?tr('Проводя кнопку, вы соглашаетесь с датами, тарифом, депозитом и правилами объекта.'):tr('Проводя кнопку, вы соглашаетесь с датами, тарифом, депозитом и правилами жилья.')}</Text></>}
    </>}
    {(!quote||!!error)&&!checking&&<View style={s.buttonRow}><Button title={tr('Изменить')} secondary disabled={busy} onPress={onEdit}/></View>}
  </View>;
}
const rv=StyleSheet.create({
  card:{gap:0,borderWidth:0,paddingHorizontal:0,backgroundColor:'transparent',shadowOpacity:0,elevation:0},
  foot:{gap:8},footTop:{flexDirection:'row',alignItems:'baseline',gap:8},footSum:{...type.subtitle,color:C.ink,fontWeight:'700'},footNote:{flex:1,minWidth:0,...type.caption,color:C.muted},
  span:{flex:1,minWidth:0,flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:T.radius.md},dateCol:{flex:1,minWidth:0,paddingVertical:8,paddingHorizontal:8,gap:2},dateRight:{borderLeftWidth:1,borderLeftColor:C.line},
  head:{flexDirection:'row',alignItems:'center',gap:12,paddingBottom:12},title:{flex:1,minWidth:0,gap:2},
  name:{...type.subtitle,color:C.ink,fontWeight:'600'},sub:{...type.caption,color:C.muted},
  thumb:{width:64,height:64,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
  row:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:12,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
  grow:{flex:1,minWidth:0,gap:2},
  key:{...type.caption,color:C.muted},value:{...type.body,color:C.ink,fontWeight:'600'},note:{...type.caption,color:C.muted},
  small:{minHeight:36,paddingHorizontal:12,borderRadius:T.radius.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
  smallText:{...type.label,color:C.ink,fontWeight:'600'},pressed:{opacity:.6},
  more:{gap:4,paddingBottom:12},
  free:{...type.label,marginTop:4,color:C.ink,fontWeight:'600'},
  calm:{marginTop:2,marginBottom:12},calmText:{...type.caption,color:C.muted},
  dates:{flexDirection:'row',marginVertical:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:T.radius.lg},half:{flex:1,minWidth:0,gap:2,paddingVertical:8,paddingHorizontal:12},halfLine:{borderLeftWidth:1,borderLeftColor:C.lineStrong},
  agree:{...type.caption,color:C.muted,marginTop:8},
  cancel:{flexDirection:'row',gap:12,alignItems:'flex-start',padding:12,marginBottom:12,borderWidth:1,borderColor:C.lineStrong,borderRadius:T.radius.lg},
  cancelMark:{...type.body,color:C.success,fontWeight:'700'},cancelTitle:{...type.body,color:C.ink,fontWeight:'600'},
  section:{...type.caption,color:C.muted,fontWeight:'600',textTransform:'uppercase',letterSpacing:0.4,marginTop:12,marginBottom:4},
  link:{minHeight:44,justifyContent:'center',paddingHorizontal:4},linkText:{...type.label,color:C.ink,fontWeight:'600',textDecorationLine:'underline'},
  line:{...type.body,color:C.ink},sum:{...type.body,color:C.muted},total:{...type.body,color:C.ink,fontWeight:'700'},
  chev:{...type.title,color:C.muted}
});
// «+7 701 ••• 45 67»: the number the password goes with, as the concept shows where the code was sent.
// Ten digits typed without the country code are a Kazakh number: «+7 701 ••• 12 08» (tester 2026-12-07, Q-038).
// Q-111: «я выехал» more than 3 hours before the end closes the stay early; the guest hears that the rest is not returned.
// Q-912: the early leave asks one short question; the long «кто подтвердит» tail no longer gets cut on a phone.
// Q-629: the cleaner of a bath or a hall reads «Как пройти», not «Как попасть в жильё».
function jobAtVenue(j:Row){try{return kindCategory(String(JSON.parse(String(j.property_details||'{}')).type||''))!=='stay';}catch{return false;}}
function earlyTitle(b:Row){return isHome(b)?tr('Выехать раньше срока?'):tr('Уйти раньше срока?');}
function earlyLeave(left:number){const h=Math.round(left/3600);return h>=24?tr('Раньше срока на {n} сут.: деньги за остаток не возвращаются.',{n:Math.round(h/24)}):tr('Раньше срока на {n} ч: деньги за остаток не возвращаются.',{n:h});}
function maskedPhone(d:string){return d.length<10?d:'+'+(d.length===10||(d.length===11&&d[0]==='8')?'7':d.slice(0,d.length-10))+' '+d.slice(-10,-7)+' ••• '+d.slice(-4,-2)+' '+d.slice(-2);}
const au=StyleSheet.create({
  box:{gap:12,marginTop:8},
  ask:{...type.subtitle,color:C.ink,fontWeight:'600'},
  sent:{...type.label,color:C.muted},
  phoneRow:{flexDirection:'row',alignItems:'stretch',minHeight:56,borderRadius:T.radius.lg,borderWidth:1.5,borderColor:C.ink,backgroundColor:C.surface,overflow:'hidden'},
  code:{...type.body,color:C.ink,fontWeight:'600',paddingHorizontal:12,textAlignVertical:'center',alignSelf:'center'},
  phone:{flex:1,minWidth:0,borderLeftWidth:1,borderLeftColor:C.line,paddingHorizontal:12,...type.subtitle,color:C.ink,fontVariant:['tabular-nums']},
  or:{flexDirection:'row',alignItems:'center',gap:12},orLine:{flex:1,height:1,backgroundColor:C.line},orText:{...type.caption,color:C.muted},
  big:{minHeight:64,paddingHorizontal:16,borderRadius:T.radius.lg,borderWidth:2,borderColor:C.accentLine,backgroundColor:C.surface,...type.title,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums'],letterSpacing:.5},
  link:{minHeight:T.control.touch,alignItems:'center',justifyContent:'center'},
  linkText:{...type.label,color:C.accent,fontWeight:'600'},
  key:{flexDirection:'row',gap:8,minHeight:56,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},
  keyIcon:{width:20,height:20,tintColor:C.ink},
  keyText:{...type.body,color:C.ink,fontWeight:'600'},
});
// The phone's own passkey sheet opens by itself once a launch, when this phone already signed in with it.
let passkeyAsked=false;
// The number typed on «Вход по номеру» goes on to «Регистрация» (Q-061): the form above may be drawn anew when the
// title changes, so the number lives outside it until the app closes.
let typedPhone='';
// The number field of the sign-in shows the ten digits after «+7» (board D-034): a pasted «8 700…» or «+7 700…» loses its prefix.
const localDigits=(v:string)=>{let d=String(v||'').replace(/\D/g,'');if(d.length>10&&(d[0]==='7'||d[0]==='8'))d=d.slice(1);return d.slice(0,10);};
const localPhone=(v:string)=>{const d=localDigits(v);return [d.slice(0,3),d.slice(3,6),d.slice(6,8),d.slice(8,10)].filter(Boolean).join(' ');};
function Auth({onSubmit,busy,titled=true,onMode}:{titled?:boolean;onMode?:(mode:string)=>void;onSubmit:(mode:string,phone:string,password:string,name?:string,city?:string,recovery?:string)=>Promise<void>;busy:boolean}){
  const [mode,setMode]=useState('login'),[phone,setPhoneState]=useState(()=>typedPhone),setPhone=(v:string)=>{typedPhone=v;setPhoneState(v);},[password,setPassword]=useState(''),[name,setName]=useState(''),[city,setCity]=useState(''),[recovery,setRecovery]=useState(''),[error,setError]=useState('');
  // «Забыли пароль?»: first the number, then the code that came in Telegram or that the administrator dictated, and a new password.
  const [codeSent,setCodeSent]=useState(''),[sending,setSending]=useState(false);
  const [accepted,setAccepted]=useState(false);const legal=(path:string)=>void Linking.openURL(API_URL+path+'?from=app').catch(()=>setError(t('Не удалось открыть документ.')));
  // The entry screen names the step over the form: «Регистрация» instead of «Вход по номеру» (Q-037).
  useEffect(()=>{onMode?.(mode);},[mode]);
  const go=(next:string)=>{setError('');setPassword('');setRecovery('');setCodeSent('');setMode(next);};
  const askCode=async()=>{if(sending)return;setError('');setSending(true);try{const r=await request('/auth/reset-request',{phone});setRecovery('');setCodeSent(String(r.message||t('Код отправлен.')));}catch(e){setError(isOffline(e)?t('Нет связи. Проверьте интернет и повторите.'):(e as Error).message);}finally{setSending(false);}};
  const forgot=mode==='forgot',waiting=forgot&&!codeSent,locked=busy||sending;
  // Registration fix 2026-12-23: the button stood grey until the box was ticked and said nothing, and a short password
  // came back from the server only after sending. Each gap is named here, before the request.
  const registerGap=()=>name.trim().length<2?t('Укажите имя: не короче 2 букв.'):localDigits(phone).length!==10?t('Введите номер полностью: 10 цифр после +7.'):password.length<10?t('Пароль должен содержать от 10 до 128 символов.'):!accepted?t('Отметьте согласие с соглашением, чтобы создать аккаунт.'):'';
  // Sign-in as in the concept: one question on the screen. First the number in a large field, then the password.
  const [step,setStep]=useState<'phone'|'password'>('phone'),digits=phone.replace(/\D/g,''),numberReady=digits.length>=10;
  const toPassword=()=>{if(!numberReady||locked)return;setError('');setStep('password');};
  // A wrong password (401) may be a number with no account yet: then the way to create one stands right under the error.
  const [noMatch,setNoMatch]=useState(false);
  const login=()=>{setError('');setNoMatch(false);onSubmit('login',phone,password).then(()=>setPassword('')).catch(e=>{setNoMatch((e as {status?:number})?.status===401);setError(isOffline(e)?t('Нет связи. Проверьте интернет и повторите.'):e.message);});};
  // Face ID or a fingerprint instead of the number and the password (src/PasskeyOffer.tsx): the phone offers its key.
  const keys=passkeyAvailable(),words=passkeyWords();
  const withKey=()=>{if(locked)return;setError('');onSubmit('passkey','','').catch(e=>setError(passkeyError(e)||''));};
  useEffect(()=>{if(!keys||passkeyAsked||mode!=='login')return;let live=true;void readPasskeyNote('on').then(v=>{if(live&&v&&!passkeyAsked){passkeyAsked=true;withKey();}});return()=>{live=false;};},[]);
  if(mode==='login')return <View style={au.box}>
    {step==='phone'?<>
      {/* Board D-034: «+7» apart from the number, a dark «Продолжить», one spare way under «или». The number is kept as
          before («+7» and ten digits), so sign-in itself does not change. */}
      <View style={au.phoneRow}><Text style={au.code}>🇰🇿 +7</Text><TextInput accessibilityLabel={t('Номер телефона')} style={au.phone} placeholder="700 123 45 67" placeholderTextColor={C.lineStrong} value={localPhone(phone)} onChangeText={v=>{const d=localDigits(v);setPhone(d?'+7'+d:'');}} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} editable={!locked} returnKeyType="next" onSubmitEditing={toPassword}/></View>
      {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Button dark title={t('Продолжить')} disabled={locked||!numberReady} onPress={toPassword}/>
      {/* Registration fix 2026-12-23: a new person was sent to the password of an account they do not have, and the way to
          create one was a link under it, often under the keyboard. Now it stands right under the number. */}
      <Pressable accessibilityRole="button" disabled={locked} onPress={()=>go('register')} style={au.link}><Text style={au.linkText}>{t('Впервые здесь? Создать аккаунт')}</Text></Pressable>
      {keys&&<View style={au.or}><View style={au.orLine}/><Text style={au.orText}>{t('или')}</Text><View style={au.orLine}/></View>}
      {keys&&<Pressable accessibilityRole="button" disabled={locked} onPress={withKey} style={({pressed})=>[au.key,(pressed||locked)&&{opacity:.6}]}><Image source={words.icon} style={au.keyIcon}/><Text style={au.keyText}>{words.sign}</Text></Pressable>}
    </>:<>
      <Text style={au.ask}>{t('Введите пароль')}</Text>
      <Text style={au.sent}>{maskedPhone(digits)}{' · '}<Text accessibilityRole="link" style={s.inlineLink} onPress={locked?undefined:()=>{setPassword('');setError('');setStep('phone');}}>{t('Изменить номер')}</Text></Text>
      <TextInput accessibilityLabel={t('Пароль')} style={au.big} placeholder={t('От 10 символов')} placeholderTextColor={C.lineStrong} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" maxLength={128} editable={!locked} autoFocus returnKeyType="go" onSubmitEditing={()=>{if(password&&!locked)login();}}/>
      {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {/* A new person types a number and any password: the error alone does not say an account is needed (Q-034). */}
      <Button title={t('Войти')} disabled={locked||!password} onPress={login}/>
      {noMatch&&<Button secondary title={t('Нет аккаунта? Создать с этим номером')} disabled={locked} onPress={()=>{setNoMatch(false);setStep('phone');go('register');}}/>}
      <Pressable accessibilityRole="button" disabled={locked} onPress={()=>go('forgot')} style={au.link}><Text style={au.linkText}>{t('Забыли пароль?')}</Text></Pressable>
      {/* D-034 (Дулат 2026-12-21): one way in. The number goes on to the password; a new person creates the account from
          here with the same number. The server still never says which numbers have an account (lib/native-auth.ts). */}
      {!noMatch&&<Pressable accessibilityRole="button" disabled={locked} onPress={()=>{setStep('phone');go('register');}} style={au.link}><Text style={au.linkText}>{t('Впервые здесь? Создать аккаунт')}</Text></Pressable>}
    </>}
  </View>;
  const title=mode==='register'?t('Регистрация'):forgot?t('Новый пароль'):t('С возвращением');
  // A new password goes the way sign-in goes: one question, large fields, the other ways as plain links.
  const plain=forgot,field=plain?au.big:s.field,link=(title:string,onPress:()=>void)=>plain?<Pressable accessibilityRole="button" disabled={locked} onPress={onPress} style={au.link}><Text style={au.linkText}>{title}</Text></Pressable>:<Button secondary title={title} disabled={locked} onPress={onPress}/>;
  return <View style={plain?au.box:s.card}>
    {(titled||(mode!=='login'&&mode!=='register'))&&<Text style={plain?au.ask:s.cardTitle}>{title}</Text>}
    <Text style={s.meta}>{forgot?(codeSent||t('Укажите номер, на который зарегистрирован аккаунт. Мы пришлём код для смены пароля.')):mode==='register'?t('Заполните имя, город, номер и пароль.'):t('Номер телефона и пароль те же, что на сайте. Брони и чаты общие.')}</Text>
    {mode==='register'&&<><Text style={s.fieldLabel}>{t('Имя')}</Text><TextInput accessibilityLabel={t('Имя')} style={s.field} value={name} onChangeText={v=>{setName(v);if(error)setError('');}} maxLength={100} editable={!locked}/>{locked?<><Text style={s.fieldLabel}>{t('Город')}</Text><TextInput accessibilityLabel={t('Город')} style={s.field} value={city} maxLength={80} editable={false}/></>:<AddressField kind="city" label={t('Город')} value={city} onChange={setCity} max={80} placeholder={t('Например, Алматы')} labelStyle={[s.fieldLabel,{fontWeight:'400'}]} inputStyle={s.field}/>}</>}
    {/* The same «+7» field as at sign-in: «701 555 44 33» typed without the code was sent as a ten-digit foreign number. */}
    <Text style={s.fieldLabel}>{t('Номер телефона')}</Text><View style={au.phoneRow}><Text style={au.code}>🇰🇿 +7</Text><TextInput accessibilityLabel={t('Номер телефона')} style={au.phone} placeholder="700 123 45 67" placeholderTextColor={C.lineStrong} value={localPhone(phone)} onChangeText={v=>{const d=localDigits(v);setPhone(d?'+7'+d:'');if(codeSent)setCodeSent('');}} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} editable={!locked}/></View>
    {forgot&&!!codeSent&&<><Text style={s.fieldLabel}>{t('Код из сообщения')}</Text><TextInput accessibilityLabel={t('Код из сообщения')} style={field} placeholder={t('6 цифр')} placeholderTextColor={C.muted} value={recovery} onChangeText={v=>setRecovery(v.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} editable={!locked}/></>}
    {!waiting&&<><Text style={s.fieldLabel}>{forgot?t('Новый пароль'):t('Пароль')}</Text><TextInput accessibilityLabel={t('Пароль')} style={field} placeholder={t('От 10 символов')} placeholderTextColor={C.muted} value={password} onChangeText={v=>{setPassword(v);if(error&&mode==='register')setError('');}} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete={mode==='login'?'current-password':'new-password'} maxLength={128} editable={!locked}/>{/* Q-887: the field already says «От 10 символов»; the line under it speaks only while the password is short. */}{mode==='register'&&password.length>0&&password.length<10&&<Text style={s.meta}>{t('Ещё {n} симв.: пароль не короче 10 символов',{n:10-password.length})}</Text>}</>}
    {mode==='register'&&<View style={{flexDirection:'row',alignItems:'flex-start',gap:12,marginTop:12}}><Pressable accessibilityRole="checkbox" accessibilityLabel={t('Принимаю соглашение и даю согласие на обработку данных')} accessibilityState={{checked:accepted,disabled:locked}} disabled={locked} onPress={()=>setAccepted(v=>!v)} hitSlop={10} style={[s.checkBox,accepted&&s.checkBoxOn]}>{accepted&&<Text style={s.checkTick}>✓</Text>}</Pressable><Text style={[s.meta,{flex:1}]} onPress={locked?undefined:()=>setAccepted(v=>!v)}>{tParts(tr('Принимаю {terms} и даю {consent}')).map((part,i)=>typeof part==='string'?part:part.slot==='terms'?<Text key={i} accessibilityRole="link" style={s.inlineLink} onPress={()=>legal('/terms')}>{t('Пользовательское соглашение')}</Text>:<Text key={i} accessibilityRole="link" style={s.inlineLink} onPress={()=>legal('/privacy/consent')}>{t('согласие на обработку персональных данных')}</Text>)}{lang()!=='ru'&&t(' (документы на русском языке)')}</Text></View>}
    {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {waiting?<Button title={sending?t('Отправляем…'):t('Получить код')} disabled={locked||!phone.trim()} onPress={askCode}/>
    :<Button title={mode==='register'?t('Создать аккаунт'):forgot?t('Сменить пароль и войти'):t('Войти')} disabled={locked||forgot&&recovery.length!==6} onPress={()=>{setError('');const missing=mode==='register'?registerGap():'';if(missing){setError(missing);return;}onSubmit(forgot?'reset':mode,phone,password,name,city,recovery).then(()=>setPassword('')).catch(e=>setError(isOffline(e)?t('Нет связи. Проверьте интернет и повторите.'):e.message));}}/>}
    {forgot&&!!codeSent&&link(sending?t('Отправляем…'):t('Прислать код ещё раз'),askCode)}
    {mode==='login'&&<Button secondary title={t('Забыли пароль?')} disabled={locked} onPress={()=>go('forgot')}/>}
    {mode==='login'||mode==='register'?<Button secondary title={mode==='register'?t('Уже есть аккаунт'):t('Создать новый аккаунт')} disabled={locked} onPress={()=>go(mode==='register'?'login':'register')}/>
    :link(t('Назад ко входу'),()=>go('login'))}
  </View>;
}

function Chat(){
  // A wide browser window: the app's pages stand as the panel on the left of the map (src/desk.ts).
  const desk=useDesk();
  // Where the person is starts being known at launch, before sign-in, if they allowed it before (no prompt here).
  useEffect(()=>{startHere();},[]);
  const [data,setData]=useState<Row>(empty),[messages,setMessages]=useState<Message[]>([]),[flow,setFlow]=useState<Flow|null>(null),[actor,setActor]=useState<Role>('guest');
  const [rolesOpen,setRolesOpen]=useState(false);
  const [input,setInput]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[online,setOnline]=useState(false),[historyReady,setHistoryReady]=useState(false),[saveError,setSaveError]=useState(false);
  const scrollY=useRef(0),scroll=useRef<ScrollView>(null),composer=useRef<TextInput>(null),locked=useRef(false),session=useRef(false),pending=useRef(''),seen=useRef(new Set<string>());
  // The field being typed in comes above the keyboard once, smoothly; the page never jumps (src/Keyboard.tsx).
  const revealField=useKeyboardReveal(scroll,scrollY);
  const [linkError,setLinkError]=useState('');
  // «Сдавать жильё» / «Работать на уборках» in the menu: the role entry opens straight on that role's short form.
  const [joinRole,setJoinRole]=useState<Role|null>(null);
  const [retrying,setRetrying]=useState(false),[opening,setOpening]=useState(false);
  // Without an account the map, the search and the cards are open (the visitor map below). signIn: the sign-in screen is
  // shown, with why it was asked for; afterSignIn: what the person was doing, done for them once they are in.
  const [signIn,setSignIn]=useState<string|null>(null),[authMode,setAuthMode]=useState('login');
  const afterSignIn=useRef<{kind:'book';property:Row;stay:MapStay}|{kind:'open';intent:string;stay?:MapStay}|{kind:'ask';text:string}|null>(null);
  const [selectedRole,setSelectedRole]=useState<Role|null>(null),[pageId,setPageId]=useState('map'),[chatsActive,setChatsActive]=useState(false),[chatInitial,setChatInitial]=useState<NativeChatInitial|null>(null),[mapTarget,setMapTarget]=useState<MapTarget|null>(null),[mapSeq,setMapSeq]=useState(0),[erasureResult,setErasureResult]=useState<Row|null>(null);
  // A long page is shown a dozen records at a time (the catalogue holds hundreds of flats); the catalogue starts with the person's own city.
  const [listed,setListed]=useState({page:'',count:12}),[allCities,setAllCities]=useState(false);
  // The tab a list page is on, by page («Мои брони», «Уборки», «Мои задания»); until chosen, the first that is not empty.
  const [tabPick,setTabPick]=useState<Record<string,string>>({});
  const [ask,setAsk]=useState<ConfirmAsk|null>(null);
  const [flash,setFlash]=useState<{text:string;error:boolean}|null>(null),flashTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  // A step of a booking or a cleaning that needs more than a swipe (a decision on a request or a report, the rating,
  // a damage claim, the cleaner's report) opens on its own sheet over the card, not as a message of the administrator
  // in the chat (2026-11-26). Its buttons are pinned to the bottom of that sheet (SheetPane).
  const [step,setStep]=useState<{id:string;title:string;block:string;payload:Row;done?:string;error?:string;info?:string}|null>(null);
  const stepRef=useRef(step);stepRef.current=step;const askRef=useRef(ask);askRef.current=ask;
  // What opens after the sheet on screen has gone (the rating after «Оплатил уборку»): two sheets never stack.
  const nextSheet=useRef<(()=>void)|null>(null);
  const whenFree=(open:()=>void)=>{if(askRef.current||stepRef.current)nextSheet.current=open;else open();};
  const freed=()=>{const open=nextSheet.current;nextSheet.current=null;if(open)setTimeout(open,400);};
  const pop=(title:string,block:string,payload:Row)=>setStep({id:uid(),title,block,payload});
  const closeStep=()=>{setStep(null);freed();};
  // A sign-out or another role leaves no sheet of the last account behind, open or queued.
  const dropSheets=()=>{nextSheet.current=null;setAsk(null);setStep(null);};
  // The buttons of the open booking or cleaning, pinned under the sheet's scroll (RecordCard DealFootContext): the last card that gave them.
  // Q-963: a card opened by a tap (`tapped`, the time of the tap) holds the bottom over cards open by themselves; `true` = held empty.
  const [feet,setFeet]=useState<{key:string;node:ReactNode;tapped:number}[]>([]);
  const setFoot=useCallback((key:string,node:ReactNode|null,tapped=0)=>setFeet(prev=>{const rest=prev.filter(f=>f.key!==key);return node?[...rest,{key,node,tapped}]:rest;}),[]);
  const topFoot=feet.reduce<{key:string;node:ReactNode;tapped:number}|null>((best,f)=>!best||f.tapped>=best.tapped?f:best,null);
  const activeFoot=topFoot?topFoot.key:'',footing=useMemo(()=>({set:setFoot,active:activeFoot}),[setFoot,activeFoot]);
  const activeRoleRef=useRef<Role|null>(null),scrollMessage=useRef<string|null>(null);
  // A new message is brought into view once, where it starts; a form growing as the person types must not pull them back to its top.
  const scrolledTo=useRef<Record<string,number>>({});
  // The last message said before «Моё жильё» opened (see ownPage below).
  const beforeOwn=useRef(''),editBack=useRef<(()=>void)|null>(null);
  // What was said before a page opened is not that page's (since 2026-11-18): the last message before it opened, and the last one
  // of the conversation as it came from the server (a role switch or a link replaces the messages, so the first may be gone).
  const pageMark=useRef({page:'map',start:'',last:''}),historyEnd=useRef('');
  useEffect(()=>{if(pageId!=='properties')beforeOwn.current=messages[messages.length-1]?.id||'';},[pageId,messages]);
  const userId=data.user?.id;
  const messageY=useRef<Record<string,number>>({});
  // «Есть проблема» on a booking or a cleaning: its own sheet over the card with one field and a swipe (2026-11-28),
  // not a question in the AI chat. An issue already sent for it gets an addition, not a twin (the server joins them).
  // reply (Q-699): the answer to the other side's open appeal, a field of its own without the list of problems.
  // Q-929: a booking's appeal closes its sheet with the server's word and leaves the card where it was: no second copy of
  // «Мои брони» (the intent 'bookings' said «Ваши бронирования» with the same booking under the old list).
  // Q-930: `seed` fills the field with what the guest already wrote in a low review, without the «Что сломано» lead.
  function raiseIssue(kind:'job'|'booking',entityId:string,role:Role,preset='',reply?:Row,seed=''){
    const endpoint=(kind==='job'?'jobs/':'bookings/')+entityId;
    if(reply){setActor(role);pop(tr('Ответ на жалобу'),'issue',{endpoint,lead:/* Q-1001: the owner answers the cleaner's report the same way. */role==='owner'?tr('Исполнитель написал: «{v}». Ваш ответ увидят исполнитель и администратор сервиса.',{v:String(reply.description).split('\n')[0].slice(0,200)}):tr('Владелец написал: «{v}». Ваш ответ увидят владелец и администратор сервиса.',{v:String(reply.description).split('\n')[0].slice(0,200)}),preset:'',choices:false,photoJob:'',reply:true,after:kind==='job'?(role==='owner'?'owner-jobs':'my-jobs'):undefined});return;}
    const open=(data.administrator?.issues||[]).find((i:Row)=>i.status==='open'&&i.entity_kind===kind&&i.entity_id===entityId&&i.opened_by===userId);
    const lead=open?tr('Обращение уже открыто: «{v}». ИИ-администратор следит за ответом. Что добавить?',{v:String(open.description).slice(0,200)}):kind==='job'?tr('Что произошло? Сообщение увидят другой участник задания и администратор сервиса.'):tr('Что произошло? Сообщение увидят другая сторона брони и администратор сервиса.');
    const damage=!!preset&&!open;
    setActor(role);const photoJob=kind==='job'&&role==='cleaner'&&(data.jobs||[]).some((j:Row)=>j.id===entityId&&j.status==='in_progress')?entityId:'';
    pop(tr('Есть проблема'),'issue',{endpoint,lead:damage?(photoJob?tr('Что сломано и где? Добавьте фото ниже.'):tr('Что сломано и где? Фото пришлите владельцу в чате уборки.')):lead,preset:preset||(open?'':seed),choices:kind==='job'&&role==='cleaner'&&!open&&!preset,photoJob,after:kind==='job'?(role==='owner'?'owner-jobs':'my-jobs'):undefined});
  }
  // Q-731: the owner answers the guest's appeal on a booking: a field of its own, the answer joins the guest's appeal.
  function answerGuest(id:string,issue:Row){
    setActor('owner');pop(tr('Ответ гостю'),'issue',{endpoint:'bookings/'+id,lead:tr('Гость написал: «{v}». Ваш ответ увидят гость и администратор сервиса.',{v:issueText(issue)}),preset:'',choices:false,photoJob:'',reply:'guest',after:'bookings'});
  }
  // A booking, a cleaning or a task opened from the map, the calendar or a link: the sheet shows that one card and what
  // was done from it, not the whole overview. `after` is the last message before it was opened.
  const [deal,setDeal]=useState<{kind:'booking'|'job'|'review';id:string;after:string}|null>(null),dealRef=useRef('');
  // How tall the open card of a deal is: the map puts the pin of that deal above it (MapHome cover). Opening a deal
  // forgets the height of the sheet that was open before, so the map waits for this card to be measured.
  const [dealCover,setDealCover]=useState(0);
  // «Маршрут» on a guest's booking: the map opens and leads to the home (MapHome GuestPanel, 2026-11-29).
  const [routeAsk,setRouteAsk]=useState<{id:string;n:number}|null>(null);
  // A new event of this role, said over the map until it is read or eight seconds pass; `more` came with it. What the
  // AI did alone is not said: it is in the journal. menuStart: the menu opens on its notices when the event has no card, and on «Оплата услуг» for a notice about service fees.
  const [plateDrop,setPlateDrop]=useState(false);
  // «Избранное» of the guest's menu: the catalogue page with only the saved homes (guest audit 2026-12-02).
  const [catalogFav,setCatalogFav]=useState(false);
  useEffect(()=>{if(pageId!=='catalog')setCatalogFav(false);},[pageId]);
  const [toast,setToast]=useState<{notice:Row;more:number}|null>(null),[menuStart,setMenuStart]=useState<'notices'|'billing'|'payout'|'money'|'autopilot'|'invite'|'profile'|'admin'|'settings'|'safety'|undefined>();
  // «Уборки этого жилья» from the card of an object: the page of cleanings shows that object only.
  const [cleaningFlat,setCleaningFlat]=useState('');
  useEffect(()=>{if(pageId!=='cleaning')setCleaningFlat('');},[pageId]);
  // The name and «‹» of the open page of the menu, shown in the sheet's own head (null on the menu itself).
  const [menuHead,setMenuHead]=useState<{title:string;label:string;back:()=>void}|null>(null);
  useEffect(()=>{if(pageId!=='account')setMenuStart(undefined);},[pageId]);
  // The bell over the map counts the unread events of the role; opening them (the bell or the toast) clears it at once,
  // before the next refresh brings them back marked read. The mark is taken once, when the list opens, as the menu marks
  // them read on the server (AccountControl.tsx): what comes while the sheet is open is counted on the bell.
  const [noticesSeen,setNoticesSeen]=useState(0);
  // The booking whose «Изменить бронь» sheet is open (BookingChanges): it opens from «Ещё».
  const [changing,setChanging]=useState('');
  // D-049: «Прошлые» (completed and cancelled stays) of the guest's «Мои брони» are folded into one row.
  const [pastOpen,setPastOpen]=useState(false);
  // «Вы заселились?» answered on a guest's booking: the short line the card keeps after the question is gone.
  const [stayChecked,setStayChecked]=useState<Record<string,string>>({});
  useEffect(()=>{setNoticesSeen(0);},[userId,selectedRole]);
  useEffect(()=>{setIntroCovered(pageId==='account');},[pageId]);
  useEffect(()=>{if(pageId==='account'&&menuStart==='notices')setNoticesSeen(Math.max(0,...(data.notifications||[]).map((n:Row)=>Number(n.created_at)||0)));},[pageId,menuStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const newNotices=selectedRole?roleEvents(data.notifications as Row[],selectedRole).filter(n=>!Number(n.read)&&Number(n.created_at)>noticesSeen).length:0;
  // What waits for the platform administrator in «Управление сервисом» (lib/admin-waiting.ts): only the number, shown on the profile photo.
  const adminWaiting=Number(((data as Row).adminWaiting as Row|null)?.total)||0;
  useEffect(()=>{setToast(null);setTabPick({});},[userId,selectedRole]);
  // Q-945: the missed refusal is shown after the clearing above: set straight from the first load, it was cleared in the same commit.
  const [missed,setMissed]=useState<Row|null>(null);
  useEffect(()=>{if(!missed)return;if(selectedRole==='guest')setToast({notice:missed,more:0});setMissed(null);},[missed,selectedRole,userId]);
  useEffect(()=>{if(pageId!=='overview')setDeal(null);},[pageId]);
  useEffect(()=>{dealRef.current=deal&&pageId==='overview'?deal.kind:'';},[deal,pageId]);
  const dealFrom=useRef('');
  // A card's own sheet (a booking, a cleaning, a request) and a list page are not a chat (2026-11-28): what the service
  // answers there is a short line over the screen for a moment, never a message of «AiQonaq» under the card. The card
  // shows the new state itself. A form being filled (flow) and the forms of a place keep their messages.
  const notChat=()=>!flow&&(!!dealRef.current||!['overview','properties','chats'].includes(pageId));
  const say=(text:string,block?:string,payload?:Row,screen?:boolean)=>{if(!block&&notChat()){if(text)flashSay(text);return;}const id=uid();scrollMessage.current=id;setMessages(prev=>[...prev,{id,sender:'assistant' as const,text,block,payload,...(screen?{screen:true}:{})}].slice(-120));};
  const processLinks=useProcessLinks({apiUrl:API_URL,ready,accountId:userId||null,blocked:busy||!!flow||chatsActive,onError:message=>setLinkError(message),onOpen:async(link,guard)=>{
    if(locked.current||!session.current||!guard.isCurrent())return;
    setLinkError('');locked.current=true;setBusy(true);
    try{
      const [state,history]=await Promise.all([request('/api/state',undefined,undefined,undefined,link.role),request('/api/conversation',undefined,undefined,undefined,link.role)]);
      if(!session.current||!guard.isCurrent())return;
      const view=resolveProcessLink(link,state,guard.accountId);
      setWorkspaceRole(link.role);activeRoleRef.current=link.role;setData(state);historyEnd.current=pruneHistory(history.messages||[]).at(-1)?.id||'';setMessages(pruneHistory(history.messages||[]));setFlow(keptFlow(history.flow));setActor(link.role);setSelectedRole(link.role);setPageId(keptFlow(history.flow)?'overview':view.section);setHistoryReady(true);setOnline(true);seen.current=new Set(state.notifications.map((n:Row)=>n.id));
      // A booking or a cleaning from a push or a link opens as its own card, the same as from the map, with the step it
      // waits for: not the list with a chat line «Открыто по ссылке» under it (2026-11-29).
      const dealKind=view.block==='bookings'?'booking':view.block==='jobs'?'job':null;
      if(keptFlow(history.flow))setLinkError(tr('В этой роли сохранён незавершённый ввод. Завершите или отмените его, затем откройте ссылку повторно.'));else if(dealKind&&link.entityId){dealFrom.current='';scrollMessage.current=null;setDealCover(0);setDeal({kind:dealKind,id:link.entityId,after:historyEnd.current});setPageId('overview');scroll.current?.scrollTo({y:0,animated:false});}else if(view.block)say(tr('Открыто по ссылке.'),view.block,view.payload);
    }finally{locked.current=false;setBusy(false);}
  }});
  // A place a friend shared (src/ShareStay.tsx): the app opens it as the guest, with the dates of the link if it has them.
  const [sharedStay,setSharedStay]=useState<{id:string;stay:MapStay|null;switched?:boolean}|null>(null);
  useEffect(()=>{let active=true;const take=(url:unknown)=>{const found=parseStayLink(url,API_URL);if(found)setSharedStay(found);};
   const sub=Linking.addEventListener('url',e=>take(e.url));void Linking.getInitialURL().then(url=>{if(active&&url)take(url);}).catch(()=>{});
   return()=>{active=false;sub.remove();};},[]);
  useEffect(()=>{
   if(!sharedStay||!ready||busy||locked.current||chatsActive)return;
   // Without an account the link goes the way a tap on a card does: sign in, then the same place with the same dates.
   if(!data.user&&!selectedRole){const {id,stay}=sharedStay;setSharedStay(null);askSignIn(tr('Войдите, чтобы открыть объявление целиком. Даты и гости сохранятся.'),{kind:'open',intent:'property:'+id,stay:stay||undefined});return;}
   // One attempt to become the guest: if the role did not change, the link is dropped instead of trying forever.
   if(selectedRole!=='guest'){
    if(sharedStay.switched){setSharedStay(null);return;}
    setSharedStay({...sharedStay,switched:true});
    if(!selectedRole)void chooseRole('guest').catch(()=>setSharedStay(null));
    else if(accountRoles.includes('guest'))void pickRole('guest');
    else{setLinkError(tr('Жильё по ссылке видно в роли «Гость».'));setSharedStay(null);}
    return;
   }
   if(!Array.isArray(data.properties)||!data.properties.length)return;
   // A booking or a review open on the overview would cover the place (Codex, PR #278): it closes first.
   const {id,stay}=sharedStay;setSharedStay(null);dropSheets();setDeal(null);openMapIntent('property:'+id,stay||undefined);
  },[sharedStay,ready,busy,chatsActive,selectedRole,data.properties,!!data.user]); // eslint-disable-line react-hooks/exhaustive-deps
  // An invite link (lib/invite-text.ts): the menu opens on «Пригласить владельца» with the code filled in, as the owner.
  // step: what was already tried, so the link moves on once and never loops: sign in, the role form, a switch of role.
  const [invite,setInvite]=useState<{code:string;step?:'signin'|'role'|'switched'}|null>(null),[inviteCode,setInviteCode]=useState('');
  useEffect(()=>{let active=true;const take=(url:unknown)=>{const code=readInviteLink(url,API_URL);if(code)setInvite({code});};
   const sub=Linking.addEventListener('url',e=>take(e.url));void Linking.getInitialURL().then(url=>{if(active&&url)take(url);}).catch(()=>{});
   return()=>{active=false;sub.remove();};},[]);
  useEffect(()=>{
   if(!invite||!ready||busy||locked.current||chatsActive)return;
   if(!data.user){if(!invite.step&&signIn===null){setInvite({...invite,step:'signin'});setSignIn(tr('Войдите или создайте аккаунт владельца. Код {code} сохранится.',{code:invite.code}));}return;}
   if(!selectedRole){if(!invite.step||invite.step==='signin'){setInvite({...invite,step:'role'});setJoinRole('owner');}return;}
   if(selectedRole!=='owner'){
    if(invite.step==='role'||invite.step==='switched'){setLinkError(tr('Код приглашения вводит владелец. Перейдите в режим владельца и откройте ссылку ещё раз.'));setInvite(null);return;}
    setInvite({...invite,step:'switched'});
    if(accountRoles.includes('owner'))void pickRole('owner');else{setJoinRole('owner');switchRole();}
    return;
   }
   setInviteCode(invite.code);setInvite(null);dropSheets();setMenuStart('invite');openPage('account');
  },[invite,ready,busy,chatsActive,selectedRole,!!data.user,signIn]); // eslint-disable-line react-hooks/exhaustive-deps
  // A tap on a push: the card it is about, through the same check as a link; a chat opens its room.
  const adminTap=useRef(false),[adminTapSeq,setAdminTapSeq]=useState(0);
  useEffect(()=>{if(!adminTap.current||!historyReady||!selectedRole)return;adminTap.current=false;dropSheets();setMenuStart('admin');openPage('account');},[adminTapSeq,historyReady,selectedRole]); // eslint-disable-line react-hooks/exhaustive-deps
  usePushTaps(link=>{
    // «Управление сервисом» opens once the role's state is in (hydrate() puts the map first, which would drop it).
    if(link.kind==='admin'){adminTap.current=true;setAdminTapSeq(v=>v+1);return;}
    if(link.kind==='chat'&&link.role===activeRoleRef.current){setChatInitial(link.roomId?{roomId:link.roomId}:null);setPageId('chats');return;}
    // Open chats hold links back until they close: a tap on a push leaves them for the screen it names.
    setChatsActive(false);
    processLinks.acceptURL(link.kind==='link'?link.url:'aiarenda://workspace/'+link.role+'/map');
  });
  const finish=(id:string,result=tr('Сохранено'))=>setMessages(prev=>prev.map(m=>m.id===id?{...m,done:true,result}:m));
  async function signedOut(result?:Row){
    try{await saveSession(null);await saveLastRole(null,null);}finally{session.current=false;setWorkspaceRole(null);activeRoleRef.current=null;setSelectedRole(null);setHistoryReady(false);setData(empty);setMessages([]);setFlow(null);setInput('');setChatInitial(null);setChatsActive(false);dropSheets();if(result?.receipt)setErasureResult(result);}
  }
  // «Избранное» on a home's card; the map's panel keeps its own copy, both follow the state.
  const favorites=useFavorites(data,()=>load());
  // The refresh every 15 seconds brings the catalogue of all places only once in five minutes: it is the biggest part of
  // the state and changes rarely, and every refresh is paid in rows read from the database. Between, the map keeps the list it has.
  const catalogAt=useRef(0);
  async function load(light=false){
    const active=activeRoleRef.current,generation=getSessionGeneration(),withCatalog=!light||Date.now()-catalogAt.current>=CATALOG_EVERY;
    try{const state=await request(active?(withCatalog?'/api/state':'/api/state?catalog=0'):'/api/access');if(activeRoleRef.current!==active||generation!==getSessionGeneration())return;if(active&&withCatalog)catalogAt.current=Date.now();setData(prev=>!active?{...empty,...state}:withCatalog?state:{...state,properties:prev.properties});setOnline(true);return state;}
    catch(error){if(error instanceof StaleSessionError||generation!==getSessionGeneration()||activeRoleRef.current!==active)return;if(active&&error instanceof ApiError&&error.status===403){setWorkspaceRole(null);activeRoleRef.current=null;setSelectedRole(null);setHistoryReady(false);setMessages([]);setFlow(null);const access=await request('/api/access');if(generation===getSessionGeneration()&&activeRoleRef.current===null)setData({...empty,...access});}throw error;}
  }
  // `catalog`: the published homes already on the screen, reused when only the role changes (they are the same for
  // every role), so the switch does not wait for the whole catalogue again.
  async function hydrate(role:Role,catalog?:Row[]){
    const generation=getSessionGeneration();setHistoryReady(false);setWorkspaceRole(role);activeRoleRef.current=role;
    const [fetched,history]=await Promise.all([request(catalog?'/api/state?catalog=0':'/api/state',undefined,undefined,undefined,role),request('/api/conversation',undefined,undefined,undefined,role)]);
    if(generation!==getSessionGeneration()||activeRoleRef.current!==role)throw new StaleSessionError();
    const state=catalog?{...fetched,properties:catalog}:fetched;
    setData(state);if(!catalog)catalogAt.current=Date.now();historyEnd.current=pruneHistory(history.messages||[]).at(-1)?.id||'';setMessages(pruneHistory(history.messages||[]));setFlow(keptFlow(history.flow));setActor(role);setSelectedRole(role);setPageId(keptFlow(history.flow)?'overview':'map');if(history.draftInvalid)setLinkError(tr('Сохранённый ввод не удалось открыть. Начните форму заново; заявки сохранены на сервере.'));setSaveError(false);setOnline(true);(state.notifications||[]).forEach((n:Row)=>seen.current.add(n.id));setHistoryReady(true);seen.current=new Set(state.notifications.map((n:Row)=>n.id));void missedOnOpen(state,role).then(notice=>{if(notice&&activeRoleRef.current===role)setMissed(notice);});void saveLastRole(state.user?.id||null,role);return state;
    // Push to this phone for the role that opened (src/NativePush.tsx): the system question once per phone.
    void registerPush(role,'once').catch(()=>undefined);
  }
  // The map opens first: the role used last on this device, or the only role the account has. The role chooser stays behind «Сменить роль».
  async function openLastRole(state?:Row){
    const id=state?.user?.id;if(!id)return;
    let roles:Role[]=[];try{roles=JSON.parse(state.profile?.roles||'[]');}catch{}
    const saved=await restoreLastRole(id),role=roles.find(r=>r===saved)||(roles.length===1&&(roles[0]!=='guest'||!!saved)?roles[0]:null);
    // Q-297: an account that is only «guest» and never opened a role on this phone (a newcomer who left the cleaner's or owner's form) sees «Что вы хотите делать?» again, not the guest's map by itself.
    if(!role)return;
    try{await hydrate(role);}catch(e){setWorkspaceRole(null);activeRoleRef.current=null;if(e instanceof ApiError&&e.status===401)throw e;}
  }
  async function chooseRole(role:Role){if(locked.current)return;locked.current=true;setBusy(true);try{await hydrate(role);}catch(e){setWorkspaceRole(null);activeRoleRef.current=null;throw e;}finally{locked.current=false;setBusy(false);}}
  // Another role of the same account: the screen stays, the night plate names the new role while it loads, and on a
  // failure the old role simply stays. The chooser (RoleEntry) is only for an account that has no role yet.
  async function pickRole(role:Role){
    const prev=selectedRole;if(locked.current||!prev||role===prev)return;
    locked.current=true;setBusy(true);setRolesOpen(false);showRolePlate(role);
    const fresh=Date.now()-catalogAt.current<CATALOG_EVERY&&Array.isArray(data.properties)&&data.properties.length>0;
    try{await hydrate(role,fresh?data.properties:undefined);}
    catch(e){if(activeRoleRef.current===role||activeRoleRef.current===null){setWorkspaceRole(prev);activeRoleRef.current=prev;setHistoryReady(true);}if(!(e instanceof StaleSessionError))setLinkError(e instanceof Error?e.message:tr('Не удалось сменить роль. Попробуйте ещё раз.'));}
    finally{locked.current=false;setBusy(false);hideRolePlate();}
  }
  function switchRole(){if(locked.current)return;dropSheets();setWorkspaceRole(null);activeRoleRef.current=null;setSelectedRole(null);setHistoryReady(false);setMessages([]);setFlow(null);setInput('');setData({...empty,user:data.user,profile:data.profile});}
  async function handleError(error:any){
    if(error instanceof StaleSessionError)return;
    if(error instanceof ApiError&&error.status===401&&session.current){
      try{await signedOut();}catch{}setLinkError(tr('Сессия закончилась. Войдите снова.'));
    }else {setOnline(error instanceof ApiError);if(!isOffline(error)){if(notChat())flashSay(error.message||tr('Не получилось. Попробуйте ещё раз.'),true);else say(error.message);}}
  }
  // The offline line's «Повторить»: one more attempt to reach the server; the line stays until an answer arrives.
  async function retry(){if(retrying||locked.current)return;setRetrying(true);try{await load();}catch(error){if(error instanceof ApiError&&error.status===401)await handleError(error);}finally{setRetrying(false);}}
  const offline=ready&&!online?<OfflineNotice busy={retrying} onRetry={()=>void retry()}/>:null;
  useEffect(()=>{let active=true;(async()=>{
    try{setWorkspaceRole(null);const token=await restoreSession();if(!active)return;session.current=!!token;if(token)await openLastRole(await load());else setOnline(true);}
    catch(e){if(active)await handleError(e);}
    finally{if(active)setReady(true);}
  })();return()=>{active=false;};},[]);
  // An account is in: the sign-in screen is not needed any more; what the visitor was doing goes on as the guest.
  useEffect(()=>{if(data.user)setSignIn(null);},[!!data.user]);
  // Telegram messages and the AI administrator's answers come in the language of the app (lib/user-language.ts).
  // A guest and a visitor mostly see others' homes: their photos come from the public address first (Q-017).
  useEffect(()=>{preferPublicMedia(!data.user||selectedRole==='guest');},[!!data.user,selectedRole]);
  const appLang=useLang();
  useEffect(()=>{if(userId)void request('/api/language',{lang:appLang}).catch(()=>undefined);},[userId,appLang]);
  const [introHold,setIntroHold]=useState(false);
  useEffect(()=>{
    const next=afterSignIn.current;if(!next||selectedRole!=='guest'||!historyReady)return;afterSignIn.current=null;
    // Q-033: the card or the request the person signed in for is on screen: «Как это работает» waits for another launch.
    if(next.kind!=='ask')setIntroHold(true);
    if(next.kind==='book')bookFromMap(next.property,next.stay);
    else if(next.kind==='open')openMapIntent(next.intent,next.stay);
    else{setChatInitial({administrator:true,text:next.text,key:uid(),fromMap:true});setPageId('chats');}
  },[selectedRole,historyReady]);
  const askSignIn=(reason:string,then:typeof afterSignIn.current)=>{afterSignIn.current=then;setSignIn(reason);};
  // The entry splash opens once the first data is in, so the first screen appears complete.
  useEffect(()=>{if(ready)entryReady();},[ready]);
  // Every answer or silence of the server updates the one "Нет связи" line.
  useEffect(()=>{onServerReach(setOnline);return()=>onServerReach(null);},[]);
  // A role with documents to accept: the state brings them, a refused action (428) brings a fresh state and the sheet back.
  // «Не сейчас» hides the sheet: the person can still read, chat, change settings or delete the account; new actions wait.
  const [legalLater,setLegalLater]=useState(false);
  useEffect(()=>{onLegalRequired(()=>{setLegalLater(false);void load();});return()=>onLegalRequired(null);});
  // Android's back button returns to the map from any other page before it leaves the app. An open chat and the map's sheet handle it first.
  useEffect(()=>{
    if(Platform.OS!=='android'||!selectedRole||pageId==='map'||flow)return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(editBack.current)editBack.current();else setPageId('map');return true;});
    return()=>back.remove();
  },[selectedRole,pageId,!!flow]);
  useEffect(()=>{
    if(!userId||!historyReady||!selectedRole||busy||locked.current||activeRoleRef.current!==selectedRole)return;
    const role=selectedRole,generation=getSessionGeneration();
    const current=()=>generation===getSessionGeneration()&&session.current&&activeRoleRef.current===role;
    const timer=setTimeout(()=>{if(!current()||locked.current)return;request('/api/conversation',{messages,flow,actor},'PUT',undefined,role).then(()=>{if(current())setSaveError(false);}).catch(error=>{if(current()&&!(error instanceof StaleSessionError))setSaveError(true);});},500);
    return()=>clearTimeout(timer);
  },[messages,flow,actor,userId,historyReady,selectedRole,busy]);
  useEffect(()=>{
    if(!userId||!selectedRole)return;
    async function refresh(){if(AppState.currentState!=='active'||locked.current)return;try{const state=await background(()=>load(true));if(!state)return;
      const fresh=freshEvents(state.notifications as Row[],seen.current,selectedRole!);state.notifications.forEach((n:Row)=>seen.current.add(n.id));
      if(fresh.length)setToast({notice:fresh[0],more:fresh.length-1});
    }catch(error){if(error instanceof ApiError&&error.status===401)await handleError(error);else setOnline(false);}}
    const timer=setInterval(refresh,15000),subscription=AppState.addEventListener('change',status=>{if(status==='active')refresh();});
    return()=>{clearInterval(timer);subscription.remove();};
  },[userId,selectedRole]);
  // Unread messages on the chats button of the map, as on the site. Asked for while the map is in front; opening the chats reads them.
  const [unread,setUnread]=useState(0),[inboxRooms,setInboxRooms]=useState<Row[]>([]);
  useEffect(()=>{
    if(!userId||!selectedRole){setUnread(0);return;}
    if(pageId==='chats'){setUnread(0);return;}
    let live=true;
    const ask=async()=>{if(AppState.currentState!=='active')return;try{const inbox=await background(()=>request('/api/operations/discussion/inbox',undefined,undefined,undefined,selectedRole));if(live){setUnread(Number(inbox?.unread)||0);setInboxRooms(Array.isArray(inbox?.rooms)?inbox.rooms:[]);}}catch{/* The button stays without a counter. */}};
    void ask();const timer=setInterval(ask,20000);
    return()=>{live=false;clearInterval(timer);};
  },[userId,selectedRole,pageId]);
  function beginFlow(kind:string,questions:Question[],answers:Row,endpoint:string,after:string,role:Role,extra:Row={}){
    setActor(role);const next={kind,questions,index:0,answers,endpoint,after,role,extra};
    if(questions.length){setFlow(next);say(questions[0].text);}else say(tr('Проверьте сведения перед сохранением.'),'review',{flow:next});
  }
  function ensure(role:Role,after:string,state=data,edit=false){
    if(role!==selectedRole){say(tr('Эта задача относится к другой роли. Нажмите «Сменить роль».'));return false;}
    if(!state.user){pending.current=after;say(tr('Чтобы сохранять заявки и продолжать разговор с другого устройства, войдите или создайте аккаунт.'),'auth',{intent:after});return false;}
    const p=state.profile||{},roles=p.roles?JSON.parse(p.roles):[];
    if(!edit&&roles.includes(role))return true;
    const answers={...p,roles:[...new Set([...roles,role])]};
    const questions=[...baseQuestions,...(role==='cleaner'?cleanerQuestions:[])].filter(q=>edit||!answers[q.key]);
    // A role not yet joined is filled in on the role's own form (RoleEntry), as «Добавить роль» in the menu, not by
    // questions in the chat (2026-11-28).
    if(!edit){setJoinRole(role);switchRole();return false;}
    beginFlow('profile',questions,answers,'profile',after,role);return false;
  }
  function catalog(state:Row,mode='guest',query=''){
    if((mode==='guest'?'guest':'owner')!==selectedRole){say(tr('Для этой страницы нужно переключить роль.'));return;}
    let items=mode==='guest'?state.properties:state.ownProperties;
    const budget=query.match(/до\s*(\d[\d ]*)\s*(тыс)?/i);let max=budget?Number(budget[1].replace(/ /g,''))*(budget[2]?1000:1):0;
    const people=/двоих/.test(query)?2:Number(query.match(/(\d+)\s*(гост|человек)/i)?.[1]||0);
    const city=items.find((p:Row)=>query.toLowerCase().includes(p.city.toLowerCase()))?.city||state.profile?.city;
    if(mode==='guest')items=items.filter((p:Row)=>(!max||p.price<=max)&&(!people||p.capacity>=people)&&(!city||p.city.toLowerCase()===city.toLowerCase()));
    say(items.length?(mode==='job'?tr('Для какого жилья нужна уборка?'):mode==='owner'?tr('Ваши объекты.'):tr('Посмотрим, что вам подойдёт.')):(mode==='guest'?tr('В этом городе пока нет предложений. Можем посмотреть учебный пример.'):tr('Сначала добавим ваше жильё.')),'properties',{ids:items.map((p:Row)=>p.id),mode});
  }
  // The four answers a booking needs. The map's results already carry all of them; the chat asks for them one by one.
  // Objects a cleaning is published for: rented ones without their own staff (a home of one's own has its own order).
  const cleanable=(state:Row)=>(state.ownProperties||[]).filter((p:Row)=>p.details?.type!==HOME_TYPE&&!Number(p.own_staff));
  function run(intent:string,state=data){
    const required=intentRole(intent);if(required&&required!==selectedRole){say(tr('Эта задача относится к другой роли. Нажмите «Сменить роль».'));return;}
    if(intent==='properties'){setActor('guest');catalog(state);return;}
    if(intent==='workspace'){if(!state.user){ensure(actor,intent,state);return;}say(tr('Ближайшие события и задачи по вашим данным.'),'workspace',{role:actor});return;}
    if(intent==='property'){
      if(!ensure('owner',intent,state))return;
      say('','property-quick',{});return;
    }
    if(intent==='own-properties'){if(ensure('owner',intent,state)){setActor('owner');catalog(state,'owner');}return;}
    if(intent==='cleaner-profile'){if(ensure('cleaner','jobs',state)){setActor('cleaner');say(tr('Анкета уже сохранена. Посмотрим доступные уборки.'));run('jobs',state);}return;}
    // The profile is edited on its own page of the menu (ProfileEditor), not by questions in the chat.
    if(intent==='profile'){if(!state.user){ensure(actor,'profile-done',state,true);return;}setMenuStart('profile');openPage('account');return;}
    if(intent==='profile-done'){say(tr('Профиль сохранён. Чем займёмся дальше?'));return;}
    if(intent==='jobs'||intent==='my-jobs'||intent==='owner-jobs'){
      const role=intent==='owner-jobs'?'owner':'cleaner';if(!ensure(role,intent,state))return;setActor(role);
      // A list that has its own page opens that page instead of repeating the same cards under the current one.
      const listPage=rolePages[role].find(p=>p.intent===intent);if(listPage&&selectedRole===role){setPageId(listPage.id);return;}
      const items=state.jobs.filter((j:Row)=>role==='owner'?j.owner_id===state.user.id:intent==='my-jobs'?j.assigned_to===state.user.id||state.applications.some((a:Row)=>a.job_id===j.id&&a.user_id===state.user.id):j.status==='open'&&j.end>Date.now()/1000&&(!state.profile?.city||j.city.toLowerCase()===state.profile.city.toLowerCase()));
      say(items.length?(intent==='jobs'?tr('Вот доступные уборки. Адрес появится после назначения.'):tr('Вот ваши задания и их текущий статус.')):tr('Сейчас заданий по этому запросу нет.'),'jobs',{ids:items.map((j:Row)=>j.id),role});return;
    }
    // Уборка своего жилья (не сдаётся): заказывает только владелец.
    if(intent==='home-cleaning'||intent.startsWith('home-cleaning:')){
      if(!state.user){pending.current=intent;say(tr('Чтобы заказать уборку, войдите или создайте аккаунт.'),'auth',{intent});return;}
      // Только владелец (решение 2026-11-18): гостю и исполнителю подсказываем, где это.
      if(selectedRole!=='owner'){say(tr('Уборку своего жилья заказывают в роли владельца: «Сменить роль» → «Владелец» → «Жильё» → «Мой дом: только уборка».'));return;}
      pop(tr('Уборка дома'),'home-order',{propertyId:intent.slice(14)||undefined,requestKey:uid()});return;
    }
    // «Создать уборку» is its own sheet over the screen (2026-11-27), not a talk in the chat: the objects as short rows,
    // or straight the form when there is one object to clean.
    if(intent==='job'){
      if(!ensure('owner',intent,state))return;setActor('owner');
      const flats=cleanable(state);if(flats.length===1){run('job:'+flats[0].id,state);return;}
      pop(tr('Новая уборка'),'job-pick',{});return;
    }
    if(intent.startsWith('book:')){
      if(!ensure('guest',intent,state))return;const property=state.properties.find((p:Row)=>p.id===intent.slice(5));
      if(!property){say(tr('Жильё больше недоступно. Обновите предложения.'));return;}
      say('','stay-form',{propertyId:property.id,requestKey:uid()});return;
    }
    if(intent.startsWith('job:')){
      if(!ensure('owner',intent,state))return;const id=intent.slice(4);if(!state.ownProperties.some((p:Row)=>p.id===id)){say(tr('Жильё недоступно.'));return;}
      if(state.ownProperties.find((p:Row)=>p.id===id)?.details?.type===HOME_TYPE){pop(tr('Уборка дома'),'home-order',{propertyId:id,requestKey:uid()});return;}
      const pick=stepRef.current?.block==='job-pick';pop(tr('Новая уборка'),'job-form',{propertyId:id,pick});return;
    }
    if(intent==='bookings'||intent==='owner-bookings'){
      const role=intent==='owner-bookings'?'owner':'guest';if(!ensure(role,intent,state))return;setActor(role);
      const items=state.bookings.filter((b:Row)=>role==='owner'?b.owner_id===state.user.id:b.guest_id===state.user.id);
      say(items.length?tr('Ваши бронирования. Время Казахстана.'):tr('У вас пока нет бронирований.'),'bookings',{ids:items.map((b:Row)=>b.id),role});return;
    }
    if(intent==='demo'){if(!state.user){ensure('guest',intent,state);return;}whenFree(()=>setAsk({id:uid(),path:'demo',body:{},after:selectedRole==='owner'?'own-properties':selectedRole==='cleaner'?'jobs':'properties',title:tr('Добавить учебные данные'),note:tr('Добавлю две учебных объекта и уборку. Их увидите только вы. Реальных заездов и выплат по ним нет.')}));return;}
    if(intent==='notifications'){if(!state.user){ensure('guest',intent,state);return;}say(state.notifications.length?tr('Последние события:'):tr('Пока новых событий нет.'),'notifications');return;}
  }
  // Заказ уборки на дом. Ведётся он в кабинете владельца («Мой дом»): гостя переводим туда и открываем заказ.
  async function orderHome(body:Row,id:string){
    if(locked.current)return;locked.current=true;setBusy(true);
    try{
      setStep(v=>v&&v.id===id?{...v,error:''}:v);const result=await request('/api/home-cleaning',body,undefined,id+':home-cleaning');finish(id,result.message||tr('Заказ принят'));
      // From its own sheet: the sheet closes, the order opens as its card.
      if(stepRef.current?.id===id){setStep(null);freed();}
      if(activeRoleRef.current!=='owner')await hydrate('owner');else await load();
      say(result.message||tr('Заказ принят. Ищем исполнителя.'));
      if(result?.id)openDeal('job',result.id);
    }catch(e){
      // From its own sheet the refusal is said in the sheet, over the form, not in the chat hidden behind it.
      const fromStep=stepRef.current?.id===id;
      if(fromStep&&!(e instanceof StaleSessionError)&&!(e instanceof ApiError&&e.status===401)){if(!(e instanceof ApiError))setOnline(false);setStep(v=>v&&v.id===id?{...v,error:(e as Error).message||tr('Не получилось. Попробуйте ещё раз.')}:v);}
      else await handleError(e);
    }
    finally{locked.current=false;setBusy(false);}
  }
  // keep: the form stays open after a success (the «Правила» sheet: what the service said shows inside it).
  // quiet: the action came from ConfirmSheet. Its answer goes back to the sheet instead of the chat, and an error the
  // server explains is thrown to the sheet too, so the guest reads it where the swipe was.
  async function perform(path:string,body:Row,id:string,after?:string,keep=false,quiet=false):Promise<string|null>{
    if(locked.current)return null;locked.current=true;setBusy(true);
    // The booking sent from its check (the «review» sheet): the check stays as it is until the booking card replaces it.
    // Closing it first shrank the sheet to «Заявка отправлена», the map moved under it and then the card grew again
    // (2026-12-02, iPhone: «прокрутка перед карточкой брони»).
    const toBooking=dealRef.current==='review'&&path==='bookings'&&!keep&&!quiet;
    try{
      const result=await request('/api/'+path,body,undefined,id+':'+path+':'+(body.action||'save')+(body.expectedVersion!==undefined?':v'+body.expectedVersion:''));if(!keep&&!quiet&&!toBooking)finish(id);let opened=false;
      // A tip that is done in the listing editor opens it on the right step.
      if(result?.edit?.propertyId){await load();setPageId('overview');say('','property-editor',{id:result.edit.propertyId,step:result.edit.step},true);return null;}
      if(!quiet)say(result.message||tr('Сохранено.'));
      // Audit 2026-12-06 (12): a booking just cancelled is looked for in «Отменённые», not in «Завершённые».
      // Q-967: the owner's page has no «Отменённые»: a cancelled booking lies in «Архив», so the owner sees it went through.
      if(/^bookings\/[^/]+$/.test(path)&&body.action==='cancel')setTabPick(p=>({...p,bookings:activeRoleRef.current==='owner'?'archive':'cancelled'}));
      try{const state=await load();
        // A payment that went through is marked: the night plate, the crown and its rays (BrandMoments.tsx).
        if(path==='operations/payment-test'&&body.bookingId){const b=state?(state.bookings||[]).find((x:Row)=>x.id===body.bookingId):null;const was=(data.bookings||[]).find((x:Row)=>x.id===body.bookingId),due=was?Math.max(0,was.amount-(was.terms?.paid_amount||0))+(was.terms?.deposit>0&&was.terms?.deposit_status==='pending'?Number(was.terms.deposit):0):0;celebrate({title:tr('Оплачено'),sum:due>0?money(due):undefined,lines:b?[String(b.title||''),recordSpan(b.start,b.end),tr('ИИ-администратор пришлёт всё для заселения')].filter(Boolean):undefined});}
        // The booking just sent from its check opens as its card: the state, what happens next and the payment when it is due.
        // «Гарантия заселения»: the card follows the guest to the booking that took them instead of the first one.
        if(path==='operations/guarantee/switch'&&result?.bookingId)setDeal(d=>d&&d.kind==='booking'?{...d,id:String(result.bookingId)}:d);
        if(toBooking&&result?.id&&state){opened=true;setDeal(d=>d&&d.kind==='review'?{kind:'booking',id:result.id,after:id}:d);finish(id);scroll.current?.scrollTo({y:0,animated:false});}
        // Q-391: a cleaning just published opens as its own card («Опубликовано, ищем исполнителя»), not the list with another place's cleaning unfolded on top.
        else if(path==='jobs'&&after==='owner-jobs'&&result?.id&&state&&(state.jobs||[]).some((j:Row)=>j.id===result.id)){opened=true;openDeal('job',String(result.id));}
        else if(after&&state&&!dealRef.current)run(after,state);
        // The cleaning is paid: the last thing left to the customer is the rating, so it is asked right away.
        const paid=body.action==='record_job_payment'&&state?(state.jobs||[]).find((j:Row)=>j.id===path.split('/')[1]):null;
        if(paid&&paid.status==='completed'&&paid.assigned_to&&paid.assigned_to!==paid.owner_id&&!paid.rating)whenFree(()=>pop(tr('Оценка исполнителя'),'rate',{id:paid.id}));
        // A good rating of a home cleaning: the customer may keep this performer, so the next orders go to them first.
        const rated=body.action==='rate'&&Number(body.rating)>=4&&state?(state.jobs||[]).find((j:Row)=>j.id===path.split('/')[1]):null,ratedHome=rated?(state!.ownProperties||[]).find((p:Row)=>p.id===rated.property_id):null;
        if(rated&&ratedHome&&ratedHome.details?.type===HOME_TYPE&&!ratedHome.regular_cleaner_name&&rated.assigned_to){const ask={id:uid(),path:'operations/regular/pin',body:{propertyId:rated.property_id,cleanerId:rated.assigned_to},title:tr('Закрепить исполнителя'),subject:rated.worker?.name||ratedHome.title,note:tr('Понравилась работа? Закрепите исполнителя за домом: следующие заказы сначала придут к нему.')+' '+tr('Его «да» сразу назначает его на уборку. Открепить можно в карточке дома.')};whenFree(()=>setAsk(ask));}
      }catch(e){await handleError(e);}
      // The booking card did not open (no id, the reload failed): the check is closed as before.
      if(toBooking&&!opened)finish(id);
      return String(result?.message||tr('Готово'));
    }catch(e){/* The sheet says the server's refusal and a lost connection (the action may have gone through) where the swipe was. */if(quiet&&!(e instanceof StaleSessionError)&&!(e instanceof ApiError&&e.status===401)){if(!(e instanceof ApiError))setOnline(false);throw e;}await handleError(e);return null;}
    finally{locked.current=false;setBusy(false);}
  }
  // The action of a step sheet: the answer shows in the sheet for a moment and the sheet closes; a refusal stays in it.
  async function stepAct(path:string,body:Row,after?:string){
    const id=stepRef.current?.id;setStep(v=>v&&v.id===id?{...v,error:'',info:''}:v);
    try{const said=await perform(path,body,id||uid(),after,false,true);if(said===null)return;
      setStep(v=>v&&v.id===id?{...v,done:said}:v);setTimeout(()=>{if(stepRef.current?.id===id){setStep(null);freed();}},1400);}
    catch(e){setStep(v=>v&&v.id===id?{...v,error:(e as Error).message||tr('Не получилось. Попробуйте ещё раз.')}:v);}
  }
  // From a step sheet its action goes there; from the chat (the AI administrator's own cards) it goes as before.
  const act=(m:Message,path:string,body:Row,after?:string)=>m.id===stepRef.current?.id?void stepAct(path,body,after):void perform(path,body,m.id,after);
  // A side message from a step sheet («Есть проблема» while cleaning): said in the sheet, the sheet stays.
  async function stepNote(path:string,body:Row){const id=stepRef.current?.id;try{const said=await perform(path,body,uid(),undefined,true,true);if(said!==null)setStep(v=>v&&v.id===id?{...v,info:said,error:''}:v);}catch(e){setStep(v=>v&&v.id===id?{...v,error:(e as Error).message||tr('Не получилось. Попробуйте ещё раз.')}:v);}}
  // A city left empty at sign-up is the one the phone sees the person in; the server takes its own default otherwise.
  const cityHere=()=>{const fix=getHere().fix;return fix?nearestCity(fix.point)||'':'';};
  async function authenticate(mode:string,phone:string,password:string,id:string,intent:string,name?:string,city?:string,recovery?:string){
    if(locked.current)return;locked.current=true;setBusy(true);
    try{
      const result=mode==='passkey'?await signInWithPasskey():await request('/auth/'+mode,{phone,password,...(mode==='register'?{name,city:city?.trim()||cityHere(),accept:true}:mode==='reset'?{code:recovery}:{})});/* The server still returns a backup code (the site keeps it); the app no longer shows one: a forgotten password is reset by a code in Telegram. */if(typeof result.token!=='string')throw Error(tr('Сервер не подтвердил вход.'));await saveSession(result.token);session.current=true;
      setWorkspaceRole(null);activeRoleRef.current=null;setSelectedRole(null);
      // While the last role is opening the chooser is not shown, so the map is the first thing seen after «Войти».
      // Signed in to book or to see something from the visitor map: the guest's pages open, and that goes on there.
      // A new account chooses what it came for (cleaner audit 2026-12-04: it went straight to the guest's map, the cleaner's
      // role three taps away); an account made to book goes on with the booking.
      setOpening(true);try{const state=await load();if(afterSignIn.current&&state?.user)await hydrate('guest');else if(mode!=='register')await openLastRole(state);}finally{setOpening(false);}
      // Signed in by the password: once, the offer to sign in by Face ID or a fingerprint next time.
      if(mode!=='passkey'&&result.user?.id)void offerPasskey(String(result.user.id));
    }finally{locked.current=false;setBusy(false);}
  }
  async function signOut(){
    let revoked=true;try{if(session.current)await request('/auth/logout',{});}catch{revoked=false;}
    await saveSession(null);session.current=false;setWorkspaceRole(null);activeRoleRef.current=null;setSelectedRole(null);setData(empty);setMessages([]);setFlow(null);setActor('guest');setHistoryReady(false);say(revoked?tr('Вы вышли из аккаунта.'):tr('Вы вышли на этом устройстве. Для завершения серверной сессии не хватило связи.'));
  }
  // «Выйти» and «Обновить» are buttons, not words sent to the chat (2026-11-27).
  async function logout(){if(locked.current)return;locked.current=true;setBusy(true);try{await signOut();}catch(e){await handleError(e);}finally{locked.current=false;setBusy(false);}}
  async function refresh(){if(locked.current)return;locked.current=true;setBusy(true);try{await load();}catch(e){await handleError(e);}finally{locked.current=false;setBusy(false);}}
  async function send(value=input){
    const text=value.trim();if(!text||locked.current||!ready)return;setInput('');setMessages(prev=>[...prev,{id:uid(),sender:'user' as const,text}].slice(-120));
    if(/^(стоп|отмена|начать сначала)$/i.test(text)){setFlow(null);say(tr('Остановили ввод. Чем помочь дальше?'));return;}
    if(flow){
      const q=flow.questions[flow.index];let answer:any=text;
      try{
        if(q.choices){const choice=q.choices.find(c=>c.value===text||c.label.toLowerCase()===text.toLowerCase());if(!choice)throw new Error(tr('Выберите один из показанных тарифов.'));answer=choice.value;}
        else if(q.date)answer=parseDate(text);
        else if(q.min!==undefined){answer=Number(text.replace(/\s/g,'').replace(/(?:₸|тенге|минут[аы]?)$/i,''));if(!Number.isInteger(answer)||answer<q.min||answer>(q.max||Infinity))throw new Error(tr('Напишите целое число от {min} до {max}.',{min:q.min,max:q.max}));}
        else if(text.length>(q.key==='description'?2000:q.key==='experience'?1000:q.key==='name'?100:q.key==='contact'?120:q.key==='city'?80:300))throw new Error(tr('Ответ слишком длинный. Напишите короче.'));
        const answers={...flow.answers,[q.key]:answer};
        if(q.key==='end'&&Date.parse(answer)<=Date.parse(answers.start))throw new Error(tr('Окончание должно быть позже начала. Укажите другую дату.'));
        if(q.key==='start'&&Date.parse(answer)<Date.now()-60000)throw new Error(tr('Начало должно быть в будущем. Укажите другую дату.'));
        const next={...flow,answers,index:flow.index+1};
        if(next.index<next.questions.length){setFlow(next);say(next.questions[next.index].text);}
        else{setFlow(null);say(tr('Всё собрали. Проверьте сведения перед подтверждением.'),'review',{flow:next});}
      }catch(e:any){say(e.message);}return;
    }
    locked.current=true;setBusy(true);
    try{
      if(/^выйти/i.test(text)){await signOut();return;}
      const state=session.current?await load():data;if(!state)return;
      if(/демо|учебн|пример/i.test(text)){run('demo',state);return;}
      if(/сдать|сдаю|сдавать|добав.*кварт|подключ.*кварт/i.test(text)){run('property',state);return;}
      if(/изменить.*(?:профил|анкет)/i.test(text)){run('profile',state);return;}
      if(/хочу работ|ищу работ|стать.*исполн|работать на убор/i.test(text)){run('cleaner-profile',state);return;}
      if(selectedRole==='guest'&&/нужна убор|заказать убор|уборк\S* (?:на дом|дома|квартир)|убрать(?:ся)? (?:в |у меня|дом|квартир)/i.test(text)){run('home-cleaning',state);return;}
      // Владелец: уборка своего дома, который не сдаётся. Без сдаваемых объектов любая «нужна уборка» ведёт сюда же.
      if(selectedRole==='owner'&&(/уборк\S* (?:на дом|дома|у меня дома|в мо\S+ (?:квартир|дом))|(?:сво\S+|мо\S+) (?:квартир|дом)\S* (?:для|на) уборк|только уборк|убрать(?:ся)? (?:у меня|дома|дом)/i.test(text)||/нужна убор|заказать убор|найти.*(?:уборщ|исполнител)/i.test(text)&&!state.ownProperties.some((p:Row)=>p.details?.type!==HOME_TYPE))){run('home-cleaning',state);return;}
      if(/нужна убор|создать убор|заказать убор|найти.*(?:уборщ|исполнител)/i.test(text)){run('job',state);return;}
      if(/мои квартир|мо[иё] жиль|мои объект/i.test(text)){run('own-properties',state);return;}
      if(/уборк.*(?:квартир|жиль|объект)|уборк.*моих|уборки владельца/i.test(text)){run('owner-jobs',state);return;}
      if(/мои (?:задан|отклик|уборк)|назначени/i.test(text)){run('my-jobs',state);return;}
      if(/найти убор|показать убор|доступн.*убор/i.test(text)){run('jobs',state);return;}
      if(/заявки гост|брони владельца/i.test(text)){run('owner-bookings',state);return;}
      if(/мои брон|мои заяв|заезд/i.test(text)){run('bookings',state);return;}
      if(/обзор|ближайш|что.*сегодня|что.*внимани/i.test(text)){run('workspace',state);return;}
      if(/что нового|уведомлен/i.test(text)){run('notifications',state);return;}
      if(/обновить/i.test(text)){say(tr('Данные обновлены.'),'workspace',{role:actor});return;}
      if(/помощь|что.*уме|о сервисе|как.*работ/i.test(text)){say(tr('Помогу снять жильё, подключить жильё и организовать уборку. Напишите, что нужно сделать. ИИ-администратор доступен в разделе «Чаты». Там сохраняются вопросы и ответы. Внешняя доставка и банковские платежи зависят от подключений сервиса. Важные действия подтверждаете вы.'),'help');return;}
      if(/снять|квартир|жиль|хостел|гостиниц|аренд/i.test(text)){if(!state.user){run('properties',state);return;}setActor('guest');catalog(state,'guest',text);return;}
      say(tr('Уточните вашу задачу: хотите снять жильё, сдавать жильё или работать на уборке?'),'help');
    }catch(e){await handleError(e);}finally{locked.current=false;setBusy(false);composer.current?.focus();}
  }
  // A swipe is the confirmation itself: the same request as the «Подтвердите действие» card sends, without that card.
  function swiped(path:string,body:Row,after?:string):Promise<boolean>{const id=path.split('/')[1],item=(path.startsWith('bookings/')?data.bookings:data.jobs).find((v:Row)=>v.id===id);return cardAct(path,{...body,expectedVersion:path.startsWith('bookings/')?item?.terms?.version:item?.version},after);}
  // The answer to an action on a card (a swipe, «беру эту уборку», help with a late cleaning) is a short line over the
  // screen for a moment, not a message of the administrator under the card as in a chat (2026-11-27). The card itself
  // shows the new state.
  async function cardAct(path:string,body:Row,after?:string):Promise<boolean>{
    try{const said=await perform(path,body,uid(),after,false,true);if(said)flashSay(said);return true;}
    catch(e){flashSay((e as Error).message||tr('Не получилось. Попробуйте ещё раз.'),true);return false;}
  }
  function flashSay(text:string,error=false){clearTimeout(flashTimer.current);setFlash({text,error});flashTimer.current=setTimeout(()=>setFlash(null),error?6000:3000);}
  // An action of a booking or a cleaning is confirmed on a sheet over its card (ConfirmSheet), not in the chat:
  // no «Подтвердите действие» from the administrator, no scrolling to a card under the deal (2026-11-26).
  function confirm(path:string,body:Row,title:string,after?:string,note?:string,swipe?:string){const id=path.split('/')[1],item=(path.startsWith('bookings/')?data.bookings:data.jobs).find((v:Row)=>v.id===id);setAsk({id:uid(),path,body:{...body,expectedVersion:path.startsWith('bookings/')?item?.terms?.version:item?.version},title,note,subject:item?.title,dates:item?dateSpan(Number(item.start),Number(item.end)):'',amount:item?.amount??item?.fee,after,swipe});}
  function review(m:Message){
    const f=m.payload!.flow as Flow;
    if(f.kind==='booking')return <><BookingReview flow={f} photo={m.payload!.photo} busy={busy} done={m.done} result={m.result} onConfirm={quote=>perform(f.endpoint,{...f.answers,...f.extra,expectedAmount:quote.amount,expectedPolicyVersion:quote.policy.version,acceptTerms:true},m.id,f.after)} onEdit={()=>editBooking(m,f)}/>{!!m.payload!.back&&!m.done&&!dealOpen&&<Button title={tr('Назад к вариантам')} secondary disabled={busy} onPress={backToMap}/>}</>;
    const questions=f.kind==='profile'?[...baseQuestions,...cleanerQuestions]:f.kind==='property'?propertyQuestions:f.questions;
    return <View style={s.card}><Text style={s.cardTitle}>{({profile:tr('Ваш профиль'),property:tr('Ваше жильё'),job:tr('Уборка'),report:tr('Отчёт'),confirm:tr('Подтверждение')} as Row)[f.kind]||tr('Проверьте сведения')}</Text>
      {questions.filter(q=>f.answers[q.key]!==undefined).map(q=><View key={q.key} style={s.keyval}><Text style={s.key}>{q.label}</Text><Text style={s.value}>{q.date?date(Date.parse(f.answers[q.key])/1000):String(f.answers[q.key])}</Text></View>)}
      <Button title={m.done?(m.result||tr('Сохранено')):f.kind==='property'?tr('Опубликовать жильё'):tr('Подтвердить')} disabled={busy||m.done} onPress={()=>perform(f.endpoint,{...f.answers,...f.extra},m.id,f.after)}/>
      {!m.done&&<Button title={tr('Отменить')} secondary disabled={busy} onPress={()=>{finish(m.id,tr('Отменено'));say(tr('Действие отменено. Данные не отправлены.'));}}/>}
    </View>;
  }
  function openAssistantTask(task:Row){
    if(task.kind==='setup'){run(task.intent);return;}
    if(task.kind==='property'){say(task.reason,'property-settings',{id:task.entityId});return;}
    // A booking or a cleaning opens as its own card, not as a message with a list.
    if((task.kind==='job'||task.kind==='booking')&&task.entityId){openDeal(task.kind,String(task.entityId));return;}
    say(task.reason,task.kind==='job'?'jobs':'bookings',{ids:[task.entityId],role:selectedRole});
  }
  // Actions of the map's bottom sheet that continue on another page.
  // stay: the time and guests of the search the flat was found by, so the flat's own page books the same stay.
  function openMapIntent(intent:string,stay?:MapStay){
    scrollMessage.current=null;
    if(intent==='add-property'){setPageId('properties');run('property');return;}
    if(intent==='job'||intent.startsWith('job:')){run(intent);return;}
    // Q-786: the row «Гость сообщил о проблеме · ответьте» opens the answer at once, not the card with the answer in «•••».
    if(intent.startsWith('answer-guest:')){const id=intent.slice(13),b=(data.bookings||[]).find((x:Row)=>x.id===id),issue=b?guestIssues(data.administrator?.issues,[b],userId||'')[0]?.issue:undefined;if(issue)answerGuest(id,issue);else openDeal('booking',id);return;}
    if(intent==='home-cleaning'||intent.startsWith('home-cleaning:')){run(intent);return;}
    if(!intent.startsWith('property:'))return;
    const id=intent.slice(9);
    if(!data.properties.some((p:Row)=>p.id===id)){setPageId('catalog');return;}
    setPageId('overview');say(placeSaid(data.properties.find((p:Row)=>p.id===id)?.details?.type),'properties',{ids:[id],mode:'guest',back:true,...(stay?{stay}:{})});
  }
  // «Забронировать» in the map's results: the dates and guests are chosen there, so the guest goes straight to the check of the request.
  function bookFromMap(found:Row,stay:MapStay){
    scrollMessage.current=null;setPageId('overview');
    if(!ensure('guest','bookings'))return;
    const property=data.properties.find((p:Row)=>p.id===found.id)||found;
    // A stay kept from an earlier visit may already be behind: the dates are asked again instead of sending the past.
    if(Date.parse(stayISO(stay).start)<Date.now()){run('book:'+property.id);return;}
    // A car place with services (2026-11-28): the guest picks the service first, and its minutes give the end.
    if(isAuto(property.details?.type)&&servicesOf(property.details).length){const at=(v:string)=>Math.floor(Date.parse(v)/1000),when=stayISO(stay);setDeal(null);say('','stay-form',{propertyId:property.id,requestKey:uid(),initial:{mode:'hourly',start:at(when.start),end:at(when.end),guests:1}});return;}
    const next:Flow={kind:'booking',questions:[],index:0,answers:{billingMode:stay.mode,...stayISO(stay),guests:stay.guests,...(stay.occasion?{occasion:stay.occasion}:{})},endpoint:'bookings',after:'bookings',role:'guest',extra:{propertyId:property.id,requestKey:uid()}};
    // The check of the booking is a sheet of its own: one card, the map behind it, nothing of the earlier talk.
    setDealCover(0);setDeal({kind:'review',id:property.id,after:messages.length?messages[messages.length-1].id:''});
    setActor('guest');say('','review',{flow:next,back:true,photo:found.photos?.[0]||property.photos?.[0]});
  }
  // From a flat or a booking check opened on the map: back to the map, where the list of found flats is kept.
  const backToMap=()=>{scrollMessage.current=null;setPageId('map');};
  // «Изменить» on the check of a booking (any kind: a home, a bath, a hall, a cafe) opens the request form with the same
  // stay, guests and occasion: the tariff, the day and the time are chosen by buttons, not typed in the chat (2026-11-27).
  const editBooking=(m:Message,f:Flow)=>{
    finish(m.id,tr('Изменено'));setDeal(null);const a=f.answers,at=(v:unknown)=>{const t=Date.parse(String(v||''));return Number.isFinite(t)?Math.floor(t/1000):undefined;};
    say('','stay-form',{propertyId:f.extra?.propertyId,requestKey:uid(),initial:{mode:a.billingMode,start:at(a.start),end:at(a.end),guests:Number(a.guests)||undefined,occasion:a.occasion}});
  };
  // The editor of a place or its «Правила» closes one way from «‹», «✕», Android's back and the scrim: the form is
  // finished; from «Моё жильё» the list comes back (the editor's changes in it), otherwise the map (the scrim always goes to the map).
  const closeEdit=(m:Message,toMap=false)=>{const editor=m.block==='property-editor';finish(m.id,editor?tr('Изменения сохранены'):tr('Готово'));
   if(pageId==='properties'&&!toMap){if(editor)void load().then(state=>{if(state)catalog(state,'owner');});return;}
   if(editor)void load();backToMap();};
  // A deal opened from a list (Мои брони, Заявки, Уборки) goes back to that list by «‹» in the head of its sheet.
  const stayCheckOf=(id:string)=>(data.approvals||[]).find((c:Row)=>c.id==='stay-check:'+id&&c.canDecide) as Approval|undefined;
  const openDeal=(kind:'booking'|'job',id:string)=>{dealFrom.current=['map','overview','account','chats'].includes(pageId)?'':pageId;scrollMessage.current=null;setDealCover(0);setDeal({kind,id,after:messages.length?messages[messages.length-1].id:''});setPageId('overview');scroll.current?.scrollTo({y:0,animated:false});};
  const openPage=(id:string)=>{scrollMessage.current=null;setPageId(id);};
  // The button under an answer of the AI administrator (lib/assistant-screens.ts): it leaves the chat for that screen.
  const openScreen=(id:string)=>{setChatsActive(false);scrollMessage.current=null;
    if(id==='notices'||id==='money'||id==='autopilot'||id==='invite'||id==='profile'||id==='settings'||id==='safety'){setMenuStart(id);setPageId('account');return;}
    if(id==='add-property'||id==='job'||id==='home-cleaning'){openMapIntent(id);return;}
    setPageId(id);};
  let accountRoles:Role[]=[];try{accountRoles=JSON.parse(data.profile?.roles||'[]');}catch{}
  function renderAssistantBrief(){const brief=data.assistantBrief;if(!brief)return null;return <View style={s.card}><Text style={s.eyebrow}>{tr('ПЛАН АССИСТЕНТА')}</Text><Text style={s.cardTitle}>{brief.summary}</Text>{brief.tasks.map((task:Row)=><View key={task.id} style={s.event}><Text style={s.eventTitle}>{task.title}</Text><Text style={s.meta}>{task.reason}</Text><Button title={tr('Открыть задачу')} secondary disabled={busy} onPress={()=>openAssistantTask(task)}/></View>)}<Text style={s.meta}>{tr('Сроки и согласования проверяются сервером. Внешние каналы подключаются отдельно.')}</Text></View>;}
  function approval(id:string,m:Message){const card=(data.approvals||[]).find((c:Row)=>c.id===id);const reportOf=card?.kind==='report'&&card.canDecide?card.entityId:'';
   // Q-320: after a stay the damage is most often the guest's; that one is decided in the booking (deposit), and the
   // complaint against the cleaner is named for what it is.
   const stayOf:string=reportOf?String(data.jobs.find((j:Row)=>j.id===reportOf)?.booking_id||''):'';
   // A closed card leaves the feed: the decision's own answer is already said below it, and the card of the booking or
   // job shows the result, so no line that reads like an error stays behind.
   // The acceptance of a cleaning: the performer's photos are looked at before the decision, and damage is reported from here.
   return card?<Fragment key={card.id+card.revision}><ApprovalCard before={!!reportOf&&<View style={{gap:8,marginBottom:8}}><JobPhotoPair jobId={reportOf} role="owner" readOnly/></View>} card={card} busy={busy} onDecide={body=>act(m,'approvals',body)} after={!!reportOf&&<View style={{marginTop:8,gap:8}}>{!!stayOf&&<Button title={tr('Ущерб от гостя')} secondary disabled={busy} onPress={()=>openDeal('booking',stayOf)}/>}<Button title={stayOf?tr('Ущерб по вине исполнителя'):tr('Сообщить об ущербе')} secondary disabled={busy} onPress={()=>pop(tr('Ущерб'),'damage',{id:reportOf})}/></View>}/></Fragment>:null;}
  // «На карте» on a booking, a cleaning, an object or a chat: the home map opens on its pin (MapHome, map-memory.ts).
  // The map stays mounted under the sheets, so a new target starts it afresh (mapSeq): it aims once, when it opens.
  // A line of the AI journal opens what it is about, if this person still has it: the card of the booking or of the
  // cleaning (with «На карте» on it), the home on the map, the chat.
  const openEntry=(open:{kind:'booking'|'job'|'property'|'room';id:string})=>{
   if(open.kind==='room')return()=>{setChatInitial({roomId:open.id});setPageId('chats');};
   if(open.kind==='property')return onMap('property',open.id);
   const list:Row[]=open.kind==='job'?data.jobs:data.bookings;
   return list.some(r=>r.id===open.id)?()=>openDeal(open.kind as 'booking'|'job',open.id):undefined;
  };
  const routeTo=(id:string)=>()=>{setDeal(null);setRouteAsk({id,n:Date.now()});setChatsActive(false);scrollMessage.current=null;setPageId('map');};
  const onMap=(kind:MapTarget['kind'],id:string)=>selectedRole&&targetPin(selectedRole,{kind,id},data)?()=>{setMapTarget({kind,id});setMapSeq(v=>v+1);setChatsActive(false);scrollMessage.current=null;setPageId('map');}:undefined;
  function block(m:Message){
    const payload=m.payload||{};
    if(m.block==='approval')return approval(payload.id,m);
    if(m.block==='assistant-brief')return renderAssistantBrief();
    // «Правила» stay open after a save and close only by «‹», «✕» or the scrim; from «Моё жильё» they close back to the list.
    // Only the open one is a sheet: an older one left in «История» is the card it was.
    if(m.block==='property-settings'){const property=data.ownProperties.find((p:Row)=>p.id===payload.id),sheet=m===editMsg,close=()=>closeEdit(m);if(m.done)return <Text style={s.meta}>{m.result||tr('Готово')}</Text>;return property?<PropertyControl key={property.id+':'+property.policy.version} property={property} busy={busy} onSave={body=>perform('properties/'+property.id+'/policy',body,m.id,undefined,sheet)} upcoming={upcomingStays(data.bookings,property.id,data.serverTime||Date.now()/1000)} onReadiness={body=>perform('properties/'+property.id+'/readiness',body,m.id,undefined,sheet)} note={sheet?editNote:undefined} onBack={sheet?close:undefined} onClose={sheet?close:undefined} onPrices={()=>{setPageId('overview');say('','property-editor',{id:property.id,step:'prices'},true);}}/>:null;}
    if(m.block==='workspace'){
      const target=payload.role||actor,workspace=data.workspaces?.[target];
      if(!workspace)return <View style={s.card}><Text style={s.meta}>{tr('Обновите данные, чтобы увидеть ближайшие события.')}</Text><Button title={tr('Обновить')} secondary disabled={busy} onPress={()=>{void refresh();}}/></View>;
      return <OverviewBoard workspace={workspace} approvals={data.approvals||[]} data={data} now={data.serverTime||Math.floor(Date.now()/1000)} busy={busy} onDecide={body=>perform('approvals',body,uid())} onOpen={(kind,id)=>openDeal(kind,id)}/>;
    }
    if(m.block==='auth')return session.current?<Text style={s.meta}>{tr('Вход выполнен.')}</Text>:<Auth key={m.id} busy={busy} onSubmit={(mode,phone,password,name,city,recovery)=>authenticate(mode,phone,password,m.id,payload.intent,name,city,recovery)}/>;
    if(m.block==='review')return review(m);
    if(m.block==='stay-form'){const property=data.properties.find((p:Row)=>p.id===payload.propertyId);return property?<StayRequest property={property} initial={payload.initial} busy={busy} done={m.done} result={m.result} onQuote={body=>request('/api/quote',body)} onSlots={body=>request('/api/service-slots',body)} onConfirm={body=>perform('bookings',{...body,requestKey:payload.requestKey},m.id,'bookings')}/>:<Text style={s.meta}>{tr('Жильё больше недоступно.')}</Text>;}
    if(m.block==='job-form'){const property=data.ownProperties.find((p:Row)=>p.id===payload.propertyId);return property?<CleaningRequest property={property} gap={cleaningGap(data.bookings||[],property.id,data.serverTime||Math.floor(Date.now()/1000))} busy={busy} done={m.done} result={m.result} onSubmit={body=>act(m,'jobs',body,'owner-jobs')}/>:<Text style={s.meta}>{tr('Жильё недоступно.')}</Text>;}
    if(m.block==='job-pick'){const flats=cleanable(data);return <SheetPane>{flats.length?<Text style={s.meta}>{tr('Для какого объекта?')}</Text>:<Text style={s.text}>{tr('Сначала добавьте жильё, и уборку можно будет заказать.')}</Text>}{flats.map((p:Row,i:number)=><PopRow key={p.id} title={String(p.title||tr('Объект'))} value={[p.district,p.city].filter(Boolean)[0]} disabled={busy} last={i===flats.length-1} onPress={()=>run('job:'+p.id)}/>)}{!flats.length&&<PopRow icon="plus" title={tr('Добавить жильё')} last onPress={()=>{closeStep();setPageId('properties');run('property');}}/>}</SheetPane>;}
    if(m.block==='home-order')return m.done?null:<HomeCleaningOrder places={(data as Row).homePlaces||[]} deals={(data as Row).homeDeals||[]} city={data.profile?.city||'Павлодар'} propertyId={payload.propertyId} initial={payload.initial} busy={busy} done={m.done} result={m.result} onSubmit={body=>orderHome({...body,requestKey:payload.requestKey},m.id)}/>;
    if(m.block==='confirm')return <View style={s.card}><Text accessibilityRole="header" style={s.cardTitle}>{payload.title}</Text><Text style={s.text}>{payload.subject||tr('Подтверждение действия')}</Text>{!!payload.note&&<Text style={s.text}>{payload.note}</Text>}<Text style={s.meta}>{payload.dates}{payload.amount!==undefined?' · '+money(payload.amount):''}</Text>{m.done?<Button title={m.result||tr('Действие закрыто')} disabled onPress={()=>{}}/>:<SwipeConfirm label={tr('Проведите: {what}',{what:String(payload.title||tr('подтвердить')).charAt(0).toLowerCase()+String(payload.title||tr('подтвердить')).slice(1)})} disabled={busy} onConfirm={()=>perform(payload.path,payload.body,m.id,payload.after)}/>}{!m.done&&<Button title={payload.body?.action==='cancel'?tr('Не отменять'):tr('Отменить')} secondary disabled={busy} onPress={()=>finish(m.id,tr('Отменено'))}/>}</View>;
    if(m.block==='help')return <View style={s.suggestions}>{[tr('Хочу снять жильё'),tr('Хочу сдать жильё'),tr('Хочу работать на уборке'),tr('Мои брони'),tr('Что нового')].map(t=><Button key={t} title={t} secondary disabled={busy} onPress={()=>send(t)}/>)}</View>;
    if(m.block==='property-quick')return m.done?<Text style={s.meta}>{m.result||tr('Готово')}</Text>:<PropertyQuick onReady={id=>request('/api/properties/'+id+'/readiness',{readiness:'ready',inspected:true},undefined,undefined,'owner').then(r=>{void load();return r;})} city={data.profile?.city||'Павлодар'} onUnderstand={text=>request('/api/operations/listing/understand',{text},undefined,undefined,'owner')} onPriceHint={body=>request('/api/operations/listing/price-hint',body,undefined,undefined,'owner')} onClassGuess={body=>request('/api/operations/listing/class-guess',body,undefined,undefined,'owner')} onClass={body=>request('/api/operations/listing/class',body,undefined,undefined,'owner')} onTop={()=>{const y=messageY.current[m.id];if(y!==undefined)scroll.current?.scrollTo({y:Math.max(0,y-12),animated:true});}} onHome={ask=>{finish(m.id,tr('Перешли к заказу уборки'));pop(tr('Уборка дома'),'home-order',{requestKey:uid(),...(ask?{initial:ask}:{})});}} onSave={body=>request('/api/listings',body)} onUpdate={(id,body)=>request('/api/listings/'+id,body)} call={(path,body)=>request('/api/operations/'+path,body,undefined,undefined,'owner')} onGuestMode={body=>request('/api/operations/matching/preference',body,undefined,undefined,'owner')} onReview={body=>request('/api/operations/reviews/request',body,undefined,undefined,'owner')} onPlace={body=>request('/api/operations/map/place',body,undefined,undefined,'owner')} onClose={()=>finish(m.id,tr('Добавление отменено'))} onMap={async()=>{finish(m.id,tr('Жильё добавлено'));await load();setPageId('map');}} onPin={async id=>{finish(m.id,tr('Жильё добавлено'));await load();say('','property-editor',{id,step:'place'},true);}} onDone={async saved=>{finish(m.id,tr('Жильё добавлено'));const state=await load();say(saved.message);catalog(state,'owner');}}/>;
    // The editor is only ever the sheet; one left open in «История» (Android's back, a push) opens again as a new sheet.
    if(m.block==='property-editor'){const property=data.ownProperties.find((p:Row)=>p.id===payload.id);if(m.done||!property)return <Text style={s.meta}>{m.result||tr('Форма закрыта')}</Text>;
     if(m!==editMsg)return <View style={{gap:8}}><Text style={s.meta}>{tr('Изменение жилья')}: {property.title}</Text><Button title={tr('Открыть')} secondary disabled={busy||!!flow} onPress={()=>{finish(m.id,tr('Форма закрыта'));setPageId(pageId==='properties'?'properties':'overview');say('','property-editor',{id:property.id,step:payload.step},true);}}/></View>;
     return <PropertyEdit key={property.id} property={property} bookings={data.bookings||[]} step={payload.step} onOpenBooking={id=>{closeEdit(m);openDeal('booking',id);}} onOpenHall={async id=>{finish(m.id,tr('Изменения сохранены'));await load();say('','property-editor',{id},true);}} call={(path,body)=>request('/api/operations/'+path,body,undefined,undefined,'owner')} onClose={()=>closeEdit(m)} onReview={body=>request('/api/operations/reviews/request',body,undefined,undefined,'owner')} onRemove={async()=>{const r=await request('/api/listings/'+property.id+'/remove',{},undefined,undefined,'owner');finish(m.id,r?.message||tr('Жильё удалено'));const state=await load();if(pageId==='properties'){if(state)catalog(state,'owner');}else{say(r?.message||tr('Жильё удалено'));backToMap();}}} onSave={async body=>{const r:Row=await request('/api/listings/'+property.id,body);const state=await load();const fresh=state?.ownProperties?.find((p:Row)=>p.id===property.id);return fresh&&r?.message?{...fresh,save_message:String(r.message)}:fresh;}}/>;}
    // The owner's own objects are short cards («Моё жильё»); the page's own list carries «Добавить жильё» on top.
    if(m.block==='properties'&&payload.mode==='owner')return <OwnProperties properties={payload.ids.map((id:string)=>data.ownProperties.find((p:Row)=>p.id===id)).filter(Boolean)} bookings={data.bookings} busy={busy} onAdd={m.id==='page-properties'?()=>run('property'):undefined} onHome={m.id==='page-properties'?()=>openMapIntent('home-cleaning'):undefined} onEdit={id=>say('','property-editor',{id},true)} onSettings={id=>say(tr('Правила и готовность жилья.'),'property-settings',{id},true)} onCleaning={id=>run('job:'+id)} onMap={id=>onMap('property',id)} onResend={async p=>{const r=await request('/api/operations/reviews/request',{propertyId:p.id,reference:(p.published?'Проверка нового адреса':'Показать гостям после проверки')+': «'+p.title+'»'},undefined,undefined,'owner');await load();return r;}}/>;
    // D-042: «Избранное» is a list of rows; a tap opens the home's page as before.
    if(m.block==='properties'&&m.id==='page-catalog'&&catalogFav&&payload.mode==='guest')return <FavoriteList properties={payload.ids.map((id:string)=>data.properties.find((p:Row)=>p.id===id)).filter(Boolean)} stayOf={p=>searchedStay(userId,p)} onOpen={p=>openMapIntent('property:'+p.id,searchedStay(userId,p))} onHeart={p=>void favorites.toggle(p.id).then(text=>{if(text)say(text);})} onMap={payload.ids.length?onMap('property',payload.ids[0]):undefined}/>;
    if(m.block==='properties')return <View>{payload.ids.map((id:string)=>{const p=[...data.properties,...data.ownProperties].find((p:Row)=>p.id===id);if(!p)return null;const stay:MapStay|undefined=payload.mode==='guest'?payload.stay||(selectedRole==='guest'&&!p.demo_owner?searchedStay(userId,p):undefined):undefined;return <PropertyListing key={id} bar={m===placeMsg} property={p} host={stay?.host??p.host??undefined} owner={payload.mode==='owner'} chooseTitle={stay?tr('Забронировать'):payload.mode==='job'?tr('Убрать здесь'):undefined} onChoose={()=>stay?bookFromMap(p,stay):run((payload.mode==='owner'||payload.mode==='job'?'job:':'book:')+id)} onEdit={()=>say('','property-editor',{id},true)} onSettings={()=>say(tr('Полномочия и готовность жилья.'),'property-settings',{id},true)} onMap={onMap('property',id)} {...(payload.mode==='guest'&&selectedRole==='guest'&&!p.demo_owner?{favorite:favorites.mine.favorites.includes(id),onFavorite:()=>void favorites.toggle(id).then(text=>{if(text)say(text);})}:{})}{...(payload.mode==='guest'&&!p.demo_owner&&Number(p.published)!==0?{onShare:()=>void shareStay(p,API_URL,stay)}:{})}/>;})}{!payload.ids.length&&<Button title={payload.mode==='guest'?tr('Посмотреть учебный пример'):tr('Добавить жильё')} secondary disabled={busy} onPress={()=>send(payload.mode==='guest'?tr('Покажи учебный пример'):tr('Хочу сдать жильё'))}/>}</View>;
    if(m.block==='bookings')return <View>{payload.role==='owner'&&m.id==='page-bookings'&&tabNow==='new'&&<OwnerResponses autopilot={(job,apps)=>autopilotPick(data,job,apps,data.serverTime||Date.now()/1000)} rows={ownerResponses(data,userId||'',data.serverTime||Date.now()/1000)} approvals={data.approvals||[]} busy={busy} onDecide={body=>perform('approvals',body,uid())} onOpen={id=>openDeal('job',id)}/>}{payload.role==='owner'&&m.id==='page-bookings'&&tabNow==='new'&&payload.ids.length>0&&ownerResponses(data,userId||'',data.serverTime||Date.now()/1000).length>0&&<Text accessibilityRole="header" style={s.groupTitle}>{tr('Заявки гостей')}</Text>}{(m.id==='page-bookings'&&guestGroups?(ids:string[])=>ids.map((id,i)=>{const b=data.bookings.find((x:Row)=>x.id===id),g=b?guestGroupOf(b):'',was=i>0?data.bookings.find((x:Row)=>x.id===ids[i-1]):null;/* D-087: «Впереди · N», and the stays to rate under «Оцените проживание». */const n=ids.filter(x=>{const y=data.bookings.find((z:Row)=>z.id===x);return !!y&&guestGroupOf(y)===g;}).length;return {id,title:g&&(!was||guestGroupOf(was)!==g)?{now:tr('Сейчас')+' · '+n,ahead:tr('Впереди')+' · '+n,rate:tr('Оцените проживание'),past:tr('Прошлые'),cancelled:tr('Отменённые')}[g as 'ahead']:''};}):m.id==='page-bookings'&&tabNow==='archive'?byMonth:byTime)(payload.ids,data.bookings).map(({id,title}:{id:string;title:string},i:number,list:{id:string}[])=>{
      const b=data.bookings.find((b:Row)=>b.id===id);if(!b)return null;
      // D-049: a stay to rate is a row with stars; «Прошлые» is one folding row in place of its title.
      const gNow=m.id==='page-bookings'&&guestGroups?guestGroupOf(b):'',foldHead=(gNow==='past'||gNow==='cancelled')&&!!title&&(gNow==='past'||!pastCount.past),nextB=data.bookings.find((x:Row)=>x.id===list[i+1]?.id);const owner=b.owner_id===userId&&payload.role==='owner';
      const expired=b.status==='expired',confirmed=b.status==='confirmed',started=b.start<=data.serverTime,rest=Math.max(0,b.amount-(b.terms?.paid_amount||0)),owed=payDue(b,data.serverTime||Date.now()/1000),left=owed.left,depositDue=owed.deposit,missed=!owner&&missedStay(b,data.serverTime||Date.now()/1000),due=missed?0:owed.sum,guests=Number(b.guests)||1,closed=['cancelled','expired','completed'].includes(b.status),returned=(Number(b.terms?.refunded_amount)||0)+(Number(b.terms?.deposit_returned_amount)||0),okBack=Number(b.terms?.back_confirmed)||0,backNew=Math.max(0,returned-okBack),moneyMoved=(Number(b.terms?.paid_amount)||0)+returned+(Number(b.terms?.deposit_received_amount)||0)>0||!!b.terms?.payment_reported_at||!!b.terms?.deposit_reported_at||Number(b.receipts)>0,toldSum=(b.terms?.payment_reported_at?Number(b.terms.payment_reported_amount)||0:0)+(b.terms?.deposit_reported_at?Number(b.terms.deposit_reported_amount)||0:0);
      // The stay is over and the guest never came, never paid, never said so (Q-062): «Гость не приехал» is the owner's main step,
      // not the swipe «получено» for money that never came.
      const guestIssue=owner?guestIssues(data.administrator?.issues,[b],userId||'')[0]?.issue:undefined;
      const noShowNow=owner&&confirmed&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&!b.terms?.payment_reported_at&&!b.terms?.deposit_reported_at&&(b.end<=data.serverTime||/* Q-424: a paid stay whose guest has not come by the time a no-show can be marked: «Гость не приехал» first, not the deposit of a guest who is not there. */(Number(b.terms?.paid_amount)>0&&data.serverTime>=noShowOpensAt({start:b.start,arrival_eta:b.terms?.arrival_eta,billing_mode:b.terms?.billing_mode})))&&b.end+NO_SHOW_AFTER>data.serverTime;
      const clock=data.serverTime||Date.now()/1000,inside=!!b.terms?.actual_checkin&&!b.terms?.actual_checkout,guideNow=!owner&&confirmed&&!missed&&!b.terms?.actual_checkout&&!b.terms?.checkout_reported_at,guideFirst=guideNow&&b.payment_status==='owner_verified'&&!b.terms?.actual_checkin,guideAt=Math.min(b.start,Number(b.terms?.early_checkin_at)||b.start)-3600,guideWait=b.terms?.actual_checkin?'':b.payment_status!=='owner_verified'||b.terms?.deposit_status==='pending'?(/* Q-994: nothing owed yet (pay on site) is not «a transfer on check». */(payDue(b,clock).sum>0&&payDue(b,clock).reported)||b.terms?.payment_reported_at||b.terms?.deposit_reported_at?tr('Откроется, когда владелец подтвердит перевод'):tr('Откроется после оплаты на месте')):clock<guideAt?tr('Инструкция откроется {when}',{when:recordSpan(guideAt)}):'',asked=(b.changes||[]).some((c:Row)=>c.status==='pending');
      // «Как гость оставил жильё?» after checkout; the guest's own photos of the home while staying (lib/stay-handover.ts).
      // Q-680: «у двери» with the transfer on the owner's check is not inside yet: no photos of the home, one line «Сообщили в …».
      const doorWait=!owner&&confirmed&&!b.terms?.actual_checkin&&!!b.terms?.checkin_reported_at&&!!b.terms?.payment_reported_at&&b.payment_status!=='owner_verified';
      const handed=handoverState(b as Parameters<typeof handoverState>[0],clock),shooting=!owner&&confirmed&&!doorWait&&!!(b.terms?.actual_checkin||b.terms?.checkin_reported_at)&&!b.terms?.actual_checkout&&!b.terms?.checkout_reported_at;
      const changes=<BookingChanges key={b.id+':'+b.terms?.version} booking={b} capacity={Number([...data.properties,...data.ownProperties].find((p:Row)=>p.id===b.property_id)?.capacity)||0} editing={changing===id} extend={!owner&&b.status==='confirmed'&&!!b.terms?.actual_checkin&&b.end<=data.serverTime} onEditing={open=>setChanging(open?id:'')} role={payload.role} busy={busy} onReview={id=>pop(tr('Новые условия'),'approval',{id:'change:'+id})} onQuote={body=>request('/api/bookings/'+id+'/change-quote',body)} onPropose={body=>{/* Q-267: the sheet closes once the proposal is saved; the card shows it is waiting. */void perform('bookings/'+id+'/changes',body,uid()).then(r=>{if(r)setChanging('');});}} onDecide={(changeId,action)=>perform('bookings/'+id+'/changes/'+changeId,{action},uid())}/>;
      // The owner answers a request right in the card: its approval decides it (concept 2026-11-25).
      const card=owner&&b.status==='requested'?(data.approvals||[]).find((c:Row)=>c.id==='booking:'+id&&c.canDecide):undefined,ask=card?{card,onDecide:(body:Row)=>perform('approvals',body,uid()),onReview:()=>pop(tr('Заявка'),'approval',{id:'booking:'+id}),payout:data.payout||null,onMethod:(page:'payout')=>{setMenuStart(page);openPage('account');},name:String(data.profile?.name||'').trim(),onSavePayout:async(body:{phone:string;recipient:string;link:string})=>!!(await perform('operations/payout',body,uid(),undefined,true))}:undefined;
      return <Fragment key={id}>{foldHead?pastFold:!!title&&!(m.id==='page-bookings'&&!guestGroups&&['done','cancelled'].includes(tabNow))&&<Text accessibilityRole="header" style={s.groupTitle}>{title}</Text>}{(card=>gNow==='rate'?<GuestRateRow booking={b} day={recordSpan(b.start,stayEnd(b)).split(',')[0]} hint={!nextB||guestGroupOf(nextB)!=='rate'} card={card} stars={<StayReview stars key={'stars:'+id} busy={busy} type={b.property_type} subject={b.title} when={recordSpan(b.start,stayEnd(b))+(Number(b.amount)>0?' · '+money(Number(b.amount)):'')} onSubmit={(rating,text)=>{/* Q-115: a low rating is about a problem: «Есть проблема» opens right after it, to the owner and the service. */void perform('operations/review',{bookingId:id,rating,text,public:true},uid()).then(done=>{if(done&&rating<=2)whenFree(()=>raiseIssue('booking',id,'guest','',undefined,text));});}}/>}/>:card)(<DealCard kind="booking" compact={m.id==='page-bookings'} startOpen={m.id==='page-bookings'&&guestGroups?guestOpen(b,clock):recordGroup(b,clock)==='now'} request={ask} item={b} role={payload.role} userId={userId||''} thread={owner?bookingThread(b,data,clock):null} line={owner?null:guestLine(b,clock,data.paymentMode)} busy={busy} onMap={onMap('booking',id)} onRoute={payload.role==='guest'&&!owner&&confirmed&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&b.start<clock+86400&&b.end>clock?routeTo(id):undefined}
        always={<>{/* Q-731: the guest's complaint stands in the owner's card, with «Ответить гостю» below. */}{owner&&!!guestIssue&&<Text style={[s.meta,{color:C.danger}]}>{tr('Гость сообщил: «{v}»',{v:issueText(guestIssue)})}</Text>}{/* The exact address right under the dates (guest audit 2026-12-02: the step said «в этой карточке», the address was folded away). */}{!owner&&confirmed&&!!b.address&&<RecordFacts rows={[[tr('Адрес'),tidyAddress(b.address),true]]}/>}{/* Q-168 (вернуть 23.12): the guest sees who cancelled, not a bare «Бронь отменена» as if it were their own. */}{!owner&&b.status==='cancelled'&&!!b.owner_cancelled&&<Text style={[s.meta,{color:C.ink}]}>{returned>0&&!b.terms?.refund_confirmed_at?tr('Отменил владелец. Проверьте возврат и проведите ниже; другое жильё — в «Ещё».'):!returned&&ownedBack(b)>0?tr('Отменил владелец. Он должен вернуть вам {sum} в Kaspi. Когда отметит возврат, проверьте его здесь.',{sum:money(ownedBack(b))}):b.end>clock?tr('Отменил владелец. Подберите другое жильё на эти даты: кнопка ниже.'):tr('Отменил владелец.')}</Text>}{/* Q-740: the administrator hears of it only through «Не получается заселиться» (an appeal); a plain «я на месте» tells the owner. */}{doorWait&&<Text style={[s.meta,{color:C.ink}]}>{(()=>{const at={t:dateText(new Date(Number(b.terms.checkin_reported_at)*1000),{timeZone:'Asia/Almaty',hour:'2-digit',minute:'2-digit'})};return b.guarantee||(data.administrator?.issues||[]).some((i:Row)=>i.status==='open'&&i.entity_kind==='booking'&&i.entity_id===id&&i.opened_by===userId)?tr('Сообщили в {t}: владелец и администратор знают, что вы у двери. Платить заново не нужно.',at):tr('Сообщили в {t}: владелец знает, что вы на месте, и проверяет перевод. Платить заново не нужно.',at);})()}</Text>}{/* «Что будет дальше»: the whole way of the booking for the guest (lib/stay-path.ts, 2026-11-29). */}{!owner&&kindCategory(b.property_type||'apartment')==='stay'&&<StayPath booking={b} now={clock}/>}{!owner&&(stayChecked[id]||stayCheckOf(id))&&<StayCheck key={'stay-check:'+id} card={stayCheckOf(id)} said={stayChecked[id]} busy={busy} onAnswer={async body=>{const said=await perform('approvals',body,uid(),undefined,false,true);if(said)setStayChecked(v=>({...v,[id]:said}));}}/>}{!owner&&<CheckinGuarantee key={'guarantee:'+id} booking={b} stay={kindCategory(b.property_type||'apartment')==='stay'} busy={busy} replacement={b.guarantee?.replacedBy?data.bookings.find((x:Row)=>x.id===b.guarantee.replacedBy):null}
          canReport={confirmed&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&!(due>0&&owed.reported)&&!b.guarantee&&checkinOpen(b.start,data.serverTime,b.terms?.early_checkin_at)&&b.end+86400>data.serverTime}
          onReport={()=>setAsk({id:uid(),path:'bookings/'+id,body:{action:'not_let_in',expectedVersion:b.terms?.version},title:tr('Что случилось?'),choices:guaranteeChoices(),choiceKey:'reason',swipe:tr('позвать помощь'),note:kindCategory(b.property_type||'apartment')==='stay'?tr('Мы напишем владельцу и позовём его. Если он не ответит за 10 минут, предложим жильё рядом.'):tr('Мы напишем владельцу и администратору сервиса. Объекты владельца скроются, пока идёт проверка.')})}
          onPick={o=>setAsk({id:uid(),path:'operations/guarantee/switch',body:{bookingId:id,propertyId:o.propertyId,shownAmount:o.amount},title:tr('Забронировать замену'),subject:o.title,dates:date(o.start)+' → '+date(o.end),amount:o.amount,swipe:tr('забронировать'),note:o.deposit?tr('Бронь подтвердится сразу. Новому владельцу нужен депозит {sum}, он вернётся после выезда. Первую бронь отменим, её владелец вернёт вам всю оплату.',{sum:money(o.deposit)}):tr('Бронь подтвердится сразу. Первую бронь отменим, владелец вернёт вам всю оплату.')})}/>}
          {owner&&<OwnerGuarantee booking={b} stay={kindCategory(b.property_type||'apartment')==='stay'}/>}
          {payload.role==='guest'&&canRate(b,clock)&&<StayReview key={'review:'+id} busy={busy} type={b.property_type} subject={b.title} when={recordSpan(b.start,stayEnd(b))+(Number(b.amount)>0?' · '+money(Number(b.amount)):'')} onSubmit={(rating,text)=>{/* Q-115: a low rating is about a problem: «Есть проблема» opens right after it, to the owner and the service. */void perform('operations/review',{bookingId:id,rating,text,public:true},uid()).then(done=>{if(done&&rating<=2)whenFree(()=>raiseIssue('booking',id,'guest','',undefined,text));});}}/>}{/* Audit 2026-12-06 (6): the sent rating stays in the card, the row does not just vanish. */}{payload.role==='guest'&&b.status==='completed'&&Number(b.review_rating)>0&&<Text style={s.meta}>{tr('Спасибо, оценка {n} ★',{n:Number(b.review_rating)})}</Text>}{/* The deposit after the stay: when it comes back (guest audit 2026-12-02: it vanished from the card after leaving). */}{!owner&&b.status==='completed'&&Number(b.terms?.deposit)>0&&b.terms?.deposit_status==='owner_verified'&&<Text style={s.meta}>{(()=>{/* What was kept goes first: the settled mark is also set when the whole deposit is kept (lib/service.ts keep_deposit). */const sum=Number(b.terms.deposit),kept=Math.min(sum,Number(b.terms?.deposit_kept)||0),rest=sum-kept;return kept>=sum?tr('Владелец удержал депозит {sum}',{sum:money(sum)}):kept>0?(b.terms?.deposit_returned_at?tr('Из депозита владелец удержал {sum}, вернул {rest}',{sum:money(kept),rest:money(rest)}):tr('Из депозита владелец удержал {sum}, {rest} вернёт в течение 3 рабочих дней',{sum:money(kept),rest:money(rest)})):b.terms?.deposit_returned_at?(/* Q-948: until the guest checks it, the owner's mark is not a fact. */b.terms?.refund_confirmed_at?tr('Депозит {sum} возвращён',{sum:money(sum)}):tr('Депозит {sum}: владелец отметил возврат · проверьте',{sum:money(sum)})):tr('Депозит {sum}: владелец вернёт в течение 3 рабочих дней {afterLeave}',{sum:money(sum),afterLeave:wordsOf(b).afterLeave});})()}</Text>}{closed&&moneyMoved&&<View style={{gap:8}}><Receipts key={'paid-receipts:'+id} kind="booking" id={id} role={owner?'owner':'guest'} count={Number(b.receipts)||0} canAdd={!owner&&b.status!=='cancelled'&&b.payment_status!=='owner_verified'&&!returned&&!(Number(b.terms?.paid_amount)>0)} from="payment" title={owner?tr('Чек гостя'):tr('Ваш чек об оплате')}/><Receipts key={'refund-receipts:'+id} kind="booking" id={id} role={owner?'owner':'guest'} count={Number(b.receipts)||0} canAdd={owner&&returned>0} from="refund" title={tr('Чек возврата')}/></View>}{!owner&&confirmed&&due>0&&<PayTo title={payDue(b).reported?tr('Перевод на проверке'):tr('Переведите владельцу')} to={b.owner_pay} amount={due} parts={left>0&&depositDue?tr('{stay} {sum} и депозит {deposit}, он вернётся {afterLeave}',{stay:wordsOf(b).stay,sum:money(left),deposit:money(depositDue),afterLeave:wordsOf(b).afterLeave}):depositDue?tr('Депозит, он вернётся {afterLeave}',{afterLeave:wordsOf(b).afterLeave}):undefined} waiting={payDue(b).reported?tr('Вы сообщили о переводе. Владелец проверит банк и подтвердит оплату.'):undefined} missing={tr('Владелец ещё не указал, куда переводить. Спросите его в чате брони.')} note={tr('Оплата идёт владельцу напрямую, сервис её не принимает.')} change={b.pay_change} memo={guestMemo()}><Receipts key={'receipts:'+id} kind="booking" id={id} role="guest" count={Number(b.receipts)||0} canAdd from="payment" nudge={payDue(b).reported}/>{/* Q-324: inside the stay the main swipe is «я выехал», so the «I paid» of a top-up (an extension) stands right under the number. */}{!!b.terms?.actual_checkin&&!!b.owner_pay&&!payDue(b).reported&&<Button title={tr('Я перевёл {v}',{v:money(due)})} secondary disabled={busy} onPress={()=>confirm('bookings/'+id,{action:'report_paid'},tr('Сообщить владельцу, что вы перевели {v}',{v:money(due)}),undefined,tr('Потом приложите снимок чека из Kaspi: так владелец быстрее найдёт перевод.'))}/>}</PayTo>}{owner&&confirmed&&due>0&&Number(b.receipts)>0&&<Receipts key={'receipts:'+id} kind="booking" id={id} role="owner" count={Number(b.receipts)||0} title={tr('Чек гостя')} from="payment"/>}{owner&&confirmed&&due>0&&(Number(b.receipts)>0||!!b.terms?.payment_reported_at||!!b.terms?.deposit_reported_at)&&<Text style={s.meta}>{receiptMemo(data.payout)}</Text>}{owner&&confirmed&&due>0&&!data.payout?.phone&&<Pressable accessibilityRole="button" onPress={()=>{setMenuStart('payout');openPage('account');}} style={({pressed})=>[s.button,pressed&&s.disabled]}><Text style={s.buttonText}>{tr('Указать Kaspi: гость не видит, куда платить')}</Text></Pressable>}{guideFirst&&<CheckinGuide key={'guide:'+id} bookingId={id} venue={!isHome(b)} waiting={guideWait}/>}{inside&&!(!owner&&b.terms?.checkout_reported_at)&&<ActivityTimer kind="booking" item={b}/>}{changes}{owner&&handed==='ask'&&<StayHandover key={'handover:'+id} bookingId={id} kind={b.property_type} cleanerPhotos={Number(b.cleaner_photos)||0} cleanerDamage={Number(b.cleaner_damage)||0} cleanerNote={b.cleaner_note||''} checkinPhotos={Number(b.checkin_photos)||0} busy={busy} onSubmit={body=>perform('operations/handover',{bookingId:id,...body},uid())}/>}{(handed==='done'||handed==='silent')&&<Text style={s.meta}>{handoverLine(b.handover,handed==='silent',!owner,b.property_type)}</Text>}{shooting&&!Number(b.checkin_photos)&&<CheckinPhotos key={'checkin-photos:'+id} bookingId={id} count={0} venue={!isHome(b)}/>}{payload.role==='guest'&&rateClosed(b,clock)&&<Text style={s.meta}>{tr('Срок для отзыва прошёл: оценить можно в течение 14 дней после выезда.')}</Text>}</>}
        details={<><RecordFacts rows={[[tr('Гости'),guests+' '+forms(guests,'гость','гостя','гостей')],owner&&b.guest_name&&[tr('Гость'),b.guest_name],b.terms&&(owner||Number(b.terms.paid_amount)>0)&&[tr('Оплачено'),money(b.terms.paid_amount||0)+(rest>0&&!expired&&b.status!=='cancelled'?' · '+tr('остаток {sum}',{sum:money(rest)}):'')],returned>0&&(b.terms?.refund_confirmed_at?[tr('Возвращено'),money(returned)+' · '+tr('гость получил')]:[owner?tr('Возвращено'):tr('Владелец отметил возврат'),money(returned)]),/* Q-969 */!owner&&okBack>0&&backNew>0&&[tr('Вы подтвердили'),money(okBack)],['cancelled','expired'].includes(b.status)&&refundLeft(b)>0&&[tr('К возврату'),money(refundLeft(b))],b.terms&&confirmed&&!missed&&b.payment_status!=='owner_verified'&&[tr('Оплата'),b.terms.payment_reported_at?tr('перевод на проверке'):prepayLabel(prepayOf(b.terms))],b.terms&&!missed&&(b.terms?.deposit>0||b.terms?.deposit_received_amount>0)&&[tr('Депозит'),expired&&b.terms.deposit_status!=='owner_verified'?(b.terms.deposit_received_amount?tr('получено {sum}',{sum:money(b.terms.deposit_received_amount)}):tr('не требуется')):b.terms.deposit?money(b.terms.deposit)+' · '+(b.terms.deposit_status==='owner_verified'?(b.status==='cancelled'&&!b.terms?.deposit_returned_at?tr('вернёт владелец'):b.terms?.deposit_returned_at?(!owner&&!b.terms?.refund_confirmed_at?tr('владелец отметил возврат'):tr('возвращён')):tr('подтверждён владельцем')):b.terms.deposit_reported_at?tr('на проверке'):b.status==='cancelled'?tr('не нужен · бронь отменена'):tr('ожидается')):tr('не требуется')],b.readiness&&['requested','confirmed'].includes(b.status)&&!missed&&!(!owner&&(b.terms?.actual_checkin||b.terms?.checkin_reported_at))&&[isHome(b)?tr('Жильё'):tr('Объект'),isHome(b)?readinessLabels[b.readiness]:({ready:tr('Готово к приходу гостей'),occupied:tr('Гости на месте'),blocked:tr('Брони закрыты')} as Row)[b.readiness]||readinessLabels[b.readiness]],(owner||!confirmed)&&b.address&&[tr('Адрес'),b.address,true]]}/>{guideNow&&!guideFirst&&<CheckinGuide key={'guide:'+id} bookingId={id} venue={!isHome(b)} waiting={guideWait}/>}{shooting&&!!Number(b.checkin_photos)&&<CheckinPhotos key={'checkin-photos:'+id} bookingId={id} count={Number(b.checkin_photos)} venue={!isHome(b)}/>}{b.status==='completed'&&!(owner&&handed==='ask')&&(!!Number(b.checkin_photos)||!!Number(b.handover_photos))&&<StayEvidence key={'evidence:'+id} bookingId={id} kind={b.property_type} role={owner?'owner':'guest'} checkin={!!Number(b.checkin_photos)} handover={!!Number(b.handover_photos)}/>}{!inside&&<ActivityTimer kind="booking" item={b}/>}</>}
        actions={[
          !owner&&(expired||b.status==='cancelled'&&b.end>clock)&&{title:t('Подобрать другое жильё'),kind:returned>0&&!b.terms?.refund_confirmed_at?'side':'main',onPress:()=>{rebookSearch(userId||'',b);backToMap();}},
          owner&&b.status==='requested'&&{title:tr('Рассмотреть заявку'),kind:'main',onPress:()=>pop(tr('Заявка'),'approval',{id:'booking:'+id})},
          // In the order the booking allows them: the check-in is confirmed only after the payment and the deposit, and the first one is the big button.
          // Direct settlement: the guest transfers to the owner's own bank; one swipe confirms the stay and the deposit together.
          owner&&confirmed&&due>0&&{title:tr('Деньги получены · {v}',{v:money(due)}),kind:noShowNow?'side':'main',swipe:noShowNow?undefined:tr('Проведите: получено {v}',{v:money(due)}),onSwipe:()=>swiped('bookings/'+id,{action:'received'},'owner-bookings'),onPress:()=>confirm('bookings/'+id,{action:'received'},tr('Подтверждаю: {sum} от гостя получены',{sum:money(due)}),'owner-bookings',[left>0&&depositDue?tr('{stay} {sum} и депозит {deposit}.',{stay:wordsOf(b).stay,sum:money(left),deposit:money(depositDue)}):'',receiptMemo(data.payout)].filter(Boolean).join(' '))},
          owner&&confirmed&&due>0&&!!(b.terms?.payment_reported_at||b.terms?.deposit_reported_at)&&{title:tr('Перевод не пришёл'),kind:'side',onPress:()=>confirm('bookings/'+id,{action:'not_received'},tr('Сообщить гостю, что перевод не пришёл'),undefined,tr('Гость получит сообщение и сможет повторить перевод или написать вам.'))},
          // Cancelled with a transfer «на проверке»: the owner still says whether the money came (lib/service.ts receivedAfterCancel).
          owner&&b.status==='cancelled'&&toldSum>0&&{title:tr('Деньги получены · {v}',{v:money(toldSum)}),kind:'main',onPress:()=>confirm('bookings/'+id,{action:'received'},tr('Подтверждаю: {sum} от гостя получены',{sum:money(toldSum)}),'owner-bookings',tr('Бронь отменена: деньги вернутся гостю по правилам отмены.'))},
          owner&&b.status==='cancelled'&&toldSum>0&&{title:tr('Перевод не пришёл'),kind:'side',onPress:()=>confirm('bookings/'+id,{action:'not_received'},tr('Сообщить гостю, что перевод не пришёл'),undefined,tr('Гость получит сообщение. Переводить заново ему не нужно: бронь отменена.'))},
          // The flat is not marked ready and no executor cleaning is on the way (a new flat, own staff): one tap, no form.
          owner&&confirmed&&!b.terms?.actual_checkin&&['inspection','awaiting_cleaning'].includes(b.readiness)&&!cleaningBefore(data.jobs,b,b.terms?.checkin_reported_at?clock:0)&&{title:wordsOf(b).ready,kind:'main',swipe:tr('Проведите: {what}',{what:wordsOf(b).readyLow}),onSwipe:()=>swiped('properties/'+b.property_id+'/readiness',{readiness:'ready',inspected:true},'owner-bookings'),onPress:()=>confirm('properties/'+b.property_id+'/readiness',{readiness:'ready',inspected:true},tr('Подтверждаю: {what}',{what:wordsOf(b).readyLow}),'owner-bookings')},
          // Not ready and nobody cleans before this guest (the cleaning was cancelled or never ordered): order one from here
          // (lib/unready-arrival.ts tells the owner three hours before the arrival).
          owner&&confirmed&&!b.terms?.actual_checkin&&b.end>clock&&b.start-clock<=86400&&['inspection','awaiting_cleaning'].includes(b.readiness)&&!Number((data.ownProperties||[]).find((p:Row)=>p.id===b.property_id)?.own_staff)&&!cleaningBefore(data.jobs,b)&&{title:tr('Заказать уборку'),kind:'side',onPress:()=>run('job:'+b.property_id)},
          // Cleaned early: the next guest may come in now, at no extra cost (lib/arrival-shift.ts).
          owner&&confirmed&&!b.terms?.actual_checkin&&!b.terms?.early_checkin_at&&!checkinOpen(b.start,clock)&&b.start-clock<=12*3600&&b.readiness==='ready'&&b.payment_status==='owner_verified'&&b.terms?.deposit_status!=='pending'&&{title:tr('Можно заселиться раньше'),kind:'side',onPress:()=>confirm('bookings/'+id,{action:'early_checkin'},tr('Пустить гостя раньше'),undefined,(isHome(b)?tr('Гость получит сообщение, что может заселиться уже сейчас, без доплаты.'):tr('Гость получит сообщение, что может прийти уже сейчас, без доплаты.')))},
          // The cleaning runs late: ask the guest to come later. The guest accepts or declines; until then the old time holds.
          ...[30,60].map(min=>owner&&confirmed&&!b.terms?.actual_checkin&&b.start>clock&&b.start-clock<=86400&&!asked&&{title:tr('Сдвинуть {arriveLow} на {time}',{arriveLow:wordsOf(b).arriveLow,time:(min===60?tr('1 ч'):tr('{min} мин',{min}))}),kind:'side' as const,onPress:()=>confirm('bookings/'+id,{action:'shift_arrival',minutes:min},isHome(b)?tr('Попросить гостя заехать на {time} позже',{time:(min===60?tr('1 ч'):tr('{min} мин',{min}))}):tr('Попросить гостя прийти на {time} позже',{time:(min===60?tr('1 ч'):tr('{min} мин',{min}))}),undefined,tr('Гость получит предложение и ответит в карточке брони. Пока он не согласился, действует прежнее время.'))}),
          // One word is enough (2026-12-02): once the guest said «Я заселился», the owner has no second swipe; the stay starts
          // by itself when the owner confirms the money or the readiness (lib/service.ts arrivalByGuestWord).
          // Q-088: not while the place waits for a cleaning: the swipe would fail; «Заказать уборку» stands there instead.
          owner&&confirmed&&checkinOpen(b.start,data.serverTime,b.terms?.early_checkin_at)&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&!['awaiting_cleaning','cleaning','inspection'].includes(b.readiness)&&{title:tr('Подтвердить {arriveAcc}',{arriveAcc:wordsOf(b).arriveAcc}),kind:b.payment_status==='owner_verified'&&b.terms?.deposit_status!=='pending'?'main':'side',swipe:tr('Проведите: {what}',{what:wordsOf(b).guestIn.toLowerCase()}),onSwipe:()=>swiped('bookings/'+id,{action:'checkin'},'owner-bookings'),onPress:()=>confirm('bookings/'+id,{action:'checkin'},tr('Подтверждаю: {what}',{what:wordsOf(b).guestIn.toLowerCase()}),'owner-bookings')},
          // «Гость не приехал» (2026-12-02): the AI never releases a prepaid stay, the owner marks the no-show once the guest was asked.
          owner&&confirmed&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&!b.terms?.payment_reported_at&&!b.terms?.deposit_reported_at&&b.end+NO_SHOW_AFTER>data.serverTime&&data.serverTime>=noShowOpensAt({start:b.start,arrival_eta:b.terms?.arrival_eta,billing_mode:b.terms?.billing_mode})&&{title:tr('Гость не приехал'),kind:noShowNow?'main':'side',onPress:()=>confirm('bookings/'+id,{action:'no_show'},tr('Отметить неявку'),'owner-bookings',cancelLine(b.no_show_terms,true,b.terms)+'.')},
          // Q-264: while the guest's proposal waits, the answer is the owner's main step and «гость выехал» steps aside.
          owner&&confirmed&&!!(b.changes||[]).find((c:Row)=>c.status==='pending'&&c.proposer_role==='guest'&&Number(c.expires_at)>clock)&&{title:tr('Ответить гостю'),kind:'main',onPress:()=>{const c=(b.changes||[]).find((c:Row)=>c.status==='pending'&&c.proposer_role==='guest');if(c)pop(tr('Новые условия'),'approval',{id:'change:'+c.id});}},
          owner&&confirmed&&started&&!!b.terms?.actual_checkin&&{title:tr('Подтвердить {leaveLow}',{leaveLow:wordsOf(b).leaveLow}),kind:(b.changes||[]).some((c:Row)=>c.status==='pending'&&c.proposer_role==='guest'&&Number(c.expires_at)>clock)?'side':'main',swipe:tr('Проведите: {what}',{what:wordsOf(b).swipeGuestOut}),onSwipe:()=>swiped('bookings/'+id,{action:'checkout'},'owner-bookings'),onPress:()=>confirm('bookings/'+id,{action:'checkout'},tr('Подтверждаю: {swipeGuestOut}, объект свободен',{swipeGuestOut:wordsOf(b).swipeGuestOut}),'owner-bookings')},
          // «Я оплатил»: the guest has transferred the stay and the deposit to the owner; the owner checks the bank and confirms.
          // Q-263: inside (a paid extension) the money never pushes «я выехал» out of the main place.
          !owner&&confirmed&&due>0&&!owed.reported&&!b.owner_pay&&{title:tr('Спросить в чате'),kind:b.terms?.actual_checkin?'side':'main',onPress:()=>{setChatInitial({kind:'booking',entityId:id,channel:'stay'});setPageId('chats');}},
          !owner&&confirmed&&due>0&&!owed.reported&&{title:tr('Я оплатил {v}',{v:money(due)}),kind:b.owner_pay&&!b.terms?.actual_checkin?'main':'side',swipe:tr('Проведите: я оплатил {v}',{v:money(due)}),onSwipe:()=>swiped('bookings/'+id,{action:'report_paid'}),onPress:()=>confirm('bookings/'+id,{action:'report_paid'},tr('Сообщить владельцу, что вы перевели {v}',{v:money(due)}),undefined,tr('Потом приложите снимок чека из Kaspi: так владелец быстрее найдёт перевод.'))},
          // A code in a key safe or on the door opens only after the owner confirms the transfer (CheckinGuide): until then the guest
          // cannot be inside, so «я заселился» waits and «Не могу попасть» is the step (guest audit 2026-12-04, 4). An owner who meets the guest hands the keys himself.
          // Audit 2026-12-06 (4, 5): the swipe appears only when it works, 15 minutes before the arrival; until then the card's
          // line says the time of the arrival, and the row of «Мои брони» no longer names a step that cannot be taken.
          !owner&&confirmed&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&b.end>data.serverTime&&checkinOpen(b.start,data.serverTime,b.terms?.early_checkin_at)&&!(['lockbox','smartlock'].includes(String(b.checkin_method||''))&&due>0&&owed.reported)&&{title:wordsOf(b).iAmIn,kind:'main',swipe:tr('Проведите: {what}',{what:wordsOf(b).swipeIn}),onSwipe:()=>swiped('bookings/'+id,{action:'report_checkin'}),onPress:()=>confirm('bookings/'+id,{action:'report_checkin'},tr('Отметить: {swipeIn}',{swipeIn:wordsOf(b).swipeIn}),undefined,b.payment_status==='owner_verified'&&b.terms?.deposit_status!=='pending'?tr('Владельцу ничего подтверждать не нужно: он получит сообщение.'):tr('Когда владелец подтвердит оплату, всё отметится само.'))},
          // «Не получается заселиться» (one name with «Этапы брони», Q-113): at the door with a transfer still on the owner's check. The owner and the service administrator hear it at once.
          !owner&&confirmed&&!b.terms?.actual_checkin&&due>0&&owed.reported&&checkinOpen(b.start,data.serverTime,b.terms?.early_checkin_at)&&b.end>data.serverTime&&doorWait&&{title:tr('Написать владельцу'),kind:'main',onPress:()=>{setChatInitial({kind:'booking',entityId:id,channel:'stay'});setPageId('chats');}},
          !owner&&confirmed&&!b.terms?.actual_checkin&&due>0&&owed.reported&&checkinOpen(b.start,data.serverTime,b.terms?.early_checkin_at)&&b.end>data.serverTime&&!doorWait&&{title:tr('Не получается заселиться'),kind:'main',onPress:()=>confirm('bookings/'+id,{action:'door_help'},tr('Вы у двери'),undefined,tr('Владелец и администратор сервиса узнают, что вы у двери, а перевод ещё на проверке.'),tr('сообщить, что я у двери'))},
          // «Меня не заселили» is now «Не получается заселиться» on the card itself (CheckinGuarantee: a reason, a swipe, a place nearby).
          !owner&&confirmed&&!b.terms?.actual_checkin&&!b.terms?.checkin_reported_at&&lateOpen(lateStay(b),data.serverTime)&&{title:lateLabel(lateStay(b)),kind:'main',swipe:tr('Проведите: {what}',{what:lateLabel(lateStay(b)).toLowerCase()}),onSwipe:()=>swiped('bookings/'+id,{action:'report_late'}),onPress:()=>confirm('bookings/'+id,{action:'report_late'},tr('Предупредить владельца, что вы приедете на час позже; бронь сохранится')),...(lateNote(lateStay(b),data.serverTime)?{note:lateNote(lateStay(b),data.serverTime)}:{})},
          !owner&&confirmed&&started&&!missed&&!b.terms?.checkout_reported_at&&{title:tr('Сообщить {ofLeave}',{ofLeave:wordsOf(b).ofLeave}),kind:'main',swipe:tr('Проведите: {what}',{what:wordsOf(b).swipeOut}),onSwipe:()=>b.end-clock>3*3600?confirm('bookings/'+id,{action:'report_checkout'},earlyTitle(b),undefined,earlyLeave(b.end-clock),wordsOf(b).swipeOut):swiped('bookings/'+id,{action:'report_checkout'}),onPress:()=>b.end-clock>3*3600?confirm('bookings/'+id,{action:'report_checkout'},earlyTitle(b),undefined,earlyLeave(b.end-clock),wordsOf(b).swipeOut):confirm('bookings/'+id,{action:'report_checkout'},tr('Сообщить {ofLeave}',{ofLeave:wordsOf(b).ofLeave}),undefined,undefined,wordsOf(b).swipeOut)},
          // Q-412: the time to leave passed with the guest inside: «Продлить» is a row of its own, not hidden among the rest.
          b.status==='confirmed'&&!b.terms?.checkout_reported_at&&!asked&&(!owner&&!!b.terms?.actual_checkin&&b.end<=data.serverTime?{title:tr('Продлить'),kind:'side',row:true,icon:'calendar',onPress:()=>setChanging(id)}:{title:tr('Изменить даты или продлить'),kind:'side',icon:'calendar',onPress:()=>setChanging(id)}),
          // The stay passed without a check-in: the one thing left is to talk to the owner (guest audit 2026-12-04, 2).
          missed&&{title:tr('Написать владельцу'),kind:'main',onPress:()=>{setChatInitial({kind:'booking',entityId:id,channel:'stay'});setPageId('chats');}},
          {title:tr('Открыть чат'),kind:'side',icon:'messages',onPress:()=>{setChatInitial({kind:'booking',entityId:id,channel:'stay'});setPageId('chats');}},
          {title:tr('Позвонить'),kind:'side',icon:'phone',onPress:()=>{setChatInitial({kind:'booking',entityId:id,channel:'stay',key:uid(),call:true});setPageId('chats');}},
          // After a refund the guest closes the money or opens an appeal about this transfer (lib/service.ts refund_missing).
          !owner&&closed&&backNew>0&&!b.terms?.refund_confirmed_at&&{title:/* Q-943: the deposit still with the owner is said on the same line, so the guest does not take the refund for all of it. */Number(b.terms?.deposit_balance)>0?tr('Владелец вернул {v} · депозит {d} ещё у него · подтвердите возврат {v}',{v:money(backNew),d:money(Number(b.terms.deposit_balance))}):tr('Владелец вернул {v} · подтвердите',{v:money(backNew)}),kind:'main',swipe:tr('Проведите: возврат получен'),/* Q-943 (returned): the title of a swipe is not on screen; the deposit left with the owner is a line under the swipe. */note:Number(b.terms?.deposit_balance)>0?tr('Ещё {d} депозита: владелец должен вернуть',{d:money(Number(b.terms.deposit_balance))}):undefined,onSwipe:()=>swiped('bookings/'+id,{action:'refund_received'}),onPress:()=>confirm('bookings/'+id,{action:'refund_received'},tr('Подтверждаю: возврат {v} получен',{v:money(backNew)}))},
          !owner&&closed&&returned>0&&{title:tr('Деньги не пришли'),kind:'side',onPress:()=>confirm('bookings/'+id,{action:'refund_missing'},tr('Сообщить, что возврат не пришёл'),undefined,tr('Откроется обращение по этому переводу. Его увидят владелец и администратор сервиса.'))},
          // Q-799: while a refund is due the swipe «вернул гостю» stays main, the answer to the complaint is the second button.
          // Q-947: so does the deposit still with the owner after the stay: «вернул депозит» main, «Ответить гостю» second.
          owner&&!!guestIssue&&{title:tr('Ответить гостю'),kind:['cancelled','expired'].includes(b.status)&&refundLeft(b)>0||['completed','cancelled','expired'].includes(b.status)&&b.terms?.deposit_balance>0&&handed!=='ask'?'side':'main',onPress:()=>answerGuest(id,guestIssue!)},
          (confirmed||closed&&!owner&&moneyMoved||b.status==='completed'&&(owner||!!b.terms?.deposit_kept||b.handover?.verdict==='issues'))&&{title:tr('Есть проблема'),kind:'side',icon:'alert',onPress:()=>raiseIssue('booking',id,actor)},
          // The owner moved the flat after the guest booked (publication audit 2026-11-22): once a person checked the new address,
          // the guest accepts it or cancels for free; until then the card keeps the address the guest agreed to.
          !owner&&['requested','confirmed'].includes(b.status)&&b.address_change?.state==='offered'&&{title:tr('Принять новый адрес'),kind:'main',note:b.address_change.next?tr('Новый адрес: {v}',{v:b.address_change.next}):undefined,onPress:()=>confirm('bookings/'+id,{action:'address_accept'},tr('Принять новый адрес'),undefined,b.address_change.next?tr('Новый адрес: {v}. Бронь останется в силе.',{v:b.address_change.next}):tr('Бронь останется в силе. Точный адрес откроется после подтверждения брони.'))},
          ['requested','confirmed'].includes(b.status)&&!b.terms?.actual_checkin&&{title:!owner&&b.address_change?tr('Отменить бесплатно'):tr('Отменить бронь'),kind:'danger',onPress:()=>confirm('bookings/'+id,{action:'cancel'},!owner&&b.address_change?tr('Отменить бронь из-за смены адреса'):tr('Отменить бронь'),undefined,cancelLine(b.cancel_terms,owner,b.terms)+(b.status==='confirmed'&&(owner||/* Q-448: a free cancellation does not touch the guest's reliability. */!b.cancel_terms?.free)?'. '+(owner?tr('Отмена подтверждённой брони снизит вашу надёжность, её видят гости'):tr('Отмена после подтверждения снизит вашу надёжность, её видят владельцы')):'')+'.'+(/* Q-979: the cleaner on the cleaning after this stay is named before the swipe. */owner&&(data.jobs||[]).some((j:Row)=>j.booking_id===id&&!!j.assigned_to&&['assigned','in_progress'].includes(j.status))?' '+tr('На уборку после этой брони назначен исполнитель: задание снимем, он получит уведомление.'):''))},/* Q-888: the owner is told the cost of cancelling a confirmed stay as the guest is. */
          // Money after the stay or a cancellation: the owner marks each transfer in one tap, the amount is on the button.
          owner&&['cancelled','expired'].includes(b.status)&&refundLeft(b)>0&&{title:tr('Вернул гостю {v}',{v:money(refundLeft(b))}),kind:'main',swipe:tr('Проведите: вернул гостю {v}',{v:money(refundLeft(b))}),onSwipe:()=>swiped('bookings/'+id,{action:'record_refund',confirmed:true},'owner-bookings'),onPress:()=>confirm('bookings/'+id,{action:'record_refund',confirmed:true},tr('Вернул гостю {v}',{v:money(refundLeft(b))}),'owner-bookings',tr('Подтверждаю, что уже перевёл гостю эту сумму за отменённую бронь.'))},
          owner&&['completed','cancelled','expired'].includes(b.status)&&b.terms?.deposit_balance>0&&{title:tr('Вернул депозит {v}',{v:money(b.terms.deposit_balance)}),kind:handed==='ask'?'side':'main',swipe:tr('Проведите: вернул депозит {v}',{v:money(b.terms.deposit_balance)}),onSwipe:()=>swiped('bookings/'+id,{action:'record_deposit_return',confirmed:true},'owner-bookings'),onPress:()=>confirm('bookings/'+id,{action:'record_deposit_return',confirmed:true},tr('Вернул депозит {v}',{v:money(b.terms.deposit_balance)}),'owner-bookings',tr('Подтверждаю, что уже перевёл гостю депозит.'))},
          // Damage after the stay: the owner keeps a part of the deposit once, with a reason the guest sees.
          owner&&b.status==='completed'&&b.terms?.deposit_status==='owner_verified'&&b.terms?.deposit_balance>0&&!b.terms?.deposit_kept&&{title:tr('Удержать часть депозита'),kind:'side',onPress:()=>{setActor('owner');pop(tr('Удержать часть депозита'),'keep-deposit',{id,balance:b.terms.deposit_balance});}},
        ]}/>)}


      </Fragment>;
    })}{m.id==='page-bookings'&&guestGroups&&!pastOpen&&pastCount.past+pastCount.cancelled>0&&pastFold}</View>;
    if(m.block==='jobs')return <View>{(payload.role==='owner'?byTime(payload.ids,data.jobs):clashLastRows(byTime(payload.ids,data.jobs),id=>{const j=data.jobs.find((x:Row)=>x.id===id);return !!j&&j.owner_id!==userId&&!data.applications.some((a:Row)=>a.job_id===id&&a.user_id===userId&&isLiveApplication(a.status))&&!!(busyWith(j,data.jobs,userId||'')||heldBy(j,data.jobs,data.applications,userId||''));})).map(({id,title}:{id:string;title:string})=>{
      const j=data.jobs.find((j:Row)=>j.id===id);if(!j)return null;const owner=j.owner_id===userId&&payload.role==='owner',assigned=j.assigned_to===userId&&!owner;
      const applied=data.applications.some((a:Row)=>a.job_id===id&&a.user_id===userId&&isLiveApplication(a.status));
      // Q-764: a cleaning this cleaner turned down or was taken off shows the district only, as before an answer: no house, no route.
      const gone=!owner&&(j.status==='cancelled'||!assigned&&!applied&&data.applications.some((a:Row)=>a.job_id===id&&a.user_id===userId&&/* Q-874: one's own withdrawn response to a job still open keeps the street, as «Рядом» and «Подробности» show it. */!(a.status==='withdrawn'&&j.status==='open')));/* Q-980: a cancelled job has no route or address: nobody goes there. The card has no place at all then (2026-12-31 21:13): the reason is the first line under the title. */
      const busyAt=!owner?busyWith(j,data.jobs,userId||''):undefined,found=data.applications.find((a:Row)=>a.job_id===id&&a.user_id===userId),held=!owner&&!found?heldBy(j,data.jobs,data.applications,userId||''):undefined,application=found&&busyAt?{...found,busy:busyAt}:found||(held?{status:'held',held}:undefined);
      const home=j.booking_id===null&&!!homeOrderOf(j.description),hired=!!j.assigned_to&&j.assigned_to!==j.owner_id,lateDue=j.status==='cancelled'&&j.cancel_fee>0?Math.max(0,j.cancel_fee-(j.settlement_paid||0)):0,gotSum=j.status==='cancelled'?Number(j.cancel_fee)||0:Number(j.fee)||0,stars=(n:number)=>'★'.repeat(n)+'☆'.repeat(5-n);
      const clock=data.serverTime||Date.now()/1000,running=j.status==='in_progress',reported=['submitted','completed'].includes(j.status),canClaim=owner&&hired&&(j.status==='submitted'||j.status==='completed'&&(j.completed_at||0)>=clock-HOME_DAMAGE_WINDOW),thread=owner?cleaningThread(j,data,clock):assigned?jobThread(j,data,clock):null;
      // Q-323: an open appeal about this cleaning stays in its card as one line, for both sides.
      // Q-685: it stays after the acceptance too (completed), until the administrator decides: the dispute is not over with the payment.
      const issueOpen=(owner||assigned)&&['assigned','in_progress','submitted','completed'].includes(j.status)?(data.administrator?.issues||[]).find((i:Row)=>i.status==='open'&&i.entity_kind==='job'&&i.entity_id===id):null;
      const nextBox=<CleanerNextBox job={j} application={application} admission={application?.admission??data.profile?.admission} userId={userId||''} busy={busy} onRequestReview={()=>perform('operations/reviews/request',{reference:'Отклик на уборку: проверьте анкету исполнителя.'},uid())}/>;
      return <Fragment key={id}>{!!title&&!(m.id!=='page-jobs'&&m.id.startsWith('page-')&&!firstTabNow)&&<Text accessibilityRole="header" style={s.groupTitle}>{title}</Text>}<DealCard kind="job" compact={m.id.startsWith('page-')} startOpen={recordGroup(j,clock)==='now'} item={j} role={payload.role} userId={userId||''} application={application} thread={thread} busy={busy} onMap={onMap('job',id)} place={!owner&&j.status!=='cancelled'?<JobPlace job={gone?{...j,street:''}:j} fold onRoute={gone?undefined:onMap('job',id)}/>:undefined}
        always={<>{/* Q-595: «Как попасть в жильё» stays in sight next to «я на месте», not under the second «⌄». */}{assigned&&['assigned','in_progress'].includes(j.status)&&<CheckinGuide key={'access:'+id} bookingId={id} role="cleaner" venue={jobAtVenue(j)}/>}{/* Q-312: the finished job says how it ended: paid, received and rated, not an empty card. */}{assigned&&j.status==='completed'&&!!j.payment_received_at&&<Text style={[s.meta,{color:C.ink}]}>{[tr('Готово · оплата {v} получена',{v:money(gotSum)}),Number(j.rating)>0?tr('оценка {n} ★',{n:Number(j.rating)}):''].filter(Boolean).join(' · ')}{j.rating_note?' · «'+String(j.rating_note).slice(0,120)+'»':''}</Text>}{!!issueOpen&&<Text style={[s.meta,{color:C.ink}]}>{issueOpen.opened_by===userId?/* Q-724: the other side's answer is shown to the one who complained, not «ждём ответа». */(otherAnswer(issueOpen)?tr(issueOpen.opened_role==='cleaner'?(home?'Заказчик ответил: «{v}» · решает администратор':'Владелец ответил: «{v}» · решает администратор'):'Исполнитель ответил: «{v}» · решает администратор',{v:otherAnswer(issueOpen).slice(0,120)}):Number(issueOpen.with_admin)?/* Q-957: the owner kept silent, the question is the service administrator's now. */tr('Вопрос у администратора сервиса · «{v}» · ответим здесь',{v:String(issueOpen.description).split('\n')[0].slice(0,120)}):/* Q-1001: after the acceptance nobody owes an answer in the card: the appeal is with the customer and the administrator. */j.status==='completed'?tr(home?'Обращение открыто · «{v}» · у заказчика и администратора':'Обращение открыто · «{v}» · у владельца и администратора',{v:String(issueOpen.description).split('\n')[0].slice(0,120)}):tr('Обращение открыто · «{v}» · ждём ответа',{v:String(issueOpen.description).split('\n')[0].slice(0,120)})):/* Q-684: who wrote it, by the role it was opened in, not «Исполнитель сообщил» on the owner's complaint. */(issueOpen.opened_role==='owner'?tr('Владелец сообщил: «{v}»',{v:String(issueOpen.description).split('\n')[0].slice(0,120)}):tr('Исполнитель сообщил: «{v}»',{v:String(issueOpen.description).split('\n')[0].slice(0,120)}))}</Text>}{/* Q-042 (вернуть 23.12): Kaspi is asked in the card before the work, not only after the acceptance. */}{assigned&&!owner&&['assigned','in_progress','submitted'].includes(j.status)&&Number(j.fee)>0&&!data.payout?.phone&&<Pressable accessibilityRole="button" accessibilityLabel={j.status==='assigned'?tr('Перед работой: укажите Kaspi'):tr('Укажите Kaspi')} onPress={()=>{dropSheets();setMenuStart('payout');openPage('account');}} style={({pressed})=>[{minHeight:44,justifyContent:'center'},pressed&&{opacity:.6}]}><Text style={[s.meta,{color:C.ink,fontWeight:'600'}]}>{/* Q-729: once the work has started «перед работой» reads as a reproach. */j.status==='assigned'?tr('Перед работой: укажите Kaspi, сюда владелец переведёт оплату'):tr('Укажите Kaspi: сюда владелец переведёт оплату')} ›</Text></Pressable>}{/* Q-1001: the owner or the customer answers the cleaner's report right in the card, after the acceptance too. */}{!!issueOpen&&issueOpen.opened_by!==userId&&owner&&issueOpen.opened_role==='cleaner'&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Ответить исполнителю')} disabled={busy} onPress={()=>raiseIssue('job',id,'owner','',issueOpen)} style={({pressed})=>[{minHeight:44,justifyContent:'center'},pressed&&{opacity:.6}]}><Text style={[s.meta,{color:C.ink,fontWeight:'600'}]}>{tr('Ответить исполнителю')} ›</Text></Pressable>}{!!issueOpen&&issueOpen.opened_by!==userId&&assigned&&!owner&&(()=>{const answer=String(issueOpen.description||'').split('\n').filter(l=>l.startsWith('Ответ второй стороны (исполнитель')).pop()?.replace(/^Ответ второй стороны \([^)]*\):\s*/,'');
          return <>{!!answer&&<Text style={[s.meta,{color:C.ink}]}>{tr('Ваш ответ: «{v}» · у администратора сервиса',{v:answer.slice(0,120)})}</Text>}<Pressable accessibilityRole="button" accessibilityLabel={answer?tr('Дополнить ответ владельцу'):tr('Ответить на обращение владельца')} disabled={busy} onPress={()=>raiseIssue('job',id,'cleaner','',issueOpen)} style={({pressed})=>[{minHeight:44,justifyContent:'center'},pressed&&{opacity:.6}]}><Text style={[s.meta,{color:C.ink,fontWeight:'600'}]}>{answer?tr('Дополнить ответ'):tr('Ответить: ответ увидит администратор сервиса')} ›</Text></Pressable></>;})()}{owner&&j.status==='open'&&!isUnclaimed(j,Date.now()/1000)&&<ApplicantPick applications={data.applications.filter((a:Row)=>a.job_id===id&&a.status==='pending')} waiting={regularAsked(j,clock)} approvals={data.approvals||[]} busy={busy} onDecide={body=>perform('approvals',body,uid())}/>}{running&&<ActivityTimer kind="job" item={j}/>}{(owner||assigned)&&<OverdueHelp job={j} role={owner?'owner':'cleaner'} busy={busy} onAction={body=>void cardAct('jobs/'+id,body,owner?'owner-jobs':'my-jobs')}/>}{owner&&hired&&(j.status==='completed'&&j.fee>(j.settlement_paid||0)||lateDue>0)&&<PayTo title={tr('Переведите исполнителю')} to={j.cleaner_pay} amount={lateDue>0?lateDue:j.fee-(j.settlement_paid||0)} parts={lateDue>0?tr('За позднюю отмену уборки'):undefined} missing={tr('Исполнитель ещё не указал, куда переводить. Спросите его в чате уборки.')} note={tr('Оплата идёт исполнителю напрямую, сервис её не принимает.')}>{j.status==='completed'&&<Receipts key={'receipts:'+id} kind="job" id={id} role="owner" count={Number(j.receipts)||0} canAdd/>}</PayTo>}{!owner&&assigned&&j.status==='completed'&&!j.payment_received_at&&Number(j.receipts)>0&&<Receipts key={'receipts:'+id} kind="job" id={id} role="cleaner" count={Number(j.receipts)||0} title={tr('Чек заказчика')}/>}{!owner&&assigned&&j.status==='completed'&&!j.settled_at&&j.fee>0&&!data.payout&&<Text style={[s.meta,{color:C.warning}]}>{home?tr('Заказчик не видит, куда платить. Укажите номер Kaspi.'):tr('Владелец не видит, куда платить. Укажите номер Kaspi.')}</Text>}{!owner&&!thread&&nextBox}</>}
        details={<>{owner&&!!j.worker&&<View style={applicantStyles.assigned}><WorkerRow worker={j.worker} label={tr('Исполнитель')}/></View>}<RecordFacts rows={[owner&&j.description&&[tr('Что сделать'),j.description],j.address&&[tr('Адрес'),tidyAddress(j.address),true],j.report&&[tr('Отчёт'),j.report],j.status==='cancelled'&&j.cancel_fee>0&&[tr('За позднюю отмену'),money(j.cancel_fee)+(lateDue?'':tr(' · оплачено'))],!!j.rating&&[owner?tr('Ваша оценка'):home?tr('Оценка заказчика'):tr('Оценка владельца'),stars(j.rating)+(j.rating_note?' «'+j.rating_note+'»':'')]]}/>{(owner||assigned)&&hired&&reported&&<>{owner&&<><JobPhotoPair jobId={id} role="owner" readOnly/></>}<JobPhotos key={'damage:'+j.version} jobId={id} phase="damage" role={owner?'owner':'cleaner'} readOnly title={tr('Фото повреждений')}/></>}{!running&&<ActivityTimer kind="job" item={j}/>}{!owner&&!!thread&&nextBox}</>}
        actions={[
          // The payment is the main step even when the cleaner left no details (cash, a known number); asking for them is
          // second (owner audit 2026-12-04, 8: «Оплатил» was hidden under «Ещё»).
          owner&&!j.cleaner_pay&&((j.status==='completed'&&!!j.assigned_to&&j.fee>(j.settlement_paid||0))||lateDue>0)&&{title:tr('Спросить реквизиты в чате'),kind:'side',onPress:()=>{setChatInitial({kind:'job',entityId:id,channel:'cleaning'});setPageId('chats');}},
          owner&&j.status==='completed'&&!!j.assigned_to&&j.fee>(j.settlement_paid||0)&&{title:tr('Оплатил уборку {v}',{v:money(j.fee-(j.settlement_paid||0))}),kind:'main',swipe:tr('Проведите: оплатил {v}',{v:money(j.fee-(j.settlement_paid||0))}),onSwipe:()=>swiped('jobs/'+id,{action:'record_job_payment',confirmed:true},'owner-jobs'),onPress:()=>confirm('jobs/'+id,{action:'record_job_payment',confirmed:true},tr('Оплатил уборку {v}',{v:money(j.fee-(j.settlement_paid||0))}),'owner-jobs',tr('Подтверждаю, что уже перевёл исполнителю эту сумму.'))},




          // A home order cancelled after the free term: the customer owes the performer a part of the sum.
          owner&&lateDue>0&&{title:tr('Оплатил за отмену {v}',{v:money(lateDue)}),kind:j.cleaner_pay?'main':'side',swipe:tr('Проведите: оплатил за отмену {v}',{v:money(lateDue)}),onSwipe:()=>swiped('jobs/'+id,{action:'record_job_payment',confirmed:true},'owner-jobs'),onPress:()=>confirm('jobs/'+id,{action:'record_job_payment',confirmed:true},tr('Оплатил за отмену {v}',{v:money(lateDue)}),'owner-jobs',tr('Подтверждаю, что уже перевёл исполнителю эту сумму.'))},
          assigned&&lateDue>0&&{title:tr('Не получил оплату'),kind:'side',onPress:()=>confirm('jobs/'+id,{action:'issue',issue:'Исполнитель не получил '+money(lateDue)+' за позднюю отмену уборки.'},tr('Сообщить, что оплата за отмену не пришла'),'my-jobs',tr('Заказчик и администратор сервиса получат сообщение.'))},
          // After the acceptance: the rating first once the work is paid, the complaint about damage for two days.
          owner&&j.status==='completed'&&hired&&!j.rating&&{title:tr('Оценить исполнителя'),kind:j.fee>(j.settlement_paid||0)?'side':'main',onPress:()=>pop(tr('Оценка исполнителя'),'rate',{id})},
          canClaim&&!!j.booking_id&&{title:tr('Ущерб от гостя'),kind:'side',onPress:()=>openDeal('booking',j.booking_id)},
          canClaim&&{title:j.booking_id?tr('Ущерб по вине исполнителя'):tr('Сообщить об ущербе'),kind:'side',onPress:()=>pop(tr('Ущерб'),'damage',{id})},
          // Q-682: the owner can take an assigned cleaning that has not started away before its window ends (a wrong pick,
          // «не смогу» in the chat); the server allows it (overdueAction 'release'), after the window OverdueHelp says the same.
          owner&&!home&&hired&&j.status==='assigned'&&clock<Number(j.end)&&{title:tr('Найти другого исполнителя'),kind:'side',onPress:()=>confirm('jobs/'+id,{action:'release'},tr('Найти другого исполнителя'),'owner-jobs',tr('Исполнитель получит уведомление, уборка вернётся в поиск.'))},
          // The customer changes their mind: the terms are said before the confirmation (free term, then a part of the sum).
          owner&&home&&['open','assigned'].includes(j.status)&&{title:tr('Отменить уборку'),kind:'danger',onPress:()=>{const terms=homeCancel(j,clock);confirm('jobs/'+id,{action:'cancel',expectedFee:terms.fee},tr('Отменить уборку'),'owner-jobs',homeCancelLine(terms,tr('до {v}',{v:date(terms.freeUntil)})));}},
          // Accepted and still not paid by the owner: one tap opens an issue the service administrator sees too.
          // «Деньги получены»: the performer confirms the owner's direct transfer; if nothing came, the service administrator is told.
          assigned&&!owner&&!!j.settled_at&&!j.payment_received_at&&!j.guarantee&&gotSum>0&&{title:tr('Деньги получены · {v}',{v:money(gotSum)}),kind:'main',swipe:tr('Проведите: получено {v}',{v:money(gotSum)}),onSwipe:()=>swiped('jobs/'+id,{action:'payment_received'},'my-jobs'),onPress:()=>confirm('jobs/'+id,{action:'payment_received'},(j.status==='cancelled'?tr('Подтверждаю: {sum} за отмену уборки получены',{sum:money(gotSum)}):tr('Подтверждаю: {sum} за уборку получены',{sum:money(gotSum)})),'my-jobs')},
          assigned&&!owner&&!!j.settled_at&&!j.payment_received_at&&!j.guarantee&&gotSum>0&&{title:tr('Деньги не пришли'),kind:'side',row:true,onPress:()=>confirm('jobs/'+id,{action:'issue',issue:(j.booking_id?'Владелец':'Заказчик')+' отметил оплату '+money(gotSum)+(j.status==='cancelled'?' за отмену уборки':' за уборку')+', но исполнитель её не получил.'},tr('Сообщить, что деньги за уборку не пришли'),'my-jobs',j.booking_id?tr('Владелец и администратор сервиса получат сообщение.'):tr('Заказчик и администратор сервиса получат сообщение.'))},
          // Nowhere to pay yet: the way to say it is one tap away (cleaner audit 2026-12-02: «Меню, «Настройки»…» as text).
          assigned&&!owner&&j.status==='completed'&&!j.settled_at&&j.fee>0&&!data.payout&&{title:tr('Указать Kaspi'),kind:'main',onPress:()=>{dropSheets();setMenuStart('payout');openPage('account');}},
          assigned&&j.status==='completed'&&!j.settled_at&&!j.guarantee&&j.fee>(j.settlement_paid||0)&&(owner||!!data.payout)&&{title:tr('Не получил оплату'),kind:'side',onPress:()=>confirm('jobs/'+id,{action:'issue',issue:'Исполнитель не получил оплату '+money(j.fee-(j.settlement_paid||0))+' за уборку.'},tr('Сообщить, что оплата за уборку не пришла'),'my-jobs',tr('Владелец и администратор сервиса получат сообщение.'))},
          !owner&&j.status==='open'&&!applied&&!busyAt&&!held&&(!application||canReapply(application.status,application.owner_rejected,j.regular))&&{title:tr('Откликнуться'),kind:'main',swipe:tr('Проведите, чтобы откликнуться'),onPress:()=>void cardAct('jobs/'+id,{action:'apply'})},
          !owner&&j.status==='open'&&application?.status==='pending'&&{title:tr('Отозвать отклик'),kind:'side',onPress:()=>confirm('jobs/'+id,{action:'withdraw'},tr('Отозвать отклик на эту уборку'),'jobs')},
          // After guests the performer never decides that the guest left (2026-11-28): the owner or the owner's autopilot
          // confirms the checkout and the performer gets «Можно начинать». At the door the performer only says what they see.
          assigned&&j.status==='assigned'&&!!j.booking_id&&!j.checkout_confirmed&&!j.arrived_at&&clock>=j.start-1800&&{title:tr('Я на месте'),kind:'main',swipe:tr('Проведите: я на месте'),onSwipe:()=>swiped('jobs/'+id,{action:'at_door'},'my-jobs'),onPress:()=>swiped('jobs/'+id,{action:'at_door'},'my-jobs')},
          assigned&&j.status==='assigned'&&!!j.booking_id&&!j.checkout_confirmed&&!!j.arrived_at&&!j.guest_here_at&&{title:tr('Гость ещё здесь'),kind:'side',row:true,onPress:()=>confirm('jobs/'+id,{action:'guest_here'},tr('Сообщить владельцу, что гость ещё в жилье'),'my-jobs',tr('Решает владелец: подождать или отпустить вас. Его ответ придёт сюда.'))},
          // The owner's side of the same moment: one swipe frees the home, or a choice when the guest is still there.
          owner&&j.status==='assigned'&&!!j.booking_id&&!!j.assigned_to&&!j.checkout_confirmed&&(!!j.arrived_at||clock>=j.start-1800)&&{title:tr('Гость выехал'),kind:'main',swipe:tr('Проведите: гость выехал'),onSwipe:()=>swiped('bookings/'+j.booking_id,{action:'checkout'},'owner-jobs'),onPress:()=>confirm('bookings/'+j.booking_id,{action:'checkout'},tr('Подтверждаю: гость выехал, жильё свободно'),'owner-jobs',tr('Исполнитель получит сигнал «Можно начинать».'))},
          owner&&j.status==='assigned'&&!!j.booking_id&&!!j.guest_here_at&&!j.checkout_confirmed&&{title:tr('Подождать 30 минут'),kind:'side',row:true,onPress:()=>swiped('jobs/'+id,{action:'wait_guest'},'owner-jobs')},
          owner&&j.status==='assigned'&&!!j.booking_id&&!!j.guest_here_at&&!j.checkout_confirmed&&{title:tr('Отпустить исполнителя'),kind:'danger',row:true,onPress:()=>confirm('jobs/'+id,{action:'let_go'},tr('Отпустить исполнителя'),'owner-jobs',tr('Уборка снова в поиске и начнётся после выезда гостя. Для исполнителя это не отказ.'))},
          // A cleaning without a booking: the customer is at home and waits, so the performer says «Выезжаю» and «Я на месте».
          assigned&&j.status==='assigned'&&j.booking_id===null&&!j.arrived_at&&clock>=j.start-3600&&{title:tr('Я на месте'),kind:'main',swipe:tr('Проведите: я на месте'),onSwipe:()=>swiped('jobs/'+id,{action:'arrived'},'my-jobs'),onPress:()=>confirm('jobs/'+id,{action:'arrived'},tr('Сообщить заказчику, что вы на месте'),'my-jobs')},
          assigned&&j.status==='assigned'&&j.booking_id===null&&!j.arrived_at&&!j.on_way_at&&clock>=j.start-3*3600&&{title:tr('Выезжаю'),kind:clock>=j.start-3600?'side':'main',onPress:()=>swiped('jobs/'+id,{action:'on_way'},'my-jobs')},
                    // One button at a time (cleaner audit 2026-12-02: «Я на месте», «Гость ещё здесь» and a pale «Начать уборку» stood
          // together): the start appears when the owner's signal came; until then the card's line says what it waits for.
          // Right after the start the report opens, its first block the photos before the cleaning.
          // Q-642: not earlier than an hour before the start, as the server allows; before it the card's line says from when.
          assigned&&j.status==='assigned'&&j.checkout_confirmed&&(j.booking_id!==null||!!j.arrived_at)&&clock>=j.start-3600&&{title:tr('Начать уборку'),kind:'main',onPress:()=>confirm('jobs/'+id,{action:'start'},tr('Отметить начало работы'),'my-jobs'),swipe:tr('Проведите, чтобы начать уборку'),onSwipe:()=>void swiped('jobs/'+id,{action:'start'},'my-jobs').then(ok=>{if(ok&&j.photos_required)pop(tr('Отчёт об уборке'),'report',{id});})},
          /* Q-427: «Опаздываю» is once per cleaning; after it the row says so instead of a swipe that answers 409. */assigned&&j.status==='assigned'&&Number(j.late_said)>0&&clock>=j.start-3*3600&&clock<=j.start+2700&&{title:tr('Вы уже предупредили об опоздании'),kind:'side',onPress:()=>say(tr('Второй раз сдвинуть время нельзя. Если не успеваете к {time}, откажитесь от задания: ИИ найдёт замену.',{time:threadClock(Number(j.start))}))},
          assigned&&j.status==='assigned'&&!(Number(j.late_said)>0)&&clock>=j.start-3*3600&&clock<=j.start+2700&&{title:tr('Опаздываю'),kind:'side',onPress:()=>/* Q-960: a short title, the new time under it and a short swipe, all readable at 390 px. */confirm('jobs/'+id,{action:'late'},tr('Опаздываю'),'my-jobs',tr('Начнёте к {time} · владелец узнает, время уборки сдвинется',{time:threadClock(Math.max(Number(j.start),clock)+1800)}),tr('предупредить'))},
          // Cannot come after all: said in advance, the cleaning goes back to the search and the owner hears at once.
          assigned&&j.status==='assigned'&&{title:tr('Отказаться от задания'),kind:'danger',onPress:()=>confirm('jobs/'+id,{action:'release'},tr('Отказаться от задания'),'my-jobs',tr('Уборка вернётся в поиск, владелец сразу узнает.'))},
          assigned&&j.status==='in_progress'&&{title:tr('Сдать отчёт'),kind:'main',onPress:()=>pop(tr('Отчёт об уборке'),'report',{id})},
          owner&&j.status==='submitted'&&{title:tr('Рассмотреть отчёт'),kind:'main',onPress:()=>pop(tr('Отчёт об уборке'),'approval',{id:'report:'+id})},
          (owner&&!!j.assigned_to||assigned)&&{title:tr('Открыть чат'),kind:'side',icon:'messages',onPress:()=>{setChatInitial({kind:'job',entityId:id,channel:'cleaning'});setPageId('chats');}},
          // The number is not shown: the call goes through the app (rules of 2026-11-22).
          (owner&&!!j.assigned_to||assigned)&&{title:tr('Позвонить'),kind:'side',icon:'phone',onPress:()=>{setChatInitial({kind:'job',entityId:id,channel:'cleaning',key:uid(),call:true});setPageId('chats');}},
          (owner&&!!j.assigned_to||assigned)&&{title:tr('Есть проблема'),kind:'side',onPress:()=>raiseIssue('job',id,owner?'owner':'cleaner')},
        ]}/>
      </Fragment>;
    })}{payload.role==='owner'&&m.id!=='deal'&&<Button title={tr('Создать уборку')} secondary disabled={busy} onPress={()=>run(cleaningFlat&&cleanable(data).some((p:Row)=>String(p.id)===cleaningFlat)?'job:'+cleaningFlat:'job')}/>}</View>;
    if(m.block==='rate')return m.done?null:<JobRating busy={busy} onSubmit={(rating,note)=>act(m,'jobs/'+payload.id,{action:'rate',rating,note},'owner-jobs')}/>;
    if(m.block==='issue')return m.done?null:<IssueForm lead={payload.lead} preset={payload.preset||''} choices={!!payload.choices} photoJob={String(payload.photoJob||'')} reply={payload.reply==='guest'?'guest':!!payload.reply} busy={busy} onSubmit={issue=>act(m,payload.endpoint,{action:'issue',issue,...(payload.reply?{reply:true}:{})},payload.after)}/>;
    if(m.block==='keep-deposit')return m.done?null:<KeepDepositForm balance={Number(payload.balance)||0} busy={busy} onSubmit={body=>act(m,'bookings/'+payload.id,{action:'keep_deposit',...body},'owner-bookings')}/>;
    if(m.block==='damage')return m.done?null:<DamageClaim jobId={payload.id} busy={busy} onSubmit={text=>act(m,'jobs/'+payload.id,{action:'damage',text},'owner-jobs')}/>;
    if(m.block==='report')return <Report items={reportItems(data.jobs.find((j:Row)=>j.id===payload.id))} jobId={payload.id} job={data.jobs.find((j:Row)=>j.id===payload.id)} photos={!!data.jobs.find((j:Row)=>j.id===payload.id)?.photos_required} busy={busy||!!m.done} onSubmit={(body:Row)=>act(m,'jobs/'+payload.id,{action:'submit',...body},'my-jobs')} onProblem={issue=>void(m.id===stepRef.current?.id?stepNote('jobs/'+payload.id,{action:'issue',issue}):perform('jobs/'+payload.id,{action:'issue',issue},uid()))} onOther={(preset?:string)=>{if(m.id===stepRef.current?.id)setStep(null);raiseIssue('job',payload.id,'cleaner',preset);}} onOwner={()=>{if(m.id===stepRef.current?.id)setStep(null);setChatInitial({kind:'job',entityId:payload.id,channel:'cleaning'});setPageId('chats');}}/>;
    if(m.block==='notifications')return <View>{data.notifications.slice(0,20).map((n:Row)=><View style={s.card} key={n.id}><Text style={s.text}>{n.body}</Text><Text style={s.meta}>{date(n.created_at)}</Text></View>)}</View>;
    return null;
  }
  const pages=selectedRole?rolePages[selectedRole]:[];
  const dealOpen=pageId==='overview'&&!!deal&&!flow;
  // A deal's sheet shows what was said after it opened; the check of a booking shows its own card (the last one still open) and what follows.
  const reviewAt=dealOpen&&deal!.kind==='review'?messages.map(m=>m.block==='review'&&!m.done).lastIndexOf(true):-1;
  // «Моё жильё» shows only what was said after it opened (opened by a link, what was said after the history it loaded), without the lists of objects said in the chat; while an object is
  // being changed or added, the form alone is the sheet, and the list comes back with the changes once it closes (a closed form is not shown again).
  const ownPage=pageId==='properties'&&selectedRole==='owner',ownFrom=messages.findIndex(m=>m.id===beforeOwn.current),ownSaid=ownPage?(ownFrom>=0?messages.slice(ownFrom+1):splitAt(messages,historyEnd.current).after).filter(m=>m.block!=='properties'&&!((m.block==='property-editor'||m.block==='property-quick'||m.block==='property-settings')&&m.done)):[];
  const ownForm=ownSaid.some(m=>m.block==='property-editor'||m.block==='property-quick');
  if(pageMark.current.page!==pageId){pageMark.current.start=pageMark.current.last;pageMark.current.page=pageId;}
  pageMark.current.last=messages[messages.length-1]?.id||'';
  // A form being filled keeps all it said; otherwise a page shows what was said since it opened, and «Сводка» folds the rest into «История».
  const pageStart=messages.some(m=>m.id===pageMark.current.start)?pageMark.current.start:flow?'':historyEnd.current,pageSaid=splitAt(messages,pageStart);
  // A card's sheet and a list page show no lines of talk (only the cards and forms themselves): see notChat above.
  const talk=(m:Message)=>!m.block,cardOnly=!flow&&(dealOpen||!['overview','properties'].includes(pageId));
  const saidAll=ownPage?ownSaid:reviewAt>=0?messages.slice(reviewAt):dealOpen&&deal!.after?messages.slice(messages.findIndex(m=>m.id===deal!.after)+1):pageSaid.after;
  const said=cardOnly?saidAll.filter(m=>!talk(m)):saidAll;
  // A place opened from the map (its pin, a card of the results) is a page of its own, as in Airbnb: its name in the head,
  // nothing of the talk above or under it, the price and «Забронировать» fixed at the bottom of the sheet.
  const lastSaid=said[said.length-1],placeMsg=pageId==='overview'&&!dealOpen&&!flow&&lastSaid?.block==='properties'&&!!lastSaid.payload?.back&&lastSaid.payload?.mode==='guest'?lastSaid:null;
  // An open request is its own step (board «Экраны старой версии»): «‹ Заявка ✕», only the request, no «История» under it.
  const stayMsg=pageId==='overview'&&!dealOpen&&!flow&&lastSaid?.block==='stay-form'&&!lastSaid.done?lastSaid:null;
  const placeShown=placeMsg?(data.properties||[]).find((p:Row)=>p.id===placeMsg.payload?.ids?.[0]):undefined;
  const shown=placeMsg?[placeMsg]:stayMsg?[stayMsg]:said;
  // The editor of a place and its «Правила» are a sheet of their own (board «Экраны старой версии», 2026-11-26): their own
  // head «‹ name ✕», nothing of «Сводка» above them, the main button pinned at the bottom. What the service said after
  // the rules were saved is shown inside them as one line. A place no longer loaded falls back to the page with its own head.
  const editMsg=(pageId==='overview'||ownPage)&&!dealOpen&&!flow&&!stayMsg?[...said].reverse().find(m=>(m.block==='property-editor'||m.block==='property-settings')&&!m.done&&(data.ownProperties||[]).some((p:Row)=>p.id===m.payload?.id))||null:null;
  editBack.current=editMsg?()=>closeEdit(editMsg):null;
  const editNote=editMsg?said.slice(said.indexOf(editMsg)+1).filter(m=>m.sender==='assistant'&&!!m.text).pop()?.text:undefined;
  const earlier=pageId==='overview'&&!dealOpen&&!flow&&!placeMsg&&!stayMsg?historyOf(pageSaid.before):[];
  const page=pages.find(p=>p.id===pageId);
  // Anything but the map itself is a sheet over it; a form being filled is one too.
  const sheetOpen=pageId!=='map'||!!flow;
  // Dictation belongs to the visible map: a page over it must not get a late search.
  useEffect(()=>{if(sheetOpen)cancelVoice();},[sheetOpen]);
  // No role has «Сводка» any more (2026-11-27): each thing it listed has its own place — the guest's in «Мои брони» and
  // on the map (with «Вы заселились?»), the owner's and the cleaner's on the main screen of the map, in «Заявки», «Уборки»,
  // «Задания» and the cards of the bookings and jobs. The sheet is still the frame of a place, a request, a booking's or
  // a job's card, its check and the editor of a place; once none of them is left in it, the map comes back instead of
  // a board and the chat said under it.
  // A form still open (a refusal of the server said under it) keeps the sheet: the person sees why and keeps what was chosen.
  const openForm=said.some(m=>['stay-form','review','property-quick','property-editor','property-settings','auth'].includes(String(m.block))&&!m.done);
  const bareSheet=!!selectedRole&&pageId==='overview'&&!dealOpen&&!flow&&!placeMsg&&!stayMsg&&!editMsg&&!openForm;
  useEffect(()=>{if(bareSheet)backToMap();},[bareSheet]);
  const nextTask=data.assistantBrief?.automatic?data.assistantBrief.prompts[0]:null;
  const homeCity=String(data.profile?.city||''),cityFlats=pageId==='catalog'&&homeCity?data.properties.filter((p:Row)=>p.city===homeCity):[],byCity=cityFlats.length>0&&!allCities;
  // Tabs of the list pages (lib/booking-filters.ts, lib/job-filters.ts): which tabs the page has, and the tab of each item on it.
  // A guest's cancelled booking waits in «Активные» only while «Вы заселились?» is not answered; the answer sends it to «Отменённые» (2026-12-04).
  const pageTabs:{tabs:{id:string;label:string}[];of:(item:Row)=>string;items:Row[];label:string}|null=pageId==='bookings'&&selectedRole==='owner'?{tabs:ownerRequestTabs,of:b=>ownerRequestTab(b,userId||'',data.serverTime||Date.now()/1000),items:data.bookings,label:tr('Заявки')}
   :pageId==='bookings'&&selectedRole==='guest'?{tabs:[{id:'all',label:tr('Все')}],of:()=>'all',items:data.bookings,label:tr('Брони')}
   :pageId==='bookings'?{tabs:bookingTabs,of:b=>selectedRole==='guest'&&stayCheckOf(b.id)?'active':bookingTab(b,selectedRole||'',userId||''),items:data.bookings,label:tr('Брони')}
   :pageId==='cleaning'&&selectedRole==='owner'?{tabs:ownerJobTabs,of:ownerJobTab,items:cleaningFlat?data.jobs.filter((j:Row)=>String(j.property_id)===cleaningFlat):data.jobs,label:tr('Уборки')}
   :pageId==='assignments'?{tabs:cleanerJobTabs,of:j=>cleanerJobTab(j,userId||'',data.applications.find((a:Row)=>a.job_id===j.id&&a.user_id===userId)),items:data.jobs.filter((j:Row)=>j.assigned_to===userId||data.applications.some((a:Row)=>a.job_id===j.id&&a.user_id===userId)),label:tr('Задания')}:null;
  // The owner's «Новые» also count the cleaners' responses shown above the guests' requests.
  const responses=pageId==='bookings'&&selectedRole==='owner'?ownerResponses(data,userId||'',data.serverTime||Date.now()/1000).reduce((n,r)=>n+r.count,0):0;
  const tabCount:Record<string,number>=pageTabs?{...tabCounts(pageTabs.tabs,pageTabs.items,pageTabs.of),...(responses?{new:tabCounts(pageTabs.tabs,pageTabs.items,pageTabs.of).new+responses}:{})}:{},tabNow=pageTabs?(tabPick[pageId]&&pageTabs.tabs.some(t=>t.id===tabPick[pageId])?tabPick[pageId]:firstTab(pageTabs.tabs,tabCount)):'',firstTabNow=pageTabs?.tabs[0]?.id===tabNow;
  // D-021: the guest's «Мои брони» in groups «Впереди / Оценить / Прошлые» instead of three tabs.
  const guestGroups=pageId==='bookings'&&selectedRole==='guest';
  // Q-656: the stay the guest is in now opens the list under «Сейчас», not among the future ones.
  // Q-714: cancelled and expired ones under «Отменённые», below the stays that took place.
  // Q-775: a cancelled booking whose money the guest still has to confirm (a refund marked, a deposit not back) stays on top.
  const guestGroupOf=(b:Row)=>guestMoneyWaits(b)?'now':(b.terms?.actual_checkin||b.terms?.checkin_reported_at)&&!b.terms?.actual_checkout&&!b.terms?.checkout_reported_at&&!['cancelled','completed','expired','rejected'].includes(String(b.status))?'now':stayCheckOf(b.id)||bookingTab(b,'guest',userId||'')==='active'?'ahead':canRate(b,Number(data.serverTime)||Math.floor(Date.now()/1000))?'rate':['cancelled','expired','rejected'].includes(String(b.status))?'cancelled':'past';
  // Q-681: in the guest's «Мои брони» the stay going on is open, or the first one ahead when it is today; a stay to rate stays folded even if it ended early.
  const guestOpen=(b:Row,clock:number)=>{const g=guestGroupOf(b);if(g==='now')return true;if(g!=='ahead'||!['now','today'].includes(recordGroup(b,clock)))return false;return (data.bookings||[]).filter((x:Row)=>guestGroupOf(x)==='ahead').sort((x:Row,y:Row)=>x.start-y.start)[0]?.id===b.id;};
  const pastCount=guestGroups&&pageTabs?{past:pageTabs.items.filter((b:Row)=>guestGroupOf(b)==='past').length,cancelled:pageTabs.items.filter((b:Row)=>guestGroupOf(b)==='cancelled').length}:{past:0,cancelled:0};
  const pastFold=<PastFold count={pastCount.past+pastCount.cancelled} open={pastOpen} onPress={()=>setPastOpen(v=>!v)}/>;
  const allIds:string[]=pageId==='catalog'?(catalogFav?data.properties.filter((p:Row)=>favorites.mine.favorites.includes(p.id)):byCity?cityFlats:data.properties).map((p:Row)=>p.id):pageId==='properties'?data.ownProperties.map((p:Row)=>p.id):guestGroups?pageTabs!.items.filter((b:Row)=>pastOpen||!['past','cancelled'].includes(guestGroupOf(b))).sort((x:Row,y:Row)=>{const o={now:0,ahead:1,rate:2,past:3,cancelled:4},gx=guestGroupOf(x),gy=guestGroupOf(y);return o[gx]-o[gy]||(gx==='ahead'||gx==='now'?x.start-y.start:y.start-x.start);}).map((item:Row)=>item.id):pageTabs?pageTabs.items.filter((item:Row)=>pageTabs.of(item)===tabNow).sort((x:Row,y:Row)=>tabNow==='archive'||pageId==='cleaning'&&tabNow!=='now'?y.start-x.start:0).map((item:Row)=>item.id):(pageId==='jobs'?data.jobs.filter((j:Row)=>j.status!=='cancelled'):data.jobs).map((j:Row)=>j.id);/* Q-784: a cancelled cleaning lives only in «Мои задания → Отменённые», never under «Сейчас» of «Задания рядом». */
  const ids=allIds.slice(0,listed.page===pageId?listed.count:12),hidden=allIds.length-ids.length;
  const primary:Message={id:'page-'+pageId,sender:'assistant',text:'',block:pageId==='overview'?undefined:pageId==='properties'||pageId==='catalog'?'properties':pageId==='bookings'?'bookings':['cleaning','jobs','assignments'].includes(pageId)?'jobs':undefined,payload:{ids,role:selectedRole,mode:selectedRole==='owner'?'owner':'guest'}};
  // «Как это работает» of the role whose map is shown (src/RoleIntro.tsx); a visitor without an account sees the
  // guest's. It waits while the terms of the service are asked for.
  const introRole:Role|null=erasureResult?null:selectedRole||(ready&&!opening&&!data.user&&signIn===null?'guest':null);
  useFirstIntro(introRole,introHold||!!(data.user&&((data as Row).legal as LegalState|undefined)?.missing?.length&&!legalLater));
  // The end of the free days of the owner and the performer (src/PaidStart.tsx), once per stage on this phone.
  usePaidStart(erasureResult?null:selectedRole,userId||'',!!((data as Row).legal as LegalState|undefined)?.missing?.length&&!legalLater,()=>{setMenuStart('billing');openPage('account');});
  if(erasureResult)return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.transcript}><View style={s.card}><Text style={s.cardTitle}>{tr('Результат удаления')}</Text><Text style={s.text}>{erasureResult.message}</Text><Text selectable style={s.meta}>{tr('Квитанция: {id}',{id:erasureResult.receipt.id})}</Text><Button title={tr('Продолжить')} onPress={()=>setErasureResult(null)}/></View></ScrollView></SafeAreaView>;
  // No account: the map as a guest sees it. Search, pins, cards and prices work; booking, the chats and the menu ask to sign in.
  if(!selectedRole&&ready&&!opening&&!data.user&&signIn===null)return <ActivityClockProvider serverTime={data.serverTime}><SafeAreaView style={s.screen} edges={['top','bottom']}><KeyboardAvoidingView style={[s.shell,desk&&s.deskShell]} behavior="padding">
    {offline}{!!linkError&&<Text accessibilityRole="alert" style={s.error}>{linkError}</Text>}<View style={s.stage}><MapHome key="visitor" role="guest" accountId="" data={data} menu={<SignInButton busy={busy} onPress={()=>askSignIn('',null)}/>} onChanged={async()=>{}} onOpenPage={()=>askSignIn(tr('Войдите, чтобы открыть этот раздел.'),null)} onOpenProcess={()=>askSignIn('',null)} onAsk={text=>askSignIn(tr('Войдите, и ИИ-администратор ответит на ваш вопрос.'),{kind:'ask',text})} onIntent={(intent,stay)=>intent.startsWith('favorite:')?askSignIn(tr('Войдите, чтобы сохранять жильё в избранное.'),null):askSignIn(intent.startsWith('home-cleaning')?tr('Уборку своего жилья заказывает владелец: войдите по номеру телефона и выберите роль «Владелец».'):tr('Войдите, чтобы открыть объявление целиком. Даты и гости сохранятся.'),{kind:'open',intent,stay})} onBook={(property,stay)=>askSignIn(tr('Чтобы забронировать «{v}», войдите по номеру телефона. Даты и гости сохранятся.',{v:String(property.title||tr('жильё'))}),{kind:'book',property,stay})}/></View>
  <KeyboardBar/></KeyboardAvoidingView></SafeAreaView></ActivityClockProvider>;
  const legalDue=data.user&&((data as Row).legal as LegalState|undefined)?.missing?.length?(data as Row).legal as LegalState:null;
  if(!selectedRole)return <RoleEntry authMode={authMode} reason={signIn||undefined} onBack={!data.user&&signIn!==null?()=>{afterSignIn.current=null;setSignIn(null);}:undefined} start={joinRole} onStarted={()=>setJoinRole(null)} banner={offline} notice={linkError} ready={ready&&!opening} profile={data.profile} user={data.user} busy={busy} auth={<Auth titled={false} onMode={setAuthMode} busy={busy} onSubmit={(mode,phone,password,name,city,recovery)=>authenticate(mode,phone,password,'entry','workspace',name,city,recovery)}/>} onChoose={chooseRole} onSave={async(body,role)=>{await request('/api/profile',body);await chooseRole(role);}} onLogout={()=>void logout()}/>;
  return <DealFootContext.Provider value={footing}><ActivityClockProvider serverTime={data.serverTime}><SafeAreaView style={s.screen} edges={['top','bottom']}><KeyboardAvoidingView style={[s.shell,desk&&s.deskShell]} behavior={pageId==='chats'?undefined:'padding'}>
    <ConfirmSheet ask={ask} busy={busy} onConfirm={a=>perform(a.path,a.body,a.id,a.after,false,true)} onClose={()=>{setAsk(null);freed();}}/>
    <PopSheet visible={!!step} bare title={step?.title||''} onClose={closeStep} onBack={step?.block==='job-form'&&step.payload?.pick&&!step.done?()=>pop(tr('Новая уборка'),'job-pick',{}):undefined}>{!!step&&(step.done?<View accessibilityLiveRegion="polite" style={s.stepDone}><Text style={s.stepTick}>✓</Text><Text style={[s.text,{flex:1}]}>{step.done}</Text></View>:<>{(!!step.error||!!step.info)&&<Text accessibilityRole="alert" style={[step.error?s.error:s.meta,s.stepLine]}>{step.error||step.info}</Text>}{block({id:step.id,sender:'assistant',text:'',block:step.block,payload:step.payload})}</>)}</PopSheet>
    {!!flash&&<Pressable accessibilityRole={flash.error?'alert':'text'} accessibilityLiveRegion="polite" onPress={()=>setFlash(null)} style={s.flash}><Text style={s.flashText}>{flash.error?'':'✓ '}{flash.text}</Text></Pressable>}
    <RoleSheet visible={rolesOpen} role={selectedRole} roles={accountRoles} onClose={()=>setRolesOpen(false)} onPick={role=>void pickRole(role)} onJoin={role=>{setRolesOpen(false);setJoinRole(role);switchRole();}} onProfile={()=>{setRolesOpen(false);openPage('account');}}/>{offline}{!!linkError&&<Text accessibilityRole="alert" style={s.error}>{linkError}</Text>}{processLinks.pending&&chatsActive&&<Text style={s.meta}>{tr('Ссылка откроется после закрытия диалога.')}</Text>}<View style={s.stage}>{/* The map is the only screen: it stays mounted, and every other page is a sheet over it. */}<View style={s.stage} pointerEvents={sheetOpen?'none':'auto'} importantForAccessibility={sheetOpen?'no-hide-descendants':'auto'} accessibilityElementsHidden={sheetOpen}><MapHome key={userId+':'+selectedRole+':'+mapSeq} role={selectedRole} accountId={userId} data={data} inbox={inboxRooms} menu={<MapAccountButton avatarId={data.profile?.avatar_id} avatarName={data.profile?.name} adminWaiting={adminWaiting} open={pageId==='account'} busy={busy} onProfile={()=>openPage('account')}/>} account={selectedRole==='guest'?undefined:{avatarId:data.profile?.avatar_id,avatarName:data.profile?.name,adminWaiting,open:pageId==='account',busy,onProfile:()=>openPage('account')}} chats={<>{/* The owner's plate holds the chats alone: what is new comes as a row of the feed («Лента дел», 2026-12-09). */}{selectedRole!=='owner'&&<MapNoticesButton busy={busy} unread={newNotices} onPress={()=>{setMenuStart('notices');openPage('account');}}/>}<MapChatsButton busy={busy} unread={unread} onPress={()=>openPage('chats')}/></>} onAct={(path,body)=>swiped(path,body)} onChanged={async()=>{await load();}} onOpenPage={id=>{scrollMessage.current=null;/* «Заработок за неделю» of the cleaner's sheet opens that view of the menu. */if(id==='account:money'){setMenuStart('money');setPageId('account');return;}/* The owner's line «Автопилот» opens what the AI did (the journal of the menu). */if(id==='account:autopilot'){setMenuStart('autopilot');setPageId('account');return;}/* «Готово к работе» of the owner's sheet opens the Kaspi details or the card for the service (audit 2026-12-02). *//* «Добавить объект» of the plate opens the form at once, not the list first (audit 2026-12-02). */if(id==='add-property'){setPageId('properties');run('property');return;}if(id==='account:payout'||id==='account:billing'){setMenuStart(id.slice(8) as 'payout'|'billing');setPageId('account');return;}if(id.startsWith('cleaning:')){setCleaningFlat(id.slice(9));setPageId('cleaning');return;}setPageId(id);}} onChat={(kind,id,call)=>{setChatInitial({kind,entityId:id,channel:kind==='job'?'cleaning':'stay',fromMap:true,key:uid(),...(call?{call:true}:{})});setPageId('chats');}} onEdit={(id,step)=>{setPageId('overview');if(step==='settings')say(tr('Правила и готовность жилья.'),'property-settings',{id},true);else say('','property-editor',{id,step},true);}} onOpenProcess={(kind,id)=>openDeal(kind==='job'?'job':'booking',id)} onAsk={text=>{setInput('');if(selectedRole!=='cleaner'&&HOME_ASK.test(text)){openMapIntent('home-cleaning');return;}setChatInitial({administrator:true,text,key:uid(),fromMap:true});setPageId('chats');}} onIntent={openMapIntent} onBook={bookFromMap} target={mapTarget} onTargetDone={()=>setMapTarget(null)} route={selectedRole==='guest'?routeAsk:null} onRouteDone={()=>setRouteAsk(null)} spot={dealOpen?{kind:deal!.kind==='review'?'property':deal!.kind,id:deal!.id}:null} cover={dealOpen?dealCover:0} onDropOpen={setPlateDrop}/></View>{!sheetOpen&&!plateDrop&&!!toast&&<NoticeToast notice={toast.notice} more={toast.more} onDone={()=>setToast(null)} onPress={()=>{const open=noticeOpen(toast.notice.dedupe,data),room=noticeRoom(toast.notice.dedupe);setToast(null);/* Q-959: the acceptance asking for Kaspi opens the Kaspi details. */if(selectedRole==='cleaner'&&!data.payout?.phone&&/(^|:)approved:/.test(String(toast.notice.dedupe||''))&&/Kaspi/.test(String(toast.notice.text||''))){setMenuStart('payout');openPage('account');}else if(room){setChatInitial({roomId:room});setPageId('chats');}else if(open)openDeal(open.kind,open.id);else if(/(^|:)phone-ask:/.test(String(toast.notice.dedupe||''))){setMenuStart('profile');openPage('account');}else{setMenuStart(selectedRole!=='guest'&&(String(toast.notice.dedupe||'').startsWith('service:')||paidStartNotice(toast.notice.dedupe))?'billing':'notices');openPage('account');}}}/>}{sheetOpen&&<View style={s.sheetLayer}>{!chatsActive&&<Pressable accessibilityLabel={tr('Вернуться на карту')} disabled={!!flow} onPress={editMsg?()=>closeEdit(editMsg,true):backToMap} style={[s.sheetScrim,dealOpen&&s.sheetScrimDeal]}/>}<PageTransition page={pageId}><View onLayout={e=>setDealCover(Math.round(e.nativeEvent.layout.height))} style={[s.pageSheet,dealOpen?s.pageSheetFit:s.pageSheetFill,chatsActive&&s.pageSheetFull,desk&&pageId!=='chats'&&s.deskPage,pageId==='account'&&!dealOpen&&{backgroundColor:C.surface},!!editMsg&&{backgroundColor:C.surface}]}>{!chatsActive&&!editMsg&&<View style={s.sheetHead}>{!desk&&<View style={s.sheetGrab}/>}{/* As an iOS sheet (Airbnb, Turo): a small title in the middle, the close button on the right. */}{/* A page of the menu puts its own name and «‹» into this head (AccountControl onHead): one head per sheet. */}{pageId==='account'&&!dealOpen&&!flow&&!placeMsg&&!!menuHead?<Pressable accessibilityRole="button" accessibilityLabel={menuHead.label} onPress={menuHead.back} style={({pressed})=>[s.sheetClose,pressed&&s.disabled]}><Text style={s.sheetBackText}>‹</Text></Pressable>:dealOpen&&!!dealFrom.current&&deal!.kind!=='review'?<Pressable accessibilityRole="button" accessibilityLabel={tr('Назад')} onPress={()=>{const back=dealFrom.current;dealFrom.current='';setPageId(back);}} style={({pressed})=>[s.sheetClose,pressed&&s.disabled]}><Text style={s.sheetBackText}>‹</Text></Pressable>:<View style={s.sheetSide}/>}<Text accessibilityRole="header" numberOfLines={1} style={s.sheetTitle}>{flow?'AiQonaq':placeMsg?placeName(placeShown?.details?.type):stayMsg?t('Заявка'):dealOpen?(deal!.kind==='review'?t('Заявка на бронь'):deal!.kind==='booking'?(/* Q-917: a request is called «Заявка» until it is confirmed. */(data.bookings||[]).find((b:Row)=>b.id===deal!.id)?.status==='requested'?t('Заявка'):tr('Бронь')):selectedRole==='owner'?tr('Уборка'):tr('Задание')):pageId==='account'&&!!menuHead?menuHead.title:pageId==='account'&&menuStart==='notices'?t('Уведомления'):(pageId==='cleaning'&&cleaningFlat&&(data.ownProperties||[]).find((p:Row)=>String(p.id)===cleaningFlat)?tr('Уборки · {title}',{title:(data.ownProperties||[]).find((p:Row)=>String(p.id)===cleaningFlat).title}):ownPage?(ownForm&&!ownSaid.some(m=>m.block==='property-editor')?tr('Новый объект'):tr('Объекты')):pageId==='catalog'&&catalogFav?(favorites.mine.favorites.length?t('Избранное · {n}',{n:favorites.mine.favorites.length}):t('Избранное')):t(sheetName(selectedRole,pageId,page?.title||'AiQonaq',(data.ownProperties||[]).some((p:Row)=>['banya','sauna','banquet','cafe'].includes(p.details?.type)))))}</Text>{!flow&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Закрыть и вернуться на карту')} onPress={backToMap} style={({pressed})=>[s.sheetClose,pressed&&s.disabled]}><Text style={s.sheetCloseText}>✕</Text></Pressable>}</View>}{pageId==='chats'?<NativeChats key={userId+':'+selectedRole} accountId={userId} role={selectedRole} onChanged={load} initial={chatInitial} onInitialConsumed={()=>setChatInitial(null)} onConversationChange={setChatsActive} onAuthError={handleError} onOpenListing={id=>{setChatsActive(false);setPageId('map');setSharedStay({id,stay:null});}} onReturnToMap={()=>setPageId('map')} mapLink={onMap} onOpenScreen={openScreen} onOpenSubject={(kind,id)=>{try{const view=resolveProcessLink({role:selectedRole,section:kind==='booking'?'bookings':selectedRole==='owner'?'cleaning':'assignments',entityId:id},data,userId);setChatsActive(false);setPageId(view.section);if(view.block)say(tr('Открыто из чата.'),view.block,view.payload);}catch(e:any){setLinkError(e?.message||tr('Не удалось открыть.'));}}}/>:editMsg?<View key={editMsg.id} style={{flex:1}}>{block(editMsg)}</View>:<><ScrollView ref={scroll} onScroll={e=>{scrollY.current=e.nativeEvent.contentOffset.y;}} scrollEventThrottle={32} style={dealOpen?s.fitScroll:{flex:1}} contentContainerStyle={dealOpen?[s.transcript,s.fitContent]:s.transcript} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onContentSizeChange={()=>{/* A card's sheet (a booking, its check, a cleaning) is not a chat: it is not scrolled to its end while busy. */if(!dealOpen&&(messages[messages.length-1]?.sender==='user'||busy))scroll.current?.scrollToEnd({animated:true});}}><RevealProvider value={revealField}>
      {pageId==='overview'&&!dealOpen&&!flow&&!placeMsg&&!stayMsg&&nextTask&&!['booking','job'].includes(nextTask.kind)&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Ассистент рекомендует: {title}',{title:nextTask.title})} disabled={busy} onPress={()=>openAssistantTask(nextTask)} style={[s.recommendation,nextTask.priority===3&&s.urgentRecommendation]}><Text style={s.recommendationLabel}>{tr('Ассистент рекомендует')}</Text><Text style={s.eventTitle}>{nextTask.title}</Text></Pressable>}
      {pageId==='account'?<AccountControl onHead={setMenuHead} onJobChat={id=>{/* D-053: «Напомнить» opens the chat of that cleaning with its owner; Q-783: with the reminder ready in the field. */const job=(data.jobs||[]).find((j:Row)=>String(j.id)===id);setChatInitial({kind:'job',entityId:id,channel:'cleaning',key:uid(),text:job?remindText(job):undefined});setPageId('chats');}} favorites={selectedRole==='guest'?favorites.mine.favorites.length:0} adminWaiting={(data as Row).adminWaiting||null} waiting={waitingFor(selectedRole,data,openDeal)} jobs={data.jobs||[]} userId={userId} staffPlaces={Number((data as Row).staffPlaces)||0} regularPlaces={Number((data as Row).regularPlaces)||0} notices={data.notifications} start={menuStart} inviteCode={inviteCode} onLeftNotices={()=>setMenuStart(undefined)} onOpenNotice={n=>{const room=noticeRoom(n.dedupe);if(room)return ()=>{setChatInitial({roomId:room});setPageId('chats');};const open=noticeOpen(n.dedupe,data);if(open)return ()=>openDeal(open.kind,open.id);/* Q-355: a check of an object («осталось: фото», «не пройдена») opens that object's form. */const flat=reviewFlat(n.dedupe,data.ownProperties);/* Q-876: a refused check opens the object's card on the map, where the refusal and «Отправить на проверку снова» are; the form only when the object has no point yet. */const own=flat?(data.ownProperties||[]).find((p:Row)=>p.id===flat):null,onPin=own&&(/^owner:review:[^:]+:rejected:/.test(String(n.dedupe))||/^owner:unlisted:/.test(String(n.dedupe)))?/* Q-876 (вернуть 30.12): ownProperties carry no location; the map knows the pin (targetPin), so ask it. */onMap('property',flat):undefined;return onPin||(flat?()=>{setPageId('overview');say('','property-editor',{id:flat},true);}:undefined);}} onOpenEntry={openEntry} onOpenPage={id=>{scrollMessage.current=null;/* «Избранное» of the guest's menu: the saved homes as cards (guest audit 2026-12-02). */if(id==='favorites'){setCatalogFav(true);setPageId('catalog');return;}setCatalogFav(false);setPageId(id);scroll.current?.scrollTo({y:0,animated:false});}} role={selectedRole} onChanged={load} onSignedOut={signedOut} key={selectedRole+(menuStart==='invite'?':invite':'')} onEdit={()=>run('profile')} onSwitchRole={switchRole} onPickRole={role=>void pickRole(role)} onRoles={()=>{backToMap();setRolesOpen(true);}} onJoinRole={role=>{setJoinRole(role);switchRole();}} onAskAdministrator={()=>{setChatInitial({administrator:true});setPageId('chats');}} onLogout={()=>void logout()}/>:pageId==='calendar'?<RentalCalendar data={data} role={selectedRole} busy={busy} onOpen={(kind,id)=>openDeal(kind==='job'?'job':'booking',id)} onChanged={async()=>{await load();}}/>:<>{!!pageTabs&&!guestGroups&&!dealOpen&&(pageTabs.items.length>0||responses>0)&&<ListTabs tabs={pageTabs.tabs} label={pageTabs.label} value={tabNow} counts={tabCount} onChange={tab=>{setTabPick(v=>({...v,[pageId]:tab}));setListed({page:pageId,count:12});scroll.current?.scrollTo({y:0,animated:false});}}/>}{/* Q-798: a new guest without a single booking sees «Броней пока нет» too, not a blank page. */}{!!pageTabs&&!dealOpen&&(pageTabs.items.length>0||guestGroups)&&!allIds.length&&!(tabNow==='new'&&responses>0)&&(guestGroups?<BrandEmpty title={pastCount.past+pastCount.cancelled>0?tr('Активных броней нет'):tr('Броней пока нет')} action={tr('Найти жильё')} onPress={backToMap}/>:<BrandEmpty text={tr('«{v}»: здесь пока ничего нет.',{v:(pageTabs.tabs.find(t=>t.id===tabNow)?.label||'')})}/>)}{pageId==='catalog'&&!catalogFav&&cityFlats.length>0&&cityFlats.length<data.properties.length&&<View style={s.listScope}><Text style={[s.meta,{flex:1}]}>{byCity?homeCity+' · '+allIds.length:tr('Все города · {length}',{length:allIds.length})}</Text><Pressable accessibilityRole="button" disabled={busy} onPress={()=>{setAllCities(!allCities);setListed({page:pageId,count:12});}} style={({pressed})=>[s.listScopeLink,pressed&&s.disabled]}><Text style={s.listScopeText}>{byCity?tr('Показать все города'):tr('Только {homeCity}',{homeCity})}</Text></Pressable></View>}{dealOpen?deal!.kind!=='review'&&block({id:'deal',sender:'assistant',text:'',block:deal!.kind==='job'?'jobs':'bookings',payload:{ids:[deal!.id],role:selectedRole}}):primary.block&&!ownForm&&!placeMsg&&!stayMsg&&block(primary)}{!!primary.block&&!ownForm&&pageId!=='overview'&&hidden>0&&<Button title={tr('Показать ещё {v}',{v:Math.min(12,hidden)})} secondary disabled={busy} onPress={()=>setListed({page:pageId,count:ids.length+12})}/>}</>}
      {/* The menu is not a place for the last card of the conversation: it shows under every other page. */}
      {pageId!=='account'&&shown.map((m,index)=><View key={m.id} onLayout={event=>{const y=event.nativeEvent.layout.y;messageY.current[m.id]=y;if(index===shown.length-1&&m.sender==='assistant'&&m.id===scrollMessage.current&&scrolledTo.current[m.id]!==y){scrolledTo.current[m.id]=y;scroll.current?.scrollTo({y:Math.max(0,y-12),animated:true});}}} style={[s.message,m.sender==='user'?s.user:s.assistant]}>{m.sender==='assistant'&&!!m.text&&m!==placeMsg&&<Text style={s.sender}>AiQonaq</Text>}{!!m.text&&m!==placeMsg&&<Text selectable style={s.text}>{m.text}</Text>}{m.sender==='assistant'&&block(m)}</View>)}
      {earlier.length>0&&<HistoryFold key={selectedRole||''} messages={earlier} render={m=>block(m as Message)} onClear={()=>{const gone=new Set(earlier.map(m=>m.id));historyEnd.current='';setMessages(prev=>prev.filter(m=>!gone.has(m.id)));}}/>}
      {/* In a card's sheet the swipe itself holds its check while the answer is on its way: a spinner under the card grew the sheet and moved it. */}{busy&&!dealOpen&&<Thinking label={tr('Ожидаем ответ сервера')} style={{alignSelf:'flex-start',marginBottom:20}}/>}
      {saveError&&<Text accessibilityRole="alert" style={s.error}>{tr('История ещё не сохранена. Проверьте связь; заявки хранятся на сервере.')}</Text>}
    </RevealProvider></ScrollView>
    {!placeMsg&&!flow&&!!topFoot&&topFoot.node!==true&&<View style={s.dealFoot}>{topFoot.node}</View>}
    {placeMsg&&placeShown&&<PlaceBar property={placeShown} stay={placeMsg.payload?.stay} busy={busy} onChoose={()=>placeMsg.payload?.stay?bookFromMap(placeShown,placeMsg.payload.stay):run('book:'+placeShown.id)}/>}
    {flow?<View style={s.composerWrap}>{flow?.questions[flow.index].choices&&<View style={s.buttonRow}>{flow.questions[flow.index].choices!.map(choice=><Button key={choice.value} title={choice.label} secondary disabled={busy} onPress={()=>send(choice.label)}/>)}</View>}{!!flow&&<View style={s.flowProgress}><Text style={s.flowLabel}>{tr('Вопрос {n} из {total}',{n:flow.index+1,total:flow.questions.length})}</Text><View style={s.buttonRow}>{flow.index>0&&<Button title={tr('Назад')} secondary disabled={busy} onPress={()=>{const previous={...flow,index:flow.index-1};setFlow(previous);say(previous.questions[previous.index].text);}}/>}<Button title={tr('Стоп')} secondary disabled={busy} onPress={()=>send('Стоп')}/></View></View>}{(()=>{const key=flow.questions[flow.index]?.key;return key==='city'||key==='districts'?<AnswerSuggest kind={key==='city'?'city':'district'} multi={key==='districts'} value={input} city={String(flow.answers.city||'')} onChoose={text=>{setInput(text);composer.current?.focus();}}/>:null;})()}<View style={s.composer}><TextInput ref={composer} accessibilityLabel={tr('Ваш ответ')} placeholder={tr('Ваш ответ…')} placeholderTextColor={C.muted} value={input} onChangeText={setInput} style={s.input} maxLength={2500} multiline submitBehavior="submit" onSubmitEditing={()=>send()} editable={ready&&!busy}/><Pressable accessibilityRole="button" accessibilityLabel={tr('Отправить сообщение')} accessibilityState={{disabled:!ready||busy||!input.trim()}} disabled={!ready||busy||!input.trim()} onPress={()=>send()} style={[s.send,(!input.trim()||busy)&&s.disabled]}><Text style={s.sendText}>{busy?tr('Ждите'):tr('Отправить')}</Text></Pressable></View><Text style={s.footnote}>{tr('Данные формы отправятся после проверки и подтверждения.')}</Text></View>:null}</>}</View></PageTransition></View>}</View>
  <KeyboardBar hidden={pageId==='chats'}/></KeyboardAvoidingView>{!!userId&&<CallCenter key={userId} userId={userId} paused={!!legalDue} onOpenChat={(role,roomId)=>{if(role===activeRoleRef.current){dropSheets();setChatInitial({roomId});setPageId('chats');}}}/>}{legalDue&&!legalLater&&<LegalAccept legal={legalDue} role={selectedRole} onAccepted={()=>void load()} onLeave={()=>setLegalLater(true)}/>}</SafeAreaView></ActivityClockProvider></DealFootContext.Provider>;
}
// What the performer confirms in the report (lib/cleaning-report.ts, the same lists the server accepts).
const roomOf=(label:string)=>REPORT_ROOMS.find(([,list])=>list.includes(label))?.[0]||'';
function reportItems(job?:Row){const order=homeOrderOf(job?.description);if(order)return homeChecklist(order);let type='';try{type=(typeof job?.property_details==='string'?JSON.parse(job.property_details):job?.property_details||{}).type||'';}catch{type='';}return VENUE_ITEMS[kindCategory(type)]||ownerList(job?.description)||ROOM_ITEMS;}
// photos: the rules of the place ask for photos before and after (a home order always does), so the report cannot go without them.
// The list is ticked right here, point by point; when the last one is ticked (and the photos are there), the swipe
// «отправить отчёт» comes in its place. What the work pays and when it is due stay on the same screen.
// «Проблема» opens the short list of what went wrong (JobProblem.tsx); «Владелец» opens the chat of the cleaning.
const REPORT_TICKS=new Map<string,boolean[]>();
function Report({items=REPORT_ITEMS,jobId,job,photos=false,busy,onSubmit,onProblem,onOther,onOwner}:{items?:string[];jobId?:string;job?:Row;photos?:boolean;busy:boolean;onSubmit:(body:Row)=>void;onProblem?:(issue:string)=>void;onOther?:(preset?:string)=>void;onOwner?:()=>void}){
  const [asking,setAsking]=useState(false);
  // Q-044: the ticks of the list stay with the cleaning while the app runs: a report closed and opened again keeps them.
  const checkKey=(jobId||'')+'|'+items.join('|');
  const [checks,setChecksRaw]=useState(()=>{const kept=jobId?REPORT_TICKS.get(checkKey):undefined;return kept&&kept.length===items.length?kept:items.map(()=>false);}),[report,setReport]=useState(''),[before,setBefore]=useState(0),[after,setAfter]=useState(0),[afterMissing,setAfterMissing]=useState<string[]>([]),[beforeMissing,setBeforeMissing]=useState<string[]>([]),need=photos&&!!jobId&&(!before||!after||afterMissing.length>0);
  // Room heads only for the room list; an owner's own list has no rooms (Q-051: «Спальня» over «Вынести мусор»).
  const setChecks=(next:(prev:boolean[])=>boolean[])=>setChecksRaw(prev=>{const v=next(prev);if(jobId){REPORT_TICKS.set(checkKey,v);void saveTicks(jobId,items,v);}return v;});
  // Q-044 (24.12): after a restart of the app the ticks come back from the phone, by the id of the cleaning.
  useEffect(()=>{if(!jobId||REPORT_TICKS.has(checkKey))return;let live=true;void readTicks(jobId,items).then(kept=>{if(live&&kept){REPORT_TICKS.set(checkKey,kept);setChecksRaw(prev=>prev.some(Boolean)?prev:kept);}});return ()=>{live=false;};},[checkKey]);
  const byRoom=items.every(l=>!!roomOf(l));
  // D-046: the places to shoot by the rooms of the object (a home order keeps the free tiles).
  const places=useMemo(()=>{/* Q-749: a home order shoots its rooms too, by the rooms of the order. */const home=homeOrderOf(job?.description);if(home)return photoPlaces('apartment',Number(home.rooms)||1);let d:Row={};try{d=typeof job?.property_details==='string'?JSON.parse(job.property_details):job?.property_details||{};}catch{d={};}return photoPlaces(String(d.type||''),Number(job?.rooms)||Number(d.rooms)||1);},[job?.property_details,job?.description,job?.rooms]);
  const done=checks.filter(Boolean).length,left=items.length-done,ready=!left&&!need;
  // D-103: with photos the report is one step at a time (Turo, alias): the step follows the work (all places shot before,
  // the list ticked, all places shot after) until the cleaner taps a step bar; the other steps stay mounted but hidden,
  // so an upload or a count under way is not cut off.
  const spots=places?.length||0,paged=photos&&!!jobId,beforeDone=before>0&&!beforeMissing.length,afterDone=after>0&&!afterMissing.length;
  const auto=!beforeDone?0:left?1:!afterDone?2:3,[picked,setPicked]=useState<number|null>(null),view=paged?picked??auto:0;
  const stepNames=[tr('фото до уборки'),tr('чек-лист'),tr('фото после уборки'),tr('отчёт')];
  const stepOk=[beforeDone,!left,afterDone,ready][view];
  const stepLeft=view===0?(before?beforeMissing.length:spots):view===1?left:view===2?(after?afterMissing.length:spots):0;
  const rise=useRef(new Animated.Value(0)).current;
  useEffect(()=>{if(ready)Animated.spring(rise,{toValue:1,friction:7,tension:90,useNativeDriver:true}).start();else rise.setValue(0);},[ready]);
  const due=Number(job?.end)?dateText(new Date(Number(job!.end)*1000),{timeZone:'Asia/Almaty',hour:'2-digit',minute:'2-digit'}):'';
  const minutesLeft=Number(job?.end)?Math.max(0,Math.round((Number(job!.end)-Date.now()/1000)/60)):0;
  // The swipe stays pinned under the list in its sheet (SheetPane): it is there from the start, pale until the list (and the photos) are done.
  const send=<Animated.View accessibilityLiveRegion="polite" style={{transform:[{scale:rise.interpolate({inputRange:[0,1],outputRange:[1,1.02]})}]}}><SwipeConfirm label={ready?tr('Проведите, чтобы сдать отчёт'):left?tr('Сдать отчёт · осталось {n}',{n:left}):!before?tr('Сдать отчёт · нужны фото до уборки'):after&&afterMissing.length?tr('Сдать отчёт · нет фото: {list}',{list:afterMissing.map(x=>tr(x)).join(', ')}):tr('Сдать отчёт · нужны фото после уборки')} disabled={busy||!ready} onConfirm={()=>onSubmit({checklist:checks,report:report.trim()||REPORT_DONE,...(items!==REPORT_ITEMS&&!Object.values(VENUE_ITEMS).includes(items)?{items}:{})})}/></Animated.View>;
  const nextStep=<View style={{gap:8}}>
    {!stepOk&&stepLeft>0&&<Text style={[s.meta,{textAlign:'center'}]}>{view===1?tr('Отметьте ещё: {n}',{n:stepLeft}):tr('Осталось мест: {n}',{n:stepLeft})}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:!stepOk}} disabled={!stepOk||busy} onPress={()=>setPicked(view+1)} style={({pressed})=>[rp.next,(!stepOk||busy)&&{opacity:.35},pressed&&{opacity:.85}]}><Text style={rp.nextText}>{tr('Дальше: {what}',{what:stepNames[view+1]})}</Text></Pressable>
  </View>;
  return <SheetPane style={[s.card,{gap:12}]} footer={paged&&view<3?nextStep:send}>
    {/* D-017: the steps in the order of the work (photos before, the list, photos after, the swipe) under one bar. */}
    {(()=>{const shots=paged,steps=shots?stepNames:[tr('чек-лист'),tr('отчёт')],at=shots?view:(left?0:1);
     return <View accessibilityRole="progressbar" accessibilityLabel={tr('Шаг {n} из {m}: {what}',{n:at+1,m:steps.length,what:steps[at]})} style={{gap:8}}>
      <View style={{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:12}}><Text accessibilityRole="header" style={[s.eventTitle,{flex:1}]}>{tr('Шаг {n} из {m} · {what}',{n:at+1,m:steps.length,what:steps[at]})}</Text>{!!due&&<Text style={[s.meta,{fontWeight:'600',color:minutesLeft<=15?C.warning:C.muted}]}>{/* Q-558: hours and minutes, as the card's timer, so «157 мин» is not read as the norm. */minutesLeft>=60?tr('осталось {h} ч {m} мин · до {due}',{h:Math.floor(minutesLeft/60),m:minutesLeft%60,due}):minutesLeft>0?tr('осталось {m} мин · до {due}',{m:minutesLeft,due}):tr('до {due}',{due})}</Text>}</View>
      <View style={{flexDirection:'row',gap:4}}>{steps.map((x,i)=>{const open=shots&&i<=Math.max(auto,view)&&i!==view;return <Pressable key={x} accessibilityRole={open?'button':undefined} accessibilityLabel={open?tr('Открыть шаг: {what}',{what:x}):undefined} disabled={!open} onPress={()=>setPicked(i)} hitSlop={{top:10,bottom:10}} style={{flex:1,height:4,borderRadius:2,backgroundColor:i<=at?C.ink:C.line}}/>;})}</View>
      {!!job&&<Text numberOfLines={1} style={s.meta}>{[job.title,Number(job.fee)>0?money(Number(job.fee)):''].filter(Boolean).join(' · ')}</Text>}
     </View>;})()}
    {/* The photos before come first (cleaner audit 2026-12-02: they stood under the list, asked for after the cleaning). */}
    {paged&&<View style={[{gap:8},view!==0&&rp.hidden]}><JobPhotoPair jobId={jobId} role="cleaner" only="before" disabled={busy} onBefore={setBefore} onBeforeMissing={setBeforeMissing} tiles places={places}/></View>}
    <View style={[{gap:12},paged&&view!==1&&rp.hidden]}><Text style={rp.step}>{tr('ЧЕК-ЛИСТ · {done} ИЗ {length}',{done,length:items.length})}</Text>
    <View>{items.map((label,i)=>{const last=left===1&&!checks[i],room=byRoom?roomOf(label):'',head=!!room&&room!==roomOf(items[i-1]||'');return <React.Fragment key={label}>{head&&<Text accessibilityRole="header" style={[s.meta,{marginTop:i?12:0,fontWeight:'600'}]}>{tr(room)}</Text>}<Pressable accessibilityRole="checkbox" accessibilityLabel={tr(label)} accessibilityState={{checked:checks[i],disabled:busy}} disabled={busy} onPress={()=>setChecks(prev=>prev.map((v,k)=>k===i?!v:v))} style={({pressed})=>[{minHeight:48,flexDirection:'row',alignItems:'center',gap:12,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},pressed&&{opacity:.7}]}>
      <View style={{width:24,height:24,borderRadius:8,borderWidth:2,alignItems:'center',justifyContent:'center',borderColor:checks[i]?C.success:last?C.accent:C.lineStrong,backgroundColor:checks[i]?C.success:C.surface}}>{checks[i]&&<Text style={{color:C.surface,fontSize:14,fontWeight:'600',lineHeight:20}}>✓</Text>}</View>
      <Text style={[s.text,{flex:1},checks[i]&&{color:C.muted,textDecorationLine:'line-through'}]}>{tr(label)}</Text>{last&&<Text style={[s.meta,{color:C.accent,fontWeight:'600'}]}>{tr('Отметить')}</Text>}
    </Pressable></React.Fragment>;})}</View></View>
    {paged&&<View style={[{gap:8},view!==2&&rp.hidden]}><JobPhotoPair jobId={jobId} role="cleaner" only="after" disabled={busy} onAfter={setAfter} onAfterMissing={setAfterMissing} tiles places={places}/></View>}
    {(!paged||view===3)&&<TextInput accessibilityLabel={tr('Замечания к отчёту')} style={s.field} placeholder={tr('Замечания, если есть')} placeholderTextColor={C.muted} multiline value={report} onChangeText={setReport} maxLength={1500} editable={!busy}/>}
    {(!!onProblem||!!onOwner)&&<View style={{flexDirection:'row',gap:8}}>
      {!!onProblem&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Проблема')} disabled={busy} onPress={()=>setAsking(true)} style={({pressed})=>[rp.side,(pressed||busy)&&{opacity:.6}]}><Image source={menuIcons.alert} style={rp.icon}/><Text style={rp.text}>{tr('Проблема')}</Text></Pressable>}
      {!!onOwner&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Чат с владельцем')} disabled={busy} onPress={onOwner} style={({pressed})=>[rp.side,(pressed||busy)&&{opacity:.6}]}><Image source={menuIcons.messages} style={rp.icon}/><Text style={rp.text}>{tr('Владелец')}</Text></Pressable>}
    </View>}
    {!!onProblem&&<JobProblem jobId={jobId} visible={asking} busy={busy} onClose={()=>setAsking(false)} onSend={issue=>{setAsking(false);onProblem(issue);}} onOther={(preset?:string)=>{setAsking(false);onOther?.(preset);}}/>}
  </SheetPane>;
}
const rp=StyleSheet.create({hidden:{display:'none'},next:{minHeight:T.control.primary,borderRadius:T.radius.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center',paddingHorizontal:24},nextText:{...type.body,color:C.onAccent,fontWeight:'600'},step:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:4},side:{flex:1,minHeight:T.control.primary,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},icon:{width:18,height:18,tintColor:C.ink},text:{...type.label,color:C.ink,fontWeight:'600'}});
// «Нужно ваше решение» on top of «Уведомления»: the deals of the role whose next step is the person's own, one button each.
function waitingFor(role:Role,data:Row,open:(kind:'booking'|'job',id:string)=>void){
 const now=Number(data.serverTime)||Date.now()/1000,threads=role==='owner'?ownerThreads(data,now):role==='cleaner'?cleanerThreads(data,now):guestThreads(data,now,data.paymentMode);
 return threads.filter(t=>t.yours&&!t.finished).sort((a,b)=>Number(b.kind==='booking'&&b.current===0)-Number(a.kind==='booking'&&a.current===0)).map(t=>{const ask=t.kind==='booking'&&t.tag==='Бронь'&&t.current===0&&role==='owner';// The cleaner has steps, not decisions (cleaner audit 2026-12-04: «Решить» over «Начать уборку»): the button names the step.
  const step=t.steps[t.current]?.key,job=role==='cleaner'&&t.kind==='job'?(data.jobs||[]).find((j:Row)=>j.id===t.id):undefined;
  const action=ask?tr('Ответить'):job?(step==='clean'?(job.status==='in_progress'?tr('Сдать отчёт'):tr('Начать')):step==='pay'?tr('Подтвердить'):tr('Открыть')):tr('Решить');
  return {key:t.kind+':'+t.id,title:(ask?tr('Заявка'):tr(t.tag))+' · '+t.title,line:t.line,action,heading:role==='cleaner'?tr('Ваш шаг'):undefined,onPress:()=>open(t.kind,t.id)};});
}
// What the report says when the performer adds no remark of their own.
const REPORT_DONE='Всё сделано по чек-листу, замечаний нет.';
// Every tap is noted, so a request that follows it lights the loading line (background refreshes do not).
// Bookings and cleanings from now to later, then the past; a group gets its title where it starts.
function byTime(ids:string[],items:Row[]):{id:string;title:string}[]{
 const chosen=ids.map(id=>items.find((item:Row)=>item.id===id)).filter(Boolean) as Row[];
 if(chosen.length<2)return ids.map(id=>({id,title:''}));
 return groupRecords(chosen,Math.floor(Date.now()/1000)).map((item,i,all)=>({id:item.id,title:item._group!==all[i-1]?._group?recordGroupLabels[item._group]:''}));
}
// The archive of the owner's «Заявки»: newest first, a title where a month starts («Ноябрь 2026»).
function byMonth(ids:string[],items:Row[]):{id:string;title:string}[]{
 const chosen=(ids.map(id=>items.find((item:Row)=>item.id===id)).filter(Boolean) as Row[]).sort((a,b)=>b.start-a.start);
 const month=(at:number)=>{const t=dateText(new Date(at*1000),{timeZone:'Asia/Almaty',month:'long',year:'numeric'}).replace(/\s*г\.?$/,'');return t.charAt(0).toUpperCase()+t.slice(1);};
 return chosen.map((item,i)=>({id:item.id,title:i===0||month(chosen[i-1].start)!==month(item.start)?month(item.start):''}));
}
// The status bar is set once, here, for every screen: a screen that set none (the sign-in one) was left with the
// system's white signs on a light page after the splash had gone.
// Where the person is starts being known at launch, before sign-in, if they allowed it before (no prompt here).
// The typeface of the name is read before the first screen is drawn (the splash covers that moment); if the file
// cannot be read, the titles stay in the system typeface.
function Fonted({children}:{children:React.ReactNode}){const [fonts,fontError]=useFonts({Unbounded:require('./assets/fonts/Unbounded-SemiBold.ttf')});return fonts||fontError?<>{children}</>:null;}
// The language is known before the first frame (the phone's, then the saved choice: src/lang.ts); a change draws
// the whole app again, so every screen speaks the new language at once.
startLang();
setupNotifications();
// Q-778: a cleaning first offered to the owner's regular cleaner says so in the owner's card while nobody responded.
function regularAsked(j:Row,clock:number){return j.regular_offer&&Number(j.regular_offer.until)>clock?(j.regular_offer.name?tr('Предложили постоянному: {name}',{name:String(j.regular_offer.name)}):tr('Предложили постоянному исполнителю')):undefined;}
export default function App(){useLang();return <SafeAreaProvider><View style={{flex:1}} onStartShouldSetResponderCapture={markGesture}><EntryStatusBar/><Fonted><Chat/></Fonted><LoadingBar/><BrandMoment/><RolePlate/><EntrySplash/><RoleIntroHost/><PasskeyOfferHost/><PaidStartHost/></View></SafeAreaProvider>;}
