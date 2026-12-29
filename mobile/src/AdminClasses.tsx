import {t} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet,TextInput,ScrollView} from 'react-native';
import {request} from './api';
import {Row,a} from './AccountRows';
import {s,C,type} from './styles';
import {T} from './tokens';
import {STAY_CLASSES,stayClasses,type StayClass} from '../../lib/stay-class';

type Item={id:string;title:string;city:string;district:string;price:number;stayClass:StayClass|null;by:'ai'|'owner'|'admin'|'estimate';estimate?:StayClass|null;pricey?:boolean;classMedian?:number};
// «Спорные» (board D-029): the owner's class and the rules' estimate differ, and an administrator has not settled it.
const mismatch=(p:Item)=>p.by==='owner'&&!!p.estimate&&p.estimate!==p.stayClass;
// …or the price is well above the same class in the city (lib/stay-class-db.ts, pricey), until an administrator sets it.
const disputed=(p:Item)=>mismatch(p)||!!p.pricey&&p.by!=='admin';
const BY:Record<Item['by'],string>={ai:'ИИ',owner:'владелец',admin:'администратор',estimate:'оценка ИИ'};

// The platform administrator: «Классы жилья» (lib/stay-class.ts). Every published place with its class and who set it;
// a tap on another class corrects it, and the owner then cannot change it back without asking.
export function AdminClasses({tint}:{tint?:string}){
 const [open,setOpen]=useState(false),[pickCity,setPickCity]=useState(false),[searching,setSearching]=useState(false),[items,setItems]=useState<Item[]|null>(null),[all,setAll]=useState(false),[picked,setPicked]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState('');
 // Q-536: the city and a search by the title; the server names the cities and how many places there are.
 const [city,setCity]=useState(''),[query,setQuery]=useState(''),[cities,setCities]=useState<{city:string;n:number}[]>([]),[more,setMore]=useState(0),[everywhere,setEverywhere]=useState(0),[cityCount,setCityCount]=useState(0);
 // Q-537: the last change of the administrator, to take it back with «Отменить».
 const [undo,setUndo]=useState<{id:string;title:string;from:StayClass|null}|null>(null);
 async function load(where=city,text=query){setBusy('list');setError('');try{
  // Q-787 (вернуть): a search by the title looks in all cities, not only in the chosen one: «Экибастуз» typed from
  // Павлодар found nothing, and most cities are not among the chips.
  const scope=text.trim()?'*':where;const qs=new URLSearchParams({...(scope?{city:scope}:{}),...(text.trim()?{q:text.trim()}:{})}).toString();const r=await request('/api/admin/classes'+(qs?'?'+qs:''));setItems(r.items||[]);setCities(r.cities||[]);setEverywhere(Number(r.everywhere)||0);setCityCount(Number(r.cityCount)||0);setCity(String(r.city||where));setMore(Math.max(0,Number(r.total||0)-Number(r.shown||0)));}catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}}
 // Q-787: the search runs while typing, after a short pause, as in «Люди» and «Объекты».
 const typed=useRef(false);
 useEffect(()=>{if(!typed.current){typed.current=true;return;}if(!open)return;const timer=setTimeout(()=>void load(city,query),400);return()=>clearTimeout(timer);},[query]);
 async function takeBack(){
  if(!undo||busy)return;setBusy(undo.id);setError('');
  try{const r=await request('/api/admin/classes/undo',{propertyId:undo.id});setItems(list=>list?.map(x=>x.id===undo.id?{...x,stayClass:r.stayClass??x.estimate??null,by:r.by==='estimate'?'estimate':r.by}:x)||null);setUndo(null);}
  catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}
 }
 function toggle(){setOpen(v=>!v);if(!open&&!items)void load();}
 async function set(p:Item,stayClass:StayClass){
  if(busy||p.stayClass===stayClass&&p.by==='admin')return;setBusy(p.id);setError('');
  try{await request('/api/admin/classes/set',{propertyId:p.id,stayClass});setItems(list=>list?.map(x=>x.id===p.id?{...x,stayClass,by:'admin'}:x)||null);setUndo({id:p.id,title:p.title,from:p.stayClass});setPicked('');}
  catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}
 }
 return <>
  <Row icon="star" tint={tint} title={t('Классы жилья')} note={t('Проверить класс, который поставили ИИ и владельцы')} open={open} onPress={toggle}/>
  {open&&<View style={a.body}>
   {/* D-086: the city is one row with a picker, the search hides behind an icon. */}
   <View style={c.top}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Город')} accessibilityState={{expanded:pickCity}} disabled={!!busy||cities.length<2} onPress={()=>setPickCity(v=>!v)} style={({pressed})=>[c.city,pressed&&{opacity:.7}]}>
     <Text style={c.cityLabel}>{t('Город')}</Text><Text numberOfLines={1} style={c.cityValue}>{(city==='*'||!city?t('Все города'):city)+(items?' · '+items.length:'')}</Text><Text style={a.chevron}>{pickCity?'⌃':'›'}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Найти жильё по названию')} onPress={()=>{setSearching(v=>!v);if(searching&&query){setQuery('');}}} hitSlop={8} style={({pressed})=>[c.find,searching&&c.findOn,pressed&&{opacity:.7}]}><View accessibilityElementsHidden importantForAccessibility="no"><View style={[c.lens,searching&&{borderColor:C.onAccent}]}/><View style={[c.handle,searching&&{backgroundColor:C.onAccent}]}/></View></Pressable>
   </View>
   {pickCity&&<View accessibilityRole="radiogroup" accessibilityLabel={t('Город')}>{[{city:'*',n:everywhere||cities.reduce((n,x)=>n+x.n,0),label:t('Все города')},...cities.map(x=>({...x,label:x.city}))].map(x=>{const on=city===x.city;return <Pressable key={x.city} accessibilityRole="radio" accessibilityState={{checked:on}} disabled={!!busy} onPress={()=>{setPickCity(false);void load(x.city);}} style={({pressed})=>[c.radioRow,pressed&&{opacity:.6}]}><Text style={c.radioText}>{x.label+' · '+x.n}</Text><View style={[c.radio,on&&c.radioOn]}>{on&&<View style={c.radioDot}/>}</View></Pressable>;})}</View>}
   {searching&&<TextInput autoFocus accessibilityLabel={t('Найти жильё по названию')} placeholder={t('Найти по названию')} placeholderTextColor={C.muted} value={query} onChangeText={setQuery} onSubmitEditing={()=>void load()} returnKeyType="search" style={c.search}/>}
   {!!undo&&<View style={c.undo}><Text style={[s.meta,{flex:1}]} numberOfLines={2}>{t('Класс «{v}» изменён. Владельцу пришло уведомление.',{v:undo.title})}</Text><Pressable accessibilityRole="button" disabled={!!busy} onPress={()=>void takeBack()} hitSlop={8}><Text style={c.undoText}>{t('Отменить')}</Text></Pressable></View>}
   {busy==='list'&&!items&&<Text style={s.meta}>{t('Загружаем…')}</Text>}
   {items&&!items.length&&<Text style={s.meta}>{t('Опубликованного жилья пока нет.')}</Text>}
   {!!items?.length&&(()=>{const hard=items.filter(disputed),list=all||!hard.length?items:hard;
    // D-086: how many places each class holds (zeros grey), and the rows grouped by class with the class's average price.
    const count=(id:StayClass)=>items.filter(x=>x.stayClass===id).length;
    const groups=[...STAY_CLASSES.map(id=>({id:id as StayClass|null,rows:list.filter(x=>x.stayClass===id)})),{id:null as StayClass|null,rows:list.filter(x=>!x.stayClass)}].filter(g=>g.rows.length);
    const avg=(rows:Item[])=>Math.round(rows.reduce((n,x)=>n+Number(x.price||0),0)/Math.max(1,rows.length));
    return <>
    <View style={c.counts}>{STAY_CLASSES.map((id,i)=>{const n=count(id);return <View key={id} style={[c.count,i>0&&c.countLine]}><Text style={[c.countValue,!n&&c.zero]}>{n}</Text><Text numberOfLines={1} style={[c.countLabel,!n&&c.zero]}>{stayClasses[id]}</Text></View>;})}</View>
    <View style={c.tabs} accessibilityRole="tablist">{([[false,t('Спорные · {n}',{n:hard.length})],[true,t('Все · {n}',{n:items.length})]] as [boolean,string][]).map(([v,label])=>{const on=(all||!hard.length)===v;return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>setAll(v)} style={[c.tab,on&&c.on]}><Text style={[c.text,on&&c.textOn]}>{label}</Text></Pressable>;})}</View>
    {groups.map(g=><View key={g.id||'none'}>
     <Text style={c.group}>{(g.id?stayClasses[g.id]:t('Без класса'))+' · '+g.rows.length+' · '+t('в среднем {v}',{v:new Intl.NumberFormat('ru-RU').format(avg(g.rows))+' ₸'})}</Text>
     {g.rows.map(p=>{const openOne=picked===p.id,hardOne=disputed(p);return <View key={p.id} style={c.item}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:openOne}} accessibilityLabel={[p.title,p.stayClass?stayClasses[p.stayClass]:'',t('поставил: {who}',{who:t(BY[p.by])})].join('. ')} onPress={()=>setPicked(openOne?'':p.id)} style={({pressed})=>[c.line,pressed&&{opacity:.7}]}>
      <View style={{flex:1,minWidth:0}}><Text numberOfLines={2} style={s.eventTitle}>{p.title}</Text><Text numberOfLines={1} style={s.meta}>{[new Intl.NumberFormat('ru-RU').format(p.price)+' ₸',p.district||p.city,hardOne||p.by==='estimate'?'':t(BY[p.by])].filter(Boolean).join(' · ')}</Text>{hardOne&&<Text numberOfLines={1} style={c.hard}>{mismatch(p)&&p.estimate?t('оценка ИИ: {v}',{v:stayClasses[p.estimate]}):t('цена выше класса')}</Text>}</View>
      <Text style={a.chevron}>{openOne?'⌃':'›'}</Text>
     </Pressable>
     {openOne&&<View accessibilityRole="radiogroup" accessibilityLabel={t('Класс жилья')}>{STAY_CLASSES.map(id=>{const on=p.stayClass===id;return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={stayClasses[id]} accessibilityState={{checked:on,disabled:!!busy}} disabled={!!busy} onPress={()=>void set(p,id)} style={({pressed})=>[c.radioRow,(pressed||busy===p.id)&&{opacity:.6}]}><Text style={c.radioText}>{stayClasses[id]}</Text><View style={[c.radio,on&&c.radioOn]}>{on&&<View style={c.radioDot}/>}</View></Pressable>;})}</View>}
    </View>;})}
    </View>)}
    <Text numberOfLines={2} style={c.note}>{t('Спорные: оценка ИИ другая или цена в 1,5 раза выше класса.')}</Text>
   </>;})()}
   {cityCount>cities.length&&<Text style={s.meta}>{t('Городов с жильём: {n}. Показаны город проверки и самые крупные.',{n:cityCount})}</Text>}
   {more>0&&<Text style={s.meta}>{t('Ещё {n}: выберите город или найдите по названию.',{n:more})}</Text>}
   {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>}
 </>;
}

