import {t as tr} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {Pressable,View,Text,StyleSheet} from 'react-native';
import {GuestMode} from './GuestMode';
import {request} from './api';
import {h} from './SheetParts';
import {C} from './styles';
import type {Row} from './model';
import {AiJournal,type JournalEntry} from './AiJournal';
import {Group} from './AccountRows';
import {NativePayWay} from './AutopilotPlan';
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
 // D-024: the sum on top («ИИ ведёт 1 из 5 объектов») and what it does, then a switch per object.
 const led=list.filter(p=>(p.mode||(p.enabled?'manual':'off'))==='auto').length;
 return <View>
  <Text accessibilityRole="header" style={o.sum}>{tr('ИИ ведёт {n} из {m} объектов',{n:led,m:list.length})}</Text>
  <Text style={h.note}>{tr('Отвечает гостям, подтверждает заявки по вашим правилам, зовёт исполнителя. Ночью 23:00–08:00 только пишет. Оплату проверяете вы.')}</Text>
  {!!note&&<Text accessibilityLiveRegion="polite" style={h.note}>{note}</Text>}
  {list.length>0&&<Text style={o.group}>{tr('ОБЪЕКТЫ')}</Text>}
  {/* Q-553: a card of rooms of one type is one row, with how many rooms it holds. */}
  {list.map(p=><GuestMode key={p.id} flat={Number(p.units)>1?{...p,title:tr('{v} · номеров: {n}',{v:p.title,n:Number(p.units)})}:p} busy={busy} onChange={save} toggle/>)}
  {!list.length&&<Text style={h.note}>{tr('Включить можно после добавления жилья.')}</Text>}
 </View>;
}
export function OwnerAutopilot({journal,now,tint,onOpen}:{journal:JournalEntry[];now:number;tint:string;onOpen?:(open:JournalOpen)=>(()=>void)|undefined}){
 const [rules,setRules]=useState(false),[saves,setSaves]=useState(0);
 // D-024: no empty week chart; the steps of the last seven days as rows with time, the rules as one row.
 const week=journal.filter(e=>Number(e.at)>=now-7*86400);
 return <View>
  <GuestAnswers onSaved={()=>setSaves(n=>n+1)}/>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:rules}} accessibilityLabel={tr('Правила')+'. '+tr('Заявки, депозит, неявка, уборка')} onPress={()=>setRules(v=>!v)} style={({pressed})=>[o.rules,pressed&&{opacity:.6}]}>
   <View style={o.copy}><Text style={o.rulesTitle}>{tr('Правила')}</Text><Text style={h.note}>{tr('Заявки, депозит, неявка, уборка')}</Text></View><Text style={o.chev}>{rules?'⌃':'›'}</Text>
  </Pressable>
  {rules&&<NativeDecisionRules tint={tint}/>}
  {/* The card reads the state when it is mounted: a saved choice above mounts it again, so «Включён» is true at once. */}
  <NativePayWay key={'way:'+saves} role="owner" status/>
  <Text style={o.group}>{tr('СДЕЛАЛ ЗА НЕДЕЛЮ · {n}',{n:week.length})}</Text>
  {journal.length>0?<Group><AiJournal entries={journal} now={now} onOpen={onOpen} icons/></Group>:<Text style={h.note}>{tr('Пока ничего: включите ИИ у объекта, и здесь появятся его шаги.')}</Text>}
 </View>;
}
const o=StyleSheet.create({
 sum:{fontSize:22,lineHeight:28,fontWeight:'700',color:C.ink,marginTop:8,marginBottom:4},
 group:{fontSize:12,lineHeight:16,fontWeight:'600',letterSpacing:.5,color:C.muted,marginTop:20,marginBottom:4},
 rules:{flexDirection:'row',alignItems:'center',gap:12,minHeight:64,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.line},
 copy:{flex:1,gap:2},rulesTitle:{fontSize:16,lineHeight:20,color:C.ink,fontWeight:'500'},chev:{fontSize:22,color:C.muted},
});
