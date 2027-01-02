import {t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,Pressable,StyleSheet,Text,View} from 'react-native';
import {journalClock,journalDay} from '../../lib/ai-move-marks';
import {noticeText} from '../../lib/notice-feed';
import {RowIcon} from './AccountRows';
import {C,type} from './styles';
import {BrandEmpty} from './BrandMoments';
import {T} from './tokens';
import type {Row} from './model';
import {SwipeRow} from './ChatSwipe';
import {request} from './api';
import {noticeShelved} from '../../lib/notice-feed';

// Notices in the app are only what needs the person or concerns their money (lib/notice-feed.ts): a guest asked,
// a payment came, a cleaning is late. What the AI administrator did alone is written in its journal and shown on
// the map, and is never said aloud.

// The list in the menu, as in the concept: on top what waits for the person's decision (`waiting`, framed in gold with
// one button), then the events under the heads of their days, the newest first, each its own card. A notice reads
// «What to do. Place · why»: the first part is the title, the rest a grey line with the time; a dot marks what is new.
// A row opens the card of its booking or cleaning when the person still has it; a row with no card opens its own
// words in full. Eight rows, the rest open in place.
export type NoticeWaiting={key:string;title:string;line:string;action:string;heading?:string;onPress:()=>void};
// Q-988: a quote («Ответ администратора по обращению: «Здравствуйте. …»») is never cut: the head ends before it, at its colon.
export function noticeParts(text:string):[string,string]{
 const q=text.indexOf('«'),c=text.lastIndexOf(':',q);
 if(q>0&&c>0&&q-c<=2&&text.slice(q).indexOf('. ')>=0&&text.indexOf('. ')>q)return [text.slice(0,c),text.slice(c+1).trim()];
 const i=text.indexOf('. ');return i>0&&i<72?[text.slice(0,i),text.slice(i+2)]:[text,''];
}
// One line per deal (audit 2026-12-02): the AI administrator's reminders about the same booking or cleaning (payment,
// deposit, check-in, check-out) fold into the newest one, and a deal that waits on top is not repeated below.
export function dealOfNotice(v:Row){const key=String(v.dedupe||''),plain=/^\w+:(booking|job):([\w-]+)$/.exec(key);if(plain)return plain[1]+':'+plain[2];/* The guest's events of one booking («подтверждена», «выезд подтверждён») fold into one row (guest audit 2026-12-02). */const stay=/^guest:(?!phone-ask:)[a-z-]+:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(key);if(stay)return 'booking:'+stay[1];/* «Новая заявка» (owner:booking:id) is the same deal as its row under «Нужно ваше решение». */const m=/^\w+:administrator:(\[.*\]):\d+$/.exec(key);if(!m)return '';try{const a=JSON.parse(m[1]);return String(a[1])+':'+String(a[2]);}catch{return '';}}
// What the autopilot already did by itself (offered a cleaning, accepted a booking by the rules) asks nothing of the
// owner: it folds into one row «Сделал ИИ-администратор» (Q-894), opened in place (2026-12-02).
// Only the owner's: a cleaner's «offer» is a job to answer, not something done (lib/dispatch.ts).
export function autopilotDone(v:Row){const key=String(v.dedupe||''),body=String(v.body||'');return key.startsWith('owner:')&&(key.startsWith('owner:offer:')||/^ИИ-администратор (предложил|принял|назначил|закрепил)/.test(body));}
// Q-708: the head of a folded deal is its main event (cancelled, declined, expired), not merely the newest line, so
// «Владелец отменил бронь» is not hidden under «Взамен …» and «и ещё 2 по этой сделке».
// Q-925: the money is main too: a deposit or a refund not returned, held or returned, is not hidden under «Как прошло проживание».
// Q-1010: the owner's request for a deposit («просит возвратный депозит … Не согласны — отмените бронь») is not an outcome:
// made the head of the deal after the deposit came back, it read as if the owner asked again. Only outcomes are main.
export function depositAsk(text:string){return /(просит|запросил)[^.]*депозит|депозит[^.]*сұра|asks? for a[^.]*deposit/i.test(text);}
export function mainNotice(v:Row){if(depositAsk(noticeText(v.body)))return false;return /^guest:(silence-(deposit|refund)|refund-hold|owner-hold)/.test(String(v.dedupe||''))||/отмен|отклон|истекл|не приехал|депозит|возврат|күшін жой|бас тарт|cancel|declin|expired|deposit|refund/i.test(noticeText(v.body));}
export function foldNotices(list:Row[],waiting:{key:string}[]=[]){
 const top=new Set(waiting.map(w=>w.key)),more=new Map<string,number>(),at=new Map<string,number>(),out:Row[]=[],auto:Row[]=[];
 for(const v of list){if(autopilotDone(v)){if(!auto.length)out.push({id:'autopilot-done',autopilot:true,created_at:v.created_at});auto.push(v);continue;}const d=dealOfNotice(v);if(!d){out.push(v);continue;}if(top.has(d))continue;if(more.has(d)){more.set(d,more.get(d)!+1);const i=at.get(d)!;if(mainNotice(v)&&!mainNotice(out[i]))out[i]={...v,created_at:out[i].created_at,read:out[i].read};continue;}more.set(d,0);at.set(d,out.length);out.push(v);}
 return {list:out,auto,more:(v:Row)=>more.get(dealOfNotice(v))||0};
}
export function NoticeList({list:raw,now,onOpen,waiting=[],fresh,role}:{role?:string;list:Row[];now:number;onOpen?:(notice:Row)=>(()=>void)|undefined;waiting?:NoticeWaiting[];fresh?:(notice:Row)=>boolean}){
 // The archive (2026-12-02): a swipe puts a notice there, an old read one goes there by itself; one row at the bottom opens it.
 const [marks,setMarks]=useState<Record<string,number>>({}),[swiped,setSwiped]=useState(''),[shelfOpen,setShelfOpen]=useState(false);
 const mark=(v:Row)=>({...v,read:marks[String(v.id)]??v.read}),all0=raw.map(mark),shelf=all0.filter(v=>noticeShelved(v,now));
 const shelve=(v:Row,back:boolean)=>{const id=String(v.id),was=marks[id];setSwiped('');setMarks(m=>({...m,[id]:back?3:2}));request('/api/notifications',{shelve:id,back}).catch(()=>setMarks(m=>{const next={...m};if(was===undefined)delete next[id];else next[id]=was;return next;}));};
 const folded=foldNotices(all0.filter(v=>!noticeShelved(v,now)),waiting),list=folded.list;
 const [all,setAll]=useState(false),[autoOpen,setAutoOpen]=useState(false),[full,setFull]=useState(''),[allAsks,setAllAsks]=useState(false),shown=all?list:list.slice(0,8);
 // Three decisions at most on top, so the day's events stay in view; the rest open in place.
 const asks=waiting.length>0&&<View style={n.block}><Text accessibilityRole="header" style={n.day}>{waiting[0]?.heading||t('Нужно ваше решение')}</Text>{(allAsks?waiting:waiting.slice(0,3)).map(w=><View key={w.key} style={n.ask}>
   <RowIcon icon="clock" tint={C.goldInk}/>
   <View style={n.text}><Text numberOfLines={2} style={n.title}>{w.title}</Text>{!!w.line&&<Text numberOfLines={2} style={n.when}>{w.line}</Text>}</View>
   <Pressable accessibilityRole="button" accessibilityLabel={w.action+': '+w.title} onPress={w.onPress} style={({pressed})=>[n.answer,pressed&&n.pressedSoft]}><Text style={n.answerText}>{w.action}</Text></Pressable>
  </View>)}{waiting.length>3&&<Pressable accessibilityRole="button" accessibilityState={{expanded:allAsks}} onPress={()=>setAllAsks(v=>!v)} style={n.more}><Text style={n.moreText}>{allAsks?t('Свернуть'):t('Ещё {n}',{n:waiting.length-3})}</Text></Pressable>}</View>;
 if(!list.length&&!shelf.length)return <>{asks}<BrandEmpty title={t('Пока тихо')} text={role==='guest'?t('Сюда приходит только то, что ждёт вас или касается денег: заявка, оплата, заезд.'):t('Сюда приходит только то, что ждёт вас или касается денег: заявка, оплата, заезд, отчёт об уборке. Остальное ИИ записывает в «Автопилот».')}/></>;
 const row=(v:Row,inner:boolean,inShelf=false)=>{const at=Number(v.created_at)||0,go=onOpen?.(v),isNew=!!fresh?.(v),open=full===v.id,[title,rest]=noticeParts(noticeText(v.body));return <View key={v.id} style={[n.swipeGap,inner&&n.inner]}>
    <SwipeRow id={'notice:'+v.id} open={swiped} onOpen={setSwiped} right={[inShelf?{key:'unarchive',label:t('Вернуть'),icon:'unarchive',tone:'grey',onPress:()=>shelve(v,true)}:{key:'archive',label:t('В архив'),icon:'archive',tone:'grey',onPress:()=>shelve(v,false)}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={(isNew?t('Новое')+'. ':'')+noticeText(v.body)+'. '+journalClock(at)} accessibilityHint={go?t('Открыть'):undefined} accessibilityState={go?undefined:{expanded:open}} onPress={go||(()=>setFull(open?'':v.id))} style={({pressed})=>[n.line,n.flat,pressed&&n.pressed]}>
     <View style={[n.dot,isNew&&n.dotOn]}/>
     <View style={n.text}><Text numberOfLines={open?undefined:1} style={[n.title,!isNew&&n.titleRead]}>{title}</Text><Text numberOfLines={open?undefined:2} style={n.when}>{[rest,folded.more(v)?t('и ещё {more} по этой сделке',{more:folded.more(v)}):'',journalClock(at)].filter(Boolean).join(' · ')}</Text></View>
     {!!go&&<Text style={n.go}>›</Text>}
    </Pressable>
    </SwipeRow>
   </View>;};
 let day='';
 return <View>
  {asks}
  {shown.map(v=>{
   const at=Number(v.created_at)||0,head=journalDay(at,now),first=head!==day;day=head;
   if(v.autopilot)return <View key={v.id}>
    {first&&<Text accessibilityRole="header" style={n.day}>{head}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{expanded:autoOpen}} accessibilityLabel={t('Сделал ИИ-администратор: {n}',{n:folded.auto.length})} onPress={()=>setAutoOpen(o=>!o)} style={({pressed})=>[n.line,pressed&&n.pressed]}>
     <View style={n.dot}/>
     <View style={n.text}><Text numberOfLines={1} style={[n.title,n.titleRead]}>{t('Сделал ИИ-администратор: {n}',{n:folded.auto.length})}</Text><Text numberOfLines={1} style={n.when}>{t('Без вашего участия')+' · '+journalClock(at)}</Text></View>
     <Text style={n.go}>{autoOpen?'⌃':'⌄'}</Text>
    </Pressable>
    {autoOpen&&folded.auto.map(a=>row(a,true))}
   </View>;
   return <View key={v.id}>
    {first&&<Text accessibilityRole="header" style={n.day}>{head}</Text>}
    {row(v,false)}
   </View>;
  })}
  {list.length>8&&<Pressable accessibilityRole="button" accessibilityState={{expanded:all}} onPress={()=>setAll(v=>!v)} style={n.more}><Text style={n.moreText}>{all?t('Свернуть'):t('Показать все · {length}',{length:list.length})}</Text></Pressable>}
  {shelf.length>0&&<Pressable accessibilityRole="button" accessibilityState={{expanded:shelfOpen}} accessibilityLabel={t('Архив: {n}',{n:shelf.length})} onPress={()=>setShelfOpen(o=>!o)} style={({pressed})=>[n.line,pressed&&n.pressed]}>
   <View style={n.dot}/>
   <View style={n.text}><Text numberOfLines={1} style={[n.title,n.titleRead]}>{t('Архив')}</Text><Text numberOfLines={1} style={n.when}>{t('{n} · прочитанное старше недели и скрытое',{n:shelf.length})}</Text></View>
   <Text style={n.go}>{shelfOpen?'⌃':'⌄'}</Text>
  </Pressable>}
  {shelfOpen&&shelf.map(v=>row(v,true,true))}
 </View>;
}

// A new event over the map: one line under the round buttons, for eight seconds. A tap opens what it is about.
// `more` is how many other events came with it.
export function NoticeToast({notice,more=0,onPress,onDone}:{notice:Row;more?:number;onPress:()=>void;onDone:()=>void}){
 const shown=useRef(new Animated.Value(0)).current,done=useRef(onDone);done.current=onDone;
 useEffect(()=>{
  let alive=true;shown.setValue(0);
  AccessibilityInfo.isReduceMotionEnabled().catch(()=>false).then(calm=>{if(!alive)return;if(calm)shown.setValue(1);else Animated.timing(shown,{toValue:1,duration:320,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();});
  const timer=setTimeout(()=>done.current(),8000);
  return()=>{alive=false;clearTimeout(timer);};
 },[notice.id]);
 return <Animated.View style={[n.toast,{opacity:shown,transform:[{translateY:shown.interpolate({inputRange:[0,1],outputRange:[-12,0]})}]}]}>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Новое событие: {v}',{v:noticeText(notice.body)})} accessibilityHint={t('Открыть')} onPress={onPress} style={({pressed})=>[n.toastMain,pressed&&n.pressedSoft]}>
   <RowIcon icon="bell" tint={C.ink}/>
   <View style={n.toastText}><Text numberOfLines={2} style={n.toastBody}>{noticeText(notice.body)}</Text>{more>0&&<Text style={n.when}>{t('и ещё {more}',{more})}</Text>}</View>
   <Text style={n.go}>›</Text>
  </Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Скрыть')} hitSlop={8} onPress={onDone} style={n.toastClose}><Text style={n.closeText}>✕</Text></Pressable>
 </Animated.View>;
}

const n=StyleSheet.create({
 inner:{paddingLeft:16},
 // Inside a swipe row the gap is outside it, so the action behind shows only when the row moves.
 swipeGap:{marginBottom:8},flat:{marginBottom:0,borderRadius:0},
 block:{marginBottom:8},
 day:{paddingTop:16,paddingBottom:8,...type.caption,fontWeight:'600',color:C.muted},
 ask:{flexDirection:'row',alignItems:'center',gap:12,minHeight:T.control.primary,paddingHorizontal:12,paddingVertical:12,marginBottom:8,borderRadius:T.radius.lg,borderWidth:2,borderColor:C.gold,backgroundColor:C.surface},
 answer:{minHeight:T.control.compact,paddingHorizontal:16,borderRadius:T.radius.md,alignItems:'center',justifyContent:'center',backgroundColor:C.accent},answerText:{...type.label,color:C.onAccent,fontWeight:'600'},
 line:{flexDirection:'row',alignItems:'center',gap:12,minHeight:T.control.primary,paddingHorizontal:16,paddingVertical:12,marginBottom:8,borderRadius:T.radius.lg,backgroundColor:C.surface},pressed:{backgroundColor:C.accentSoft},pressedSoft:{opacity:.6},
 dot:{width:8,height:8,borderRadius:4,marginLeft:-4},dotOn:{backgroundColor:C.ink},
 text:{flex:1,minWidth:0,gap:2},body:{...type.label,color:C.ink},title:{...type.label,color:C.ink,fontWeight:'600'},titleRead:{fontWeight:'600'},when:{...type.caption,color:C.muted,fontVariant:['tabular-nums']},
 go:{...type.body,color:C.muted},
 more:{minHeight:T.control.touch,alignItems:'center',justifyContent:'center'},moreText:{...type.label,fontWeight:'600',color:C.ink},
 empty:{padding:16,...type.label,color:C.muted},
 toast:{position:'absolute',top:68,left:12,right:12,zIndex:120,flexDirection:'row',alignItems:'center',borderRadius:T.radius.lg,borderWidth:1,borderColor:C.accentLine,backgroundColor:C.surface,shadowColor:C.ink,shadowOffset:{width:0,height:8},shadowOpacity:.16,shadowRadius:24,elevation:8},
 toastMain:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:12,minHeight:T.control.primary,paddingLeft:16,paddingVertical:8},toastText:{flex:1,minWidth:0,gap:2},toastBody:{...type.label,color:C.ink,fontWeight:'600'},
 toastClose:{width:T.control.touch,height:T.control.touch,alignItems:'center',justifyContent:'center'},closeText:{...type.label,color:C.muted},
});
