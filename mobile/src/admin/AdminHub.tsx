import {forms,plural,t} from '../../../lib/i18n';
import {issueTitle} from '../../../lib/issue-text';
import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Switch,Linking} from 'react-native';
import {request} from '../api';
import {Group,Btn,a,RowIcon,type MenuIcon} from '../AccountRows';
import {SwipeConfirm} from '../SwipeConfirm';
import {BypassWatch} from '../BypassWatch';
import {AdminClasses} from '../AdminClasses';
import type {MenuHead} from '../AccountControl';
import {s,C,type} from '../styles';
import {T} from '../tokens';
import {dateSpan} from '../model';
import {useAdmin,Said,Loading,Tabs,Line,State,Stats,Note,Title,Link,Bottom,FormSheet,money,day,when,waited,span,roleName,type Row} from './kit';
import {Reviews,Review,Issues,Issue,Reports,Report,waitingReviews,waitingIssues,reviewMode,modeName,modeNote,type ReviewMode} from './AdminWork';
import {Users,User,Properties,Property} from './AdminPeople';
import {Revenue,Accounting,Finance,FinanceSettings,Costs} from './AdminMoney';

// «Управление сервисом» in the app (board mobbin/admin, 2026-11-26): the whole management of the site, page by page,
// in the sheet of the menu. The code from Telegram opens it (lib/admin-factor.ts); the home is one line of the state,
// what waits for the administrator in one list, and four sections. Every page puts its name and «‹» into the sheet's head.
export type Page={id:string;title:string;param?:Row};
export type Go=(page:Page)=>void;
const HOME:Page={id:'home',title:'Управление сервисом'};

// D-085: the parts of lib/runtime-health.ts that fail, in a word each.
// D-099: «2 проблемы в сервисе» as the title of the frame; what is wrong goes under it.
function healthCount(n:number){return forms(n,'проблема','проблемы','проблем')==='проблема'?t('{n} проблема в сервисе',{n}):forms(n,'проблема','проблемы','проблем')==='проблемы'?t('{n} проблемы в сервисе',{n}):t('{n} проблем в сервисе',{n});}
function healthProblems(run:Record<string,any>){const c=run?.checks||{};if(c.database&&c.database.ready===false)return [t('база')];
 return [c.scheduler&&(!c.scheduler.fresh||c.scheduler.hasError)?t('планировщик'):'',c.backup&&!c.backup.fresh?t('копии'):'',c.queue&&(c.queue.dead||c.queue.overdue||c.queue.expiredLeases)?t('фоновые задачи'):'',c.calendars?.stale?t('календари площадок'):'',c.delivery&&(c.delivery.dead||c.delivery.expiredLeases)?t('уведомления'):''].filter(Boolean);}
export function AdminHub({verified,onVerified,onHead,onExit}:{verified:boolean;onVerified:()=>void;onHead?:(head:MenuHead)=>void;onExit:()=>void}){
 const [stack,setStack]=useState<Page[]>([HOME]);
 const top=stack[stack.length-1];
 const back=()=>{if(stack.length>1)setStack(v=>v.slice(0,-1));else onExit();};
 const go:Go=page=>setStack(v=>[...v,page]);
 useEffect(()=>{onHead?.({title:t(verified?top.title:'Управление сервисом'),label:stack.length>1?t('Назад'):t('Назад в меню'),back});},[top,verified]); // eslint-disable-line react-hooks/exhaustive-deps
 if(!verified)return <AdminCode onVerified={onVerified}/>;
 const p=top.param||{},props={go,back};
 switch(top.id){
  case 'work':return <WorkGroup {...props}/>;
  case 'people':return <PeopleGroup {...props}/>;
  case 'money':return <MoneyGroup {...props}/>;
  case 'settings':return <SettingsGroup {...props}/>;
  case 'reviews':return <Reviews {...props} start={p.tab}/>;
  // A key per review (Codex PR #405): «Следующая выбранная» opens a fresh page, not the decided one with its state.
  case 'review':return <Review key={String(p.id||p.user_id||'')} review={p} {...props}/>;
  case 'issues':return <Issues {...props}/>;
  case 'issue':return <Issue ticket={p} {...props}/>;
  case 'reports':return <Reports {...props} start={p.tab}/>;
  case 'report':return <Report report={p} {...props}/>;
  case 'users':return <Users {...props}/>;
  case 'today':return <Today kind={p.kind==='jobs'?'jobs':'requests'} {...props}/>;
  case 'user':return <User user={p} {...props}/>;
  case 'properties':return <Properties {...props}/>;
  case 'property':return <Property place={p} {...props}/>;
  case 'revenue':return <Revenue {...props}/>;
  case 'accounting':return <Accounting {...props} month={p.month}/>;
  case 'finance':return <Finance {...props}/>;
  case 'finance-settings':return <FinanceSettings {...props}/>;
  case 'costs':return <Costs {...props}/>;
  case 'signal':return <SignalCase signal={p} {...props}/>;
  case 'policy':return <Policy/>;
  case 'health':return <Health/>;
  case 'admins':return <Admins/>;
  case 'promos':return <Promos {...props}/>;
  case 'promo':return <Promo code={String(p.code||'')}/>;
  default:return <Home {...props}/>;
 }
}

