import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {jobPlace} from '../../lib/job-place';
import {C,type} from './styles';
import {T} from './tokens';
import {byDays,clock,dayTitle,feeLabel,kmLabel,shownJobs,sortJobs,type JobSort} from './cleaner-map';

import type {Row} from './model';

// «Рядом» of the cleaner when there are many jobs (thread «Продумать выбор заданий исполнителем», 2026-12-02): three
// equal chips for the order, the days as headings, one row a job: the first photo, the money, then the size, the time
// and how far. A tap opens the object (JobObject.tsx). A job that clashes with the person's own cleaning stays in the
// list, grey, and says with which one. 12 rows, then «Показать ещё».
// Q-829: `passed` marks a job the cleaner skipped or turned down as an offer: it stays here and can be answered
// ('declined' after «Отказаться» on a personal offer, Q-873).
export function JobList({jobs,now,metres,clashOf,applied,onOpen,empty,passed}:{jobs:Row[];now:number;metres:(j:Row)=>number|null;clashOf:(j:Row)=>Row|undefined;applied:(id:string)=>boolean;onOpen:(j:Row)=>void;empty:string;passed?:(id:string)=>boolean|'declined'}){
 const [by,setBy]=useState<JobSort>('near'),[count,setCount]=useState(12);
 // D-007: the days are always headings, the nearest day first; a job that clashes with one's own goes down its day.
 const sorted=sortJobs(jobs,by,metres),{shown,hidden}=shownJobs(sorted,now,count);
 const clashLast=(list:Row[])=>[...list.filter(j=>applied(j.id)||!clashOf(j)),...list.filter(j=>!applied(j.id)&&clashOf(j))];
 const groups=byDays(shown,now).map(g=>({...g,first:Math.min(...g.jobs.map(j=>Number(j.start)))})).sort((a,b)=>a.first-b.first).map(g=>({title:g.title,jobs:clashLast(g.jobs)}));
 const chips:{id:JobSort;title:string}[]=[{id:'near',title:t('Ближе')},{id:'fee',title:t('Дороже')},{id:'soon',title:t('Раньше')}];
 if(!jobs.length)return <Text style={l.empty}>{empty}</Text>;
 return <View>
  <View style={l.chips} accessibilityRole="tablist">{chips.map(c=>{const on=c.id===by;return <Pressable key={c.id} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>{setBy(c.id);setCount(12);}} style={({pressed})=>[l.chip,on&&l.chipOn,pressed&&!on&&l.dim]}><Text numberOfLines={1} style={[l.chipText,on&&l.chipTextOn]}>{c.title}</Text></Pressable>;})}</View>
  {groups.map(g=><View key={g.title||'all'}>{!!g.title&&<Text accessibilityRole="header" style={l.day}>{g.title}</Text>}{g.jobs.map(j=>{
   // One's own response first (Q-380): a second, overlapping response made the first row read «пересекается…».
   // Q-873: an offer turned down says so, and the distance stays on the line instead of «можно от…».
   const v=jobPlace(j),sent=applied(j.id),gone=sent?false:passed?.(j.id),clash=sent?undefined:clashOf(j),m=metres(j),km=m==null?'':kmLabel(m);
   const rooms=v.facts.find(f=>f.id==='rooms'),area=v.facts.find(f=>f.id==='area');
   const size=[rooms?rooms.value+' '+t('комн.'):v.kind,area?.value].filter(Boolean).join(' · ');
   const hours=(jobPlace(j).minutes||0)/60,long=hours?t('{v} ч',{v:String(Math.round(hours*2)/2).replace('.',',')}):'';
   const line=clash?(clash.status==='open'?t('пересекается с вашим откликом {time}',{time:clock(clash.start)}):t('занято вашей уборкой {time}',{time:clock(clash.start)})):[sent?t('Отклик отправлен'):gone==='declined'?t('Вы отказались'):gone?t('Вы пропустили'):'',gone?'':v.where.split(', ').pop()||'',km].filter(Boolean).join(' · ');
   return <Pressable key={j.id} accessibilityRole="button" accessibilityLabel={[clock(j.start),long,size,feeLabel(j.fee),line].filter(Boolean).join(', ')+'. '+t('Открыть объект')} onPress={()=>onOpen(j)} style={({pressed})=>[l.row,clash&&l.clash,pressed&&l.dim]}>
    <View style={l.when}><Text style={l.time}>{clock(j.start)}</Text>{!!long&&<Text style={l.line}>{long}</Text>}</View>
    <View style={l.text}><Text numberOfLines={1} style={l.size}>{size}</Text><Text numberOfLines={1} style={l.line}>{line}</Text></View>
    <Text style={l.fee}>{feeLabel(j.fee)}</Text>
    <Text style={l.chevron}>›</Text>
   </Pressable>;})}</View>)}
  {hidden>0&&<Pressable accessibilityRole="button" onPress={()=>setCount(shown.length+12)} style={({pressed})=>[l.more,pressed&&l.dim]}><Text style={l.moreText}>{t('Показать ещё {v}',{v:Math.min(12,hidden)})}</Text></Pressable>}
 </View>;
}
const l=StyleSheet.create({
 chips:{flexDirection:'row',gap:8,marginBottom:8},
 chip:{flex:1,minHeight:40,borderRadius:T.radius.full,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},
 chipOn:{backgroundColor:C.ink,borderColor:C.ink},
 chipText:{...type.label,color:C.ink,fontWeight:'600'},
 chipTextOn:{color:C.surface},
 day:{...type.caption,color:C.muted,fontWeight:'600',marginTop:8,marginBottom:4},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
 clash:{opacity:.45},
 when:{width:56},time:{...type.body,color:C.ink,fontWeight:'700',fontVariant:['tabular-nums']},size:{...type.body,color:C.ink},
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
