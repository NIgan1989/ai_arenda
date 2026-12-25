import {t,plural} from '../../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,TextInput,Pressable,Text,Switch} from 'react-native';
import {Group,a} from '../AccountRows';
import {SwipeConfirm} from '../SwipeConfirm';
import {s,C} from '../styles';
import {useAdmin,Said,Loading,Tabs,Line,Note,Title,Empty,Link,Bottom,TextSheet,Toggle,money,day,roleName,type Row} from './kit';
import type {Go} from './AdminHub';
import {Docs,IdentityDecide,seenIds} from './AdminWork';
import {usePlace,PlaceView,Blocking} from './Place';
import {WarnBypassLink} from '../BypassWatch';

// Участники: «Люди» and «Объекты» (board mobbin/admin). A search on top, a role or a state as tabs, one line per person or
// place; it opens on its own page where the rare steps (block, take off the map) are a line of text with a reason.
type Nav={go:Go;back:()=>void};
// A place in a list: its price in the words of its kind (lib/place-words.ts), the state of its check in one word.
const placePrice=(p:Row)=>p.price_line||money(p.price);
const checkWord=(status:unknown)=>status==='approved'?t('проверено'):status==='pending'?t('ждёт проверки'):status==='rejected'?t('отклонено'):'';
// Three lines (board D-019): the title, the city once and the owner, the state of showing with a coloured dot, so a place
// with a problem is seen without opening it. A place the administrator turned down is not «Скрыт владельцем» (Q-623).
const placeState=(p:Row):{text:string;tone:'red'|'amber'|'green'|'grey'}=>p.archived_at?{text:t('Удалено владельцем'),tone:'grey'}:p.restriction?{text:t('Владелец ограничен'),tone:'red'}:p.review_status==='pending'?{text:t('Ждёт проверки'),tone:'amber'}:p.review_status==='rejected'&&!p.published?{text:t('Отклонено · ждёт исправлений'),tone:'amber'}:!p.published?{text:t('Скрыт владельцем'),tone:'grey'}:!Number(p.has_location)?{text:t('Без точки на карте'),tone:'amber'}:{text:t('На карте')+(p.review_status==='approved'?' · '+t('проверено'):''),tone:'green'};
export function PlaceLine({p,go}:{p:Row;go:Go}){
 const st=placeState(p);
 return <Line icon="building" title={p.title} note={[p.city,p.owner_name].filter(Boolean).join(' · ')} status={{...st,text:[st.text,!!Number(p.synthetic)&&t('Тест'),p.review_status==='rejected'&&!!p.published&&checkWord(p.review_status)].filter(Boolean).join(' · ')}} value={placePrice(p)} onPress={()=>go({id:'property',title:'Объект',param:p})}/>;
}
// A person in a list (board D-010): the role letters in a circle, a short count on the right.
const roleLetters=(r:unknown)=>(Array.isArray(r)?r:[]).map(x=>x==='guest'?t('Г'):x==='owner'?t('В'):x==='cleaner'?t('И'):'').join('').slice(0,2)||'·';
const shortCount=(u:Row)=>{const p=Number(u.property_count)||0,c=Number(u.assignment_count)||0,b=Number(u.booking_count)||0;
 return p?p+' '+plural(p,['объект','объекта','объектов'],['place','places'],'нысан'):c?c+' '+plural(c,['уборка','уборки','уборок'],['cleaning','cleanings'],'тазалау'):b?b+' '+plural(b,['бронь','брони','броней'],['booking','bookings'],'брондау'):undefined;};
const roles=(r:unknown)=>(Array.isArray(r)?r:[]).map(x=>t(roleName[x]||x)).join(', ');

