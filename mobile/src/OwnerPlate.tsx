import {t as tr} from '../../lib/i18n';
import React,{type ReactNode} from 'react';
import {Image,Modal,Pressable,ScrollView,StyleSheet,Switch,Text,View,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {menuIcons,type MenuIcon} from './AccountRows';
import {Photo} from './ListingMedia';
import {h} from './SheetParts';
import {C,type} from './styles';
import {T} from './tokens';

// The owner's top plate («Лента дел», 2026-12-09): the avatar (drawn by the screen over the first slot) opens the menu,
// the words the owner's places, the last button the chats. Requests, the calendar and the cleanings are rows of the feed
// in the sheet, so nothing of them is repeated here. The places drop under the plate.
export type OwnerDrop=''|'places';
const backIcon=require('../assets/ui/chevron.png');

function Round({icon,on,count=0,label,onPress,tone,switched,busy=false}:{icon:MenuIcon;on:boolean;count?:number;label:string;onPress:()=>void;tone?:string;switched?:boolean;busy?:boolean}){
 return <Pressable accessibilityRole={switched===undefined?'button':'switch'} accessibilityLabel={label} accessibilityState={switched===undefined?{expanded:on}:{checked:switched,busy}} disabled={busy} onPress={onPress} style={({pressed})=>[h.capKind,(pressed||busy)&&h.dim]}>
  <View style={[h.capDot,on&&h.capDotOn,on&&!!tone&&{backgroundColor:tone}]}><Image source={menuIcons[icon]} style={[h.capIcon,on&&{tintColor:C.surface}]} accessibilityIgnoresInvertColors/>{count>0&&<View pointerEvents="none" style={o.badge}><Text style={o.badgeText}>{count>9?'9+':count}</Text></View>}</View>
 </Pressable>;
}

export function OwnerPlate({inset,title,line,alert=false,caret=true,drop,onDrop,right,children}:{inset:number;title:string;line:string;alert?:boolean;caret?:boolean;drop:OwnerDrop;onDrop:(drop:OwnerDrop)=>void;right?:ReactNode;children?:ReactNode}){
 const {height}=useWindowDimensions(),toggle=(d:OwnerDrop)=>onDrop(drop===d?'':d);
 return <>{!!drop&&<Pressable accessibilityLabel={tr('Закрыть')} onPress={()=>onDrop('')} style={StyleSheet.absoluteFill}/>}<View style={h.capRow}><View style={[h.capsule,h.capsuleRow,h.capJoin]}>
   <View style={{width:inset}}/>
   <Pressable accessibilityRole="button" accessibilityLabel={title+'. '+line} accessibilityState={{expanded:drop==='places'}} onPress={()=>toggle('places')} style={({pressed})=>[h.grow,h.capWords,o.mid,pressed&&h.dim]}>
    <View style={[h.capCity,o.fit]}><Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[h.capTitle,{flexShrink:1}]}>{title}</Text>{caret&&<Image source={backIcon} style={[h.capChevron,drop==='places'&&{transform:[{rotate:'-90deg'}]}]} accessibilityIgnoresInvertColors/>}</View>
    {!!line&&<Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[h.capLine,alert&&o.alert]}>{line.charAt(0).toLocaleUpperCase('ru')+line.slice(1)}</Text>}
   </Pressable>
   {!!right&&<View style={o.chats}>{right}</View>}
  </View></View>
  {!!drop&&<View style={[h.cityList,{maxHeight:Math.max(280,Math.min(560,height-240))}]}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={o.body}><View style={o.clip}><View style={o.pull}>{children}</View></View></ScrollView></View>}</>;
}

