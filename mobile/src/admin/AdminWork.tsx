import {t} from '../../../lib/i18n';
import {issueTitle} from '../../../lib/issue-text';
import {clip} from '../../../lib/text-clip';
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Image,Switch,Pressable,StyleSheet} from 'react-native';
import {request} from '../api';
import {Group,a} from '../AccountRows';
import {SwipeConfirm} from '../SwipeConfirm';
import {C,type} from '../styles';
import {T} from '../tokens';
import {useAdmin,Said,Loading,Tabs,Line,Quote,Check,Note,Title,Link,Bottom,TextSheet,money,when,span,waited,roleName,upper,uid,type Row} from './kit';
import type {Go} from './AdminHub';
import {reviewSummary} from './AdminHub';
import {usePlace,PlaceView,Blocking} from './Place';
import {WarnBypassLink} from '../BypassWatch';

// Работа: «Проверки», «Обращения», «Жалобы» (board mobbin/admin). A list is tabs with a count and one line per thing;
// the thing opens on its own page with what the AI found, and the main step is swiped at the bottom.
type Nav={go:Go;back:()=>void};

/** What waits for the administrator among the requests: all of them when «Я сам», only the disputed ones when the AI checks.
 * Test participants (lib/synthetic.ts) are not here: they have their own tab. */
export const waitingReviews=(d:Row)=>{const auto=!!d.policy?.ai_review;return (d.pendingReviews||[] as Row[]).filter((r:Row)=>!r.synthetic&&(!auto||r.ai_verdict!=='fix'));};
export const waitingIssues=(d:Row)=>{const now=Date.now()/1000,me=d.currentUserId;return (d.tickets||[] as Row[]).filter((x:Row)=>x.status!=='resolved'&&(x.priority==='urgent'||(x.deadline<=now&&!x.answered)||x.assigned_to===me));};
/** Who checks: «Я сам», «ИИ помогает» (the AI sorts, a person approves) or «ИИ решает» (lib/ai-decides.ts). */
export type ReviewMode='self'|'help'|'decide';
export const reviewMode=(p:Row|undefined):ReviewMode=>!p?.ai_review?'self':p.ai_decides?'decide':'help';
export const modeName:Record<ReviewMode,string>={self:'Я сам',help:'ИИ помогает',decide:'ИИ решает'};
export const modeNote:Record<ReviewMode,string>={self:'ИИ показывает проверки, решение за вами.',help:'ИИ отбирает: что не хватает, пишет участнику, остальное одобряете вы.',decide:'ИИ сам одобряет заявки и проверяет документы, если сомнений нет. Вам — только спорное.'};
// A request the list may approve at once: every rule passed and no document of the right waits for a look.
const clean=(r:Row)=>r.ai_verdict==='approve'&&!Number(r.rights_waiting)&&!String(r.reference||'').startsWith('Проверка документа о праве');