function Search({value,onChange,placeholder}:{value:string;onChange:(v:string)=>void;placeholder:string}){
 const [v,setV]=useState(value);
 useEffect(()=>{const id=setTimeout(()=>{if(v.trim()!==value)onChange(v.trim());},400);return()=>clearTimeout(id);},[v]); // eslint-disable-line react-hooks/exhaustive-deps
 return <TextInput accessibilityLabel={placeholder} value={v} onChangeText={setV} placeholder={placeholder} placeholderTextColor={C.muted} returnKeyType="search" maxLength={100} style={[s.field,{marginBottom:4}]}/>;
}
function Pages({page,total,limit,onPage}:{page:number;total:number;limit:number;onPage:(p:number)=>void}){
 const last=Math.max(0,Math.ceil(total/limit)-1);
 if(!last)return null;
 return <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:4}}>
  <Link title={'‹ '+t('Назад')} disabled={page<=0} onPress={()=>onPage(page-1)}/>
  <Text style={a.note}>{t('{a} из {b}',{a:page+1,b:last+1})}</Text>
  <Link title={t('Дальше')+' ›'} disabled={page>=last} onPress={()=>onPage(page+1)}/>
 </View>;
}

// The search, the tab and the page of «Люди» outlive a visit to a person (Q-108, 2026-12-09): after blocking someone the
// administrator comes back to the same list, not to the first page of everyone.
type PeopleRole=''|'guest'|'owner'|'cleaner'|'blocked';
// «Настоящие» first (2026-12-14): how many real people signed up, without the test participants of «Оживление».
type PeopleKind='real'|'test'|'';
const kept:{role:PeopleRole;kind:PeopleKind;search:string;page:number}={role:'',kind:'real',search:'',page:0};
export function Users({go}:Nav){
 const [role,setRoleNow]=useState<PeopleRole>(kept.role),[kind,setKindNow]=useState<PeopleKind>(kept.kind),[search,setSearchNow]=useState(kept.search),[page,setPageNow]=useState(kept.page);
 const setRole=(v:PeopleRole)=>{kept.role=v;setRoleNow(v);},setKind=(v:PeopleKind)=>{kept.kind=v;setKindNow(v);},setSearch=(v:string)=>{kept.search=v;setSearchNow(v);},setPage=(v:number)=>{kept.page=v;setPageNow(v);};
 const blocked=role==='blocked';
 const d=useAdmin(blocked?null:'users?'+new URLSearchParams({role,kind,search,page:String(page)}).toString()),r=useAdmin('restrictions');
 const n:Row=d.data?.counts||{};
 const held:Row[]=r.data?.restrictions||[],heldIds=new Set(held.map(x=>x.user_id));
 return <View>
  <Search value={search} onChange={v=>{setSearch(v);setPage(0);}} placeholder={t('Имя, номер или город')}/>
  <Tabs value={role} onChange={v=>{setRole(v);setPage(0);}} items={[['',t('Все')],['guest',t('Гости')],['owner',t('Владельцы')],['cleaner',t('Исполнители')],['blocked',t('Ограничены'),held.length]]}/>
  {/* One strip of roles and a «Тестовые» switch instead of a second row of tabs (board D-010). */}
  {!blocked&&<Toggle title={t('Тестовые')+(n.test!==undefined?' · '+n.test:'')} value={kind==='test'} onChange={v=>{setKind(v?'test':'real');setPage(0);}} note={kind!=='test'&&d.data?t('Новых: сутки {d} · неделя {w}',{d:n.realDay||0,w:n.realWeek||0}):undefined}/>}
  {blocked?<Group>{held.length?held.map(x=><Line key={x.user_id} icon="lock" dot="red" title={x.name||t('Участник')} note={x.reason} value={x.kind==='blocked'?t('заблокирован'):t('пауза')} onPress={()=>go({id:'user',title:'Участник',param:{id:x.user_id,name:x.name}})}/>):<Line title={t('Ограничений нет')}/>}</Group>
  :!d.data?<Loading error={d.error}/>:<>
   <Group title={t('Найдено · {n}',{n:d.data.total||0})}>{(d.data.users||[]).length?(d.data.users as Row[]).map(u=><Line key={u.id} badge={roleLetters(u.roles)} dot={heldIds.has(u.id)?'red':undefined} title={u.name||t('Участник')} note={[!!Number(u.synthetic)&&t('Тестовый'),roles(u.roles),u.city].filter(Boolean).join(' · ')} value={shortCount(u)} onPress={()=>go({id:'user',title:'Участник',param:u})}/>):<Empty text={t('Никого не нашли')}/>}</Group>
   <Pages page={page} total={d.data.total||0} limit={d.data.limit||25} onPage={setPage}/>
  </>}
 </View>;
}

