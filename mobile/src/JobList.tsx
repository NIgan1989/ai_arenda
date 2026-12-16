import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {jobPlace} from '../../lib/job-place';
import {C,type} from './styles';
import {T} from './tokens';
import {Photo} from './ListingMedia';
import {byDays,clock,dayTitle,feeLabel,kmLabel,sortJobs,type JobSort} from './cleaner-map';

import type {Row} from './model';

// «Рядом» of the cleaner when there are many jobs (thread «Продумать выбор заданий исполнителем», 2026-12-02): three
// equal chips for the order, the days as headings, one row a job: the first photo, the money, then the size, the time
// and how far. A tap opens the object (JobObject.tsx). A job that clashes with the person's own cleaning stays in the
// list, grey, and says with which one. 12 rows, then «Показать ещё».
export function JobList({jobs,now,metres,clashOf,applied,onOpen,empty}:{jobs:Row[];now:number;metres:(j:Row)=>number|null;clashOf:(j:Row)=>Row|undefined;applied:(id:string)=>boolean;onOpen:(j:Row)=>void;empty:string}){
 const [by,setBy]=useState<JobSort>('near'),[count,setCount]=useState(12);
 const sorted=sortJobs(jobs,by,metres),shown=sorted.slice(0,count),known=jobs.some(j=>metres(j)!=null);
 const groups=by==='soon'||by==='near'&&!known?byDays(shown,now):[{title:'',jobs:shown}];
 const chips:{id:JobSort;title:string}[]=[{id:'near',title:t('Ближе')},{id:'fee',title:t('Дороже')},{id:'soon',title:t('Раньше')}];
 if(!jobs.length)return <Text style={l.empty}>{empty}</Text>;
 return <View>
  <View style={l.chips} accessibilityRole="tablist">{chips.map(c=>{const on=c.id===by;return <Pressable key={c.id} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>{setBy(c.id);setCount(12);}} style={({pressed})=>[l.chip,on&&l.chipOn,pressed&&!on&&l.dim]}><Text numberOfLines={1} style={[l.chipText,on&&l.chipTextOn]}>{c.title}</Text></Pressable>;})}</View>
  {groups.map(g=><View key={g.title||'all'}>{!!g.title&&<Text accessibilityRole="header" style={l.day}>{g.title}</Text>}{g.jobs.map(j=>{
   // One's own response first (Q-380): a second, overlapping response made the first row read «пересекается…».
   const v=jobPlace(j),sent=applied(j.id),clash=sent?undefined:clashOf(j),m=metres(j),km=m==null?'':kmLabel(m);
   const size=v.facts.find(f=>f.id==='rooms')?(v.facts.find(f=>f.id==='rooms')!.value+' '+t('комн.')):v.kind;
   const when=(by==='soon'||by==='near'&&!known?'':dayShort(j.start,now)+' ')+clock(j.start);
   const line=clash?(clash.status==='open'?t('пересекается с вашим откликом {time}',{time:clock(clash.start)}):t('занято вашей уборкой {time}',{time:clock(clash.start)})):[sent?t('Отклик отправлен'):'',size,when,km].filter(Boolean).join(' · ');
   return <Pressable key={j.id} accessibilityRole="button" accessibilityLabel={feeLabel(j.fee)+', '+line+'. '+t('Открыть объект')} onPress={()=>onOpen(j)} style={({pressed})=>[l.row,clash&&l.clash,pressed&&l.dim]}>
    <View style={l.thumb}><Photo id={v.photos[0]} fill alt={t('Фото жилья: {v}',{v:j.title||v.kind})}/></View>
    <View style={l.text}><Text style={l.fee}>{feeLabel(j.fee)}</Text><Text numberOfLines={1} style={l.line}>{line}</Text></View>
    <Text style={l.chevron}>›</Text>
   </Pressable>;})}</View>)}
  {sorted.length>count&&<Pressable accessibilityRole="button" onPress={()=>setCount(n=>n+12)} style={({pressed})=>[l.more,pressed&&l.dim]}><Text style={l.moreText}>{t('Показать ещё {v}',{v:Math.min(12,sorted.length-count)})}</Text></Pressable>}
 </View>;
}
// In the orders without day headings a row says its day when it is not today.
const ZONE=5*3600;
// The day as everywhere else in the cleaner's cards, «завтра» or «4 декабря» (cleaner audit 2026-12-02: «04.12» here).
function dayShort(at:number,now:number){const d=Math.floor((at+ZONE)/86400)-Math.floor((now+ZONE)/86400);if(d<=0)return '';return dayTitle(at,now).toLocaleLowerCase('ru')+',';}

const l=StyleSheet.create({
 chips:{flexDirection:'row',gap:8,marginBottom:8},
 chip:{flex:1,minHeight:40,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},
 chipOn:{backgroundColor:C.ink,borderColor:C.ink},
 chipText:{...type.label,color:C.ink,fontWeight:'600'},
 chipTextOn:{color:C.surface},
 day:{...type.caption,color:C.muted,fontWeight:'600',marginTop:8,marginBottom:4},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
 clash:{opacity:.45},
 thumb:{width:48,height:48,borderRadius:T.radius.md,overflow:'hidden',backgroundColor:C.surfaceAlt},
 text:{flex:1,minWidth:0},
 fee:{...type.body,color:C.ink,fontWeight:'600',fontVariant:['tabular-nums']},
 line:{...type.label,color:C.muted},
 chevron:{...type.subtitle,color:C.muted},
 more:{minHeight:44,alignItems:'center',justifyContent:'center'},
 moreText:{...type.label,color:C.ink,fontWeight:'600'},
 empty:{...type.label,color:C.muted,paddingVertical:8},
 dim:{opacity:.6},
});
