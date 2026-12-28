import {DomainError,required} from './domain';
import type {RentalService} from './service';
import {jpegInput} from './listings';
import {dropPrivatePhotos,sweepPrivatePhotos} from './private-photos';
import {epoch,uuid,q,one,rows,type Row,type OperationConfig} from './operation-core';
import {sourceOf,docFlags,aiLook,lookFlags,setLook,tellAdmins,settleAdminNotices,participantRole,type DocFlag} from './doc-checks';
import type {AIConfig} from './ai';

// «Удостоверение личности»: every participant (guest, owner, performer) attaches a photo of the ID card once, in the
// profile. A person at the platform compares it with the profile; for an owner also with the document of the right to
// let (lib/property-rights.ts) and the Kaspi recipient. Then the photo is deleted and only the record stays.
// The ID is optional for every role (decision 2026-11-22): with a confirmed ID the others see «Личность подтверждена»,
// without it «Личность не подтверждена» (Reliability.identity), and they decide themselves whether to take the risk.
// The photos are seen only by the participant and the platform administrators.
export const IDENTITY_LIMIT=3; // the front, the back and a selfie with the ID in the hand
// Which photo it is (2026-12-01): the app asks for the three in turn, the selfie with the front camera. Old app versions
// send no side; their photos are shown as they are.
export const SIDES={front:'Лицевая сторона',back:'Обратная сторона',selfie:'Селфи с удостоверением'} as const;
type Side=keyof typeof SIDES;
type AdminConfig=OperationConfig&AIConfig&{PLATFORM_ADMIN_IDS?:string};

export type IdentityState={attached:number;checked:boolean};
export async function identityOf(db:D1Database,userId:string):Promise<IdentityState>{
 const r=await one(db,'SELECT COUNT(*) n,MAX(checked_at) checked FROM identity_docs WHERE user_id=?',userId);
 return {attached:Number(r?.n)||0,checked:!!r?.checked};
}