// The cleaner's top plate (concept «Владелец и исполнитель», 2026-11-30), of the same build: the first button puts the
// cleaner on the line or takes them off it (green while on), the words say the day, then «Мой день» and the terms on
// which cleanings come. What opens drops under the plate.
export type CleanerDrop=''|'day'|'terms';
// D-052 `quiet`: off the line the sheet holds the big «Выйти на линию», so the plate says only «● Не на линии».
export function CleanerPlate({inset,on,busy=false,can=true,title,line,alert=false,drop,onDrop,onSwitch,children,quiet=false}:{quiet?:boolean;inset:number;on:boolean;busy?:boolean;can?:boolean;title:string;line:string;alert?:boolean;drop:CleanerDrop;onDrop:(drop:CleanerDrop)=>void;onSwitch:(on:boolean)=>void;children?:ReactNode}){
 const {height}=useWindowDimensions(),toggle=(d:CleanerDrop)=>onDrop(drop===d?'':d);
 return <>{!!drop&&<Pressable accessibilityLabel={tr('Закрыть')} onPress={()=>onDrop('')} style={StyleSheet.absoluteFill}/>}<View style={h.capRow}><View style={[h.capsule,h.capsuleRow,h.capJoin]}>
   <View style={{width:inset}}/>
   {/* D-089 (Q-940, agreed 2026-12-30): «На линии» is a plain switch next to the words (it was a green bolt whose meaning
       was not clear); the words open «Мой день», so the calendar circle is gone and «Условия» stays. */}
   <Pressable accessibilityRole="button" accessibilityLabel={title+(quiet?'':'. '+line)} accessibilityState={{expanded:drop==='day'}} onPress={()=>toggle('day')} style={({pressed})=>[h.grow,h.capWords,o.mid,pressed&&h.dim]}>
    <View style={[h.capCity,o.fit]}>{quiet&&<View style={o.offDot}/>}<Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[h.capTitle,{flexShrink:1},!on&&!quiet&&{color:C.muted}]}>{title}</Text></View>
    {!!line&&!quiet&&<Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={[h.capLine,alert&&o.alert]}>{line}</Text>}
   </Pressable>
   {can&&!quiet&&<Switch accessibilityLabel={tr('Принимаю предложения')} value={on} disabled={busy} onValueChange={v=>onSwitch(v)} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface} {...({activeThumbColor:C.surface} as object)} style={o.lineSwitch}/>}
   <Round icon="sliders" on={drop==='terms'} label={tr('Условия')} onPress={()=>toggle('terms')}/>
  </View></View>
  {/* D-070: «Условия» open as a sheet over the whole screen, not a list dropped over the job card (its «Поехали» hid the
      last rows and «Показать подходящие»); the form draws its own head and pinned foot. */}
  {drop==='terms'&&<Modal visible animationType="slide" onRequestClose={()=>onDrop('')}><TermsScreen>{children}</TermsScreen></Modal>}
  {drop==='day'&&<View style={[h.cityList,{maxHeight:Math.max(280,Math.min(560,height-240))}]}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={o.body}><View style={o.clip}><View style={o.pull}>{children}</View></View></ScrollView></View>}</>;
}

function TermsScreen({children}:{children?:ReactNode}){
 const insets=useSafeAreaInsets();
 return <View style={[o.whole,{paddingTop:insets.top,paddingBottom:insets.bottom}]} accessibilityViewIsModal>{children}</View>;
}

/** The week as seven days to pick from: the day, its date and how many cleanings it holds; the picked one is dark. */
export function WeekPick({days,value,onPick}:{days:{label:string;date:number;count:number}[];value:number;onPick:(index:number)=>void}){
 return <View accessibilityRole="tablist" style={o.week}>{days.map((d,i)=><Pressable key={i} accessibilityRole="tab" accessibilityLabel={d.label+' '+d.date+(d.count?', '+tr('уборок: {n}',{n:d.count}):'')} accessibilityState={{selected:i===value}} onPress={()=>onPick(i)} style={({pressed})=>[o.pick,pressed&&h.dim]}>
   <Text style={o.dayText}>{d.label}</Text><View style={[o.pickCircle,i===value&&o.pickOn]}><Text style={[o.pickDate,i===value&&o.pickText]}>{d.date}</Text></View><View style={[o.pickDot,d.count>0&&{backgroundColor:C.ink}]}/>
  </Pressable>)}</View>;
}

/** A row of a dropped card: a place or a request, with what it is on the left and one more way on the right. */
// pill (D-013): the step on the right is a dark button («Ответить»), not a quiet word.
export function PlateRow({photo,blank,title,note,dot,mark,right,onPress,onRight,strong=false,pill=false,noteTone}:{photo?:string|null;blank?:string;title:string;note?:string;dot?:string;mark?:boolean;right?:string;onPress:()=>void;onRight?:()=>void;strong?:boolean;pill?:boolean;noteTone?:string}){
 return <View style={o.row}>
  <Pressable accessibilityRole="button" accessibilityLabel={title+(note?'. '+note:'')} accessibilityState={mark===undefined?undefined:{selected:mark}} onPress={onPress} style={({pressed})=>[o.rowMain,pressed&&h.dim]}>
   {(photo!==undefined||!!blank)&&<View style={o.thumb}>{blank?<Text style={o.blank}>{blank}</Text>:<Photo id={photo} fill alt={tr('Фото: {title}',{title})}/>}</View>}
   <View style={o.words}><Text numberOfLines={1} style={[o.title,strong&&{fontWeight:'600'}]}>{title}</Text>{!!note&&<Text numberOfLines={1} style={[o.note,!!noteTone&&{color:noteTone}]}>{!!dot&&<Text style={{color:dot}}>● </Text>}{note}</Text>}</View>
   {mark&&<Text style={o.mark}>✓</Text>}
  </Pressable>
  {!!right&&!!onRight&&<Pressable accessibilityRole="button" accessibilityLabel={right+': '+title} onPress={onRight} hitSlop={8} style={({pressed})=>[o.right,pill&&o.pill,pressed&&h.dim]}><Text style={pill?o.pillText:o.rightText}>{pill?right:right+' ›'}</Text></Pressable>}
 </View>;
}

