import {L,t,tLine} from '../../lib/i18n';
import React from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {C} from './styles';
import {T} from './tokens';
import type {Reliability} from '../../lib/reliability-text';
const F=T.font,R=T.radius;
// The label comes from the server in Russian (lib/reliability-text.ts reliabilityLabels): its four values are translated here.
export const LABELS=/* i18n */['Новый участник','Надёжность отличная','Надёжность хорошая','Есть замечания'];
// The facts come from the server in Russian too (lib/reliability.ts); tLine finds them here with {n} for the number.
export const FACTS=/* i18n */['{n} проживание','{n} проживания','{n} проживаний','споров при выезде: {n}','отмен после подтверждения: {n}','телефон подтверждён',
 '{n} уборка','{n} уборки','{n} уборок','средняя оценка {n}','срывов: {n}','возвратов на доработку: {n}','без срывов',
 'отвечает на {n}% заявок','{n} завершённая бронь','{n} завершённые брони','{n} завершённых броней','отмен владельцем: {n}','оценка гостей {n}'];
// The reliability rating: a score out of five with what it is made of.
// plain (D-011): a row of the guest's page, without the coloured plate: «Владелец · надёжность отличная» and the facts.
export function ReliabilityBadge({value,title,compact=false,subtleAttention=false,plain=false}:{value?:Reliability|null;title?:string;compact?:boolean;subtleAttention?:boolean;plain?:boolean}){
 if(!value)return null;
 const score=value.score===null?'—':'★ '+value.score.toFixed(1).replace('.',','),label=LABELS.includes(value.label)?t(value.label):value.label;
 if(compact)return <Text style={[r.chip,value.level==='new'&&r.chipNew]}>{value.score===null?t('новый'):t('надёжность {v}',{v:value.score.toFixed(1).replace('.',',')})}</Text>;
 return <View accessibilityLabel={(title||t('Надёжность'))+': '+label} style={[r.box,!plain&&value.level==='excellent'&&r.excellent,value.level==='attention'&&!subtleAttention&&!plain&&r.attention,plain&&r.plain]}>
  <View style={r.score}><Text style={[r.scoreText,value.level==='new'&&{color:C.accent}]}>{score}</Text></View>
  <View style={r.text}>{!!title&&!plain&&<Text style={r.title}>{title}</Text>}<Text style={[r.label,subtleAttention&&value.level==='attention'&&r.attentionLabel]}>{plain&&title?title+' · '+label.toLocaleLowerCase():label}</Text>{value.facts.length>0&&<Text style={r.facts}>{value.facts.map(tLine).join(' · ')}</Text>}{value.identity!==undefined&&<Text style={[r.facts,value.identity?r.idOk:r.idNo]}>{value.identity?t('✓ Личность подтверждена'):t('Личность не подтверждена')}</Text>}</View>
 </View>;
}
export const reliabilityHints:Record<string,string[]>=L({
 guest:['Подтвердите телефон','Выезжайте вовремя и без споров','Не отменяйте подтверждённые брони'],
 owner:['Отвечайте на заявки за 15 минут','Не отменяйте подтверждённые брони','Держите жильё в порядке: гости ставят оценку'],
 cleaner:['Приходите на принятые уборки','Сдавайте отчёт с фото с первого раза','Отвечайте на предложения']
});
const r=StyleSheet.create({
 box:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:R.md,borderWidth:1,borderColor:C.line,backgroundColor:C.surfaceAlt},
 excellent:{backgroundColor:C.successSoft,borderColor:C.successSoft},
 plain:{backgroundColor:C.surface,borderWidth:0,borderTopWidth:StyleSheet.hairlineWidth,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:C.line,borderRadius:0,paddingHorizontal:0},
 attentionLabel:{color:C.warning},
 attention:{backgroundColor:C.warningSoft,borderColor:C.warningLine},
 score:{minWidth:64,height:44,paddingHorizontal:8,borderRadius:R.sm,backgroundColor:C.surface,alignItems:'center',justifyContent:'center'},
 scoreText:{fontSize:F.subtitle[0],lineHeight:F.subtitle[1],fontWeight:'600',color:C.ink},
 text:{flex:1,minWidth:0,gap:2},
 title:{fontSize:F.caption[0],lineHeight:F.caption[1],color:C.muted},
 label:{fontSize:F.body[0],lineHeight:F.body[1],fontWeight:'600',color:C.ink},
 facts:{fontSize:F.label[0],lineHeight:F.label[1],color:C.inkSoft},
 idOk:{color:C.success,fontWeight:'600'},
 idNo:{color:C.warning},
 chip:{paddingHorizontal:8,borderRadius:R.full,overflow:'hidden',backgroundColor:C.warningSoft,fontSize:F.caption[0],lineHeight:F.caption[1],fontWeight:'600',color:C.ink},
 chipNew:{backgroundColor:C.accentSoft}
});
