import {t,plural} from '../../../lib/i18n';
import React,{useEffect,useState} from 'react';
import {View,TextInput,Pressable,Text,Switch} from 'react-native';
import {Group,a} from '../AccountRows';
import {SwipeConfirm} from '../SwipeConfirm';
import {s,C} from '../styles';
import {useAdmin,Said,Loading,Tabs,Line,Note,Title,Empty,Link,Bottom,TextSheet,Toggle,money,day,when,roleName,type Row} from './kit';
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
const placeState=(p:Row):{text:string;tone:'red'|'amber'|'green'|'grey'}=>p.archived_at?{text:t('Удалено владельцем'),tone:'grey'}:p.restriction?{text:t('Владелец ограничен'),tone:'red'}:p.review_status==='pending'?{text:t('Ждёт проверки'),tone:'amber'}:p.review_status==='rejected'&&!p.published?{text:t('Отклонено · ждёт исправлений'),tone:'amber'}:!p.published?{text:t('Скрыт владельцем'),tone:'grey'}:!Number(p.has_location)?{text:t('нет точки на карте'),tone:'amber'}:{text:t('На карте')+(p.review_status==='approved'?' · '+t('проверено'):''),tone:'green'};
// D-079 (2026-12-28): the cover photo in front, and the state only when something is wrong (a green «На карте» on every
// row hid the few places without a point).
export function PlaceLine({p,go}:{p:Row;go:Go}){
 // The owner's name without «ТЕСТ · город ·» of the fixtures, so the city is said once.
 const owner=p.owner_name?plainName({name:p.owner_name,city:p.city}):'',st=placeState(p),text=[st.text,!!Number(p.synthetic)&&t('Тест'),p.review_status==='rejected'&&!!p.published&&checkWord(p.review_status)].filter(Boolean).join(' · ');
 return <Line icon="building" thumb={p.id?{propertyId:String(p.id),photoId:p.cover?String(p.cover):undefined}:undefined} title={p.title} note={[p.city,owner].filter(Boolean).join(' · ')} status={st.tone==='green'&&!Number(p.synthetic)?undefined:{...st,text}} label={[p.title,p.city,owner,text].filter(Boolean).join('. ')} value={placePrice(p)} onPress={()=>go({id:'property',title:'Объект',param:p})}/>;
}
// A person in a list (D-059, 2026-12-25): the letters of the name and the city in the circle, not of the roles («ГИ/ГВ»
// did not read); the name without the «ТЕСТ · город» of the test participants in front, the role and the work under it.
// D-078 (2026-12-28): the name alone on its line, the city moves to the line under it.
const plainName=(u:Row)=>{let n=String(u.name||'').trim();n=n.replace(/^ТЕСТ\s*·\s*/u,'');const city=String(u.city||'').trim();
 if(city&&n.startsWith(city+' · '))n=n.slice(city.length+3);if(city&&n.endsWith(' · '+city))n=n.slice(0,-(city.length+3));return n||t('Участник');};
const initials=(u:Row)=>{const name=plainName(u).split(' · ')[0],city=String(u.city||'').trim(),w=name.split(/\s+/).filter(x=>/^\p{L}/u.test(x));
 return ((w[0]||'')[0]||'')+(city?city[0]:(w[1]||'')[0]||'')||'·';};
const shortCount=(u:Row)=>{const p=Number(u.property_count)||0,c=Number(u.assignment_count)||0,b=Number(u.booking_count)||0;
 return p?p+' '+plural(p,['объект','объекта','объектов'],['place','places'],'нысан'):c?c+' '+plural(c,['уборка','уборки','уборок'],['cleaning','cleanings'],'тазалау'):b?b+' '+plural(b,['бронь','брони','броней'],['booking','bookings'],'брондау'):undefined;};
