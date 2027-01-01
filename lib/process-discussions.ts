import {chatGuard,phoneOpens} from './chat-guard';
import {DomainError,required,number,type Role} from './domain';
import type {RentalService} from './service';
import {q,one,rows,uuid,epoch,hash,type Row} from './operation-core';
import {jpegInput} from './listings';
import {answerGuest,aiAnswersBooking,AI_KEY} from './guest-answers';
import {aiDataPermission} from './ai-data-permission';
import {guestModel} from './guest-answers-ai';
import type {AIConfig} from './ai';
import {makeStayOffer} from './stay-offers';
import {reliabilityFor,reliabilityShort} from './reliability';
import {PAY_ELSEWHERE,PAY_EARLY} from './admin-issues';
type Member={id:string;role:Role;name?:string};
export async function discussionContext(service:RentalService,role:Role,body:Row){
 await service.authorizeWorkspace(role,'operations');
 let kind=body.kind,id=required(body.entityId,'Бронь или уборка',100),channel=body.channel||(role==='cleaner'||kind==='job'?'cleaning':'stay');
 if(channel==='shared'||(role==='guest'&&(kind!=='booking'||channel!=='stay'))||(role==='cleaner'&&channel!=='cleaning'))throw new DomainError('Обсуждение недоступно.',403);
 if(!['stay','cleaning'].includes(channel)||!['booking','job'].includes(kind))throw new DomainError('Выберите вид обсуждения.');
 let booking:Row|null=null,job:Row|null=null;
 if(kind==='job'){job=await one(service.db,'SELECT j.*,p.title FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE j.id=?',id);if(!job)throw new DomainError('Обсуждение недоступно.',403);if(channel!=='cleaning'){if(!job.booking_id)throw new DomainError('У этой уборки нет связанной брони.',409);id=job.booking_id;kind='booking';}}
 if(kind==='booking'){booking=await one(service.db,'SELECT b.*,p.owner_id,p.title FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=?',id);if(!booking)throw new DomainError('Обсуждение недоступно.',403);job=await one(service.db,"SELECT * FROM cleaning_jobs WHERE booking_id=? AND status<>'cancelled' ORDER BY created_at DESC,id DESC LIMIT 1",id);if(channel==='cleaning'){if(!job)throw new DomainError('Уборка ещё не создана.',409);id=job.id;kind='job';}}
 const entity=kind==='job'?job!:booking!,members:Member[]=[{id:entity.owner_id,role:'owner'}];
 if(channel==='stay')members.push({id:booking!.guest_id,role:'guest'});
 if(channel==='cleaning'){if(job?.assigned_to)members.push({id:job.assigned_to,role:'cleaner'});else if(channel==='cleaning')throw new DomainError('Чат уборки станет доступен после назначения исполнителя.',409);}
 if(!members.some(m=>m.id===service.userId&&m.role===role))throw new DomainError('Вы не участвуете в этом обсуждении в текущей роли.',403);
 for(const m of members){m.name=(await one(service.db,'SELECT name FROM profiles WHERE id=?',m.id))?.name||'Участник';}
 const signature=members.map(m=>m.role+':'+m.id).sort().join('|'),membershipKey=await hash(signature);
 // Rechecked inside the message INSERT: a reassignment between requests cannot add a message to an old group.
 const clauses=kind==='job'?['EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.id=? AND j.owner_id=? AND j.assigned_to=?)']:['EXISTS(SELECT 1 FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.id=? AND p.owner_id=? AND b.guest_id=?)'];
 const gateArgs:any[]=kind==='job'?[id,entity.owner_id,job?.assigned_to]:[id,booking!.owner_id,booking!.guest_id];
 return {kind,id,channel,members,membershipKey,title:entity.title||booking?.title,gate:clauses.join(' AND '),gateArgs};
}
export async function discussionCandidates(service:RentalService,role:Role){
 await service.authorizeWorkspace(role,'operations');
 const bookings=role==='cleaner'?[]:await rows(service.db,`SELECT b.id,'booking' kind,p.title,b.start,b.end,b.status FROM bookings b JOIN properties p ON p.id=b.property_id WHERE ${role==='owner'?'p.owner_id':'b.guest_id'}=? AND b.status<>'cancelled' AND NOT (b.status='requested' AND b.expires_at<=?) ORDER BY b.created_at DESC LIMIT 100`,service.userId,epoch());
 // Q-509: a cleaning chat opens only with a cleaner on it, and a cancelled one has nobody to write to.
 const jobs=role==='guest'?[]:await rows(service.db,`SELECT j.id,'job' kind,p.title,j.start,j.end,j.status FROM cleaning_jobs j JOIN properties p ON p.id=j.property_id WHERE ${role==='owner'?'j.owner_id':'j.assigned_to'}=? AND j.assigned_to IS NOT NULL AND j.status<>'cancelled' ORDER BY j.created_at DESC LIMIT 100`,service.userId);
 return {items:[...bookings,...jobs],note:'Выберите конкретную бронь или уборку. Переписка открывается только её участникам.'};
}
export async function openDiscussion(service:RentalService,role:Role,body:Row){
 const c=await discussionContext(service,role,body),id=uuid();
 await q(service.db,'INSERT OR IGNORE INTO discussion_rooms VALUES (?,?,?,?,?,?,?,?)',id,c.kind,c.id,c.channel,c.membershipKey,JSON.stringify(c.members),c.title,epoch()).run();
 const room=await one(service.db,'SELECT id FROM discussion_rooms WHERE entity_kind=? AND entity_id=? AND channel=? AND membership_key=?',c.kind,c.id,c.channel,c.membershipKey);return {roomId:room!.id};
}
export async function authorisedRoom(service:RentalService,role:Role,body:Row){
 await service.authorizeWorkspace(role,'operations');const room=await one(service.db,'SELECT * FROM discussion_rooms WHERE id=?',required(body.roomId,'Чат',100));
 if(!room||room.channel==='shared'||!JSON.parse(room.members).some((m:Member)=>m.id===service.userId&&m.role===role))throw new DomainError('Чат недоступен.',403);
 const context=await discussionContext(service,role,{kind:room.entity_kind,entityId:room.entity_id,channel:room.channel});return {room,context};
}
async function currentMembers(service:RentalService,room:Row,context:Row){
 const members:Row[]=[];
 for(const old of JSON.parse(room.members)){
  if(!context.members.some((m:Member)=>m.id===old.id&&m.role===old.role)){members.push({id:old.id,role:old.role,name:old.name||'Участник',avatar_id:null});continue;}
  const p=await one(service.db,"SELECT p.name,p.city,d.avatar_id,COALESCE(x.bio,'') bio,COALESCE(x.languages,'') languages,COALESCE(x.avatar_visibility,'participants') avatar_visibility FROM profiles p LEFT JOIN profile_details d ON d.user_id=p.id LEFT JOIN profile_preferences x ON x.user_id=p.id WHERE p.id=?",old.id);
  members.push({id:old.id,role:old.role,name:p?.name||old.name||'Участник',city:p?.city||'',bio:p?.bio||'',languages:p?.languages||'',avatar_id:p?.avatar_visibility==='self'&&old.id!==service.userId?null:p?.avatar_id||null});
 }
 return members;
}
export async function discussionAvatar(service:RentalService,role:Role,body:Row){
 const {room,context}=await authorisedRoom(service,role,body),person=required(body.userId,'Собеседник',100);
 if(!JSON.parse(room.members).some((m:Member)=>m.id===person)||!context.members.some((m:Member)=>m.id===person))throw new DomainError('Аватар недоступен.',404);
 const photo=await one(service.db,"SELECT m.data FROM profile_details d JOIN media m ON m.id=d.avatar_id AND m.user_id=d.user_id AND m.kind='avatar' LEFT JOIN profile_preferences x ON x.user_id=d.user_id WHERE d.user_id=? AND (d.user_id=? OR COALESCE(x.avatar_visibility,'participants')='participants')",person,service.userId);
 if(!photo)throw new DomainError('Аватар недоступен.',404);return photo;
}
export async function readDiscussion(service:RentalService,role:Role,body:Row,config:Row={}){
 const {room,context}=await authorisedRoom(service,role,body),before=body.before?number(body.before,'Номер сообщения',1,Number.MAX_SAFE_INTEGER):Number.MAX_SAFE_INTEGER;
 // «Удалить у меня» (swipe in the list of chats): what was there before stays only for the other side and for a dispute.
 const cleared=Number((await one(service.db,'SELECT cleared_seq FROM discussion_visits WHERE room_id=? AND user_id=? AND role=?',room.id,service.userId,role))?.cleared_seq)||0;
 const messages=await rows(service.db,"SELECT m.seq,m.sender_id,m.sender_role,m.body,m.created_at,m.reply_to,(m.photo_data<>'') photo,(m.audio_data<>'') voice,m.audio_ms,m.place,CASE WHEN EXISTS(SELECT 1 FROM moderated_content c WHERE c.kind='message' AND c.target_id=m.seq AND c.room_id=m.room_id AND c.hidden=1) THEN '' ELSE m.listing_id END listing_id,(m.request_key LIKE 'call:%') call_log,(m.sender_role='owner' AND m.request_key LIKE 'ai:%') by_ai,r.body reply_body FROM discussion_messages m LEFT JOIN discussion_messages r ON r.seq=m.reply_to AND r.room_id=m.room_id WHERE m.room_id=? AND m.seq<? AND m.seq>? ORDER BY m.seq DESC LIMIT 100",room.id,before,cleared);messages.reverse();for(const m of messages)m.place=placeOf(m.place);
 // A listing sent by the owner shows as its card, read now: one taken off the catalogue shows as gone.
 const cards=await listingCards(service,[...new Set(messages.map(m=>String(m.listing_id||'')).filter(Boolean))]);for(const m of messages){const id=String(m.listing_id||'');delete m.listing_id;if(id)m.listing=cards.get(id)||{id,gone:true};}
 const older=messages.length?!!await one(service.db,'SELECT seq FROM discussion_messages WHERE room_id=? AND seq<? AND seq>? LIMIT 1',room.id,messages[0].seq,cleared):false;
 if(!body.before&&body.markRead!==false){const seq=messages.at(-1)?.seq||0;await q(service.db,'INSERT INTO discussion_visits(room_id,user_id,role,last_seq,seen_at) VALUES (?,?,?,?,?) ON CONFLICT(room_id,user_id,role) DO UPDATE SET last_seq=MAX(last_seq,excluded.last_seq),seen_at=excluded.seen_at',room.id,service.userId,role,seq,epoch()).run();await q(service.db,"UPDATE notifications SET read=1 WHERE user_id=? AND substr(dedupe,1,length(?))=? AND CAST(substr(dedupe,length(?)+1) AS INTEGER)<=?",service.userId,role+':discussion:'+room.id+':',role+':discussion:'+room.id+':',role+':discussion:'+room.id+':',seq).run();}
 const viewer=await one(service.db,'SELECT show_presence,show_receipts FROM profile_preferences WHERE user_id=?',service.userId);
 const rawVisits=await rows(service.db,'SELECT v.user_id,v.role,v.last_seq,v.seen_at,v.typing_until,COALESCE(x.show_presence,1) show_presence,COALESCE(x.show_receipts,1) show_receipts FROM discussion_visits v LEFT JOIN profile_preferences x ON x.user_id=v.user_id WHERE v.room_id=?',room.id);
 const visits=rawVisits.map(v=>({user_id:v.user_id,role:v.role,last_seq:v.show_receipts&&(viewer?.show_receipts??1)?v.last_seq:0,seen_at:v.show_presence&&(viewer?.show_presence??1)?v.seen_at:0,typing_until:v.show_presence&&(viewer?.show_presence??1)?v.typing_until:0}));
 const sendBlocked=!!await one(service.db,'SELECT room_id FROM discussion_blocks WHERE room_id=?',room.id),archived=room.membership_key!==context.membershipKey,members=await currentMembers(service,room,context);
 for(const m of members){if(m.id===service.userId&&m.role===role)continue;try{const r=(await reliabilityFor(service.db,m.role,[m.id])).get(m.id);if(r)m.rating=reliabilityShort(r);}catch{}}
 const subject=await discussionSubject(service,context);
 // The guest of a flat under autopilot is asked once, right in the chat, whether the AI may read their messages.
 const aiHelper=role==='guest'&&room.channel==='stay'&&room.entity_kind==='booking'&&!archived&&await aiAnswersBooking(service.db,room.entity_id)?{active:true,permission:await aiDataPermission(service)}:null;
  // The owner's other published places, to send one of them to the guest in this chat.
 const listings=role==='owner'&&room.entity_kind==='booking'&&room.channel==='stay'&&!archived?[...(await listingCards(service,(await rows(service.db,'SELECT id FROM properties WHERE owner_id=? AND published=1 AND archived_at IS NULL AND demo_owner IS NULL ORDER BY created_at',service.userId)).map(r=>String(r.id)))).values()]:[];
 return {room:{id:room.id,sendBlocked,title:room.title,channel:room.channel,members,archived},aiHelper,subject,listings,call:archived?{app:realtimeReady(config),phone:null,note:'Чат в архиве.'}:await discussionCall(service,role,context,subject,sendBlocked,config),media:chatMedia(subject),messages,cleared,visits,hasOlder:older,userId:service.userId};
}
export async function sendDiscussionMessage(service:RentalService,role:Role,body:Row,config:AIConfig={}){
 const {room,context}=await authorisedRoom(service,role,body);if(room.membership_key!==context.membershipKey)throw new DomainError('Состав участников изменился. Откройте актуальное обсуждение.',409);
 if(await one(service.db,'SELECT room_id FROM discussion_blocks WHERE room_id=?',room.id))throw new DomainError('Переписка заблокирована участником. История и действия по процессу доступны.',403);
 const photo=body.photo?jpegInput(body.photo,'property').data:'',voice=body.voice?voiceInput(body.voice):null,place=body.place?placeInput(body.place):'',listing=body.listing?required(body.listing,'Объявление',100):'',reply=body.replyTo?number(body.replyTo,'Ответ на сообщение',1,Number.MAX_SAFE_INTEGER):null;
 if(reply&&!await one(service.db,'SELECT seq FROM discussion_messages WHERE room_id=? AND seq=?',room.id,reply))throw new DomainError('Исходное сообщение недоступно.',403);
 if([photo,voice,place,listing].filter(Boolean).length>1)throw new DomainError('Отправьте фото, голосовое, точку или объявление отдельными сообщениями.');
 // Only the owner sends a listing, only one of their own published places, and only to the guest of a stay.
 let card:Row|undefined;if(listing){if(role!=='owner'||room.entity_kind!=='booking'||room.channel!=='stay')throw new DomainError('Объявление можно отправить только гостю.',403);card=(await listingCards(service,[listing])).get(listing);const own=card&&await one(service.db,'SELECT id FROM properties WHERE id=? AND owner_id=?',listing,service.userId);if(!card||!own)throw new DomainError('Можно отправить только своё опубликованное объявление.',403);}
 const text=required(card?String(card.title):body.text||(photo?'Фотография':voice?'Голосовое сообщение':place?'Точка на карте':''),'Сообщение',4000),key=required(body.requestKey,'Ключ сообщения',100);if(key.startsWith(AI_KEY))throw new DomainError('Некорректный ключ сообщения.');const previous=await one(service.db,'SELECT seq,body,photo_data,reply_to,audio_data,place,listing_id FROM discussion_messages WHERE room_id=? AND sender_id=? AND sender_role=? AND request_key=?',room.id,service.userId,role,key);
 // Between a guest and an owner: no links, no card numbers, no phone or messenger before the phone opens (lib/chat-guard.ts).
 if(room.entity_kind==='booking'&&!key.startsWith(AI_KEY)){const b=await one(service.db,'SELECT status,start FROM bookings WHERE id=?',room.entity_id),guard=chatGuard(text,{phoneOpen:phoneOpens(b)});const refuse=async(reason:string)=>{await q(service.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),service.userId,room.entity_id,'chat.contact_blocked',epoch()).run();throw new DomainError(reason,422);};
  if(!guard.ok)await refuse(guard.reason);
  // A point on the map shows where the home is: only once the booking is confirmed, when the address opens too.
  if(place&&!['confirmed','completed'].includes(b?.status))throw new DomainError('Точку на карте можно отправить после подтверждения брони: тогда откроется и адрес.',422);
  // A voice message is open at once, as in a messenger (the user's choice, 2026-11-22): it is not checked for numbers.
 }
 // After the deal a new point is not needed: the points already sent stay in the history for a dispute (audit 2026-11-22).
 if(place&&!(await placeOpen(service,room)))throw new DomainError(room.entity_kind==='job'?'Точку на карте можно отправить, пока уборка идёт.':'Точку на карте можно отправить до суток после выезда.',422);
 const audio=voice?.data||'',same=(m:Row)=>m.body===text&&m.photo_data===photo&&m.reply_to===reply&&(m.audio_data||'')===audio&&(m.place||'')===place&&(m.listing_id||'')===listing;
 if(previous){if(!same(previous))throw new DomainError('Этот ключ использован для другого сообщения.',409);return {sent:true,seq:previous.seq};}
 const message=await q(service.db,`INSERT OR IGNORE INTO discussion_messages(room_id,sender_id,sender_role,body,request_key,created_at,photo_data,reply_to,audio_data,audio_ms,place,listing_id) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ${context.gate} AND NOT EXISTS(SELECT 1 FROM discussion_blocks WHERE room_id=?) AND (SELECT COUNT(*) FROM discussion_messages WHERE sender_id=? AND created_at>?)<30 RETURNING seq`,room.id,service.userId,role,text,key,epoch(),photo,reply,audio,voice?.ms||0,place,listing,...context.gateArgs,room.id,service.userId,epoch()-60).first<Row>();
 if(!message){const replay=await one(service.db,'SELECT seq,body,photo_data,reply_to,audio_data,place,listing_id FROM discussion_messages WHERE room_id=? AND sender_id=? AND sender_role=? AND request_key=?',room.id,service.userId,role,key);if(replay&&same(replay))return {sent:true,seq:replay.seq};throw new DomainError('Сообщение не отправлено: изменился состав участников или достигнут лимит. Обновите чат.',409);}
 // A new message brings an archived chat back while its stay or cleaning is still ahead (owner audit 2026-12-19, Q-530),
 // as in a messenger: the question before the arrival is not left in «Архив». Finished deals stay archived.
 await q(service.db,`UPDATE discussion_visits SET shelved_at=NULL WHERE room_id=?1 AND user_id<>?2 AND shelved_at IS NOT NULL AND (
  (?3='booking' AND EXISTS(SELECT 1 FROM bookings b WHERE b.id=?4 AND b.status IN ('requested','confirmed') AND b.occupied_until>?5))
  OR (?3='job' AND EXISTS(SELECT 1 FROM cleaning_jobs j WHERE j.id=?4 AND j.status IN ('open','assigned','in_progress','submitted'))))`,room.id,service.userId,room.entity_kind,room.entity_id,epoch()).run();
 // Q-702: «переведите всю сумму заранее на Kaspi брата» from the owner is delivered (the chat is evidence), but the
 // guest is warned at once and the attempt is a sign for «Обход сервиса» (lib/bypass-watch.ts), as a complaint would be.
 // A messenger alone is not money (contacts may be open); «заранее на Kaspi» counts only when the booking is paid at the
 // door (prepay 0): a booking with a prepayment is paid in advance by its own card details (lib/prepay.ts).
 if(room.entity_kind==='booking'&&role==='owner'&&(PAY_ELSEWHERE.test(text)||PAY_EARLY.test(text))){
  const b=await one(service.db,'SELECT guest_id,p.title,COALESCE(t.prepay_percent,100) prepay FROM bookings x JOIN properties p ON p.id=x.property_id LEFT JOIN booking_terms t ON t.booking_id=x.id WHERE x.id=?',room.entity_id),t=epoch();
  if(b&&(PAY_ELSEWHERE.test(text)||Number(b.prepay)===0))await service.db.batch([
   q(service.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),service.userId,room.entity_id,'chat.bypass_text',t),
   q(service.db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),b.guest_id,'Владелец «'+(b.title||'жилья')+'» просит перевести деньги мимо брони. Не платите по таким реквизитам: только по реквизитам из карточки брони. Если вас торопят, нажмите «Есть проблема».','guest:chat-bypass:'+room.entity_id,t)]);
 }
 // Under autopilot the AI administrator answers the guest for the owner. A failed answer never fails the guest's message.
 if(role==='guest'&&room.channel==='stay'){try{await answerGuest(service.db,room.id,message.seq,(bookingId,kind,wanted)=>makeStayOffer(service,bookingId,kind,undefined,wanted),guestModel(service,config));}catch(error){console.error('AI administrator: guest answer failed',error);}}
 return {sent:true,seq:message.seq};
}

