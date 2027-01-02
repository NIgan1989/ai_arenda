import {t} from '../../lib/i18n';
import React,{useEffect,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {SwipeConfirm} from './SwipeConfirm';
import {cleanerKeys,clock,dayTitle,feeLabel} from './cleaner-map';
import {useActivityClock} from './ActivityTimer';
import {Photo} from './ListingMedia';
import {jobPlace} from '../../lib/job-place';
import {RowIcon,type MenuIcon} from './AccountRows';

type Row=Record<string,any>;

// «Новое задание» of the cleaner, as an order in a taxi app (concept of 2026-11-25): the money large, what kind of
// cleaning, where and when in two rows, how the keys are handed over, then one swipe. «Пропустить» shows the next job.
// The swipe sends a response (apply): the owner picks the cleaner, so the card says so and does not promise the job.
// `offer`: the cleaning was offered to this person (by the autopilot or the owner) with a time to answer
// (lib/dispatch.ts, cleanerOffers). Then the time left goes round, the swipe takes it and «Отказаться» passes it on.
// The place is one row with the owner's first photo (2026-12-02): a tap opens the object with all its photos; «ещё N»
// opens the list of the rest. distance: how far from the cleaner, when the phone knows where they are.
// D-063 (Q-809, agreed 2026-12-27): `onFoot` pins the note and the swipe to the bottom of the sheet (Gojek, Walmart): the
// timer runs while the cleaner reads, and the swipe was below the screen. The rows carry icons: when, where, the place.
export function CleanerOffer({job,left,busy,onApply,onSkip,onOpen,offer,onExpire,distance,onMore,onFoot}:{job:Row;left:number;busy:boolean;onApply:()=>void;onSkip:()=>void;onOpen:()=>void;offer?:Row;onExpire?:()=>void;distance?:string;onMore?:()=>void;onFoot?:(bar:ReactNode|null)=>void}){
 const place=jobPlace(job);
 let details:Row={};try{details=typeof job.property_details==='string'?JSON.parse(job.property_details||'{}'):job.property_details||{};}catch{details={};}
 const kind=job.booking_id?t('Уборка после гостя'):t('Уборка');
 const where=[job.district,job.open_address].filter(Boolean).join(' · ')||job.city||t('Адрес после назначения');
 const keys=cleanerKeys(details.checkinMethod),takes=!!Number(offer?.regular),auto=!!Number(offer?.auto);
 const now=useActivityClock()||Math.floor(Date.now()/1000),until=Number(offer?.expires_at)||0,rest=offer?Math.max(0,until-now):0;
 const share=offer?Math.min(1,rest/Math.max(60,until-(Number(offer.created_at)||until-600))):0,mm=Math.floor(rest/60),ss=String(rest%60).padStart(2,'0');
 // Q-1021: «14:29» next to «Сегодня · 14:00» read as a clock time. From ten minutes up the time left is said in minutes
 // («14 мин»); the seconds run only in the last minutes (D-039 keeps its «Ответ · …» chip).
 const leftText=mm>=10?t('{n} мин',{n:mm}):mm+':'+ss;
 useEffect(()=>{if(offer&&rest<=0)onExpire?.();},[offer?.id,rest<=0]);
 const fee=feeLabel(offer?Number(offer.fee):job.fee);
 // The hours of work are the owner's estimate (jobPlace.minutes), not the window: a window cut at the next arrival would hide a shortfall.
 const start=Number(offer?.start??job.start),end=Number(offer?.end??job.end),hours=(jobPlace(job).minutes||0)/60;
 const km=distance?Number(String(distance).replace(',','.').replace(/[^\d.]/g,''))*(/(км|km)/i.test(distance)?1:.001):0,drive=km>0?Math.max(1,Math.round(km*4)):0;
 // D-039 (2026-12-22, agreed): one offer is one card: «Ответ · 3:53» and «Отказаться» on top, the money large, then the day,
 // the window and the hours in one line, then rows (where and how far, the place, what to do, the keys), one swipe at the end.
 // No tiles and no second page: what the cleaner decides by is all here.
 const tasks=place.tasks.slice(0,4).join(' · ');
 // Q-498 (D-008): the third fact of the line is how far: «1,0 км ≈ 4 мин».
 // Q-796: the hours are the work, not the window («≈ 1,5 ч работы»), and how far is said once, in the row of the place.
 const whenLine=[dayTitle(start,now),clock(start)+'–'+clock(end)].join(' · '),work=hours?t('≈ {v} ч работы',{v:String(Math.round(hours*2)/2).replace('.',',')}):'';
 const line=(icon:MenuIcon,title:string,note:string)=><View style={[o.line,o.iconLine]}><View style={o.ring}><RowIcon icon={icon}/></View><View style={o.grow}><Text numberOfLines={1} style={o.value}>{title}</Text>{!!note&&<Text numberOfLines={2} style={o.key}>{note}</Text>}</View></View>;
 const label=offer?(takes?t('Проведите, чтобы взять'):t('Проведите, чтобы согласиться')):t('Проведите, чтобы откликнуться');
 // A «yes» assigns only the owner's pinned cleaner; otherwise the owner assigns (lib/dispatch.ts decideOffer), and the card says so
 // (cleaner audit 2026-12-04: «Проведите, чтобы взять» left a grey «Отклик ✓» and nothing in the day). With the owner's autopilot
 // (auto_assign, the fee within the budget) the autopilot chooses among those who agreed (lib/administrator-runtime.ts), not
 // the owner; it may wait for the owner's own time, so nothing is promised (Q-630). Q-751: the regular cleaner is told so.
 const who=!offer?'':takes?t('Ваш постоянный клиент · ваше «да» сразу назначает вас'):auto?t('Исполнителя выберет автопилот владельца, ответ придёт уведомлением'):t('Назначит владелец, ответ придёт уведомлением');
 // Q-1006: pinned to the bottom of the sheet, the swipe may be all the cleaner sees (the card itself below the edge after
 // «Развернуть панель»), so the pinned swipe names what it agrees to: the place, the day and the money.
 const what=[job.title||kind,dayTitle(start,now)+' '+clock(start),fee].filter(Boolean).join(' · ');
 const swipe=<View style={o.footBox}>{!!onFoot&&!!offer&&<Text numberOfLines={1} style={[o.value,o.center]}>{what}</Text>}{!!who&&<Text style={[o.key,o.center]}>{who}</Text>}<SwipeConfirm label={label} accessibilityLabel={label+': '+what} disabled={busy} onConfirm={onApply}/></View>;
 const pinned=!!onFoot&&!!offer;
 useEffect(()=>{if(pinned)onFoot!(swipe);},[pinned,offer?.id,busy,takes,auto,label,what]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>()=>{if(pinned)onFoot!(null);},[pinned]); // eslint-disable-line react-hooks/exhaustive-deps
 return <View style={o.card}>
  {offer?<View>
   <View style={o.top}>
    <View accessible accessibilityLabel={t('На ответ осталось {v}',{v:leftText})} style={o.timerChip}><Text style={o.timerChipText}>{t('Ответ · {v}',{v:leftText})}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Отказаться от уборки')} disabled={busy} onPress={onSkip} hitSlop={8} style={({pressed})=>[o.decline,(pressed||busy)&&o.dim]}><Text style={o.declineText}>{t('Отказаться')}</Text></Pressable>
   </View>
   <View style={o.timerTrack}><View style={[o.timerFill,{width:`${Math.round(share*100)}%`}]}/></View>
  </View>:<View style={o.top}><Text style={o.caption}>{t('Новое задание')}</Text>{left>0&&<Pressable accessibilityRole="button" accessibilityLabel={t('Ещё {n} заданий. Показать списком',{n:left})} disabled={!onMore} onPress={onMore} hitSlop={8} style={({pressed})=>[o.more,pressed&&o.dim]}><Text style={o.moreText}>{t('ещё {n}',{n:left})}{onMore?' ›':''}</Text></Pressable>}</View>}
  <Pressable accessibilityRole="button" accessibilityLabel={(offer?t('Вам предлагают уборку: {title}, {fee}. Подробнее',{title:job.title,fee}):t('Новое задание: {title}, {fee}. Подробнее',{title:job.title,fee}))} onPress={onOpen} style={({pressed})=>[o.head,pressed&&o.dim]}>
   {/* D-084 (2026-12-29, agreed; Dott, Citi Bike): an offer leads with three numbers in a row: the money, how far, the time to answer. */}
   {offer?<View style={o.facts}><View style={o.fact}><Text numberOfLines={1} style={o.factValue}>{fee}</Text>{/* Q-921: «уборка после гостя» wraps to a second line, not «уборка пос…». */}<Text numberOfLines={2} style={o.key}>{kind.toLocaleLowerCase('ru')}</Text></View>{!!distance&&<View style={[o.fact,o.factLine]}><Text numberOfLines={1} style={o.factValue}>{distance}</Text><Text numberOfLines={1} style={o.key}>{drive?t('≈ {n} мин',{n:drive}):t('до объекта')}</Text></View>}<View style={[o.fact,o.factLine]}><Text numberOfLines={1} style={[o.factValue,{color:C.warning}]}>{leftText}</Text><Text numberOfLines={1} style={o.key}>{t('на ответ')}</Text></View></View>
   :<View style={o.feeRow}><Text style={o.fee}>{fee}</Text><Text numberOfLines={1} style={o.kind}>{kind.toLocaleLowerCase('ru')}</Text></View>}
  </Pressable>
  <View style={o.rows}>
   {line('calendar',whenLine,work)}
   {line('pin',distance?t('{where} · {km}',{where:job.district||job.city||where,km:distance+(drive?' '+t('≈ {n} мин',{n:drive}):'')}):where,place.exact?place.address:takes?t('Вы постоянный исполнитель здесь · адрес в задании после «да»'):t('Точный адрес после назначения'))}
   <Pressable accessibilityRole="button" accessibilityLabel={t('Объект: {v}. Открыть фото и подробности',{v:place.summary||where})} onPress={onOpen} style={({pressed})=>[o.line,o.place,o.lineLast,pressed&&o.dim]}>
    <View style={o.thumb}><Photo id={place.photos[0]} fill alt={t('Фото жилья: {v}',{v:job.title||place.kind})}/></View>
    <View style={o.grow}><Text numberOfLines={1} style={o.value}>{[place.summary||kind,keys].filter(Boolean).join(' · ')}</Text><Text numberOfLines={2} style={o.key}>{tasks||(place.photos.length?t('Фото: {n}',{n:place.photos.length}):'')}{!place.exact&&!!keys?(tasks?' · ':'')+t('код после назначения'):''}</Text></View>
    <Text style={o.chevron}>›</Text>
   </Pressable>
  </View>
  {!pinned&&swipe}
  {!offer&&<Pressable accessibilityRole="button" accessibilityLabel={t('Пропустить задание')} disabled={busy} onPress={onSkip} style={({pressed})=>[o.skip,(pressed||busy)&&o.dim]}><Text style={o.skipText}>{t('Пропустить')}</Text></Pressable>}
 </View>;
}

const o=StyleSheet.create({
 footBox:{gap:8},center:{textAlign:'center'},iconLine:{flexDirection:'row',alignItems:'center',gap:12},
 card:{gap:12,padding:16,borderRadius:T.radius.xl,backgroundColor:C.surface,borderWidth:1,borderColor:C.line},
 timerRow:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:12},timerTitle:{...type.label,color:C.ink,fontWeight:'600'},timerTime:{...type.body,color:C.ink,fontWeight:'700',fontVariant:['tabular-nums']},
 timerTrack:{height:4,borderRadius:2,backgroundColor:C.surfaceAlt,marginTop:8,overflow:'hidden'},timerFill:{height:4,borderRadius:2,backgroundColor:C.ink},
 feeRow:{flexDirection:'row',alignItems:'baseline',gap:12,flexWrap:'wrap'},
 top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 timerChip:{minHeight:32,paddingHorizontal:12,borderRadius:T.radius.full,backgroundColor:C.ink,justifyContent:'center'},timerChipText:{...type.label,color:C.surface,fontWeight:'700',fontVariant:['tabular-nums']},
 decline:{minHeight:32,paddingHorizontal:16,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},declineText:{...type.label,color:C.ink,fontWeight:'600'},
 when:{...type.body,color:C.ink},
 rows:{borderTopWidth:1,borderTopColor:C.line},line:{gap:2,paddingVertical:12,borderBottomWidth:1,borderBottomColor:C.line},lineLast:{borderBottomWidth:0},
 facts:{flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:T.radius.lg},fact:{flex:1,minWidth:0,paddingVertical:8,paddingHorizontal:12,gap:2},factWide:{flex:1.6},factLine:{borderLeftWidth:1,borderLeftColor:C.line},factValue:{...type.body,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 head:{gap:4},
 grow:{flex:1,minWidth:0},
 caption:{...type.caption,color:C.muted},
 fee:{...type.heading,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 kind:{...type.label,color:C.muted},
 more:{minHeight:32,paddingHorizontal:12,borderRadius:T.radius.full,alignItems:'center',justifyContent:'center',backgroundColor:C.surfaceAlt},
 moreText:{...type.caption,color:C.ink,fontWeight:'600'},
 ring:{width:40,height:40,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 arc:{position:'absolute',top:0,left:0,width:84,height:84,borderRadius:T.radius.full,borderWidth:6,borderColor:'transparent',transform:[{rotate:'45deg'}]},
 track:{borderColor:C.surfaceAlt},
 ringTime:{...type.body,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 ringNote:{...type.caption,color:C.muted,marginTop:-2},
 row:{gap:2,paddingBottom:12,borderBottomWidth:1,borderBottomColor:C.line},
 place:{flexDirection:'row',alignItems:'center',gap:12},
 thumb:{width:56,height:56,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 thumbCount:{position:'absolute',right:4,bottom:4,paddingHorizontal:4,borderRadius:T.radius.xs,overflow:'hidden',backgroundColor:'rgba(0,0,0,0.55)',color:C.surface,fontSize:12,lineHeight:16,fontWeight:'600'},
 chevron:{...type.subtitle,color:C.muted},
 rowLast:{flexDirection:'row',alignItems:'center',gap:12},
 key:{...type.caption,color:C.muted},
 value:{...type.body,color:C.ink,fontWeight:'600'},
 tag:{...type.caption,color:C.muted,maxWidth:120,textAlign:'right'},
 skip:{minHeight:44,alignItems:'center',justifyContent:'center'},
 skipText:{...type.label,color:C.muted,fontWeight:'600'},
 dim:{opacity:.6},
});