// The code from Telegram in its own sheet: six cells, one button; the session is confirmed for 8 hours.
function AdminCode({onVerified}:{onVerified:()=>void}){
 const [sent,setSent]=useState(false),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[info,setInfo]=useState('');
 async function send(){if(busy)return;setBusy(true);setError('');try{const d=await request('/api/admin-factor',{action:'send'});setSent(true);setInfo(d?.testCode?t('{message} Код: {testCode}',{message:d.message,testCode:d.testCode}):d?.message||t('Код отправлен.'));}catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy(false);}}
 async function verify(){if(busy)return;setBusy(true);setError('');try{await request('/api/admin-factor',{action:'verify',code});onVerified();}catch(e){setError(e instanceof Error&&e.message?e.message:t('Не получилось.'));}finally{setBusy(false);}}
 return <View>
  <Title title={t('Код из Telegram')} note={t('Вход действует 8 часов на этом телефоне.')}/>
  {sent?<>
   <Pressable accessible={false} style={h.cells}>{[0,1,2,3,4,5].map(i=><View key={i} style={[h.cell,i===code.length&&h.cellOn]}><Text style={h.cellText}>{code[i]||''}</Text></View>)}
    <TextInput accessibilityLabel={t('Код из Telegram')} value={code} onChangeText={v=>setCode(v.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" textContentType="oneTimeCode" autoFocus maxLength={6} style={h.hidden}/></Pressable>
   <Btn title={busy?t('Проверяем…'):t('Войти')} disabled={busy||code.length!==6} onPress={()=>void verify()}/>
   <Link title={t('Прислать код ещё раз')} disabled={busy} onPress={()=>void send()}/>
  </>:<Btn title={busy?t('Отправляем…'):t('Прислать код в Telegram')} disabled={busy} onPress={()=>void send()}/>}
  {!!info&&<Text style={[s.meta,{marginTop:12}]}>{info}</Text>}
  <Said error={error}/>
 </View>;
}

function Home({go}:{go:Go}){
 const o=useAdmin('overview'),r=useAdmin('reviews'),g=useAdmin('governance'),m=useAdmin('reports'),w=useAdmin('waiting'),idq=useAdmin('identity');
 const [all,setAll]=useState(false),[tests,setTests]=useState(false),[showTwins,setShowTwins]=useState(false),[pick,setPick]=useState<'all'|'checks'|'signals'>('all');
 if(!o.data)return <Loading error={o.error}/>;
 const c=o.data.counts||{},run=o.data.runtime||{},money_=o.data.money;
 const reviews:Row[]=r.data?waitingReviews(r.data):[],issues:Row[]=g.data?waitingIssues(g.data):[],reports:Row[]=m.data?.queue||[];
 const testSignals:Row[]=w.data?.testSignals||[];
 const signals:Row[]=w.data?.signals||[],wc:Row=w.data?.waiting||{},ids:Row[]=(idq.data?.queue||[]).filter((x:Row)=>!x.synthetic);
 const twins=signals.filter(x=>x.kind==='photo-twins'),calm=signals.filter(x=>!x.urgent);
 const now=Date.now()/1000;
 // D-099: while nothing is earned «Деньги» says the month's costs in black, not a red «−210 400 ₸» (as D-095).
 const items:{key:string;at:number;line:React.ReactNode;group?:'checks'|'signals'}[]=[
  // Q-825: the server sends the people waiting now first; the repeated photos are one folded line, not thirty.
  ...signals.filter(x=>x.kind!=='photo-twins').map(x=>({key:'s'+x.id,at:0,group:'signals' as const,line:<Signal key={'s'+x.id} signal={x} busy={w.busy} onOpen={()=>go({id:'signal',title:signalTitle(x.kind),param:x})} onDone={()=>void w.save('signals/done',{id:x.id})}/>})),
  // D-065: the repeated photos are one row «Фото повторяют другие · 30» with «Список» and, under it, «Понятно все».
  ...(twins.length?[{key:'twins',at:0,group:'signals' as const,line:<View key="twins"><Line icon="camera" title={t('Фото повторяют другие · {n}',{n:twins.length})} note={twins.length>1?t('{n} объектов · проверьте при случае',{n:twins.length}):twins[0].body} cta={showTwins?t('Свернуть'):t('Список')} onPress={()=>setShowTwins(v=>!v)}/>{twins.length>1&&<Pressable accessibilityRole="button" accessibilityLabel={t('Понятно все повторы фото · {n}',{n:twins.length})} disabled={w.busy} onPress={()=>void w.save('signals/done',{all:true,kind:'photo-twins'})} hitSlop={8} style={({pressed})=>[h.allDone,pressed&&{opacity:.6}]}><Text style={h.allDoneText}>{t('Понятно все')}</Text></Pressable>}</View>},
   ...(showTwins?twins.map(x=>({key:'t'+x.id,at:0,group:'signals' as const,line:<Signal key={'tw'+x.id} signal={x} busy={w.busy} onOpen={()=>go({id:'signal',title:signalTitle(x.kind),param:x})} onDone={()=>void w.save('signals/done',{id:x.id})}/>})):[])]:[]),
  ...(wc.charges?[{key:'charges',at:0,group:'signals' as const,line:<Line key="charges" icon="alert" dot="red" title={t('Списание без ответа банка')} note={t('Проверьте в банке и отметьте, прошло ли')} value={String(wc.charges)} onPress={()=>go({id:'revenue',title:'Доход и балансы'})}/>}]:[]),
  ...(money_?.overdue?[{key:'taxes',at:0,line:<Line key="taxes" icon="file" dot="red" title={t('Просрочен налог')} note={t('Бухгалтерия · {v}',{v:money(money_.overdue)})} onPress={()=>go({id:'accounting',title:'Бухгалтерия'})}/>}]:[]),
  // D-047: each waiting line is a cover or an icon, «что · ждёт 12 мин · …»; D-085 (2026-12-29): the whole row opens (›), no dark «Открыть» in each.
  ...issues.map(x=>({key:'i'+x.issue_id,at:0,line:<Line key={'i'+x.issue_id} icon="messages" dot={(x.priority==='urgent'&&!x.answered)||(x.deadline<=now&&!x.answered)?'red':undefined} title={x.description?issueTitle(String(x.description)).slice(0,60):x.property_title} note={[x.priority==='urgent'?t('срочно'):t('обращение'),waited(x.created_at,now),(x.deadline<=now&&!x.answered)?t('срок прошёл'):x.answered?t('ответили · ждёт решения'):t('ответить до {v}',{v:when(x.deadline)})].filter(Boolean).join(' · ')}  onPress={()=>go({id:'issue',title:'Обращение',param:{...x,currentUserId:g.data?.currentUserId}})}/>})),
  // An ID sent for a look (lib/identity-docs.ts): it opens on its own page with «Принять» and «Отклонить с замечанием».
  ...ids.map(x=>({key:'d'+x.user_id,at:1,group:'checks' as const,line:<Line key={'d'+x.user_id} icon="user" title={x.name||t('Участник')} note={/* Q-903: the queue gives `since`, the time the photos came; Q-900: a second try says «повторно» and opens with the last remark */[x.refusal||x.refused_at?t('удостоверение повторно'):t('удостоверение'),waited(x.since||x.created_at||x.submitted_at,now),t('фото: {n}',{n:x.photos})].filter(Boolean).join(' · ')} onPress={()=>go({id:'review',title:'Удостоверение',param:{identity:true,refusal:x.refusal,refused_at:x.refused_at,user_id:x.user_id,name:x.name,roles:x.roles}})}/>})),
  ...reviews.map(x=>({key:'r'+x.id,at:1,group:'checks' as const,line:<Line key={'r'+x.id} icon={x.role==='owner'?'building':'user'} thumb={x.role==='owner'&&x.property_id?{propertyId:x.property_id,photoId:x.cover||undefined}:undefined} title={x.role==='owner'?(x.title||t('Жильё')):x.name} note={[x.role==='owner'?t('объект'):t('исполнитель'),waited(x.created_at,now),reviewSummary(x)].filter(Boolean).join(' · ')} onPress={()=>go({id:'review',title:'Проверка',param:x})}/>})),
  ...reports.map(x=>({key:'p'+x.id,at:2,line:<Line key={'p'+x.id} icon="flag" title={x.target_kind==='ai'?t('Ответ ИИ-администратора'):t('Сообщение в чате')} note={[t('жалоба'),waited(x.created_at,now),t('причина: {v}',{v:x.reason})].filter(Boolean).join(' · ')} onPress={()=>go({id:'report',title:'Жалоба',param:x})}/>})),
 ];
 // D-065: chips «Ждут вас / Проверки / Сигналы» over the list; three rows at first, so the sections stay on the first screen.
 const checks=items.filter(i=>i.group==='checks').length,signalCount=signals.length+(wc.charges?1:0);
 const picked=pick==='all'?items:items.filter(i=>i.group===pick),shown=all?picked:picked.slice(0,3);
 return <View>
  {/* D-099 (2027-01-02, agreed): a problem of the service comes first in its frame, then what waits for you, then the day's numbers. */}
  {/* D-085: not «Нужна проверка», but what is wrong: «Состояние сервиса · копии, фоновые задачи». */}<State ok={!!run.ok} title={run.ok?t('Сервис работает'):healthProblems(run).length?healthCount(healthProblems(run).length):t('Нужна проверка')} note={(run.ok?'':healthProblems(run).length?healthProblems(run).join(', ')+' · ':'')+t('проверено в {v}',{v:when(run.serverTime||now).split(', ').pop()||''})} action={run.ok?undefined:{title:t('Открыть'),onPress:()=>go({id:'health',title:'Состояние сервиса'})}}/>
  {items.length>0&&<Tabs items={[['all',t('Ждут вас'),items.length],['checks',t('Проверки'),checks],['signals',t('Сигналы'),signalCount]]} value={pick} onChange={v=>{setPick(v);setAll(false);}}/>}
  <Group>
   {picked.length?shown.map(i=>i.line):<Line icon="check" title={pick==='all'?t('Ждут вас · 0'):t('Всё спокойно')} note={pick==='all'?t('Спорных заявок, удостоверений, срочных обращений, жалоб и сигналов нет.'):t('Здесь пусто.')}/>}
  </Group>
  {picked.length>3&&<Link title={all?t('Свернуть'):t('Показать все {n}',{n:picked.length})} onPress={()=>setAll(v=>!v)}/>}
  {/* Q-825: «Убрать все» never takes a person waiting right now: those close by their own «Понятно» or by the step done. */}
  {calm.length>1&&<Link title={calm.length<signals.length?t('Убрать несрочные сигналы · {n}',{n:calm.length}):t('Убрать все сигналы · {n}',{n:calm.length})} disabled={w.busy} onPress={()=>void w.save('signals/done',{all:true})}/>}
  {/* Signals about the test world (0123_admin_test_signals.sql): folded, no push, not counted in «Ждут вас». */}
  {testSignals.length>0&&<Group space><Line icon="alert" title={t('Сигналы по тестовым · {n}',{n:testSignals.length})} note={t('Без пуша, в «Ждут вас» не входят')} value={tests?t('Свернуть'):t('Показать')} onPress={()=>setTests(v=>!v)}/>
   {tests&&testSignals.map(x=><Signal key={'t'+x.id} signal={x} busy={w.busy} onOpen={()=>go({id:'signal',title:signalTitle(x.kind),param:x})} onDone={()=>void w.save('signals/done',{id:x.id})}/>)}</Group>}
  {tests&&testSignals.length>1&&<Link title={t('Убрать все тестовые сигналы · {n}',{n:testSignals.length})} disabled={w.busy} onPress={()=>void w.save('signals/done',{all:true,test:true})}/>}
  <Said error={w.error}/>
  {!!o.data.today&&<Text accessibilityRole="header" style={h.section}>{t('Сегодня')}</Text>}
  {!!o.data.today&&<Stats items={[{label:t('Новые люди'),value:o.data.today.people,note:t('за сегодня'),onPress:()=>go({id:'users',title:'Люди'})},{label:t('Заявки'),value:o.data.today.requests,note:t('{n} подтв.',{n:o.data.today.confirmed}),onPress:()=>go({id:'today',title:'Заявки за сегодня',param:{kind:'requests'}})},{label:t('Уборки'),value:o.data.today.unassigned,note:t('без исполнителя'),warn:true,onPress:()=>go({id:'today',title:'Уборки без исполнителя',param:{kind:'jobs'}})}]}/>}
  <Group title={t('Разделы')}>
   <Line icon="shield" title={t('Работа')} note={t('Проверки, обращения, жалобы')} count={reviews.length+ids.length+issues.length+reports.length} onPress={()=>go({id:'work',title:'Работа'})}/>
   <Line icon="users" title={t('Участники')} note={c.testUsers?t('Настоящие · ещё {n} тестовых',{n:c.testUsers}):t('Люди, жильё, промокоды, обход')} value={String(c.users||0)} onPress={()=>go({id:'people',title:'Участники'})}/>
   <Line icon="wallet" title={t('Деньги')} note={wc.charges?t('Списание без ответа банка'):money_?.overdue?t('Просрочен налог'):t('Доход, бухгалтерия, финансист')} value={money_?(/* Q-1037: as «Деньги» says it (D-095): no income yet = the month's costs without a minus. */money_.revenue<=0&&money_.expenses<0?t('расходы {v}',{v:money(-money_.expenses)}):money(money_.net)):undefined} count={(Number(wc.charges)||0)+(money_?.overdue?1:0)} onPress={()=>go({id:'money',title:'Деньги'})}/>
   <Line icon="sliders" title={t('Настройки')} note={t('Правила допуска, состояние, администраторы')} onPress={()=>go({id:'settings',title:'Настройки'})}/>
  </Group>
 </View>;
}
// A signal of the autopilot (lib/owner-silence.ts, lib/overdue-cleaning.ts…): its own words, the time, «Понятно».
// Q-827: «door-wait» is the cleaner at the door (the guest has not left), not a guest kept out.
const signalKinds:Row={'silence-checkin':'Гость ждёт заселения','silence-transfer':'Гость ждёт проверки оплаты','silence-report':'Отчёт об уборке ждёт владельца','silence-pay':'Исполнитель ждёт оплату','silence-checkout':'Выезд не подтверждён','overdue-job':'Уборка просрочена','photo-twins':'Фото повторяют другие объекты','door-wait':'Исполнитель ждёт у двери','refund-hold':'Возврат задержан','silence-deposit':'Гость ждёт депозит','silence-refund':'Гость ждёт возврат','stay-checkout':'Гость не выехал','stay-checkout-next':'Гость не выехал, ждёт следующий','charge-held':'Крупное списание ждёт участника','charge-limit':'Дневной предел списаний'};
const signalTitle=(kind:string)=>signalKinds[kind]||'Сигнал автопилота';
// Q-1047: a signal lives for days — today only the time, yesterday «вчера, 09:26», older the date with the time.
const almatyDay=(at:number)=>Math.floor((at+5*3600)/86400);
export function signalWhen(at:number,now=Date.now()/1000){
 if(!at)return '';
 const gap=almatyDay(now)-almatyDay(at),time=when(at).split(', ').pop()||'';
 return gap<=0?time:gap===1?t('вчера, {time}',{time}):when(at);
}
// Q-824: the row opens the booking or the cleaning with the people in it; «Понятно» stays on the right.
function Signal({signal,busy,onDone,onOpen}:{signal:Row;busy:boolean;onDone:()=>void;onOpen?:()=>void}){
 const title=t(signalTitle(signal.kind)),open=!!onOpen&&!!signal.entity;
 return <View accessible={false} style={[a.row,{alignItems:'flex-start'}]}>
  <Pressable accessibilityRole={open?'button':undefined} accessibilityLabel={title+'. '+signal.body} disabled={!open} onPress={onOpen} style={({pressed})=>[{flex:1,minWidth:0,flexDirection:'row',gap:12},pressed&&{opacity:.6}]}>
   <RowIcon icon="alert" tint={signal.urgent?C.danger:undefined}/><View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={a.title}>{title}</Text>{/* D-065: two lines a row, the rest when it is opened. */}<Text numberOfLines={open?1:undefined} style={a.note}>{/* Codex: a signal without its own page keeps its whole text. */}{[signalWhen(signal.created_at),signal.body].filter(Boolean).join(' · ')}</Text></View>
  </Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Понятно')+': '+title} disabled={busy} onPress={onDone} hitSlop={8} style={({pressed})=>[{paddingLeft:12,paddingVertical:4},pressed&&{opacity:.6}]}><Text style={[a.title,{fontWeight:'600'}]}>{t('Понятно')}</Text></Pressable></View>;
}
// Q-824: the signal opened: where, when, which step, then the owner, the guest and the cleaner, each with «Позвонить»
// and «Написать» (SMS) — the guest was already told «С вами свяжутся».
const caseRole:Row={owner:'Владелец',guest:'Гость',cleaner:'Исполнитель'};
function SignalCase({signal,go,back}:{signal:Row;go:Go;back:()=>void}){
 const c=useAdmin('signal?'+new URLSearchParams({id:String(signal.id||'')}).toString()),w=useAdmin('waiting');
 if(!c.data)return <Loading error={c.error}/>;
 const d=c.data,b:Row|null=d.booking,j:Row|null=d.job,place:Row|null=d.place;
 // Q-1047: «26 дек., 09:26 – 27 дек., 12:00», not the time of the start twice.
 const range=(x:Row)=>dateSpan(Number(x.start),Number(x.end));
 // Q-1043: the status first — a cancelled booking is about the refund and the pause, a finished one about the deposit,
 // an accepted cleaning about the cleaner's pay.
 const refundStep=(x:Row)=>[t('отменена'),Number(x.refund_left)>0?t('к возврату {sum}',{sum:money(Number(x.refund_left))}):x.refund_recorded_at?t('возврат отмечен'):'',x.owner_hold?t('пауза владельца стоит'):d.kind==='refund-hold'?t('пауза снята'):''].filter(Boolean).join(' · ');
 const depositLeft=(x:Row)=>x.deposit_status==='owner_verified'&&!x.deposit_returned_at?Math.max(0,Number(x.deposit_paid??x.deposit)-Number(x.deposit_back||0)-Number(x.deposit_kept||0)):0;/* Codex #449: a partial return is already off, as in lib/owner-silence.ts. */
 const jobPay=(x:Row)=>x.settled_at||x.payment_received_at||Number(x.fee)-Number(x.paid||0)<=0?t('принята · оплата отмечена'):t('принята · оплата {sum} не отмечена',{sum:money(Math.max(0,Number(x.fee)-Number(x.paid||0)))});
 const step=b?(['cancelled','expired'].includes(b.status)?refundStep(b):b.status==='completed'&&depositLeft(b)>0?t('гость выехал · депозит {sum} не отмечен',{sum:money(depositLeft(b))}):b.actual_checkout?t('гость выехал'):b.checkout_reported_at?t('гость сообщил о выезде'):b.actual_checkin?t('гость заселён'):b.checkin_reported_at?t('гость на месте, не заселён'):b.payment_status==='owner_verified'?t('оплата проверена'):t('ждёт заселения')):j?(j.status==='completed'?jobPay(j):j.status==='cancelled'?t('уборка отменена'):j.submitted_at?t('отчёт сдан'):j.started_at?t('уборка идёт'):j.arrived_at?t('исполнитель у двери'):j.assigned_to?t('исполнитель назначен'):t('исполнителя нет')):'';
 const digits=(v:string)=>String(v||'').replace(/[^+\d]/g,'');
 const open=(url:string)=>void Linking.openURL(url).catch(()=>undefined);
 return <View>
  <Title title={place?.title||t(signalTitle(d.kind))} note={[place?.city,place?.address].filter(Boolean).join(', ')}/>
  <Group>
   <Line icon="alert" dot={d.urgent?'red':undefined} title={t(signalTitle(d.kind))} note={d.body} value={signalWhen(d.created_at)}/>
   {!!b&&<Line icon="clock" title={t('Бронь')} note={range(b)} value={step}/>}
   {!!j&&<Line icon="brush" title={t('Уборка')} note={range(j)} value={step}/>}
  </Group>
  <Group title={t('Свяжитесь')}>{(d.people as Row[]).length?(d.people as Row[]).map(p=>{const phone=digits(p.contact);return <View key={p.role}>
   <Line icon="user" title={t(caseRole[p.role]||'Участник')+' · '+(p.name||t('без имени'))} note={[p.synthetic?t('Тестовый'):'',p.contact||t('номера нет')].filter(Boolean).join(' · ')} cta={t('Открыть')} onPress={()=>go({id:'user',title:'Участник',param:{id:p.id,name:p.name}})}/>
   {phone.length>=6&&<View style={h.callRow}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Позвонить')+': '+(p.name||'')} onPress={()=>open('tel:'+phone)} style={({pressed})=>[h.callBtn,pressed&&{opacity:.6}]}><Text style={h.callText}>{t('Позвонить')}</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Написать')+': '+(p.name||'')} onPress={()=>open('sms:'+phone)} style={({pressed})=>[h.callBtn,h.callSoft,pressed&&{opacity:.6}]}><Text style={[h.callText,{color:C.ink}]}>{t('Написать')}</Text></Pressable>
   </View>}
  </View>;}):<Line title={t('Участники не найдены')} note={t('Бронь или уборка удалена')}/>}</Group>
  <Note text={t('Просмотр контактов записывается в журнал.')}/>
  <Link title={t('Понятно, убрать сигнал')} disabled={w.busy} onPress={async()=>{if(await w.save('signals/done',{id:d.id}))back();}}/>
  <Said error={w.error||c.error}/>
 </View>;
}
export const reviewSummary=(x:Row)=>{const checks:Row[]=x.ai_checks||[],bad=checks.filter(c=>c.state==='risk'),fix=checks.filter(c=>c.state==='fix');
 // «ФИО», «ИИН», «Kaspi» keep their letters: only a capital followed by a small letter is lowered.
 const low=(c:Row)=>String(c.note||'').replace(/^([А-ЯЁA-Z])(?=[а-яёa-z])/,ch=>ch.toLowerCase());
 return x.ai_verdict==='escalate'?t('ИИ сомневается: {v}',{v:bad.map(low).join('; ')}):x.ai_verdict==='fix'?t('Не хватает: {v}',{v:fix.map(low).join('; ')}):x.ai_verdict==='approve'?t('ИИ: все правила пройдены'):t('ИИ ещё не проверял');};

