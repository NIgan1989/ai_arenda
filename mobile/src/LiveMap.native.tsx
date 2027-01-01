import {lang,t as tr} from '../../lib/i18n';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,Image,Pressable,StyleSheet,Text,View,type LayoutChangeEvent,type NativeSyntheticEvent} from 'react-native';
import {Camera,GeoJSONSource,Layer,Map as GlMap,Marker,type CameraRef,type ViewStateChangeEvent} from '@maplibre/maplibre-react-native';
import {MAX_ZOOM,MIN_ZOOM,fitView,groupWithStops,pinBoxWidth,planGroup,roundLabels,project,validPoint,type MapPoint,SIDE_GAP} from './map-math';
import {appearDelay,lineOrigin,type MapLine} from './map-motion';
import {restoreStep} from './map-memory';
import {localizeStyle} from './map-style';
import {BEAM,Cluster,Dot,HouseList,LIST_UP_TO,CrossHead,FRESH,HEAT,LEAVE,Leaving,LocateIcon,MeDot,Origin,Pin,Radar,Spark,controlsHeight,SIDE_HEIGHT,m,toneOrder} from './MapPins';
import {accuracyRadius} from './here-rules';
import type {HeatPoint,MapPin,MapProps} from './TileMap';

// The home map on a phone: MapLibre with the same OpenFreeMap style as the site, so both look alike and the vector map
// can tilt, fly and draw layers (heat, routes) in the next stages of the live map. The pins are the same React views as
// in the web preview (MapPins.tsx) and keep all their events; MapLibre only carries them with the map.
export type {HeatPoint,MapLine,MapPin,MapProps};
const STYLE='https://tiles.openfreemap.org/styles/positron';
// The style is read once and its labels put into the language of the app (map-style.ts); while it is being read the map
// waits a moment, and a style that does not come in time is used as it is.
const styles=new Map<string,object>();
let reading:Promise<object|null>|null=null;
// A failed read is tried again on the next map, not kept.
const readStyle=()=>reading||(reading=fetch(STYLE).then(r=>r.ok?r.json():null).catch(()=>null).then(raw=>{if(!raw)reading=null;return raw;}));
function useStyle():string|object|null{
 const want=lang(),[style,setStyle]=useState<string|object|null>(()=>styles.get(want)||null);
 useEffect(()=>{
  if(styles.has(want)){setStyle(styles.get(want)!);return;}
  let on=true;const late=setTimeout(()=>{if(on)setStyle(s=>s||STYLE);},2500);
  void readStyle().then(raw=>{if(!raw)return;const done=localizeStyle(raw as {layers?:unknown[]},want);styles.set(want,done);if(on)setStyle(s=>s===STYLE?s:done);});
  return()=>{on=false;clearTimeout(late);};
 },[want]);
 return style;
}
// MapLibre counts zoom for 512px tiles, map-math for 256px ones: the same picture is one level lower here.
const toGl=(zoom:number)=>zoom-1,fromGl=(zoom:number)=>zoom+1;
const plusIcon=require('../assets/ui/plus.png'),minusIcon=require('../assets/ui/minus.png');
const fallback:MapPoint=[76.95,52.287];

