import {t} from '../../lib/i18n';
import React,{useState} from 'react';
import {Image,Pressable,Text,TextInput,View} from 'react-native';
import {menuIcons,type MenuIcon} from './AccountRows';
import {JOB_PROBLEMS} from './JobProblem';
import {SwipeConfirm} from './SwipeConfirm';
import {SheetPane} from './PopSheet';
import {JobPhotos} from './JobPhotos';
import {money} from './model';
import {s,C} from './styles';

// The forms of a booking's or a cleaning's card that were questions in the AI chat until 2026-11-28: each is a sheet
// of its own over the card (as «Создать уборку», PR #281), the words typed in one field, the send by a swipe.

// «Есть проблема»: what happened, to the other side of the booking or the cleaning; the AI administrator follows the answer.
// preset: the start of the text (a quick problem that still needs words, Q-321); choices: the cleaner's quick list before
// the start too, a tap puts its text in the field (Q-323). A prefix alone is not a message.
// reply (Q-726): the answer to the other side's complaint, with its own words and the cleaner's own photos.
export function IssueForm({lead,busy,onSubmit,preset='',choices=false,photoJob='',reply=false}:{lead:string;busy:boolean;onSubmit:(issue:string)=>void;preset?:string;choices?:boolean;photoJob?:string;reply?:boolean|'guest'}){
 const [text,setText]=useState(preset),[shots,setShots]=useState(0);
 if(choices)return <IssueChoices lead={lead} busy={busy} onSubmit={onSubmit} preset={preset} photoJob={photoJob}/>;
 const own=text.trim(),bare=JOB_PROBLEMS.some(p=>p.ask&&own===p.issue.trim());
 return <SheetPane style={{gap:12}} footer={<SwipeConfirm label={reply?t('Проведите: отправить ответ'):t('Проведите: сообщить о проблеме')} disabled={busy||own.length<3||bare} onConfirm={()=>onSubmit((own+(shots?' '+t('Фото: {n}, в отчёте уборки.',{n:shots}):'')).slice(0,1500))}/>}>
  <Text style={s.text}>{lead}</Text>
  <TextInput accessibilityLabel={reply==='guest'?t('Ваш ответ гостю'):reply?t('Ваш ответ владельцу'):t('Что случилось?')} placeholder={reply==='guest'?t('Ваш ответ гостю'):reply?t('Ваш ответ владельцу'):t('Что случилось?')} placeholderTextColor={C.muted} value={text} onChangeText={setText} maxLength={1500} multiline style={[s.field,{minHeight:96,textAlignVertical:'top'}]} editable={!busy} autoFocus/>
  {!!photoJob&&<JobPhotos jobId={photoJob} phase="damage" role="cleaner" title={reply?t('Ваши фото, если есть'):t('Фото, если есть')} disabled={busy} limit={3} onCount={setShots}/>}
 </SheetPane>;
}
// D-018: the reasons as a list with line icons and a round mark (Dott, DoorDash), «Другое» last, one field for the
// details, who sees it over the swipe. A reason that needs words (damage) waits for them.
function IssueChoices({lead,busy,onSubmit,preset,photoJob}:{lead:string;busy:boolean;onSubmit:(issue:string)=>void;preset:string;photoJob:string}){
 const start=JOB_PROBLEMS.find(p=>preset&&p.issue===preset)?.key||(preset?'other':'');
 const [pick,setPick]=useState(start),[details,setDetails]=useState(start==='other'?preset:''),[shots,setShots]=useState(0);
 const item=JOB_PROBLEMS.find(p=>p.key===pick),more=details.trim();
 const issue=item?(item.ask?item.issue+more:[item.issue,more].filter(Boolean).join(' ')):more;
 const ready=!!pick&&issue.trim().length>=3&&!(item?.ask&&!more)&&!(pick==='other'&&!more);
 const rows:[string,string,MenuIcon][]=[...JOB_PROBLEMS.map(p=>[p.key,t(p.title),p.icon] as [string,string,MenuIcon]),['other',t('Другое'),'messages']];
 return <SheetPane style={{gap:8}} footer={<View style={{gap:8}}><Text style={[s.meta,{textAlign:'center'}]}>{t('Увидят владелец и администратор сервиса')}</Text><SwipeConfirm label={t('Проведите: сообщить о проблеме')} disabled={busy||!ready} onConfirm={()=>onSubmit((issue.trim()+(shots?' '+t('Фото: {n}, в отчёте уборки.',{n:shots}):'')).slice(0,1500))}/></View>}>
  <Text accessibilityRole="header" style={[s.eventTitle,{marginBottom:4}]}>{t('Что случилось?')}</Text>
  {!!lead&&<Text style={s.meta}>{lead}</Text>}
  <View accessibilityRole="radiogroup">{rows.map(([key,title,icon])=>{const on=pick===key;return <Pressable key={key} accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{checked:on,disabled:busy}} disabled={busy} onPress={()=>setPick(key)} style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:12,minHeight:56,borderBottomWidth:1,borderBottomColor:C.line},pressed&&{opacity:.7}]}>
   <Image source={menuIcons[icon]} style={{width:20,height:20,tintColor:C.ink}} accessibilityElementsHidden importantForAccessibility="no"/>
   <Text style={[s.text,{flex:1},on&&{fontWeight:'600'}]}>{title}</Text>
   <View style={{width:24,height:24,borderRadius:12,borderWidth:2,borderColor:on?C.ink:C.lineStrong,alignItems:'center',justifyContent:'center'}}>{on&&<View style={{width:12,height:12,borderRadius:8,backgroundColor:C.ink}}/>}</View>
  </Pressable>;})}</View>
  <Text style={[s.meta,{fontWeight:'600',marginTop:8}]}>{t('ПОДРОБНОСТИ')}</Text>
  <TextInput accessibilityLabel={t('Подробности')} placeholder={item?.ask||pick==='other'?t('Что и где, обязательно'):t('Подробности, если нужно')} placeholderTextColor={C.muted} value={details} onChangeText={setDetails} maxLength={1400} multiline style={[s.field,{minHeight:72,textAlignVertical:'top'}]} editable={!busy}/>
  {/* D-018: a photo of what happened, during the cleaning (the photos go into the report as «damage», the owner sees them). */}
  {!!photoJob&&<JobPhotos jobId={photoJob} phase="damage" role="cleaner" title={t('Фото, если есть')} disabled={busy} limit={3} onCount={setShots}/>}
 </SheetPane>;
}