// «Проверки» says every kind that waits, not only ID cards (Q-080): «Ждут: 2 заявки, 1 удостоверение».
const counted=(v:number,ru:readonly [string,string,string],en:readonly [string,string],kk:string)=>v+' '+plural(v,ru,en,kk);
export function waitingNote(c:Row){
 const reviews=Number(c.reviews)||0,ids=Number(c.ids)||0;
 if(!reviews&&!ids)return t('Жильё, документы, удостоверения, исполнители');
 return t('Ждут: {v}',{v:[reviews?counted(reviews,['заявка','заявки','заявок'],['request','requests'],'өтінім'):'',ids?counted(ids,['удостоверение','удостоверения','удостоверений'],['ID card','ID cards'],'куәлік'):''].filter(Boolean).join(', ')});
}
// D-054: «Работа» says what is inside before it is opened. D-091 (Q-942, agreed 2026-12-30): the things themselves are
// on this page grouped by urgency (Peerspace «Priority»): «Срок прошёл», «Ждут вас», «Ведёт ИИ», a row says the whole
// title, who, the place and the term; chips on top keep one kind (Rover). «Проверки» stays one row with its count, the
// places open their own list with a circle for the batch.
type WorkKind='all'|'issues'|'reports'|'reviews';
function WorkGroup({go}:{go:Go}){
 const w=useAdmin('waiting'),gov=useAdmin('governance'),rep=useAdmin('reports'),[only,setOnly]=useState<WorkKind>('all');
 const c=w.data?.waiting||{},g=w.data?.ages||{},now=Date.now()/1000;
 const reviews=Number(c.reviews)||0,ids=Number(c.ids)||0;
 const old=(at:number)=>at?t('давнее {v}',{v:span(Math.max(0,now-at))}):'';
 const first=(...at:unknown[])=>{const v=at.map(Number).filter(x=>x>0);return v.length?Math.min(...v):0;};
 const places=Math.min(reviews,Number(g.places)||0),people=reviews-places;
 const inside=[places?t('Жильё {n}',{n:places}):'',people?t('исполнители {n}',{n:people}):'',ids?t('удостоверения {n}',{n:ids}):''].filter(Boolean).join(' · ');
 if(!w.data)return <Loading error={w.error}/>;
 const open:Row[]=(gov.data?.tickets||[]).filter((x:Row)=>x.status!=='resolved'),yours:Row[]=gov.data?waitingIssues(gov.data):[];
 const late=open.filter(x=>(x.deadline<=now&&!x.answered)),mine=yours.filter(x=>!(x.deadline<=now&&!x.answered)),ai=open.filter(x=>!yours.includes(x)&&!(x.deadline<=now&&!x.answered));
 const reports:Row[]=rep.data?.queue||[];
 const issue=(x:Row)=>{const overdue=(x.deadline<=now&&!x.answered);return <Line key={'i:'+x.issue_id+':'+x.version} icon="messages" dot={(x.priority==='urgent'&&!x.answered)||overdue?'red':undefined} title={x.description?issueTitle(String(x.description)):x.property_title} note={[t('Обращение')+' · '+t(roleName[x.opened_role]||'Участник').toLowerCase(),x.property_title,overdue?t('срок прошёл {v} назад',{v:span(now-x.deadline)}):x.answered?t('ответили · ждёт решения'):t('осталось {v}',{v:span(x.deadline-now)})].filter(Boolean).join(' · ')} value={x.priority==='urgent'?t('Срочно'):undefined} onPress={()=>go({id:'issue',title:'Обращение',param:{...x,currentUserId:gov.data?.currentUserId}})}/>;};
 const report=(r:Row)=><Line key={'r:'+r.id+':'+(r.version||0)} icon="flag" dot="ink" title={String(r.reason||t('Жалоба'))} note={[r.target_kind==='ai'?t('Жалоба на ответ ИИ'):t('Жалоба на сообщение'),t(roleName[r.role]||'Участник').toLowerCase(),when(r.created_at)].join(' · ')} onPress={()=>go({id:'report',title:'Жалоба',param:r})}/>;
 const checks=<Line key="checks" icon="shield" title={t('Проверки')} note={reviews+ids?[inside,old(first(reviews&&g.reviewsSince,ids&&g.idsSince))].filter(Boolean).join(' · '):t('Жильё, документы, удостоверения, исполнители')} value={reviews+ids||undefined} onPress={()=>go({id:'reviews',title:'Проверки',param:ids&&!reviews?{tab:'ids'}:undefined})}/>;
 const show=(k:WorkKind)=>only==='all'||only===k;
 const lateRows=show('issues')?late.map(issue):[],waitRows=[...(show('issues')?mine.map(issue):[]),...(show('reports')?reports.map(report):[])],aiRows=show('issues')?ai.map(issue):[];
 const total=open.length+reports.length+reviews+ids;
 return <View>
  <Tabs value={only} onChange={setOnly} items={[['all',t('Все'),total],['issues',t('Обращения'),open.length],['reports',t('Жалобы'),reports.length],['reviews',t('Проверки'),reviews+ids]]}/>
  {!total&&!gov.error&&!rep.error&&<Group><Line icon="check" title={t('Всё решено')} note={t('Срочное и просроченное появится здесь само.')}/></Group>}
  {lateRows.length>0&&<Group title={t('Срок прошёл · {n}',{n:lateRows.length})}>{lateRows}</Group>}
  {(waitRows.length>0||(show('reviews')&&reviews+ids>0))&&<Group title={t('Ждут вас · {n}',{n:waitRows.length+(show('reviews')&&reviews+ids?1:0)})}>{waitRows}{show('reviews')&&reviews+ids>0&&checks}</Group>}
  {aiRows.length>0&&<Group title={t('Ведёт ИИ · {n}',{n:aiRows.length})}>{aiRows}</Group>}
  <Group space>
   {show('reviews')&&!(reviews+ids)&&checks}
   {show('issues')&&<Line icon="messages" title={t('Все обращения')} note={t('ИИ ведёт сам, вам срочное и просроченное')} onPress={()=>go({id:'issues',title:'Обращения'})}/>}
   {show('reports')&&<Line icon="flag" title={t('Все жалобы')} note={t('Возражения и скрытое ИИ')} onPress={()=>go({id:'reports',title:'Жалобы'})}/>}
  </Group>
  <Note text={t('Явные нарушения ИИ скрывает сам. Сюда попадает срочное, просроченное и то, что вы взяли себе.')}/>
  <Said error={w.error||gov.error||rep.error}/></View>;
}
function PeopleGroup({go}:{go:Go}){
 const o=useAdmin('overview');const c=o.data?.counts||{};
 return <View><Group>
  <Line icon="users" title={t('Люди')} note={t('Гости, владельцы, исполнители')} value={String(c.users??'')} onPress={()=>go({id:'users',title:'Люди'})}/>
  <Line icon="building" title={t('Объекты')} note={c.unmapped?t('Без точки на карте: {n}',{n:c.unmapped}):t('Объявления и их проверка')} value={String(c.properties??'')} onPress={()=>go({id:'properties',title:'Объекты'})}/>
  <Line icon="badge" title={t('Промокоды')} note={t('Коды партнёров и приглашения владельцев')} onPress={()=>go({id:'promos',title:'Промокоды'})}/>
 </Group>
 <Group space><AdminClasses/></Group>
 <Group space><BypassWatch/></Group></View>;
}
// D-060 (2026-12-25): the period as chips, the result in black with why it is below zero, one frame «начислено / пришло в
// банк / расходы / ждут списания», the sections as plain rows without repeated sums. Red only for what is overdue or wrong.
type MoneyPeriod=''|'prev'|'year';
function MoneyGroup({go}:{go:Go}){
 const [period,setPeriod]=useState<MoneyPeriod>('');
 const o=useAdmin('money'+(period?'?period='+period:'')),w=useAdmin('waiting');const m=o.data?.money,charges=Number(w.data?.waiting?.charges)||0;
 const now=m?.period===''?m.month:'',name=(k:string)=>{const v=monthLabel(k);return v?v[0].toLocaleUpperCase('ru')+v.slice(1):'';};
 const thisMonth=name(m&&!period?m.month:String(new Date().toISOString().slice(0,7))),prevMonth=name(shiftKey(m&&!period?m.month:new Date().toISOString().slice(0,7),-1));
 const waitCharge=Number(m?.pending)||0;
 const why=!m?'':m.net<0?(m.revenue>0?t('Расходы старта больше дохода.'):t('Расходы есть, дохода пока нет.'))+(waitCharge>0?' '+t('Комиссия пока по прогнозу: в банк не пришло.'):''):m.revenue>0?t('Доход больше расходов.'):t('Движения пока нет.');
 // D-095 (2026-12-31): while nothing is earned the month says what it cost, in black without a minus, and why there is
 // no income (the free launch); the costs follow by item with their share (Wealthsimple, N26).
 const spentOnly=!!m&&m.revenue<=0&&m.expenses<0,free=m?.launchFree?.on;
 const head=spentOnly?(period==='year'?t('Расходы года'):t('Расходы {v}',{v:monthOf(m?.month||now)})):period==='year'?t('Итог года'):t('Итог {v}',{v:monthOf(m?.month||now)});
 const total=spentOnly?-m.expenses:m?.net||0;
 const whyTop=spentOnly?(free?t('Дохода нет: сервис бесплатный до {n} участников',{n:new Intl.NumberFormat('ru-RU').format(Number(m.launchFree.until)||0)}):t('Дохода пока нет.'))+(waitCharge>0?' '+t('Комиссия пока по прогнозу: в банк не пришло.'):''):why;
 const costs:{name:string;kind:string;amount:number;currency:string;original:number;period:string}[]=m?.costs||[],costSum=costs.reduce((v,c)=>v+c.amount,0)||1;
 const costNote=(c:{kind:string;currency:string;original:number;period:string})=>[c.currency==='USD'?'$'+Math.round(c.original/100):'',c.period==='year'?t('раз в год'):c.period==='once'?t('разово'):t('каждый месяц')].filter(Boolean).join(' · ');
 return <View>
  <Tabs value={period} onChange={setPeriod} items={[['',thisMonth],['prev',prevMonth],['year',t('Год')]]}/>
  {m?<>
   <View accessible accessibilityLabel={head+': '+money(total)+'. '+whyTop} style={mg.top}><Text style={a.note}>{head}</Text><Text style={mg.total}>{money(total)}</Text><Text style={a.note}>{whyTop}</Text></View>
   <View style={mg.trio}>{([[t('Комиссия'),m.revenue],[t('В банк'),Number(m.received)||0],[t('К списанию'),waitCharge]] as [string,number][]).map(([k,v],i)=><View key={k} accessible accessibilityLabel={k+': '+money(v)} style={[mg.third,i>0&&mg.thirdLine]}><Text numberOfLines={1} style={a.note}>{k}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={mg.thirdValue}>{money(v)}</Text></View>)}</View>
   {!spentOnly&&<Text style={[a.note,{marginTop:8}]}>{t('Расходы {v}',{v:money(-m.expenses)})}</Text>}
   {costs.length>0&&<Group title={t('На что ушло')}>{costs.map(c=><View key={c.name} accessible accessibilityLabel={c.name+': '+money(c.amount)} style={mg.cost}><View style={mg.costCopy}><Text numberOfLines={1} style={a.title}>{c.name}</Text><Text numberOfLines={1} style={a.note}>{costNote(c)}</Text><View style={mg.track}><View style={[mg.fill,{width:`${Math.max(2,Math.round(c.amount/costSum*100))}%`}]}/></View></View><View style={mg.costSide}><Text style={[a.title,{fontWeight:'600'}]}>{money(c.amount)}</Text><Text style={a.note}>{Math.round(c.amount/costSum*100)+'%'}</Text></View></View>)}
    <Line title={t('Изменить расходы')} onPress={()=>go({id:'finance',title:'Финансист'})}/></Group>}
  </>:<Loading error={o.error}/>}
  <Group title={t('Разделы')}>
   <Line title={t('Доход и балансы')} note={charges?t('Списание без ответа банка'):t('Комиссия, бесплатный старт, списания')} dot={charges?'red':undefined} count={charges} onPress={()=>go({id:'revenue',title:'Доход и балансы'})}/>
   <Line title={t('Бухгалтерия')} note={m?.overdue?t('Просрочено {v}',{v:money(m.overdue)}):m?.next?t('Ближайший срок {v}',{v:day(m.next.due||0)}):t('Налоги, выгрузка для 1С, сверка Kaspi Pay')} dot={m?.overdue?'red':undefined} count={m?.overdue?1:0} onPress={()=>go({id:'accounting',title:'Бухгалтерия',param:period==='prev'&&m?.month?{month:m.month}:undefined})}/>
   <Line title={t('Финансист')} note={t('ОПИУ, ДДС, баланс')} onPress={()=>go({id:'finance',title:'Финансист'})}/>
  </Group>
 </View>;
}
// «декабря»: the month in the genitive, as Russian dates write it.
const monthOf=(k:string)=>{const [y,mm]=String(k||'').split('-').map(Number);return y&&mm?new Date(Date.UTC(y,mm-1,15)).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).replace(/^\d+\s*/,''):'';};
const shiftKey=(k:string,by:number)=>{const [y,mm]=k.split('-').map(Number);return new Date(Date.UTC(y,mm-1+by,1)).toISOString().slice(0,7);};
const mg=StyleSheet.create({
 top:{gap:4,marginTop:8,marginBottom:12},
 total:{fontSize:36,lineHeight:40,fontWeight:'700',color:C.ink},
 frame:{borderWidth:1,borderColor:C.line,borderRadius:T.radius.md,paddingHorizontal:16,backgroundColor:C.surface},
 cell:{minHeight:48,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 cellLine:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 trio:{flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:T.radius.md,backgroundColor:C.surface},
 third:{flex:1,minWidth:0,gap:2,paddingVertical:12,paddingHorizontal:12},thirdLine:{borderLeftWidth:1,borderLeftColor:C.line},
 thirdValue:{...type.subtitle,color:C.ink,fontWeight:'600'},
 cost:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:16,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 costCopy:{flex:1,minWidth:0,gap:2},costSide:{alignItems:'flex-end',gap:2},
 track:{height:6,borderRadius:3,backgroundColor:C.line,marginTop:6,overflow:'hidden'},fill:{height:6,borderRadius:3,backgroundColor:C.ink}
});
export const monthLabel=(m:string)=>{const [y,mm]=String(m||'').split('-').map(Number);return y&&mm?new Date(Date.UTC(y,mm-1,15)).toLocaleDateString('ru-RU',{month:'long',timeZone:'UTC'}):'';};
function SettingsGroup({go}:{go:Go}){
 return <View><Group>
  <Line icon="sliders" title={t('Правила допуска')} note={t('Что проверять до показа жилья и назначения')} onPress={()=>go({id:'policy',title:'Правила допуска'})}/>
  <Line icon="zap" title={t('Состояние сервиса')} note={t('Фоновые задачи, копии, подключения')} onPress={()=>go({id:'health',title:'Состояние сервиса'})}/>
  <Line icon="key" title={t('Администраторы')} note={t('Кто ещё управляет сервисом')} onPress={()=>go({id:'admins',title:'Администраторы'})}/>
 </Group></View>;
}

// Правила допуска: who checks («Я сам», «ИИ помогает», «ИИ решает») and the three rules, one switch each.
function Policy(){
 const g=useAdmin('governance'),r=useAdmin('reviews');
 if(!g.data)return <Loading error={g.error}/>;
 const p=g.data.policy||{},locked=!!g.data.testMode,mode=reviewMode(r.data?.policy??p);
 const current={requireOwnerReview:!!p.require_owner_review,requireCleanerReview:!!p.require_cleaner_review,requirePhone:!!p.require_phone};
 const toggle=(field:keyof typeof current)=>g.save('governance/policy',{...current,[field]:!current[field],expectedVersion:p.version,confirmed:true});
 // D-071 (2026-12-27): the three modes as rows with a circle and one line on what each does, no repeat on the right;
 // the switches with their consequence in one line; one line at the bottom on when a change works.
 const rules:[keyof typeof current,string,string][]=[['requireOwnerReview',t('Жильё до показа'),t('Новое жильё на карте только после проверки.')],['requireCleanerReview',t('Исполнителя'),t('На уборку назначаем только проверенного.')],['requirePhone',t('Номер по SMS'),g.data.sms?t('Новые операции только с подтверждённым номером.'):t('Нужен SMS-провайдер — сейчас не подключён.')]];
 const modes:ReviewMode[]=['self','help','decide'];
 const modeLine:Record<ReviewMode,string>={self:t('Все заявки ждут вашего решения.'),help:t('ИИ пишет участнику, чего не хватает; одобряете вы.'),decide:t('ИИ одобряет полные заявки сам, спорные оставляет вам.')};
 return <View>
  <Group title={t('Кто проверяет заявки')}>{modes.map(v=><Pressable key={v} accessibilityRole="radio" accessibilityLabel={t(modeName[v])+'. '+modeLine[v]} accessibilityState={{checked:mode===v,disabled:r.busy||!r.data}} disabled={r.busy||!r.data} onPress={()=>{if(mode!==v)void r.save('reviews/ai',{mode:v});}} style={({pressed})=>[a.row,pressed&&{opacity:0.6}]}>
   <View style={a.wide}><Text style={a.title}>{t(modeName[v])}</Text><Text style={a.note}>{modeLine[v]}</Text></View>
   <View style={[pol.radio,mode===v&&pol.radioOn]}>{mode===v&&<View style={pol.dot}/>}</View>
  </Pressable>)}</Group>
  {mode==='decide'&&<Note text={t('ИИ подтверждает удостоверение и документ о праве, только если ФИО совпадает с профилем и признаков подделки нет. Фото уходят в ИИ с согласия участника. Остальное ждёт вас.')}/>}
  <Group title={t('Что проверять')}>{rules.map(([f,title,note])=><SwitchLine key={f} title={title} note={note} on={current[f]} disabled={locked||g.busy||!p.version||f==='requirePhone'&&!current[f]&&g.data?.sms===false} onChange={()=>void toggle(f)}/>)}</Group>
  <Note text={locked?t('Учебный стенд: правила включаются только на рабочем сервисе.'):t('Действует на новые объекты, брони и назначения.')}/>
  <Said error={g.error||r.error} note={g.note||r.note}/>
 </View>;
}
const pol=StyleSheet.create({radio:{width:22,height:22,borderRadius:12,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},radioOn:{borderColor:C.ink},dot:{width:10,height:10,borderRadius:4,backgroundColor:C.ink}});
function SwitchLine({title,note,on,disabled,onChange}:{title:string;note:string;on:boolean;disabled:boolean;onChange:()=>void}){
 return <View style={a.row}><View style={a.wide}><Text style={a.title}>{title}</Text><Text style={a.note}>{note}</Text></View><Switch accessibilityLabel={title} value={on} disabled={disabled} onValueChange={onChange} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface} {...({activeThumbColor:C.surface} as object)}/></View>;
}

