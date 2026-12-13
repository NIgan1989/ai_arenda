import {t as tr} from '../../lib/i18n';
import React from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {SIZE_ANY,SIZE_LARGE,SIZE_SMALL,TERM_KINDS,TERM_RADII,type CleanerTerms,type TermKind} from '../../lib/cleaner-terms';
import {IconRow} from './MainParts';
import {money} from './model';
import {h} from './SheetParts';
import {C,type} from './styles';
import {T} from './tokens';
import {Thinking} from './Thinking';

// «Условия» under the cleaner's plate (concept «Условия как фильтр», 2026-11-30): what cleanings the cleaner wants,
// chosen by chips, each saved at once. The same terms dim the jobs on the map that do not fit and tell the autopilot
// what to take by itself (lib/cleaner-terms.ts). The distance stands in place of the districts.
export type Terms=CleanerTerms&{maxPerDay:number;askNewOwner:boolean};
export const DEFAULT_TERMS:Terms={radiusKm:0,home:null,kinds:[],sizes:SIZE_ANY,days:127,fromMinute:360,toMinute:1380,minFee:0,maxPerDay:4,askNewOwner:true};
const PARTS=[{id:'morning',title:'Утро',from:360,to:720},{id:'day',title:'День',from:720,to:1080},{id:'evening',title:'Вечер',from:1080,to:1380}] as const;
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
function Line({name,children}:{name:string;children:React.ReactNode}){
 return <View style={c.line}><Text style={c.name}>{name}</Text><View style={c.chips}>{children}</View></View>;
}

export function CleanerTermsForm({terms,live,busy,error,fitting,onChange,onRadius,onAutopilot,onRetry}:{terms:Terms|null;live:boolean;busy:boolean;error:string;fitting:number;onChange:(patch:Partial<Terms>)=>void;onRadius:(km:number)=>void;onAutopilot:()=>void;onRetry:()=>void}){
 // Terms that were not read are not shown as chips: a tap would save defaults over what the cleaner chose before.
 if(!terms)return error?<View><Text accessibilityRole="alert" style={h.error}>{error}</Text><IconRow icon="sliders" title={tr('Повторить')} onPress={onRetry}/></View>:<View style={c.wait}><Thinking/></View>;
 const days=[tr('Пн'),tr('Вт'),tr('Ср'),tr('Чт'),tr('Пт'),tr('Сб'),tr('Вс')];
 const kinds=terms.kinds.length?terms.kinds:[...TERM_KINDS];
 const setKinds=(k:TermKind)=>{const next=kinds.includes(k)?kinds.filter(x=>x!==k):[...kinds,k];if(next.length)onChange({kinds:next.length===TERM_KINDS.length?[]:TERM_KINDS.filter(x=>next.includes(x))});};
 const setDay=(i:number)=>{const next=terms.days^(1<<i);if(next)onChange({days:next});};
 const setPart=(id:string)=>{const on=PARTS.filter(p=>p.id===id?!partOn(terms,p):partOn(terms,p));if(on.length)onChange({fromMinute:Math.min(...on.map(p=>p.from)),toMinute:Math.max(...on.map(p=>p.to))});};
 const setSize=(bit:number)=>{const next=terms.sizes^bit;if(next)onChange({sizes:next});};
 return <View>
  {!!error&&<Text accessibilityRole="alert" style={h.error}>{error}</Text>}
  <Line name={tr('Расстояние от меня')}>{TERM_RADII.filter(Boolean).map(km=><Chip key={km} busy={busy} on={terms.radiusKm===km} title={tr('{n} км',{n:km})} onPress={()=>onRadius(km)}/>)}<Chip busy={busy} on={!terms.radiusKm} title={tr('Весь город')} onPress={()=>onRadius(0)}/></Line>
  <Line name={tr('Оплата от')}>{FEES.map(v=><Chip key={v} busy={busy} on={terms.minFee===v} title={v?money(v):tr('Любая')} onPress={()=>onChange({minFee:v})}/>)}</Line>
  <Line name={tr('Дни')}>{days.map((d,i)=><Chip key={i} busy={busy} on={!!(terms.days>>i&1)} title={d} onPress={()=>setDay(i)}/>)}</Line>
  <Line name={tr('Время')}>{PARTS.map(p=><Chip key={p.id} busy={busy} on={partOn(terms,p)} title={tr(p.title)} onPress={()=>setPart(p.id)}/>)}</Line>
  <Line name={tr('Что убирать')}>{TERM_KINDS.map(k=><Chip key={k} busy={busy} on={kinds.includes(k)} title={tr(KIND_TITLES[k])} onPress={()=>setKinds(k)}/>)}</Line>
  <Line name={tr('Размер')}><Chip busy={busy} on={!!(terms.sizes&SIZE_SMALL)} title={tr('До 2 комнат')} onPress={()=>setSize(SIZE_SMALL)}/><Chip busy={busy} on={!!(terms.sizes&SIZE_LARGE)} title={tr('3 и больше')} onPress={()=>setSize(SIZE_LARGE)}/></Line>
  <Line name={tr('Уборок в день')}>{LOADS.map(n=><Chip key={n} busy={busy} on={terms.maxPerDay===n} title={String(n)} onPress={()=>onChange({maxPerDay:n})}/>)}</Line>
  <Line name={tr('Чьи заказы берёт автопилот')}><Chip busy={busy} on={!terms.askNewOwner} title={tr('Все')} onPress={()=>onChange({askNewOwner:false})}/><Chip busy={busy} on={terms.askNewOwner} title={tr('Только свои')} onPress={()=>onChange({askNewOwner:true})}/></Line>
  <IconRow icon="shanyrak" title={tr('Автопилот берёт сам')} value={live?tr('Включён'):tr('Выключен')} onPress={onAutopilot}/>
  <Text style={c.foot}>{tr('Подходит сейчас: {n}',{n:fitting})}</Text>
 </View>;
}

const R=T.radius;
const c=StyleSheet.create({
 wait:{minHeight:56,alignItems:'center',justifyContent:'center'},
 line:{paddingVertical:8,gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 name:{...type.caption,color:C.muted},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:8},
 chip:{minHeight:36,paddingHorizontal:12,borderRadius:R.full,backgroundColor:C.surfaceAlt,alignItems:'center',justifyContent:'center'},
 chipOn:{backgroundColor:C.ink},
 chipText:{...type.label,color:C.ink},chipTextOn:{color:C.surface},
 foot:{...type.caption,color:C.muted,textAlign:'center',paddingTop:8},
});