export function LiveMap({center,pins,selected,focus='',lines=[],heat=[],sparks=[],onSelect,onAct,visit=false,bottomInset=0,topInset=0,focusKey='',picking=false,scanning=false,onCenter,restore,onView,me=null,locating=false,onLocate,meFly=0,onLongPress,side,areaLabel}:MapProps){
 const camera=useRef<CameraRef>(null),mapStyle=useStyle();
 const [size,setSize]=useState({w:0,h:0}),[still,setStill]=useState(false),[failed,setFailed]=useState(false);
 // The view as the map last reported it, in map-math zoom; pins are grouped by it.
 const [view,setView]=useState<{center:MapPoint;zoom:number}>(restore?.view||{center:validPoint(center)||fallback,zoom:12});
 const live=useRef({view,size,still});live.current={view,size,still};
 const loop=useRef(new Animated.Value(0)).current,report=useRef(onCenter),reportView=useRef(onView);report.current=onCenter;reportView.current=onView;
 const usableHeight=Math.max(120,size.h-bottomInset-topInset),originY=topInset+usableHeight/2;
 const padding={top:topInset,bottom:bottomInset,left:0,right:0};
 useEffect(()=>{let on=true;AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(on)setStill(v);}).catch(()=>{});const sub=AccessibilityInfo.addEventListener?.('reduceMotionChanged',v=>setStill(v));return()=>{on=false;sub?.remove();};},[]);
 const breathing=pins.some(p=>p.tone==='pending'||p.tone==='active');
 useEffect(()=>{if(still||!breathing){loop.setValue(0);return;}const l=Animated.loop(Animated.timing(loop,{toValue:1,duration:1600,useNativeDriver:true}));l.start();return()=>l.stop();},[still,breathing,loop]);

 // ---------- The camera: every move the person did not make flies along an arc ----------
 // Longer trips last longer, from 400 to 1400 ms, as on the site; with «reduce motion» the map jumps.
 const flyTo=(to:{center:MapPoint;zoom:number},instant=false)=>{
  const {view:v,still:calm}=live.current,z=fromGl(toGl(v.zoom)),a=project(v.center,z),b=project(to.center,z);
  const far=Math.hypot(b.x-a.x,b.y-a.y),duration=instant||calm?0:Math.round(Math.min(1400,400+far*.9+Math.abs(to.zoom-v.zoom)*120));
  camera.current?.flyTo({center:to.center,zoom:toGl(to.zoom),padding,duration,easing:duration?'fly':undefined});
 };
 // Reframe only when the caller announces a new set of results, never on background refreshes.
 const fitted=useRef(''),fittedHeight=useRef(0),moved=useRef(false),first=useRef(true),restoring=useRef(restore||null);
 // The person moved the map by hand (a drag, the zoom buttons, «Где я»): a pill takes them back to the searched area.
 const [strayed,setStrayed]=useState(false);
 const fit=()=>{
  setStrayed(false);
  const points=pins.map(p=>p.point).filter(p=>validPoint(p)),next=points.length?fitView(points,size.w-SIDE_GAP,usableHeight-96,15):null;
  moved.current=false;fittedHeight.current=usableHeight;
  flyTo(next||{center:validPoint(center)||fallback,zoom:12},first.current);first.current=false;
 };
 useEffect(()=>{
  if(!size.w||!mapStyle||fitted.current===focusKey+':'+size.w)return;
  // Back from another page: the view the person left, as long as the same pins are on the map.
  const back=restoring.current,step=restoreStep(back,focusKey,pins.length);
  if(back&&step!=='fit'){flyTo(back.view,true);first.current=false;moved.current=true;fittedHeight.current=usableHeight;if(step==='show'){restoring.current=null;fitted.current=focusKey+':'+size.w;}return;}
  restoring.current=null;fitted.current=focusKey+':'+size.w;fit();
 },[focusKey,size.w,!!mapStyle]);
 // The sheet grew or shrank: frame the same pins in what is still visible, unless the person moved the map.
 useEffect(()=>{if(!size.w||!fitted.current||moved.current||picking)return;if(Math.abs(usableHeight-fittedHeight.current)>=48)fit();},[usableHeight]);
 // A card of the carousel came into view: the map flies to its pin, at no less than a street's zoom.
 // The camera keeps the padding it flew with, so when what covers the map changes its height (the card of a deal is
 // measured, or grows), the pin in focus is brought back into the part that is seen.
 // visit: the card of a deal is open over the map. The view of before is kept; when the card closes the map flies back to it.
 const visited=useRef<{view:{center:MapPoint;zoom:number};moved:boolean}|null>(null);
 useEffect(()=>{if(visit){visited.current={view:live.current.view,moved:moved.current};return;}const back=visited.current;visited.current=null;if(back&&size.w){flyTo(back.view);moved.current=back.moved;}},[visit]);
 useEffect(()=>{const pin=focus&&pins.find(p=>p.key===focus),point=pin&&validPoint(pin.point);if(!point||!size.w)return;moved.current=true;flyTo({center:point,zoom:Math.max(live.current.view.zoom,13)});},[focus,focus?bottomInset:0]);
 useEffect(()=>{const point=me&&validPoint(me.point);if(!meFly||!point||!size.w)return;moved.current=true;setStrayed(true);flyTo({center:point,zoom:Math.max(live.current.view.zoom,15)});},[meFly]);
 const zoomBy=(delta:number)=>{moved.current=true;setStrayed(true);flyTo({center:view.center,zoom:Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,view.zoom+delta))});};

 // ---------- Picking a point: the marker lifts while the map moves under it and lands with a ring ----------
 const lift=useRef(new Animated.Value(0)).current,land=useRef(new Animated.Value(1)).current;
 const raise=(up:boolean)=>{if(!picking||still)return;Animated.spring(lift,{toValue:up?1:0,friction:5,tension:120,useNativeDriver:true}).start();if(!up){land.setValue(0);Animated.timing(land,{toValue:1,duration:600,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();}};
 const willChange=(e:NativeSyntheticEvent<ViewStateChangeEvent>)=>{if(e.nativeEvent.userInteraction){moved.current=true;setStrayed(true);raise(true);}};
 const didChange=(e:NativeSyntheticEvent<ViewStateChangeEvent>)=>{
  const c=validPoint(e.nativeEvent.center as MapPoint);if(!c)return;
  const next={center:c,zoom:fromGl(e.nativeEvent.zoom)};setView(next);report.current?.(c);reportView.current?.(next);if(e.nativeEvent.userInteraction)raise(false);
 };

 // ---------- Arrivals and departures of pins ----------
 const born=useRef(new Map<string,number>()),known=useRef(new Map<string,MapPin>()),[leaving,setLeaving]=useState<(MapPin&{gone:number})[]>([]),calm=useRef(!!restore);
 const arrived=useMemo(()=>{
  const now=Date.now(),next=new Map(pins.map(p=>[p.key,p])),gone:MapPin[]=[];
  // On a return to the map its pins are simply there: they dropped in on the first visit.
  for(const p of pins)if(!known.current.has(p.key)&&!calm.current)born.current.set(p.key,now);
  if(pins.length)calm.current=false;
  for(const [key,p] of known.current)if(!next.has(key)){gone.push(p);born.current.delete(key);}
  known.current=next;return gone;
 },[pins]);
 const timers=useRef(new Set<ReturnType<typeof setTimeout>>());
 useEffect(()=>()=>{timers.current.forEach(clearTimeout);timers.current.clear();},[]);
 useEffect(()=>{
  setLeaving(l=>l.filter(p=>!pins.some(n=>n.key===p.key)));
  if(still||!arrived.length)return;const gone=Date.now(),batch=arrived.map(p=>({...p,gone}));
  setLeaving(l=>[...l.filter(p=>!arrived.some(a=>a.key===p.key)),...batch]);
  const timer=setTimeout(()=>{timers.current.delete(timer);setLeaving(l=>l.filter(p=>!batch.includes(p)));},LEAVE+40);timers.current.add(timer);
 },[arrived]);

 // Pins whose boxes would meet at this zoom are drawn as one with "+N"; a tap on it flies in until they part.
 const c=project(view.center,view.zoom),at=(point:MapPoint)=>{const p=project(point,view.zoom);return {x:p.x-c.x,y:p.y-c.y};};
 const placed=pins.flatMap(pin=>validPoint(pin.point)?[{pin,...at(pin.point)}]:[]);
 const byKey=new Map(placed.map(p=>[p.pin.key,p]));
 // «К области поиска» only when none of the found places is in the part of the map that is seen (2026-11-29: it hung
 // over the list while the prices were in view). Counted in the smaller of the two frames the center may stand in.
 const half=usableHeight/2,inView=placed.some(({x,y})=>Math.abs(x)<size.w/2-24&&y>Math.max(-half,topInset-size.h/2)+16&&y<Math.min(half,size.h/2-bottomInset)-16);
 // The stops of a cleaner's route never fold into other pins; stops that meet each other fold into the first of them with «+N»,
 // and a tap opens them as for any group (at the closest zoom each tap shows the next stop).
 const box=(selectedRank:(pin:MapPin)=>number)=>({pin,x,y}:{pin:MapPin;x:number;y:number})=>({key:pin.key,x,y,width:pin.round?60:pinBoxWidth(pin.label,pin.order),height:pin.round?60:pin.act?110:32,rank:pin.key===selected||pin.key===focus?-1:pin.act?-.5:selectedRank(pin)});
 const important=(pin:MapPin)=>pin.key===selected||pin.key===focus||!!pin.act||['pending','alert','offer','booked','active'].includes(pin.tone||'home');
 const shown=groupWithStops(placed.filter(p=>!p.pin.order).map(box(pin=>toneOrder[pin.tone||'home']*1e9+(pin.best?0:Math.max(0,Math.min(pin.rank??0,1e9-1))))),placed.filter(p=>!!p.pin.order).map(box(pin=>pin.order!)),key=>{const p=byKey.get(key)?.pin;return !!p&&(!!p.best||important(p));}).map(g=>({...byKey.get(g.key)!,members:g.members}));
 // How each group is drawn (map-math.ts planGroup): a pin with dots, a round mark with the count, or «N в доме».
 // A route's stops keep their «+N»: their order matters more than their places.
 const plans=shown.map(g=>({...g,plan:g.pin.order?{kind:'pin' as const,key:g.pin.key,dots:[] as string[]}:planGroup(g.members.map(key=>{const p=byKey.get(key)!.pin;return {key,point:p.point,important:important(p)};}),focus||selected||'')}));
 const bare=roundLabels(plans.filter(g=>g.plan.kind==='pin'&&!!g.pin.round));
 const [house,setHouse]=useState<string[]|null>(null),[near,setNear]=useState(false),houseAt=house?byKey.get(house[0]):undefined;
 const openGroup=(keys:string[])=>{
  if(view.zoom>=MAX_ZOOM){onSelect?.(keys[(keys.indexOf(selected||'')+1)%keys.length]);return;}
  const next=fitView(keys.map(key=>byKey.get(key)!.pin.point),size.w-SIDE_GAP,usableHeight-96,MAX_ZOOM);
  moved.current=true;flyTo({center:next?.center||view.center,zoom:Math.min(MAX_ZOOM,Math.max(view.zoom+1,Math.min(next?.zoom??view.zoom+1,view.zoom+2)))});
 };
 // ---------- Beams: new ones are drawn out from the guest's point, as on the web preview ----------
 const drawn=useBeams(lines,still);
 const heatData=useMemo(()=>({type:'FeatureCollection' as const,features:heat.filter(c=>validPoint(c.point)).map((c,i)=>({type:'Feature' as const,id:i,properties:{w:Math.max(0,Math.min(1,c.weight))},geometry:{type:'Point' as const,coordinates:c.point}}))}),[heat]);
 const layout=(e:LayoutChangeEvent)=>{const {width,height}=e.nativeEvent.layout;if(Math.round(width)!==size.w||Math.round(height)!==size.h)setSize({w:Math.round(width),h:Math.round(height)});};
 const now=Date.now(),start=restore?.view.center||validPoint(center)||fallback;
 return <View style={m.host} onLayout={layout} accessibilityLabel={tr('Карта. Меток: {length}',{length:placed.length})}>{!!mapStyle&&<GlMap style={StyleSheet.absoluteFill} mapStyle={mapStyle as string} logo={false} compass={false} touchRotate={false} touchPitch={false} attribution attributionPosition={{bottom:bottomInset+6,left:8}}
   onRegionWillChange={willChange} onRegionDidChange={didChange} onLongPress={onLongPress?e=>{const p=validPoint(e.nativeEvent.lngLat as MapPoint);if(p)onLongPress(p);}:undefined} onDidFailLoadingMap={()=>setFailed(true)} onDidFinishLoadingMap={()=>setFailed(false)}><Camera ref={camera} initialViewState={{center:start,zoom:toGl(restore?.view.zoom??12)}} minZoom={toGl(MIN_ZOOM)} maxZoom={toGl(MAX_ZOOM)}/><GeoJSONSource id="heat" data={heatData}><Layer id="heat" type="heatmap" paint={{'heatmap-weight':['get','w'],'heatmap-intensity':1,'heatmap-opacity':.7,'heatmap-radius':['interpolate',['linear'],['zoom'],9,24,12,48,15,90],'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,HEAT[0],.3,HEAT[1],.65,HEAT[2],1,HEAT[3]]}}/></GeoJSONSource>{!still&&sparks.filter(p=>validPoint(p)).map((p,i)=><Marker key={'spark:'+i} id={'spark:'+i} lngLat={p} anchor="center"><Spark delay={i*500}/></Marker>)}<GeoJSONSource id="beams" data={drawn}><Layer id="beams-ask" type="line" filter={['==',['get','tone'],'ask']} layout={{'line-cap':'round'}} paint={{'line-color':BEAM.ask,'line-width':2,'line-dasharray':[2,2]}}/><Layer id="beams-answer" type="line" filter={['==',['get','tone'],'answer']} layout={{'line-cap':'round'}} paint={{'line-color':BEAM.answer,'line-width':2.5}}/><Layer id="beams-nav-casing" type="line" filter={['==',['get','tone'],'nav']} layout={{'line-cap':'round','line-join':'round'}} paint={{'line-color':BEAM.casing,'line-width':9}}/><Layer id="beams-nav" type="line" filter={['==',['get','tone'],'nav']} layout={{'line-cap':'round','line-join':'round'}} paint={{'line-color':BEAM.nav,'line-width':6}}/><Layer id="beams-route" type="line" filter={['==',['get','tone'],'route']} layout={{'line-cap':'round','line-join':'round'}} paint={{'line-color':BEAM.route,'line-width':4,'line-opacity':.7}}/></GeoJSONSource>{!!me&&!!validPoint(me.point)&&<Marker id="me" lngLat={me.point} anchor="center"><MeDot radius={accuracyRadius(me.accuracy,me.point[1],view.zoom)} rough={me.rough} still={still}/></Marker>}{(origin=>origin?<Marker id="beam-origin" lngLat={origin} anchor="center"><Origin/></Marker>:null)(lineOrigin(lines))}{!still&&leaving.filter(p=>validPoint(p.point)).map(p=><Marker key={'gone:'+p.key+':'+p.gone} id={'gone:'+p.key+':'+p.gone} lngLat={p.point} anchor="center"><Leaving pin={p}/></Marker>)}{plans.flatMap(({pin,x,y,members,plan})=>{if(plan.kind==='cluster')return [<Marker key={'cluster:'+pin.key} id={'cluster:'+pin.key} lngLat={pin.point} anchor="center"><Cluster pins={members.map(k=>byKey.get(k)!.pin)} house={plan.house} onPress={()=>{if(plan.house||members.length<=LIST_UP_TO){setNear(!plan.house);setHouse(members);}else openGroup(members);}}/></Marker>];const more=pin.order?members.length-1:0,b=born.current.get(pin.key)||0;const dots=plan.dots.map(k=>{const d=byKey.get(k)!;return <Marker key={'dot:'+k} id={'dot:'+k} lngLat={d.pin.point} anchor="center"><Dot pin={d.pin} onPress={onSelect?()=>onSelect(k):undefined}/></Marker>;});
    return [...dots,<Marker key={pin.key} id={pin.key} lngLat={pin.point} anchor="center"><Pin pin={pin} bare={bare.has(pin.key)} more={more} active={pin.key===selected||pin.key===focus} still={still} picking={picking} loop={loop}
      born={now-b<FRESH?b:0} delay={appearDelay(x,y,0,0)} onPress={onSelect?()=>more?openGroup(members):onSelect(pin.key):undefined} onAct={onAct&&pin.act?()=>onAct(pin.act!):undefined}/></Marker>];})}</GlMap>}{scanning&&!still&&size.w>0&&<View pointerEvents="none" style={StyleSheet.absoluteFill}><Radar x={size.w/2} y={originY}/></View>}{!!house&&!!houseAt&&<View pointerEvents="box-none" style={[m.houseDock,{bottom:bottomInset+12}]}><HouseList house={!near} pins={house.map(k=>byKey.get(k)!.pin)} onPick={k=>{setHouse(null);onSelect?.(k);}} onClose={()=>setHouse(null)}/></View>}{picking&&<View pointerEvents="none" style={[m.cross,{left:size.w/2-28,top:originY-28}]}><Animated.View style={[m.landing,{opacity:land.interpolate({inputRange:[0,1],outputRange:[.6,0]}),transform:[{scale:land.interpolate({inputRange:[0,1],outputRange:[.2,1.4]})}]}]}/><Animated.View style={[m.crossShadow,{opacity:lift.interpolate({inputRange:[0,1],outputRange:[.25,.12]}),transform:[{scale:lift.interpolate({inputRange:[0,1],outputRange:[1,.6]})}]}]}/><Animated.View style={{alignItems:'center',position:'absolute',bottom:28,transform:[{translateY:lift.interpolate({inputRange:[0,1],outputRange:[0,-14]})}]}}><CrossHead/><View style={m.crossStem}/></Animated.View></View>}<View style={[m.controls,{top:Math.max(topInset+12,Math.round(originY-(controlsHeight+(side?SIDE_HEIGHT:0))/2))}]}>{!!side&&<View style={m.sidePill}>{side}</View>}<Pressable accessibilityRole="button" accessibilityLabel={tr('Приблизить')} disabled={view.zoom>=MAX_ZOOM} onPress={()=>zoomBy(1)} style={m.control}><Image source={plusIcon} style={m.controlIcon} accessibilityIgnoresInvertColors/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={tr('Отдалить')} disabled={view.zoom<=MIN_ZOOM} onPress={()=>zoomBy(-1)} style={m.control}><Image source={minusIcon} style={m.controlIcon} accessibilityIgnoresInvertColors/></Pressable>{!!onLocate&&<Pressable accessibilityRole="button" accessibilityLabel={locating?tr('Ищем вас на карте'):tr('Где я')} accessibilityState={{busy:locating}} onPress={onLocate} style={m.control}><LocateIcon known={!!me} busy={locating} still={still}/></Pressable>}</View>{!!areaLabel&&strayed&&!inView&&!picking&&!visit&&pins.length>0&&<View pointerEvents="box-none" style={[m.area,{bottom:bottomInset+12}]}><Pressable accessibilityRole="button" onPress={fit} style={({pressed})=>[m.areaButton,pressed&&{opacity:.7}]}><Text style={m.areaText}>{areaLabel}</Text></Pressable></View>}{failed&&<Text accessibilityLiveRegion="polite" style={[m.credit,{bottom:bottomInset+30}]}>{tr('Карта временно не загружается. Список и действия работают.')}</Text>}</View>;
}

