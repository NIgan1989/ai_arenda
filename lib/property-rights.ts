import {DomainError,required,type Role} from './domain';
import type {RentalService} from './service';
import {jpegInput} from './listings';
import {CURRENT_PROOF} from './listing-rules';
import {epoch,uuid,q,one,rows,type Row,type OperationConfig} from './operation-core';
import {autoReview} from './admin-autocheck';
import {RIGHTS_REVIEW} from './participant-security';
import {dropPrivatePhotos,sweepPrivatePhotos} from './private-photos';
import {sourceOf,docFlags,aiLook,lookFlags,setLook,type DocFlag} from './doc-checks';
import type {AIConfig} from './ai';
const drop=(db:D1Database,bucket:R2Bucket|undefined,keys:string[])=>dropPrivatePhotos(db,bucket,'property_right_docs',keys);
export const RIGHTS_PREFIX='property-rights/';
// The hourly sweep of the documents' photos (lib/private-photos.ts).
export const sweepRightObjects=(db:D1Database,bucket:R2Bucket|undefined,cursor='')=>sweepPrivatePhotos(db,bucket,'property_right_docs',RIGHTS_PREFIX,cursor);

// «Право сдавать жильё»: before a place is shown to guests its owner proves the right to let it, and a person
// at the platform looks at the proof (the AI administrator never approves a place by itself, lib/admin-autocheck.ts).
// The proof is a photo of a document: the title (выписка из ЕГРН/eGov, договор купли-продажи, свидетельство) for the owner
// of the home, or for one who lets a home they rent themselves the lease with the owner's consent to sublet,
// notarised. The photos are seen only by the owner and the platform administrators.
export const RIGHT_KINDS={owner:'Я собственник',sublease:'Сдаю в субаренду'} as const;
export type RightKind=keyof typeof RIGHT_KINDS;
export const RIGHT_DOCS:Record<RightKind,string>={
 owner:'выписка из eGov, договор купли-продажи или свидетельство о праве собственности',
 sublease:'договор аренды и нотариально заверенное согласие собственника на сдачу в субаренду',
};
export const RIGHT_LIMIT=4;
// «Жильё проверено»: a person at the platform approved the place by its proof (the guest sees the mark on the card).
// `id` is a trusted column expression naming the place's id, such as p.id or d.property_id.
export const verifiedPlaceSql=(id='p.id')=>{if(!/^[a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z_]+$/.test(id))throw new Error('Invalid column');return `(EXISTS(SELECT 1 FROM property_right_docs rd WHERE rd.property_id=COALESCE((SELECT u.lead_id FROM room_units u WHERE u.property_id=${id}),${id}) AND rd.checked_at IS NOT NULL AND rd.address_revision=COALESCE((SELECT b.revision FROM review_property_bindings b WHERE b.property_id=rd.property_id),0)) AND EXISTS(SELECT 1 FROM pilot_property_admissions pa WHERE pa.id=${id} AND pa.owner_reviewed=1))`;};
// Once a person approved the place the photos are deleted: only the record of the check stays (kind, who, when).
// The pointer stays until the storage confirmed the delete; the hourly sweep retries a failed one.
// only: the exact pages the AI looked at («ИИ решает»); the caller checked them just before, only they are settled.
export async function settleRightDocs(db:D1Database,propertyId:string,reviewerId:string,config:OperationConfig={},only?:string[]){
 const keys=(await rows(db,"SELECT object_key FROM property_right_docs WHERE property_id=? AND checked_at IS NULL AND object_key<>''"+(only?' AND id IN (SELECT value FROM json_each(?))':''),propertyId,...(only?[JSON.stringify(only)]:[]))).map(r=>String(r.object_key));
 await q(db,"UPDATE property_right_docs SET data='',ai='',checked_at=?,checked_by=? WHERE property_id=? AND checked_at IS NULL"+(only?' AND id IN (SELECT value FROM json_each(?))':''),epoch(),reviewerId,propertyId,...(only?[JSON.stringify(only)]:[])).run();
 return drop(db,config.BUCKET,keys);
}

async function ownPlace(s:RentalService,propertyId:string){
 const p=await one(s.db,'SELECT id,owner_id,title,demo_owner FROM properties WHERE id=?',required(propertyId,'Жильё',100));
 if(!p||p.owner_id!==s.userId)throw new DomainError('Жильё не найдено.',404);
 return p;
}
// Settled once a person at the platform checked the document: the proof then stays as it was checked. The document is
// not required (owner's decision 2026-11-22): a place approved without it can get it later and is then checked again.
const approved=(db:D1Database,propertyId:string)=>one(db,'SELECT 1 x FROM property_right_docs WHERE property_id=? AND checked_at IS NOT NULL AND '+CURRENT_PROOF,propertyId);
const placeApproved=(db:D1Database,propertyId:string)=>one(db,"SELECT 1 x FROM pilot_property_admissions WHERE id=? AND owner_reviewed=1",propertyId);