export async function saveIdentityDoc(s:RentalService,body:Row,config:AdminConfig={}){
 const profile=await s.profile();if(!profile)throw new DomainError('Сначала заполните профиль.',403);
 if((await identityOf(s.db,s.userId)).checked)throw new DomainError('Личность уже подтверждена. Чтобы заменить удостоверение, напишите в поддержку.',409);
 const side=(body.side&&String(body.side) in SIDES?String(body.side):'') as Side|'',source=sourceOf(body.source);
 if(body.side&&!side)throw new DomainError('Выберите, какое это фото: лицевая, обратная сторона или селфи.');
 if(side&&await one(s.db,'SELECT 1 x FROM identity_docs WHERE user_id=? AND side=? AND checked_at IS NULL',s.userId,side))throw new DomainError('Это фото уже приложено. Уберите его, чтобы снять заново.',409);
 const image=jpegInput(body.data,'property'),docId=uuid(),key=config.BUCKET?'identity/'+docId+'.jpg':'';
 if(key){const binary=atob(image.data.split(',')[1]);await config.BUCKET!.put(key,Uint8Array.from(binary,ch=>ch.charCodeAt(0)),{httpMetadata:{contentType:'image/jpeg'}});}
 const first=!(await one(s.db,'SELECT 1 x FROM identity_docs WHERE user_id=? AND checked_at IS NULL',s.userId));
 const r=await q(s.db,'INSERT INTO identity_docs(id,user_id,data,object_key,width,height,bytes,created_at,side,source) SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM identity_docs WHERE user_id=?)<?',
  docId,s.userId,key?'':image.data,key,image.width,image.height,image.bytes,epoch(),side,source,s.userId,IDENTITY_LIMIT).run();
 if(!r.meta.changes){if(key)await dropObjects(s.db,config.BUCKET,[key]);throw new DomainError('Приложено максимум фото: '+IDENTITY_LIMIT+' (две стороны и селфи).',409);}
 // The administrators hear about it once per set of photos: a push and a number in «Управление сервисом».
 if(first)await tellAdmins(s.db,config,'Удостоверение на проверку: '+(profile.name||'участник')+'. Управление сервисом → Работа → Проверки.','identity:'+s.userId+':'+docId);
 return {id:docId,message:'Фото удостоверения приложено. Его увидит только администратор сервиса, после проверки фото удалится.'};
}
export async function removeIdentityDoc(s:RentalService,body:Row,config:OperationConfig={}){
 const d=await one(s.db,'SELECT * FROM identity_docs WHERE id=? AND user_id=?',required(body.id,'Фото',100),s.userId);
 if(!d)throw new DomainError('Фото не найдено.',404);
 if(d.checked_at)throw new DomainError('Личность уже подтверждена. Чтобы заменить удостоверение, напишите в поддержку.',409);
 await q(s.db,'DELETE FROM identity_docs WHERE id=?',d.id).run();
 // If the storage refuses now, the object has no row any more and the hourly sweep removes it (sweepIdentityObjects).
 if(d.object_key)await dropObjects(s.db,config.BUCKET,[String(d.object_key)]);
 return {message:'Фото убрано.'};
}
export async function listIdentityDocs(s:RentalService,userId:string,platformAdmin=false){
 const user=platformAdmin?required(userId||s.userId,'Участник',100):s.userId;
 const docs=await rows(s.db,"SELECT id,width,height,created_at,checked_at,side,source,print,ai FROM identity_docs WHERE user_id=? ORDER BY CASE side WHEN 'back' THEN 1 WHEN 'selfie' THEN 2 ELSE 0 END,created_at,id",user);
 // The administrator compares the name on the ID with the profile and with the Kaspi recipient guests or the owner pay.
 const names=platformAdmin?await one(s.db,'SELECT u.name,u.roles,d.recipient,d.pending_recipient FROM profiles u LEFT JOIN payout_details d ON d.user_id=u.id WHERE u.id=?',user):null;
 const pending=docs.filter(d=>!d.checked_at);
 // What the rules found about each photo and the set, and what the AI said if the administrator asked it.
 const checks:DocFlag[]=[];
 if(platformAdmin&&pending.length){
  const sides=new Set(pending.map(d=>String(d.side||'')));
  if(pending.some(d=>d.side)&&!sides.has('selfie'))checks.push({state:'risk',note:'Нет селфи с удостоверением: не видно, что документ в руках у самого участника'});
  if(pending.some(d=>d.side)&&!sides.has('front'))checks.push({state:'risk',note:'Нет лицевой стороны удостоверения'});
  checks.push(...lookFlags(setLook(pending)));
 }
 const list=await Promise.all(docs.map(async({print:_p,ai:_a,...d})=>({...d,label:SIDES[d.side as Side]||'',...(platformAdmin&&!d.checked_at?{flags:await docFlags(s.db,{id:d.id,print:_p,source:d.source},user)}:{})})));
 return {docs:list,checked:docs.some(d=>d.checked_at),...(platformAdmin?{checks,aiChecked:!!setLook(pending)}:{}),...(names?{names:{profile:names.name||'',roles:JSON.parse(names.roles||'[]'),recipient:names.recipient||'',pendingRecipient:names.pending_recipient||''}}:{})};
}
export async function readIdentityDoc(s:RentalService,docId:string,config:OperationConfig={},platformAdmin=false){
 const d=await one(s.db,'SELECT * FROM identity_docs WHERE id=?',required(docId,'Фото',100));
 if(!d||(!platformAdmin&&d.user_id!==s.userId))throw new DomainError('Фото недоступно.',404);
 if(d.checked_at)throw new DomainError('Фото удостоверения удалено после проверки.',410);
 if(!d.object_key)return {data:d.data};
 const object=await config.BUCKET?.get(d.object_key);if(!object)throw new DomainError('Хранилище фото сейчас недоступно.',503);
 const bytes=new Uint8Array(await object.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
 return {data:'data:image/jpeg;base64,'+btoa(binary)};
}
// After a person checked the ID the photos are deleted; only the record of the check stays.
// The pointer to a stored photo is cleared only after the storage confirmed the delete: a failed delete leaves the
// pointer, and the hourly sweep tries again. Returns how many photos are still waiting to be deleted.
// only: the exact photos that were looked at («ИИ решает», lib/ai-decides.ts). Nothing is settled if the set changed meanwhile.
export async function settleIdentity(db:D1Database,userId:string,reviewerId:string,config:OperationConfig={},only?:string[]){
 const keys=(await rows(db,"SELECT object_key FROM identity_docs WHERE user_id=? AND checked_at IS NULL AND object_key<>''",userId)).map(r=>String(r.object_key));
 if(only){const list=JSON.stringify(only);
  const r=await q(db,"UPDATE identity_docs SET data='',ai='',checked_at=?,checked_by=? WHERE user_id=? AND checked_at IS NULL AND id IN (SELECT value FROM json_each(?)) AND NOT EXISTS(SELECT 1 FROM identity_docs o WHERE o.user_id=? AND o.checked_at IS NULL AND o.id NOT IN (SELECT value FROM json_each(?))) AND (SELECT COUNT(*) FROM identity_docs c WHERE c.user_id=? AND c.checked_at IS NULL)=?",epoch(),reviewerId,userId,list,userId,list,userId,only.length).run();
  if(!r.meta.changes)throw new DomainError('Фото удостоверения изменились, нужна новая проверка.',409);
 }else await q(db,"UPDATE identity_docs SET data='',ai='',checked_at=?,checked_by=? WHERE user_id=? AND checked_at IS NULL",epoch(),reviewerId,userId).run();
 await settleAdminNotices(db,'identity:'+userId+':');
 return dropObjects(db,config.BUCKET,keys);
}
const dropObjects=(db:D1Database,bucket:R2Bucket|undefined,keys:string[])=>dropPrivatePhotos(db,bucket,'identity_docs',keys);
export const IDENTITY_PREFIX='identity/';
// The hourly sweep of ID photos (lib/private-photos.ts).
export const sweepIdentityObjects=(db:D1Database,bucket:R2Bucket|undefined,cursor='')=>sweepPrivatePhotos(db,bucket,'identity_docs',IDENTITY_PREFIX,cursor);
// The administrator's queue: participants whose ID waits for a look, oldest first.
// Test participants (lib/synthetic.ts) are not counted in «Ждут вас»: they have their own tab.
export const IDENTITY_WAITING="SELECT COUNT(DISTINCT d.user_id) count FROM identity_docs d WHERE d.checked_at IS NULL AND NOT EXISTS(SELECT 1 FROM identity_docs c WHERE c.user_id=d.user_id AND c.checked_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM profiles u WHERE u.id=d.user_id AND u.synthetic=1)";
// syntheticOnly: only test participants, whom the background confirms at once in any mode (lib/ai-decides.ts).
export async function identityQueue(db:D1Database,syntheticOnly=false){
 // Q-648: an ID sent again after a refusal carries the last refusal (its reason and time), so the administrator checks that.
 return (await rows(db,"SELECT d.user_id,u.name,u.roles,u.synthetic,COUNT(*) photos,MIN(d.created_at) since,(SELECT action FROM audit_events WHERE entity_id=d.user_id AND instr(action,'\"identity.rejected\"')>0 ORDER BY created_at DESC LIMIT 1) last_refusal,(SELECT created_at FROM audit_events WHERE entity_id=d.user_id AND instr(action,'\"identity.rejected\"')>0 ORDER BY created_at DESC LIMIT 1) refused_at FROM identity_docs d JOIN profiles u ON u.id=d.user_id WHERE d.checked_at IS NULL"+(syntheticOnly?" AND u.synthetic=1":"")+" AND NOT EXISTS(SELECT 1 FROM identity_docs c WHERE c.user_id=d.user_id AND c.checked_at IS NOT NULL) GROUP BY d.user_id ORDER BY since LIMIT 300")).map((r:Row):Row=>{let refusal='';try{refusal=r.last_refusal?String(JSON.parse(String(r.last_refusal)).reason||''):'';}catch{}return {...r,last_refusal:undefined,refusal,refused_at:r.refused_at||null};});
}
// An approval of a place or a participant confirms the ID too only when the administrator opened its photos in that card
// (Q-621: the swipe on a place silently confirmed an ID nobody had looked at). `only` are the photos that were shown;
// if the person changed them meanwhile, the ID stays in «Ждут вас». The person is told, as after «Принять».
export async function confirmSeenIdentity(s:RentalService,userId:string,only:unknown,config:OperationConfig={}){
 if(!Array.isArray(only)||!only.length)return false;
 const state=await identityOf(s.db,userId);if(!state.attached||state.checked)return false;
 let left=0;try{left=await settleIdentity(s.db,userId,s.userId,config,only.map(String));}catch(e){if(e instanceof DomainError&&e.status===409)return false;throw e;}
 const t=epoch(),role=await participantRole(s.db,userId);
 await s.db.batch([q(s.db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),userId,left?'Администратор подтвердил вашу личность. Фото удостоверения больше никому не показывается и будет удалено из хранилища в течение часа.':'Администратор подтвердил вашу личность. Фото удостоверения удалено.',role+':identity-checked:'+userId,t),q(s.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),s.userId,userId,'identity.checked',t)]);
 return true;
}
/** The administrator confirms the ID (the photos are deleted) or turns it down (the photos are deleted, the person is told why). */
export async function decideIdentity(s:RentalService,body:Row,config:OperationConfig={}){
 const userId=required(body.userId,'Участник',100),state=await identityOf(s.db,userId);
 if(!state.attached)throw new DomainError('Участник ещё не приложил удостоверение.',409);
 if(state.checked)return {message:'Личность уже подтверждена.'};
 // The notice carries the role the person uses the app in, so it also comes as a push (0101_native_push.sql).
 const t=epoch(),role=await participantRole(s.db,userId),note=(text:string,key:string)=>q(s.db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),userId,text,role+':'+key,t);
 if(body.action==='confirm'){
  if(body.namesMatch!==true)throw new DomainError('Отметьте, что ФИО и фото в удостоверении совпадают с профилем.');
  const left=await settleIdentity(s.db,userId,s.userId,config,Array.isArray(body.only)?body.only.map(String):undefined);
  await s.db.batch([note(left?'Администратор подтвердил вашу личность. Фото удостоверения больше никому не показывается и будет удалено из хранилища в течение часа.':'Администратор подтвердил вашу личность. Фото удостоверения удалено.','identity-checked:'+userId),q(s.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),s.userId,userId,'identity.checked',t)]);
  return {message:left?'Личность подтверждена. Хранилище не ответило, фото удалится автоматически в течение часа.':'Личность подтверждена, фото удалено.'};
 }
 if(body.action==='reject'){
  const reason=required(body.reason,'Причина',500),keys=(await rows(s.db,"SELECT object_key FROM identity_docs WHERE user_id=? AND checked_at IS NULL AND object_key<>''",userId)).map(r=>String(r.object_key));
  await s.db.batch([q(s.db,'DELETE FROM identity_docs WHERE user_id=? AND checked_at IS NULL',userId),note('Удостоверение не принято: '+reason+(/[.!?]$/.test(reason)?'':'.')+' Приложите удостоверение заново в профиле.','identity-rejected:'+userId+':'+t),q(s.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),s.userId,userId,JSON.stringify({action:'identity.rejected',reason}),t)]);
  await settleAdminNotices(s.db,'identity:'+userId+':');
  // The rows are gone; a photo the storage did not delete now is removed by the hourly sweep.
  await dropObjects(s.db,config.BUCKET,keys);
  return {message:'Удостоверение не принято, участник получил причину.'};
 }
 throw new DomainError('Выберите: подтвердить или отклонить.');
}