// How long ago, in one short word: «25 мин», «1 ч», «3 дня»; «сегодня/вчера» for the last visit.
const waitWords=(at:number)=>{const m=Math.max(0,Math.round((Date.now()/1000-at)/60));return m<60?t('{n} мин',{n:m}):m<48*60?t('{n} ч',{n:Math.round(m/60)}):t('{n} дн.',{n:Math.round(m/1440)});};
const seenWords=(at:number)=>{const d=Math.floor((Date.now()/1000-at)/86400);return d<1?t('сегодня'):d<2?t('вчера'):d<7?t('{n} дн. назад',{n:d}):d<14?t('неделю назад'):day(at);};
// On the right: what waits for the administrator and since when, otherwise the last visit (D-078: the ID is a ✓ by the name,
// «Не подтверждена» in every row only made noise; the people without one are the «Без личности» tab).
const personSide=(u:Row)=>{
 const idWait=Number(u.identity_waiting)||0,placeWait=Number(u.review_waiting)||0;
 if(idWait&&(!placeWait||idWait<=placeWait))return {text:t('Удостоверение'),tone:'amber' as const,sub:t('ждёт {v}',{v:waitWords(idWait)})};
 if(placeWait)return {text:u.review_title?String(u.review_title):t('Объект'),tone:'amber' as const,sub:t('ждёт {v}',{v:waitWords(placeWait)})};
 const seen=Number(u.signed_in)||0;
 return seen>0?{text:seenWords(seen),tone:'grey' as const}:undefined;
};
function Person({u,held,go}:{u:Row;held:boolean;go:Go}){
 // The spoken label keeps every part of the row (Codex PR #425): the name, the ID, the roles and the work, what waits.
 const note=[!!Number(u.synthetic)&&t('Тестовый'),roles(u.roles),String(u.city||'').trim(),shortCount(u)].filter(Boolean).join(' · '),side=personSide(u);
 return <Line badge={initials(u).toLocaleUpperCase('ru')} dot={held?'red':undefined} title={plainName(u)+(u.identity_checked?' ✓':'')} label={[plainName(u),u.identity_checked&&t('Личность подтверждена'),note,side?.text,side?.sub].filter(Boolean).join('. ')} note={note} side={side} onPress={()=>go({id:'user',title:'Участник',param:u})}/>;
}
const roles=(r:unknown)=>(Array.isArray(r)?r:[]).map(x=>t(roleName[x]||x)).join(', ');

function Search({value,onChange,placeholder}:{value:string;onChange:(v:string)=>void;placeholder:string}){
 const [v,setV]=useState(value);
 useEffect(()=>{const id=setTimeout(()=>{if(v.trim()!==value)onChange(v.trim());},400);return()=>clearTimeout(id);},[v]); // eslint-disable-line react-hooks/exhaustive-deps
 return <TextInput accessibilityLabel={placeholder} value={v} onChangeText={setV} placeholder={placeholder} placeholderTextColor={C.muted} returnKeyType="search" maxLength={100} style={[s.field,{marginBottom:4}]}/>;
}
// D-078/D-079: «Показать ещё 25 · из N» under the list instead of pages; the list grows to 200 rows, the search finds the rest.
const step=25,most=200;
function More({shown,total,size,onMore}:{shown:number;total:number;size:number;onMore:(size:number)=>void}){
 if(shown>=total||size>=most)return null;
 return <Link title={t('Показать ещё {n} · из {m}',{n:Math.min(step,total-shown),m:total})} onPress={()=>onMore(Math.min(most,size+step))}/>;
}

