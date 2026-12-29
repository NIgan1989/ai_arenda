import {DomainError} from './domain';
import type {RentalService} from './service';
import {samePhoto} from './photo-print';
import {isSynthetic,realSql} from './synthetic';
import {askModelJSON,modelReady} from './ai-json';
import {aiDataPermission} from './ai-data-permission';
import type {AIConfig} from './ai';
import {epoch,uuid,q,one,rows,type Row} from './operation-core';

// «Проверки администратора» (2026-12-01): is the photo of an ID or of a document of the right to let real, and is it
// the person's own? Before, the administrator saw two pictures (once a card with hieroglyphs and a boot) and nothing else.
// Now each photo carries what the rules found, and on the administrator's tap the AI helper looks at the pictures too:
// - taken with the app's camera, not chosen from the gallery (the app sends where it came from; old versions send nothing);
// - the same picture (a 64-bit print, lib/photo-print.ts) sent by another participant, or shown in a listing;
// - for the ID, the selfie with the ID in the hand is there.
// Nothing is refused by itself: the administrator decides, and turns a photo down with a reason the participant sees.

export type DocFlag={state:'ok'|'risk';note:string};
export const SOURCES=['camera','gallery'] as const;
export const sourceOf=(v:unknown)=>SOURCES.includes(v as typeof SOURCES[number])?String(v):'';
// The print is made in the background a minute after the upload (lib/photo-decode.ts sweepDocPrints), as for listing
// photos: the decoder stays out of the request. '' means not yet, '-' means the photo cannot be read.
const printed=(v:unknown)=>typeof v==='string'&&v.length===16;

const sourceFlag=(source:string):DocFlag=>source==='camera'?{state:'ok',note:'Снято камерой приложения'}:{state:'risk',note:source==='gallery'?'Выбрано из галереи, а не снято камерой: может быть чужой снимок или скриншот':'Загружено старой версией приложения: неизвестно, снято ли камерой'};

/** Where else the same picture was seen: an ID of another participant, a document of another owner, a listing photo. */
export async function twinFlags(db:D1Database,print:string,ownerId:string,selfId:string):Promise<DocFlag[]>{
 if(!printed(print))return [];
 const flags:DocFlag[]=[];
 // Test participants («Оживление») reuse a few free photos on purpose: they are never compared, in either direction.
 if(await isSynthetic(db,ownerId))return [];
 const ids=await rows(db,`SELECT d.id,d.user_id,d.print,u.name FROM identity_docs d LEFT JOIN profiles u ON u.id=d.user_id WHERE d.print<>'' AND d.id<>? AND ${realSql('d.user_id')}`,selfId);
 const ownTwin=ids.find(d=>d.user_id===ownerId&&samePhoto(print,String(d.print)));
 if(ownTwin)flags.push({state:'risk',note:'Этот снимок повторяет другое фото того же участника'});
 const idTwin=ids.find(d=>d.user_id!==ownerId&&samePhoto(print,String(d.print)));
 if(idTwin)flags.push({state:'risk',note:'Такое же фото уже прислал другой участник: '+(idTwin.name||'без имени')});
 const rights=await rows(db,`SELECT d.id,d.owner_id,d.print,p.title FROM property_right_docs d LEFT JOIN properties p ON p.id=d.property_id WHERE d.print<>'' AND d.id<>? AND d.owner_id<>? AND ${realSql('d.owner_id')}`,selfId,ownerId);
 const rightTwin=rights.find(d=>samePhoto(print,String(d.print)));
 if(rightTwin)flags.push({state:'risk',note:'Такое же фото уже приложено к документам другого владельца («'+(rightTwin.title||'жильё')+'»)'});
 // Listing photos of other participants: a scammer often sends a picture taken from someone's listing.
 const listing=await rows(db,`SELECT m.print FROM media_prints m JOIN media x ON x.id=m.media_id WHERE m.print<>'' AND x.user_id<>? AND ${realSql('x.user_id')} ORDER BY m.created_at DESC LIMIT 5000`,ownerId);
 if(listing.some(m=>samePhoto(print,String(m.print))))flags.push({state:'risk',note:'Снимок совпадает с фото из объявления другого участника'});
 return flags;
}

