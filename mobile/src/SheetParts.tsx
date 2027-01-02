import {t} from '../../lib/i18n';
import React from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Photo} from './ListingMedia';
import {menuIcons,type MenuIcon} from './AccountRows';
import {C,brandFont,type} from './styles';
import {T} from './tokens';

// Small controls and the styles shared by everything inside the map's bottom sheet
// (MapHome.tsx, GuestForm.tsx, GuestResults.tsx). They lived in MapHome.tsx before the guest form got its own file.
export function Action({title,onPress,secondary=false,disabled=false,danger=false}:{title:string;onPress:()=>void;secondary?:boolean;disabled?:boolean;danger?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[h.action,secondary&&h.actionSecondary,(disabled||pressed)&&h.dim]}><Text style={[h.actionText,secondary&&h.actionSecondaryText,danger&&h.dangerText]}>{title}</Text></Pressable>;
}
export function Chips<T extends string|number>({label,name,value,options,onChange,disabled}:{label?:string;name?:string;value:T;options:[T,string][];onChange:(value:T)=>void;disabled?:boolean}){
 return <View style={h.field}>{!!label&&<Text style={h.label}>{label}</Text>}<ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={h.chipsScroll} contentContainerStyle={h.chips} accessibilityRole="radiogroup" accessibilityLabel={label||name}>{options.map(([id,title])=><Pressable key={String(id)} accessibilityRole="radio" accessibilityState={{checked:id===value,disabled}} disabled={disabled} onPress={()=>onChange(id)} style={[h.chip,id===value&&h.chipOn]}><Text style={[h.chipText,id===value&&h.chipTextOn]}>{title}</Text></Pressable>)}</ScrollView></View>;
}
export function Stepper({label,value,text,min,max,step=1,onChange,disabled}:{label:string;value:number;text:string;min:number;max:number;step?:number;onChange:(value:number)=>void;disabled?:boolean}){
 return <View style={h.stepper}><Text style={h.label}>{label}</Text><View style={h.stepperRow}>
  <Pressable accessibilityRole="button" accessibilityLabel={t('{label}: меньше',{label})} disabled={disabled||value<=min} onPress={()=>onChange(Math.max(min,value-step))} style={[h.step,(disabled||value<=min)&&h.dim]}><Text style={h.stepText}>−</Text></Pressable>
  <Text accessibilityLiveRegion="polite" style={h.stepValue}>{text}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={t('{label}: больше',{label})} disabled={disabled||value>=max} onPress={()=>onChange(Math.min(max,value+step))} style={[h.step,(disabled||value>=max)&&h.dim]}><Text style={h.stepText}>+</Text></Pressable>
 </View></View>;
}
export function Stage({steps,current}:{steps:string[];current:number}){
 return <View style={h.stages} accessibilityLabel={t('Этап {v} из {length}: {v2}',{v:(current+1),length:steps.length,v2:steps[current]})}>{steps.map((step,i)=><View key={step} style={h.stage}><View style={[h.stageBar,i<current&&h.stageBarOn,i===current&&h.stageBarNow]}/><Text numberOfLines={1} style={[h.stageText,i===current&&h.stageTextOn]}>{step}</Text></View>)}</View>;
}