const c=StyleSheet.create({
 tabs:{flexDirection:'row',gap:8,marginBottom:8},
 top:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:8},city:{flex:1,flexDirection:'row',alignItems:'center',gap:8,minHeight:44,paddingHorizontal:12,borderWidth:1,borderColor:C.line,borderRadius:T.radius.md,backgroundColor:C.surface},
 cityLabel:{...type.caption,color:C.muted},cityValue:{...type.label,color:C.ink,fontWeight:'600',flex:1},
 find:{width:44,height:44,borderRadius:T.radius.md,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},findOn:{backgroundColor:C.ink,borderColor:C.ink},lens:{width:14,height:14,borderRadius:8,borderWidth:2,borderColor:C.ink},handle:{position:'absolute',left:12,top:13,width:7,height:2,borderRadius:1,backgroundColor:C.ink,transform:[{rotate:'45deg'}]},
 counts:{flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:T.radius.md,marginBottom:8,backgroundColor:C.surface},count:{flex:1,alignItems:'center',paddingVertical:8,minWidth:0},countLine:{borderLeftWidth:1,borderLeftColor:C.line},
 countValue:{...type.label,color:C.ink,fontWeight:'700'},countLabel:{...type.caption,color:C.inkSoft},zero:{color:C.muted},
 group:{...type.caption,color:C.muted,fontWeight:'600',marginTop:8,paddingVertical:4},hard:{...type.caption,color:C.warning},note:{...type.caption,color:C.muted,marginTop:8},tab:{minHeight:36,paddingHorizontal:12,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,justifyContent:'center',backgroundColor:C.surface},on:{backgroundColor:C.ink,borderColor:C.ink},
 item:{borderBottomWidth:1,borderBottomColor:C.line},line:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,paddingVertical:8},
 right:{alignItems:'flex-end',maxWidth:'45%'},cls:{...type.label,color:C.ink,fontWeight:'600'},who:{...type.caption,color:C.muted},
 radioRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44,paddingHorizontal:4,borderTopWidth:1,borderTopColor:C.line},radioText:{...type.label,color:C.ink},
 radio:{width:22,height:22,borderRadius:12,borderWidth:1.5,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},radioOn:{borderColor:C.ink},radioDot:{width:12,height:12,borderRadius:8,backgroundColor:C.ink},
 text:{...type.caption,color:C.inkSoft,fontWeight:'600'},textOn:{color:C.onAccent},
 search:{minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:T.radius.md,paddingHorizontal:12,marginBottom:8,color:C.ink,backgroundColor:C.surface},
 undo:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:8,marginBottom:8},undoText:{...type.label,color:C.accentPressed,fontWeight:'600'},
});
