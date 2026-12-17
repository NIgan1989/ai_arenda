import {t as tr} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {T} from './tokens';
import {C} from './styles';
import { AiMark } from './AiMark';
import type {Row} from './model';
import {extendLabel,fittingExtends,isUnclaimed,nextGuestLine,overdueNote} from '../../lib/overdue-text';

type Confirm={label:string;text:string;body:Row}|null;
// Same as components/overdue-help.tsx on the site: an overdue cleaning says what happened, what the AI administrator
// already did, and gives the ways out right under the timer. A step that cannot be undone asks once in the box.
export function OverdueHelp({job,role,busy,onAction}:{job:Row;role:'owner'|'cleaner';busy:boolean;onAction:(body:Row)=>void}){
 const [t,setT]=useState(()=>Math.floor(Date.now()/1000)),[ask,setAsk]=useState<Confirm>(null);
 useEffect(()=>{const timer=setInterval(()=>setT(Math.floor(Date.now()/1000)),15000);return()=>clearInterval(timer);},[]);
 const note=overdueNote(job,role,t);if(!note)return null;
 const owner=role==='owner',started=job.status==='in_progress',unclaimed=isUnclaimed(job,t),fits=fittingExtends(job,t),guestLine=nextGuestLine(job,t);
 // The cleaning after a stay that has not ended: cancelling it leaves nobody to clean after this guest.
 const afterStay=!!job.booking_id&&job.checkout_confirmed===false;
 const act=(body:Row)=>{setAsk(null);onAction({...body,expectedVersion:job.version});};
 const btn=(label:string,onPress:()=>void,kind:'main'|'side'|'danger'='side')=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={({pressed})=>[o.btn,kind==='main'&&o.main,kind==='danger'&&o.ghost,(pressed||busy)&&o.dim]}><Text style={[o.btnText,kind==='main'&&o.mainText,kind==='danger'&&o.dangerText]}>{label}</Text></Pressable>;
 return <View style={o.box} accessibilityLabel={note.title}>
  <Text accessibilityRole="header" style={o.title}>{note.title}</Text>
  <Text style={o.text}>{note.text}</Text>
  <View style={o.aiRow}><AiMark size={16}/><Text style={o.ai}>{note.ai}</Text></View>
  {ask?<View style={o.confirm}><Text style={[o.text,{color:C.ink}]}>{ask.text}</Text>{btn(ask.label,()=>act(ask.body),'main')}{btn(tr('Назад'),()=>setAsk(null))}</View>:unclaimed?<>
   {btn(tr('Искать на новое время'),()=>act({action:'repost'}),'main')}
   {btn(tr('Убрали сами, закрыть'),()=>setAsk({label:tr('Да, убрали сами'),text:tr('Закрыть уборку без исполнителя? Жильё будет отмечено готовым, платить никому не нужно.'),body:{action:'close',confirmed:true}}))}
   {btn(tr('Отменить уборку'),()=>setAsk({label:tr('Отменить уборку'),text:afterStay?tr('После выезда гостя убирать будет некому. Уберите сами или своим персоналом и нажмите «Жильё готово», иначе следующего гостя не заселить.'):tr('Отменить уборку совсем? Готовность жилья нужно будет отметить отдельно.'),body:{action:'cancel',reason:'Уборка просрочена'}}),'danger')}
  </>:<>
   {!!guestLine&&<Text style={[o.text,{color:C.ink,fontWeight:'600'}]}>{guestLine}</Text>}
   {fits.length>0&&<><Text style={o.label}>{owner?tr('ПРОДЛИТЬ СРОК'):tr('НУЖНО ЕЩЁ ВРЕМЯ')}</Text>
   <View style={o.chips}>{fits.map(m=><View key={m} style={{flex:1}}>{btn('+'+extendLabel(m),()=>act({action:'extend',minutes:m}))}</View>)}</View></>}
   {owner&&started&&btn(tr('Уборка сделана, закрыть'),()=>setAsk({label:tr('Да, уборка выполнена'),text:tr('Закрыть уборку без отчёта исполнителя? Жильё будет отмечено готовым, оплата исполнителю пройдёт как за принятую работу.'),body:{action:'close',confirmed:true}}),'main')}
   {btn(owner?tr('Найти другого исполнителя'):tr('Не смогу закончить'),()=>setAsk(owner?{label:tr('Найти другого'),text:tr('Снять текущего исполнителя и вернуть уборку в поиск? Он получит уведомление, резерв оплаты вернётся.'),body:{action:'release'}}:{label:tr('Да, отказаться'),text:tr('Отказаться от задания? Уборка вернётся в поиск, владелец получит уведомление.'),body:{action:'release'}}))}
   {owner&&btn(tr('Отменить уборку'),()=>setAsk({label:tr('Отменить уборку'),text:afterStay?tr('После выезда гостя убирать будет некому. Уберите сами или своим персоналом и нажмите «Жильё готово», иначе следующего гостя не заселить.'):tr('Отменить уборку совсем? Готовность жилья нужно будет отметить отдельно.'),body:{action:'cancel',reason:'Уборка просрочена'}}),'danger')}
  </>}
 </View>;
}
const o=StyleSheet.create({
 box:{gap:T.space[4],marginTop:T.space[4],padding:T.space[5],borderWidth:1,borderColor:C.warningLine,borderRadius:T.radius.xl,backgroundColor:C.warningSoft},
 title:{fontSize:16,lineHeight:24,fontWeight:'600',color:C.ink},
 text:{fontSize:14,lineHeight:20,color:C.inkSoft},
 aiRow:{flexDirection:'row',alignItems:'flex-start',gap:8},ai:{flex:1,fontSize:12,lineHeight:16,color:C.inkSoft},
 label:{fontSize:12,lineHeight:16,fontWeight:'600',color:C.muted},
 chips:{flexDirection:'row',gap:T.space[3]},
 btn:{minHeight:T.control.touch,justifyContent:'center',alignItems:'center',paddingHorizontal:T.space[3],paddingVertical:T.space[3],borderRadius:T.radius.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
 main:{backgroundColor:C.accent,borderColor:C.accent},
 ghost:{backgroundColor:'transparent',borderColor:'transparent',minHeight:36},
 dim:{opacity:.6},
 btnText:{fontSize:16,lineHeight:20,fontWeight:'600',color:C.ink,textAlign:'center'},
 mainText:{color:C.onAccent},
 dangerText:{color:C.danger},
 confirm:{gap:T.space[3],padding:T.space[4],borderRadius:T.radius.md,backgroundColor:C.surface}
});
