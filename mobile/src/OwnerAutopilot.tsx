import {t as tr} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Switch,View,Text,Image,StyleSheet} from 'react-native';
import {GuestMode} from './GuestMode';
import {request} from './api';
import {h} from './SheetParts';
import {C} from './styles';
import type {Row} from './model';
import {AiJournal,type JournalEntry} from './AiJournal';
import {Group,menuIcons} from './AccountRows';
import {NativeDecisionRules} from './DecisionRules';
import type {JournalOpen} from '../../lib/ai-move-marks';

// The owner's «Автопилот» (concept mobbin autopilot-v2, 2026-11-27): on top whether the AI works and the tariff in one
// card (Muse's «Connected»), the week as one number with bars by day (timespent), three numbers in a row, then two tabs
// instead of one long page: what the AI did (the journal with an icon per step) and the rules for an unanswered question.
// «Кто отвечает гостям»: nobody, the owner or the autopilot, one row per object. The only place of this choice
// (2026-12-10): the feed's row «Автопилот» says the answer in short and opens this screen.
function GuestAnswers({onSaved}:{onSaved:()=>void}){
 const [list,setList]=useState<Row[]|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState(''),lock=useRef(false);
 useEffect(()=>{let live=true;request('/api/operations/matching/inbox',{},undefined,undefined,'owner').then((v:Row)=>{if(live)setList(v.preferences||[]);}).catch(()=>{/* Without the list the block is not drawn. */});return()=>{live=false;};},[]);
 async function save(body:Row){if(lock.current)return;lock.current=true;setBusy(true);setNote('');try{const v:Row=await request('/api/operations/matching/preference',body,undefined,undefined,'owner');setList(v.preferences||[]);setNote(String(v.message||''));onSaved();}catch(e:any){setNote(String(e?.message||''));}finally{lock.current=false;setBusy(false);}}
 if(!list)return null;
 // D-050: one frame on top: the state, «ИИ ведёт N из M объектов», one switch «Все» for every object (Rainbow's
 // «Allow notifications»), what the AI does; under it a switch per object «Ведёте сами / ИИ ведёт».
 const led=list.filter(p=>(p.mode||(p.enabled?'manual':'off'))==='auto').length,all=list.length>0&&led===list.length;
 // «Все» on: the objects that need a price of cleaning first are left as they are and named (the price is asked per object).
 async function flipAll(on:boolean){
  const todo=(list||[]).filter(p=>((p.mode||(p.enabled?'manual':'off'))==='auto')!==on),later=on?todo.filter(p=>!Number(p.own_staff)&&!(Number(p.cleaning_fee)>=100)):[];
  for(const p of todo.filter(p=>!later.includes(p)))await save({propertyId:p.id,mode:on?'auto':'manual'});
  if(later.length)setNote(tr('Сначала укажите цену уборки: {v}. Включите их по одному ниже.',{v:later.map(p=>String(p.title||'')).join(', ')}));
 }
 return <View>
  <View style={o.frame}>
   <View style={o.frameHead}>
    <View style={o.copy}><Text accessibilityRole="header" style={o.state}>{led?tr('Включён'):tr('Выключен')}</Text><Text style={o.stateNote}>{tr('ИИ ведёт {n} из {m} объектов',{n:led,m:list.length})}</Text></View>
    {list.length>0&&<><Text style={o.all}>{tr('Все')}</Text><Switch accessibilityLabel={tr('Автопилот: все объекты')} value={all} disabled={busy} onValueChange={v=>void flipAll(v)} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface} {...({activeThumbColor:C.surface} as object)}/></>}
   </View>
   <Text style={o.does}>{tr('Отвечает гостям, подтверждает заявки по вашим правилам, зовёт исполнителя. Ночью 23:00–08:00 только пишет. Оплату проверяете вы.')}</Text>
  </View>
  {!!note&&<Text accessibilityLiveRegion="polite" style={[h.note,{marginTop:8}]}>{note}</Text>}
  {list.length>0&&<Text style={o.group}>{tr('ОБЪЕКТЫ')}</Text>}
  {/* Q-553: a card of rooms of one type is one row, with how many rooms it holds. */}
  {list.map(p=><GuestMode key={p.id} flat={Number(p.units)>1?{...p,title:tr('{v} · номеров: {n}',{v:p.title,n:Number(p.units)})}:p} busy={busy} onChange={save} toggle/>)}
  {!list.length&&<Text style={h.note}>{tr('Включить можно после добавления жилья.')}</Text>}
 </View>;
}
export function OwnerAutopilot({journal,now,tint,onOpen}:{journal:JournalEntry[];now:number;tint:string;onOpen?:(open:JournalOpen)=>(()=>void)|undefined}){
 const [rules,setRules]=useState(false);
 // D-024: no empty week chart; the steps of the last seven days as rows with time, the rules as one row.
 const week=journal.filter(e=>Number(e.at)>=now-7*86400);
 return <View>
  <GuestAnswers onSaved={()=>{}}/>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:rules}} accessibilityLabel={tr('Правила')+'. '+tr('Заявки, депозит, неявка, уборка')} onPress={()=>setRules(v=>!v)} style={({pressed})=>[o.rules,pressed&&{opacity:.6}]}>
   <View style={o.ring}><Image source={menuIcons.shield} style={o.icon} accessibilityIgnoresInvertColors/></View><View style={o.copy}><Text style={o.rulesTitle}>{tr('Правила')}</Text><Text style={h.note}>{tr('Заявки, депозит, неявка, уборка')}</Text></View><Text style={o.chev}>{rules?'⌃':'›'}</Text>
  </Pressable>
  {rules&&<NativeDecisionRules tint={tint}/>}
  {/* Q-136: the quiet hours of the autopilot (lib night rules) are said among its rules, not only felt. */}
  {rules&&<Text style={[h.note,{marginTop:8}]}>{tr('Тихие часы 23:00–08:00: ночью исполнителей не ищем, уборка после ночного выезда — с 09:00. Брони и ответы гостям — круглые сутки.')}</Text>}
  {/* D-050: the second frame «Выключен · включается в объекте» is gone: the frame on top says the state. */}
  <Text style={o.group}>{tr('СДЕЛАЛ ЗА НЕДЕЛЮ · {n}',{n:week.length})}</Text>
  {/* Q-138: offering a cleaning to cleaners is not the paid autopilot; said so the journal does not read as work without asking. */}{journal.some(e=>/предложил уборку исполнителю/.test(String(e.text)))&&<Text style={[h.note,{marginBottom:8}]}>{tr('Подбор исполнителя для уборки ИИ делает всегда, даже с выключенным автопилотом.')}</Text>}{journal.length>0?<Group><AiJournal entries={journal} now={now} onOpen={onOpen} icons/></Group>:<Text style={h.note}>{tr('Пока ничего: включите ИИ у объекта, и здесь появятся его шаги.')}</Text>}
 </View>;
}
const o=StyleSheet.create({
 frame:{gap:8,marginTop:8,padding:16,borderRadius:16,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 frameHead:{flexDirection:'row',alignItems:'center',gap:8},state:{fontSize:22,lineHeight:24,fontWeight:'700',color:C.ink},stateNote:{fontSize:14,lineHeight:20,color:C.muted},
 all:{fontSize:14,lineHeight:20,fontWeight:'600',color:C.ink},does:{fontSize:14,lineHeight:20,color:C.inkSoft},
 ring:{width:40,height:40,borderRadius:24,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},icon:{width:20,height:20,tintColor:C.ink},
 group:{fontSize:12,lineHeight:16,fontWeight:'600',letterSpacing:.5,color:C.muted,marginTop:20,marginBottom:4},
 rules:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
 copy:{flex:1,gap:2},rulesTitle:{fontSize:16,lineHeight:20,color:C.ink,fontWeight:'500'},chev:{fontSize:22,color:C.muted},
});
