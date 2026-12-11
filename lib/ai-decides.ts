import {DomainError} from './domain';
import {epoch,uuid,q,one,rows,type Row,type OperationConfig} from './operation-core';
import type {RentalService} from './service';
import type {AIConfig} from './ai';
import {aiDataPermission} from './ai-data-permission';
import {adminIds,lookFlags,setLook,type AiLook} from './doc-checks';
import {lookRightDocs,settleRightDocs} from './property-rights';
import {lookIdentity,decideIdentity,identityQueue} from './identity-docs';
import {CURRENT_PROOF} from './listing-rules';

// «ИИ решает сам» (thread «Разгрузить проверки администратора», 2026-12-11). The administrator could not keep up with the
// requests, IDs and documents, and asked for the AI to decide. With the mode on, the AI administrator approves a request
// whose rules all pass, and confirms an ID or a document of the right to let when its look at the photos has no doubt and
// the name on the document matches the profile. Anything else still waits for the administrator, with what the AI saw.
// Test participants (profiles.synthetic, lib/synthetic.ts) live in a closed world: their documents are not sent to the model.

export type Policy={auto:boolean;decides:boolean};
export async function reviewPolicy(db:D1Database):Promise<Policy>{
 const p=await one(db,"SELECT ai_review,ai_decides FROM pilot_policy WHERE id='global'");
 const auto=!!(p?.ai_review??1);return {auto,decides:auto&&!!p?.ai_decides};
}
export const isSynthetic=async(db:D1Database,userId:string)=>Number((await one(db,'SELECT synthetic FROM profiles WHERE id=?',userId))?.synthetic)===1;

// The model is asked on behalf of an administrator who allowed sending data to the AI: their budget and limits apply
// (lib/ai-json.ts). Without one, the AI cannot look and a person decides.
export async function aiActor(db:D1Database,config:{PLATFORM_ADMIN_IDS?:string}):Promise<string|null>{
 for(const id of adminIds(config))if((await aiDataPermission({db,userId:id} as unknown as RentalService)).allowed)return id;
 return null;
}
/** A look the AI may act on: a real document, the name read and the same as in the profile, no sign of a fake. */
export function lookPasses(look:AiLook|null,selfie=false){
 return !!look&&look.verdict==='ok'&&look.nameMatches===true&&!look.signs.length&&(!selfie||look.selfieHoldsDocument===true);
}
// How many photo looks one sweep may ask the model for: each takes up to 30 seconds and costs money.
export type Looks={left:number};

export type DocsResult={state:'none'|'ok'|'risk'|'later';notes:string[]};
/** The document of the right to let a place, before the AI approves its request. */
export async function rightsForAi(db:D1Database,review:Row,config:OperationConfig&AIConfig&{PLATFORM_ADMIN_IDS?:string},looks:Looks):Promise<DocsResult>{
 if(review.role!=='owner'||!review.property_id)return {state:'none',notes:[]};
 const docs=await rows(db,'SELECT id,ai FROM property_right_docs WHERE property_id=? AND checked_at IS NULL AND '+CURRENT_PROOF,review.property_id);
 if(!docs.length)return {state:'none',notes:[]};
 if(await isSynthetic(db,review.user_id))return {state:'ok',notes:['Тестовый участник: документ принят без ИИ']};
 let look=setLook(docs);
 if(!look){
  if(looks.left<=0)return {state:'later',notes:[]};
  const actor=await aiActor(db,config);
  if(!actor)return {state:'risk',notes:['ИИ не смотрел документ: ни один администратор не разрешил передачу данных ИИ']};
  looks.left--;
  try{look=(await lookRightDocs({db,userId:actor} as unknown as RentalService,{propertyId:review.property_id},config)).look;}
  catch(e){if(!(e instanceof DomainError))throw e;return {state:'risk',notes:['ИИ не смотрел документ: '+e.message]};}
 }
 return lookPasses(look)?{state:'ok',notes:['ИИ проверил документ о праве: ФИО совпадает']}:{state:'risk',notes:lookFlags(look).filter(f=>f.state==='risk').map(f=>f.note.replace(/^ИИ: /,'ИИ о документе: '))};
}
export const settleRightsByAi=(db:D1Database,propertyId:string,reviewer:string,config:OperationConfig)=>settleRightDocs(db,propertyId,reviewer,config);

// The IDs waiting for a look: the AI looks once at each set (the answer is kept with the photos, so it is not asked again)
// and confirms the ones that pass. The rest wait for the administrator with the AI's lines on the page.
export async function sweepIdentities(db:D1Database,config:OperationConfig&AIConfig&{PLATFORM_ADMIN_IDS?:string},looks:Looks,reviewer:string){
 const result={confirmed:0,left:0};
 if(!(await reviewPolicy(db)).decides)return result;
 const queue=await identityQueue(db);
 for(const item of queue){
  const userId=String(item.user_id),ai={db,userId:reviewer} as unknown as RentalService;
  if(await isSynthetic(db,userId)){await decideIdentity(ai,{userId,action:'confirm',namesMatch:true},config);result.confirmed++;continue;}
  const pending=await rows(db,'SELECT ai FROM identity_docs WHERE user_id=? AND checked_at IS NULL',userId);
  let look=setLook(pending);
  // Already looked and doubtful: the administrator decides, the model is not asked again.
  if(look&&!lookPasses(look,true)){result.left++;continue;}
  if(!look){
   if(looks.left<=0){result.left++;continue;}
   const actor=await aiActor(db,config);if(!actor){result.left++;continue;}
   looks.left--;
   try{look=(await lookIdentity({db,userId:actor} as unknown as RentalService,{userId},config)).look;}
   catch(e){if(!(e instanceof DomainError))throw e;
    // The participant did not allow the AI to see their data: mark the set so it is not asked every sweep.
    await q(db,'UPDATE identity_docs SET ai=? WHERE user_id=? AND checked_at IS NULL',JSON.stringify({verdict:'doubt',document:'',name:'',nameMatches:null,selfieHoldsDocument:null,signs:[],note:'ИИ не смотрел: '+e.message,at:epoch()}),userId).run();
    result.left++;continue;}
  }
  if(!lookPasses(look,true)){result.left++;continue;}
  await decideIdentity(ai,{userId,action:'confirm',namesMatch:true},config);
  await q(db,'INSERT INTO audit_events VALUES (?,?,?,?,?)',uuid(),reviewer,userId,'identity.ai_confirmed',epoch()).run();
  result.confirmed++;
 }
 return result;
}