export function Reviews({go,start}:Nav&{start?:string}){
 // Board D-030 (2026-12-21): one strip «Ждут вас / Ждут участника / Решено» and a «Показывать тестовые» switch instead of
 // five tabs over the edge; places and IDs in their own groups of «Ждут вас», an empty group says «Нет ожидающих».
 const d=useAdmin('reviews'),[tab,setTab]=useState<'yours'|'waiting'|'done'>(start==='waiting'?'waiting':'yours'),ids=useAdmin('identity'),[newest,setNewest]=useState(false),[picked,setPicked]=useState<string[]>([]),[rejectMany,setRejectMany]=useState(false),[batchError,setBatchError]=useState('');
 if(!d.data)return <Loading error={d.error}/>;
 const mode=reviewMode(d.data.policy),auto=mode!=='self',pending:Row[]=d.data.pendingReviews||[],decided:Row[]=(d.data.decided||d.data.aiDecided||[]).filter((r:Row)=>!Number(r.synthetic));
 // Q-622: turned down with a remark and not sent again yet: the participant is fixing it, so it waits for them too.
 // Q-622: IDs decided this week (role 'identity') stand beside places and participants.
 const named=(r:Row)=>r.role==='owner'?(r.title||t('Без названия')):r.role==='identity'?t('{v} · удостоверение',{v:r.name||t('Участник')}):r.name,shown=(r:Row)=>r.role==='identity'?()=>go({id:'user',title:'Участник',param:{id:r.user_id,name:r.name}}):r.role==='owner'&&r.property_id?()=>go({id:'property',title:'Объект',param:{id:r.property_id,title:r.title,city:r.city}}):undefined;/* Q-902: a decided place opens its card too */
 const fixing=decided.filter(r=>r.status==='rejected'&&!Number(r.resubmitted)),who=(r:Row)=>r.by==='you'?t('вы'):r.by==='admin'?t('администратор'):t('ИИ');
 const yours=waitingReviews(d.data),fixWaiting=auto?pending.filter(r=>!r.synthetic&&r.ai_verdict==='fix'):[],waiting=[...fixWaiting,...fixing],ready=yours.filter(clean);
 // Q-901 (Дулат 28.12): no «Тестовые» switch in the admin lists; test ones are approved by the background (PR #374).
 const realIds=(ids.data?.queue||[] as Row[]).filter((q:Row)=>!q.synthetic);
 // D-048: «сначала давние» by default — whoever waits longer goes first, so new places reach the map sooner.
 const order=(list:Row[])=>[...list].sort((x,y)=>((Number(x.created_at)||0)-(Number(y.created_at)||0))*(newest?-1:1));
 const places=order(yours.filter((r:Row)=>r.role==='owner')),people=order(yours.filter((r:Row)=>r.role!=='owner'));
 // D-048: a place line is its cover, «город · адрес · цена» and, in amber, «ждёт 12 мин · что сказал ИИ».
 // D-066 (Q-812, agreed 2026-12-27): the whole row opens the check (›), no dark «Открыть» in each row, so the title takes two
 // lines and the address and the price are not cut.
 const row=(r:Row)=><Line key={r.id+':'+r.version} icon={r.role==='owner'?'building':'user'} thumb={r.role==='owner'&&r.property_id?{propertyId:r.property_id,photoId:r.cover||undefined}:undefined} title={r.role==='owner'?(r.title||t('Без названия')):r.name} note={r.role==='owner'?[r.city,r.address,r.price_line||(r.price?money(r.price):'')].filter(Boolean).join(' · '):t('исполнитель')} note2={[waited(r.created_at),mode==='decide'&&r.ai_verdict==='approve'&&Number(r.rights_waiting)?t('Правила пройдены, ИИ проверит документ о праве в ближайшие минуты'):reviewSummary(r)].filter(Boolean).join(' · ')} onPress={()=>go({id:'review',title:'Проверка',param:r})}/>;
 // D-048: a circle picks a place for the batch below («Отклонить» with one remark, «Открыть выбранное (N)» one by one).
 const pick=(id:string)=>setPicked(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
 const line=(r:Row)=>r.role!=='owner'||tab!=='yours'||Number(r.synthetic)?row(r):<View key={r.id+':'+r.version} style={w.pickRow}>
  <Pressable accessibilityRole="checkbox" accessibilityState={{checked:picked.includes(r.id)}} accessibilityLabel={t('Выбрать: {v}',{v:r.title||t('Без названия')})} onPress={()=>pick(r.id)} hitSlop={8} style={w.pickHit}><View style={[w.ring,picked.includes(r.id)&&w.ringOn]}>{picked.includes(r.id)&&<Text style={w.tick}>✓</Text>}</View></Pressable>
  <View style={{flex:1,minWidth:0}}>{row(r)}</View></View>;
 const chosen=places.filter(r=>picked.includes(r.id));
 const openChosen=()=>{if(!chosen.length)return;setPicked([]);go({id:'review',title:'Проверка',param:{...chosen[0],queue:chosen.slice(1)}});};
 // Codex PR #405: a failed rejection keeps its circle, and the administrator sees how many did not go through.
 const rejectChosen=async(text:string)=>{const failed:string[]=[];setBatchError('');
  for(const r of chosen)if(!await d.save('reviews/decide',{id:r.id,status:'rejected',expectedVersion:r.version,confirmed:true,method:'Администратор по проверке ИИ',notes:text},false))failed.push(r.id);
  setRejectMany(false);setPicked(failed);await d.load();
  if(failed.length)setBatchError(t('Не отклонены: {n} из {all}. Они остались выбраны — откройте их по одной.',{n:failed.length,all:chosen.length}));};
 const idLine=(q:Row)=><Line key={q.user_id} icon="user" title={q.name||t('Участник')} note={[q.refusal||q.refused_at?t('Удостоверение · повторно · фото: {n}',{n:q.photos}):t('Удостоверение · фото: {n}',{n:q.photos}),waited(q.since)].filter(Boolean).join(' · ')} onPress={()=>go({id:'review',title:'Удостоверение',param:{identity:true,refusal:q.refusal,refused_at:q.refused_at,user_id:q.user_id,name:q.name,roles:q.roles}})}/>;
 const bulk=async(scope:'clean'|'test')=>{await d.save('reviews/approve-all',{scope,confirmed:true});void ids.load();};
 const none=<Line title={t('Нет ожидающих')}/>;
 // Q-577: an empty count is left out, so the third chip «Решено» fits the strip on a 390 pt phone.
 return <View>
  <Tabs value={tab} onChange={setTab} items={[['yours',t('Ждут вас'),yours.length+realIds.length],['waiting',t('Ждут участника'),waiting.length||undefined],['done',t('Решено'),decided.length||undefined]]}/>
  {/* Q-901: the order is chosen only where it works, on «Ждут вас». */}{tab==='yours'&&<View style={w.sortRow}><Pressable accessibilityRole="button" accessibilityLabel={t('Порядок: {v}. Сменить',{v:newest?t('сначала новые'):t('сначала давние')})} onPress={()=>setNewest(v=>!v)} hitSlop={8} style={({pressed})=>[w.sort,pressed&&{opacity:.6}]}><Text style={a.note}>{newest?t('сначала новые'):t('сначала давние')} ▾</Text></Pressable>
</View>}
  {tab==='yours'&&<>
   {ready.length>0&&<Group><Line icon="check" title={t('Без замечаний: {n}',{n:ready.length})} note={t('Правила пройдены, документов на сверку нет. Удостоверения подтверждаются отдельно.')}/>
    <View style={w.swipe}><SwipeConfirm label={t('Проведите: одобрить {n}',{n:ready.length})} disabled={d.busy} onConfirm={()=>void bulk('clean')}/></View></Group>}
   <Group title={places.length?t('Жильё · {n}',{n:places.length}):t('Жильё')}>{places.length?places.map(line):yours.length||realIds.length?none:<Line title={auto?t('Всё спокойно: спорных заявок нет'):t('Новых заявок пока нет')}/>}</Group>
   <Group title={t('Удостоверения и исполнители')}>{!ids.data&&!people.length?<Loading error={ids.error}/>:people.length||realIds.length?<>{people.map(line)}{realIds.map(idLine)}</>:none}</Group>
   {mode==='decide'&&realIds.length>0&&<Note text={t('ИИ смотрит удостоверения сам и подтверждает, если ФИО совпадает и сомнений нет. Здесь остаются те, в которых он сомневается.')}/>}</>}
  {tab==='waiting'&&<><Group>{waiting.length?<>{fixWaiting.map(line)}{fixing.map(r=><Line key={'fix:'+r.id} icon={r.role==='owner'?'building':'user'} title={named(r)} onPress={shown(r)} note={[t('Отклонено')+' · '+who(r)+' · '+when(r.reviewed_at),String(r.notes||'').trim()].filter(Boolean).join('\n')}/>)}</>:<Line title={t('Никто не дорабатывает заявку')}/>}</Group>{fixWaiting.length>0&&<Note text={t('ИИ уже написал, что добавить, и проверит снова сам, когда всё будет на месте.')}/>}</>}
  {tab==='done'&&<Group>{decided.length?decided.map(r=><Line key={r.id} icon={r.role==='owner'?'building':'user'} title={named(r)} onPress={shown(r)} note={[(r.status==='approved'?t('Одобрено'):t('Отклонено'))+' · '+who(r)+' · '+when(r.reviewed_at),r.status==='rejected'?String(r.notes||'').trim():''].filter(Boolean).join('\n')}/>):<Line title={t('За неделю решений нет')}/>}</Group>}
  {tab==='yours'&&chosen.length>0&&<View style={w.batch}><Pressable accessibilityRole="button" disabled={d.busy} onPress={()=>setRejectMany(true)} style={({pressed})=>[w.batchLight,(pressed||d.busy)&&{opacity:.6}]}><Text style={w.batchLightText}>{t('Отклонить')}</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={d.busy} onPress={openChosen} style={({pressed})=>[w.batchDark,(pressed||d.busy)&&{opacity:.6}]}><Text style={w.batchDarkText}>{t('Открыть выбранное ({n})',{n:chosen.length})}</Text></Pressable></View>}
  {!!batchError&&<Text accessibilityRole="alert" style={[a.note,{color:C.danger,marginTop:8}]}>{batchError}</Text>}
  <TextSheet visible={rejectMany} title={t('Замечание владельцам · {n}',{n:chosen.length})} note={t('Каждый владелец получит его пушем и исправит объект.')} placeholder={t('Например: добавьте фото санузла и кухни.')} button={t('Отклонить {n}',{n:chosen.length})} busy={d.busy} onClose={()=>setRejectMany(false)} onSubmit={text=>void rejectChosen(text)}/>
  <Group space><Line icon="zap" title={t('Кто проверяет')} value={t(modeName[mode])} note={t(modeNote[mode])} onPress={()=>go({id:'policy',title:'Правила допуска'})}/></Group>
  <Said error={d.error} note={d.note}/>
 </View>;
}

async function docsOf(path:string,photo:string):Promise<Row>{
 const r=await request('/api/admin/'+path);
 const docs=await Promise.all((r.docs||[]).filter((d:Row)=>!d.checked_at).map(async(d:Row)=>({...d,uri:(await request('/api/admin/'+photo+encodeURIComponent(d.id)).catch(()=>null))?.data||''})));
 return {...r,docs};
}
// The documents of a request, seen only by the administrator: loaded on a tap, the photos are deleted after the decision.
// Under each photo: which one it is and what the rules found (camera or gallery, the same picture elsewhere); above them
// what is missing in the set and what the AI helper said. «Проверить фото ИИ» asks the AI only on the administrator's tap.
// open: shown at once (the page of one ID). onState: the parent hears whether anything waits for a decision.
// The ID photos the administrator opened in a card (Q-621): sent with an approval so it confirms exactly those.
// Only when every photo really loaded (Codex): a placeholder of a failed load is not a look at the ID.
export const seenIds=(v:Row)=>!v?.checked&&Array.isArray(v?.docs)&&v.docs.length&&v.docs.every((x:Row)=>!!x.uri)?v.docs.map((x:Row)=>String(x.id)):undefined;
export function Docs({path,photo,title,ai,open:start=false,onState}:{path:string;photo:string;title:string;ai?:{route:string;body:Row};open?:boolean;onState?:(v:Row)=>void}){
 const [open,setOpen]=useState(start),[v,setV]=useState<Row|null>(null),[error,setError]=useState(''),[big,setBig]=useState(''),[asking,setAsking]=useState(false);
 const failed=(e:unknown)=>setError(e instanceof Error?e.message:t('Не получилось.'));
 const got=(next:Row)=>{setV(next);onState?.(next);};
 async function load(){setOpen(o=>!o);if(v)return;try{got(await docsOf(path,photo));}catch(e){failed(e);}}
 useEffect(()=>{if(!start)return;let live=true;docsOf(path,photo).then(next=>{if(live)got(next);},e=>{if(live)failed(e);});return()=>{live=false;};},[]); // eslint-disable-line react-hooks/exhaustive-deps
 async function askAi(){if(!ai)return;setAsking(true);setError('');try{const r=await request('/api/admin/'+ai.route,ai.body);setV(x=>x?{...x,checks:r.checks||[],aiChecked:true}:x);}catch(e){setError(e instanceof Error?e.message:t('Не получилось.'));}finally{setAsking(false);}}
 const n=v?.docs?.length,risky=(v?.docs||[]).some((d:Row)=>(d.flags||[]).some((f:Row)=>f.state==='risk'))||(v?.checks||[]).some((f:Row)=>f.state==='risk');
 const shown=(v?.docs as Row[]|undefined)?.find(d=>d.id===big);
 return <><Line icon="file" title={title} dot={v&&n&&risky?'red':undefined} value={v?(v.checked?t('проверено'):n?t('фото: {n}',{n}):t('не приложено')):undefined} onPress={()=>void load()}/>
  {open&&<View style={w.docs}>{error&&!v?<Text style={a.note}>{error}</Text>:!v?<Text style={a.note}>{t('Загружаем…')}</Text>:<>
   {!!v.names&&<Text style={a.note}>{t('Профиль: {a} · Получатель Kaspi: {b}',{a:v.names.profile||'—',b:v.names.recipient||t('не указан')})}</Text>}
   {(v.checks as Row[]|undefined)?.map((c,i)=><Check key={'c'+i} ok={c.state!=='risk'} text={c.note}/>)}
   <View style={w.photos}>{(v.docs as Row[]).map(d=><View key={d.id} style={w.one}>
    {d.uri?<Pressable accessibilityRole="imagebutton" accessibilityLabel={t('Открыть фото крупно')} onPress={()=>setBig(big===d.id?'':d.id)}><Image source={{uri:d.uri}} style={w.photo} alt={d.label||title}/></Pressable>:<View style={w.photo}/>}
    {!!d.label&&<Text style={w.label}>{t(d.label)}</Text>}
    {(d.flags as Row[]|undefined)?.map((f,i)=><Check key={i} ok={f.state!=='risk'} text={f.note}/>)}
   </View>)}</View>
   {!!shown?.uri&&<Pressable accessibilityRole="imagebutton" accessibilityLabel={t('Свернуть фото')} onPress={()=>setBig('')}><Image source={{uri:shown.uri}} style={w.big} resizeMode="contain" alt={shown.label||title}/></Pressable>}
   {!n&&<Text style={a.note}>{v.checked?t('Уже проверено, фото удалено.'):t('Не приложено. Гости увидят «не проверено».')}</Text>}
   {!!n&&!!ai&&<Link title={asking?t('ИИ смотрит фото…'):v.aiChecked?t('Проверить фото ИИ ещё раз'):t('Проверить фото ИИ')} disabled={asking} onPress={()=>void askAi()}/>}
   {!!error&&<Text style={a.note}>{error}</Text>}
  </>}</View>}
 </>;
}

/** «Принять» / «Отклонить с замечанием» for an ID: the participant gets the reason as a push and in the notices. */
export function IdentityDecide({userId,onDone}:{userId:string;onDone:()=>void}){
 const d=useAdmin(null),[rejecting,setRejecting]=useState(false),[match,setMatch]=useState(false);
 const decide=async(action:'confirm'|'reject',reason?:string)=>{if(await d.save('identity/decide',{userId,action,namesMatch:action==='confirm'||undefined,reason},false))onDone();};
 return <><Bottom>
  <Pressable accessibilityRole="checkbox" accessibilityState={{checked:match}} onPress={()=>setMatch(v=>!v)} style={[a.row,{paddingHorizontal:4}]}><View style={a.wide}><Text style={a.title}>{t('ФИО и лицо совпадают')}</Text><Text style={a.note}>{t('С профилем, а на селфи — с фото в удостоверении')}</Text></View><Switch accessibilityLabel={t('ФИО и лицо совпадают')} value={match} onValueChange={setMatch} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface}/></Pressable>
  <SwipeConfirm label={t('Проведите, чтобы принять')} disabled={d.busy||!match} onConfirm={()=>void decide('confirm')}/>
  <Link title={t('Отклонить с замечанием')} danger onPress={()=>setRejecting(true)}/>
 </Bottom>
 <TextSheet visible={rejecting} title={t('Замечание участнику')} note={t('Участник получит его пушем и снимет удостоверение заново.')} placeholder={t('Например: на фото не удостоверение. Снимите лицевую сторону целиком.')} button={t('Отклонить')} busy={d.busy} onClose={()=>setRejecting(false)} onSubmit={v=>{setRejecting(false);void decide('reject',v);}}/>
 <Said error={d.error} note={d.note}/></>;
}

