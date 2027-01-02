import {t as tr} from '../../lib/i18n';
import React,{useState} from 'react';
import {DarkButton} from './MainParts';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SIZE_ANY,SIZE_LARGE,SIZE_SMALL,TERM_KINDS,TERM_RADII,type CleanerTerms,type TermKind} from '../../lib/cleaner-terms';
import {IconRow} from './MainParts';
import {money,type Row} from './model';
import {h} from './SheetParts';
import {C,type} from './styles';
import {T} from './tokens';
import {Thinking} from './Thinking';

// «Условия» under the cleaner's plate (concept «Условия как фильтр», 2026-11-30): what cleanings the cleaner wants,
// chosen by chips, each saved at once. The same terms dim the jobs on the map that do not fit and tell the autopilot
// what to take by itself (lib/cleaner-terms.ts). The distance stands in place of the districts.
export type Terms=CleanerTerms&{maxPerDay:number;askNewOwner:boolean};
export const DEFAULT_TERMS:Terms={radiusKm:0,home:null,kinds:[],sizes:SIZE_ANY,days:127,fromMinute:360,toMinute:1380,minFee:0,maxPerDay:4,askNewOwner:true};
const PARTS=[{id:'morning',title:'Утро',from:360,to:720},{id:'day',title:'День',from:720,to:1080},{id:'evening',title:'Вечер',from:1080,to:1380},{id:'night',title:'Ночь',from:1380,to:1440}] as const; // Q-1005: «Ночь» takes cleanings from 23:00 that run past midnight (till 06:00).
const KIND_TITLES:Record<TermKind,string>={stay:'Жильё',home:'Дом',bath:'Баня',venue:'Заведение'};
const FEES=[0,3000,5000,8000],LOADS=[2,4,6];
/** A part of the day is on only when the hours take all of it (Q-296: a lit «Вечер» with hours till 20:00 hid the evening jobs). */
const partOn=(terms:Terms,part:{from:number;to:number})=>terms.fromMinute<=part.from&&terms.toMinute>=part.to;
/** The terms in a few words, for the line of the plate: only what narrows the choice. */
export function termsLine(terms:Terms){
 return [terms.radiusKm?tr('{n} км',{n:terms.radiusKm}):'',terms.minFee?tr('от {v}',{v:money(terms.minFee)}):''].filter(Boolean).join(' · ');
}

function Chip({title,on,busy,onPress}:{title:string;on:boolean;busy:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{selected:on,disabled:busy}} disabled={busy} onPress={onPress} hitSlop={4} style={({pressed})=>[c.chip,on&&c.chipOn,pressed&&h.dim]}><Text maxFontSizeMultiplier={1.25} style={[c.chipText,on&&c.chipTextOn]}>{title}</Text></Pressable>;
}
// D-027: a term is a row «название — значение» as in settings; a tap opens its chips under it, one row at a time.
function Line({name,value,open,onOpen,children}:{name:string;value:string;open:boolean;onOpen:()=>void;children:React.ReactNode}){
 return <View style={c.line}>
  <Pressable accessibilityRole="button" accessibilityLabel={name+': '+value} accessibilityState={{expanded:open}} onPress={onOpen} style={({pressed})=>[c.row,pressed&&h.dim]}><Text style={c.rowName}>{name}</Text><Text numberOfLines={1} style={c.rowValue}>{value}</Text><Text style={c.chev}>{open?'⌃':'›'}</Text></Pressable>
  {open&&<View style={[c.chips,{paddingBottom:8}]}>{children}</View>}
 </View>;
}
const Group=({title}:{title:string})=><Text style={c.group}>{title}</Text>;