// Состояние сервиса (D-072, 2026-12-27): a frame on top only when something is really broken — what, what it threatens,
// «Запустить проверку»; then the parts in groups «Работает» and «Не подключено до запуска», red only for a real problem.
// Q-828: the background tasks by kind, one line each («Контроль объектов · 181 · последний запуск 09:34»), a failed task
// on its own red line with «Повторить»; every kind has a name.
const jobKinds:Row={owner:'Контроль объектов','finance-history':'История расчётов',calendar:'Календари',discovery:'Поиск задач',delivery:'Доставка уведомлений',backup:'Резервная копия','local-backup':'Локальная резервная копия','admin-autocheck':'Проверка заявок ИИ','admin-issues':'Обращения','autopilot-plans':'Списания с карт','matching-dispatch':'Подбор исполнителей','photo-prints':'Повторы фото','room-units':'Номера гостиниц'};
// kinds: the server's counts over the whole queue (Codex PR #420: the list of jobs is cut at 100 rows); the dead rows of
// the list keep their «Повторить».
export function jobGroups(jobs:Row[],kinds?:Row[]){
 const by=new Map<string,{kind:string;count:number;last:number;running:number;dead:Row[];failed:number}>();
 if(kinds?.length){
  for(const k of kinds)by.set(String(k.kind||''),{kind:String(k.kind||''),count:Number(k.count)||0,last:Number(k.last)||0,running:Number(k.running)||0,dead:jobs.filter(j=>j.kind===k.kind&&j.status==='dead'),failed:Number(k.dead)||0});
  return [...by.values()].sort((x,y)=>y.failed-x.failed||y.count-x.count);
 }
 for(const j of jobs){const k=String(j.kind||'');const g=by.get(k)||{kind:k,count:0,last:0,running:0,dead:[],failed:0};g.count++;g.last=Math.max(g.last,Number(j.last_completed)||0);if(j.status==='running')g.running++;if(j.status==='dead'){g.dead.push(j);g.failed++;}by.set(k,g);}
 return [...by.values()].sort((x,y)=>y.failed-x.failed||y.count-x.count);
}
function Health(){
 const h=useAdmin('health');
 if(!h.data)return <Loading error={h.error}/>;
 const r=h.data.runtime||{},c=r.checks||{},i=h.data.integrations||{},jobs:Row[]=h.data.queue?.jobs||[];
 const backup=(h.data.queue?.backups||[]).reduce((m:number,b:Row)=>Math.max(m,b.last_completed||0),0);
 const groups=jobGroups(jobs,h.data.queue?.kinds),dead=groups.flatMap(g=>g.dead),failed=groups.reduce((n,g)=>n+g.failed,0);
 const at=(v:number)=>when(v).split(', ').pop()||'';
 // What is broken and what it threatens, in words.
 const problems:[string,string][]=[];
 if(c.database&&!c.database.ready)problems.push([t('База данных недоступна'),t('приложение не сохраняет и не показывает данные')]);
 if(c.scheduler&&!c.scheduler.fresh)problems.push([t('Фоновый контроль не запускался'),t('брони и уборки не проверяются сами')]);
 else if(c.scheduler?.hasError)problems.push([t('Фоновый контроль с ошибкой'),t('часть проверок броней и уборок не прошла')]);
 if(failed||Number(c.queue?.dead))problems.push([t('Фоновые задачи с ошибкой · {n}',{n:failed||Number(c.queue?.dead)}),t('повторите их ниже')]);
 if(Number(c.queue?.overdue)||Number(c.queue?.expiredLeases))problems.push([t('Фоновые задачи опаздывают'),t('напоминания и проверки приходят позже')]);
 if(Number(c.delivery?.dead)||Number(c.delivery?.expiredLeases))problems.push([t('Уведомления не доставлены'),t('участники не узнают о новых делах')]);
 if(Number(c.calendars?.stale)||Number(c.calendars?.failed))problems.push([t('Календари площадок не обновились'),t('возможны брони на занятые даты')]);
 if(backup&&c.backup&&!c.backup.fresh)problems.push([t('Резервная копия устарела'),t('последняя {v}',{v:when(backup)})]);
 const parts:{title:string;on:boolean;value:string}[]=[
  {title:t('База данных'),on:!!c.database?.ready,value:c.database?.ready?t('в порядке'):t('недоступна')},
  {title:t('Фоновый контроль'),on:!!c.scheduler?.fresh,value:c.scheduler?.fresh?t('работает'):t('нет свежей проверки')},
  {title:t('Резервная копия'),on:!!backup,value:backup?when(backup):t('пока нет')},
  {title:t('ИИ (OpenAI)'),on:!!c.configuration?.modelConfigured,value:c.configuration?.modelConfigured?t('настроен'):t('не настроен')},
  {title:t('SMS'),on:!!i.sms,value:i.sms?t('подключено'):t('нет провайдера')},
 ];
 const keys:[string,boolean][]=[[t('Push'),!!i.push],[t('Telegram'),!!i.telegram],[t('платёжный шлюз'),!!i.payments]];
 const working=[...parts.filter(x=>x.on||x.title===t('База данных')||x.title===t('Фоновый контроль')),...keys.filter(([,on])=>on).map(([k])=>({title:k[0].toLocaleUpperCase('ru')+k.slice(1),on:true,value:t('подключено')}))];
 const off=[...parts.filter(x=>!x.on&&x.title!==t('База данных')&&x.title!==t('Фоновый контроль')).map(x=>({title:x.title,value:x.value}))];
 const waitingKeys=keys.filter(([,on])=>!on).map(([k])=>k);
 if(waitingKeys.length)off.push({title:waitingKeys.join(', ').replace(/^./,v=>v.toLocaleUpperCase('ru')),value:t('ждут ключей')});
 const broken=(title:string)=>problems.some(([p])=>p.startsWith(title));
 return <View>
  {problems.length?<View accessible style={hs.frame}><Text style={hs.head}>{plural(problems.length,['{n} проблема','{n} проблемы','{n} проблем'],['{n} problem','{n} problems'],'{n} мәселе').replace('{n}',String(problems.length))}</Text>
   {problems.map(([what,why])=><Text key={what} style={a.note}>{what} — {why}</Text>)}
   <View style={hs.actions}><Pressable accessibilityRole="button" disabled={h.busy} onPress={()=>void h.load()} style={({pressed})=>[hs.run,pressed&&{opacity:.6}]}><Text style={hs.runText}>{t('Запустить проверку')}</Text></Pressable></View>
  </View>:<State ok title={t('Всё работает')}/>}
  <Text style={[a.note,{marginBottom:8}]} onPress={()=>void h.load()}>{t('проверено в {v} · обновить',{v:at(r.serverTime||Date.now()/1000)})}</Text>
  <Group title={t('Работает')}>{working.map(x=><Line key={x.title} title={x.title} note={x.value} dot={broken(x.title)||!x.on?'red':'ink'}/>)}</Group>
  {!!off.length&&<Group title={t('Не подключено до запуска · {n}',{n:off.length})}>{off.map(x=><Line key={x.title} title={x.title} note={x.value} dot="grey"/>)}</Group>}
  <Group title={t('Фоновые задачи')}>{groups.length?groups.map(g=><Line key={g.kind} dot={g.failed?'red':'ink'} title={t(jobKinds[g.kind]||'Фоновая задача')+(g.count>1?' · '+g.count:'')} note={[g.last?t('последний запуск {v}',{v:when(g.last)}):t('ещё не запускалась'),g.failed?t('ошибок {n}',{n:g.failed}):t('ошибок 0'),g.running?t('идёт {n}',{n:g.running}):''].filter(Boolean).join(' · ')}/>):<Line title={t('Задач нет')}/>}</Group>
  {dead.slice(0,10).map(j=><Link key={j.id} danger title={t('Повторить: {v}',{v:t(jobKinds[j.kind]||'Фоновая задача')})} disabled={h.busy} onPress={()=>void h.save('background/retry',{id:j.id})}/>)}
  <Note text={t('Состояние этого сервера. Облачное размещение и восстановление из внешних копий проверяются отдельно.')}/>
  <Said error={h.error} note={h.note}/>
 </View>;
}
const hs=StyleSheet.create({
 frame:{borderWidth:1,borderColor:C.ink,borderRadius:T.radius.lg,padding:16,gap:8,marginTop:8,marginBottom:8,backgroundColor:C.surface},
 head:{...type.subtitle,color:C.ink,fontWeight:'700'},
 actions:{flexDirection:'row',gap:8,marginTop:8},
 run:{minHeight:40,paddingHorizontal:16,borderRadius:T.radius.xl,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},
 runText:{...type.label,color:C.surface,fontWeight:'600'},
});

