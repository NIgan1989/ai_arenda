import {t} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {ThinkingLine} from './Thinking';
import {Pressable,Share,StyleSheet,Text,TextInput,View} from 'react-native';
import {C,type} from './styles';
import {T} from './tokens';
import {request} from './api';
import {calendarStatus,CALENDAR_HELP} from '../../lib/flat-calendars';
import {EditButton,EditNote,EditRow,EditSheet,editDot,editStyles as e} from './EditSheet';
type Row=Record<string,any>;
const R=T.radius,H=T.control;
// The big platforms of the list; a source is theirs by its link or its name (lib/external-calendar.ts calendarProvider).
const PLATFORMS=[{name:'Airbnb',mark:'A',match:/airbnb/i},{name:'Booking.com',mark:'B',match:/booking/i},{name:'Суточно.kz',mark:'С',match:/sutochno|суточно/i}];
function Letter({v}:{v:string}){return <View style={f.mark}><Text style={f.markText}>{v}</Text></View>;}

// Linking a flat with its listings on other platforms (same screen as components/flat-calendars.tsx), as one sheet
// (board «Экраны старой версии», Luma's «Calendars»): the connected platforms are rows with when they were last
// read, the link for other platforms is one row with «Скопировать», and «Подключить площадку» at the bottom opens
// the step of pasting a link, whose «‹» comes back to the list.
export function FlatCalendars({propertyId,onBack,onClose}:{propertyId:string;onBack:()=>void;onClose:()=>void}){
 const [state,setState]=useState<Row|null>(null),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[link,setLink]=useState(''),[help,setHelp]=useState(false),[adding,setAdding]=useState(false),[platform,setPlatform]=useState('');
 async function load(){try{setState(await request('/api/operations/calendar/flat',{propertyId}));}catch(x:any){setError(x?.message||t('Не удалось загрузить календари.'));}}
 useEffect(()=>{load();},[propertyId]);
 async function run(action:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setNote('');try{await action();await load();}catch(x:any){setError(x?.message||t('Не получилось.'));}finally{setBusy(false);}}
 // A link that connected takes the owner back to the list, where the new platform now stands.
 const connect=()=>run(async()=>{const r=await request('/api/operations/calendar/connect',{propertyId,url});setNote(r.message);if(!r.failed){setUrl('');setAdding(false);}});
 // Q-301: a platform that did not load is refreshed on the spot (the link is the same; a wrong one is switched off).
 const refresh=(s:Row)=>run(async()=>{const r=await request('/api/operations/calendar/refresh',{sourceId:s.id});setNote(r.message||t('Календарь обновлён.'));});
 const toggle=(s:Row)=>run(async()=>{const r=await request('/api/operations/calendar/source',{id:s.id,propertyId,label:s.label,expectedVersion:s.version,enabled:!s.enabled});setNote(r.message||'');});
 // «Скопировать»: the first press asks for the link, then the system share sheet (with its «Copy») sends it on.
 const send=(v:string)=>{Share.share({message:v}).catch(()=>{});};
 const copy=()=>link?send(link):run(async()=>{const r=await request('/api/operations/calendar/export',{propertyId});setLink(r.url);if(r.url)send(r.url);});
 const sources:Row[]=state?.sources||[];
 // D-051: the platforms as rows (Airbnb's «Link your calendars»), each with its state and «Подключить»; a platform
 // that is connected keeps its «Обновить / Отключить». The AiQonaq link stands apart with three steps of where to paste it.
 const start=(name:string)=>{setNote('');setError('');setPlatform(name);setHelp(!!name);setAdding(true);};
 const known=PLATFORMS.map(pl=>({...pl,source:sources.find(x=>pl.match.test(String(x.url||'')+' '+String(x.label||'')))}));
 const others=sources.filter(x=>!known.some(k=>k.source===x));
 const foot=adding?<EditButton title={t('Подключить')} busy={busy&&t('Подключаем…')} disabled={!url.trim()} onPress={connect}/>:undefined;
 const sourceRight=(s:Row)=>s.automatic===1?<View style={f.actions}>{s.automatic===1&&!!s.enabled&&calendarStatus(s).tone==='warn'&&<Pressable accessibilityRole="button" accessibilityLabel={t('Обновить')+': '+s.label} disabled={busy} onPress={()=>refresh(s)} hitSlop={4} style={({pressed})=>[f.quiet,(pressed||busy)&&e.dim]}><Text style={[f.quietText,f.strong]}>{t('Обновить')}</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel={(s.enabled?t('Отключить'):t('Включить'))+': '+s.label} disabled={busy} onPress={()=>toggle(s)} hitSlop={4} style={({pressed})=>[f.quiet,(pressed||busy)&&e.dim]}><Text style={f.quietText}>{s.enabled?t('Отключить'):t('Включить')}</Text></Pressable></View>:undefined;
 const helpRows=platform?CALENDAR_HELP.filter(h=>h.name.startsWith(platform.split(/[ .]/)[0])):CALENDAR_HELP;
 return <EditSheet title={adding?(platform?t('Подключить {v}',{v:platform}):t('Подключить площадку')):t('Календари площадок')} onBack={adding?()=>{setAdding(false);setPlatform('');}:onBack} onClose={onClose} foot={foot} busy={busy}>
  {adding?<>
   <View style={e.field}><Text style={e.label}>{t('Ссылка на календарь площадки')}</Text><TextInput accessibilityLabel={t('Ссылка на календарь площадки')} style={e.input} value={url} onChangeText={setUrl} maxLength={2000} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://www.airbnb.ru/calendar/ical/…" placeholderTextColor={C.muted}/></View>
   <View>
    <EditRow title={t('Где взять ссылку')} line={helpRows.map(h=>h.name).join(', ')} onPress={()=>setHelp(v=>!v)} last={!help}/>
    {help&&<View style={f.help}>{helpRows.map(h=><Text key={h.name} style={e.note}><Text style={f.name}>{h.name}: </Text>{h.where}</Text>)}</View>}
   </View>
  </>:<>
   {!state&&!error&&<ThinkingLine style={e.note} text={t('Загружаем…')}/>}
   {!!state&&<>
    <EditNote text={t('Жильё сдаётся и на других площадках? Свяжите календари — одни даты не забронируют дважды.')}/>
    <Text style={f.group}>{t('БРАТЬ ЗАНЯТЫЕ ДАТЫ С ПЛОЩАДОК')}</Text>
    <View>
     {known.map(k=>k.source?<EditRow key={k.name} title={k.name} line={calendarStatus(k.source).text} lines={2} dot={calendarStatus(k.source).tone==='warn'?editDot.wait:calendarStatus(k.source).tone==='off'?editDot.off:false} right={<View style={f.withMark}><Letter v={k.mark}/>{sourceRight(k.source)}</View>}/>
      :<View key={k.name} style={f.row}><Letter v={k.mark}/><View style={f.grow}><Text style={f.name2}>{k.name}</Text><Text style={f.off}>{t('Не подключён')}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={t('Подключить {v}',{v:k.name})} disabled={busy} onPress={()=>start(k.name)} style={({pressed})=>[f.copy,(pressed||busy)&&e.dim]}><Text style={f.copyText}>{t('Подключить')}</Text></Pressable></View>)}
     {others.map(x=>{const st=calendarStatus(x);return <EditRow key={x.id} icon="calendar" title={x.label} line={st.text} lines={2} dot={st.tone==='warn'?editDot.wait:st.tone==='off'?editDot.off:false} right={sourceRight(x)}/>;})}
     <EditRow icon="send" title={t('Другая площадка')} line={t('По ссылке календаря .ics')} onPress={()=>start('')} last/>
    </View>
    <Text style={f.group}>{t('ОТДАТЬ НАШИ БРОНИ ПЛОЩАДКАМ')}</Text>
    <EditRow icon="calendar" title={t('Ссылка AiQonaq')} line={link||t('Только занятые даты, без имён и адресов')} last
     right={<Pressable accessibilityRole="button" accessibilityLabel={t('Скопировать')} disabled={busy} onPress={copy} style={({pressed})=>[f.copyDark,(pressed||busy)&&e.dim]}><Text style={f.copyDarkText}>{t('Скопировать')}</Text></Pressable>}/>
    <View style={f.steps}>{[t('Скопируйте ссылку'),t('На площадке: Календарь → Импорт календаря'),t('Вставьте ссылку и сохраните')].map((v,i)=><Text key={i} style={f.step}>{(i+1)+'. '+v}</Text>)}</View>
    <Text style={f.fail}>{t('Занятые даты обновляются сами. Если площадка не ответит, напишем вам и закроем заявки на эти даты.')}</Text>
   </>}
  </>}
  {!!note&&<EditNote tone="done" text={note}/>}
  {!!error&&<EditNote tone="error" text={error}/>}
 </EditSheet>;
}
const f=StyleSheet.create({
 // The help opens under its row, in line with the row's text.
 group:{...type.caption,color:C.muted,fontWeight:'600',letterSpacing:.5,marginTop:16,marginBottom:4},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},grow:{flex:1,minWidth:0,gap:2},
 name2:{...type.body,color:C.ink,fontWeight:'500'},off:{...type.label,color:C.muted},withMark:{flexDirection:'row',alignItems:'center',gap:8},
 mark:{width:40,height:40,borderRadius:R.full,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},markText:{...type.label,color:C.ink,fontWeight:'600'},
 copyDark:{minHeight:H.compact,justifyContent:'center',paddingHorizontal:16,borderRadius:R.full,backgroundColor:C.ink},copyDarkText:{...type.label,color:C.surface,fontWeight:'600'},
 steps:{gap:8,marginTop:8,padding:12,borderRadius:R.md,backgroundColor:C.surfaceAlt},step:{...type.label,color:C.ink},
 fail:{...type.caption,color:C.muted,marginTop:12},
 help:{gap:8,paddingBottom:12,borderBottomWidth:1,borderBottomColor:C.line},
 name:{color:C.ink,fontWeight:'600'},
 // A quiet word at the row's end: switching a platform off is rare, so it does not look like a button.
 actions:{flexDirection:'row',alignItems:'center',gap:8},strong:{color:C.ink,fontWeight:'600'},
 quiet:{minHeight:H.compact,justifyContent:'center',paddingHorizontal:4},quietText:{...type.label,color:C.muted},
 copy:{minHeight:H.compact,justifyContent:'center',paddingHorizontal:16,borderRadius:R.full,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.surface},
 copyText:{...type.label,color:C.ink,fontWeight:'600'},
});