// The lines as GeoJSON. A line that was not there before grows from its start to its end in 700 ms; the rest stay whole.
function useBeams(lines:MapLine[],still:boolean){
 const seen=useRef(new Set<string>()),[t,setT]=useState(1),[fresh,setFresh]=useState<Set<string>>(new Set());
 const keys=lines.map(l=>l.key).join('|');
 useEffect(()=>{
  const added=new Set(lines.filter(l=>!seen.current.has(l.key)).map(l=>l.key));seen.current=new Set(lines.map(l=>l.key));
  if(still||!added.size){setFresh(new Set());setT(1);return;}
  setFresh(added);setT(0);const start=Date.now();let frame=0;
  const step=()=>{const u=Math.min(1,(Date.now()-start)/700);setT(1-Math.pow(1-u,3));if(u<1)frame=requestAnimationFrame(step);};
  frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(frame);
 },[keys,still]);
 return useMemo(()=>({type:'FeatureCollection' as const,features:lines.map(l=>{const k=!seen.current.has(l.key)?0:fresh.has(l.key)?t:1,end:MapPoint=[l.from[0]+(l.to[0]-l.from[0])*k,l.from[1]+(l.to[1]-l.from[1])*k];
  return {type:'Feature' as const,id:l.key,properties:{tone:l.tone},geometry:{type:'LineString' as const,coordinates:l.path&&l.path.length>1?l.path:[l.from,end]}};})}),[lines,fresh,t]);
}