// Администраторы: the main administrator (the secret of the server) adds another account by its phone and removes it.
// An added one manages everything with its own code from Telegram but does not see the buttons of this page.
function Admins(){
 const d=useAdmin('admins');
 const [adding,setAdding]=useState(false),[removing,setRemoving]=useState<Row|null>(null),[phone,setPhone]=useState('');
 if(!d.data)return <Loading error={d.error}/>;
 const main:Row[]=d.data.main||[],added:Row[]=d.data.added||[],can=!!d.data.canManage;
 if(removing)return <View>
  <Title title={removing.name} note={removing.phone}/>
  <Note text={t('Его вход в управление закроется сразу. Аккаунт и роли останутся.')}/>
  <Bottom><SwipeConfirm label={t('Проведите, чтобы убрать администратора')} disabled={d.busy} onConfirm={async()=>{if(await d.save('admins/remove',{userId:removing.userId}))setRemoving(null);}}/><Link title={t('Отмена')} onPress={()=>setRemoving(null)}/></Bottom>
  <Said error={d.error}/>
 </View>;
 return <View>
  <Group title={t('Главный')}>{main.map(m=><Line key={m.userId} icon="key" title={m.name+(m.you?' · '+t('вы'):'')} note={t('Задан на сервере, из приложения не убрать')}/>)}</Group>
  <Group title={t('Добавленные · {n}',{n:added.length})}>{added.length?added.map(m=><Line key={m.userId} icon="user" title={m.name+(m.you?' · '+t('вы'):'')} note={[m.phone,t('с {v}',{v:day(m.addedAt)})].filter(Boolean).join(' · ')} onPress={can?()=>setRemoving(m):undefined}/>):<Line title={t('Пока никого')} note={t('Добавьте помощника, если управлять будете не один')}/>}</Group>
  {can?<Btn title={t('Добавить администратора')} onPress={()=>{setPhone('');setAdding(true);}}/>:<Note text={t('Добавлять и убирать администраторов может только главный.')}/>}
  <Note text={t('Новый администратор видит и решает всё, кроме этого списка. Вход — тем же кодом из Telegram на его телефоне.')}/>
  <FormSheet visible={adding} title={t('Новый администратор')} note={t('Номер аккаунта, с которым человек входит в приложение.')} fields={[{key:'phone',label:t('Номер телефона'),placeholder:'+7 777 123 45 67'}]} initial={{phone}} button={t('Дальше')} onClose={()=>setAdding(false)} onSubmit={v=>{setPhone(String(v.phone||''));setAdding(false);}}/>
  {!!phone&&!adding&&<Bottom><Text style={[a.title,{textAlign:'center'}]}>{phone}</Text><SwipeConfirm label={t('Проведите: дать доступ к управлению')} disabled={d.busy} onConfirm={async()=>{if(await d.save('admins/add',{phone,confirmed:true}))setPhone('');}}/><Link title={t('Отмена')} onPress={()=>setPhone('')}/></Bottom>}
  <Said error={d.error} note={d.note}/>
 </View>;
}