// Q-641: one reason is one remark: a check of the AI about the same thing the place still misses (text, photos, the point)
// is not counted and sent a second time.
const SAME:Record<string,RegExp>={description:/описан|сипаттам|description/i,photos:/фото|photo/i,map:/карт|map/i};
// Q-499: a check under another key that names the same thing before its colon («Фото: 1, нужно не меньше 3») is the same remark too.
const sameOf=(c:Row)=>SAME[String(c.key)]||Object.values(SAME).find(re=>{const head=String(c.note||'').split(':');return head.length>1&&re.test(head[0]);});
// Q-877: «Раньше проверка уже не проходила» is a note of the AI for the administrator, never a remark to the owner.
const internal=(c:Row)=>c.key==='history';
export const coveredBy=(c:Row,missing:string[])=>{const re=sameOf(c);return !!re&&missing.some(m=>re.test(m));};
export function Review({review:r,back,go}:{review:Row}&Nav){
 const d=useAdmin(null),[rejecting,setRejecting]=useState(false),[done,setDone]=useState(false),[anyway,setAnyway]=useState(false),[showPassed,setShowPassed]=useState(false),[idSeen,setIdSeen]=useState<string[]>(),[recipient,setRecipient]=useState(false),{place,error}=usePlace(r.role==='owner'&&r.property_id?r.property_id:undefined);
 const owner=r.role==='owner',rightsOnly=String(r.reference||'').startsWith('Проверка документа о праве'),checks:Row[]=r.ai_checks||[],risks=checks.filter(c=>c.state==='risk'),fixes=checks.filter(c=>c.state==='fix');
 if(r.identity)return <View><Title title={r.name||t('Участник')} note={r.refused_at?t('Удостоверение личности · повторно'):t('Удостоверение личности')}/>
  {/* Q-648: what was wrong last time, so the administrator checks exactly that on the new photos. */}
  {!!r.refused_at&&<Group><Line icon="alert" title={t('Отклонено {date}',{date:when(r.refused_at)})} note={String(r.refusal||'').trim()||undefined}/></Group>}
  <Group><Docs open path={'identity/docs?userId='+encodeURIComponent(r.user_id)} photo="identity/photo?id=" title={t('Удостоверение')} ai={{route:'identity/ai',body:{userId:r.user_id}}}/></Group>
  <IdentityDecide userId={r.user_id} onDone={back}/></View>;
 const passed=checks.filter(c=>c.state!=='risk'&&c.state!=='fix');
 const missing:string[]=owner&&place&&!place.published?(place.missing||[]):[],remarks=[...missing.map(m=>t('Владельцу: {v}',{v:m})),...[...risks,...fixes].filter(c=>!coveredBy(c,missing)&&!internal(c)).map(c=>String(c.note))];
 const decide=async(status:'approved'|'rejected',reason='')=>{
  const ok=await d.save('reviews/decide',{id:r.id,status,expectedVersion:r.version,confirmed:true,method:'Администратор по проверке ИИ',notes:status==='approved'?(risks.length?'Проверено вручную: '+risks.map(c=>c.note).join('; '):'Проверено администратором'):reason,namesMatch:status==='approved'?true:undefined,identityOnly:status==='approved'?idSeen:undefined,validUntil:!owner&&status==='approved'?new Date(Date.now()+180*86400000).toISOString():undefined},false);
  // The answer stays on the screen until the administrator goes back (Q-076, 2026-12-09): «одобрено, покажется после
  // трёх фото и адреса» must not read as «уже на карте».
  if(ok)setDone(true);
 };
 return <View>
  {/* D-009: what keeps the place off the map comes first with its count, the photos are a strip, the text and documents rows;
    while there are remarks the main step returns it to the owner, «Одобрить без исправлений» is the second line. */}
  <Title title={owner?(r.title||t('Без названия')):r.name} note={owner?[[r.name,[r.city,r.district].filter(Boolean).join(', '),r.price_line||(r.price?money(r.price):'')].filter(Boolean).join(' · '),t('Подана {v}',{v:when(r.created_at)})].join('\n'):t('Исполнитель · отклик на уборку')}/>
  {/* Q-877: sent again after a refusal: what the administrator asked last time, and how many photos there are now. */}
  {!!r.last_refused_at&&<Group><Line icon="alert" title={/* Q-1038: taken off the map by an admin is not a refused check. */r.last_refusal_method==='Снято с показа администратором'?t('Снято с показа {date}',{date:when(r.last_refused_at)}):t('Отклонено {date}',{date:when(r.last_refused_at)})} note={[String(r.last_refusal||'').trim(),owner&&r.property_id?t('Сейчас фото: {n}',{n:Number(r.photos)||0}):''].filter(Boolean).join('\n')||undefined}/></Group>}
  {owner&&!!r.property_id&&!done&&<Blocking place={place} count/>}
  {/* Q-499: only what is not passed is a row; the passed checks fold into one line «Пройдено: N». */}
  {checks.length?<>{checks.filter(c=>!coveredBy(c,missing)&&(c.state==='risk'||c.state==='fix')).map(c=><Check key={c.key} ok={false} text={c.note}/>)}
   {passed.length>0&&<Pressable accessibilityRole="button" accessibilityState={{expanded:showPassed}} onPress={()=>setShowPassed(v=>!v)} style={({pressed})=>[pressed&&{opacity:.6}]}><Check ok text={t('Пройдено: {n}',{n:passed.length})+(showPassed?'':' ›')}/></Pressable>}
   {showPassed&&passed.map(c=><Check key={c.key} ok text={c.note}/>)}</>:<Check ok wait={!r.ai_verdict} text={reviewSummary(r)}/>}
  {owner&&!!r.property_id&&<View style={{marginTop:8}}><PlaceView place={place} error={error} compact/></View>}
  <Group>
   {owner&&!r.property_id&&<Line title={t('Адрес')} note={r.address||t('не указан')}/>}
   {(!owner||!r.property_id)&&<Line title={t('Подана')} value={when(r.created_at)}/>}
   {owner&&!!r.property_id&&<Docs path={'rights?propertyId='+encodeURIComponent(r.property_id)} photo="rights/photo?id=" title={t('Документ о праве сдавать')} ai={{route:'rights/ai',body:{propertyId:r.property_id}}}/>}
   {/* Q-621: the approval confirms the ID only when its photos were opened here (seenIds). */}
   <Docs path={'identity/docs?userId='+encodeURIComponent(r.user_id)} photo="identity/photo?id=" title={t('Удостоверение личности')} ai={{route:'identity/ai',body:{userId:r.user_id}}} onState={v=>{setIdSeen(seenIds(v));setRecipient(!!v?.names?.recipient);}}/>
  </Group>
  {/* Q-650: the administrator confirms only the checks made here: the ID when it was opened, Kaspi when there is a recipient. */}
  <Note text={!idSeen?.length?t('Проводя, вы подтверждаете: сведения, фото и описание проверены.'):recipient?t('Проводя, вы подтверждаете: сведения, фото и описание проверены, ФИО в удостоверении совпадает с профилем и получателем Kaspi.'):t('Проводя, вы подтверждаете: сведения, фото и описание проверены, ФИО в удостоверении совпадает с профилем.')}/>
  {done?<Bottom><Said error="" note={d.note||t('Решение сохранено.')}/>{/* D-048: the next of the picked places. */}{(r.queue||[]).length>0&&<Link title={t('Следующая выбранная · ещё {n}',{n:r.queue.length})} onPress={()=>{const [next,...rest]=r.queue;back();go({id:'review',title:'Проверка',param:{...next,queue:rest}});}}/>}<Link title={t('Вернуться к проверкам')} onPress={back}/></Bottom>
   :remarks.length&&!anyway?<Bottom><Pressable accessibilityRole="button" disabled={d.busy} onPress={()=>setRejecting(true)} style={({pressed})=>[rv.dark,(pressed||d.busy)&&{opacity:.6}]}><Text style={rv.darkText}>{t(remarks.length===1?'Вернуть владельцу · 1 замечание':remarks.length<5?'Вернуть владельцу · {n} замечания':'Вернуть владельцу · {n} замечаний',{n:remarks.length})}</Text></Pressable><Link title={t('Одобрить без исправлений')} onPress={()=>setAnyway(true)}/></Bottom>
   :<Bottom><SwipeConfirm label={t('Проведите, чтобы одобрить')} disabled={d.busy} onConfirm={()=>void decide('approved')}/><Link title={rightsOnly?t('Отклонить документ с замечанием'):t('Отклонить с замечанием')} danger onPress={()=>setRejecting(true)}/></Bottom>}
  <TextSheet visible={rejecting} title={t('Замечание участнику')} note={rightsOnly?t('Владелец получит его пушем, фото документа удалятся, жильё останется на карте без отметки «проверено».'):t('Участник получит его пушем и в уведомлениях.')} initial={remarks.join('. ')} button={t('Отклонить')} busy={d.busy} onClose={()=>setRejecting(false)} onSubmit={v=>{setRejecting(false);void decide('rejected',v);}}/>
  <Said error={d.error}/>
 </View>;
}

