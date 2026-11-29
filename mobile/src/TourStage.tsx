import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Animated,Image,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {KindIcon} from './KindIcon';
import {C} from './styles';

// «Как забронировать» as a working imitation of the app (the owner's choice of 2026-11-29, «видео с эмуляцией»): a small
// phone plays each step with a finger, in the colours and words of the real screens and in the app's language, so it
// never goes out of date the way a recorded video would. Everything moves on `play` (0 → 1 over a scene, native
// driver); with «reduce motion» play stands still at STILL_AT.
export const VW=300,VH=360;
// With «reduce motion» each scene stands on its clearest moment, the finger gone.
export const STILL_AT=[.6,.7,.55,.95];
type Op=number|Animated.AnimatedInterpolation<number>;
const at=(v:Animated.Value,input:number[],output:number[])=>v.interpolate({inputRange:input,outputRange:output,extrapolate:'clamp'});
const sign=require('../assets/brand/dome-glyph.png');

export function TourStage({scene,play}:{scene:number;play:Animated.Value}){
 const [w,setW]=useState(0),{height}=useWindowDimensions();
 // As wide as the card, but never more than about half of the screen in height, so the words stay in view.
 const k=w?Math.min(w/VW,(height*.46)/VH):0;
 return <View onLayout={e=>setW(e.nativeEvent.layout.width)} style={[st.frame,{height:k?VH*k:VH*.9}]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
  {!!k&&<View pointerEvents="none" style={[st.phone,{left:(w-VW)/2,top:(VH*k-VH)/2,transform:[{scale:k}]}]}>
   {scene===0?<MapScene p={play}/>:scene===1?<RequestScene p={play}/>:scene===2?<AddressScene p={play}/>:<ArriveScene p={play}/>}
  </View>}
 </View>;
}

// The finger: a soft round mark, as in screen recordings. keys: [time, x, y, opacity]; taps: the moments it presses.
function Finger({p,keys,taps=[]}:{p:Animated.Value;keys:[number,number,number,number][];taps?:number[]}){
 const time=keys.map(k=>k[0]),press=[0,...taps.flatMap(tt=>[tt-.03,tt,tt+.04]),1],size=[1,...taps.flatMap(()=>[1,.78,1]),1];
 return <Animated.View style={[st.finger,{opacity:at(p,time,keys.map(k=>k[3])),transform:[{translateX:at(p,time,keys.map(k=>k[1]))},{translateY:at(p,time,keys.map(k=>k[2]))},{scale:at(p,press,size)}]}]}/>;
}

// The ground of the map: streets, a park and the river, in the quiet colours of the real map.
function Ground(){
 return <View style={StyleSheet.absoluteFill}>
  <View style={[st.water,{left:-40,top:248,width:420,height:48,transform:[{rotate:'-8deg'}]}]}/>
  <View style={[st.park,{left:168,top:52,width:104,height:66}]}/>
  <View style={[st.road,{left:-20,top:136,width:360,height:9,transform:[{rotate:'6deg'}]}]}/>
  <View style={[st.road,{left:-20,top:214,width:360,height:7,transform:[{rotate:'-4deg'}]}]}/>
  <View style={[st.road,{left:146,top:-20,width:9,height:300,transform:[{rotate:'9deg'}]}]}/>
  <View style={[st.road,{left:52,top:-20,width:6,height:300,transform:[{rotate:'-12deg'}]}]}/>
  <View style={[st.road,{left:236,top:-20,width:6,height:300,transform:[{rotate:'4deg'}]}]}/>
 </View>;
}

function MiniPin({x,y,label,on,bump}:{x:number;y:number;label:string;on?:Op;bump?:Op}){
 return <Animated.View style={[st.pinAt,{left:x-60,top:y-16},bump!=null&&{transform:[{scale:bump}]}]}>
  <View><View style={st.pin}><Text style={st.pinText}>{label}</Text><View style={st.tail}/></View>
   {on!=null&&<Animated.View style={[st.pin,st.pinOn,{opacity:on}]}><Text style={[st.pinText,st.pinTextOn]}>{label}</Text><View style={[st.tail,st.tailOn]}/></Animated.View>}
  </View>
 </Animated.View>;
}
const MiniDot=({x,y}:{x:number;y:number})=><View style={[st.dot,{left:x-6,top:y-6}]}/>;

const CARD=232,GAP=10;
function MiniCard({title,price}:{title:string;price:string}){
 return <View style={st.card}><View style={st.photo}><KindIcon id="apartment" size={26} color={C.muted}/></View>
  <View style={st.cardWords}><Text numberOfLines={2} style={st.cardTitle}>{title}</Text><Text numberOfLines={1} style={st.ok}>{'✓ '+t('Отмена бесплатно')}</Text><Text numberOfLines={1} style={st.cardPrice}>{price}<Text style={st.meta}>{' '+t('за сутки')}</Text></Text></View>
 </View>;
}

// 1. The map: prices stand on it; a swipe of the cards moves the dark price to the home of the card in view.
function MapScene({p}:{p:Animated.Value}){
 const cards=[[t('2-комнатная · у парка'),'11 750 ₸'],[t('1-комнатная · центр'),'14 800 ₸'],[t('Студия · набережная'),'9 500 ₸']];
 return <View style={st.screen}><Ground/>
  <View style={st.search}><KindIcon id="stay" size={14} color={C.ink}/><Text numberOfLines={1} style={st.searchText}>{t('Павлодар · 2 гостя')}</Text></View>
  <MiniDot x={238} y={100}/><MiniDot x={46} y={176}/>
  <MiniPin x={84} y={110} label={t('{v} тыс.',{v:'11,8'})} on={at(p,[.42,.5],[1,0])}/>
  <MiniPin x={198} y={160} label={t('{v} тыс.',{v:'14,8'})} on={at(p,[.42,.5],[0,1])} bump={at(p,[.44,.5,.58],[1,1.14,1])}/>
  <MiniPin x={120} y={196} label={t('{v} тыс.',{v:'9,5'})}/>
  <Animated.View style={[st.cards,{transform:[{translateX:at(p,[.25,.5],[0,-(CARD+GAP)])}]}]}>{cards.map(([title,price])=><MiniCard key={title} title={title} price={price}/>)}</Animated.View>
  <Finger p={p} keys={[[0,206,300,0],[.14,206,300,0],[.2,206,300,1],[.25,206,300,1],[.5,74,300,1],[.55,74,300,0],[.62,132,300,0],[.67,132,300,1],[.8,132,300,1],[.85,132,300,0]]} taps={[.74]}/>
  <Animated.View style={[st.rise,{transform:[{translateY:at(p,[.82,1],[VH,VH*.5])}]}]}/>
 </View>;
}

function SheetHead({title}:{title:string}){return <><View style={st.handle}/><Text style={st.sheetHead}>{title}</Text></>;}

// 2. The page of the home: «Забронировать» sends the request, and the owner has 15 minutes to answer.
function RequestScene({p}:{p:Animated.Value}){
 return <View style={st.screen}><Ground/><Animated.View style={[st.scrim,{opacity:at(p,[0,.16],[0,1])}]}/>
  <Animated.View style={[st.sheet,{transform:[{translateY:at(p,[0,.16],[VH*.5,0])}]}]}>
   <SheetHead title={t('Жильё')}/>
   <View style={[st.photo,st.photoWide]}><KindIcon id="apartment" size={36} color={C.muted}/></View>
   <Text style={st.title}>{t('1-комнатная · центр')}</Text>
   <Text style={st.meta}>{t('Стандарт · до 2 гостей')}</Text>
   <Text style={[st.ok,{marginTop:4}]}>{'✓ '+t('Отмена бесплатно')}</Text>
   <View style={st.bar}><View style={st.grow}><Text style={st.price}>14 800 ₸</Text><Text style={st.meta}>{t('за сутки')}</Text></View>
    <Animated.View style={[st.cta,{transform:[{scale:at(p,[.44,.48,.54],[1,.94,1])}]}]}><Text style={st.ctaText}>{t('Забронировать')}</Text></Animated.View></View>
  </Animated.View>
  <Animated.View style={[st.toast,{opacity:at(p,[.56,.64],[0,1]),transform:[{translateY:at(p,[.56,.68],[40,0])}]}]}>
   <Text style={st.toastTitle}>{t('Заявка отправлена')}</Text>
   <Text style={st.meta}>{t('Владелец ответит в течение 15 минут.')}</Text>
   <View style={st.wait}><Animated.View style={[st.waitFill,{transform:[{translateX:at(p,[.64,1],[-WAIT,0])}]}]}/></View>
  </Animated.View>
  <Finger p={p} keys={[[0,236,250,0],[.24,236,250,0],[.3,236,250,1],[.4,219,328,1],[.54,219,328,1],[.6,219,328,0]]} taps={[.48]}/>
 </View>;
}
const WAIT=244;

// A step of the booking as in «Этапы брони»: the number, then the dark «now» and the green ✓ fading in over it.
function Step({n,title,now,done,children}:{n:number;title:string;now?:Op;done?:Op;children?:React.ReactNode}){
 return <View style={st.step}><View style={st.stepDot}><Text style={st.num}>{n}</Text>
   {now!=null&&<Animated.View style={[st.stepDot,st.dotNow,st.over,{opacity:now}]}><Text style={[st.num,st.numOn]}>{n}</Text></Animated.View>}
   {done!=null&&<Animated.View style={[st.stepDot,st.dotDone,st.over,{opacity:done}]}><Text style={[st.num,st.numOn]}>✓</Text></Animated.View>}
  </View><View style={st.grow}><Text style={st.stepTitle}>{title}</Text>{children}</View></View>;
}
function BookingCard({dates=false,children}:{dates?:boolean;children:React.ReactNode}){
 return <View style={[st.sheet,st.sheetHigh]}><SheetHead title={t('Бронь')}/>
  <View style={st.row}><View style={st.icon}><KindIcon id="apartment" size={20} color={C.accent}/></View><View style={st.grow}><Text style={st.title}>{t('1-комнатная · центр')}</Text><Text style={st.meta}>14 800 ₸</Text></View></View>
  {dates&&<View style={st.dates}><View style={st.date}><Text style={st.meta}>{t('Заезд')}</Text><Text style={st.dateText}>14:00</Text></View><View style={[st.date,st.dateLine]}><Text style={st.meta}>{t('Выезд')}</Text><Text style={st.dateText}>12:00</Text></View></View>}
  <View style={st.steps}>{children}</View>
 </View>;
}

// 3. The owner confirms: a push comes, the address and the route open in the booking.
function AddressScene({p}:{p:Animated.Value}){
 return <View style={[st.screen,st.plain]}>
  <BookingCard dates>
   <Step n={1} title={t('Подтверждение')} now={at(p,[.2,.28],[1,0])} done={at(p,[.2,.28],[0,1])}/>
   <Step n={2} title={t('Адрес и доступ')} now={at(p,[.24,.32],[0,1])}>
    <Animated.View style={[st.address,{opacity:at(p,[.34,.44],[0,1])}]}><Text numberOfLines={1} style={[st.meta,st.grow]}>{t('ул. Торайгырова, 64')}</Text>
     <Animated.View style={[st.pill,{transform:[{scale:at(p,[.68,.72,.78],[1,.92,1])}]}]}><Text style={st.pillText}>{t('Маршрут')}</Text></Animated.View></Animated.View>
   </Step>
   <Step n={3} title={t('Оплата')}/>
   <Step n={4} title={t('Заселение')}/>
  </BookingCard>
  <Animated.View style={[st.push,{transform:[{translateY:at(p,[.04,.14,.46,.54],[-80,0,0,-80])}]}]}>
   <Image source={sign} accessibilityIgnoresInvertColors style={st.pushSign}/><View style={st.grow}><Text style={st.pushTitle}>{t('Бронь подтверждена')}</Text><Text numberOfLines={1} style={st.meta}>{t('Адрес и маршрут уже в брони.')}</Text></View>
  </Animated.View>
  <Finger p={p} keys={[[0,248,290,0],[.56,248,290,0],[.62,248,290,1],[.66,234,236,1],[.82,234,236,1],[.88,234,236,0]]} taps={[.72]}/>
 </View>;
}

// 4. The payment goes to the owner by the details of the booking, then «Проведите: я заселился» at the door.
const TRACK=VW-24,KNOB=40,PAD=4,RUN=TRACK-KNOB-2*PAD;
function ArriveScene({p}:{p:Animated.Value}){
 const slide=at(p,[.56,.8],[0,RUN]),swipeLabel=t('Проведите: {v}',{v:t('Я заселился').toLocaleLowerCase()});
 return <View style={[st.screen,st.plain]}>
  <BookingCard>
   <Step n={1} title={t('Подтверждение')} done={1}/>
   <Step n={2} title={t('Адрес и доступ')} done={1}/>
   <Step n={3} title={t('Оплата')} now={at(p,[.34,.4],[1,0])} done={at(p,[.34,.4],[0,1])}>
    <View style={st.address}><Text numberOfLines={1} style={[st.meta,st.grow]}>{t('Kaspi · реквизиты в брони')}</Text>
     <View>
      <Animated.View style={[st.pill,{opacity:at(p,[.18,.22],[1,0]),transform:[{scale:at(p,[.11,.14,.18],[1,.92,1])}]}]}><Text style={st.pillText}>{t('Я оплатил')}</Text></Animated.View>
      <Animated.View style={[st.checked,{opacity:at(p,[.18,.22],[0,1])}]}><Text numberOfLines={1} style={st.checkedText}>{'✓ '+t('Отправлено')}</Text></Animated.View>
     </View>
    </View>
   </Step>
   <Step n={4} title={t('Заселение')} now={at(p,[.38,.44],[0,1])} done={at(p,[.84,.9],[0,1])}/>
  </BookingCard>
  <View style={st.swipe}>
   <Animated.View style={[st.swipeFill,{transform:[{translateX:slide}]}]}/>
   <Animated.Text numberOfLines={1} style={[st.swipeText,{opacity:at(p,[.6,.72],[1,0])}]}>{swipeLabel}</Animated.Text>
   <Animated.Text numberOfLines={1} style={[st.swipeText,st.over,{opacity:at(p,[.84,.9],[0,1])}]}>{'✓ '+t('Вы заселились')}</Animated.Text>
   <Animated.View style={[st.knob,{transform:[{translateX:slide}]}]}><Text style={st.arrow}>→</Text></Animated.View>
  </View>
  <Finger p={p} keys={[[0,229,208,0],[.04,229,208,0],[.08,229,208,1],[.17,229,208,1],[.24,229,208,0],[.46,36,322,0],[.52,36,322,1],[.56,36,322,1],[.8,36+RUN,322,1],[.86,36+RUN,322,0]]} taps={[.14]}/>
 </View>;
}

const st=StyleSheet.create({
 frame:{alignSelf:'stretch'},
 phone:{position:'absolute',width:VW,height:VH,borderRadius:24,overflow:'hidden',borderWidth:1,borderColor:C.line,backgroundColor:C.surfaceAlt},
 screen:{flex:1,backgroundColor:C.surfaceAlt},plain:{backgroundColor:C.line},
 grow:{flex:1,minWidth:0},over:{position:'absolute',top:0,left:0,right:0,bottom:0},
 water:{position:'absolute',backgroundColor:C.line,borderRadius:24},park:{position:'absolute',backgroundColor:C.successSoft,borderRadius:16},road:{position:'absolute',backgroundColor:C.surface,borderRadius:4},
 search:{position:'absolute',top:14,left:14,right:14,height:40,borderRadius:16,backgroundColor:C.surface,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,shadowColor:C.ink,shadowOffset:{width:0,height:2},shadowOpacity:.12,shadowRadius:6,elevation:2},
 searchText:{flex:1,fontSize:14,fontWeight:'600',color:C.ink},
 pinAt:{position:'absolute',width:120,height:32,alignItems:'center',justifyContent:'center'},
 pin:{height:28,paddingHorizontal:8,borderRadius:16,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',shadowColor:C.ink,shadowOffset:{width:0,height:2},shadowOpacity:.18,shadowRadius:4,elevation:3},
 pinOn:{position:'absolute',top:0,left:0,right:0,backgroundColor:C.accent},
 pinText:{fontSize:12,fontWeight:'600',color:C.ink},pinTextOn:{color:C.onAccent},
 tail:{position:'absolute',bottom:-3,left:'50%',marginLeft:-4,width:8,height:8,backgroundColor:C.surface,transform:[{rotate:'45deg'}]},tailOn:{backgroundColor:C.accent},
 dot:{position:'absolute',width:12,height:12,borderRadius:8,borderWidth:2,borderColor:C.ink,backgroundColor:C.surface},
 cards:{position:'absolute',left:16,top:248,flexDirection:'row',gap:GAP},
 card:{width:CARD,height:100,borderRadius:16,backgroundColor:C.surface,padding:8,flexDirection:'row',gap:8,shadowColor:C.ink,shadowOffset:{width:0,height:2},shadowOpacity:.12,shadowRadius:6,elevation:2},
 photo:{width:72,borderRadius:12,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},photoWide:{width:'100%',height:112,marginBottom:8},
 cardWords:{flex:1,minWidth:0,justifyContent:'space-between',paddingVertical:2},
 cardTitle:{fontSize:14,lineHeight:16,fontWeight:'600',color:C.ink},cardPrice:{fontSize:14,fontWeight:'700',color:C.ink},
 ok:{fontSize:12,fontWeight:'600',color:C.success},meta:{fontSize:12,lineHeight:16,color:C.muted},
 rise:{position:'absolute',left:0,right:0,top:0,height:VH,borderTopLeftRadius:24,borderTopRightRadius:24,backgroundColor:C.surface},
 scrim:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:C.scrim},
 sheet:{position:'absolute',left:0,right:0,top:22,bottom:0,borderTopLeftRadius:24,borderTopRightRadius:24,backgroundColor:C.surface,paddingHorizontal:16},sheetHigh:{top:10},
 handle:{alignSelf:'center',width:32,height:4,borderRadius:2,backgroundColor:C.lineStrong,marginTop:8},
 sheetHead:{alignSelf:'center',fontSize:14,fontWeight:'600',color:C.ink,marginTop:8,marginBottom:8},
 title:{fontSize:16,lineHeight:20,fontWeight:'600',color:C.ink},price:{fontSize:16,fontWeight:'700',color:C.ink},
 bar:{position:'absolute',left:0,right:0,bottom:0,height:64,paddingHorizontal:16,flexDirection:'row',alignItems:'center',borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,backgroundColor:C.surface},
 cta:{height:40,paddingHorizontal:16,borderRadius:24,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},ctaText:{fontSize:14,fontWeight:'600',color:C.onAccent},
 toast:{position:'absolute',left:12,right:12,bottom:76,borderRadius:16,backgroundColor:C.surface,padding:12,gap:2,shadowColor:C.ink,shadowOffset:{width:0,height:4},shadowOpacity:.18,shadowRadius:10,elevation:5},
 toastTitle:{fontSize:14,fontWeight:'600',color:C.ink},
 wait:{width:WAIT,height:4,borderRadius:2,backgroundColor:C.surfaceAlt,overflow:'hidden',marginTop:8},waitFill:{width:WAIT,height:4,borderRadius:2,backgroundColor:C.accent},
 row:{flexDirection:'row',alignItems:'center',gap:8},icon:{width:40,height:40,borderRadius:12,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
 dates:{flexDirection:'row',marginTop:8,borderWidth:1,borderColor:C.line,borderRadius:12},date:{flex:1,paddingHorizontal:8,paddingVertical:8},dateLine:{borderLeftWidth:1,borderLeftColor:C.line},dateText:{fontSize:14,fontWeight:'600',color:C.ink},
 steps:{marginTop:8,padding:8,borderRadius:16,backgroundColor:C.surfaceAlt,gap:8},
 step:{flexDirection:'row',gap:8,alignItems:'flex-start'},
 stepDot:{width:20,height:20,borderRadius:12,borderWidth:1.5,borderColor:C.lineStrong,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},
 dotNow:{borderColor:C.accent,backgroundColor:C.accent},dotDone:{borderColor:C.success,backgroundColor:C.success},
 num:{fontSize:12,fontWeight:'700',color:C.muted},numOn:{color:C.onAccent},
 stepTitle:{fontSize:14,lineHeight:20,fontWeight:'600',color:C.ink},
 address:{flexDirection:'row',alignItems:'center',gap:8,marginTop:4},
 pill:{height:28,paddingHorizontal:12,borderRadius:16,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},pillText:{fontSize:12,fontWeight:'600',color:C.onAccent},
 checked:{position:'absolute',top:0,bottom:0,right:0,paddingHorizontal:8,alignItems:'center',justifyContent:'center',borderRadius:16,backgroundColor:C.successSoft},checkedText:{fontSize:12,fontWeight:'600',color:C.success},
 push:{position:'absolute',top:8,left:10,right:10,borderRadius:16,backgroundColor:C.surface,padding:8,flexDirection:'row',alignItems:'center',gap:8,shadowColor:C.ink,shadowOffset:{width:0,height:4},shadowOpacity:.2,shadowRadius:10,elevation:6},
 pushSign:{width:28,height:28},pushTitle:{fontSize:14,fontWeight:'600',color:C.ink},
 swipe:{position:'absolute',left:12,right:12,bottom:14,height:KNOB+2*PAD,borderRadius:24,backgroundColor:C.ink,justifyContent:'center',overflow:'hidden'},
 swipeFill:{position:'absolute',left:-TRACK,top:0,bottom:0,width:TRACK+KNOB+PAD,borderRadius:24,backgroundColor:C.inkSoft},
 swipeText:{fontSize:14,fontWeight:'600',color:C.onAccent,textAlign:'center',paddingLeft:KNOB+2*PAD,paddingRight:12,textAlignVertical:'center',lineHeight:KNOB+2*PAD},
 knob:{position:'absolute',left:PAD,top:PAD,width:KNOB,height:KNOB,borderRadius:24,backgroundColor:C.gold,alignItems:'center',justifyContent:'center'},
 arrow:{fontSize:18,fontWeight:'600',color:C.ink},
 finger:{position:'absolute',left:-17,top:-17,width:34,height:34,borderRadius:16,backgroundColor:'rgba(33,32,28,0.28)',borderWidth:2,borderColor:'rgba(255,255,255,0.92)'},
});
