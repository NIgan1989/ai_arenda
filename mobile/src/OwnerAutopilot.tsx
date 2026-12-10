import {t as tr} from '../../lib/i18n';
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {GuestMode} from './GuestMode';
import {request} from './api';
import {h} from './SheetParts';
import type {Row} from './model';
import {AiJournal,type JournalEntry} from './AiJournal';
import {Group} from './AccountRows';
import {AutopilotWeek} from './AutopilotWeek';
import {NativePayWay} from './AutopilotPlan';
import {NativeDecisionRules} from './DecisionRules';
import {SheetTabs} from './MainParts';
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
 return <View style={o.who}><Text style={h.label}>{tr('Кто отвечает гостям')}</Text><Text style={h.note}>{tr('Автопилот отвечает гостям и заказывает уборку. Оплату проверяете вы.')}</Text>{!!note&&<Text accessibilityLiveRegion="polite" style={h.note}>{note}</Text>}{list.map(p=><GuestMode key={p.id} flat={p} busy={busy} onChange={save}/>)}{!list.length&&<Text style={h.note}>{tr('Включить можно после добавления жилья.')}</Text>}</View>;
}
export function OwnerAutopilot({journal,now,tint,onOpen}:{journal:JournalEntry[];now:number;tint:string;onOpen?:(open:JournalOpen)=>(()=>void)|undefined}){
 const [tab,setTab]=useState<'done'|'rules'>('done'),[saves,setSaves]=useState(0);
 return <View>
  {/* The card reads the state when it is mounted: a saved choice below mounts it again, so «Включён» is true at once. */}
  <NativePayWay key={'way:'+saves} role="owner" status/>
  <GuestAnswers onSaved={()=>setSaves(n=>n+1)}/>
  <AutopilotWeek journal={journal}/>
  <View style={o.tabs}><SheetTabs value={tab} onChange={setTab} tabs={[{id:'done',title:tr('Что сделал')},{id:'rules',title:tr('Правила')}]}/></View>
  {tab==='done'?<Group><AiJournal entries={journal} now={now} onOpen={onOpen} icons/></Group>:<NativeDecisionRules tint={tint}/>}
 </View>;
}
const o=StyleSheet.create({tabs:{marginTop:20,marginBottom:4},who:{marginTop:16}});