// Промокоды (concept 2026-11-27, lib/invites.ts): the codes of partner companies and promotions, each with the owners it
// brought; the owners' own codes in one line. A code opens to its numbers and to «Отключить».
const objects=(n:number)=>t('{n} {word}',{n,word:plural(n,['объект','объекта','объектов'],['place','places'],'нысан')});
function Promo({code}:{code:string}){
 const d=useAdmin('invites');
 if(!d.data)return <Loading error={d.error}/>;
 const now:Row|undefined=(d.data.partners||[]).find((p:Row)=>p.code===code);
 if(!now)return <Loading error={t('Код не найден.')}/>;
 return <View>
  <Title title={now.code} note={now.label}/>
  <Group>
   <Line title={t('Дней без комиссии')} value={String(now.days)}/>
   <Line title={t('Ввели код')} value={String(now.came)}/>
   <Line title={t('Получили первую бронь')} value={String(now.booked)}/>
   <Line title={t('Объекты у них')} value={String(now.places)}/>
   <Line title={t('Действует')} value={!now.active?t('отключён'):now.expiresAt?t('до {v}',{v:day(now.expiresAt-1)}):t('без срока')}/>
  </Group>
  <Link title={now.active?t('Отключить код'):t('Включить снова')} danger={now.active} disabled={d.busy} onPress={()=>void d.save('invites/active',{code:now.code,active:!now.active})}/>
  <Note text={t('Кто уже ввёл код, свои дни сохраняет. Отключённый код больше не принимается.')}/>
  <Said error={d.error} note={d.note}/>
 </View>;
}
function Promos({go}:{go:Go}){
 const d=useAdmin('invites');
 const [adding,setAdding]=useState(false);
 if(!d.data)return <Loading error={d.error}/>;
 const partners:Row[]=d.data.partners||[],f:Row=d.data.friends||{};
 return <View>
  <Text style={[a.note,{marginBottom:8}]}>{t('Коды компаний-партнёров и акций. Видно, кого привёл каждый.')}</Text>
  <Group>
   {partners.map(p=><Line key={p.code} title={p.code} note={[p.label,t('{n} дн.',{n:p.days}),!p.active?t('отключён'):p.expiresAt?t('до {v}',{v:day(p.expiresAt-1)}):''].filter(Boolean).join(' · ')} value={objects(p.places)} dot={p.active?undefined:'grey'} onPress={()=>go({id:'promo',title:p.code,param:{code:p.code}})}/>)}
   <Line title={t('Друзья')} note={t('Личные коды владельцев · пригласили: {a}, пришли: {b}',{a:f.inviters||0,b:f.came||0})} value={objects(f.places||0)}/>
  </Group>
  {!partners.length&&<Note text={t('Кодов партнёров пока нет. Создайте код для компании, которая приводит владельцев.')}/>}
  <Btn title={t('Новый код')} onPress={()=>{d.setNote('');setAdding(true);}}/>
  <FormSheet visible={adding} title={t('Новый код')} note={t('Латинские буквы и цифры. Владелец вводит код один раз, до первой брони.')} fields={[{key:'code',label:t('Код'),placeholder:'PVLUYUT'},{key:'label',label:t('Чей код'),placeholder:t('Партнёр «Уют Сервис»')},{key:'days',label:t('Дней без комиссии'),numeric:true,placeholder:'30'},{key:'until',label:t('Последний день действия, ГГГГ-ММ-ДД (необязательно)'),placeholder:'2026-12-31'}]} initial={{days:'30'}} button={t('Создать код')} busy={d.busy} onClose={()=>setAdding(false)} onSubmit={v=>void d.save('invites/create',{code:v.code,label:v.label,days:Number(v.days)||30,until:String(v.until||'').trim()||null}).then(r=>{if(r)setAdding(false);})}/>
  <Said error={d.error} note={d.note}/>
 </View>;
}