/** What the rules found about one photo, for the administrator's view. */
export async function docFlags(db:D1Database,doc:Row,ownerId:string):Promise<DocFlag[]>{
 const twins=await twinFlags(db,String(doc.print||''),ownerId,String(doc.id));
 return [sourceFlag(String(doc.source||'')),...(twins.length?twins:printed(doc.print)?[{state:'ok' as const,note:'Снимок нигде больше не встречается'}]:[])];
}

// The AI helper of the administrator looks at the photos only when the administrator asks (a direct action):
// the pictures go to the model provider with storage switched off, and only what it concluded is kept.
// profile: the profile name the look compared with; ids: the photos it saw (thread «Разгрузить проверки администратора»:
// «ИИ решает» acts on a look only while the name and the set of photos are still the same).
export type AiLook={profile?:string;ids?:string[];verdict:'ok'|'doubt'|'fake';document:string;name:string;nameMatches:boolean|null;selfieHoldsDocument:boolean|null;signs:string[];note:string;at:number};
const lookSchema={type:'object',additionalProperties:false,required:['verdict','document','name_on_document','name_matches','selfie_holds_document','signs','note'],properties:{
 verdict:{type:'string',enum:['ok','doubt','fake']},
 document:{type:'string',description:'Что на фото: «удостоверение личности РК (лицевая)», «паспорт», «выписка eGov», «договор», «не документ» и т. п.'},
 name_on_document:{type:'string',description:'ФИО, как написано в документе; пусто, если не читается.'},
 name_matches:{type:['boolean','null'],description:'Совпадает ли ФИО в документе с ФИО профиля; null, если не прочитать.'},
 selfie_holds_document:{type:['boolean','null'],description:'Есть ли селфи, где человек держит этот документ и лицо похоже на фото в документе; null, если селфи нет.'},
 signs:{type:'array',items:{type:'string'},description:'Признаки подделки или подмены: снимок экрана, фото с монитора, распечатка, следы редактирования, не документ, документ другой страны, чужое лицо, нечитаемо.'},
 note:{type:'string',description:'Одно-два предложения администратору по-русски.'},
}};
const lookInstructions='Ты помощник администратора сервиса аренды в Казахстане. Тебе показывают фото, которые участник прислал как документ. '+
 'Оцени, настоящий ли это документ нужного вида, снят ли он с оригинала (а не с экрана, распечатки или из интернета), читается ли ФИО и совпадает ли оно с профилем. '+
 'Если на фото не документ (предмет, обувь, пейзаж, чужая карточка, визитка, банковская карта), verdict=fake. Если сомневаешься, verdict=doubt. '+
 'Ничего не выдумывай: что не видно, то не утверждай. Решение принимает человек.';

