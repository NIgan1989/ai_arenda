import {L,dateText,forms,lang,t as tr,tc} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,Animated,Easing,StyleSheet,type StyleProp,type ViewStyle} from 'react-native';
import type {OwnerAnalytics as Report,AnalyticsPeriod} from '../../lib/owner-analytics';
import {request} from './api';
import {RowIcon} from './AccountRows';
import {ThinkingLine} from './Thinking';
import {C,type,brandFont} from './styles';
import {T} from './tokens'; 
// «Доходы» in the owner's menu (2026-11-19): how the business goes, on one screen and in short cards.
// On top the one number that matters, net profit, with the six months under it; then four tiles; then the AI's
// advice; then cards that open: expenses, each object, guests, money ahead. The numbers come from lib/owner-analytics.ts.
const PERIODS:[AnalyticsPeriod,string,string][]=L([['week','Неделя','к прошлой неделе'],['month','Месяц','к прошлым 30 дням'],['year','Год','к прошлому году']]);
export const tenge=(v:number)=>new Intl.NumberFormat('ru-RU').format(Math.round(v)).replace(/\s/g,' ')+' ₸';
/** Short money for a menu row and tiles: 1,2 млн ₸, 350 тыс ₸. */
export const shortTenge=(v:number)=>{const a=Math.abs(v),sign=v<0?'−':'';return a>=1e6?tr('{v} млн ₸',{v:(sign+(Math.round(a/1e5)/10).toString().replace('.',','))}):a>=1e4?tr('{v} тыс ₸',{v:(sign+Math.round(a/1e3))}):sign+tenge(a);};
const count=(v:number)=>new Intl.NumberFormat('ru-RU').format(Math.round(v)).replace(/\s/g,' ');
const change=(v:number|null|undefined)=>v===null||v===undefined?null:(v>0?'+':v<0?'−':'')+Math.abs(v)+'%';
// The server names the months in Russian; in another language the app names them itself from the month's start.
const monthName=(start:number,ru:string)=>lang()==='ru'?ru:dateText((start+43200)*1000,{timeZone:'Asia/Qyzylorda',month:'short'}).replace(/\.$/,'');
export function loadAnalytics(period:AnalyticsPeriod):Promise<Report>{return request('/api/owner/analytics?period='+period,undefined,undefined,undefined,'owner');} 
// A bar that grows from nothing when the numbers arrive: the screen feels alive without a library.
function Grow({value,style,vertical=false,delay=0}:{value:number;style:StyleProp<ViewStyle>;vertical?:boolean;delay?:number}){
 const [v]=useState(()=>new Animated.Value(0));
 useEffect(()=>{v.setValue(0);Animated.timing(v,{toValue:Math.max(0,Math.min(1,value)),duration:T.motion.slow*2,delay,easing:Easing.out(Easing.cubic),useNativeDriver:false}).start();},[value]); // eslint-disable-line react-hooks/exhaustive-deps
 const size=v.interpolate({inputRange:[0,1],outputRange:['0%','100%']});
 return <Animated.View style={[style,vertical?{height:size}:{width:size}]}/>;
}
function Card({title,value,open,onPress,children}:{title:string;value?:string;open:boolean;onPress:()=>void;children:React.ReactNode}){
 return <View style={st.card}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={onPress} style={({pressed})=>[st.cardHead,pressed&&{opacity:.7}]}><Text style={st.cardTitle}>{title}</Text>{!!value&&<Text style={st.cardValue}>{value}</Text>}<Text style={[st.chev,open&&{transform:[{rotate:'90deg'}]}]}>›</Text></Pressable>{open&&<View style={st.cardBody}>{children}</View>}</View>;
}
const Line=({label,value,share,tint=C.accent}:{label:string;value:string;share?:number;tint?:string})=><View style={{gap:8}}><View style={st.line}><Text style={st.lineLabel}>{label}</Text><Text style={st.lineValue}>{value}</Text></View>{share!==undefined&&<View style={st.track}><Grow value={share} style={[st.fill,{backgroundColor:tint}]}/></View>}</View>; 
export function OwnerAnalytics({tint=C.accent}:{tint?:string}){
 const [period,setPeriod]=useState<AnalyticsPeriod>('month'),[data,setData]=useState<Report|null>(null),[error,setError]=useState(''),[open,setOpen]=useState('');
 useEffect(()=>{let live=true;loadAnalytics(period).then(r=>{if(live)setData(r);}).catch(e=>{if(live)setError(e.message||tr('Не удалось загрузить показатели.'));});return()=>{live=false;};},[period]);
 const toggle=(id:string)=>setOpen(v=>v===id?'':id);
 const seg=<View accessibilityRole="tablist" accessibilityLabel={tr('Срок')} style={st.seg}>{PERIODS.map(([id,label])=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:id===period}} onPress={()=>{if(id!==period){setPeriod(id);setOpen('');setError('');}}} style={[st.segItem,id===period&&st.segOn]}><Text style={[st.segText,id===period&&st.segTextOn]}>{label}</Text></Pressable>)}</View>;
 if(!data||data.period!==period)return <View>{seg}{error?<Text accessibilityRole="alert" style={st.error}>{error}</Text>:<ThinkingLine style={st.note} text={tr('Считаем показатели…')}/>}</View>;
 const m=data.money,s=data.stays,vs=PERIODS.find(p=>p[0]===period)![2],peak=Math.max(1,...data.trend.map(t=>t.revenue),...data.trend.map(t=>t.expenses));
 const net=change(m.change.net),rev=change(m.change.revenue),costs:[string,number,string][]=([[tr('Уборки'),m.cleaning,C.aiTo],[tr('Комиссия сервиса'),m.commission,C.accent],[tr('Автопилот'),m.autopilot,C.aiFrom],[tr('Свои расходы'),m.other,C.warning]] as [string,number,string][]).filter(c=>c[1]>0);
 const occTone=s.occupancy>=70?C.success:s.occupancy>=40?C.goldInk:C.warning;
 return <View>
  {seg}
  {/* Concept of 2026-11-25: first one big number, then the months as bars, then three rows: stays, cleanings, the
      service's fee. No tables; the details are in the cards under it. */}
  <View accessible accessibilityLabel={tr('Чистая прибыль {sum}',{sum:tenge(m.net)})+(net?', '+net+' '+vs:'')} style={st.earned}>
   <Text accessibilityRole="header" style={st.earnedTitle}>{period==='week'?tr('Чистыми за неделю'):period==='year'?tr('Чистыми за год'):tr('Чистыми за {month}',{month:dateText(Date.now(),{timeZone:'Asia/Almaty',month:'long'})})}</Text>
   <Text style={[st.earnedValue,m.net<0&&{color:C.danger}]} adjustsFontSizeToFit numberOfLines={1}>{tenge(m.net)}</Text>
   <Text style={st.earnedChange}>{[tr(forms(s.sold,'{n} заселение','{n} заселения','{n} заселений'),{n:s.sold}),tr('загрузка {n}%',{n:s.occupancy}),net?net+' '+vs:''].filter(Boolean).join(' · ')}</Text>
   {/* D-069: what the net is made of, one line under it instead of a table. */}
   <Text style={st.split}>{[tr('выручка {sum}',{sum:tenge(m.revenue)}),/* Q-972 */...(Number(m.kept)>0?[tr('удержано за неявку и отмены {sum}',{sum:tenge(Number(m.kept))})]:[]),tr('уборки {sum}',{sum:(m.cleaning>0?'−':'')+tenge(m.cleaning)}),tr('комиссия {sum}',{sum:(m.commission>0?'−':'')+tenge(m.commission)}),...(m.autopilot>0?[tr('автопилот {sum}',{sum:'−'+tenge(m.autopilot)})]:[]),...(m.other>0?[tr('свои расходы {sum}',{sum:'−'+tenge(m.other)})]:[])].join(' · ')}</Text>
  </View>
  {/* D-069 (Copilot): a column per month with its sum over it; an empty month is a thin line, not a block. */}
  {data.trend.some(t=>t.revenue>0||t.expenses>0)&&<View accessibilityLabel={tr('Выручка и чистая прибыль за шесть месяцев')} style={st.months}>{data.trend.map((t,i)=><View key={t.month} accessible accessibilityLabel={monthName(t.month,t.label)+': '+tenge(t.revenue)} style={st.col}><View style={st.monthSlot}>{t.revenue>0?<><Text numberOfLines={1} style={[st.barSum,i===5&&st.barSumNow]}>{shortTenge(t.revenue).replace(' ₸','')}</Text><Grow vertical delay={i*60} value={Math.max(.06,t.revenue/peak)} style={[st.monthBar,i===5&&{backgroundColor:C.ink}]}/></>:<View style={st.monthEmpty}/>}</View><Text style={[st.colLabel,{color:i===5?C.ink:C.muted},i===5&&st.bold]}>{monthName(t.month,t.label)}</Text></View>)}</View>}
  {m.revenue>0&&<Text style={st.note}>{tr('Из каждых 100 ₸ выручки у вас остаётся {n} ₸.',{n:Math.max(0,Math.round(m.net/m.revenue*100))})}</Text>}
  {data.ahead.count>0&&<View style={st.ahead}><Text style={st.aheadText}>{tr(forms(data.ahead.count,'Впереди · {n} бронь','Впереди · {n} брони','Впереди · {n} броней'),{n:data.ahead.count})}</Text><Text style={st.aheadValue}>{'+'+tenge(data.ahead.amount)}</Text></View>}
  {/* D-069 (Cash App): the best three objects at once, with their sum and load; «Все N объектов» opens the rest. */}
  {data.places.length>0&&<><Text style={st.group}>{tr('ПО ОБЪЕКТАМ')}</Text>
   {[...data.places].sort((a,b)=>b.net-a.net||b.revenue-a.revenue).slice(0,open==='places'?undefined:3).map(p=><View key={p.id} accessible accessibilityLabel={p.title+'. '+tr('загрузка {n}%',{n:p.occupancy})+'. '+tenge(p.net)} style={st.place}><View style={[st.placeMark,{backgroundColor:p.occupancy>=40?C.accentSoft:C.surfaceAlt}]}><Text style={st.placeMarkText}>{p.occupancy+'%'}</Text></View><View style={st.rowText}><Text numberOfLines={1} style={st.rowTitle}>{p.title}</Text><Text style={st.rowNote}>{tr('загрузка {n}% · броней {bookings}',{n:p.occupancy,bookings:p.bookings})}</Text></View><Text style={[st.rowSum,p.net<0&&{color:C.danger}]}>{(p.net>0?'+':'')+tenge(p.net)}</Text></View>)}
   {data.places.length>3&&<Pressable accessibilityRole="button" accessibilityState={{expanded:open==='places'}} onPress={()=>toggle('places')} style={({pressed})=>[st.allPlaces,pressed&&{opacity:.7}]}><Text style={st.allPlacesText}>{open==='places'?tr('Свернуть'):tr('Все {n} объектов',{n:data.places.length})}</Text></Pressable>}
  </>}
  <Card title={tr('Гости и спрос')} value={data.funnel.views?tr(forms(data.funnel.views,'{v} показ','{v} показа','{v} показов'),{v:count(data.funnel.views)}):undefined} open={open==='guests'} onPress={()=>toggle('guests')}>
   <Line label={data.funnel.days<data.days?tr('Показы в поиске (30 дней)'):tr('Показы в поиске')} value={count(data.funnel.views)}/>
   <Line label={tr('Заявки')} value={String(data.funnel.requests)}/>
   {data.funnel.conversion!==null&&<Line label={tr('Из показа в заявку')} value={String(data.funnel.conversion).replace('.',',')+'%'}/>}
   <Line label={tr('Гостей')} value={String(s.guests)}/>
   <Line label={tr('Вернулись снова')} value={String(s.repeat)}/>
   <Line label={tr('Отменено заявок')} value={s.requests?tr('{n} из {total}',{n:s.cancelled,total:s.requests}):String(s.cancelled)} share={s.requests?s.cancelled/s.requests:0} tint={C.warning}/>
  </Card>
  {/* The AI's advice as one row (D-025); a tap shows the rest. */}
  {data.advice.length>0&&<Pressable accessibilityRole="button" accessibilityState={{expanded:open==='advice'}} onPress={()=>toggle('advice')} style={({pressed})=>[st.adviceRow,pressed&&{opacity:.7}]}><RowIcon icon="shanyrak" tint={C.ink}/><View style={{flex:1,gap:2}}>{(open==='advice'?data.advice:data.advice.slice(0,1)).map(a=>{const cut=a.indexOf('. '),head=cut>0?a.slice(0,cut+1):a,rest=cut>0?a.slice(cut+2):'';return <View key={a} style={{gap:2}}><Text style={st.adviceTitle}>{tr('Совет: {v}',{v:head})}</Text>{!!rest&&<Text style={st.adviceText}>{rest}</Text>}</View>;})}</View><Text style={[st.chev,open==='advice'&&{transform:[{rotate:'90deg'}]}]}>›</Text></Pressable>}
  <Text style={st.foot}>{data.note}</Text>
 </View>;
} 
const st=StyleSheet.create({
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:20,marginBottom:4},
 sumRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingVertical:8},sumTitle:{...type.body,color:C.ink,flex:1},sumValue:{...type.body,color:C.ink,fontVariant:['tabular-nums']},
 sumTotal:{borderTopWidth:1,borderTopColor:C.line,marginTop:4,paddingTop:8},bold:{fontWeight:'700'},
 adviceRow:{marginTop:12,flexDirection:'row',alignItems:'center',gap:12,paddingVertical:12,borderTopWidth:1,borderTopColor:C.line},
 earned:{gap:4,marginTop:16},earnedTitle:{...type.body,color:C.muted},earnedValue:{...type.title,fontSize:40,lineHeight:48,fontWeight:'700',color:C.ink,fontVariant:['tabular-nums']},earnedChange:{...type.label,color:C.muted},
 months:{flexDirection:'row',alignItems:'stretch',gap:8,height:120,marginTop:16},monthSlot:{flex:1,alignSelf:'stretch',justifyContent:'flex-end',alignItems:'center',gap:4},monthBar:{width:'70%',borderRadius:4,backgroundColor:C.lineStrong},monthEmpty:{width:'70%',height:2,borderRadius:1,backgroundColor:C.line},
 barSum:{...type.caption,fontSize:12,color:C.muted,fontVariant:['tabular-nums']},barSumNow:{color:C.ink,fontWeight:'600'},
 split:{...type.caption,color:C.muted,marginTop:2},
 place:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:12,borderBottomWidth:1,borderBottomColor:C.line},placeMark:{width:40,height:40,borderRadius:T.radius.sm,alignItems:'center',justifyContent:'center'},placeMarkText:{...type.caption,fontSize:12,color:C.ink,fontWeight:'600'},
 allPlaces:{paddingVertical:12},allPlacesText:{...type.label,color:C.ink,fontWeight:'600',textDecorationLine:'underline'},
 rows:{marginTop:16,paddingHorizontal:16,borderRadius:T.radius.lg,backgroundColor:C.surface,borderWidth:1,borderColor:C.line},row:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:12,borderBottomWidth:1,borderBottomColor:C.line},rowLast:{borderBottomWidth:0},rowText:{flex:1,gap:2},rowTitle:{...type.body,flex:1,color:C.ink,fontWeight:'600'},rowSum:{...type.body,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},rowNote:{...type.caption,color:C.muted},
 seg:{flexDirection:'row',padding:4,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt,marginBottom:12},segItem:{flex:1,minHeight:36,borderRadius:T.radius.sm,alignItems:'center',justifyContent:'center'},segOn:{backgroundColor:C.surface},segText:{...type.label,color:C.muted,fontWeight:'500'},segTextOn:{color:C.ink,fontWeight:'600'}, 
 col:{flex:1,alignItems:'center',gap:8}, 
 colLabel:{...type.caption,fontSize:12,color:'rgba(255,255,255,.6)'}, 
 track:{height:6,borderRadius:T.radius.full,backgroundColor:C.surfaceAlt,overflow:'hidden'},fill:{height:6,borderRadius:T.radius.full},
 advice:{marginTop:12,padding:16,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,gap:8},
 adviceTitle:{...type.label,color:C.ink,fontWeight:'600'},adviceText:{...type.label,color:C.inkSoft},
 ahead:{marginTop:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:12,paddingHorizontal:4,borderBottomWidth:1,borderBottomColor:C.line},
 aheadText:{...type.label,color:C.ink},aheadValue:{...type.subtitle,color:C.ink,fontWeight:'600'},
 card:{marginTop:12,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,overflow:'hidden'},
 cardHead:{minHeight:T.control.field+4,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:16},
 cardTitle:{...type.label,color:C.ink,fontWeight:'600',flex:1},cardValue:{...type.label,color:C.muted},chev:{...type.subtitle,color:C.lineStrong,width:14,textAlign:'center'},
 cardBody:{paddingHorizontal:16,paddingBottom:16,gap:12},
 line:{flexDirection:'row',alignItems:'baseline',gap:8},lineLabel:{...type.label,color:C.muted,flex:1},lineValue:{...type.label,color:C.ink,fontWeight:'600'},
 note:{...type.caption,color:C.muted},error:{...type.label,color:C.danger},foot:{...type.caption,color:C.muted,marginTop:12,marginHorizontal:4},
});