const h=StyleSheet.create({
 section:{...type.caption,color:C.muted,fontWeight:'600',textTransform:'uppercase',letterSpacing:0.4,marginTop:16,marginBottom:6},
 allDone:{alignSelf:'flex-end',paddingVertical:4,paddingHorizontal:16,marginTop:-8},allDoneText:{...type.caption,color:C.inkSoft,textDecorationLine:'underline'},
 // Q-824: «Позвонить» and «Написать» under a person of a signal.
 callRow:{flexDirection:'row',gap:8,paddingBottom:12,paddingLeft:40,paddingRight:16},callBtn:{flex:1,minHeight:40,borderRadius:T.radius.md,alignItems:'center',justifyContent:'center',backgroundColor:C.ink},callSoft:{backgroundColor:C.surface,borderWidth:1,borderColor:C.lineStrong},callText:{...type.label,color:C.surface,fontWeight:'600'},
 // D-054: «Работа».
 workTop:{flexDirection:'row',alignItems:'center',gap:8,minHeight:48,paddingHorizontal:16,marginBottom:8,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},workDot:{width:8,height:8,borderRadius:4,backgroundColor:C.warning},
 workRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:72,paddingVertical:12,borderBottomWidth:1,borderBottomColor:C.line},
 workRing:{width:40,height:40,borderRadius:24,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 workSide:{alignItems:'flex-end',gap:4},workCount:{minWidth:24,height:24,paddingHorizontal:8,borderRadius:12,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},workCountText:{...type.caption,color:C.surface,fontWeight:'700'},
 workZero:{...type.label,color:C.muted},workAge:{...type.caption,color:C.warning},
 cells:{flexDirection:'row',gap:8,marginTop:8,marginBottom:4,position:'relative'},
 cell:{flex:1,height:56,borderRadius:T.radius.md,borderWidth:1.5,borderColor:C.line,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},cellOn:{borderColor:C.ink},
 cellText:{...type.title,color:C.ink,fontWeight:'600'},
 hidden:{position:'absolute',left:0,right:0,top:0,bottom:0,opacity:0.02,color:'transparent',fontSize:12},
});