// The screen sits inside the app's safe area, so offsets start at its own top edge.
// The grip is thin, but the strip that takes a tap or a drag is a full 44px.
export const handleHeight=T.control.touch,topInset=64;
// Under the grip runs one thin line of the ornament (lib/brand.ts): the only decoration of the sheet.
const ornament=require('../assets/brand/ornament.png');
// color: the mood of the map (MapMood.tsx) paints the line; without it the line is the calm accent.
export function Grip({color}:{color?:string}){
 return <><View style={h.handle}/><Image source={ornament} resizeMode="contain" accessibilityIgnoresInvertColors style={[h.ornament,!!color&&{tintColor:color,opacity:.8}]}/></>;
}
const R=T.radius,H=T.control,shadow={shadowColor:C.ink,shadowOffset:{width:0,height:2},shadowOpacity:.12,shadowRadius:8,elevation:3};
export const h=StyleSheet.create({
 offTitle:{fontSize:22,lineHeight:28,fontWeight:'700',color:C.ink},
 // D-052: the round mark of «Вы не на линии» and the row of the cleaner's own step under the button.
 offHead:{flexDirection:'row',alignItems:'center',gap:12},offRing:{width:40,height:40,borderRadius:24,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},offIcon:{width:20,height:20,tintColor:C.ink},
 offStep:{flexDirection:'row',alignItems:'center',gap:12,paddingTop:12,borderTopWidth:8,borderTopColor:C.surfaceAlt},offStepTitle:{...type.body,color:C.ink,fontWeight:'600'},
 offStepButton:{minHeight:40,paddingHorizontal:16,borderRadius:24,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},offStepButtonText:{...type.label,color:C.ink,fontWeight:'600'},
 // «Мои брони» in one line under the guest's button (concept of 2026-11-25).
 tripsLine:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderRadius:16,backgroundColor:C.surfaceAlt},tripsDot:{width:8,height:8,borderRadius:4,backgroundColor:C.warning},tripsTitle:{...type.label,color:C.ink,fontWeight:'600'},tripsGo:{...type.body,color:C.ink,fontWeight:'600'},
 attention:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderRadius:12,backgroundColor:C.dangerSoft},attentionDot:{width:8,height:8,borderRadius:4,backgroundColor:C.danger},attentionGo:{fontSize:14,lineHeight:20,color:C.danger,fontWeight:'600'},
 host:{flex:1,backgroundColor:C.bg},
 // A short line over the map, under the avatar: what «На карте» could not show.
 mapNotice:{position:'absolute',top:68,left:16,right:16,alignSelf:'center',textAlign:'center',paddingVertical:8,paddingHorizontal:16,borderRadius:R.lg,backgroundColor:C.glassStrong,borderWidth:1,borderColor:C.glassLine,...type.label,color:C.ink,...shadow},
 menu:{position:'absolute',top:12,left:12,width:H.touch,height:H.touch,borderRadius:R.full,backgroundColor:C.glassStrong,borderWidth:1,borderColor:C.glassLine,alignItems:'center',justifyContent:'center',...shadow},
 // The owner's and the cleaner's plate (RolePlate.tsx): the same glass, a little taller for its two lines.
 plate:{top:10,width:'auto',height:48,alignItems:'stretch'},
 chats:{position:'absolute',top:12,right:12,width:H.touch,height:H.touch,borderRadius:R.full,backgroundColor:C.glassStrong,borderWidth:1,borderColor:C.glassLine,alignItems:'center',justifyContent:'center',...shadow},
 // The guest's answer: the sheet steps aside, its card floats over the map (MapHome floating).
 sheetSolid:{backgroundColor:C.surface},sheetFloat:{backgroundColor:'transparent',borderTopWidth:0,shadowOpacity:0,elevation:0},sheetContentFloat:{paddingHorizontal:0,paddingBottom:12},gone:{height:0,overflow:'hidden'},floatBar:{position:'absolute',top:0,left:0,right:0,bottom:0,paddingTop:12,paddingHorizontal:12,gap:8,zIndex:20,elevation:20},
 capRow:{flexDirection:'row',alignItems:'center',gap:8},capKind:{width:44,height:48,alignItems:'center',justifyContent:'center'},capDot:{width:36,height:36,borderRadius:R.full,alignItems:'center',justifyContent:'center'},capDotOn:{backgroundColor:C.ink},capIcon:{width:22,height:22,tintColor:C.ink},capJoin:{minHeight:48,paddingHorizontal:4,gap:0},capWords:{minHeight:48,minWidth:0,flexShrink:1,overflow:'hidden',alignItems:'center',justifyContent:'center',paddingHorizontal:8},capCity:{flexDirection:'row',alignItems:'center',gap:8,maxWidth:'100%'},
 // The avatar as the first button of the guest's plate (MapHome inPlate): no plate of its own.
 menuIn:{position:'absolute',top:12,left:16,height:48,justifyContent:'center',zIndex:21,elevation:21},dropForm:{paddingVertical:0},dropBody:{paddingHorizontal:16,paddingTop:4,paddingBottom:12},dropFoot:{paddingHorizontal:12,paddingVertical:8,borderTopWidth:1,borderTopColor:C.line},
 cityList:{maxHeight:320,borderRadius:R.lg,backgroundColor:C.surface,paddingVertical:4,overflow:'hidden',...shadow},cityRow:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:16},cityName:{flex:1,minWidth:0,...type.body,color:C.ink},cityOn:{fontWeight:'600'},cityMark:{...type.body,color:C.ink,fontWeight:'600'},capChevron:{width:10,height:10,tintColor:C.muted,transform:[{rotate:'90deg'}]},capsuleRow:{flexDirection:'row',alignItems:'center',justifyContent:'flex-start',gap:12},
 floatCard:{backgroundColor:C.surface,borderRadius:R.lg,padding:12,marginHorizontal:12,...shadow},floatTrips:{backgroundColor:C.surface,marginHorizontal:12,...shadow},
 capRound:{width:48,height:48,borderRadius:R.full,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',...shadow},capBack:{width:18,height:18,tintColor:C.ink,transform:[{rotate:'180deg'}]},
 capsule:{flex:1,minWidth:0,minHeight:56,borderRadius:R.full,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',paddingHorizontal:16,...shadow},
 capTitle:{...type.label,color:C.ink,fontWeight:'600'},capLine:{...type.caption,color:C.muted},
 sliders:{gap:4,alignItems:'center'},slider:{height:2,borderRadius:1,backgroundColor:C.ink},
 floatHead:{gap:12,alignItems:'stretch'},floatSheet:{gap:8,paddingTop:8,paddingBottom:8,paddingHorizontal:16,backgroundColor:C.surface,borderTopLeftRadius:R.xl,borderTopRightRadius:R.xl,...shadow},sheetGrip:{alignSelf:'center',width:36,height:4,borderRadius:2,backgroundColor:C.lineStrong,marginBottom:4},tripsInSheet:{backgroundColor:C.surface,paddingHorizontal:0,borderRadius:0,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},sheetCountRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:40},sheetCount:{...type.body,color:C.ink,fontWeight:'700'},sheetListLink:{minHeight:40,justifyContent:'center',paddingLeft:8},sheetListText:{...type.label,color:C.ink,fontWeight:'600'},listPill:{alignSelf:'center',minHeight:40,paddingHorizontal:16,borderRadius:R.full,backgroundColor:C.ink,justifyContent:'center',...shadow},listPillText:{...type.label,color:C.surface,fontWeight:'600'},rowPill:{minHeight:36,paddingHorizontal:12,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},rowPillText:{...type.label,color:C.ink,fontWeight:'600'},rowPillDark:{backgroundColor:C.ink,borderColor:C.ink},rowPillTextDark:{color:C.surface},
 sheet:{position:'absolute',left:0,right:0,bottom:0,backgroundColor:C.surface,borderTopLeftRadius:R.xl,borderTopRightRadius:R.xl,borderTopWidth:1,borderColor:C.glassLine,shadowColor:C.ink,shadowOffset:{width:0,height:-4},shadowOpacity:.1,shadowRadius:12,elevation:12},
 handleArea:{height:handleHeight,alignItems:'center',paddingTop:12,gap:8},handle:{width:40,height:4,borderRadius:R.xs,backgroundColor:C.lineStrong},ornament:{width:264,maxWidth:'100%',height:12,tintColor:C.gold,opacity:.9},sheetContent:{paddingHorizontal:16,paddingBottom:16},
 block:{gap:12},head:{},grow:{flex:1,minWidth:0},title:{...type.subtitle,...brandFont,color:C.ink},note:{...type.label,color:C.muted},label:{...type.caption,color:C.muted,marginBottom:4},
 field:{gap:0},chipsScroll:{marginHorizontal:-16,flexGrow:0},chips:{gap:8,paddingHorizontal:16},chip:{minHeight:H.touch,paddingHorizontal:16,borderRadius:R.full,borderWidth:1,borderColor:C.line,backgroundColor:C.glassStrong,justifyContent:'center'},chipOn:{backgroundColor:C.ink,borderColor:C.ink},chipText:{...type.label,color:C.ink},chipTextOn:{color:C.surface,fontWeight:'600'},
 pair:{flexDirection:'row',gap:8},stepper:{flex:1},stepperRow:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:R.md,backgroundColor:C.surface,height:H.field},step:{width:H.touch,height:H.touch,alignItems:'center',justifyContent:'center'},stepText:{...type.title,color:C.ink},stepValue:{flex:1,textAlign:'center',...type.body,color:C.ink,fontWeight:'600'},
 input:{height:H.field,borderWidth:1,borderColor:C.line,borderRadius:R.md,backgroundColor:C.surface,paddingHorizontal:12,fontSize:16,color:C.ink},
 action:{minHeight:H.field,borderRadius:R.full,backgroundColor:C.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:16,paddingVertical:12},actionSecondary:{backgroundColor:C.surface,borderWidth:1,borderColor:C.lineStrong},actionText:{...type.body,color:C.surface,fontWeight:'600',textAlign:'center'},actionSecondaryText:{...type.body,color:C.ink,fontWeight:'500',textAlign:'center'},dangerText:{color:C.danger},dim:{opacity:.45},
 row:{flexDirection:'row',alignItems:'center',gap:8},card:{borderWidth:1,borderColor:C.glassLine,borderRadius:R.lg,backgroundColor:C.glassStrong,padding:16,gap:8},urgent:{borderColor:C.warningLine,backgroundColor:C.warningSoft},cardTitle:{...type.subtitle,color:C.ink,fontWeight:'600'},price:{...type.title,color:C.ink,fontWeight:'600',letterSpacing:-.4},
 reason:{...type.label,color:C.success},timer:{...type.display,color:C.ink,fontWeight:'300',letterSpacing:-1},timerSmall:{...type.label,color:C.warning,fontWeight:'600'},
 check:{flexDirection:'row',alignItems:'center',gap:12,minHeight:H.touch},checkBox:{...type.title,color:C.ink},checkText:{flex:1,...type.label,color:C.ink},
 listRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:H.field},asked:{flexDirection:'row',alignItems:'center',gap:8,minHeight:H.compact},askedDot:{width:8,height:8,borderRadius:4},eventTitle:{...type.body,color:C.ink,fontWeight:'500'},rowPrice:{...type.body,color:C.ink,fontWeight:'600'},picked:{gap:8},
 error:{...type.label,color:C.danger,backgroundColor:C.dangerSoft,borderRadius:R.md,padding:12},
 stages:{flexDirection:'row',gap:4},stage:{flex:1,gap:4},stageBar:{height:4,borderRadius:R.xs,backgroundColor:C.line},stageBarOn:{backgroundColor:C.ink},stageBarNow:{backgroundColor:C.gold},stageText:{...type.caption,color:C.muted},stageTextOn:{color:C.ink,fontWeight:'600'}
});

