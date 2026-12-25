import {t} from '../../../lib/i18n';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,TextInput,ScrollView,StyleSheet,Image} from 'react-native';
import {request} from '../api';
import {a,RowIcon,Count,type MenuIcon} from '../AccountRows';
import {SheetModal,SheetButton} from '../ChoiceSheet';
import {s,C,type} from '../styles';
import {T} from '../tokens';
import {date as when} from '../model';

// The pieces every page of «Управление сервисом» is made of (board mobbin/admin, 2026-11-26): one line per thing,
// tabs with a count instead of tiles, one big number on a money page, the main step swiped at the bottom.
export type Row=Record<string,any>;
export {when};
export const money=(n:number)=>(n<0?'−':'')+new Intl.NumberFormat('ru-RU').format(Math.abs(Math.round(n||0))).replace(/\s/g,' ')+' ₸';
export const day=(at:number)=>at?new Date(at*1000).toLocaleDateString('ru-RU',{timeZone:'Asia/Almaty',day:'numeric',month:'long'}):'—';
export const span=(sec:number)=>{const m=Math.max(1,Math.round(Math.abs(sec)/60));return m<60?m+' мин':m<1440?Math.round(m/60)+' ч':Math.round(m/1440)+' дн';};
export const percent=(bp:number)=>String((bp||0)/100).replace('.',',')+'%';
export const monthName=(m:string,long=true)=>{const [y,mm]=String(m).split('-').map(Number);if(!y||!mm)return m;return new Date(Date.UTC(y,mm-1,15)).toLocaleDateString('ru-RU',long?{month:'long',year:'numeric',timeZone:'UTC'}:{month:'long',timeZone:'UTC'}).replace(/^./,c=>c.toUpperCase()).replace(' г.','');};
// The month inside a phrase, «за декабрь 2026» (Q-109, 2026-12-09); monthName is a title.
export const monthIn=(m:string)=>{const v=monthName(m);return v===m?m:v.charAt(0).toLowerCase()+v.slice(1);};
export const roleName:Row={guest:'Гость',owner:'Владелец',cleaner:'Исполнитель'};
export const upper=(v:string)=>String(v||'').replace(/^./,c=>c.toUpperCase());
export const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);

/** GET /api/admin/<path> for a page, and POST for its steps: a step reloads the page and says what the server answered. */
export function useAdmin(path:string|null){
 const [data,setData]=useState<Row|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState(''),seq=useRef(0);
 // A failed load of another query (a new search, a tab) drops the old list: it used to stay on screen as if it were the
 // answer (queue Q-251). A failed reload of the same query keeps what is shown.
 const shown=useRef<string|null>(null);
 const load=useCallback(async()=>{if(!path)return;const n=++seq.current;setError('');try{const v=await request('/api/admin/'+path);if(n===seq.current){shown.current=path;setData(v);}}catch(e){if(n===seq.current){if(shown.current!==path)setData(null);setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}}},[path]);
 useEffect(()=>{void load();},[load]);
 async function save(route:string,body:Row,reload=true):Promise<Row|undefined>{
  if(busy)return;setBusy(true);setError('');setNote('');
  try{const r=await request('/api/admin/'+route,body);setNote(r?.message||'');if(reload)await load();return r||{};}
  catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));return undefined;}finally{setBusy(false);}
 }
 return {data,error,busy,note,load,save,setNote};
}

/** What the server said after a step, or why it refused. */
export function Said({error,note}:{error?:string;note?:string}){
 return <>{!!error&&<Text accessibilityRole="alert" style={[s.error,k.said]}>{error}</Text>}{!!note&&!error&&<Text accessibilityLiveRegion="polite" style={[a.saved,k.said]}>{note}</Text>}</>;
}
export function Loading({error}:{error?:string}){return error?<Text accessibilityRole="alert" style={[s.error,k.said]}>{error}</Text>:<Text style={[s.meta,k.said]}>{t('Загружаем…')}</Text>;}

/** Tabs with a count, as «Ждут вас 3 · Ведёт ИИ 4 · Решены» (Spotify for Creators, ClickUp). */
export function Tabs<V extends string>({items,value,onChange}:{items:[V,string,number?][];value:V;onChange:(v:V)=>void}){
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={k.tabs} contentContainerStyle={k.tabsIn}>
  {items.map(([id,label,count])=>{const on=id===value;return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>onChange(id)} style={[k.tab,on&&k.tabOn]}><Text style={[k.tabText,on&&k.tabTextOn]}>{label}{count!==undefined?' '+count:''}</Text></Pressable>;})}
 </ScrollView>;
}