// «Проверить фото ИИ»: the administrator asks the AI helper to look at the photos waiting; its answer is kept with them.
export async function lookIdentity(s:RentalService,body:Row,config:AdminConfig={}){
 const userId=required(body.userId,'Участник',100);
 const docs=await rows(s.db,'SELECT id,side FROM identity_docs WHERE user_id=? AND checked_at IS NULL ORDER BY created_at,id LIMIT ?',userId,IDENTITY_LIMIT);
 if(!docs.length)throw new DomainError('Фото удостоверения нет или оно уже проверено.',409);
 const who=await one(s.db,'SELECT u.name,d.recipient FROM profiles u LEFT JOIN payout_details d ON d.user_id=u.id WHERE u.id=?',userId);
 const images=await Promise.all(docs.map(async d=>({label:SIDES[d.side as Side]||'Фото удостоверения',data:(await readIdentityDoc(s,String(d.id),config,true)).data})));
 const look=await aiLook(s,config,{ownerId:userId,what:'удостоверение личности гражданина Казахстана (или паспорт) и, если есть, селфи человека с этим удостоверением в руке',profile:String(who?.name||''),recipient:String(who?.recipient||''),images});
 look.ids=docs.map(d=>String(d.id));
 await s.db.batch([q(s.db,'UPDATE identity_docs SET ai=? WHERE user_id=? AND checked_at IS NULL AND id IN ('+docs.map(()=>'?').join(',')+')',JSON.stringify(look),userId,...docs.map(d=>d.id)),q(s.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),s.userId,userId,'identity.ai_look',epoch())]);
 return {look,checks:lookFlags(look),message:look.verdict==='ok'?'ИИ не нашёл признаков подделки. Решение за вами.':'ИИ нашёл, на что посмотреть.'};
}