/** How many terms differ from the defaults: the number in «Условия · N» (D-070). */
export function changedTerms(terms:Terms){
 const d=DEFAULT_TERMS;
 return [terms.radiusKm!==d.radiusKm,terms.minFee!==d.minFee,terms.maxPerDay!==d.maxPerDay,terms.days!==d.days,terms.fromMinute!==d.fromMinute||terms.toMinute!==d.toMinute,terms.kinds.length>0,terms.sizes!==d.sizes,terms.askNewOwner!==d.askNewOwner].filter(Boolean).length;
}
// D-070: a sheet over the whole screen — «✕ · Условия · N · Сбросить» on top, the rows, and «Показать подходящие · N»
// pinned at the bottom; at zero a hint on what to widen.
// Q-1057: which single term hides the open jobs nearby, tried one at a time from the money down; '' when none alone does.
export type TermBlocker='fee'|'radius'|'time'|'kinds'|'sizes'|'';
export function termBlocker(terms:Terms,jobs:Row[],fit:(t:Terms,j:Row)=>boolean):TermBlocker{
 if(!jobs.length||jobs.some(j=>fit(terms,j)))return '';
 const tries:[TermBlocker,Partial<Terms>][]=[['fee',{minFee:0}],['radius',{radiusKm:0}],['time',{fromMinute:DEFAULT_TERMS.fromMinute,toMinute:DEFAULT_TERMS.toMinute,days:DEFAULT_TERMS.days}],['kinds',{kinds:[]}],['sizes',{sizes:SIZE_ANY}]];
 for(const [name,patch] of tries)if(jobs.some(j=>fit({...terms,...patch},j)))return name;
 return '';
}
const blockerText=(b:TermBlocker,terms:Terms)=>b==='fee'?tr('Все задания рядом дешевле {v}. Уменьшите «Оплата от».',{v:money(terms.minFee)}):b==='radius'?tr('Задания рядом дальше {n} км. Увеличьте «Расстояние».',{n:terms.radiusKm}):b==='time'?tr('Задания рядом в другое время. Расширьте «Время» или «Дни».'):b==='kinds'?tr('Рядом задания других объектов. Измените «Объекты».'):b==='sizes'?tr('Рядом задания другого размера. Измените «Размер».'):tr('Под условия нет заданий. Расширьте «Время» или «Расстояние».');
export function CleanerTermsForm({terms,live,busy,error,fitting,blocker='',onChange,onRadius,onAutopilot,onRetry,onShow,onClose}:{terms:Terms|null;live:boolean;busy:boolean;error:string;fitting:number;blocker?:TermBlocker;onChange:(patch:Partial<Terms>)=>void;onRadius:(km:number)=>void;onAutopilot:()=>void;onRetry:()=>void;onShow?:()=>void;onClose?:()=>void}){
 const changed=terms?changedTerms(terms):0;
 // One save with every default, the radius too (Codex PR #421: two saves each kept the other's old terms).
 const reset=()=>{if(terms)onChange({...DEFAULT_TERMS,radiusKm:0,home:null});};
 return <View style={c.whole}>
  <View style={c.head}>
   {!!onClose&&<Pressable accessibilityRole="button" accessibilityLabel={tr('Закрыть условия')} hitSlop={8} onPress={onClose} style={({pressed})=>[c.close,pressed&&h.dim]}><Text style={c.closeText}>✕</Text></Pressable>}
   <Text accessibilityRole="header" style={c.title}>{changed?tr('Условия · {n}',{n:changed}):tr('Условия')}</Text>
   {changed>0?<Pressable accessibilityRole="button" accessibilityLabel={tr('Сбросить условия')} disabled={busy} hitSlop={8} onPress={reset} style={({pressed})=>[pressed&&h.dim]}><Text style={c.reset}>{tr('Сбросить')}</Text></Pressable>:<View style={c.close}/>}
  </View>
  <ScrollView style={{flex:1}} contentContainerStyle={c.scroll} keyboardShouldPersistTaps="handled"><TermsRows terms={terms} live={live} busy={busy} error={error} onChange={onChange} onRadius={onRadius} onAutopilot={onAutopilot} onRetry={onRetry}/></ScrollView>
  {!!terms&&<View style={c.footBox}>
   {fitting===0&&<Text style={c.foot}>{changed?blockerText(blocker,terms):tr('Сейчас рядом нет заданий. Новые придут уведомлением.')}</Text>}
   {onShow?<DarkButton title={tr('Показать подходящие · {n}',{n:fitting})} onPress={onShow}/>:<Text style={c.foot}>{tr('Подходит сейчас: {n}',{n:fitting})}</Text>}
  </View>}
 </View>;
}
function TermsRows({terms,live,busy,error,onChange,onRadius,onAutopilot,onRetry}:{terms:Terms|null;live:boolean;busy:boolean;error:string;onChange:(patch:Partial<Terms>)=>void;onRadius:(km:number)=>void;onAutopilot:()=>void;onRetry:()=>void}){
 const [open,setOpen]=useState('');
 // Terms that were not read are not shown as chips: a tap would save defaults over what the cleaner chose before.
 if(!terms)return error?<View><Text accessibilityRole="alert" style={h.error}>{error}</Text><IconRow icon="sliders" title={tr('Повторить')} onPress={onRetry}/></View>:<View style={c.wait}><Thinking/></View>;
 const days=[tr('Пн'),tr('Вт'),tr('Ср'),tr('Чт'),tr('Пт'),tr('Сб'),tr('Вс')];
 const kinds=terms.kinds.length?terms.kinds:[...TERM_KINDS];
 const setKinds=(k:TermKind)=>{const next=kinds.includes(k)?kinds.filter(x=>x!==k):[...kinds,k];if(next.length)onChange({kinds:next.length===TERM_KINDS.length?[]:TERM_KINDS.filter(x=>next.includes(x))});};
 const setDay=(i:number)=>{const next=terms.days^(1<<i);if(next)onChange({days:next});};
 const setPart=(id:string)=>{const on=PARTS.filter(p=>p.id===id?!partOn(terms,p):partOn(terms,p));if(on.length)onChange({fromMinute:Math.min(...on.map(p=>p.from)),toMinute:Math.max(...on.map(p=>p.to))});};
 const setSize=(bit:number)=>{const next=terms.sizes^bit;if(next)onChange({sizes:next});};
 const L=(id:string)=>({open:open===id,onOpen:()=>setOpen(v=>v===id?'':id)});
 const on=days.map((_,i)=>!!(terms.days>>i&1)),first=on.indexOf(true),last=on.lastIndexOf(true),run=first>=0&&on.slice(first,last+1).every(Boolean);
 const daysWord=on.every(Boolean)?tr('каждый день'):run&&last>first?days[first].toLocaleLowerCase('ru')+'–'+days[last].toLocaleLowerCase('ru'):days.filter((_,i)=>on[i]).join(', ').toLocaleLowerCase('ru');
 return <View>
  {!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}
  <Group title={tr('ГДЕ И СКОЛЬКО')}/>
  <Line {...L('radius')} name={tr('Расстояние')} value={terms.radiusKm?tr('до {n} км',{n:terms.radiusKm}):tr('весь город')}>{TERM_RADII.filter(Boolean).map(km=><Chip key={km} busy={busy} on={terms.radiusKm===km} title={tr('{n} км',{n:km})} onPress={()=>onRadius(km)}/>)}<Chip busy={busy} on={!terms.radiusKm} title={tr('Весь город')} onPress={()=>onRadius(0)}/></Line>
  <Line {...L('fee')} name={tr('Оплата от')} value={terms.minFee?money(terms.minFee):tr('любая')}>{FEES.map(v=><Chip key={v} busy={busy} on={terms.minFee===v} title={v?money(v):tr('Любая')} onPress={()=>onChange({minFee:v})}/>)}</Line>
  <Line {...L('load')} name={tr('Уборок в день')} value={tr('до {n}',{n:terms.maxPerDay})}>{LOADS.map(n=><Chip key={n} busy={busy} on={terms.maxPerDay===n} title={String(n)} onPress={()=>onChange({maxPerDay:n})}/>)}</Line>
  <Group title={tr('КОГДА')}/>
  <Line {...L('days')} name={tr('Дни')} value={daysWord}>{days.map((d,i)=><Chip key={i} busy={busy} on={!!(terms.days>>i&1)} title={d} onPress={()=>setDay(i)}/>)}</Line>
  <Line {...L('time')} name={tr('Время')} value={PARTS.filter(p=>partOn(terms,p)).map(p=>tr(p.title).toLocaleLowerCase('ru')).join(', ')||tr('любое')}>{PARTS.map(p=><Chip key={p.id} busy={busy} on={partOn(terms,p)} title={tr(p.title)} onPress={()=>setPart(p.id)}/>)}</Line>
  <Group title={tr('ЧТО УБИРАЮ')}/>
  <Line {...L('kinds')} name={tr('Объекты')} value={kinds.length===TERM_KINDS.length?tr('все'):kinds.map(k=>tr(KIND_TITLES[k as TermKind]).toLocaleLowerCase('ru')).join(', ')}>{TERM_KINDS.map(k=><Chip key={k} busy={busy} on={kinds.includes(k)} title={tr(KIND_TITLES[k])} onPress={()=>setKinds(k)}/>)}</Line>
  <Line {...L('size')} name={tr('Размер')} value={terms.sizes===SIZE_SMALL?tr('до 2 комнат'):terms.sizes===SIZE_LARGE?tr('3 и больше'):tr('любой')}><Chip busy={busy} on={!!(terms.sizes&SIZE_SMALL)} title={tr('До 2 комнат')} onPress={()=>setSize(SIZE_SMALL)}/><Chip busy={busy} on={!!(terms.sizes&SIZE_LARGE)} title={tr('3 и больше')} onPress={()=>setSize(SIZE_LARGE)}/></Line>
  <Group title={tr('АВТОПИЛОТ')}/>
  <Line {...L('owners')} name={tr('Чьи заказы берёт')} value={terms.askNewOwner?tr('только свои'):tr('все')}><Chip busy={busy} on={!terms.askNewOwner} title={tr('Все')} onPress={()=>onChange({askNewOwner:false})}/><Chip busy={busy} on={terms.askNewOwner} title={tr('Только свои')} onPress={()=>onChange({askNewOwner:true})}/></Line>
  <IconRow icon="shanyrak" title={tr('Автопилот берёт сам')} value={live?tr('Включён'):tr('Выключен')} onPress={onAutopilot}/>
  <Text style={c.name}>{tr('Откликается за вас по этим условиям')}</Text>
 </View>;
}