export function User({user:given,go,back}:{user:Row}&Nav){
 // Q-539: opened from a place, the row has only the id and the name: the full one is read the way «Люди» reads it.
 const thin=given.created_at===undefined,full=useAdmin(thin?'users?'+new URLSearchParams({id:String(given.id)}).toString():null);
 const u:Row={...given,...((full.data?.users as Row[]|undefined)?.[0]||{})};
 // The owner's places right here, each opens its card (audit 2026-12-02: «Жильё: 5» could not be opened).
 const places=useAdmin(u.property_count||(Array.isArray(u.roles)&&u.roles.includes('owner'))?'properties?'+new URLSearchParams({ownerId:String(u.id)}).toString():null);
 const r=useAdmin('restrictions'),[asking,setAsking]=useState<'block'|'lift'|null>(null),[ids,setIds]=useState<Row|null>(null),[round,setRound]=useState(0);
 // An ID waiting for a look is decided right here (the administrator opens the participant from a push or a search).
 const idWaiting=!!ids&&!ids.checked&&(ids.docs||[]).length>0;
 const held=(r.data?.restrictions as Row[]|undefined)?.find(x=>x.user_id===u.id);
 return <View>
  <Title title={u.name||t('Участник')} note={[!!Number(u.synthetic)&&t('Тестовый'),roles(u.roles),u.city].filter(Boolean).join(' · ')}/>
  {!!held&&<Group><Line icon="lock" dot="red" title={held.kind==='blocked'?t('Заблокирован'):t('На паузе')} note={held.reason} value={day(held.created_at)}/></Group>}
  <Group>
   {!!u.contact&&<Line icon="phone" title={t('Контакт')} value={u.contact}/>}
   {u.created_at!==undefined&&<Line icon="clock" title={t('С нами с')} value={day(u.created_at)}/>}
   {u.booking_count!==undefined&&<Line icon="star" title={t('Брони как гость')} value={String(u.booking_count)}/>}
   {u.assignment_count!==undefined&&<Line icon="brush" title={t('Уборки')} value={String(u.assignment_count)}/>}
  </Group>
  {!!(places.data?.items||[]).length&&<Group title={t('Жильё · {n}',{n:places.data?.total||0})}>{(places.data?.items as Row[]).map(p=><PlaceLine key={p.id} p={p} go={go}/>)}</Group>}
  <Group space><Docs key={round} open path={'identity/docs?userId='+encodeURIComponent(u.id)} photo="identity/photo?id=" title={t('Удостоверение')} ai={{route:'identity/ai',body:{userId:u.id}}} onState={setIds}/></Group>
  {idWaiting&&<IdentityDecide userId={u.id} onDone={()=>{setIds(null);setRound(n=>n+1);}}/>}
  <Note text={t('Просмотр контакта и документов записывается в журнал.')}/>
  {!held&&Array.isArray(u.roles)&&(u.roles.includes('owner')||u.roles.includes('cleaner'))&&<WarnBypassLink userId={String(u.id)} render={l=><Link danger {...l}/>}/>}{held?<Link title={t('Снять ограничение')} onPress={()=>setAsking('lift')}/>:<Link title={t('Заблокировать аккаунт')} danger onPress={()=>setAsking('block')}/>}
  <TextSheet visible={!!asking} title={asking==='block'?t('Заблокировать аккаунт'):t('Снять ограничение')} note={asking==='block'?t('Все входы завершатся, жильё скроется. Участник увидит основание.'):t('Участник получит уведомление с этим текстом.')} placeholder={t('Основание')} button={asking==='block'?t('Заблокировать'):t('Снять')} busy={r.busy} onClose={()=>setAsking(null)} onSubmit={async v=>{const act=asking;setAsking(null);if(await r.save('restrictions/decide',{userId:u.id,action:act,reason:v})&&act==='block')back();}}/>
  <Said error={r.error} note={r.note}/>
 </View>;
}