export async function aiLook(s:RentalService,config:AIConfig,args:{ownerId:string;what:string;profile:string;recipient?:string;images:{label:string;data:string}[]}):Promise<AiLook>{
 if(!modelReady(config))throw new DomainError('ИИ не подключён на сервере.',503);
 // The photos are the participant's data: they go to the model only if the participant allowed sending their data to
 // the AI (lib/ai-data-permission.ts). The administrator's own permission and budget apply on top (askModelJSON).
 if(!(await aiDataPermission({db:s.db,userId:args.ownerId} as unknown as RentalService)).allowed)throw new DomainError('Участник не разрешил передавать свои данные ИИ. Сверьте фото сами.',409);
 if(!args.images.length)throw new DomainError('Нет фото для проверки.',409);
 const content:Row[]=[{type:'input_text',text:'Ожидается: '+args.what+'. ФИО в профиле: '+(args.profile||'не указано')+(args.recipient?'. Получатель Kaspi: '+args.recipient:'')+'.'}];
 for(const image of args.images)content.push({type:'input_text',text:image.label},{type:'input_image',image_url:image.data,detail:'high'});
 const answer=await askModelJSON(s.db,s.userId,config,{name:'document_look',instructions:lookInstructions,schema:lookSchema,maxTokens:400,timeoutMs:30000,budgetBytes:6000*args.images.length,input:[{role:'user',content}]});
 if(!answer)throw new DomainError('ИИ сейчас не ответил. Проверьте фото сами или попробуйте позже.',503);
 const signs=Array.isArray(answer.signs)?answer.signs.map(String).filter(Boolean).slice(0,6):[];
 return {profile:args.profile,verdict:['ok','doubt','fake'].includes(answer.verdict)?answer.verdict:'doubt',document:String(answer.document||'').slice(0,120),name:String(answer.name_on_document||'').slice(0,120),
  nameMatches:typeof answer.name_matches==='boolean'?answer.name_matches:null,selfieHoldsDocument:typeof answer.selfie_holds_document==='boolean'?answer.selfie_holds_document:null,signs,note:String(answer.note||'').slice(0,400),at:epoch()};
}
/** The AI's look as lines for the administrator, the doubtful ones marked. */
export function lookFlags(look:AiLook|null):DocFlag[]{
 if(!look)return [];
 const out:DocFlag[]=[{state:look.verdict==='ok'?'ok':'risk',note:'ИИ: '+(look.verdict==='ok'?'похоже на настоящий документ':look.verdict==='fake'?'похоже на подделку или не документ':'есть сомнения')+(look.document?' ('+look.document+')':'')}];
 if(look.name)out.push({state:look.nameMatches===false?'risk':'ok',note:'ИИ прочитал ФИО: '+look.name+(look.nameMatches===false?' — не совпадает с профилем':look.nameMatches?' — совпадает':'')});
 if(look.selfieHoldsDocument===false)out.push({state:'risk',note:'ИИ: на селфи не видно, что человек держит этот документ'});
 for(const sign of look.signs)out.push({state:'risk',note:'ИИ: '+sign});
 if(look.note)out.push({state:look.verdict==='ok'?'ok':'risk',note:look.note});
 return out;
}
export const parseLook=(v:unknown):AiLook|null=>{try{const x=JSON.parse(String(v||''));return x&&typeof x==='object'&&x.verdict?x as AiLook:null;}catch{return null;}};
/** The AI's look holds for the set only if it saw exactly the photos waiting now: each of them carries the same answer. */
export const setLook=(pending:Row[]):AiLook|null=>{const first=pending[0]?.ai;return first&&pending.every(d=>d.ai===first)?parseLook(first):null;};

// Notices to the platform administrators: the same push and «Ждут вас» as a review (0113_admin_waiting.sql).
export const adminIds=(config:{PLATFORM_ADMIN_IDS?:string})=>typeof config.PLATFORM_ADMIN_IDS==='string'?config.PLATFORM_ADMIN_IDS.split(',').map(v=>v.trim()).filter(Boolean):[];
export async function tellAdmins(db:D1Database,config:{PLATFORM_ADMIN_IDS?:string},body:string,key:string){
 const list=adminIds(config);if(!list.length)return;
 const at=epoch();
 await db.batch(list.map(admin=>q(db,'INSERT OR IGNORE INTO notifications(id,user_id,body,dedupe,read,created_at) VALUES (?,?,?,?,0,?)',uuid(),admin,body,'admin:'+key+':'+admin,at)));
}
// Q-879: once a review or an ID is decided, its «ждёт проверки» notices to every administrator are done: read, so they
// do not hang in the list after the decision (substr: D1 limits LIKE). key is what tellAdmins got, or its start.
export async function settleAdminNotices(db:D1Database,key:string){
 const prefix='admin:'+key;
 await q(db,'UPDATE notifications SET read=1 WHERE read=0 AND substr(dedupe,1,?)=?',prefix.length,prefix).run();
}
// A notice to a participant comes as a push of the role they use the app in (0101_native_push.sql takes only role:…).
export async function participantRole(db:D1Database,userId:string,prefer?:string){
 if(prefer)return prefer;
 const device=await one(db,'SELECT role FROM native_push_devices WHERE user_id=? ORDER BY updated_at DESC LIMIT 1',userId);
 if(device?.role)return String(device.role);
 let roles:string[]=[];try{roles=JSON.parse(String((await one(db,'SELECT roles FROM profiles WHERE id=?',userId))?.roles||'[]'));}catch{}
 return ['owner','cleaner','guest'].find(r=>roles.includes(r))||'guest';
}