export function Issues({go}:Nav){
 const d=useAdmin('governance'),[tab,setTab]=useState<'yours'|'ai'|'done'>('yours');
 if(!d.data)return <Loading error={d.error}/>;
 const now=Date.now()/1000,all:Row[]=d.data.tickets||[],open=all.filter(x=>x.status!=='resolved'),yours=waitingIssues(d.data),ai=open.filter(x=>!yours.includes(x)),done=all.filter(x=>x.status==='resolved');
 const line=(x:Row)=>{const late=(x.deadline<=now&&!x.answered);return <Line key={x.issue_id+':'+x.version} icon="messages" dot={(x.priority==='urgent'&&!x.answered)||late?'red':undefined} title={x.description?issueTitle(String(x.description)).slice(0,70):x.property_title} note={[t(roleName[x.opened_role]||'Участник'),x.property_title,x.status==='resolved'?t('решено {v}',{v:when(x.resolved_at||x.updated_at)}):late?t('срок прошёл {v} назад',{v:span(now-x.deadline)}):x.answered?t('ответили · ждёт решения'):t('осталось {v}',{v:span(x.deadline-now)})].filter(Boolean).join(' · ')} value={x.priority==='urgent'&&x.status!=='resolved'?t('Срочно'):undefined} onPress={()=>go({id:'issue',title:'Обращение',param:{...x,currentUserId:d.data?.currentUserId}})}/>;};
 const list=tab==='yours'?yours:tab==='ai'?ai:done;
 return <View>
  <Tabs value={tab} onChange={setTab} items={[['yours',t('Ждут вас'),yours.length],['ai',t('Ведёт ИИ'),ai.length],['done',t('Решены'),done.length]]}/>
  <Group>{list.length?list.map(line):<Line title={tab==='yours'?t('Срочных и просроченных обращений нет'):tab==='ai'?t('ИИ сейчас ничего не ведёт'):t('Решённых пока нет')}/>}</Group>
  <Note text={t('ИИ ставит срочность и срок ответа, напоминает сторонам. Сюда попадает срочное, просроченное и то, что вы взяли себе.')}/>
  <Said error={d.error}/>
 </View>;
}
const actions:Row={triage:'Срочность и срок',claim:'Взято в работу',release:'Возвращено в очередь',note:'Комментарий',resolve:'Решение',reopen:'Открыто повторно',takeover:'Смена ответственного',source_resolved:'Решение участника',bypass_warning:'Предупреждение за обход'};
export function Issue({ticket:x,back}:{ticket:Row}&Nav){
 const d=useAdmin(null),key=useRef(uid()),[mode,setMode]=useState<''|'resolve'|'note'|'internal'>(''),[history,setHistory]=useState(false);
 const [version,setVersion]=useState<number>(x.version),[mine,setMine]=useState(false),[added,setAdded]=useState<Row[]>([]);
 // Q-154: what this admin just sent stands in «История» at once, not after a new visit.
 const past:Row[]=[...(x.history||[]),...added];
 const bypassUser=['owner','cleaner'].includes(x.other_role)?x.other_user:['owner','cleaner'].includes(x.opened_role)?x.opened_by:'';
 const now=Date.now()/1000,late=(x.deadline<=now&&!x.answered),ai=(x.history||[]).find((h:Row)=>h.actor_id==='ai-administrator'),resolved=x.status==='resolved';
 useEffect(()=>{setMine(!!x.assigned_to&&x.assigned_to===x.currentUserId);},[]); // eslint-disable-line react-hooks/exhaustive-deps
 const send=(action:string,v:number,extra:Row={})=>d.save('governance/ticket',{issueId:x.issue_id,expectedVersion:v,action,requestKey:key.current+':'+action,...extra},false);
 async function claim(){const r=await send('claim',version);if(r){setVersion(r.version??version+1);setMine(true);}return r;}
 async function submit(text:string){
  let v=version;
  if(mode==='resolve'&&!mine&&!x.assigned_to){const c=await claim();if(!c)return;v=c.version??v+1;}
  const r=await send(mode==='internal'?'note':mode,v,{note:text,confirmed:true,visibility:mode==='internal'?'operators':'participants'});
  if(r){key.current=uid();setMode('');if(mode==='resolve')back();else{setVersion(r.version??v+1);setAdded(a=>[...a,{id:'sent:'+key.current,action:'note',visibility:mode==='internal'?'operators':'participants',created_at:Date.now()/1000,body:mode==='internal'?text:t('Вы сторонам: «{v}»',{v:text})}]);setHistory(true);}}
 }
 return <View>
  <Title title={clip(String(x.description||''),80)||x.property_title} note={[t(roleName[x.opened_role]||'Участник'),x.property_title,when(x.created_at)].filter(Boolean).join(' · ')}/>
  {!!x.description&&<Quote text={x.description}/>}
  <Group>
   {!!ai&&<Line title={t('ИИ')} note={upper(String(ai.body).replace(/^ИИ-администратор:\s*/,''))}/>}
   <Line title={t('Ведёт')} value={x.assigned_to||mine?(mine?t('вы'):t('другой оператор')):t('ИИ-администратор')}/>
   {!resolved&&<Line title={t('Срок ответа')} value={late?t('прошёл {v} назад',{v:span(now-x.deadline)}):when(x.deadline)} dot={late?'red':undefined}/>}
   {resolved&&<Line title={t('Решение')} note={x.resolution||'—'}/>}
   {past.length>0&&<Line title={t('История')} value={String(past.length)} onPress={()=>setHistory(v=>!v)}/>}
  </Group>
  {history&&<Group>{past.map(h=><Line key={h.id} title={t(actions[h.action]||'Событие')+(h.visibility==='operators'?' · '+t('только операторам'):'')} note={when(h.created_at)+' · '+String(h.body||'')}/>)}</Group>}
  <Bottom>
   {!resolved&&<SwipeConfirm label={t('Проведите: ответить и закрыть')} disabled={d.busy||(!!x.assigned_to&&!mine)} onConfirm={()=>setMode('resolve')}/>}
   <Link title={t('Написать сторонам')} onPress={()=>setMode('note')}/>
   <Link title={t('Заметка только для операторов')} onPress={()=>setMode('internal')}/>
   {!resolved&&!x.assigned_to&&!mine&&<Link title={t('Взять себе')} disabled={d.busy} onPress={()=>void claim()}/>}
   {/* Q-148: the side asked about (owner or cleaner) can be warned for a deal out of the service right here. */}
   {!!bypassUser&&<WarnBypassLink userId={bypassUser} source={'issue:'+x.issue_id} warned={(x.history||[]).some((h:Row)=>h.action==='bypass_warning')} render={l=><Link danger {...l}/>}/>}
  </Bottom>
  <TextSheet visible={!!mode} title={mode==='resolve'?t('Решение'):mode==='internal'?t('Заметка для операторов'):t('Сообщение сторонам')} note={mode==='resolve'?t('Его увидят обе стороны, обращение закроется.'):mode==='internal'?t('Участники её не увидят.'):undefined} button={mode==='resolve'?t('Закрыть обращение'):t('Отправить')} busy={d.busy} onClose={()=>setMode('')} onSubmit={v=>void submit(v)}/>
  <Said error={d.error} note={d.note}/>
 </View>;
}