type PlaceTab='all'|'waiting'|'check'|'nomap'|'hidden'|'deleted';
export function Properties({go}:Nav){
 const [search,setSearch]=useState(''),[page,setPage]=useState(0),[tab,setTab]=useState<PlaceTab>('all'),[test,setTest]=useState(false);
 // The server counts each tab over the whole base and sends the places waiting for a check first (audit 2026-12-02).
 const d=useAdmin('properties?'+new URLSearchParams({search,page:String(page),filter:tab,kind:test?'test':'real'}).toString());
 const items:Row[]=d.data?.items||[],c:Row=d.data?.counts||{};
 const empty:Record<PlaceTab,string>={all:t('Ничего не нашли'),waiting:t('Заявок на проверку нет'),check:t('Все объекты проверены'),nomap:t('У всех объектов есть точка'),hidden:t('Скрытых нет'),deleted:t('Удалённых нет')};
 return <View>
  <Search value={search} onChange={v=>{setSearch(v);setPage(0);}} placeholder={t('Название, город, владелец')}/>
  <Tabs value={tab} onChange={v=>{setTab(v);setPage(0);}} items={[['all',t('Все'),c.all],['nomap',t('Без точки'),c.nomap],['waiting',t('Ждут'),c.waiting],['hidden',t('Скрыты'),c.hidden],['check',t('Без проверки'),c.check],['deleted',t('Удалены'),c.deleted]]}/>
  <Toggle title={t('Тестовые')} value={test} onChange={v=>{setTest(v);setPage(0);}}/>
  {!d.data?<Loading error={d.error}/>:<>
   <Group title={t('Найдено · {n}',{n:d.data.total||0})}>{items.length?items.map(p=><PlaceLine key={p.id} p={p} go={go}/>):<Empty text={empty[tab]}/>}</Group>
   <Pages page={page} total={d.data.total||0} limit={d.data.limit||25} onPage={setPage}/>
  </>}
 </View>;
}