// A row of the sheet's lists, as on the site (components/map-workspace.tsx, MapRow): a photo of the place, an icon of the
// process or the number of the stop, the name and one line of state, a chevron. Names and lines take up to two lines.
export function SheetRow({title,line,photo,icon,order,onPress,label}:{title:string;line?:string;photo?:string|null;icon?:MenuIcon;order?:number;onPress:()=>void;label?:string}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>[r.row,pressed&&{backgroundColor:C.bg}]}>
  {order?<View style={[r.thumb,r.order]}><Text style={r.orderText}>{order}</Text></View>
   :icon?<View style={[r.thumb,r.icon]}><Image source={menuIcons[icon]} style={{width:20,height:20,tintColor:C.ink}}/></View>
   :<View style={r.thumb}><Photo id={photo} fill alt={t('Фото: {title}',{title})}/></View>}
  <View style={r.text}><Text numberOfLines={2} style={r.title}>{title}</Text>{!!line&&<Text numberOfLines={2} style={r.line}>{line}</Text>}</View>
  <Image source={menuIcons.chevron} style={{width:18,height:18,tintColor:C.muted}}/>
 </Pressable>;
}
// The heading of a list in the sheet: an icon, the name and a counter, as the site's «Мои объекты · 1».
export function SheetHeading({icon,title,count}:{icon:MenuIcon;title:string;count?:string}){
 return <View accessibilityRole="header" style={r.heading}><Image source={menuIcons[icon]} style={{width:18,height:18,tintColor:C.ink}}/><Text style={[r.title,{flex:1,fontSize:T.font.label[0],lineHeight:T.font.label[1]}]}>{title}</Text>{!!count&&<Text style={r.line}>{count}</Text>}</View>;
}
const r=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingVertical:8,paddingHorizontal:4,borderRadius:T.radius.md},
 thumb:{width:T.control.field,height:T.control.field,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
 icon:{backgroundColor:C.surfaceAlt},order:{backgroundColor:C.ink},orderText:{...type.body,color:C.surface,fontWeight:'600'},
 text:{flex:1,minWidth:0,gap:2},title:{...type.body,color:C.ink,fontWeight:'600'},line:{...type.label,color:C.muted},
 heading:{flexDirection:'row',alignItems:'center',gap:8,minHeight:T.control.touch,paddingHorizontal:4},
});
