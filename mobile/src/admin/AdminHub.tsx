import {plural,t} from '../../../lib/i18n';
import {issueTitle} from '../../../lib/issue-text';
import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Switch} from 'react-native';
import {request} from '../api';
import {Group,Btn,a,RowIcon,type MenuIcon} from '../AccountRows';
import {SwipeConfirm} from '../SwipeConfirm';
import {BypassWatch} from '../BypassWatch';
import {AdminClasses} from '../AdminClasses';
import type {MenuHead} from '../AccountControl';
import {s,C,type} from '../styles';
import {T} from '../tokens';
import {useAdmin,Said,Loading,Tabs,Line,State,Stats,Note,Title,Link,Bottom,FormSheet,money,day,when,waited,span,type Row} from './kit';
import {Reviews,Review,Issues,Issue,Reports,Report,waitingReviews,waitingIssues,reviewMode,modeName,modeNote,type ReviewMode} from './AdminWork';
import {Users,User,Properties,Property} from './AdminPeople';
import {Revenue,Accounting,Finance,FinanceSettings,Costs} from './AdminMoney';

// «Управление сервисом» in the app (board mobbin/admin, 2026-11-26): the whole management of the site, page by page,
// in the sheet of the menu. The code from Telegram opens it (lib/admin-factor.ts); the home is one line of the state,
// what waits for the administrator in one list, and four sections. Every page puts its name and «‹» into the sheet's head.
export type Page={id:string;title:string;param?:Row};
export type Go=(page:Page)=>void;
const HOME:Page={id:'home',title:'Управление сервисом'};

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
  case 'accounting':return <Accounting {...props}/>;
  case 'finance':return <Finance {...props}/>;
  case 'finance-settings':return <FinanceSettings {...props}/>;
  case 'costs':return <Costs {...props}/>;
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
 const [all,setAll]=useState(false),[tests,setTests]=useState(false);
 if(!o.data)return <Loading error={o.error}/>;
 const c=o.data.counts||{},run=o.data.runtime||{},money_=o.data.money;
 const reviews:Row[]=r.data?waitingReviews(r.data):[],issues:Row[]=g.data?waitingIssues(g.data):[],reports:Row[]=m.data?.queue||[];
 const testSignals:Row[]=w.data?.testSignals||[];
 const signals:Row[]=w.data?.signals||[],wc:Row=w.data?.waiting||{},ids:Row[]=(idq.data?.queue||[]).filter((x:Row)=>!x.synthetic);
 const now=Date.now()/1000;
 const items:{key:string;at:number;line:React.ReactNode}[]=[
  ...signals.map(x=>({key:'s'+x.id,at:0,line:<Signal key={'s'+x.id} signal={x} busy={w.busy} onDone={()=>void w.save('signals/done',{id:x.id})}/>})),
  ...(wc.charges?[{key:'charges',at:0,line:<Line key="charges" icon="alert" dot="red" title={t('Списание без ответа банка')} note={t('Проверьте в банке и отметьте, прошло ли')} value={String(wc.charges)} onPress={()=>go({id:'revenue',title:'Доход и балансы'})}/>}]:[]),
  ...(money_?.overdue?[{key:'taxes',at:0,line:<Line key="taxes" icon="file" dot="red" title={t('Просрочен налог')} note={t('Бухгалтерия · {v}',{v:money(money_.overdue)})} onPress={()=>go({id:'accounting',title:'Бухгалтерия'})}/>}]:[]),
  // D-047: each waiting line is a cover or an icon, «что · ждёт 12 мин · …» and a dark «Открыть» on the right.
  ...issues.map(x=>({key:'i'+x.issue_id,at:0,line:<Line key={'i'+x.issue_id} icon="messages" dot={x.priority==='urgent'||x.deadline<=now?'red':undefined} title={x.description?issueTitle(String(x.description)).slice(0,60):x.property_title} note={[x.priority==='urgent'?t('срочно'):t('обращение'),waited(x.created_at,now),x.deadline<=now?t('срок прошёл'):t('ответить до {v}',{v:when(x.deadline)})].filter(Boolean).join(' · ')} cta={t('Открыть')} onPress={()=>go({id:'issue',title:'Обращение',param:{...x,currentUserId:g.data?.currentUserId}})}/>})),
  // An ID sent for a look (lib/identity-docs.ts): it opens on its own page with «Принять» and «Отклонить с замечанием».
  ...ids.map(x=>({key:'d'+x.user_id,at:1,line:<Line key={'d'+x.user_id} icon="user" title={x.name||t('Участник')} note={[t('удостоверение'),waited(x.created_at||x.submitted_at,now),t('фото: {n}',{n:x.photos})].filter(Boolean).join(' · ')} cta={t('Открыть')} onPress={()=>go({id:'review',title:'Удостоверение',param:{identity:true,user_id:x.user_id,name:x.name,roles:x.roles}})}/>})),
  ...reviews.map(x=>({key:'r'+x.id,at:1,line:<Line key={'r'+x.id} icon={x.role==='owner'?'building':'user'} thumb={x.role==='owner'&&x.property_id?{propertyId:x.property_id,photoId:x.cover||undefined}:undefined} title={x.role==='owner'?(x.title||t('Жильё')):x.name} note={[x.role==='owner'?t('объект'):t('исполнитель'),waited(x.created_at,now),reviewSummary(x)].filter(Boolean).join(' · ')} cta={t('Открыть')} onPress={()=>go({id:'review',title:'Проверка',param:x})}/>})),
  ...reports.map(x=>({key:'p'+x.id,at:2,line:<Line key={'p'+x.id} icon="flag" title={x.target_kind==='ai'?t('Ответ ИИ-администратора'):t('Сообщение в чате')} note={[t('жалоба'),waited(x.created_at,now),t('причина: {v}',{v:x.reason})].filter(Boolean).join(' · ')} cta={t('Открыть')} onPress={()=>go({id:'report',title:'Жалоба',param:x})}/>})),
 ];
 const shown=all?items:items.slice(0,5);
 return <View>
  {/* D-047: the day in one frame (real participants only), then the state as a line with its own «Проверить». */}
  {!!o.data.today&&<Stats items={[{label:t('Новые люди'),value:o.data.today.people,note:t('сегодня'),onPress:()=>go({id:'users',title:'Люди'})},{label:t('Заявки'),value:o.data.today.requests,note:t('{n} подтверждены',{n:o.data.today.confirmed}),onPress:()=>go({id:'today',title:'Заявки за сегодня',param:{kind:'requests'}})},{label:t('Уборки'),value:o.data.today.unassigned,note:t('без исполнителя'),warn:true,onPress:()=>go({id:'today',title:'Уборки без исполнителя',param:{kind:'jobs'}})}]}/>}
  <State ok={!!run.ok} title={run.ok?t('Сервис работает'):t('Нужна проверка')} note={t('проверено в {v}',{v:when(run.serverTime||now).split(', ').pop()||''})} action={run.ok?undefined:{title:t('Проверить'),onPress:()=>go({id:'health',title:'Состояние сервиса'})}}/>
  <Group title={items.length?t('Ждут вас · {n}',{n:items.length}):t('Ждут вас')}>
   {items.length?shown.map(i=>i.line):<Line title={t('Всё спокойно')} note={t('Спорных заявок, удостоверений, срочных обращений, жалоб и сигналов нет.')}/>}
  </Group>
  {items.length>5&&<Link title={all?t('Свернуть'):t('Показать все {n}',{n:items.length})} onPress={()=>setAll(v=>!v)}/>}
  {signals.length>1&&<Link title={t('Убрать все сигналы · {n}',{n:signals.length})} disabled={w.busy} onPress={()=>void w.save('signals/done',{all:true})}/>}
  {/* Signals about the test world (0123_admin_test_signals.sql): folded, no push, not counted in «Ждут вас». */}
  {testSignals.length>0&&<Group space><Line icon="alert" title={t('Сигналы по тестовым · {n}',{n:testSignals.length})} note={t('Без пуша, в «Ждут вас» не входят')} value={tests?t('Свернуть'):t('Показать')} onPress={()=>setTests(v=>!v)}/>
   {tests&&testSignals.map(x=><Signal key={'t'+x.id} signal={x} busy={w.busy} onDone={()=>void w.save('signals/done',{id:x.id})}/>)}</Group>}
  {tests&&testSignals.length>1&&<Link title={t('Убрать все тестовые сигналы · {n}',{n:testSignals.length})} disabled={w.busy} onPress={()=>void w.save('signals/done',{all:true,test:true})}/>}
  <Said error={w.error}/>
  <Group title={t('Разделы')}>
   <Line icon="shield" title={t('Работа')} note={t('Проверки, обращения, жалобы')} count={reviews.length+ids.length+issues.length+reports.length} onPress={()=>go({id:'work',title:'Работа'})}/>
   <Line icon="users" title={t('Участники')} note={c.testUsers?t('Настоящие · ещё {n} тестовых',{n:c.testUsers}):t('Люди, жильё, промокоды, обход')} value={String(c.users||0)} onPress={()=>go({id:'people',title:'Участники'})}/>
   <Line icon="wallet" title={t('Деньги')} note={wc.charges?t('Списание без ответа банка'):money_?.overdue?t('Просрочен налог'):t('Доход, бухгалтерия, финансист')} value={money_?money(money_.net):undefined} count={(Number(wc.charges)||0)+(money_?.overdue?1:0)} onPress={()=>go({id:'money',title:'Деньги'})}/>
   <Line icon="sliders" title={t('Настройки')} note={t('Правила допуска, состояние, администраторы')} onPress={()=>go({id:'settings',title:'Настройки'})}/>
  </Group>
 </View>;
}
// A signal of the autopilot (lib/owner-silence.ts, lib/overdue-cleaning.ts…): its own words, the time, «Понятно».
const signalKinds:Row={'silence-checkin':'Гость ждёт заселения','silence-transfer':'Гость ждёт проверки оплаты','silence-report':'Отчёт об уборке ждёт владельца','silence-pay':'Исполнитель ждёт оплату','silence-checkout':'Выезд не подтверждён','overdue-job':'Уборка просрочена','photo-twins':'Фото повторяют другие объекты','door-wait':'Гостя не впускают','refund-hold':'Возврат задержан','stay-checkout':'Гость не выехал','stay-checkout-next':'Гость не выехал, ждёт следующий','charge-held':'Крупное списание ждёт участника','charge-limit':'Дневной предел списаний'};
function Signal({signal,busy,onDone}:{signal:Row;busy:boolean;onDone:()=>void}){
 const title=t(signalKinds[signal.kind]||'Сигнал автопилота');
 return <View accessible={false} style={[a.row,{alignItems:'flex-start'}]}><RowIcon icon="alert"/><View style={{flex:1,minWidth:0}}><Text style={a.title}>{title}</Text><Text style={a.note}>{signal.body}</Text><Text style={a.note}>{when(signal.created_at)}</Text></View>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Понятно')+': '+title} disabled={busy} onPress={onDone} hitSlop={8} style={({pressed})=>[{paddingLeft:12,paddingVertical:4},pressed&&{opacity:.6}]}><Text style={[a.title,{fontWeight:'600'}]}>{t('Понятно')}</Text></Pressable></View>;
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
// D-054: «Работа» says what is inside before it is opened (Avec's folders, Rover's «Unread 1»): on top «Ждут вас: N ·
// давнее 25 мин» («Всё решено» at zero); each section with its count in a dark circle and, in amber, how long the oldest
// waits or by when an appeal must be answered; a zero is grey, that section need not be opened.
function WorkGroup({go}:{go:Go}){
 const w=useAdmin('waiting');const c=w.data?.waiting||{},g=w.data?.ages||{},now=Date.now()/1000;
 const reviews=Number(c.reviews)||0,ids=Number(c.ids)||0,issues=Number(c.issues)||0,reports=Number(c.reports)||0,all=reviews+ids+issues+reports;
 const old=(at:number)=>at?t('давнее {v}',{v:span(Math.max(0,now-at))}):'';
 const hm=(at:number)=>{const d=new Date((at+5*3600)*1000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
 // The earliest of the times given, 0 when nothing waits.
 const first=(...at:unknown[])=>{const v=at.map(Number).filter(x=>x>0);return v.length?Math.min(...v):0;};
 const oldest=first(reviews&&g.reviewsSince,ids&&g.idsSince,issues&&g.issuesSince,reports&&g.reportsSince);
 const places=Math.min(reviews,Number(g.places)||0),people=reviews-places;
 const inside=[places?t('Жильё {n}',{n:places}):'',people?t('исполнители {n}',{n:people}):'',ids?t('удостоверения {n}',{n:ids}):''].filter(Boolean).join(' · ');
 const row=(icon:MenuIcon,title:string,note:string,count:number,age:string,onPress:()=>void)=><Pressable accessibilityRole="button" accessibilityLabel={[title,note,count?t('ждут: {n}',{n:count}):t('ничего не ждёт'),age].filter(Boolean).join('. ')} onPress={onPress} style={({pressed})=>[h.workRow,pressed&&{opacity:.6}]}>
  <View style={h.workRing}><RowIcon icon={icon}/></View>
  <View style={{flex:1,minWidth:0,gap:2}}><Text style={a.title}>{title}</Text><Text numberOfLines={1} style={a.note}>{note}</Text></View>
  <View style={h.workSide}>{count?<View style={h.workCount}><Text style={h.workCountText}>{count}</Text></View>:<Text style={h.workZero}>0</Text>}{!!count&&!!age&&<Text style={h.workAge}>{age}</Text>}</View>
  <Text style={a.chevron}>›</Text>
 </Pressable>;
 if(!w.data)return <Loading error={w.error}/>;
 return <View>
  <View accessible style={h.workTop}><View style={[h.workDot,!all&&{backgroundColor:C.lineStrong}]}/><Text style={[a.note,{color:all?C.ink:C.muted}]}>{all?<><Text style={{fontWeight:'700'}}>{t('Ждут вас: {n}',{n:all})}</Text>{oldest?' · '+old(oldest):''}</>:t('Всё решено')}</Text></View>
  {row('shield',t('Проверки'),reviews+ids?inside:t('Жильё, документы, удостоверения, исполнители'),reviews+ids,old(first(reviews&&g.reviewsSince,ids&&g.idsSince)),()=>go({id:'reviews',title:'Проверки',param:ids&&!reviews?{tab:'ids'}:undefined}))}
  {row('messages',t('Обращения'),issues?(Number(g.urgent)?t('Срочных {n}',{n:Number(g.urgent)}):t('Просрочены или ваши')):t('ИИ ведёт сам, вам срочное и просроченное'),issues,Number(g.issuesDeadline)>now?t('ответ до {t}',{t:hm(Number(g.issuesDeadline))}):old(Number(g.issuesSince)),()=>go({id:'issues',title:'Обращения'}))}
  {row('flag',t('Жалобы'),t('Явное ИИ скрывает сам, остальное решаете вы'),reports,old(Number(g.reportsSince)),()=>go({id:'reports',title:'Жалобы'}))}
  <Said error={w.error}/></View>;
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
 const head=period==='year'?t('Итог года'):t('Итог {v}',{v:monthOf(m?.month||now)});
 return <View>
  <Tabs value={period} onChange={setPeriod} items={[['',thisMonth],['prev',prevMonth],['year',t('Год')]]}/>
  {m?<>
   <View accessible accessibilityLabel={head+': '+money(m.net)+'. '+why} style={mg.top}><Text style={a.note}>{head}</Text><Text style={mg.total}>{money(m.net)}</Text><Text style={a.note}>{why}</Text></View>
   <View style={mg.frame}>{([[t('Комиссия начислена'),m.revenue,false],[t('Пришло в банк'),Number(m.received)||0,false],[t('Расходы'),m.expenses,false],[t('Ждут списания с карт'),waitCharge,true]] as [string,number,boolean][]).map(([k,v,soft],i)=><View key={k} accessible accessibilityLabel={k+': '+money(v)} style={[mg.cell,i>0&&mg.cellLine]}><Text style={[a.title,soft&&{color:C.muted,fontWeight:'400'}]}>{k}</Text><Text style={[a.title,soft?{color:C.muted,fontWeight:'400'}:{fontWeight:'600'}]}>{money(v)}</Text></View>)}</View>
  </>:<Loading error={o.error}/>}
  <Group title={t('Разделы')}>
   <Line title={t('Доход и балансы')} note={charges?t('Списание без ответа банка'):t('Комиссия, бесплатный старт, списания')} dot={charges?'red':undefined} count={charges} onPress={()=>go({id:'revenue',title:'Доход и балансы'})}/>
   <Line title={t('Бухгалтерия')} note={m?.overdue?t('Просрочено {v}',{v:money(m.overdue)}):m?.next?t('Ближайший срок {v}',{v:day(m.next.due||0)}):t('Налоги, выгрузка для 1С, сверка Kaspi Pay')} dot={m?.overdue?'red':undefined} count={m?.overdue?1:0} onPress={()=>go({id:'accounting',title:'Бухгалтерия'})}/>
   <Line title={t('Финансист')} note={t('ОПИУ, ДДС, баланс')} onPress={()=>go({id:'finance',title:'Финансист'})}/>
  </Group>
 </View>;
}
// «декабря»: the month in the genitive, as Russian dates write it.
const monthOf=(k:string)=>{const [y,mm]=String(k||'').split('-').map(Number);return y&&mm?new Date(Date.UTC(y,mm-1,15)).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).replace(/^\d+\s*/,''):'';};
const shiftKey=(k:string,by:number)=>{const [y,mm]=k.split('-').map(Number);return new Date(Date.UTC(y,mm-1+by,1)).toISOString().slice(0,7);};
const mg=StyleSheet.create({
 top:{gap:4,marginTop:8,marginBottom:12},
 total:{fontSize:34,lineHeight:40,fontWeight:'700',color:C.ink},
 frame:{borderWidth:1,borderColor:C.line,borderRadius:T.radius.md,paddingHorizontal:16,backgroundColor:C.surface},
 cell:{minHeight:48,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 cellLine:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line}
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
 const rules:[keyof typeof current,string,string][]=[['requireOwnerReview',t('Проверять жильё до показа'),t('Новое жильё на карте только после проверки')],['requireCleanerReview',t('Проверять исполнителя'),t('Назначить на уборку можно только проверенного')],['requirePhone',t('Подтверждённый номер'),t('Нужен работающий SMS-канал, иначе новые операции остановятся')]];
 const modes:ReviewMode[]=['self','help','decide'];
 return <View>
  <Group><Line title={t('Кто проверяет заявки')} value={t(modeName[mode])} note={t(modeNote[mode])}/>
   <View style={[a.row,{paddingVertical:10}]}><View style={a.seg}>{modes.map(v=><Pressable key={v} accessibilityRole="radio" accessibilityState={{checked:mode===v}} disabled={r.busy||!r.data} onPress={()=>{if(mode!==v)void r.save('reviews/ai',{mode:v});}} style={[a.segItem,mode===v&&a.segOn]}><Text style={[a.segText,mode===v&&a.segTextOn]}>{t(modeName[v])}</Text></Pressable>)}</View></View></Group>
  {mode==='decide'&&<Note text={t('ИИ подтверждает удостоверение и документ о праве, только если ФИО совпадает с профилем и признаков подделки нет. Фото уходят в ИИ с согласия участника. Остальное ждёт вас.')}/>}
  <Group space>{rules.map(([f,title,note])=><SwitchLine key={f} title={title} note={note} on={current[f]} disabled={locked||g.busy||!p.version} onChange={()=>void toggle(f)}/>)}</Group>
  {locked&&<Note text={t('Учебный стенд: правила включаются только на рабочем сервисе.')}/>}
  <Note text={t('Изменение действует на новые публикации, брони и назначения.')}/>
  <Said error={g.error||r.error} note={g.note||r.note}/>
 </View>;
}
function SwitchLine({title,note,on,disabled,onChange}:{title:string;note:string;on:boolean;disabled:boolean;onChange:()=>void}){
 return <View style={a.row}><View style={a.wide}><Text style={a.title}>{title}</Text><Text style={a.note}>{note}</Text></View><Switch accessibilityLabel={title} value={on} disabled={disabled} onValueChange={onChange} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface} {...({activeThumbColor:C.surface} as object)}/></View>;
}

// Состояние сервиса: one line on top, then each part with its state on the right; a dead background task is retried here.
const jobKinds:Row={owner:'Контроль объектов','finance-history':'История расчётов',calendar:'Календари',discovery:'Поиск задач',delivery:'Доставка уведомлений',backup:'Резервная копия','local-backup':'Локальная резервная копия'};
function Health(){
 const h=useAdmin('health');
 if(!h.data)return <Loading error={h.error}/>;
 const r=h.data.runtime||{},c=r.checks||{},i=h.data.integrations||{},jobs:Row[]=h.data.queue?.jobs||[];
 const backup=(h.data.queue?.backups||[]).reduce((m:number,b:Row)=>Math.max(m,b.last_completed||0),0);
 const dead=jobs.filter(j=>j.status==='dead');
 const yes=(v:boolean,on:string,off:string):[string,'ink'|'grey'|'red']=>v?[on,'ink']:[off,'grey'];
 const parts:[string,[string,'ink'|'grey'|'red']][]=[
  [t('База данных'),c.database?.ready?[t('в порядке'),'ink']:[t('недоступна'),'red']],
  [t('Фоновый контроль'),c.scheduler?.fresh?[t('работает'),'ink']:[t('нет свежей проверки'),'red']],
  [t('Резервная копия'),backup?[when(backup),'ink']:[t('пока нет'),'grey']],
  [t('ИИ (OpenAI)'),yes(!!c.configuration?.modelConfigured,t('настроен'),t('не настроен'))],
  [t('Telegram'),yes(!!i.telegram,t('подключён'),t('не подключён'))],
  [t('SMS'),yes(!!i.sms,t('подключено'),t('нет провайдера'))],
  [t('Push-уведомления'),yes(!!i.push,t('подключены'),t('ждут ключей'))],
  [t('Платёжный шлюз'),yes(!!i.payments,t('подключён'),t('не подключён'))],
 ];
 return <View>
  <State ok={!!r.ok} title={r.ok?t('Всё работает'):t('Нужно проверить')} note={t('проверено в {v}',{v:when(r.serverTime||Date.now()/1000).split(', ').pop()||''})}/>
  <Group>{parts.map(([title,[v,dot]])=><Line key={title} title={title} value={v} dot={dot}/>)}</Group>
  <Group title={t('Фоновые задачи')}>{jobs.length?jobs.map(j=><Line key={j.id} dot={j.status==='dead'?'red':'ink'} title={t(jobKinds[j.kind]||'Фоновая задача')} note={t('Успешный запуск: {v}',{v:j.last_completed?when(j.last_completed):t('ещё не было')})} value={j.status==='dead'?t('ошибка'):j.status==='running'?t('идёт'):t('в порядке')}/>):<Line title={t('Задач пока нет')}/>}</Group>
  {dead.map(j=><Link key={j.id} title={t('Повторить: {v}',{v:t(jobKinds[j.kind]||'Фоновая задача')})} disabled={h.busy} onPress={()=>void h.save('background/retry',{id:j.id})}/>)}
  <Note text={t('Состояние этого сервера. Облачное размещение и восстановление из внешних копий проверяются отдельно.')}/>
  <Said error={h.error} note={h.note}/>
 </View>;
}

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
 // D-054: «Работа».
 workTop:{flexDirection:'row',alignItems:'center',gap:8,minHeight:48,paddingHorizontal:16,marginBottom:8,borderRadius:T.radius.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},workDot:{width:8,height:8,borderRadius:4,backgroundColor:C.warning},
 workRow:{flexDirection:'row',alignItems:'center',gap:12,minHeight:72,paddingVertical:12,borderBottomWidth:1,borderBottomColor:C.line},
 workRing:{width:40,height:40,borderRadius:20,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 workSide:{alignItems:'flex-end',gap:4},workCount:{minWidth:24,height:24,paddingHorizontal:8,borderRadius:12,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},workCountText:{...type.caption,color:C.surface,fontWeight:'700'},
 workZero:{...type.label,color:C.muted},workAge:{...type.caption,color:C.warning},
 cells:{flexDirection:'row',gap:8,marginTop:8,marginBottom:4,position:'relative'},
 cell:{flex:1,height:56,borderRadius:T.radius.md,borderWidth:1.5,borderColor:C.line,alignItems:'center',justifyContent:'center',backgroundColor:C.surface},cellOn:{borderColor:C.ink},
 cellText:{...type.title,color:C.ink,fontWeight:'600'},
 hidden:{position:'absolute',left:0,right:0,top:0,bottom:0,opacity:0.02,color:'transparent',fontSize:1},
});

// Q-788: the lists behind the numbers of the day (real participants only, as the numbers): the day's requests and the
// open cleanings nobody took, with the city and the start.
const STATUS:Record<string,string>={requested:'ждёт владельца',confirmed:'подтверждена',completed:'завершена',cancelled:'отменена',expired:'истекла',rejected:'отклонена'};
function Today({kind,go}:{kind:'requests'|'jobs';go:Go}){
 const d=useAdmin('today/'+kind);
 // Q-806: a row opens its object (owner, cleanings, «Снять с показа»), not a dead end.
 const open=(x:Row)=>x.property_id?()=>go({id:'property',title:'Объект',param:{id:x.property_id,title:x.title,city:x.city}}):undefined;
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