export function Property({place:p,go,back}:{place:Row}&Nav){
 const d=useAdmin(null),[match,setMatch]=useState(false),[unlisting,setUnlisting]=useState(false),[rights,setRights]=useState<Row|null>(null),[rejectingDoc,setRejectingDoc]=useState(false),[round,setRound]=useState(0),[idSeen,setIdSeen]=useState<string[]>();
 // After «Снять с показа» the card stays open with the server's answer and «скрыто» (Q-363): back to the whole list the admin
 // could not tell whether it worked.
 const [unlisted,setUnlisted]=useState(false);
 const {place,error}=usePlace(p.id),status=place?.review_status!==undefined?place.review_status:p.review_status,published=!unlisted&&(place?!!place.published:!!p.published);
 const removed=!!(place?.archived_at||p.archived_at);
 // A review of the document alone (the place is shown already, the owner attached the document later).
 const docOnly=!!rights?.review&&String(rights.review.reference||'').startsWith('Проверка документа о праве');
 const approved=status==='approved'||docOnly;
 return <View>
  <Title title={p.title} note={[p.city,p.district].filter(Boolean).join(', ')}/>
  <PlaceView place={place} error={error}/>
  <Group>
   <Line icon="user" title={p.owner_name||t('Владелец')} note={p.restriction?t('Аккаунт ограничен'):t('Владелец')} dot={p.restriction?'red':undefined} onPress={()=>go({id:'user',title:'Участник',param:{id:p.owner_id,name:p.owner_name,roles:['owner']}})}/>
   <Line icon="wallet" title={t('Цена')} value={placePrice(place||p)}/>
   <Line icon="eye" title={t('На карте')} value={removed?t('удалено владельцем'):published?(p.has_location?t('показано'):t('нет точки')):t('скрыто')} dot={published&&!p.has_location?'red':!published?'grey':undefined}/>
   <Line icon="check" title={t('Проверка')} note={status==='rejected'&&place?.review_notes?place.review_notes:undefined} value={approved?t('одобрено'):status==='rejected'?t('отклонено'):status==='pending'?t('ждёт решения'):t('не было')} dot={status==='pending'?'red':undefined}/>
  </Group>
  <Blocking place={place}/>
  <Group space>
   <Docs key={'r'+round} path={'rights?propertyId='+encodeURIComponent(p.id)} photo="rights/photo?id=" title={t('Документ на жильё')} ai={{route:'rights/ai',body:{propertyId:p.id}}} onState={v=>setRights(v)}/>
   <Docs path={'identity/docs?userId='+encodeURIComponent(p.owner_id)} photo="identity/photo?id=" title={t('Удостоверение владельца')} ai={{route:'identity/ai',body:{userId:p.owner_id}}} onState={v=>setIdSeen(seenIds(v))}/>
  </Group>
  {docOnly&&<Bottom>
   <SwipeConfirm label={t('Проведите: документ настоящий')} disabled={d.busy} onConfirm={async()=>{if(await d.save('reviews/decide',{id:rights.review.id,status:'approved',expectedVersion:rights.review.version,confirmed:true,namesMatch:true,method:'Администратор в разделе «Объекты»',notes:'Документ о праве проверен администратором'},false)){setRights(null);setRound(n=>n+1);}}}/>
   <Link title={t('Отклонить документ с замечанием')} danger onPress={()=>setRejectingDoc(true)}/>
  </Bottom>}
  <TextSheet visible={rejectingDoc} title={t('Замечание владельцу')} note={t('Владелец получит его пушем, фото документа удалятся. Жильё останется на карте без отметки «проверено».')} placeholder={t('Например: на фото не документ о собственности.')} button={t('Отклонить')} busy={d.busy} onClose={()=>setRejectingDoc(false)} onSubmit={async v=>{setRejectingDoc(false);if(rights?.review&&await d.save('reviews/decide',{id:rights.review.id,status:'rejected',expectedVersion:rights.review.version,confirmed:true,method:'Администратор в разделе «Объекты»',notes:v,rejectRights:true},false)){setRights(null);setRound(n=>n+1);}}}/>
  {!approved&&!removed&&<Bottom>
   {/* The approval is two steps on purpose (lib/platform-admin.ts namesChecked): the switch first, then the swipe; the swipe says so while it waits. */}
   <Pressable accessibilityRole="checkbox" accessibilityState={{checked:match}} onPress={()=>setMatch(v=>!v)} style={[a.row,{paddingHorizontal:4}]}><View style={a.wide}><Text style={a.title}>{t('1. ФИО совпадает')}</Text><Text style={a.note}>{t('В документах, профиле и у получателя Kaspi')}</Text></View><Switch accessibilityLabel={t('ФИО совпадает')} value={match} onValueChange={setMatch} trackColor={{false:C.lineStrong,true:C.ink}} thumbColor={C.surface}/></Pressable>
   <SwipeConfirm label={!match?t('2. Сначала отметьте ФИО выше'):published?t('Проведите, чтобы одобрить жильё'):t('Проведите: одобрить и показать')} disabled={d.busy||!match} onConfirm={async()=>{if(await d.save('properties/approve',{propertyId:p.id,confirmed:true,namesMatch:true,identityOnly:idSeen},false))back();}}/>
  </Bottom>}
  {published&&!removed&&<Link title={t('Снять с показа')} danger onPress={()=>setUnlisting(true)}/>}
  <TextSheet visible={unlisting} title={t('Снять с показа')} note={t('Вернуть можно только после новой проверки. Владелец увидит причину.')} placeholder={t('Причина')} button={t('Снять с показа')} busy={d.busy} onClose={()=>setUnlisting(false)} onSubmit={async v=>{setUnlisting(false);if(await d.save('properties/unlist',{propertyId:p.id,reason:v},false))setUnlisted(true);}}/>
  <Said error={d.error} note={d.note}/>
 </View>;
}