export function Reports({go,start}:Nav&{start?:string}){
 const d=useAdmin('reports'),[tab,setTab]=useState<'queue'|'objections'|'hidden'>((start as 'queue')||'queue');
 if(!d.data)return <Loading error={d.error}/>;
 const queue:Row[]=d.data.queue||[],hidden:Row[]=d.data.hidden||[],objections:Row[]=d.data.objections||[],openObj=objections.filter(o=>o.status==='open');
 return <View>
  <Tabs value={tab} onChange={setTab} items={[['queue',t('Решить'),Number(d.data.queueTotal??queue.length)],['objections',t('Возражения'),openObj.length],['hidden',t('Скрыто ИИ'),hidden.length]]}/>
  {tab==='queue'&&<Group>{queue.length?queue.map(r=><Line key={r.id+':'+(r.version||0)} icon="flag" title={r.target_kind==='ai'?t('Ответ ИИ-администратора'):t('Сообщение в чате')} note={t(roleName[r.role]||'Участник')+' · '+when(r.created_at)+' · '+r.reason} onPress={()=>go({id:'report',title:'Жалоба',param:r})}/>):<Line title={t('Новых жалоб нет')}/>}</Group>}
  {tab==='objections'&&<Group>{objections.length?objections.map(o=><Line key={o.id} icon="user" dot={o.status==='open'&&o.late?'red':undefined} title={o.name||t('Участник')} note={o.status==='open'?(o.late?t('Срок ответа прошёл'):t('Ответить до {v}',{v:when(o.due_at)})):t('Отвечено: {v}',{v:o.answer})} onPress={o.status==='open'?()=>go({id:'report',title:'Возражение',param:{...o,objection:true}}):undefined}/>):<Line title={t('Открытых возражений нет')}/>}</Group>}
  {tab==='hidden'&&<Group>{hidden.length?hidden.map(r=><Line key={r.id} icon="eye" title={!r.hidden?t('Сообщение возвращено'):upper(String(r.resolution||t('Сообщение скрыто')).replace(/^Скрыто ИИ-администратором:\s*/,'').replace(/\.\s*Администратор может восстановить\.?$/,''))} note={t('Жалоба: {v}',{v:r.reason})} value={r.hidden?t('Вернуть'):undefined} onPress={r.hidden?async()=>{const seen=await d.save('reports/action',{action:'inspect',reportId:r.id,reason:'Проверка решения ИИ'},false);if(seen?.material)await d.save('reports/action',{action:'moderate',reportId:r.id,decision:'restore',expectedVersion:seen.material.version,reason:'Администратор вернул сообщение'});}:undefined}/>):<Line title={t('За неделю ИИ ничего не скрывал')}/>}</Group>}
  <Note text={t('Явное (телефоны, ссылки, мат, оплата мимо сервиса) ИИ скрывает сам. Оригинал сохраняется, вернуть можно здесь.')}/>
  <Said error={d.error} note={d.note}/>
 </View>;
}