const R=T.radius;
const c=StyleSheet.create({
 wait:{minHeight:56,alignItems:'center',justifyContent:'center'},
 whole:{flex:1},head:{flexDirection:'row',alignItems:'center',gap:8,minHeight:56,paddingHorizontal:16},
 close:{width:36,height:36,borderRadius:R.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},closeText:{...type.body,color:C.ink},
 title:{...type.subtitle,color:C.ink,fontWeight:'600',flex:1,textAlign:'center'},reset:{...type.label,color:C.ink,fontWeight:'600',textDecorationLine:'underline'},
 scroll:{paddingHorizontal:16,paddingBottom:24},footBox:{gap:8,paddingHorizontal:16,paddingTop:8,paddingBottom:16,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 line:{gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 row:{flexDirection:'row',alignItems:'center',gap:8,minHeight:48},rowName:{...type.body,color:C.ink,flex:1},rowValue:{...type.body,color:C.muted,flexShrink:1},chev:{...type.body,color:C.muted,width:16,textAlign:'center'},
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:12,marginBottom:4},
 name:{...type.caption,color:C.muted},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8},
 chip:{minHeight:36,paddingHorizontal:12,borderRadius:R.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
 chipOn:{backgroundColor:C.ink},
 chipText:{...type.label,color:C.ink},chipTextOn:{color:C.surface},
 foot:{...type.caption,color:C.muted,textAlign:'center',paddingTop:8},
});