// «Удержать часть депозита»: how much and why; the guest sees both.
export function KeepDepositForm({balance,busy,onSubmit}:{balance:number;busy:boolean;onSubmit:(body:{amount:number;reason:string})=>void}){
 const [amount,setAmount]=useState(''),[reason,setReason]=useState('');
 const sum=Math.round(Number(amount.replace(/\D/g,''))||0),valid=sum>=1&&sum<=balance&&reason.trim().length>=3;
 return <SheetPane style={{gap:12}} footer={<SwipeConfirm label={sum>0?t('Проведите: удержать {v}',{v:money(sum)}):t('Проведите: удержать')} disabled={busy||!valid} onConfirm={()=>onSubmit({amount:sum,reason:reason.trim()})}/>}>
  <Text style={s.meta}>{t('Депозит: {v}',{v:money(balance)})}</Text>
  <View style={{gap:4}}><Text style={s.fieldLabel}>{t('Удержать, ₸')}</Text><TextInput accessibilityLabel={t('Удержать, ₸')} placeholder="0" placeholderTextColor={C.muted} value={amount} onChangeText={v=>setAmount(v.replace(/\D/g,'').slice(0,9))} keyboardType="number-pad" style={s.field} editable={!busy}/></View>
  {sum>balance&&<Text accessibilityRole="alert" style={s.error}>{t('Не больше {v}.',{v:money(balance)})}</Text>}
  <View style={{gap:4}}><Text style={s.fieldLabel}>{t('Причина')}</Text><TextInput accessibilityLabel={t('Причина')} placeholder={t('Что повреждено или пропало')} placeholderTextColor={C.muted} value={reason} onChangeText={setReason} maxLength={1000} multiline style={[s.field,{minHeight:80,textAlignVertical:'top'}]} editable={!busy}/></View>
  <Text style={s.meta}>{t('Гость увидит сумму и причину.')}</Text>
 </SheetPane>;
}