/** One line: what, under it who and when, the value on the right; a red dot is urgent or late, a grey one is «not connected». */
// D-047/D-048: the cover of a place in a waiting line (48×48), loaded from the admin's photo route; a soft tile meanwhile.
export function Thumb({propertyId,photoId}:{propertyId:string;photoId?:string}){
 const [uri,setUri]=useState('');
 useEffect(()=>{if(!photoId)return;let live=true;request('/api/admin/property/photo?'+new URLSearchParams({propertyId,id:photoId}).toString()).then(r=>{if(live)setUri(String(r?.data||''));},()=>undefined);return()=>{live=false;};},[propertyId,photoId]);
 return uri?<Image source={{uri}} style={k.thumb} resizeMode="cover" alt={t('Фото объекта')}/>:<View style={k.thumb}/>;
}
/** «ждёт 12 мин» — how long a thing has waited for the administrator. */
export const waited=(at:number,now=Date.now()/1000)=>at?t('ждёт {v}',{v:span(now-at)}):'';
// thumb: a cover instead of the icon; cta: a dark «Открыть» on the right instead of the value and the chevron (D-047);
// note2: a second note line in amber («ждёт 12 мин · ИИ ещё не смотрел», D-048).
export function Line({title,note,note2,value,dot,icon,onPress,label,count,badge,status,thumb,cta,side}:{title:string;note?:string;note2?:string;value?:string|number|null;dot?:'red'|'ink'|'grey';icon?:MenuIcon;onPress?:()=>void;label?:string;count?:number;badge?:string;status?:{text:string;tone?:'red'|'amber'|'green'|'grey'};thumb?:{propertyId:string;photoId?:string};cta?:string;side?:{text:string;tone?:'amber'|'green'|'grey';sub?:string}}){
 const shown=!cta&&!side&&value!==undefined&&value!==null&&value!=='';
 const body=<>{thumb?<Thumb {...thumb}/>:badge?<View style={k.badge}><Text style={k.badgeText}>{badge}</Text></View>:<RowIcon icon={icon}/>}{!!dot&&<View style={[k.dot,dot==='red'&&{backgroundColor:C.danger},dot==='grey'&&{backgroundColor:C.lineStrong}]}/>}<View style={shown||cta||side?{flex:1,minWidth:0}:a.wide}><Text style={a.title} numberOfLines={cta?1:undefined}>{title}</Text>{!!note&&<Text style={a.note} numberOfLines={cta?1:undefined}>{note}</Text>}{!!note2&&<Text style={[a.note,{color:C.warning}]}>{note2}</Text>}{!!status&&<View style={k.status}><View style={[k.statusDot,{backgroundColor:status.tone==='red'?C.danger:status.tone==='amber'?C.warning:status.tone==='green'?C.success:C.lineStrong}]}/><Text style={a.note}>{status.text}</Text></View>}</View>{shown&&<Text numberOfLines={1} style={[k.value,dot==='red'&&{color:C.danger}]}>{value}</Text>}{!!side&&<View style={k.side}><Text numberOfLines={1} style={[k.sideText,side.tone==='green'&&{color:C.success},side.tone==='amber'&&{color:C.warning}]}>{side.text}</Text>{!!side.sub&&<Text numberOfLines={1} style={a.note}>{side.sub}</Text>}</View>}<Count n={Number(count)||0}/>{cta?<View style={k.cta}><Text style={k.ctaText}>{cta}</Text></View>:!!onPress&&<Text style={a.chevron}>›</Text>}</>;
 return onPress?<Pressable accessibilityRole="button" accessibilityLabel={label||[title,note,note2,status?.text,side?.text,side?.sub,value,count?t('ждут: {n}',{n:count}):''].filter(v=>v!==undefined&&v!==null&&v!=='').join('. ')} onPress={onPress} style={({pressed})=>[a.row,pressed&&a.pressed]}>{body}</Pressable>:<View accessible accessibilityLabel={label||[title,note,note2,status?.text,side?.text,side?.sub,value,count?t('ждут: {n}',{n:count}):''].filter(v=>v!==undefined&&v!==null&&v!=='').join('. ')} style={a.row}>{body}</View>;
}
/** A report line: a total in bold, a part indented under it. */
export function Sum({title,value,part=false,hint}:{title:string;value:number;part?:boolean;hint?:string}){
 return <View accessible accessibilityLabel={title+': '+money(value)} style={[k.sum,part&&k.sumPart]}><View style={{flex:1,minWidth:0}}><Text style={[k.sumText,part&&k.sumPartText]}>{title}</Text>{!!hint&&<Text style={a.note}>{hint}</Text>}</View><Text style={[k.sumText,part&&k.sumPartText,value<0&&{color:C.danger}]}>{money(value)}</Text></View>;
}
export function Big({label,value,note,red=false}:{label:string;value:string;note?:string;red?:boolean}){
 return <View accessible accessibilityLabel={label+': '+value+(note?'. '+note:'')} style={k.big}><Text style={a.note}>{label}</Text><Text style={[k.bigValue,red&&{color:C.danger}]}>{value}</Text>{!!note&&<Text style={a.note}>{note}</Text>}</View>;
}
/** The one line at the top of the home and of «Состояние сервиса» (Xbox status). */
// action (D-047): «Нужно проверить» is a line with its own «Проверить», not a red plate without a step.
export function State({ok,title,note,action}:{ok:boolean;title:string;note?:string;action?:{title:string;onPress:()=>void}}){
 if(action)return <View style={k.state}><View style={[k.dot,!ok&&{backgroundColor:C.danger}]}/><View accessible accessibilityLabel={title+(note?'. '+note:'')} style={{flex:1,minWidth:0}}><Text style={a.title} numberOfLines={2}>{title}</Text>{!!note&&<Text style={a.note}>{note}</Text>}</View>
  <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={6} style={({pressed})=>[k.outline,pressed&&{opacity:.6}]}><Text style={k.outlineText}>{action.title}</Text></Pressable></View>;
 return <View accessible accessibilityLabel={title+(note?'. '+note:'')} style={k.state}><View style={[k.dot,!ok&&{backgroundColor:C.danger}]}/><Text style={[a.title,{flex:1}]}>{title}</Text>{!!note&&<Text style={a.note}>{note}</Text>}</View>;
}
/** D-047: the numbers of the day in one frame of cells («Новые люди 0 сегодня · Заявки 19 · Уборки 4 без исполнителя»). */
// Q-788: a number with onPress opens its list (the cell is a button).
export function Stats({items}:{items:{label:string;value:number;note:string;warn?:boolean;onPress?:()=>void}[]}){
 return <View style={k.stats}>{items.map((x,i)=><Pressable key={x.label} disabled={!x.onPress} accessibilityRole={x.onPress?'button':undefined} accessible accessibilityLabel={x.label+': '+x.value+', '+x.note} onPress={x.onPress} style={({pressed})=>[k.stat,i>0&&k.statLine,pressed&&{opacity:.6}]}>
  <Text style={a.note} numberOfLines={1}>{x.label}</Text><Text style={[k.statValue,x.warn&&x.value>0&&{color:C.warning}]}>{x.value}</Text><Text style={a.note} numberOfLines={2}>{x.note}</Text></Pressable>)}</View>;
}
export function Quote({text}:{text:string}){return <Text style={k.quote}>{text}</Text>;}
// `wait`: nothing checked yet (Q-078): a neutral mark, never a green tick that reads as a passed check.
export function Check({ok,text,wait=false}:{ok:boolean;text:string;wait?:boolean}){return <View accessible accessibilityLabel={(wait?t('Ожидает: '):ok?t('Пройдено: '):t('Не пройдено: '))+text} style={k.check}><Text style={[k.checkMark,wait?{color:C.muted,borderColor:C.muted}:!ok&&{color:C.danger,borderColor:C.danger}]}>{wait?'…':ok?'✓':'!'}</Text><Text style={[k.checkText,!ok&&{color:C.danger,fontWeight:'600'}]}>{text}</Text></View>;}
export function Note({text}:{text:string}){return <Text style={k.note}>{text}</Text>;}
export function Title({title,note}:{title:string;note?:string}){return <View style={k.titleBox}><Text accessibilityRole="header" style={k.title}>{title}</Text>{!!note&&<Text style={a.note}>{note}</Text>}</View>;}
export function Empty({text}:{text:string}){return <Text style={k.empty}>{text}</Text>;}
/** A rare or dangerous step: a line of text, not a button in every row (board, «Отклонить с причиной»). */
export function Link({title,onPress,danger=false,disabled=false}:{title:string;onPress:()=>void;danger?:boolean;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[k.link,(pressed||disabled)&&{opacity:.5}]}><Text style={[k.linkText,danger&&{color:C.danger}]}>{title}</Text></Pressable>;
}
/** A switch line, as «Тестовые» next to a list (board D-010): one tap shows or hides a kind of rows. */
export function Toggle({title,value,onChange,note}:{title:string;value:boolean;onChange:(v:boolean)=>void;note?:string}){
 return <View style={k.toggle}>{!!note&&<Text style={[a.note,{flex:1}]}>{note}</Text>}<Pressable accessibilityRole="switch" accessibilityState={{checked:value}} accessibilityLabel={title} onPress={()=>onChange(!value)} style={k.toggleIn}><Text style={a.title}>{title}</Text><View style={[k.sw,value&&k.swOn]}><View style={[k.knob,value&&k.knobOn]}/></View></Pressable></View>;
}
export function Bottom({children}:{children:React.ReactNode}){return <View style={k.bottom}>{children}</View>;}

