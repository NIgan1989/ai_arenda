import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {stayPath,stayQuestions} from '../../lib/stay-path';
import {C,type} from './styles';
import {T} from './tokens';
import type {Row} from './model';

// «Этапы брони» (the tester's notes of 2026-11-29; the owner asked for a business tone the same day): the guest sees the whole way of a booking at once, the step
// they are on in bold with what to do, the others in one quiet line each. Words: lib/stay-path.ts.
// 2026-12-01: the tester could not read the next steps (cut to one line with «…»). Every next step opens by a tap; the current one is open,
// a passed one is a quiet line (guest audit 2026-12-02: «Подтверждение» opened into «Бронь подтверждена.»).
export function StayPath({booking,now}:{booking:Row;now:number}){
 const steps=stayPath(booking,now),[open,setOpen]=useState<string[]>([]);
 if(!steps.length)return null;
 return <View accessibilityLabel={t('Этапы брони')} style={p.box}><Text accessibilityRole="header" style={p.head}>{t('Этапы брони')}</Text>{steps.map((step,i)=>{const on=step.state==='now',done=step.state==='done',shown=on||open.includes(step.id);
  return <Pressable key={step.id} accessibilityRole="button" accessibilityState={{expanded:shown}} disabled={on||done} onPress={()=>setOpen(v=>v.includes(step.id)?v.filter(x=>x!==step.id):[...v,step.id])} style={({pressed})=>[p.row,pressed&&{opacity:.7}]}><View style={p.rail}><View style={[p.dot,done&&p.dotDone,on&&p.dotNow]}>{done?<Text style={p.tick}>✓</Text>:<Text style={[p.num,on&&p.numNow]}>{i+1}</Text>}</View>{i<steps.length-1&&<View style={[p.line,done&&p.lineDone]}/>}</View><View style={p.words}><View style={p.titleRow}><Text style={[p.title,!on&&p.titleQuiet,p.grow]}>{step.title}</Text>{!on&&!done&&<Text style={[p.chevron,shown&&p.chevronUp]}>⌄</Text>}</View>{shown&&<Text style={on?p.note:p.noteOpen}>{step.note}</Text>}</View></Pressable>;})}</View>;
}

// «Как проходит заселение» on the page of a home: one row that opens the answers to the questions guests ask.
export function StayQuestions({property}:{property:Row}){
 const [open,setOpen]=useState(false),items=stayQuestions(property);
 return <View style={p.faq}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={({pressed})=>[p.faqHead,pressed&&{opacity:.7}]}><Text style={p.faqTitle}>{t('Как проходит заселение')}</Text><Text style={[p.chevron,open&&p.chevronUp]}>⌄</Text></Pressable>{open&&items.map(item=><View key={item.q} style={p.faqItem}><Text style={p.faqQ}>{item.q}</Text><Text style={p.faqA}>{item.a}</Text></View>)}</View>;
}

const p=StyleSheet.create({
 box:{marginTop:12,padding:16,borderRadius:T.radius.lg,backgroundColor:C.surfaceAlt,gap:2},
 head:{...type.label,color:C.ink,fontWeight:'600',marginBottom:8},
 row:{flexDirection:'row',gap:12},
 rail:{alignItems:'center',width:24},
 dot:{width:24,height:24,borderRadius:12,borderWidth:1.5,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},
 dotNow:{borderColor:C.accent,backgroundColor:C.accent},
 dotDone:{borderColor:C.success,backgroundColor:C.success},
 num:{...type.caption,color:C.muted,fontWeight:'600'},numNow:{color:C.onAccent},
 tick:{...type.caption,color:C.onAccent,fontWeight:'700'},
 line:{flex:1,width:1.5,minHeight:12,backgroundColor:C.lineStrong,marginVertical:2},lineDone:{backgroundColor:C.success},
 words:{flex:1,minWidth:0,paddingBottom:12},
 title:{...type.body,color:C.ink,fontWeight:'600'},titleQuiet:{color:C.inkSoft,fontWeight:'500'},
 note:{...type.label,color:C.inkSoft,marginTop:2},noteOpen:{...type.label,color:C.muted,marginTop:2},
 titleRow:{flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1},
 faq:{marginTop:12,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 faqHead:{flexDirection:'row',alignItems:'center',minHeight:T.control.touch,paddingTop:8},
 faqTitle:{...type.body,flex:1,color:C.ink,fontWeight:'600'},
 chevron:{...type.label,color:C.muted},chevronUp:{transform:[{rotate:'180deg'}]},
 faqItem:{paddingVertical:8,gap:2},faqQ:{...type.label,color:C.ink,fontWeight:'600'},faqA:{...type.label,color:C.inkSoft},
});
