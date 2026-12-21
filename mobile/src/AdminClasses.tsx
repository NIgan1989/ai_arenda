import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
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
 const [open,setOpen]=useState(false),[items,setItems]=useState<Item[]|null>(null),[all,setAll]=useState(false),[picked,setPicked]=useState(''),[busy,setBusy]=useState(''),[error,setError]=useState('');
 async function load(){setBusy('list');setError('');try{setItems((await request('/api/admin/classes')).items||[]);}catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}}
 function toggle(){setOpen(v=>!v);if(!open&&!items)void load();}
 async function set(p:Item,stayClass:StayClass){
  if(busy||p.stayClass===stayClass&&p.by==='admin')return;setBusy(p.id);setError('');
  try{await request('/api/admin/classes/set',{propertyId:p.id,stayClass});setItems(list=>list?.map(x=>x.id===p.id?{...x,stayClass,by:'admin'}:x)||null);}
  catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}
 }
 return <>
  <Row icon="star" tint={tint} title={t('Классы жилья')} note={t('Проверить класс, который поставили ИИ и владельцы')} open={open} onPress={toggle}/>
  {open&&<View style={a.body}>
   {busy==='list'&&!items&&<Text style={s.meta}>{t('Загружаем…')}</Text>}
   {items&&!items.length&&<Text style={s.meta}>{t('Опубликованного жилья пока нет.')}</Text>}
   {!!items?.length&&(()=>{const hard=items.filter(disputed),list=all||!hard.length?items:hard;return <>
    <View style={c.tabs} accessibilityRole="tablist">{([[false,t('Спорные · {n}',{n:hard.length})],[true,t('Все · {n}',{n:items.length})]] as [boolean,string][]).map(([v,label])=>{const on=(all||!hard.length)===v;return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>setAll(v)} style={[c.tab,on&&c.on]}><Text style={[c.text,on&&c.textOn]}>{label}</Text></Pressable>;})}</View>
    <Text style={s.meta}>{t('Спорные: класс владельца и оценка ИИ разные или цена в полтора раза выше обычной для класса в городе. Касание строки открывает выбор класса.')}</Text>
    {list.map(p=>{const openOne=picked===p.id;return <View key={p.id} style={c.item}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:openOne}} accessibilityLabel={[p.title,p.stayClass?stayClasses[p.stayClass]:'',t('поставил: {who}',{who:t(BY[p.by])})].join('. ')} onPress={()=>setPicked(openOne?'':p.id)} style={({pressed})=>[c.line,pressed&&{opacity:.7}]}>
      <View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={s.eventTitle}>{p.title}</Text><Text numberOfLines={1} style={s.meta}>{[new Intl.NumberFormat('ru-RU').format(p.price)+' ₸',p.district||p.city].filter(Boolean).join(' · ')}</Text></View>
      <View style={c.right}><Text style={c.cls}>{p.stayClass?stayClasses[p.stayClass]:'—'}</Text><Text numberOfLines={1} style={c.who}>{t(BY[p.by])}{mismatch(p)&&p.estimate?' · '+t('ИИ: {v}',{v:stayClasses[p.estimate]}):p.pricey&&p.by!=='admin'?' · '+t('цена выше класса'):''}</Text></View>
      <Text style={a.chevron}>{openOne?'⌃':'›'}</Text>
     </Pressable>
     {openOne&&<View accessibilityRole="radiogroup" accessibilityLabel={t('Класс жилья')}>{STAY_CLASSES.map(id=>{const on=p.stayClass===id;return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={stayClasses[id]} accessibilityState={{checked:on,disabled:!!busy}} disabled={!!busy} onPress={()=>void set(p,id)} style={({pressed})=>[c.radioRow,(pressed||busy===p.id)&&{opacity:.6}]}><Text style={c.radioText}>{stayClasses[id]}</Text><View style={[c.radio,on&&c.radioOn]}>{on&&<View style={c.radioDot}/>}</View></Pressable>;})}</View>}
    </View>;})}
   </>;})()}
   {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>}
 </>;
}

const c=StyleSheet.create({
 tabs:{flexDirection:'row',gap:8,marginBottom:8},tab:{minHeight:36,paddingHorizontal:12,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,justifyContent:'center',backgroundColor:C.surface},on:{backgroundColor:C.ink,borderColor:C.ink},
 item:{borderBottomWidth:1,borderBottomColor:C.line},line:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,paddingVertical:8},
 right:{alignItems:'flex-end',maxWidth:'45%'},cls:{...type.label,color:C.ink,fontWeight:'600'},who:{...type.caption,color:C.muted},
 radioRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44,paddingHorizontal:4,borderTopWidth:1,borderTopColor:C.line},radioText:{...type.label,color:C.ink},
 radio:{width:22,height:22,borderRadius:12,borderWidth:1.5,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},radioOn:{borderColor:C.ink},radioDot:{width:12,height:12,borderRadius:8,backgroundColor:C.ink},
 text:{...type.caption,color:C.inkSoft,fontWeight:'600'},textOn:{color:C.onAccent},
});