/** A sheet with one text: a reason the participant reads, an answer, a statement. */
export function TextSheet({visible,title,note,placeholder,initial='',min=1,button,onClose,onSubmit,busy=false,multiline=true,numeric=false,max=2000}:{visible:boolean;title:string;note?:string;placeholder?:string;initial?:string;min?:number;button:string;onClose:()=>void;onSubmit:(text:string)=>void;busy?:boolean;multiline?:boolean;numeric?:boolean;max?:number}){
 const [text,setText]=useState(initial);useEffect(()=>{if(visible)setText(initial);},[visible]); // eslint-disable-line react-hooks/exhaustive-deps
 return <SheetModal visible={visible} title={title} note={note} onClose={onClose}>
  <TextInput accessibilityLabel={title} value={text} onChangeText={setText} placeholder={placeholder} placeholderTextColor={C.muted} multiline={multiline} keyboardType={numeric?'decimal-pad':'default'} maxLength={max} style={[s.field,multiline&&{minHeight:96,textAlignVertical:'top'}]}/>
  {text.length>=max&&<Text style={k.note}>{t('Текст длиннее {n} знаков обрезан. Вставьте меньше строк.',{n:max})}</Text>}
  <SheetButton title={button} disabled={busy||text.trim().length<min} onPress={()=>onSubmit(text.trim())}/>
 </SheetModal>;
}
/** A short form in a sheet: a few fields and one button. */
export type Field={key:string;label:string;numeric?:boolean;placeholder?:string};
export function FormSheet({visible,title,note,fields,initial={},button,busy=false,onClose,onSubmit,extra}:{visible:boolean;title:string;note?:string;fields:Field[];initial?:Row;button:string;busy?:boolean;onClose:()=>void;onSubmit:(v:Row)=>void;extra?:React.ReactNode}){
 const [v,setV]=useState<Row>(initial);useEffect(()=>{if(visible)setV(initial);},[visible]); // eslint-disable-line react-hooks/exhaustive-deps
 return <SheetModal visible={visible} title={title} note={note} onClose={onClose}>
  {fields.map(f=><View key={f.key} style={{marginBottom:8}}><Text style={s.fieldLabel}>{f.label}</Text><TextInput accessibilityLabel={f.label} value={String(v[f.key]??'')} onChangeText={x=>setV({...v,[f.key]:f.numeric?x.replace(/[^\d.,-]/g,''):x})} keyboardType={f.numeric?'decimal-pad':'default'} placeholder={f.placeholder} placeholderTextColor={C.muted} maxLength={200} style={s.field}/></View>)}
  {extra}
  <SheetButton title={button} disabled={busy} onPress={()=>onSubmit(v)}/>
 </SheetModal>;
}
export const today=()=>new Date(Date.now()+5*3600000).toISOString().slice(0,10);