export async function discussionPhoto(service:RentalService,role:Role,body:Row){
 const {room}=await authorisedRoom(service,role,body),message=await one(service.db,"SELECT photo_data FROM discussion_messages WHERE room_id=? AND seq=? AND photo_data<>''",room.id,number(body.seq,'Фотография',1,Number.MAX_SAFE_INTEGER));
 if(!message)throw new DomainError('Фотография недоступна.',404);return {data:message.photo_data};
}
export async function discussionAudio(service:RentalService,role:Role,body:Row){
 const {room}=await authorisedRoom(service,role,body),message=await one(service.db,"SELECT audio_data,audio_ms FROM discussion_messages WHERE room_id=? AND seq=? AND audio_data<>''",room.id,number(body.seq,'Голосовое сообщение',1,Number.MAX_SAFE_INTEGER));
 if(!message)throw new DomainError('Голосовое сообщение недоступно.',404);return {data:message.audio_data,ms:message.audio_ms};
}
// A voice message: a recording of up to a minute.
export const VOICE_MAX_MS=60000;
const AUDIO=/^data:audio\/(mp4|m4a|x-m4a|aac|mpeg|webm|ogg|3gpp|wav)(;codecs=[^;,]+)?;base64,[A-Za-z0-9+/]+=*$/;
export function voiceInput(v:unknown){
 const o=(v&&typeof v==='object'?v:{}) as Row,data=typeof o.data==='string'?o.data:'',ms=Math.round(Number(o.ms));
 if(data.length>560000||!AUDIO.test(data))throw new DomainError('Голосовое сообщение не записалось. Попробуйте ещё раз.');
 if(!Number.isFinite(ms)||ms<500||ms>VOICE_MAX_MS+1000)throw new DomainError('Голосовое сообщение — до одной минуты.');
 return {data,ms};
}
// A point on the map: where I am, or where the entrance is.
export function placeInput(v:unknown){
 const o=(v&&typeof v==='object'?v:{}) as Row,lat=Number(o.lat),lon=Number(o.lon);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||(lat===0&&lon===0))throw new DomainError('Не удалось определить точку на карте.');
 return JSON.stringify({lat:Math.round(lat*1e6)/1e6,lon:Math.round(lon*1e6)/1e6});
}
// What the composer offers: a voice message always; a point on the map once the booking is confirmed (the address is
// open then). Between an owner and a cleaner both, as the chat itself.
// The point closes a day after check-out, and for a cleaning once it is done, like the call (appCallAllowed).
export function chatMedia(subject:Row|null,t=epoch()){
 if(!subject)return {place:false,voice:true};
 if(subject.kind!=='booking')return {place:CALL_JOB.includes(subject.status),voice:true};
 return {place:['confirmed','completed'].includes(subject.status)&&t<subject.end+86400,voice:true};
}
async function placeOpen(service:RentalService,room:Row){
 const r=room.entity_kind==='job'?await one(service.db,'SELECT start,end,status FROM cleaning_jobs WHERE id=?',room.entity_id):await one(service.db,'SELECT start,end,status FROM bookings WHERE id=?',room.entity_id);
 return chatMedia(r?{kind:room.entity_kind,...r}:null).place;
}
// The card of a published place as a guest sees it in the catalogue: the first photo, the title, the area and the price
// with its unit. No address and no contacts: the guest opens the place in the app and books it there.
export async function listingCards(service:RentalService,ids:string[]){
 const out=new Map<string,Row>();if(!ids.length)return out;
 const found=await rows(service.db,`SELECT p.id,p.title,p.price,p.city,p.district,COALESCE(json_extract(d.details,'$.type'),'apartment') type,COALESCE(d.photos,'[]') photos,COALESCE(pp.hourly_price,0) hourly FROM properties p LEFT JOIN property_details d ON d.property_id=p.id LEFT JOIN property_policies pp ON pp.property_id=p.id WHERE p.id IN (${ids.map(()=>'?').join(',')}) AND p.published=1 AND p.archived_at IS NULL AND p.demo_owner IS NULL`,...ids);
 for(const r of found){let photos:unknown[]=[];try{photos=JSON.parse(String(r.photos));}catch{}out.set(String(r.id),{id:String(r.id),title:String(r.title),city:String(r.city||''),district:String(r.district||''),type:String(r.type),price:Number(r.price)||0,hourly:Number(r.hourly)||0,photo:Array.isArray(photos)&&typeof photos[0]==='string'?photos[0]:null});}
 return out;
}
export function placeOf(v:unknown){try{const p=JSON.parse(String(v||''));return Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)?{lat:p.lat,lon:p.lon}:null;}catch{return null;}}
export async function discussionTyping(service:RentalService,role:Role,body:Row){
 const {room,context}=await authorisedRoom(service,role,body);if(room.membership_key!==context.membershipKey)throw new DomainError('Обсуждение закрыто.',409);
 const pref=await one(service.db,'SELECT show_presence FROM profile_preferences WHERE user_id=?',service.userId);
 await q(service.db,'INSERT INTO discussion_visits(room_id,user_id,role,typing_until) VALUES (?,?,?,?) ON CONFLICT(room_id,user_id,role) DO UPDATE SET typing_until=excluded.typing_until',room.id,service.userId,role,body.typing===true&&(pref?.show_presence??1)?epoch()+6:0).run();return {ok:true};
}
export async function discussionInbox(service:RentalService,role:Role){
 await service.authorizeWorkspace(role,'operations');
 // Deleted-for-me rooms do not take a place among the 100, and pinned ones always come first (code review, PR #303).
 const mineRoom="EXISTS(SELECT 1 FROM json_each(r.members) m WHERE json_extract(m.value,'$.id')=? AND json_extract(m.value,'$.role')=?)",cleared="v.cleared_seq IS NOT NULL AND COALESCE((SELECT MAX(seq) FROM discussion_messages WHERE room_id=r.id),0)<=v.cleared_seq";
 const rooms=await rows(service.db,`SELECT r.id FROM discussion_rooms r LEFT JOIN discussion_visits v ON v.room_id=r.id AND v.user_id=? AND v.role=? WHERE r.channel<>'shared' AND ${mineRoom} AND NOT (${cleared}) ORDER BY (v.pinned_at IS NOT NULL) DESC,COALESCE((SELECT MAX(created_at) FROM discussion_messages WHERE room_id=r.id),r.created_at) DESC LIMIT 100`,service.userId,role,service.userId,role),items:Row[]=[];
 const hidden=(await rows(service.db,`SELECT r.entity_kind kind,r.entity_id entityId FROM discussion_rooms r JOIN discussion_visits v ON v.room_id=r.id AND v.user_id=? AND v.role=? WHERE r.channel<>'shared' AND ${mineRoom} AND ${cleared} LIMIT 200`,service.userId,role,service.userId,role)).map(h=>({kind:h.kind,entityId:h.entityId}));
 for(const r of rooms){try{const {room,context}=await authorisedRoom(service,role,{roomId:r.id});const latest=await one(service.db,"SELECT seq,body,created_at,sender_id,(photo_data<>'') photo,(audio_data<>'') voice,(place<>'') place FROM discussion_messages WHERE room_id=? ORDER BY seq DESC LIMIT 1",r.id),mine=await one(service.db,'SELECT last_seq,pinned_at,shelved_at,cleared_seq FROM discussion_visits WHERE room_id=? AND user_id=? AND role=?',r.id,service.userId,role);
  // Deleted for me: hidden until a new message comes, as in a messenger.
  if(mine?.cleared_seq!=null&&(latest?.seq||0)<=mine.cleared_seq)continue;
  const unread=await one(service.db,'SELECT COUNT(*) n FROM discussion_messages WHERE room_id=? AND sender_id<>? AND seq>?',r.id,service.userId,Math.max(mine?.last_seq||0,mine?.cleared_seq||0));items.push({id:r.id,title:room.title,kind:room.entity_kind,entityId:room.entity_id,channel:room.channel,members:await currentMembers(service,room,context),archived:room.membership_key!==context.membershipKey,latest,unread:unread?.n||0,pinnedAt:mine?.pinned_at||0,shelved:!!mine?.shelved_at});}catch(e){if(!(e instanceof DomainError)||![403,409].includes(e.status))throw e;}}
 return {userId:service.userId,rooms:items,hidden,unread:items.reduce((sum,r)=>sum+r.unread,0),...(await discussionCandidates(service,role))};
}
// A swipe on a row of the list of chats (the app, 2026-11-28): pin it on top, put it into «Архив», or delete it for me.
// Only my own row changes: the other participant keeps the whole chat, and the messages stay on the server for a dispute.
// A suggested «Начать чат…» row has no chat yet: «Скрыть» opens it quietly and deletes it for me, so it shows again only
// when someone writes there.
export const PIN_LIMIT=3;
export async function arrangeDiscussion(service:RentalService,role:Role,body:Row){
 const action=String(body.action||'');
 if(!['pin','unpin','archive','unarchive','delete'].includes(action))throw new DomainError('Выберите действие с чатом.');
 const roomId=body.roomId?body.roomId:action==='delete'?(await openDiscussion(service,role,{kind:body.kind,entityId:body.entityId})).roomId:required(body.roomId,'Чат',100);
 const {room}=await authorisedRoom(service,role,{roomId}),now=epoch();
 if(action==='pin'&&(await one(service.db,"SELECT COUNT(*) n FROM discussion_visits v JOIN discussion_rooms r ON r.id=v.room_id WHERE v.user_id=? AND v.role=? AND v.pinned_at IS NOT NULL AND v.room_id<>? AND r.channel<>'shared'",service.userId,role,room.id))!.n>=PIN_LIMIT)throw new DomainError('Закрепить можно до трёх чатов. Сначала открепите другой.',409);
 const last=Number((await one(service.db,'SELECT MAX(seq) n FROM discussion_messages WHERE room_id=?',room.id))?.n)||0;
 const set=action==='pin'?'pinned_at=?,shelved_at=NULL':action==='unpin'?'pinned_at=NULL':action==='archive'?'shelved_at=?,pinned_at=NULL':action==='unarchive'?'shelved_at=NULL':'cleared_seq=?,last_seq=MAX(last_seq,?),pinned_at=NULL,shelved_at=NULL';
 const args=action==='pin'||action==='archive'?[now]:action==='delete'?[last,last]:[];
 await q(service.db,'INSERT INTO discussion_visits(room_id,user_id,role) VALUES (?,?,?) ON CONFLICT(room_id,user_id,role) DO NOTHING',room.id,service.userId,role).run();
 await q(service.db,`UPDATE discussion_visits SET ${set} WHERE room_id=? AND user_id=? AND role=?`,...args,room.id,service.userId,role).run();
 if(action==='delete'){const key=role+':discussion:'+room.id+':';await q(service.db,"UPDATE notifications SET read=1 WHERE user_id=? AND substr(dedupe,1,length(?))=?",service.userId,key,key).run();}
 return {ok:true,roomId:room.id,action};
}

