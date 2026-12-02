import {dateText,t as tr} from '../../lib/i18n';
import {isHome,wordsOf} from '../../lib/stay-words';
import React,{createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState,Animated,View,Text,StyleSheet} from 'react-native';
import {activity,duration} from '../../lib/activity';
import {T} from './tokens';
import {C} from './styles';
const Clock=createContext(0);
export const useActivityClock=()=>useContext(Clock);
export function ActivityClockProvider({serverTime,children}:{serverTime?:number;children:ReactNode}){
 const [now,setNow]=useState(serverTime||0);
 useEffect(()=>{if(!serverTime)return;const anchor=performance.now(),tick=()=>setNow(serverTime+Math.floor((performance.now()-anchor)/1000));tick();const timer=setInterval(tick,1000),subscription=AppState.addEventListener('change',value=>{if(value==='active')tick();});return()=>{clearInterval(timer);subscription.remove();};},[serverTime]);
 return <Clock.Provider value={now}>{children}</Clock.Provider>;
}
const hm=(t:number)=>dateText(new Date(t*1000),{timeZone:'Asia/Almaty',hour:'2-digit',minute:'2-digit'});
const day=(t:number)=>dateText(new Date(t*1000),{timeZone:'Asia/Almaty',day:'numeric',month:'long'});
// Same as components/activity-clock.tsx on the site, «Дорожка»: big digits over a line from the start to the
// deadline with a moving dot; after the deadline the line goes on in red past a flag.
export function ActivityTimer({kind,item,compact=false}:{kind:'booking'|'job';item:Record<string,any>;compact?:boolean}){
 const t=useActivityClock(),clock=activity(kind,item,t),breathe=useRef(new Animated.Value(0)).current,phase=clock?.phase;
 useEffect(()=>{if(phase!=='running'&&phase!=='overdue')return;const loop=Animated.loop(Animated.sequence([Animated.timing(breathe,{toValue:1,duration:phase==='overdue'?800:1000,useNativeDriver:true}),Animated.timing(breathe,{toValue:0,duration:phase==='overdue'?800:1000,useNativeDriver:true})]));loop.start();return()=>loop.stop();},[phase,breathe]);
 if(!clock||!t)return null;
 // A booking shows the clock only while the stay runs: before the check-in the card's line says what comes next, and a
 // finished stay needs no «затрачено» (board «Экраны старой версии», 2026-11-26).
 if(kind==='booking'&&!compact&&(clock.phase==='waiting'||clock.phase==='stopped'))return null;
 const at=(x:number)=>(day(x)===day(t)?'':day(x)+', ')+hm(x),known=clock.seconds!==null&&clock.seconds!==undefined,late=clock.phase==='overdue';
 const digits=known?(late?'+':'')+duration(clock.seconds as number):'—';
 const flag=late&&clock.started?Math.min(.85,Math.max(.4,(clock.deadline-clock.started)/Math.max(1,t-clock.started))):1;
 const dot=clock.phase==='running'?clock.progress:clock.phase==='waiting'?0:1,pct=(v:number)=>`${Math.round(v*100)}%` as const;
 const ring=late?C.danger:clock.phase==='stopped'?C.success:clock.phase==='waiting'?C.lineStrong:C.aiMid;
 const halo=breathe.interpolate({inputRange:[0,1],outputRange:[1,1.5]});
 const bar=<View style={[a.bar,compact&&a.barSmall]}>
  <View style={[a.fill,{width:pct(late?flag:dot),backgroundColor:clock.phase==='stopped'?C.success:C.accent}]}/>
  {late&&<View style={[a.fill,a.tail,{left:pct(flag),width:pct(1-flag)}]}/>}
  {late&&<View style={[a.flag,{left:pct(flag)}]}/>}
  <View style={[a.dotWrap,compact&&a.dotWrapSmall,{left:pct(dot)}]}>{(clock.phase==='running'||late)&&<Animated.View style={[a.halo,compact&&a.haloSmall,{backgroundColor:ring,transform:[{scale:halo}]}]}/>}<View style={[a.dot,compact&&a.dotSmall,{borderColor:ring}]}/></View>
 </View>;
 const note=clock.phase==='running'?tr('осталось до {v}',{v:at(clock.deadline)}):late?tr('сверх срока'):clock.phase==='stopped'?tr('затрачено'):'';
 if(compact)return <View style={[a.box,a.compact]}><View style={a.row}><Text style={a.label}>{clock.label}</Text>{clock.phase!=='waiting'&&<Text accessibilityLiveRegion="none" style={[a.small,late&&a.red]}>{digits}</Text>}</View>{bar}</View>;
 return <View accessibilityLabel={clock.label} style={[a.box,late&&a.lateBox]}>
  <Text style={a.label}>{clock.label}</Text>
  {clock.phase==='waiting'?<Text style={a.wait}>{kind==='booking'?(isHome(item)?tr('Таймер пойдёт с фактического заезда.'):tr('Таймер пойдёт, когда отметят {arriveAcc}.',{arriveAcc:wordsOf(item).arriveAcc})):tr('Таймер пойдёт, когда исполнитель нажмёт «Начать уборку».')}</Text>
  :<View style={a.top}><Text accessibilityLiveRegion="none" style={[a.digits,late&&a.red]}>{digits}</Text><Text style={a.note}>{note}</Text></View>}
  {bar}
  {/* A booking has its arrival and leaving in the card's own box: the timer says the time once (guest audit 2026-12-02). */}
  {kind!=='booking'&&<View style={a.row}><Text style={a.end}>{tr('Начало')}{' '}<Text style={a.endB}>{clock.started?at(clock.started):'—'}</Text></Text><Text style={a.end}>{clock.phase==='stopped'&&clock.stopped?<>{tr('Конец')}{' '}<Text style={a.endB}>{at(clock.stopped)}</Text></>:<>{tr('Срок')}{' '}<Text style={a.endB}>{at(clock.deadline)}</Text>{late&&<>{' '}{tr('· сейчас')}{' '}<Text style={a.endB}>{hm(t)}</Text></>}</>}</Text></View>}
 </View>;
}
const a=StyleSheet.create({
 box:{gap:T.space[3],marginVertical:T.space[3],padding:T.space[5],borderRadius:T.radius.xl,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 lateBox:{borderColor:C.dangerSoft},
 label:{fontSize:14,lineHeight:20,fontWeight:'600',color:C.inkSoft},
 top:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-end',gap:T.space[4],flexWrap:'wrap'},
 digits:{fontSize:36,lineHeight:44,fontWeight:'600',letterSpacing:-.8,fontVariant:['tabular-nums'],color:C.ink},
 red:{color:C.danger},
 note:{fontSize:14,lineHeight:20,color:C.muted,paddingBottom:T.space[2]},
 wait:{fontSize:14,lineHeight:20,color:C.inkSoft},
 bar:{height:8,marginVertical:T.space[4],borderRadius:T.radius.full,backgroundColor:C.surfaceAlt},
 barSmall:{height:4,marginVertical:T.space[2]},
 fill:{position:'absolute',left:0,top:0,bottom:0,borderRadius:T.radius.full},
 tail:{backgroundColor:C.danger},
 flag:{position:'absolute',top:-8,bottom:-8,width:2,marginLeft:-1,borderRadius:2,backgroundColor:C.ink},
 dotWrap:{position:'absolute',top:-8,width:24,height:24,marginLeft:-12,alignItems:'center',justifyContent:'center'},
 dotWrapSmall:{top:-4,width:12,height:12,marginLeft:-8},
 halo:{position:'absolute',width:24,height:24,borderRadius:T.radius.full,opacity:.18},
 haloSmall:{width:12,height:12},
 dot:{width:24,height:24,borderRadius:T.radius.full,borderWidth:4,backgroundColor:C.surface},
 dotSmall:{width:12,height:12,borderWidth:2},
 row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:T.space[3],flexWrap:'wrap'},
 end:{fontSize:12,lineHeight:16,color:C.muted},
 endB:{fontWeight:'600',color:C.ink},
 compact:{alignSelf:'stretch',padding:T.space[4],gap:T.space[2],borderRadius:T.radius.md},
 small:{fontSize:14,lineHeight:20,fontWeight:'600',fontVariant:['tabular-nums'],color:C.ink}
});