export function Report({report:r,back}:{report:Row}&Nav){
 const d=useAdmin(null),[material,setMaterial]=useState<Row|null>(null);
 // Opening the message is an audited look, as on the site: it is read when the page opens.
 useEffect(()=>{if(r.objection)return;void d.save('reports/action',{action:'inspect',reportId:r.id,reason:'Разбор жалобы'},false).then(v=>{if(v?.material)setMaterial(v.material);});},[]); // eslint-disable-line react-hooks/exhaustive-deps
 if(r.objection)return <Objection o={r} back={back}/>;
 async function hide(){let version=material?.version;if(version===undefined){const seen=await d.save('reports/action',{action:'inspect',reportId:r.id,reason:'Разбор жалобы'},false);if(!seen?.material)return;version=seen.material.version;}
  if(await d.save('reports/action',{action:'moderate',reportId:r.id,decision:'hide',expectedVersion:version,reason:'Нарушение подтверждено администратором'},false)&&await d.save('reports/action',{action:'review',id:r.id,status:'resolved',resolution:'Сообщение скрыто администратором.'},false))back();}
 async function keep(){if(await d.save('reports/action',{action:'review',id:r.id,status:'resolved',resolution:'Нарушения нет, сообщение оставлено.'},false))back();}
 return <View>
  <Title title={r.target_kind==='ai'?t('Ответ ИИ-администратора'):t('Сообщение в чате')} note={t('{who} пожаловался · {v}',{who:t(roleName[r.role]||'Участник'),v:when(r.created_at)})}/>
  <Quote text={material?.body||t('Загружаем сообщение…')}/>
  <Group>
   <Line title={t('Причина жалобы')} note={r.reason}/>
   <Line title={t('ИИ')} note={r.ai_note?upper(r.ai_note):t('ИИ ещё не проверял')}/>
  </Group>
  <Bottom><SwipeConfirm label={t('Проведите, чтобы скрыть')} disabled={d.busy} onConfirm={()=>void hide()}/><Link title={t('Нарушения нет, оставить')} disabled={d.busy} onPress={()=>void keep()}/>{!!material?.author&&['owner','cleaner'].includes(material.authorRole)&&<WarnBypassLink userId={material.author} source={'report:'+r.id} render={l=><Link danger {...l}/>}/>}</Bottom>
  <Said error={d.error}/>
 </View>;
}

