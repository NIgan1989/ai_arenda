import React,{useEffect,useRef} from 'react';
import {AccessibilityInfo,Animated,PanResponder,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import * as Haptics from 'expo-haptics';
import {C} from './styles';
import {ShareIcon} from './ChatIcons';
import {t} from '../../lib/i18n';

// A row of the list of chats that moves sideways under the finger, as in WhatsApp and Telegram (2026-11-28):
// to the right it shows «Закрепить» on the left edge, to the left «Архив» and «Удалить» on the right edge.
// One row is open at a time (`open` is the id of the open row, kept by the list). A tap on an open row closes it.
// A screen reader gets the same actions as accessibility actions of the row.
export type SwipeAction={key:string;label:string;icon:'pin'|'unpin'|'archive'|'unarchive'|'trash'|'eye'|'share'|'edit'|'check'|'chat'|'cross';tone:'ink'|'grey'|'danger'|'ok'|'brown';onPress:()=>void};
const W=80;
// bg: the colour of the row's face, the list's own (a card on the map is white, the chats are on the page's colour).
// size: the width of one button, wider for longer words («Поделиться»).
// full: a pull to the right far past the first button does that action at once, as «Принять» in the owner's feed (2026-12-09).
export function SwipeRow({id,open,onOpen,left=[],right=[],bg,size=W,full=false,children}:{id:string;open:string;onOpen:(id:string)=>void;left?:SwipeAction[];right?:SwipeAction[];bg?:string;size?:number;full?:boolean;children:React.ReactElement<any>}){
 const x=useRef(new Animated.Value(0)).current,at=useRef(0),sides=useRef({l:left.length*size,r:right.length*size});sides.current={l:left.length*size,r:right.length*size};
 // The row's own tap (its Pressable) is ignored right after a drag: on the web the click comes after the mouse is let go.
 const dragged=useRef(0),whole=useRef<(()=>void)|null>(null);whole.current=full&&left[0]?left[0].onPress:null;
 const reduce=useRef(false),openRef=useRef(onOpen);openRef.current=onOpen;
 useEffect(()=>{void AccessibilityInfo.isReduceMotionEnabled().then(v=>{reduce.current=v;});},[]);
 const snap=(to:number,notify=true)=>{
  if(at.current!==to&&to!==0)void Haptics.selectionAsync().catch(()=>undefined);
  at.current=to;if(notify)openRef.current(to===0?'':id);
  if(reduce.current){x.setValue(to);return;}
  Animated.spring(x,{toValue:to,useNativeDriver:Platform.OS!=='web',bounciness:0,speed:18}).start();
 };
 // Another row opened, or the list was scrolled: this one closes.
 useEffect(()=>{if(open!==id&&at.current!==0)snap(0,false);},[open,id]);
 const pan=useRef(PanResponder.create({
  onMoveShouldSetPanResponder:(_e,g)=>Math.abs(g.dx)>10&&Math.abs(g.dx)>Math.abs(g.dy)*1.6,
  onMoveShouldSetPanResponderCapture:(_e,g)=>Math.abs(g.dx)>14&&Math.abs(g.dx)>Math.abs(g.dy)*2,
  onPanResponderTerminationRequest:()=>false,
  onPanResponderGrant:()=>{x.stopAnimation();dragged.current=Date.now();},
  onPanResponderMove:(_e,g)=>{
   const {l,r}=sides.current,raw=at.current+g.dx;
   // Past the buttons the row moves slower, so it is felt as an edge.
   const v=raw>l?(whole.current?l+(raw-l)*.8:l+(raw-l)*.25):raw<-r?-r+(raw+r)*.25:raw;
   x.setValue(l===0&&v>0?v*.15:r===0&&v<0?v*.15:v);
  },
  onPanResponderRelease:(_e,g)=>{
   dragged.current=Date.now();const {l,r}=sides.current,end=at.current+g.dx,fast=Math.abs(g.vx)>.5;
   if(l&&whole.current&&end>l+70){const run=whole.current;void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(()=>undefined);snap(0);run();}
   else if(l&&(end>l/2||fast&&g.vx>0&&end>0))snap(l);
   else if(r&&(end<-r/2||fast&&g.vx<0&&end<0))snap(-r);
   else snap(0);
  },
  onPanResponderTerminate:()=>snap(at.current===0?0:at.current),
 })).current;
 const press=(a:SwipeAction)=>{snap(0);a.onPress();};
 // Each side is half the row wide and painted in the colour of its outer button, so a pull past the buttons shows no gap.
 const buttons=(list:SwipeAction[],side:'left'|'right')=><View style={[s.side,side==='left'?s.left:s.right,s[(side==='left'?list[0]:list[list.length-1]).tone]]}>{list.map(a=><Pressable key={a.key} accessibilityRole="button" accessibilityLabel={a.label} onPress={()=>press(a)} style={({pressed})=>[s.button,{width:size},s[a.tone],pressed&&s.pressed]}><SwipeIcon icon={a.icon}/><Text numberOfLines={1} style={s.label}>{a.label}</Text></Pressable>)}</View>;
 const actions=[...left,...right];
 return <View style={s.wrap}>
  {left.length>0&&buttons(left,'left')}{right.length>0&&buttons(right,'right')}
  <Animated.View {...pan.panHandlers} accessible={false} accessibilityActions={actions.map(a=>({name:a.key,label:a.label}))} onAccessibilityAction={e=>actions.find(a=>a.key===e.nativeEvent.actionName)?.onPress()} style={[s.front,!!bg&&{backgroundColor:bg},{transform:[{translateX:x}]}]}>
   {/* Q-637: a pull that began on the row's own button (the feed's «Принять») is a pull, not a press of that button. */}
   {React.cloneElement(children,{onPress:(...a:any[])=>{if(Date.now()-dragged.current<400)return;children.props.onPress?.(...a);},...(children.props.onMain?{onMain:(...a:any[])=>{if(Date.now()-dragged.current<400)return;children.props.onMain(...a);}}:{})})}
   {open===id&&<Pressable accessibilityRole="button" accessibilityLabel={t('Закрыть')} onPress={()=>snap(0)} style={StyleSheet.absoluteFill}/>}
  </Animated.View>
 </View>;
}
// Line icons drawn with views, like ChatIcons: the same on every phone, white on the action's colour.
function SwipeIcon({icon}:{icon:SwipeAction['icon']}){
 const c=C.onAccent,l=2;
 if(icon==='check')return <View style={s.icon}><View style={{position:'absolute',left:7,top:2,width:9,height:16,borderRightWidth:2.5,borderBottomWidth:2.5,borderColor:c,transform:[{rotate:'45deg'}]}}/></View>;
 if(icon==='cross')return <View style={s.icon}><View style={{position:'absolute',left:2,top:11,width:20,height:l,borderRadius:l,backgroundColor:c,transform:[{rotate:'45deg'}]}}/><View style={{position:'absolute',left:2,top:11,width:20,height:l,borderRadius:l,backgroundColor:c,transform:[{rotate:'-45deg'}]}}/></View>;
 if(icon==='chat')return <View style={s.icon}><View style={{position:'absolute',left:2,top:3,width:20,height:15,borderWidth:l,borderColor:c,borderRadius:4}}/><View style={{position:'absolute',left:6,top:15,width:7,height:7,borderLeftWidth:l,borderBottomWidth:l,borderColor:c,transform:[{skewY:'-40deg'}]}}/></View>;
 if(icon==='share')return <ShareIcon color={c} size={24}/>;
 // An eye: a square with two round corners turned by 45° is the almond of the lids, the pupil a dot in it.
 if(icon==='eye')return <View style={s.icon}><View style={{position:'absolute',left:4.5,top:4.5,width:15,height:15,borderWidth:l,borderColor:c,borderTopLeftRadius:16,borderBottomRightRadius:16,transform:[{rotate:'45deg'}]}}/><View style={{position:'absolute',left:8.5,top:8.5,width:7,height:7,borderRadius:4,backgroundColor:c}}/></View>;
 // A pencil laid at an angle.
 if(icon==='edit')return <View style={s.icon}><View style={{position:'absolute',left:9,top:1,width:6,height:18,borderWidth:l,borderColor:c,borderRadius:1.5,transform:[{rotate:'45deg'}]}}/><View style={{position:'absolute',left:3,top:21,width:18,height:l,borderRadius:l,backgroundColor:c}}/></View>;
 if(icon==='pin'||icon==='unpin')return <View style={s.icon}><View style={{position:'absolute',left:7,top:2,width:10,height:9,borderWidth:l,borderColor:c,borderTopLeftRadius:2,borderTopRightRadius:2}}/><View style={{position:'absolute',left:4,top:11,width:16,height:l,borderRadius:l,backgroundColor:c}}/><View style={{position:'absolute',left:11,top:12,width:l,height:9,borderRadius:l,backgroundColor:c}}/>{icon==='unpin'&&<View style={{position:'absolute',left:2,top:11,width:22,height:l,borderRadius:l,backgroundColor:c,transform:[{rotate:'-45deg'}]}}/>}</View>;
 if(icon==='archive'||icon==='unarchive')return <View style={s.icon}><View style={{position:'absolute',left:2,top:4,width:20,height:5,borderWidth:l,borderColor:c,borderRadius:2}}/><View style={{position:'absolute',left:4,top:9,width:16,height:11,borderWidth:l,borderTopWidth:0,borderColor:c,borderBottomLeftRadius:2,borderBottomRightRadius:2}}/><View style={{position:'absolute',left:9,top:12,width:6,height:l,borderRadius:l,backgroundColor:c}}/></View>;
 return <View style={s.icon}><View style={{position:'absolute',left:3,top:5,width:18,height:l,borderRadius:l,backgroundColor:c}}/><View style={{position:'absolute',left:9,top:2,width:6,height:4,borderWidth:l,borderBottomWidth:0,borderColor:c,borderTopLeftRadius:1.5,borderTopRightRadius:1.5}}/><View style={{position:'absolute',left:5,top:7,width:14,height:14,borderWidth:l,borderTopWidth:0,borderColor:c,borderBottomLeftRadius:4,borderBottomRightRadius:4}}/></View>;
}
// A small pin beside the time of a pinned chat, as in a messenger.
export function PinnedMark({color=C.muted}:{color?:string}){
 return <View accessibilityLabel="📌" style={{width:14,height:16}}><View style={{position:'absolute',left:4,top:1,width:6,height:6,borderWidth:1.5,borderColor:color,borderTopLeftRadius:1,borderTopRightRadius:1}}/><View style={{position:'absolute',left:2,top:7,width:10,height:1.5,backgroundColor:color}}/><View style={{position:'absolute',left:6.25,top:8,width:1.5,height:6,backgroundColor:color}}/></View>;
}
const s=StyleSheet.create({
 wrap:{position:'relative',overflow:'hidden',backgroundColor:C.surface},
 front:{backgroundColor:C.bg},
 side:{position:'absolute',top:0,bottom:0,width:'50%',flexDirection:'row'},left:{left:0,justifyContent:'flex-start'},right:{right:0,justifyContent:'flex-end'},
 button:{width:W,alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:4},
 ink:{backgroundColor:C.ink},grey:{backgroundColor:C.muted},danger:{backgroundColor:C.danger},ok:{backgroundColor:C.success},brown:{backgroundColor:C.accent},pressed:{opacity:.8},
 label:{fontSize:12,lineHeight:16,fontWeight:'600',color:C.onAccent},
 icon:{width:24,height:24},
});
