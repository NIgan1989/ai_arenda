import {t as tr,tServer} from '../../lib/i18n';
import React,{useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet} from 'react-native';
import type {Approval} from '../../lib/approvals';
import {duration} from '../../lib/activity';
import {useActivityClock} from './ActivityTimer';
import {s,C} from './styles';
import {T} from './tokens';
import {PriceTipBody} from './PriceTip';
import {SwipeConfirm} from './SwipeConfirm';
import {SheetPane} from './PopSheet';
type Row=Record<string,any>;
// before/after: what is looked at with the decision (the photos of a report, «Сообщить об ущербе»), in the same scroll.
export function ApprovalCard({card,busy,onDecide,before,after}:{card:Approval;busy:boolean;onDecide:(body:Row)=>void;before?:React.ReactNode;after?:React.ReactNode}){
 const [reason,setReason]=useState(''),[rejecting,setRejecting]=useState(false),[fee,setFee]=useState(String(card.cleaningFee||0)),t=useActivityClock(),expired=!!card.expiresAt&&t>=card.expiresAt;
 const decide=(action:string)=>onDecide({id:card.id,revision:card.revision,action,reason,cleaningFee:Number(fee)});
 const button=(title:string,fn:()=>void,disabled=false,secondary=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} accessibilityState={{disabled:busy||disabled}} onPress={fn} style={[s.button,secondary&&s.secondary,(busy||disabled)&&s.disabled]}><Text style={[s.buttonText,secondary&&s.secondaryText]}>{title}</Text></Pressable>;
 // The answer «yes» is a swipe: the track says what is confirmed. «No» and the second way stay ordinary buttons.
 const low=(t:string)=>t.charAt(0).toLowerCase()+t.slice(1),badFee=card.kind==='booking'&&(!Number.isInteger(Number(fee))||Number(fee)<0);
 const swipe=(title:string,action:string)=><SwipeConfirm key={title} label={tr('Проведите: {v}',{v:low(title)})} disabled={busy||badFee} onConfirm={()=>decide(action)}/>;
 const tip=!!(card.price||card.window||card.stay||card.forecast||card.listing||card.cleaningTip)&&card.canDecide&&!expired,open=card.canDecide&&!expired&&!tip;
 // The answer stays pinned under the facts in a sheet (SheetPane): «Принять», «Отклонить», the reason's own buttons.
 const footer=open?(rejecting?<>{/* Q-116: the reason sits right over its button, in focus: under the facts it was below the edge of the sheet. */}<Text style={s.fieldLabel}>{card.kind==='report'?tr('Что переделать'):tr('Причина')}</Text><TextInput accessibilityLabel={tr('Причина решения')} autoFocus placeholder={card.kind==='report'?tr('Например: переснимите санузел, протрите зеркало'):tr('Коротко, увидит вторая сторона')} placeholderTextColor={C.muted} value={reason} onChangeText={setReason} style={s.field} maxLength={1000} multiline editable={!busy}/>{button(card.rejectLabel,()=>decide('reject'),!reason.trim())}{!reason.trim()&&<Text style={s.meta}>{card.kind==='report'?tr('Напишите, что переделать, и кнопка заработает.'):tr('Напишите причину, и кнопка заработает.')}</Text>}{button(tr('Назад'),()=>setRejecting(false),false,true)}</>:<>{card.depositLabel?<>{swipe(tr('Подтвердить {v}',{v:low(card.depositLabel)}),'deposit')}{button(tr('Без депозита'),()=>decide('accept'),badFee,true)}</>:swipe(card.acceptLabel,'accept')}{button(card.rejectLabel,()=>card.requiresReason?setRejecting(true):decide('reject'),false,true)}</>):undefined;
 return <SheetPane style={s.card} footer={footer}>{before}<Text style={k.kicker}>{card.canDecide?tr('Нужно ваше решение'):tr('Ожидает ответа')}</Text><Text accessibilityRole="header" style={s.cardTitle}>{tServer(card.title)}</Text><Text style={s.text}>{card.subject}</Text><Text style={s.meta}>{card.expiresAt?(expired?tr('Срок истёк'):t?duration(card.expiresAt-t):tr('Уточняю время')):''}</Text>{!!card.risk&&<BookingRiskBox risk={card.risk}/>}{(tip?[]:card.facts).map(([label,value])=><View key={label} style={s.keyval}><Text style={s.key}>{label}</Text><Text style={s.value}>{value}</Text></View>)}{!!card.detail&&!tip&&<Text style={s.meta}>{tServer(card.detail)}</Text>}
 {tip?<PriceTipBody card={card} busy={busy} onDecide={action=>onDecide({id:card.id,revision:card.revision,action})}/>:open&&<>{card.kind==='booking'&&!rejecting&&<><Text style={s.fieldLabel}>{tr('Оплата уборки после выезда, ₸')}</Text><TextInput accessibilityLabel={tr('Оплата уборки после выезда')} style={s.field} keyboardType="numeric" value={fee} onChangeText={setFee} editable={!busy}/><Text style={s.meta}>{tr('Ноль — без автоматической публикации уборки. Это расход владельца.')}</Text></>}</>}
 {after}</SheetPane>;
}
const F=T.font,R=T.radius;
const tone={low:[C.successSoft,C.success],medium:[C.warningSoft,C.warning],high:[C.dangerSoft,C.danger]} as const;
export function BookingRiskBox({risk}:{risk:NonNullable<Approval['risk']>}){
 const [bg,fg]=tone[risk.level];
 return <View accessibilityLabel={tr(risk.label)} style={[k.box,{backgroundColor:bg,borderColor:risk.level==='medium'?C.warningLine:bg}]}>
  <View style={k.head}><View style={[k.dot,{backgroundColor:fg}]}/><Text style={k.title}>{tr(risk.label)}</Text>{risk.held&&<Text style={k.held}>{tr('автоподтверждение остановлено')}</Text>}</View>
  <View style={k.reasons}>{risk.reasons.map(r=><Text key={r} style={k.reason}>{tServer(r)}</Text>)}</View>
  <Text style={k.advice}>{tServer(risk.advice)}</Text>
 </View>;
}
const k=StyleSheet.create({
 kicker:{fontSize:F.caption[0],lineHeight:F.caption[1],fontWeight:'600',color:C.muted},
 box:{marginTop:12,marginBottom:8,padding:12,borderRadius:R.md,borderWidth:1},
 head:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8},
 dot:{width:8,height:8,borderRadius:R.full},
 title:{fontSize:F.body[0],lineHeight:F.body[1],fontWeight:'600',color:C.ink},
 held:{fontSize:F.caption[0],lineHeight:F.caption[1],color:C.muted},
 reasons:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},
 reason:{paddingVertical:2,paddingHorizontal:8,borderRadius:R.full,backgroundColor:C.surface,overflow:'hidden',fontSize:F.label[0],lineHeight:F.label[1],color:C.inkSoft},
 advice:{marginTop:8,fontSize:F.label[0],lineHeight:F.label[1],color:C.ink}
});
export function ApprovalInbox({cards,busy,onDecide}:{cards:Approval[];busy:boolean;onDecide:(body:Row)=>void}){
 return <View><Text accessibilityRole="header" style={s.cardTitle}>{tr('Согласования · {n} ждут решения',{n:cards.filter(c=>c.canDecide).length})}</Text>{!cards.length&&<Text style={s.meta}>{tr('Нет запросов, требующих решения.')}</Text>}{cards.map(card=><ApprovalCard key={card.id+card.revision} card={card} busy={busy} onDecide={onDecide}/>)}</View>;
}