// «Не согласен с оценкой»: the episodes that lower the rating; a wrong one is ticked and cancelled with the answer.
function Objection({o,back}:{o:Row;back:()=>void}){
 const d=useAdmin(null),[cancel,setCancel]=useState<string[]>([]),[answering,setAnswering]=useState(false);
 const episodes:Row[]=o.episodes||[],key=(e:Row)=>e.kind+':'+e.id;
 return <View>
  <Title title={o.name||t('Участник')} note={t(roleName[o.role]||'Участник')+' · '+(o.late?t('срок ответа прошёл'):t('ответить до {v}',{v:when(o.due_at)}))}/>
  <Quote text={o.body}/>
  {!!o.reliability&&<Note text={t('Оценка сейчас: {v}',{v:(o.reliability.score?String(o.reliability.score).replace('.',','):t('нет'))+' · '+((o.reliability.facts||[]).join(', ')||o.reliability.label)})}/>}
  <Group title={t('Что снижает оценку')}>{episodes.length?episodes.map(e=>{const k=key(e),on=e.voided||cancel.includes(k);return <View key={k} style={a.row}><View style={a.wide}><Text style={a.title}>{e.note}</Text><Text style={a.note}>{e.title} · {when(e.at)}{e.voided?' · '+t('уже отменено'):''}</Text></View><Switch accessibilityLabel={t('Отменить: {v}',{v:e.note})} value={on} disabled={d.busy||e.voided} onValueChange={()=>setCancel(v=>v.includes(k)?v.filter(x=>x!==k):[...v,k])} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface}/></View>;}):<Line title={t('Отметок, которые снижают оценку, нет')}/>}</Group>
  {episodes.length>0&&<Note text={t('Включите ошибочное, оно отменится вместе с ответом.')}/>}
  <Bottom><SwipeConfirm label={cancel.length?t('Проведите: ответить и отменить {n}',{n:cancel.length}):t('Проведите, чтобы ответить')} disabled={d.busy} onConfirm={()=>setAnswering(true)}/></Bottom>
  <TextSheet visible={answering} title={t('Ответ участнику')} note={t('Что проверили и что решили.')} min={10} button={t('Ответить')} busy={d.busy} onClose={()=>setAnswering(false)} onSubmit={async v=>{setAnswering(false);if(await d.save('objections/answer',{id:o.id,answer:v,cancel},false))back();}}/>
  <Said error={d.error}/>
 </View>;
}