export async function saveRightDoc(s:RentalService,role:Role,body:Row,config:OperationConfig&{PLATFORM_ADMIN_IDS?:string}={}){
 if(role!=='owner')throw new DomainError('Документ прикладывает владелец жилья.',403);
 const p=await ownPlace(s,body.propertyId),kind=String(body.kind) as RightKind;
 if(!(kind in RIGHT_KINDS))throw new DomainError('Выберите: вы собственник или сдаёте в субаренду.');
 if(await approved(s.db,p.id))throw new DomainError('Жильё уже проверено. Чтобы заменить документ, напишите администратору.',409);
 const image=jpegInput(body.data,'property'),docId=uuid(),key=config.BUCKET?'property-rights/'+docId+'.jpg':'',source=sourceOf(body.source);
 if(key){const binary=atob(image.data.split(',')[1]);await config.BUCKET!.put(key,Uint8Array.from(binary,ch=>ch.charCodeAt(0)),{httpMetadata:{contentType:'image/jpeg'}});}
 // One kind per place: choosing the other kind starts the proof over, and the replaced photos leave the storage too.
 const replaced=(await rows(s.db,"SELECT object_key FROM property_right_docs WHERE property_id=? AND kind<>? AND object_key<>'' AND "+CURRENT_PROOF,p.id,kind)).map(d=>String(d.object_key));
 const r=await s.db.batch([
  q(s.db,'DELETE FROM property_right_docs WHERE property_id=? AND kind<>? AND '+CURRENT_PROOF,p.id,kind),
  q(s.db,'INSERT INTO property_right_docs(id,property_id,owner_id,kind,data,object_key,width,height,bytes,created_at,address_revision,source) SELECT ?,?,?,?,?,?,?,?,?,?,COALESCE((SELECT revision FROM review_property_bindings WHERE property_id=?),0),? WHERE (SELECT COUNT(*) FROM property_right_docs WHERE property_id=? AND '+CURRENT_PROOF+')<?',
   docId,p.id,s.userId,kind,key?'':image.data,key,image.width,image.height,image.bytes,epoch(),p.id,source,p.id,RIGHT_LIMIT),
 ]);
 await drop(s.db,config.BUCKET,replaced);
 if(!r[1].meta.changes){if(key)await drop(s.db,config.BUCKET,[key]);throw new DomainError('Приложено максимум фото документа: '+RIGHT_LIMIT+'.',409);}
 // A waiting review is checked again at once, so the platform administrators hear the place is ready for their look.
 const waiting=await one(s.db,"SELECT id FROM participant_reviews WHERE property_id=? AND user_id=? AND role='owner' AND status='pending' ORDER BY created_at DESC LIMIT 1",p.id,s.userId);
 if(waiting)await autoReview(s.db,waiting.id,config);
 // Already approved and shown without the document: a review of the document alone, for the mark «Жильё проверено».
 else if(await placeApproved(s.db,p.id)){const id=uuid();await q(s.db,'INSERT INTO participant_reviews(id,user_id,role,property_id,reference,created_at) VALUES (?,?,?,?,?,?)',id,s.userId,'owner',p.id,RIGHTS_REVIEW+': «'+(p.title||'жильё')+'»',epoch()).run();await autoReview(s.db,id,config);}
 return {id:docId,message:'Фото документа приложено. Его увидит только администратор сервиса.'};
}
export async function removeRightDoc(s:RentalService,role:Role,body:Row,config:OperationConfig={}){
 if(role!=='owner')throw new DomainError('Документ убирает владелец жилья.',403);
 const d=await one(s.db,'SELECT d.* FROM property_right_docs d JOIN properties p ON p.id=d.property_id WHERE d.id=? AND p.owner_id=?',required(body.id,'Документ',100),s.userId);
 if(!d)throw new DomainError('Документ не найден.',404);
 if(await approved(s.db,d.property_id))throw new DomainError('Жильё уже проверено. Чтобы заменить документ, напишите администратору.',409);
 await q(s.db,'DELETE FROM property_right_docs WHERE id=?',d.id).run();
 if(d.object_key)await drop(s.db,config.BUCKET,[String(d.object_key)]);
 return {message:'Фото убрано.'};
}
export async function listRightDocs(s:RentalService,propertyId:string,platformAdmin=false){
 const p=await one(s.db,'SELECT id,owner_id FROM properties WHERE id=?',required(propertyId,'Жильё',100));
 if(!p||(!platformAdmin&&p.owner_id!==s.userId))throw new DomainError('Жильё не найдено.',404);
 // Only the proof for the current address: an old address's check stays in the database, not in the list.
 const docs=await rows(s.db,'SELECT id,kind,width,height,created_at,checked_at,source,print,ai FROM property_right_docs WHERE property_id=? AND '+CURRENT_PROOF+' ORDER BY created_at,id',p.id);
 // The administrator compares the name on the document with the profile and with the Kaspi recipient guests pay.
 const names=platformAdmin?await one(s.db,'SELECT u.name,d.recipient,d.pending_recipient FROM profiles u LEFT JOIN payout_details d ON d.user_id=u.id WHERE u.id=?',p.owner_id):null;
 const pending=docs.filter(d=>!d.checked_at),checks:DocFlag[]=platformAdmin?lookFlags(setLook(pending)):[];
 // The review waiting on this document, so the administrator can accept or turn it down from the place's page.
 const review=platformAdmin&&pending.length?await one(s.db,"SELECT id,version,reference FROM participant_reviews WHERE property_id=? AND role='owner' AND status='pending' ORDER BY created_at DESC LIMIT 1",p.id):null;
 const list=await Promise.all(docs.map(async({print:_p,ai:_a,...d})=>({...d,label:RIGHT_KINDS[d.kind as RightKind]||'',...(platformAdmin&&!d.checked_at?{flags:await docFlags(s.db,{id:d.id,print:_p,source:d.source},String(p.owner_id))}:{})})));
 // Q-757: the last document check turned down and nothing new attached since: the row says «Не принят» with the reason.
 const last=pending.length?null:await one(s.db,"SELECT status,notes FROM participant_reviews WHERE property_id=? AND role='owner' AND substr(COALESCE(reference,''),1,?)=? ORDER BY COALESCE(reviewed_at,created_at) DESC,rowid DESC LIMIT 1",p.id,RIGHTS_REVIEW.length,RIGHTS_REVIEW);
 return {docs:list,kinds:RIGHT_KINDS,need:RIGHT_DOCS,refused:last?.status==='rejected'?String(last.notes||'')||'—':null,...(platformAdmin?{checks,aiChecked:!!setLook(pending),review}:{}),...(names?{names:{profile:names.name||'',recipient:names.recipient||'',pendingRecipient:names.pending_recipient||''}}:{})};
}
export async function readRightDoc(s:RentalService,docId:string,config:OperationConfig={},platformAdmin=false){
 const d=await one(s.db,'SELECT d.*,p.owner_id place_owner FROM property_right_docs d JOIN properties p ON p.id=d.property_id WHERE d.id=?',docId);
 if(!d||(!platformAdmin&&d.place_owner!==s.userId))throw new DomainError('Документ недоступен.',404);
 if(d.checked_at)throw new DomainError('Фото документа удалено после проверки.',410);
 if(!d.object_key)return {data:d.data};
 const object=await config.BUCKET?.get(d.object_key);if(!object)throw new DomainError('Хранилище фото сейчас недоступно.',503);
 const bytes=new Uint8Array(await object.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
 return {data:'data:image/jpeg;base64,'+btoa(binary)};
}

// «Проверить фото ИИ» for the document of the right to let a place: on the administrator's tap only.
export async function lookRightDocs(s:RentalService,body:Row,config:OperationConfig&AIConfig={}){
 const p=await one(s.db,'SELECT id,owner_id,title,address,city FROM properties WHERE id=?',required(body.propertyId,'Жильё',100));
 if(!p)throw new DomainError('Жильё не найдено.',404);
 const docs=await rows(s.db,'SELECT id,kind FROM property_right_docs WHERE property_id=? AND checked_at IS NULL AND '+CURRENT_PROOF+' ORDER BY created_at,id LIMIT ?',p.id,RIGHT_LIMIT);
 if(!docs.length)throw new DomainError('Документа нет или он уже проверен.',409);
 const who=await one(s.db,'SELECT u.name,d.recipient FROM profiles u LEFT JOIN payout_details d ON d.user_id=u.id WHERE u.id=?',p.owner_id);
 const kind=String(docs[0].kind) as RightKind;
 const images=await Promise.all(docs.map(async(d,i)=>({label:'Страница '+(i+1),data:(await readRightDoc(s,String(d.id),config,true)).data})));
 const look=await aiLook(s,config,{ownerId:String(p.owner_id),what:RIGHT_DOCS[kind]+' на жильё по адресу: '+[p.city,p.address].filter(Boolean).join(', ')+'. Сверь адрес в документе с этим адресом и укажи в note, если он другой',profile:String(who?.name||''),recipient:String(who?.recipient||''),images});
 look.ids=docs.map(d=>String(d.id));
 await s.db.batch([q(s.db,'UPDATE property_right_docs SET ai=? WHERE property_id=? AND checked_at IS NULL AND id IN ('+docs.map(()=>'?').join(',')+')',JSON.stringify(look),p.id,...docs.map(d=>d.id)),q(s.db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),s.userId,p.owner_id,'rights.ai_look',epoch())]);
 return {look,checks:lookFlags(look),message:look.verdict==='ok'?'ИИ не нашёл признаков подделки. Решение за вами.':'ИИ нашёл, на что посмотреть.'};
}
// A document turned down: its photos go, so the owner attaches another one (the limit counts only what is left).
export async function dropRightDocs(db:D1Database,propertyId:string,config:OperationConfig={}){
 const keys=(await rows(db,"SELECT object_key FROM property_right_docs WHERE property_id=? AND checked_at IS NULL AND object_key<>'' AND "+CURRENT_PROOF,propertyId)).map(r=>String(r.object_key));
 await q(db,'DELETE FROM property_right_docs WHERE property_id=? AND checked_at IS NULL AND '+CURRENT_PROOF,propertyId).run();
 await drop(db,config.BUCKET,keys);
}