/** The week ahead as seven bars: how many of the places are taken each day. */
// With the date and how many places are taken that day (audit 2026-12-02: bars alone said nothing).
export function WeekLoad({days}:{days:{label:string;share:number;date?:number;busy?:number}[]}){
 return <View accessibilityLabel={tr('Занятость на неделю')} style={o.week}>{days.map((d,i)=><View key={i} accessible accessibilityLabel={d.label+' '+(d.date||'')+': '+tr('занято {n}',{n:d.busy||0})} style={o.day}><Text style={[o.dayText,!!d.busy&&o.busyText]}>{d.busy?String(d.busy):'·'}</Text><View style={o.bar}><View style={[o.fill,{height:Math.round(32*Math.max(0,Math.min(1,d.share)))}]}/></View><Text style={o.dayText}>{d.label}</Text>{!!d.date&&<Text style={o.dayDate}>{d.date}</Text>}</View>)}</View>;
}

const R=T.radius;
const o=StyleSheet.create({
 whole:{flex:1,backgroundColor:C.surface},
 offDot:{width:8,height:8,borderRadius:4,backgroundColor:C.lineStrong,marginRight:8},
 badge:{position:'absolute',top:-4,right:-4,minWidth:16,height:16,borderRadius:R.full,paddingHorizontal:4,backgroundColor:C.danger,alignItems:'center',justifyContent:'center'},
 badgeText:{fontSize:T.font.caption[0],lineHeight:16,fontWeight:'600',color:C.onAccent},
 alert:{color:C.warning,fontWeight:'600'},chats:{width:44,height:44,alignItems:'center',justifyContent:'center'},mid:{minWidth:0},fit:{maxWidth:'100%'},
 body:{paddingHorizontal:16,paddingVertical:8},clip:{overflow:'hidden'},pull:{marginTop:-1,gap:4},
 row:{flexDirection:'row',alignItems:'center',gap:8,minHeight:56,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 rowMain:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:12,minHeight:56},
 thumb:{width:40,height:40,borderRadius:R.md,overflow:'hidden',backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
 blank:{fontSize:22,lineHeight:24,color:C.inkSoft},
 words:{flex:1,minWidth:0,gap:2},title:{...type.body,color:C.ink},note:{...type.caption,color:C.muted},
 mark:{...type.body,color:C.ink,fontWeight:'600'},
 right:{minHeight:44,justifyContent:'center',paddingLeft:8},pill:{minHeight:40,paddingHorizontal:16,borderRadius:999,backgroundColor:C.ink},pillText:{...type.label,color:C.surface,fontWeight:'600'},rightText:{...type.label,color:C.muted},
 week:{flexDirection:'row',gap:4,paddingVertical:8},day:{flex:1,alignItems:'center',gap:4},
 bar:{alignSelf:'stretch',height:32,borderRadius:R.sm,backgroundColor:C.surfaceAlt,justifyContent:'flex-end',overflow:'hidden'},fill:{backgroundColor:C.accent},
 dayText:{...type.caption,color:C.muted},busyText:{color:C.ink,fontWeight:'600'},dayDate:{...type.label,color:C.ink,fontWeight:'600'},
 pick:{flex:1,minHeight:64,alignItems:'center',justifyContent:'center',gap:4},pickCircle:{width:36,height:36,borderRadius:R.full,alignItems:'center',justifyContent:'center'},pickOn:{backgroundColor:C.ink},pickText:{color:C.surface},lineSwitch:{marginHorizontal:4},
 pickDate:{...type.body,color:C.ink,fontWeight:'600'},pickDot:{width:5,height:5,borderRadius:R.full},
});
