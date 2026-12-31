import {t,dateText} from '../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,Text,Pressable} from 'react-native';
import {request} from './api';
import {Row,a} from './AccountRows';
import {s,C} from './styles';

type Suspect={userId:string;name:string;role:'owner'|'cleaner';score:number;signals:{cancels:number;stayed:number;contacts:number;jobs:number;reports?:number};warnings:number};

// The platform administrator: owners and cleaners who seem to take deals out of the service (lib/bypass-watch.ts).
// One card per person: the signs in plain words and one button for the next step of the offer —
// first warning, second warning, block.
export function BypassWatch({tint}:{tint?:string}){
 const [open,setOpen]=useState(false),[items,setItems]=useState<Suspect[]|null>(null),[busy,setBusy]=useState(''),[error,setError]=useState(''),[info,setInfo]=useState(''),[sure,setSure]=useState('');
 async function load(){setBusy('list');setError('');try{setItems((await request('/api/admin/bypass')).items||[]);}catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}}
 function toggle(){setOpen(v=>!v);if(!open&&!items)void load();}
 async function act(p:Suspect){
  if(busy)return;
  if(p.warnings>=2&&sure!==p.userId){setSure(p.userId);return;}
  setBusy(p.userId);setError('');setInfo('');
  try{
   const r=p.warnings>=2?await request('/api/admin/restrictions/decide',{userId:p.userId,action:'block',reason:t('Обход сервиса после двух предупреждений (оферта, раздел «Обход Сервиса»).')})
    :await request('/api/admin/bypass/warn',{userId:p.userId,warnings:p.warnings});
   setInfo(r?.message||t('Готово.'));setSure('');await load();
  }catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy('');}
 }
 const signs=(p:Suspect)=>[
  p.signals.stayed?t('Гости сказали, что жили по отменённой брони: {n}',{n:p.signals.stayed}):'',
  p.signals.cancels?t('Отмены подтверждённых броней: {n}',{n:p.signals.cancels}):'',
  p.signals.contacts?t('Попытки дать контакты в чате до срока: {n}',{n:p.signals.contacts}):'',
  p.signals.reports?t('Обращения и жалобы: просит платить или договариваться мимо сервиса: {n}',{n:p.signals.reports}):'',
  p.signals.jobs?(p.role==='owner'?t('Отмены уборок у одного исполнителя: {n}',{n:p.signals.jobs}):t('Отмены его уборок одним владельцем: {n}',{n:p.signals.jobs})):''
 ].filter(Boolean).join('\n');
 const step=(p:Suspect)=>p.warnings===0?t('Предупредить'):p.warnings===1?t('Второе предупреждение'):sure===p.userId?t('Точно заблокировать'):t('Заблокировать');
 return <>
  <Row icon="shield" tint={tint} title={t('Обход сервиса')} note={t('Кто похож на сделки мимо сервиса')} value={items?.length?String(items.length):undefined} open={open} onPress={toggle}/>
  {open&&<View style={a.body}>
   <Text style={s.meta}>{t('Признаки за 30 дней. После предупреждения счёт идёт заново. Шаги по оферте: предупреждение, второе предупреждение, блокировка.')}</Text>
   {busy==='list'&&!items&&<Text style={s.meta}>{t('Загружаем…')}</Text>}
   {items&&!items.length&&<Text style={s.meta}>{t('Сейчас никого нет.')}</Text>}
   {items?.map(p=><View style={s.card} key={p.userId+p.role}>
    <Text style={s.eventTitle}>{p.name} · {p.role==='owner'?t('владелец'):t('исполнитель')}</Text>
    <Text style={s.meta}>{signs(p)}{'\n'}{p.warnings?t('Предупреждений: {n}',{n:p.warnings}):t('Предупреждений не было')}</Text>
    <Pressable accessibilityRole="button" disabled={!!busy} onPress={()=>void act(p)} style={[s.button,p.warnings<2&&s.secondary,p.warnings>=2&&{backgroundColor:C.danger},!!busy&&s.disabled]}><Text style={[s.buttonText,p.warnings<2&&s.secondaryText]}>{busy===p.userId?t('Отправляем…'):step(p)}</Text></Pressable>
   </View>)}
   {!!info&&<Text style={s.meta}>{info}</Text>}
   {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>}
 </>;
}

// «Предупредить за обход» right in an issue, a complaint or a participant's card (Q-148): the administrator who just
// read «требует перевести всю сумму заранее» warns without looking the person up in «Обход сервиса».
// The server sends the next step (first or second warning); one tap, then the link rests.
// Q-703: from an issue or a complaint the link names the case (`source`): the server refuses a second warning for it,
// and the link opens as already used when the case was warned for before.
export function WarnBypassLink({userId,render,source,warned}:{userId:string;source?:string;warned?:boolean;render:(p:{title:string;disabled:boolean;onPress:()=>void})=>React.ReactNode}){
 const [state,setState]=useState<''|'busy'|'done'|'sure'>(''),[said,setSaid]=useState(''),[error,setError]=useState('');
 // Q-987: the link says how many warnings the person already has; the second one, the last before the block, asks again.
 const [had,setHad]=useState<{warnings:number;last:number}|null>(null);
 useEffect(()=>{let live=true;request('/api/admin/bypass/warnings?userId='+encodeURIComponent(userId)).then(r=>{if(live&&r)setHad({warnings:Number(r.warnings)||0,last:Number(r.last)||0});},()=>undefined);return()=>{live=false;};},[userId]);
 async function warn(){if(state==='busy'||state==='done')return;
  if(had&&had.warnings===1&&state!=='sure'){setState('sure');return;}
  setState('busy');setError('');
  try{const r=await request('/api/admin/bypass/warn',source?{userId,source}:{userId});setSaid(r?.message||t('Готово.'));setState('done');}
  catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));setState('');}}
 const full=!!had&&had.warnings>=2,when=had?.last?dateText(new Date(had.last*1000),{timeZone:'Asia/Almaty',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 const title=state==='busy'?t('Отправляем…'):state==='done'||warned?t('Предупреждение отправлено'):full?t('Два предупреждения уже были'):state==='sure'?t('Точно: второе, последнее перед блокировкой'):had?.warnings===1?t('Второе предупреждение'):t('Предупредить за обход');
 return <>{!!had?.warnings&&state!=='done'&&<Text style={s.meta}>{t('Уже предупреждён: {n} · {when}',{n:had.warnings,when})}</Text>}{render({title,disabled:state==='busy'||state==='done'||!!warned||full,onPress:()=>void warn()})}
  {state==='sure'&&<Text style={s.meta}>{t('После второго предупреждения следующее нарушение — блокировка. Нажмите ещё раз, чтобы отправить.')}</Text>}
  {!!said&&<Text style={s.meta}>{said}</Text>}{!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}</>;
}

