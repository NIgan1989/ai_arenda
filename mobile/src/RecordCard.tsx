import {t,tServer} from '../../lib/i18n';
import {jobPayNote} from '../../lib/regular-cleaner-text';
import {timeLeft} from './time-left';
import {wordsOf} from '../../lib/stay-words';
import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Platform,LayoutAnimation,UIManager,Image} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {SwipeConfirm} from './SwipeConfirm';
import {useActivityClock} from './ActivityTimer';
import {request} from './api';
import {money,type Row} from './model';
import {Photo} from './ListingMedia';
import {PhotoTap} from './PhotoGallery';
import {processJourney} from '../../lib/process-journey';
import {processStatus} from '../../lib/process-status';
import {canRate} from '../../lib/review-window';
import {recordSpan,hallLine,bookingWhen} from '../../lib/record-span';
import type {ProcessThread} from '../../lib/process-threads';
import {menuIcons,type MenuIcon} from './AccountRows';
import {PopRow,PopSheet} from './PopSheet';
const tones:Record<string,[string,string]>={success:[C.successSoft,C.success],warning:[C.warningSoft,C.warning],active:[C.surfaceAlt,C.ink],neutral:[C.surfaceAlt,C.muted],danger:[C.dangerSoft,C.danger]};
// «На карте»: a small pill next to the place of a booking, a cleaning or an object, in a chat's subject line too.
// It opens the home map on that pin (MapHome, map-memory.ts targetPin).
// Q-872: the folded row names the next step as a step («дальше: отметить приход»), not as the button's own words: «Вы
// назначены · Я на месте» read as if the cleaner were already there.
const rowNext=(next:string)=>t('дальше: {next}',{next:next===t('Я на месте')?t('отметить приход'):next.charAt(0).toLowerCase()+next.slice(1)});
export function MapLink({onPress,label=t('Показать на карте'),bare=false}:{onPress:()=>void;label?:string;bare?:boolean}){
 // bare: the pin alone, where the words would take the room of the title (the chat's head, Q-674).
 return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({pressed})=>[r.mapLink,pressed&&r.dim]}><View style={r.mapPin}><View style={r.mapPinDot}/></View>{!bare&&<Text style={r.mapLinkText}>{t('На карте')}</Text>}</Pressable>;
}
export function RecordFacts({rows}:{rows:(readonly [string,string,boolean?]|false|null|undefined|'')[]}){
 const shown=rows.filter(Boolean) as (readonly [string,string,boolean?])[];if(!shown.length)return null;
 return <View style={r.facts}>{shown.map(([label,value,secret],index)=><View key={label} style={[r.fact,index>0&&r.factLine,secret&&r.factPrivate]}><Text style={r.factLabel}>{label}</Text><Text style={r.factValue}>{value}</Text></View>)}</View>;
}
// `swipe`: the action confirms a fact or a promise, so as the main action of a card it is a track to swipe; the words on the
// track say what is confirmed, and `onSwipe` (when given) sends it at once, without the «Подтвердите действие» card.
// The sheet a card is shown in may pin its buttons at the bottom (2026-11-26): however long the card, its main action
// stays in sight under the scroll. The sheet gives this setter; a card then hands it its buttons instead of drawing them.
// Several open cards may offer their buttons; the sheet pins the last one's (active) and the others keep theirs inline.
// `tapped`: when the person opened that card by a tap (Q-963): the card they opened holds the bottom even when another open card re-registers later.
export const DealFootContext=createContext<{set:(key:string,node:React.ReactNode|null,tapped?:number)=>void;active:string}|null>(null);
// Under «Ещё» the same action stays an ordinary button with its confirmation card.
// row: a side action shown in the card as a plain button under the status line, not under «Ещё» (the performer's
// «Я на месте» / «Гость ещё здесь», the owner's «Подождать 30 минут» while the guest is still inside).
export type RecordAction={title:string;onPress:()=>void;kind:'main'|'side'|'danger';disabled?:boolean;note?:string;swipe?:string;onSwipe?:()=>void;icon?:MenuIcon;row?:boolean};
export function RecordActions({actions,busy,soft=false}:{actions:(RecordAction|false|null|undefined|''|0)[];busy:boolean;soft?:boolean}){
 const [focused,setFocused]=useState(''),all=actions.filter(Boolean) as RecordAction[],mains=all.filter(a=>a.kind==='main'),side=all.filter(a=>a.kind==='side'),danger=all.filter(a=>a.kind==='danger');
 if(!all.length)return null;
 const button=(a:RecordAction,box:any,text:any)=><Pressable key={a.title} accessibilityRole="button" accessibilityLabel={a.title} accessibilityState={{disabled:busy||!!a.disabled}} disabled={busy||!!a.disabled} onPress={a.onPress} onFocus={(e:any)=>{if(Platform.OS!=='web'||e?.target?.matches?.(':focus-visible'))setFocused(a.title);}} onBlur={()=>setFocused('')} style={({pressed})=>[r.action,box,focused===a.title&&r.focus,(pressed||busy||a.disabled)&&r.dim]}><Text style={[r.actionText,text]}>{a.title}</Text></Pressable>;
 // Under «Ещё» every action is a row of a list, as the rows of a booking in Airbnb («Написать», «Как добраться», «Правила»).
 if(soft){const list=[...mains,...side,...danger];return <View>{list.map((a,i)=><PopRow key={a.title} icon={a.icon||(a.kind==='danger'?'trash':'dot')} title={a.title} danger={a.kind==='danger'} disabled={busy||!!a.disabled} last={i===list.length-1} onPress={a.onPress}/>)}</View>;}
 return <View style={r.actions}>{mains.map((a,i)=><React.Fragment key={a.title}>{a.swipe&&!i&&!soft?<SwipeConfirm key={a.swipe} label={a.swipe} disabled={busy||!!a.disabled} onConfirm={a.onSwipe||a.onPress}/>:button(a,i||soft?r.next:r.main,i||soft?r.nextText:r.mainText)}{!!a.note&&<Text style={r.actionNote}>{a.note}</Text>}</React.Fragment>)}{side.length>0&&<View style={r.sideRow}>{side.map(a=>button(a,r.side,r.sideText))}</View>}{danger.map(a=>button(a,r.danger,r.dangerText))}</View>;
}
// A booking, a cleaning or a task in short: what, when, how much, the step it is at and one line on what happens now.
// One big button, and only for the step a person has to take; a tap on the card opens the facts, every other action is
// under «Ещё», three dots in the corner. No step numbers: the line says what is now and what comes next.
// `thread` is the same thread as on the home sheet (owner and assigned performer), so the step and the line match it.
type Maybe<V>=V|false|null|undefined|''|0;
// `compact` (the «Мои брони» list): the card is one short row (what, how much, when, the status) and opens in place
// into the whole card by a tap; the title row of an open card folds it back. `startOpen` opens it at once (a stay going on now).
// A guest's request waits for the owner's answer: the time left, large, with a line that runs out, as a taxi app says
// when the car comes. The interval is held for the guest and nothing is charged yet.
export function AnswerWait({item,bare=false}:{item:Row;bare?:boolean}){
 const now=useActivityClock(),until=Number(item.expires_at)||0,from=Number(item.created_at)||until-900,left=until-now;
 if(!now||!until||left<=0)return null;
 const share=Math.max(0,Math.min(1,left/Math.max(60,until-from))),mm=Math.floor(left/60),ss=String(left%60).padStart(2,'0');
 return <View accessible accessibilityLabel={t('Владелец ответит через {v}',{v:mm+':'+ss})} style={[r.wait,bare&&r.waitBare]}><Text style={r.waitLabel}>{t('Владелец ответит через')}</Text><Text style={r.waitDigits}>{mm}:{ss}</Text><View style={r.waitBar}><View style={[r.waitFill,{width:`${Math.round(share*100)}%` as const}]}/></View><Text style={r.waitNote}>{t('Время придержано для вас. Платить пока не нужно.')}</Text></View>;
}
if(Platform.OS==='android')UIManager.setLayoutAnimationEnabledExperimental?.(true);
// «Ещё»: the three dots open a small sheet of rows (board «Экраны старой версии», 2026-11-26, as «Что изменить?» in Airbnb)
// instead of a list at the very end of a long card. A row closes the sheet first; on iPhone the next sheet waits for
// this one to slide away, since two modals cannot move at once.
function MoreSheet({open,onClose,actions,busy,extra}:{open:boolean;onClose:()=>void;actions:Maybe<RecordAction>[];busy:boolean;extra?:React.ReactNode}){
 const later=(run:()=>void)=>()=>{onClose();setTimeout(run,Platform.OS==='ios'?450:0);};
 const rows=(actions.filter(Boolean) as RecordAction[]).map(a=>({...a,onPress:later(a.onPress)}));
 return <>{extra}<PopSheet visible={open} title={t('Ещё')} onClose={onClose}><RecordActions soft busy={busy} actions={rows}/></PopSheet></>;
}
const smooth=()=>LayoutAnimation.configureNext(LayoutAnimation.create(220,LayoutAnimation.Types.easeInEaseOut,LayoutAnimation.Properties.opacity));
// The owner's fee for one booking, to show the sum as top apps do (Airtasker, alias): what the guest pays, minus the
// service's fee, what stays. The rate and its cap come from the server; during the free start the fee is zero.
export type OwnerFee={rate:number;max:number;freeUntil:number|null;charge?:boolean};
let feeCache:Promise<OwnerFee>|null=null;
export function useOwnerFee(on:boolean){
 const [fee,setFee]=useState<OwnerFee|null>(null);
 useEffect(()=>{if(!on)return;let live=true;
  feeCache=feeCache||Promise.all([request('/api/operations/service-billing/state',undefined,undefined,undefined,'owner'),request('/api/operations/autopilot/state').catch(()=>null)]).then(([b,a]:any[])=>({rate:Number(b?.rates?.owner??400),max:Number(b?.rates?.ownerMax??0),freeUntil:a?.billing?.freeUntil??null,charge:a?.settings?.charge!==false}));
  feeCache.then(v=>{if(live)setFee(v);}).catch(()=>{feeCache=null;});
  return()=>{live=false;};},[on]);
 return fee;
}
export function feeOf(amount:number,fee:OwnerFee,at:number){
 // The service takes no fee yet (billing off): the request says so, as «Доходы» does (owner audit 2026-12-04, 13).
 if(fee.charge===false||fee.freeUntil&&fee.freeUntil>at)return 0;
 let v=Math.floor((amount*fee.rate+5000)/10000);if(fee.max>0)v=Math.min(v,fee.max);return Math.max(0,Math.min(v,amount));
}
// The owner's quick answer to a request: the approval card of the booking and how to send the decision.
// payout: the owner's Kaspi details (where the guest transfers); onMethod opens «Реквизиты для оплаты».
// D-062: onSavePayout saves the first Kaspi right in the request (POST /api/operations/payout); name is the recipient
// the guest sees, taken from the profile, asked in the card only when the profile has none.
export type OwnerAsk={card:Row;onDecide:(body:Row)=>void;onReview:()=>void;payout?:Row|null;onMethod?:(page:'payout')=>void;onSavePayout?:(body:{phone:string;recipient:string;link:string})=>Promise<boolean>;name?:string};
// D-062 (Turo «Payment method»): where the guest pays is one field with «Сохранить» inside the request, not a frame
// that sends the owner to the settings. The swipe below stays grey until the number is saved.
// «ТЕСТ · Павлодар · Гость 1» is called by its last part, a plain name stays whole.
const shortName=(name:unknown)=>{const v=String(name||'').trim();return v.includes(' · ')?v.split(' · ').pop()!.trim():v;};
export function KaspiInline({name,busy,onSave}:{name:string;busy:boolean;onSave:(body:{phone:string;recipient:string;link:string})=>Promise<boolean>}){
 const [phone,setPhone]=useState('+7 '),[who,setWho]=useState(''),[saving,setSaving]=useState(false);
 // Q-848: the account's own number comes in by itself, as in «Реквизиты для оплаты» (D-033); a number typed first stays.
 useEffect(()=>{let live=true;request('/api/account').then(v=>{const own=String(v?.payoutPhone||'');if(live&&/^\+7\d{10}$/.test(own))setPhone(p=>p.replace(/\D/g,'').length>1?p:'+7 '+own.slice(2,5)+' '+own.slice(5,8)+' '+own.slice(8,10)+' '+own.slice(10));}).catch(()=>{});return()=>{live=false;};},[]);
 const digits=phone.replace(/\D/g,'').slice(-10),recipient=(name||who).trim(),ready=digits.length===10&&recipient.length>=2;
 const save=async()=>{if(!ready||saving)return;setSaving(true);try{await onSave({phone:'+7'+digits,recipient,link:''});}finally{setSaving(false);}};
 return <View style={r.kaspiBox}>
  <Text style={r.payTitle}>{t('Куда гостю платить')}</Text>
  <Text style={r.payNote}>{t('Номер Kaspi увидит только этот гость после принятия')}</Text>
  {!name&&<TextInput accessibilityLabel={t('Имя получателя')} value={who} onChangeText={setWho} maxLength={60} placeholder={t('Имя получателя, как в Kaspi')} placeholderTextColor={C.muted} style={r.kaspiField}/>}
  <View style={r.kaspiRow}><TextInput accessibilityLabel={t('Номер Kaspi')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="+7 7XX XXX XX XX" placeholderTextColor={C.muted} style={[r.kaspiField,r.grow]}/>
   <Pressable accessibilityRole="button" accessibilityLabel={t('Сохранить Kaspi')} disabled={!ready||saving||busy} onPress={()=>void save()} style={({pressed})=>[r.kaspiSave,(!ready||saving||busy)&&r.dimmed,pressed&&r.dim]}><Text style={r.askPayText}>{saving?t('Сохраняем…'):t('Сохранить')}</Text></Pressable></View>
  {!!name&&<Text style={r.payNote}>{t('Получатель: {name}',{name})}</Text>}
 </View>;
}
// «•• 45 67»: only the last digits of a Kaspi number, as a bank card shows «•• 0222».
// D-037: the guest's initials in a round mark, as on the owner's other rows.
const initials=(name:string)=>String(name||'').replace(/[·,.]/g,' ').split(/\s+/).filter(Boolean).slice(-2).map(w=>w.charAt(0).toUpperCase()).join('')||'Г';
const tail=(phone:string)=>{const d=String(phone||'').replace(/\D/g,'');return d.length>=4?'•• '+d.slice(-4,-2)+' '+d.slice(-2):'';};
export function DealCard({kind,item,role,userId,application,thread,line:own,actions,busy,always,details,extra,onMap,compact=false,startOpen=false,request,place,onRoute}:{onRoute?:()=>void;request?:OwnerAsk;kind:'booking'|'job';item:Row;role:string;userId:string;application?:Row;thread?:ProcessThread|null;line?:string|null;actions:Maybe<RecordAction>[];busy:boolean;always?:React.ReactNode;details?:React.ReactNode;extra?:React.ReactNode;onMap?:()=>void;compact?:boolean;startOpen?:boolean;place?:React.ReactNode}){
 const [open,setOpen]=useState(false),[more,setMore]=useState(false),[unfolded,setUnfolded]=useState(startOpen),[tapped,setTapped]=useState(0),clock=useActivityClock();
 // Q-132: «Отклонить» asks once more with a swipe: one stray tap sent the guest a refusal that cannot be taken back.
 const [declining,setDeclining]=useState(false);
 const ownerFee=useOwnerFee(kind==='booking'&&!!request);
 let pics:string[]=[];try{pics=Array.isArray(item.property_photos)?item.property_photos:JSON.parse(item.property_photos||'[]');}catch{pics=[];}
 // A finished stay not yet rated waits for the guest: «Мои брони · 1 ждёт вас» on the map counts it, so the row says why (2026-11-29).
 const rating=kind==='booking'&&role==='guest'&&item.guest_id===userId&&clock>0&&canRate(item,clock);
 // Opened, the card asks once, in its «Оцените» row; the status says what happened (guest audit 2026-12-02).
 const status=rating?{label:compact&&!unfolded?wordsOf(item).rate:wordsOf(item).done,tone:'warning',bucket:'done'}:processStatus(kind,item,role,userId,application),[,ink]=tones[status.tone]||tones.neutral,flow=processJourney(kind,item,role==='guest'&&item.guest_id===userId,role==='cleaner'?application:null);
 const total=thread?thread.steps.length:flow.labels.length,done=thread?thread.finished:flow.done,step=Math.min(thread?thread.current:flow.current,total-1),line=flow.stopped?flow.hint:thread?thread.line:own||flow.hint;
 // «Маршрут» to the home on our map, for the guest from a day before the arrival till leaving (2026-11-29).
 const all=[...actions,!!onRoute&&{title:t('Маршрут'),kind:'side' as const,row:true,onPress:onRoute}].filter(Boolean) as RecordAction[],main=all.find(a=>a.kind==='main'),rowed=all.filter(a=>a.row&&a!==main),rest:Maybe<RecordAction>[]=[...all.filter(a=>a!==main&&!rowed.includes(a)),!!onMap&&{title:t('Показать на карте'),kind:'side' as const,icon:'map' as const,onPress:onMap}];
 const hasMore=rest.some(Boolean)||!!extra;
 const dots=(on:boolean,show:boolean)=>show?<Pressable accessibilityRole="button" accessibilityLabel={on?t('Скрыть'):t('Ещё')} accessibilityState={{expanded:on}} hitSlop={8} onPress={()=>{smooth();setMore(v=>!v);}} style={({pressed})=>[r.dots,pressed&&r.dim]}><Text style={r.dotsText}>•••</Text></Pressable>:null;
 const flip=()=>{smooth();setOpen(v=>!v);};
 // Pinned under the sheet's scroll: the guest's «Написать | Отменить» while the owner answers, else the main action.
 const footing=useContext(DealFootContext),foot=footing?.set,latest=useRef({main,all,request});latest.current={main,all,request};
 const waiting=kind==='booking'&&item.status==='requested'&&item.guest_id===userId&&clock>0&&Number(item.expires_at)>clock&&!request;
 const chat=all.find(a=>a.title===t('Открыть чат')),cancel=all.find(a=>a.kind==='danger');
 const press=(pick:()=>RecordAction|undefined)=>()=>pick()?.onPress();
 const button=(a:RecordAction|undefined,title:string,style:object,text:object,pick:()=>RecordAction|undefined)=>a?<Pressable accessibilityRole="button" accessibilityLabel={a.title} disabled={busy} onPress={press(pick)} style={({pressed})=>[r.waitButton,style,(pressed||busy)&&r.dim]}><Text style={[r.actionText,text]}>{title}</Text></Pressable>:null;
 const waitRow=<View style={r.waitButtons}>{button(chat,t('Написать'),r.waitChat,r.waitChatText,()=>latest.current.all.find(a=>a.title===t('Открыть чат')))}{button(cancel,t('Отменить'),r.waitCancel,r.waitCancelText,()=>latest.current.all.find(a=>a.kind==='danger'))}</View>;
 const ownerAsk=kind==='booking'&&item.status==='requested'&&!!request&&clock>0&&Number(item.expires_at)>clock;
 const visible=!compact||unfolded,offer=!!foot&&visible&&(ownerAsk||(waiting?!!(chat||cancel):!!main)),pinned=offer&&footing?.active===item.id;
 // The owner's answer to a request: the swipe «принять» and «Отклонить», pinned as well (2026-11-26).
 const askCard=ownerAsk?request!.card:null,askLow=(v:string)=>v.charAt(0).toLowerCase()+v.slice(1);
 const askDecide=(what:string)=>{const q=latest.current.request;if(!q)return;const c=q.card;q.onDecide({id:c.id,revision:c.revision,action:what,reason:'',cleaningFee:Number(c.cleaningFee)||0});};
 // No Kaspi yet: the guest would not see where to pay, so the swipe asks for it first (audit 2026-12-02).
 const noPay=!!request&&!request.payout?.phone;
 // D-082 (2026-12-29, agreed): without Kaspi the grey swipe itself says what to do, so the pinned bottom is low and the field above stays in view.
 const askRow=askCard?<View style={r.askButtons}>{<SwipeConfirm label={noPay?t('Сначала сохраните Kaspi'):askCard.depositLabel?t('Проведите: {v}',{v:askLow(t('Подтвердить {v}',{v:askLow(askCard.depositLabel)}))}):t('Проведите, чтобы принять')} disabled={busy||noPay} onConfirm={()=>askDecide(latest.current.request?.card.depositLabel?'deposit':'accept')}/>}{!noPay&&!!askCard.depositLabel&&<Pressable accessibilityRole="button" accessibilityLabel={t('Без депозита')} disabled={busy} onPress={()=>askDecide('accept')} style={({pressed})=>[r.askReject,(pressed||busy)&&r.dim]}><Text style={r.askRejectText}>{t('Без депозита')}</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel={t('Отклонить заявку')} disabled={busy} onPress={()=>{const q=latest.current.request;if(q?.card.requiresReason)q.onReview();else setDeclining(true);}} style={({pressed})=>[r.askReject,(pressed||busy)&&r.dim]}><Text style={r.askRejectText}>{t('Отклонить')}</Text></Pressable></View>:null;
 const declineRow=askCard&&declining?<View style={r.askButtons}><Text style={r.riskWhy}>{t('Гость сразу получит отказ, вернуть заявку нельзя.')}</Text><SwipeConfirm label={t('Проведите: отклонить заявку')} disabled={busy} onConfirm={()=>{setDeclining(false);askDecide('reject');}}/><Pressable accessibilityRole="button" accessibilityLabel={t('Не отклонять')} disabled={busy} onPress={()=>setDeclining(false)} style={({pressed})=>[r.askReject,(pressed||busy)&&r.dim]}><Text style={r.askRejectText}>{t('Не отклонять')}</Text></Pressable></View>:null;
 const pinnedNode=!offer?null:ownerAsk?(declineRow||askRow):waiting?waitRow:<View>{/* Q-990: in a list the pinned swipe names its card, so «возврат получен» of №3 is not taken for the open bath. */compact&&<Text numberOfLines={1} accessibilityLabel={kind==='job'?t('Для уборки: {title}',{title:item.title}):t('Для брони: {title}',{title:item.title})} style={r.rowWhen}>{item.title}</Text>}<RecordActions busy={busy} actions={[{...main!,onPress:()=>latest.current.main?.onPress(),onSwipe:()=>{const m=latest.current.main;(m?.onSwipe||m?.onPress)?.();}}]}/></View>;
 // Q-963: a card opened by a tap with nothing to do still holds the bottom (empty), so the swipe of another open card
 // («получено 8 500 ₸» of №3) is not pinned under the booking the owner is reading.
 const claim=compact&&unfolded&&tapped>0?tapped:0;
 useEffect(()=>{if(!foot)return;foot(item.id,pinnedNode??(claim?true:null),claim);return()=>foot(item.id,null);},[foot,claim,offer,waiting,ownerAsk,busy,noPay,askCard?.id,askCard?.revision,askCard?.depositLabel,main?.title,main?.swipe,main?.disabled,main?.note,!!chat,!!cancel,item.id,declining]);
 // D-049: the guest's request in «Мои брони» is a card of its own: the photo, when and the price, «Ждёт ответа
 // владельца», by when the answer comes with a line that runs, and «Чат | Отменить заявку» under it, without opening the row.
 if(compact&&!unfolded&&waiting){
  const until=Number(item.expires_at),from=Number(item.created_at)||until-900,left=Math.max(0,until-clock),gone=Math.max(0,Math.min(1,1-left/Math.max(60,until-from)));
  const at=new Date((until+5*3600)*1000),by=String(at.getUTCHours()).padStart(2,'0')+':'+String(at.getUTCMinutes()).padStart(2,'0');
  // D-087 (2026-12-30, agreed): a row as Agoda's trips, the status and the minutes left in one line with the bar under
  // it, and two small buttons «Чат», «Отменить заявку» under the text instead of two halves of a card.
  const half=(a:RecordAction|undefined,title:string,pick:()=>RecordAction|undefined,icon?:string)=>a?<Pressable accessibilityRole="button" accessibilityLabel={title+': '+item.title} disabled={busy} onPress={press(pick)} style={({pressed})=>[r.reqPill,(pressed||busy)&&r.dim]}>{!!icon&&<Image source={menuIcons.messages} style={r.reqIcon} accessibilityElementsHidden importantForAccessibility="no"/>}<Text style={r.reqHalfText}>{title}</Text></Pressable>:null;
  const openRow=()=>{smooth();setUnfolded(true);setTapped(Date.now());};
  return <View style={r.reqCard}>
   <Pressable accessibilityRole="button" accessibilityLabel={item.title+', '+bookingWhen(item)+', '+money(item.amount)+', '+t('Ждёт ответа владельца')} accessibilityHint={t('Открыть подробности')} accessibilityState={{expanded:false}} onPress={openRow} style={({pressed})=>[r.reqPhoto,pressed&&r.pressed]}>{!!pics[0]&&<Photo id={pics[0]} alt={t('{title}, фото',{title:item.title})} fill/>}</Pressable>
   <View style={r.grow}>
    <Pressable accessibilityRole="button" accessibilityHint={t('Открыть подробности')} accessibilityState={{expanded:false}} onPress={openRow} style={({pressed})=>pressed&&r.pressed}>{/* Q-946: the sum stands right of the title, as in the rows of «Прошлые», so a long date never cuts it. */}<View style={r.reqTitleRow}><Text numberOfLines={1} style={[r.dealTitle,r.grow]}>{item.title}</Text><Text style={r.reqSum}>{money(item.amount)}</Text></View><Text numberOfLines={1} style={r.rowWhen}>{bookingWhen(item)}</Text>
     <View accessible accessibilityLabel={t('Ждёт ответа владельца')+(left>0?', '+t('Ответ придёт до {t}',{t:by})+', '+t('{n} мин',{n:Math.max(1,Math.ceil(left/60))}):'')} style={r.reqWait}><View style={r.reqWaitRow}><Text numberOfLines={1} style={[r.reqState,r.grow]}>{'● '+t('Ждёт ответа владельца')}</Text>{left>0&&<Text style={r.reqWaitLeft}>{t('{n} мин',{n:Math.max(1,Math.ceil(left/60))})}</Text>}</View>{left>0&&<View style={r.reqBar}><View style={[r.reqFill,{width:`${Math.round(gone*100)}%` as const}]}/></View>}</View>
    </Pressable>
     {(!!chat||!!cancel)&&<View style={r.reqButtons}>{half(chat,t('Чат'),()=>latest.current.all.find(a=>a.title===t('Открыть чат')),'chat')}{half(cancel,t('Отменить заявку'),()=>latest.current.all.find(a=>a.kind==='danger'))}</View>}
   </View>
  </View>;
 }
 if(compact&&!unfolded){
  const sum=money(kind==='job'?item.fee:item.amount),said=!!main&&status.label.toLowerCase().includes(main.title.toLowerCase().slice(0,8)),next=main?main.title.replace(/^Оплатил /,'Оплатить ').replace(/^Вернул /,'Вернуть '):'',label=item.title+', '+sum+', '+recordSpan(item.start,item.end)+', '+status.label+(item.demo_owner?t(', учебная'):'')+(main&&!said?t(', дальше: {next}',{next}):'');
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('Открыть подробности')} accessibilityState={{expanded:false}} onPress={()=>{smooth();setUnfolded(true);setTapped(Date.now());}} style={({pressed})=>[r.card,r.row,pressed&&r.pressed]}>
   <View style={r.rowHead}><Text numberOfLines={2} style={[r.dealTitle,r.grow]}>{item.title}</Text><Text style={r.rowSum}>{sum}</Text></View>
   <Text numberOfLines={1} style={r.rowWhen}>{kind==='booking'?bookingWhen(item):recordSpan(item.start,item.end)}{!!item.demo_owner&&<Text style={r.rowDemo}>{' · '+(kind==='job'?t('Учебное'):t('Учебная'))}</Text>}</Text>
   <View style={r.rowTop}><View style={[r.dot,{backgroundColor:ink}]}/><Text numberOfLines={1} style={[r.rowStatus,r.grow]}>{status.label}{!!main&&!said&&<Text style={r.rowDo}>{' · '+rowNext(next)}</Text>}</Text>{!!onRoute&&<Pressable accessibilityRole="button" accessibilityLabel={t('Маршрут')+': '+item.title} hitSlop={6} onPress={onRoute} style={({pressed})=>[r.rowRoute,pressed&&r.dim]}><Text style={r.rowRouteText}>{t('Маршрут')}</Text></Pressable>}<Text style={r.chevron}>⌄</Text></View>
  </Pressable>;
 }
 // The owner answers a guest's request, as a driver takes an order (concept 2026-11-25): who asks, a round timer of the
 // 15 minutes, when, which home, what the owner gets; accept with a swipe, decline with one word. The rest under «Ещё».
 if(kind==='booking'&&item.status==='requested'&&!!request&&clock>0&&Number(item.expires_at)>clock&&(!compact||unfolded)){
  const card=request.card,left=Number(item.expires_at)-clock,from=Number(item.created_at)||Number(item.expires_at)-900,share=Math.max(0,Math.min(1,left/Math.max(60,Number(item.expires_at)-from)));
  const mm=Math.floor(left/60),ss=String(Math.floor(left%60)).padStart(2,'0'),guests=Number(item.guests)||1;
  const risk=card.risk,calm=!risk||risk.level==='low';
  const others=rest.filter(Boolean);
  const method=(title:string,note:string,missing:boolean)=><Pressable accessibilityRole="button" accessibilityLabel={title+'. '+note+'. '+(missing?t('Добавить'):t('Изменить'))} disabled={!request.onMethod} onPress={()=>request.onMethod?.('payout')} style={({pressed})=>[r.payRow,pressed&&r.dim]}>
   <View style={[r.payMark,r.payKaspi]}><Text style={r.payMarkText}>K</Text></View>
   <View style={r.grow}><Text numberOfLines={1} style={r.payTitle}>{title}</Text><Text numberOfLines={1} style={[r.payNote,missing&&r.payWarn]}>{note}</Text></View>
   <Text style={r.payEdit}>{missing?t('Добавить'):t('Изменить')}</Text>
  </Pressable>;
  return <View style={r.card}>
   {/* D-037 (Rover, Airbnb): the time to answer in words with a thin bar over the card, then the guest with the
       facts the owner decides by, then the home with its photo and time in one row. */}
   <View accessible accessibilityLabel={t('Ответить за {v}',{v:timeLeft(left)})} style={r.askTimer}><Text style={r.askTimerText}>{t('Ответить за {v}',{v:timeLeft(left)})}</Text><Text style={r.askTimerNote}>{t('потом заявка истечёт')}</Text></View>
   <View style={r.askBar}><View style={[r.askBarFill,{width:`${Math.round(share*100)}%` as const}]}/></View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityHint={t('Открыть подробности')} onPress={flip} style={({pressed})=>[r.askHead,pressed&&r.pressed]}>
    <View style={r.askAvatar}><Text style={r.askAvatarText}>{initials(item.guest_name||t('Гость'))}</Text></View>
    <View style={r.grow}>{/* Q-917 (D-082): the guest in one line, «Гость 1 · 1 гость»; the reliability under it. */}<Text accessibilityRole="header" numberOfLines={1} style={r.askWho}>{(shortName(item.guest_name)||t('Гость'))+' · '+guests+' '+(guests===1?t('гость'):guests<5?t('гостя'):t('гостей'))}</Text><Text numberOfLines={2} style={r.rowWhen}>{card.reliability?.label||''}{typeof card.reliability?.identity==='boolean'&&<Text style={{color:card.reliability.identity?C.success:C.warning}}>{(card.reliability?.label?' · ':'')+(card.reliability.identity?t('✓ личность подтверждена'):t('личность не подтверждена'))}</Text>}</Text></View>
    {dots(more,true)}
   </Pressable>
   <View style={r.askTrust}>
    <View style={r.state}><View style={[r.dot,{backgroundColor:calm?C.success:C.warning}]}/><Text style={r.stateText}>{calm?t('Надёжный гость'):(risk.label||t('Проверьте гостя'))}{!calm&&Array.isArray(risk.reasons)&&risk.reasons.length>0?' · '+risk.reasons.map((x:string)=>tServer(x)).join(' · '):''}</Text></View>
   </View>
   <View style={r.askHome}>{pics[0]?<View style={r.askThumb}><Photo id={pics[0]} alt={item.title} fill/></View>:null}<View style={r.grow}><Text numberOfLines={1} style={r.payTitle}>{item.title}</Text><Text numberOfLines={1} style={r.rowWhen}>{recordSpan(item.start,item.end)}</Text></View></View>
   {/* A car place: the service and the car the guest brings («Комплекс · Toyota Camry, 123 ABC 14»). */}
   {!!item.terms?.service&&<View style={r.askRow}><Text style={r.askKey}>{t('Услуга')}</Text><Text numberOfLines={2} style={r.askValue}>{item.terms.service}</Text></View>}
   {/* D-082: «Вы получите» in one line; the deposit and a fee not taken in small type under it. */}
   {(fee=>fee>0?<View style={r.askMoney}>
    <View style={r.askLine}><Text style={r.askKey}>{t('Гость платит')}</Text><Text style={r.askValue}>{money(item.amount)}</Text></View>
    <View style={r.askLine}><Text style={r.askKey}>{t('Комиссия сервиса {n}%',{n:String(ownerFee!.rate/100).replace('.',',')})}</Text><Text style={r.askValue}>{'−'+money(fee)}</Text></View>
    <View style={[r.askLine,r.askTotal]}><Text style={r.askTotalKey}>{t('Вы получите')}</Text><Text style={r.askSum}>{money((Number(item.amount)||0)-fee)}</Text></View>
    {Number(item.terms?.deposit)>0&&<Text style={r.askKey}>{t('+ депозит {v}, вернёте после выезда',{v:money(Number(item.terms.deposit))})}</Text>}
   </View>:<View style={r.askMoney}>
    <View style={r.askLine}><Text style={r.askTotalKey}>{t('Вы получите')}</Text><Text style={r.askSum}>{money(item.amount)}</Text></View>
    <Text style={r.askKey}>{[Number(item.terms?.deposit)>0?t('+ депозит {v}, вернёте после выезда',{v:money(Number(item.terms.deposit))}):'',ownerFee?t('комиссия: {v}',{v:ownerFee.charge===false?t('бесплатно в бете'):t('бесплатный старт')}):''].filter(Boolean).join(' · ')}</Text>
   </View>)(ownerFee?feeOf(Number(item.amount)||0,ownerFee,clock):0)}
   {/* Where the guest pays, as «Payment method» in Airbnb or Fresha: the bank, the last digits, «Изменить». */}
   {request.payout?.phone||!request.onSavePayout?<View style={r.payBox}>
    {method(request.payout?.phone?t('Kaspi {v}',{v:tail(request.payout.phone)}):t('Kaspi не указан'),request.payout?.phone?t('сюда переведёт гость'):t('гость не увидит, куда платить'),!request.payout?.phone)}
   </View>:<><KaspiInline name={request.name||''} busy={busy} onSave={request.onSavePayout}/>{/* Q-848: the pinned swipe must not cover the field. */}{pinned&&<View style={r.footRoom}/>}</>}
   {/* The home is not marked ready before the arrival (owner audit 2026-12-07, Q-020), as in ApprovalCard. */}
   {!!card.unready&&<Text accessibilityLabel={card.unready} style={[r.riskWhy,{color:C.warning}]}>{t('{what}. Подтверждайте, если успеете подготовить.',{what:card.unready})}</Text>}
   {always}
   {!pinned&&(declineRow||askRow)}
   {open&&details}
   <MoreSheet open={more} onClose={()=>setMore(false)} busy={busy} extra={extra} actions={[{title:t('Рассмотреть подробно'),kind:'side',icon:'read',onPress:request.onReview},...others]}/>
  </View>;
 }
 // The guest waits for the owner's answer, as a rider waits for a taxi (concept, Mobbin: Uber, Bolt): the big timer on top,
 // the place in one row marked «Ждём», then two buttons, «Написать» and «Отменить». The rest is under «Ещё».
 if(kind==='booking'&&item.status==='requested'&&item.guest_id===userId&&clock>0&&Number(item.expires_at)>clock&&(!compact||unfolded)){
  const others=rest.filter(a=>a&&a!==chat&&a!==cancel);
  const photos=pics;
  return <View style={r.card}>
   <View style={r.dealTop}><View style={r.grow}><AnswerWait item={item} bare/></View>{dots(more,others.length>0||!!extra)}</View>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityHint={t('Открыть подробности')} onPress={flip} style={({pressed})=>[r.waitPlace,pressed&&r.pressed]}>{!!photos[0]&&<PhotoTap ids={photos} title={item.title} style={r.waitThumb}><Photo id={photos[0]} alt={t('{title}, фото',{title:item.title})} fill/></PhotoTap>}<View style={r.grow}>{/* Audit 2026-12-06 (7): the mark stands under the title, so the title keeps its width («Студия · ТЕС…»). */}<Text numberOfLines={2} style={r.dealTitle}>{item.title}</Text><Text numberOfLines={2} style={r.rowWhen}>{recordSpan(item.start,item.end)} · {money(item.amount)}</Text><View style={r.state}><View style={[r.dot,{backgroundColor:C.gold}]}/><Text style={r.stateText}>{t('Ждёт ответа')}</Text></View></View></Pressable>
   {always}
   {!pinned&&waitRow}
   {open&&details}
   <MoreSheet open={more} onClose={()=>setMore(false)} busy={busy} extra={extra} actions={others}/>
  </View>;
 }
 const fold=compact?()=>{smooth();setUnfolded(false);setTapped(0);setOpen(false);setMore(false);}:undefined;
 // An unfolded row of «Мои брони» shows its facts at once; its head folds it back. A card on its own opens them by a tap.
 // Q-1019: a cancelled cleaning with a fee for the late cancellation owes that fee, not the price of the cleaning «после
 // приёмки»: the line of the whole sum goes; the fee and its payment are said in its own block.
 const feeOnly=kind==='job'&&item.status==='cancelled'&&Number(item.cancel_fee)>0;
 const shown=open||!!fold,halves=kind==='booking'&&!hallLine(item)&&!!item.end;
 return <View style={r.card}>
  <View style={r.dealTop}><View style={[r.tags,r.grow]}><View style={r.state}><View style={[r.dot,{backgroundColor:ink}]}/><Text style={r.stateText}>{status.label}</Text></View>{!!item.demo_owner&&<Text style={r.tag}>{kind==='job'?t('Учебное'):t('Учебная')}</Text>}{kind==='job'&&!!item.regular&&<Text style={r.tag}>{t('Постоянный исполнитель')}</Text>}</View>{dots(more,hasMore)}</View>
  <Pressable accessibilityRole="button" accessibilityLabel={fold?t('Свернуть: {title}',{title:item.title}):item.title} accessibilityHint={fold?undefined:t('Открыть подробности')} accessibilityState={{expanded:shown}} onPress={fold||flip} style={({pressed})=>[r.dealHead,pressed&&r.pressed]}>
   {kind==='booking'&&!!pics[0]&&<PhotoTap ids={pics} title={item.title} style={r.waitThumb}><Photo id={pics[0]} alt={t('{title}, фото',{title:item.title})} fill/></PhotoTap>}
   <View style={r.grow}><Text accessibilityRole="header" numberOfLines={2} style={r.dealTitle}>{item.title}</Text>
   <Text style={r.when}>{halves?money(item.amount):recordSpan(item.start,item.end)+' · '+money(kind==='job'?item.fee:item.amount)}</Text></View>
   <Text style={[r.chevron,shown&&r.chevronUp]}>⌄</Text>
  </Pressable>
  {/* After the checkout the time the guest really left, not the planned end (Q-110, 2026-12-09). */}
  {halves&&<View style={r.halves}><View style={r.half}><Text style={r.halfKey}>{wordsOf(item).arrive}</Text><Text style={r.halfValue}>{recordSpan(item.start)}</Text></View><View style={[r.half,r.halfLine]}><Text style={r.halfKey}>{wordsOf(item).leave}</Text><Text style={r.halfValue}>{recordSpan(Number(item.terms?.actual_checkout)||item.end)}</Text></View></View>}
  {/* A job: the place right under the title, and the line with the main button at the very bottom, under the details. */}
  {place}
  {/* The paid sum stays in sight once the cleaner confirmed it (Q-050); the owner reads «вы» (Q-122). */}
  {!!place&&!feeOnly&&(shown||!!item.payment_received_at)&&<Text style={[r.sumNote,!!item.payment_received_at&&{color:C.success}]}>{money(item.fee)} · {jobPayNote(item,item.owner_id===userId)}</Text>}
  {!!place&&shown&&details}
  {!(flow.stopped&&kind==='booking')&&!done&&!!line&&<Text style={r.dealLine}>{line}</Text>}
  {kind==='booking'&&item.status==='requested'&&item.guest_id===userId&&<AnswerWait item={item}/>}
  {rowed.length>0&&<View style={r.waitButtons}>{rowed.map(a=><Pressable key={a.title} accessibilityRole="button" accessibilityLabel={a.title} disabled={busy||!!a.disabled} onPress={()=>latest.current.all.find(v=>v.title===a.title)?.onPress()} style={({pressed})=>[r.waitButton,r.waitCancel,(pressed||busy)&&r.dim]}><Text style={[r.actionText,r.waitCancelText]}>{a.title}</Text></Pressable>)}</View>}
  {always}
  {!!main&&!pinned&&<RecordActions busy={busy} actions={[main]}/>}
  {!place&&!feeOnly&&(shown||!!item.payment_received_at)&&kind==='job'&&<Text style={[r.sumNote,!!item.payment_received_at&&{color:C.success}]}>{money(item.fee)} · {jobPayNote(item,item.owner_id===userId)}</Text>}
  {!place&&shown&&details}
  <MoreSheet open={more} onClose={()=>setMore(false)} busy={busy} extra={extra} actions={rest}/>
 </View>;
}
const R=T.radius,H=T.control;
const r=StyleSheet.create({
 card:{gap:12,marginTop:12,padding:16,borderRadius:R.xl,borderWidth:1,borderColor:C.glassLine,backgroundColor:C.glassStrong},
 head:{gap:8},tags:{flexDirection:'row',flexWrap:'wrap',gap:8},status:{...type.caption,fontWeight:'500',paddingHorizontal:8,paddingVertical:4,borderRadius:R.sm,overflow:'hidden'},
 title:{...type.title,color:C.ink,fontWeight:'600',letterSpacing:-.3},when:{...type.label,color:C.inkSoft},where:{...type.label,color:C.muted},
 sum:{flexDirection:'row',flexWrap:'wrap',alignItems:'baseline',columnGap:12,rowGap:4,marginTop:4},amount:{...type.heading,color:C.ink,fontWeight:'600',letterSpacing:-.5},sumNote:{...type.caption,color:C.muted},
 journey:{gap:8,paddingVertical:12,paddingHorizontal:16,borderWidth:1,borderColor:C.line,borderRadius:R.lg,backgroundColor:C.surface},journeyStopped:{backgroundColor:C.surfaceAlt,borderWidth:0},
 journeyNow:{flexDirection:'row',flexWrap:'wrap',alignItems:'baseline',justifyContent:'space-between',columnGap:12},journeyStep:{...type.body,color:C.ink,fontWeight:'600'},journeyCount:{...type.caption,color:C.muted},
 bar:{flexDirection:'row',gap:4},segment:{flex:1,height:4,borderRadius:R.xs,backgroundColor:C.line},hint:{...type.caption,color:C.muted},actionNote:{...type.caption,color:C.muted,textAlign:'center'},
 facts:{borderWidth:1,borderColor:C.line,borderRadius:R.lg,backgroundColor:C.surface,overflow:'hidden'},fact:{flexDirection:'row',gap:12,paddingVertical:12,paddingHorizontal:16},factLine:{borderTopWidth:1,borderTopColor:C.line},factPrivate:{backgroundColor:C.surfaceAlt},
 factLabel:{...type.label,color:C.muted,width:96},factValue:{...type.label,color:C.ink,flex:1},
 actions:{gap:8},sideRow:{flexDirection:'row',flexWrap:'wrap',gap:8},action:{minHeight:H.touch,borderRadius:R.md,paddingVertical:8,paddingHorizontal:16,alignItems:'center',justifyContent:'center'},actionText:{...type.label,fontWeight:'600',textAlign:'center'},
 main:{minHeight:H.primary,backgroundColor:C.accent},mainText:{...type.body,fontWeight:'600',color:C.onAccent},next:{backgroundColor:C.accentSoft},nextText:{color:C.accentPressed},
 // Up to three in a row; more wrap to the next row instead of squeezing their words.
 side:{flexGrow:1,flexBasis:'30%',paddingHorizontal:8,backgroundColor:C.surface,borderWidth:1,borderColor:C.line},sideText:{color:C.ink},danger:{backgroundColor:'transparent'},dangerText:{color:C.danger,fontWeight:'500'},
 focus:{borderWidth:2,borderColor:C.focus},dim:{opacity:.55},grow:{flex:1,minWidth:0},
 dealTop:{flexDirection:'row',alignItems:'center',gap:8},dealHead:{flexDirection:'row',alignItems:'center',gap:12},
 halves:{flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:R.lg,backgroundColor:C.surface},half:{flex:1,minWidth:0,gap:2,paddingVertical:8,paddingHorizontal:12},halfLine:{borderLeftWidth:1,borderLeftColor:C.line},halfKey:{...type.caption,color:C.muted},halfValue:{...type.label,color:C.ink,fontWeight:'600'},
 list:{borderTopWidth:1,borderTopColor:C.line},listRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:H.touch+4,borderBottomWidth:1,borderBottomColor:C.line},listText:{...type.body,flex:1,color:C.ink},listGo:{...type.body,color:C.muted},
 state:{flexDirection:'row',alignItems:'center',gap:8},stateText:{...type.caption,fontWeight:'600',color:C.inkSoft},tag:{...type.caption,fontWeight:'500',color:C.muted,backgroundColor:C.surfaceAlt,paddingHorizontal:8,paddingVertical:2,borderRadius:R.sm,overflow:'hidden'},
 dots:{minWidth:H.touch,minHeight:32,marginRight:-8,alignItems:'center',justifyContent:'center'},dotsText:{...type.label,color:C.ink,fontWeight:'600',letterSpacing:1},
 row:{gap:4,marginTop:8,paddingVertical:12},rowTop:{flexDirection:'row',alignItems:'center',gap:8},rowHead:{flexDirection:'row',alignItems:'flex-start',gap:8},rowSum:{...type.label,color:C.ink,fontWeight:'600'},rowWhen:{...type.label,color:C.inkSoft},
 rowStatus:{...type.caption,fontWeight:'600',color:C.inkSoft},rowDo:{color:C.accentPressed},rowRoute:{paddingHorizontal:12,minHeight:32,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},rowRouteText:{...type.caption,fontWeight:'600',color:C.ink},rowDemo:{color:C.muted,fontWeight:'600'},dot:{width:8,height:8,borderRadius:R.full},
 chevron:{...type.label,color:C.muted,lineHeight:16},chevronUp:{transform:[{rotate:'180deg'}]},pressed:{opacity:.7},dealTitle:{...type.body,color:C.ink,fontWeight:'600'},dealLine:{...type.label,color:C.inkSoft},
 whereRow:{flexDirection:'row',alignItems:'center',gap:8},whereText:{flex:1,minWidth:0},
 wait:{gap:4,padding:16,borderRadius:R.lg,backgroundColor:C.surface,borderWidth:1,borderColor:C.line},waitLabel:{...type.label,color:C.muted},waitDigits:{...type.display,color:C.ink,fontWeight:'600',letterSpacing:-1,fontVariant:['tabular-nums']},
 waitBar:{height:6,borderRadius:R.full,backgroundColor:C.surfaceAlt,overflow:'hidden',marginTop:4},waitFill:{height:'100%',borderRadius:R.full,backgroundColor:C.accent},waitNote:{...type.caption,color:C.muted,marginTop:4},
 waitLinks:{flexDirection:'row',justifyContent:'center',gap:24},waitLink:{minHeight:H.touch,justifyContent:'center',paddingHorizontal:8},waitLinkText:{...type.label,color:C.accentPressed,fontWeight:'600'},
 waitBare:{padding:0,borderWidth:0,backgroundColor:'transparent'},
 // D-049: the guest's request card in «Мои брони».
 reqCard:{flexDirection:'row',alignItems:'flex-start',gap:12,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.lineStrong},reqTop:{flexDirection:'row',alignItems:'flex-start',gap:12},reqIcon:{width:16,height:16,tintColor:C.ink},
 reqPhoto:{width:64,height:64,borderRadius:R.md,overflow:'hidden',backgroundColor:C.surfaceAlt},reqState:{...type.label,color:C.warning,fontWeight:'600'},
 reqWait:{gap:8,marginTop:4},reqTitleRow:{flexDirection:'row',alignItems:'center',gap:8},reqSum:{...type.body,color:C.ink,fontWeight:'600'},reqWaitRow:{flexDirection:'row',alignItems:'center',gap:8},reqWaitText:{...type.label,color:C.muted,flex:1},reqWaitLeft:{...type.label,color:C.ink,fontWeight:'600'},
 reqBar:{height:4,borderRadius:R.full,backgroundColor:C.surfaceAlt,overflow:'hidden'},reqFill:{height:4,backgroundColor:C.accent},
 reqButtons:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},reqPill:{flexDirection:'row',alignItems:'center',gap:8,minHeight:36,paddingHorizontal:12,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface},reqHalf:{flex:1,minHeight:H.primary,alignItems:'center',justifyContent:'center',paddingHorizontal:8},reqHalfLine:{borderRightWidth:1,borderRightColor:C.line},reqHalfText:{...type.label,color:C.ink,fontWeight:'600'},
 waitPlace:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:R.lg,backgroundColor:C.surfaceAlt},waitThumb:{width:56,height:56,borderRadius:R.md,overflow:'hidden',backgroundColor:C.surface},
 askHead:{flexDirection:'row',alignItems:'center',gap:12},askTimer:{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline'},askTimerText:{...type.label,color:C.warning,fontWeight:'600',fontVariant:['tabular-nums']},askTimerNote:{...type.caption,color:C.muted},askBar:{height:4,borderRadius:R.full,backgroundColor:C.surfaceAlt,overflow:'hidden',marginTop:-4},askBarFill:{height:4,backgroundColor:C.warning},askAvatar:{width:48,height:48,borderRadius:R.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},askAvatarText:{...type.label,color:C.ink,fontWeight:'600'},askTrust:{gap:4,padding:12,borderRadius:T.radius.md,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line},trustLine:{...type.label},askHome:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},askThumb:{width:48,height:48,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},askCaption:{...type.caption,color:C.muted},askWho:{...type.title,color:C.ink,fontWeight:'600'},
 ring:{width:88,height:88,alignItems:'center',justifyContent:'center'},ringArc:{position:'absolute',top:0,left:0,width:88,height:88,borderRadius:999,borderWidth:6,transform:[{rotate:'45deg'}]},ringText:{...type.body,fontWeight:'600',color:C.ink,fontVariant:['tabular-nums']},
 askRow:{gap:2,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},askLast:{flexDirection:'row',alignItems:'center',borderBottomWidth:0},askKey:{...type.caption,color:C.muted},askValue:{...type.body,color:C.ink,fontWeight:'600'},askSum:{...type.title,color:C.ink,fontWeight:'600'},
 askMoney:{gap:8,paddingVertical:12},askLine:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},askTotal:{paddingTop:8,borderTopWidth:1,borderTopColor:C.line},askTotalKey:{...type.body,color:C.ink,fontWeight:'600'},askTagAlone:{alignSelf:'flex-start'},payBox:{borderWidth:1,borderColor:C.line,borderRadius:T.radius.lg,paddingHorizontal:12},payRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,paddingVertical:8},payMark:{width:40,height:28,borderRadius:T.radius.sm,alignItems:'center',justifyContent:'center'},payKaspi:{backgroundColor:C.danger},payMarkText:{...type.label,color:C.onAccent,fontWeight:'600'},payTitle:{...type.body,color:C.ink,fontWeight:'600'},payNote:{...type.caption,color:C.muted},payWarn:{color:C.warning},payEdit:{...type.label,color:C.accent,fontWeight:'600'},
 askTag:{...type.caption,fontWeight:'600',color:C.success,backgroundColor:C.successSoft,paddingHorizontal:8,paddingVertical:4,borderRadius:R.sm,overflow:'hidden'},askTagRisk:{color:C.warning,backgroundColor:C.warningSoft},
 askButtons:{gap:8},footRoom:{height:H.primary*2},kaspiBox:{gap:8,padding:12,borderWidth:1,borderColor:C.ink,borderRadius:R.lg},kaspiRow:{flexDirection:'row',alignItems:'center',gap:8},kaspiField:{minHeight:H.touch,borderWidth:1,borderColor:C.line,borderRadius:R.md,paddingHorizontal:12,...type.body,color:C.ink,backgroundColor:C.surface},kaspiSave:{minHeight:H.touch,borderRadius:R.md,backgroundColor:C.ink,alignItems:'center',justifyContent:'center',paddingHorizontal:16},dimmed:{opacity:.4},askPay:{minHeight:H.primary,borderRadius:R.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center',paddingHorizontal:16},askPayText:{...type.label,color:C.surface,fontWeight:'600'},riskWhy:{...type.caption,color:C.muted,marginTop:-4},askReject:{minHeight:H.touch,alignItems:'center',justifyContent:'center'},askRejectText:{...type.label,color:C.inkSoft,fontWeight:'600'},
 waitTag:{...type.caption,fontWeight:'600',color:C.warning,backgroundColor:C.warningSoft,paddingHorizontal:8,paddingVertical:4,borderRadius:R.sm,overflow:'hidden'},
 waitButtons:{flexDirection:'row',gap:8},waitButton:{flex:1,minHeight:H.primary,borderRadius:R.md,alignItems:'center',justifyContent:'center'},
 waitChat:{backgroundColor:C.accentSoft},waitChatText:{...type.body,color:C.accentPressed},waitCancel:{backgroundColor:C.surfaceAlt},waitCancelText:{...type.body,color:C.inkSoft},
 mapLink:{flexDirection:'row',alignItems:'center',gap:4,minHeight:32,paddingHorizontal:12,borderRadius:R.full,backgroundColor:C.accentSoft},mapLinkText:{...type.caption,fontWeight:'600',color:C.accentPressed},
 mapPin:{width:12,height:12,borderRadius:R.full,borderBottomRightRadius:0,backgroundColor:C.accentPressed,transform:[{rotate:'45deg'}],alignItems:'center',justifyContent:'center'},mapPinDot:{width:4,height:4,borderRadius:R.full,backgroundColor:C.accentSoft},
});
export const recordStyles=r;