const k=StyleSheet.create({
 said:{marginTop:12},
 // The value on the right of a line. It never carries `flex`: on a phone `flex:1` beats `flexBasis:'auto'` (Yoga reads
 // «auto» as «not set»), the text gets the width 0 and the line shows its title alone (styles.ts, the sheet's note).
 value:{...type.label,color:C.muted,textAlign:'right',flexShrink:1,maxWidth:'50%'},
 // D-059: the state on the right in two short lines («✓ Личность / сегодня»).
 side:{alignItems:'flex-end',maxWidth:'45%',flexShrink:0},sideText:{...type.label,color:C.muted,fontWeight:'600'},
 tabs:{marginHorizontal:-16,marginTop:4,marginBottom:4,flexGrow:0},tabsIn:{paddingHorizontal:16,gap:8},
 tab:{minHeight:36,paddingHorizontal:14,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,justifyContent:'center',backgroundColor:C.surface},tabOn:{backgroundColor:C.ink,borderColor:C.ink},
 tabText:{...type.label,color:C.ink,fontWeight:'600'},tabTextOn:{color:C.onAccent},
 dot:{width:8,height:8,borderRadius:4,backgroundColor:C.ink,flexShrink:0},
 sum:{flexDirection:'row',alignItems:'center',gap:12,minHeight:44,paddingHorizontal:16,paddingVertical:8,borderTopWidth:1,borderTopColor:C.line},sumPart:{paddingLeft:32,minHeight:40},
 sumText:{...type.label,color:C.ink,fontWeight:'600'},sumPartText:{fontWeight:'500',color:C.inkSoft},
 big:{paddingTop:8,paddingBottom:12,gap:2},bigValue:{...type.display,color:C.ink,fontWeight:'600',letterSpacing:-.6},
 thumb:{width:48,height:48,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt,flexShrink:0},
 cta:{minHeight:36,paddingHorizontal:14,borderRadius:T.radius.full,backgroundColor:C.ink,justifyContent:'center',flexShrink:0},ctaText:{...type.label,color:C.onAccent,fontWeight:'600'},
 outline:{minHeight:36,paddingHorizontal:14,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center',flexShrink:0},outlineText:{...type.label,color:C.ink,fontWeight:'600'},
 stats:{flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:T.radius.lg,backgroundColor:C.surface,marginTop:4,marginBottom:8,overflow:'hidden'},
 stat:{flex:1,minWidth:0,paddingHorizontal:12,paddingVertical:12,gap:2},statLine:{borderLeftWidth:1,borderLeftColor:C.line},statValue:{...type.subtitle,color:C.ink,fontWeight:'600'},
 state:{flexDirection:'row',alignItems:'center',gap:10,minHeight:52,paddingHorizontal:14,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface,marginTop:4},
 quote:{...type.body,color:C.ink,backgroundColor:C.surfaceAlt,borderRadius:T.radius.lg,padding:12,marginTop:8},
 check:{flexDirection:'row',alignItems:'flex-start',gap:10,paddingVertical:6},checkMark:{width:20,height:20,borderRadius:10,borderWidth:1.5,borderColor:C.ink,textAlign:'center',lineHeight:17,fontSize:11,fontWeight:'600',color:C.ink,overflow:'hidden'},checkText:{...type.label,color:C.ink,flex:1},
 note:{...type.caption,color:C.muted,marginTop:12,marginHorizontal:4},
 titleBox:{paddingTop:4,paddingBottom:8,gap:2},title:{...type.subtitle,color:C.ink,fontWeight:'600'},
 empty:{...type.label,color:C.muted,paddingVertical:20,textAlign:'center'},
 link:{minHeight:44,alignItems:'center',justifyContent:'center',marginTop:8},linkText:{...type.label,color:C.ink,fontWeight:'600'},
 bottom:{marginTop:20,gap:4},
 status:{flexDirection:'row',alignItems:'center',gap:6,marginTop:2},statusDot:{width:6,height:6,borderRadius:3},
 badge:{width:36,height:36,borderRadius:18,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center',flexShrink:0},badgeText:{...type.caption,color:C.ink,fontWeight:'600'},
 toggle:{flexDirection:'row',alignItems:'center',gap:12,minHeight:44,marginTop:4},toggleIn:{flexDirection:'row',alignItems:'center',gap:10,marginLeft:'auto',minHeight:44},
 sw:{width:44,height:26,borderRadius:13,backgroundColor:C.lineStrong,padding:3},swOn:{backgroundColor:C.ink},knob:{width:20,height:20,borderRadius:10,backgroundColor:C.surface},knobOn:{transform:[{translateX:18}]},
});