// The search, the tab and the page of «Люди» outlive a visit to a person (Q-108, 2026-12-09): after blocking someone the
// administrator comes back to the same list, not to the first page of everyone.
type PeopleRole=''|'waiting'|'guest'|'owner'|'cleaner'|'blocked';
// Only real people (Дулат 2026-12-28 on D-078: the test participants of «Оживление» and their switch are not shown here;
// they live in the «Тестовые» tab of the checks).
type PeopleTab=PeopleRole|'noid';
const kept:{role:PeopleTab;search:string;size:number}={role:'',search:'',size:step};
export function Users({go}:Nav){
 const [role,setRoleNow]=useState<PeopleTab>(kept.role),[search,setSearchNow]=useState(kept.search),[size,setSizeNow]=useState(kept.size);
 const setRole=(v:PeopleTab)=>{kept.role=v;setRoleNow(v);},setSearch=(v:string)=>{kept.search=v;setSearchNow(v);},setSize=(v:number)=>{kept.size=v;setSizeNow(v);};
 const kind='real',blocked=role==='blocked',waitingTab=role==='waiting',noIdTab=role==='noid';
 // D-059: on the first page of «Все» the people waiting for a check come first, as their own group.
 const top=!blocked&&!waitingTab&&!role&&!search;
 const d=useAdmin(blocked?null:'users?'+new URLSearchParams({role:waitingTab||noIdTab?'':role,kind,search,page:'0',limit:String(size),...(waitingTab?{waiting:'1'}:{}),...(noIdTab?{noid:'1'}:{})}).toString()),r=useAdmin('restrictions');
 const w=useAdmin(top?'users?'+new URLSearchParams({kind,waiting:'1'}).toString():null);
 const n:Row=d.data?.counts||{};
 const held:Row[]=r.data?.restrictions||[],heldIds=new Set(held.map(x=>x.user_id));
 const waiting:Row[]=top?(w.data?.users||[]):[];
 const all=n.real;
 return <View>
  <Search value={search} onChange={v=>{setSearch(v);setSize(step);}} placeholder={t('Имя, номер или город')}/>
  <Tabs value={role} onChange={v=>{setRole(v);setSize(step);}} items={[['',t('Все'),all],['waiting',t('Ждут проверки'),n.waiting],['noid',t('Без личности'),n.noId],['guest',t('Гости')],['owner',t('Владельцы')],['cleaner',t('Исполнители')],['blocked',t('Ограничены'),held.length]]}/>
  {!blocked&&!!d.data&&<Note text={t('Новых: сутки {d} · неделя {w}',{d:n.realDay||0,w:n.realWeek||0})}/>}
  {blocked?<Group>{held.length?held.map(x=><Line key={x.user_id} icon="lock" dot="red" title={x.name||t('Участник')} note={x.reason} value={x.kind==='blocked'?t('заблокирован'):t('пауза')} onPress={()=>go({id:'user',title:'Участник',param:{id:x.user_id,name:x.name}})}/>):<Line title={t('Ограничений нет')}/>}</Group>
  :!d.data?<Loading error={d.error}/>:<>
   {!!waiting.length&&<Group title={t('Ждут проверки · {n}',{n:w.data?.total||waiting.length})}>{waiting.map(u=><Person key={u.id} u={u} held={heldIds.has(u.id)} go={go}/>)}</Group>}
   <Group title={waitingTab?t('Ждут проверки · {n}',{n:d.data.total||0}):noIdTab?t('Без личности · {n}',{n:d.data.total||0}):top&&waiting.length?t('Все · сначала новые'):t('Найдено · {n}',{n:d.data.total||0})}>{(d.data.users||[]).length?(d.data.users as Row[]).map(u=><Person key={u.id} u={u} held={heldIds.has(u.id)} go={go}/>):<Empty text={waitingTab?t('Проверок нет'):t('Никого не нашли')}/>}</Group>
   <More shown={(d.data.users||[]).length} total={d.data.total||0} size={size} onMore={setSize}/>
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
 const [search,setSearch]=useState(''),[size,setSize]=useState(step),[tab,setTab]=useState<PlaceTab>('all');
 // The server counts each tab over the whole base and sends the places waiting for a check first (audit 2026-12-02).
 const d=useAdmin('properties?'+new URLSearchParams({search,page:'0',limit:String(size),filter:tab,kind:'real'}).toString());
 const items:Row[]=d.data?.items||[],c:Row=d.data?.counts||{};
 const empty:Record<PlaceTab,string>={all:t('Ничего не нашли'),waiting:t('Заявок на проверку нет'),check:t('Все объекты проверены'),nomap:t('У всех объектов есть точка'),hidden:t('Скрытых нет'),deleted:t('Удалённых нет')};
 return <View>
  <Search value={search} onChange={v=>{setSearch(v);setSize(step);}} placeholder={t('Название, город, владелец')}/>
  <Tabs value={tab} onChange={v=>{setTab(v);setSize(step);}} items={[['all',t('Все'),c.all],['nomap',t('Без точки'),c.nomap],['waiting',t('Ждут'),c.waiting],['hidden',t('Скрыты'),c.hidden],['check',t('Без проверки'),c.check],['deleted',t('Удалены'),c.deleted]]}/>
  {!d.data?<Loading error={d.error}/>:<>
   <Group title={t('Найдено · {n}',{n:d.data.total||0})}>{items.length?items.map(p=><PlaceLine key={p.id} p={p} go={go}/>):<Empty text={empty[tab]}/>}</Group>
   <More shown={items.length} total={d.data.total||0} size={size} onMore={setSize}/>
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
  {!!p.job&&<Group><Line icon="brush" title={t('Уборка {v}',{v:when(Number(p.job.start))})} note={[Number(p.job.responses)?t('откликов: {n}',{n:p.job.responses}):t('откликов нет'),t('исполнителя ещё нет')].join(' · ')} value={money(Number(p.job.fee)||0)}/></Group>}
  <PlaceView place={place} error={error}/>
  <Group>
   <Line icon="user" title={p.owner_name||place?.owner_name||t('Владелец')} note={p.restriction?t('Аккаунт ограничен'):t('Владелец')} dot={p.restriction?'red':undefined} onPress={()=>go({id:'user',title:'Участник',param:{id:p.owner_id,name:p.owner_name,roles:['owner']}})}/>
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
