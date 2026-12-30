import React,{useEffect,useState} from 'react';
import {Image,Modal,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {JobPhotos} from './JobPhotos';
import {SwipeConfirm} from './SwipeConfirm';
import {t} from '../../lib/i18n';
import {menuIcons,type MenuIcon} from './AccountRows';
import {C,type} from './styles';
import {T} from './tokens';

// «Проблема» during a cleaning (concept of 2026-11-25, Messenger and talabat): a short list of what usually goes
// wrong, one tap sends it to the owner as an issue (the AI administrator watches the answer). «Другое» asks for words.
// The text sent is the owner's notice, so it is written in full; the list shows the short name.
// ask: the item needs the cleaner's words (what is broken and where), so it opens the field prefilled instead of sending (Q-321).
export const JOB_PROBLEMS:{key:string;title:string;issue:string;icon:MenuIcon;ask?:boolean}[]=[
 {key:'access',title:'Не могу попасть в жильё',issue:'Не могу попасть в жильё: нет ключей или код не подходит.',icon:'key'},
 {key:'guests',title:'Гости ещё не выехали',issue:'Гости ещё не выехали, начать уборку не могу.',icon:'users'},
 {key:'damage',title:'Поломка или ущерб',issue:'Поломка или ущерб: ',icon:'alert',ask:true},
 {key:'supplies',title:'Нет белья или средств',issue:'Нет чистого белья или средств для уборки.',icon:'briefcase'},
];

// D-090 (Q-941, agreed 2026-12-30): a reason that needs words opens its form in the same sheet over the report (it used to
// close the report and open a card «Есть проблема» over «Задание»): the reason is the head with «‹» back to the list, the
// field shows an example instead of the typed «Поломка или ущерб:», the photos are three cells, and one line says what
// happens next. The report stays underneath, the cleaning goes on.
export function JobProblem({visible,busy,onClose,onSend,onOther,jobId=''}:{visible:boolean;busy:boolean;onClose:()=>void;onSend:(issue:string)=>void;onOther:(preset?:string)=>void;jobId?:string}){
 const [form,setForm]=useState<null|{key:string;title:string;issue:string}>(null),[text,setText]=useState(''),[shots,setShots]=useState(0);
 useEffect(()=>{if(!visible){setForm(null);setText('');setShots(0);}},[visible]);
 const open=(key:string,title:string,issue:string)=>{if(!jobId){onOther(issue||undefined);return;}setForm({key,title,issue});setText('');};
 const row=(key:string,title:string,icon:MenuIcon,onPress:()=>void,last=false)=><Pressable key={key} accessibilityRole="button" accessibilityLabel={title} disabled={busy} onPress={onPress} style={({pressed})=>[p.row,last&&p.last,(pressed||busy)&&p.dim]}>
  <Image source={menuIcons[icon]} style={p.icon} accessibilityElementsHidden importantForAccessibility="no"/><Text style={p.rowText}>{title}</Text><Text style={p.chevron}>›</Text>
 </Pressable>;
 const own=text.trim(),issue=form?(form.issue+own+(shots?' '+t('Фото: {n}, в отчёте уборки.',{n:shots}):'')).slice(0,1500):'';
 return <Modal visible={visible} transparent animationType="slide" onRequestClose={()=>form?setForm(null):onClose()}>
  <Pressable accessibilityLabel={t('Закрыть')} onPress={onClose} style={p.shade}/>
  {form?<View style={[p.sheet,{gap:12}]} accessibilityViewIsModal>
   <View style={p.grab}/>
   <View style={p.head}><Pressable accessibilityRole="button" accessibilityLabel={t('Назад')} hitSlop={10} onPress={()=>setForm(null)} style={p.back}><Text style={p.backText}>‹</Text></Pressable>
    <Text accessibilityRole="header" style={[p.title,{flex:1,textAlign:'center'}]}>{t(form.title)}</Text><View style={p.back}/></View>
   <Text style={p.lead}>{t('Уборка идёт, продолжайте её.')}</Text>
   <TextInput accessibilityLabel={t('Что случилось?')} placeholder={form.key==='damage'?t('Что сломано и где? Например: «Течёт кран на кухне»'):t('Что случилось? Опишите коротко')} placeholderTextColor={C.muted} value={text} onChangeText={setText} maxLength={1300} multiline editable={!busy} style={p.field}/>
   {!!jobId&&<JobPhotos jobId={jobId} phase="damage" role="cleaner" title={t('Фото')} disabled={busy} limit={3} onCount={setShots} cells/>}
   <View style={p.next}><Image source={menuIcons.shield} style={p.nextIcon} accessibilityElementsHidden importantForAccessibility="no"/><Text style={[p.lead,{flex:1,marginBottom:0}]}>{t('Владелец получит сразу. Если он молчит, ИИ-администратор подключится сам.')}</Text></View>
   <SwipeConfirm label={t('Проведите: сообщить')} disabled={busy||own.length<3} onConfirm={()=>onSend(issue)}/>
  </View>
  :<View style={p.sheet} accessibilityViewIsModal>
   <View style={p.grab}/>
   <Text accessibilityRole="header" style={p.title}>{t('Что случилось?')}</Text>
   <Text style={p.lead}>{t('Владелец получит сразу, ИИ-администратор проследит за ответом.')}</Text>
   <View>{JOB_PROBLEMS.map(item=>row(item.key,t(item.title),item.icon,()=>item.ask?open(item.key,item.title,item.issue):onSend(item.issue)))}{row('other',t('Другое — написать'),'messages',()=>open('other','Другое',''),true)}</View>
  </View>}
 </Modal>;
}

const p=StyleSheet.create({
 shade:{flex:1,backgroundColor:'rgba(33,32,28,0.32)'},
 sheet:{paddingHorizontal:20,paddingTop:8,paddingBottom:32,gap:4,borderTopLeftRadius:T.radius.xl,borderTopRightRadius:T.radius.xl,backgroundColor:C.surface},
 grab:{alignSelf:'center',width:40,height:4,borderRadius:T.radius.full,backgroundColor:C.lineStrong,marginBottom:12},
 title:{...type.subtitle,color:C.ink,fontWeight:'600'},
 lead:{...type.label,color:C.muted,marginBottom:8},
 row:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,borderBottomWidth:1,borderBottomColor:C.line},
 last:{borderBottomWidth:0},
 icon:{width:22,height:22,tintColor:C.ink},
 rowText:{...type.body,color:C.ink,flex:1},
 chevron:{...type.title,color:C.muted},
 dim:{opacity:.6},
 head:{flexDirection:'row',alignItems:'center'},back:{width:36,height:36,alignItems:'center',justifyContent:'center'},backText:{fontSize:28,lineHeight:32,color:C.ink},
 field:{minHeight:112,borderWidth:1.5,borderColor:C.ink,borderRadius:T.radius.md,padding:12,textAlignVertical:'top',...type.body,color:C.ink},
 next:{flexDirection:'row',gap:8,alignItems:'flex-start'},nextIcon:{width:18,height:18,tintColor:C.muted,marginTop:2},
});