// The order the chat is about: shown pinned at the top of the chat, and a tap opens it.
export async function discussionSubject(service:RentalService,context:Row){
 const r=context.kind==='job'?await one(service.db,'SELECT id,start,end,status,fee FROM cleaning_jobs WHERE id=?',context.id):await one(service.db,'SELECT id,start,end,status FROM bookings WHERE id=?',context.id);
 return r?{kind:context.kind,id:r.id,title:context.title,status:r.status,start:r.start,end:r.end,...(r.fee!=null?{fee:r.fee}:{})}:null;
}
// A call to the other participant. The number opens only while the deal already goes through the service:
// a confirmed stay from a day before the check-in (phoneOpens) up to a day after check-out, or a cleaning with an
// assigned performer, so a call does not replace the booking or the payment through the service.
const CALL_JOB=['assigned','in_progress','submitted'];
// Q-884: an expired or rejected request never was a booking, so its chat does not say «Бронь уже не действует».
const NOT_BOOKED=['expired','rejected'];
export function callAllowed(subject:Row|null,blocked:boolean,t=epoch()){
 if(blocked)return {ok:false,note:'Переписка заблокирована.'};
 if(!subject)return {ok:false,note:'Звонок недоступен.'};
 if(subject.kind==='booking'){
  if(!['confirmed','completed'].includes(subject.status)||t>=subject.end+86400)return {ok:false,note:subject.status==='requested'?'Звонок откроется после подтверждения брони, за сутки до заезда.':NOT_BOOKED.includes(subject.status)?'Звонок только по подтверждённой брони.':'Бронь уже не действует.'};
  return phoneOpens(subject,t)?{ok:true,note:''}:{ok:false,note:'Звонок откроется за сутки до заезда. До этого пишите в чате.'};
 }
 return CALL_JOB.includes(subject.status)?{ok:true,note:''}:{ok:false,note:subject.status==='completed'?'Уборка завершена.':'Звонок откроется, когда исполнитель будет назначен.'};
}
// A call inside the app shows no number, so it opens once the booking is confirmed (not a day before check-in).
export function appCallAllowed(subject:Row|null,blocked:boolean,t=epoch()){
 if(blocked)return {ok:false,note:'Переписка заблокирована.'};
 if(!subject)return {ok:false,note:'Звонок недоступен.'};
 if(subject.kind==='booking'){
  if(['confirmed','completed'].includes(subject.status)&&t<subject.end+86400)return {ok:true,note:''};
  return {ok:false,note:subject.status==='requested'?'Звонок откроется после подтверждения брони.':NOT_BOOKED.includes(subject.status)?'Звонок только по подтверждённой брони.':'Бронь уже не активна.'};
 }
 return CALL_JOB.includes(subject.status)?{ok:true,note:''}:{ok:false,note:subject.status==='completed'?'Уборка завершена.':'Звонок откроется, когда исполнитель будет назначен.'};
}
export const realtimeReady=(config:Row={})=>/^[a-f0-9]{32}$/i.test(String(config.REALTIME_APP_ID||''))&&String(config.REALTIME_APP_TOKEN||'').length>=20;
async function discussionCall(service:RentalService,role:Role,context:Row,subject:Row|null,blocked:boolean,config:Row={}){
 // With Cloudflare Realtime set up the call goes through the app and the number is never sent.
 if(realtimeReady(config)){const allowed=appCallAllowed(subject,blocked);return {app:true,phone:null,note:allowed.ok?'':allowed.note};}
 const allowed=callAllowed(subject,blocked);if(!allowed.ok)return {phone:null,note:allowed.note};
 const other=(context.members as Member[]).find(m=>!(m.id===service.userId&&m.role===role));if(!other)return {phone:null,note:'Собеседника нет.'};
 const row=await one(service.db,'SELECT phone FROM auth_accounts WHERE id=?',other.id);
 return row?.phone?{phone:String(row.phone),note:''}:{phone:null,note:'Собеседник не указал телефон.'};
}