// Q-788: the lists behind the numbers of the day (real participants only, as the numbers): the day's requests and the
// open cleanings nobody took, with the city and the start.
const STATUS:Record<string,string>={requested:'ждёт владельца',confirmed:'подтверждена',completed:'завершена',cancelled:'отменена',expired:'истекла',rejected:'отклонена'};
function Today({kind,go}:{kind:'requests'|'jobs';go:Go}){
 const d=useAdmin('today/'+kind);
 // Q-806: a row opens its object (owner, cleanings, «Снять с показа»), not a dead end.
 // Q-880: from «Без исполнителя» the object card names the owner and starts with that cleaning (its time and responses).
 const open=(x:Row)=>x.property_id?()=>go({id:'property',title:'Объект',param:{id:x.property_id,title:x.title,city:x.city,owner_id:x.owner_id,owner_name:x.owner_name,...(kind==='jobs'?{job:{start:Number(x.start),fee:Number(x.fee)||0,responses:Number(x.responses)||0}}:{})}}):undefined;
 if(!d.data)return <Loading error={d.error}/>;
 const items:Row[]=d.data.items||[];
 return <View>
  <Group>{items.length?items.map(x=>kind==='jobs'
   ?<Line key={x.id} icon="brush" title={x.title||t('Объект')} note={[x.city,day(Number(x.start))+' '+when(Number(x.start)).split(', ').pop(),x.owner_name,Number(x.responses)?t('откликов: {n}',{n:x.responses}):t('откликов нет')].filter(Boolean).join(' · ')} value={money(Number(x.fee)||0)} onPress={open(x)}/>
   :<Line key={x.id} icon="clock" title={x.title||t('Объект')} note={[x.city,day(Number(x.start)),x.guest_name,t(STATUS[String(x.status)]||String(x.status))].filter(Boolean).join(' · ')} value={money(Number(x.amount)||0)} onPress={open(x)}/>)
   :<Line title={kind==='jobs'?t('Открытых уборок без исполнителя нет'):t('Заявок сегодня нет')}/>}</Group>
  <Said error={d.error}/>
 </View>;
}