const w=StyleSheet.create({
 pickRow:{flexDirection:'row',alignItems:'center',gap:8},pickHit:{minHeight:44,minWidth:32,alignItems:'center',justifyContent:'center'},
 ring:{width:24,height:24,borderRadius:12,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},ringOn:{backgroundColor:C.ink,borderColor:C.ink},tick:{color:C.surface,fontSize:12,lineHeight:16,fontWeight:'700'},
 batch:{flexDirection:'row',gap:8,marginTop:16},batchLight:{minHeight:48,paddingHorizontal:20,borderRadius:T.radius.full,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center'},batchLightText:{...type.label,color:C.ink,fontWeight:'600'},
 batchDark:{flex:1,minHeight:48,borderRadius:T.radius.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center'},batchDarkText:{...type.label,color:C.onAccent,fontWeight:'600'},
 sortRow:{flexDirection:'row',alignItems:'center',gap:12},sort:{minHeight:44,justifyContent:'center'},
 docs:{paddingHorizontal:16,paddingBottom:12,gap:8},photos:{flexDirection:'row',flexWrap:'wrap',gap:12},photo:{width:140,height:100,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt},
 one:{width:'100%',gap:4},swipe:{paddingHorizontal:12,paddingBottom:12},label:{...type.label,color:C.ink,fontWeight:'600'},big:{width:'100%',height:420,borderRadius:T.radius.md,backgroundColor:C.surfaceAlt},
});

const rv=StyleSheet.create({dark:{minHeight:T.control.primary,borderRadius:T.radius.full,backgroundColor:C.ink,alignItems:'center',justifyContent:'center',paddingHorizontal:16},darkText:{...type.body,color:C.surface,fontWeight:'600'}});
