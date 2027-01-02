import {ownerPrice} from './place-words';
import {launchFree} from './synthetic';
import {showMissing} from './show-waiting';
import {adminInvites,createPartnerCode,setPartnerCodeActive} from './invites';
import {smsReady} from './sms';
import {answerObjection,objectionQueue} from './reliability-objection';
import {DomainError,number} from './domain';
import {isPlatformAdmin} from './account';
import {adminList,addAdmin,removeAdmin} from './platform-admins';
import type {RentalService} from './service';
import {one,type OperationConfig} from './operation-core';
import {setTestPayments} from './finance';
import {cardChargesAdmin,cardChargesAction} from './service-dues';
import {buildRuntimeHealth} from './runtime-health';
import {integrationStatus} from './delivery';
import {adminWaiting,adminWaitingAges,adminSignals,adminSignalDone,adminSignalCase} from './admin-waiting';
import {securityState,decideParticipantReview,adminApproveProperty,RIGHTS_REVIEW} from './participant-security';
import {governanceState,savePilotPolicy,updateOperatorTicket} from './pilot-governance';
import {operationalHealth,retryBackgroundJob} from './background';
import {aiBudgetState} from './ai-budget';
import {publicPoint,mapCities} from './map-workspace';
import {adminLiveMap} from './admin-map';
import {AI_REVIEWER,sweepReviews,reviewChecks,verdictOf} from './admin-autocheck';
import {safetyAction} from './account-safety';
import {listRightDocs,readRightDoc,settleRightDocs,lookRightDocs,dropRightDocs} from './property-rights';
import {listIdentityDocs,readIdentityDoc,settleIdentity,identityQueue,decideIdentity,lookIdentity,confirmSeenIdentity} from './identity-docs';
import {restrictAccount,restrictionsList,unlistPlace} from './account-restrictions';
import {bypassWatch,bypassWarningsOf,warnBypass} from './bypass-watch';
import {adminClassList,adminSetClass,adminUndoClass} from './stay-class-db';
import {billingState,billingOwners,saveBillingSettings,recordBalanceEntry} from './platform-billing';
import {plansAdminState,savePlanSettings} from './autopilot-plans';
import {markCleanerPayout} from './regular-cleaner';
import {accountingExport,reconcileStatement} from './accounting-export';
import {companyFinance,shiftMonth,saveFinanceSettings,saveCost,toggleCost,deleteCost,addCashEntry,deleteCashEntry,addCostPayment,deleteCostPayment,accountingState,payTaxes,deleteTaxPayment} from './company-finance';
import {anyCaseSql,caseVariants,digitsSql,phoneDigits} from './phone-search';
type Config=OperationConfig&{PLATFORM_ADMIN_IDS?:string;PLATFORM_OWNER_IDS?:string;ADMINISTRATOR_RUNNER_SECRET?:string;OPENAI_API_KEY?:string;OPENAI_MODEL?:string};
type Row=Record<string,any>;
// A place with its price in the words of its kind (lib/place-words.ts ownerPrice): «от 3 000 ₸», «5 000 ₸ / час», never
// the technical day price of a bath or a car wash. The raw details stay on the server.
const priced=(r:Row):Row=>{let details:Row={};try{details=JSON.parse(r.details||'{}');}catch{}const {details:_d,hourly_price,extra_guest_price,...rest}=r;return {...rest,property_type:String(details.type||''),price_line:ownerPrice({price:r.price,details,policy:{hourly_price,extra_guest_price}}).line};};
export function requirePlatformAdmin(userId:string,config:Config){if(!isPlatformAdmin(userId,config.PLATFORM_ADMIN_IDS))throw new DomainError('Управление сервисом доступно только администратору.',403);}
export async function readPlatformAdmin(service:RentalService,route:string,params:Row,config:Config){
 requirePlatformAdmin(service.userId,config);
 if(route==='admins')return adminList(service,config);
 if(route==='invites')return adminInvites(service);
 if(route==='map'){
  const entries=await service.all("SELECT p.id,p.title,p.city,p.district,p.price,p.published,l.longitude,l.latitude,(SELECT COUNT(*) FROM bookings b WHERE b.property_id=p.id AND (b.status='confirmed' OR (b.status='requested' AND b.expires_at>unixepoch()))) bookings,(SELECT COUNT(*) FROM cleaning_jobs j WHERE j.property_id=p.id AND j.status IN ('open','assigned','in_progress','submitted')) jobs FROM properties p LEFT JOIN property_locations l ON l.property_id=p.id AND l.address_fingerprint=p.city||'|'||p.district||'|'||p.address WHERE p.demo_owner IS NULL ORDER BY p.created_at DESC,p.id LIMIT 60");
  const matching=await service.one("SELECT COUNT(*) active,SUM(status='ready') ready FROM matching_requests WHERE status IN ('searching','ready','booking') AND expires_at>unixepoch()");
  return {properties:entries.map(({longitude,latitude,...p})=>({...p,mapKey:'property:'+p.id,location:longitude!==null&&latitude!==null?publicPoint({longitude,latitude,source:'owner'}):null})),matching:{active:matching?.active||0,ready:matching?.ready||0},center:mapCities[entries[0]?.city]||mapCities['Павлодар'],limit:60,...await adminLiveMap(service.db)};
 }
 if(route==='users')return service.listUsers(true,{role:params.role,search:params.search,kind:params.kind,page:params.page||0,limit:params.limit,id:params.id,waiting:params.waiting==='1',noid:params.noid==='1'});
 if(route==='reviews'){
  const state=await securityState(service,'guest',true);
  // Q-877: a request sent again after a refusal carries the last refusal (its remark and time): the administrator checks that.
  // The AI administrator's checks travel with each request; requests it asks about come first, those waiting on the participant last.
  // The price of the place in the words of its kind (lib/place-words.ts ownerPrice): a car wash «от 3 000 ₸», a bath
  // «5 000 ₸ / час», a hall «8 000 ₸ за гостя», never the technical day price.
  const parse=(r:Row)=>{let checks=[],details:Row={};try{checks=JSON.parse(r.ai_checks||'[]');}catch{}try{details=JSON.parse(r.details||'{}');}catch{}
   const {details:_d,hourly_price,extra_guest_price,...rest}=r;
   return {...rest,ai_checks:checks,...(r.property_id?{property_type:details.type||'',price_line:ownerPrice({price:r.price,details,policy:{hourly_price,extra_guest_price}}).line}:{})};};
  const pendingReviews=(await service.all("SELECT r.*,u.name,u.synthetic,p.title,p.city,p.district,p.address,p.price,(SELECT d.details FROM property_details d WHERE d.property_id=p.id) details,(SELECT pp.hourly_price FROM property_policies pp WHERE pp.property_id=p.id) hourly_price,(SELECT pp.extra_guest_price FROM property_policies pp WHERE pp.property_id=p.id) extra_guest_price,COALESCE((SELECT json_array_length(d.photos) FROM property_details d WHERE d.property_id=p.id),0) photos,(SELECT json_extract(d.photos,'$[0]') FROM property_details d WHERE d.property_id=p.id) cover,(SELECT COUNT(*) FROM property_right_docs rd WHERE rd.property_id=r.property_id AND rd.checked_at IS NULL) rights_waiting,(SELECT o.notes FROM participant_reviews o WHERE o.user_id=r.user_id AND o.role=r.role AND COALESCE(o.property_id,'')=COALESCE(r.property_id,'') AND o.status='rejected' AND o.id<>r.id ORDER BY o.reviewed_at DESC LIMIT 1) last_refusal,(SELECT o.reviewed_at FROM participant_reviews o WHERE o.user_id=r.user_id AND o.role=r.role AND COALESCE(o.property_id,'')=COALESCE(r.property_id,'') AND o.status='rejected' AND o.id<>r.id ORDER BY o.reviewed_at DESC LIMIT 1) last_refused_at,(SELECT o.method FROM participant_reviews o WHERE o.user_id=r.user_id AND o.role=r.role AND COALESCE(o.property_id,'')=COALESCE(r.property_id,'') AND o.status='rejected' AND o.id<>r.id ORDER BY o.reviewed_at DESC LIMIT 1) last_refusal_method FROM participant_reviews r JOIN profiles u ON u.id=r.user_id LEFT JOIN properties p ON p.id=r.property_id WHERE r.status='pending' ORDER BY COALESCE(u.synthetic,0),CASE r.ai_verdict WHEN 'escalate' THEN 0 WHEN '' THEN 1 WHEN 'approve' THEN 1 ELSE 2 END,r.created_at LIMIT 300")).map(parse);
  const aiDecided=(await service.all("SELECT r.id,r.role,r.status,r.reviewed_at,r.valid_until,r.ai_checks,u.name,p.title,p.city FROM participant_reviews r JOIN profiles u ON u.id=r.user_id LEFT JOIN properties p ON p.id=r.property_id WHERE r.reviewer_id=? AND r.reviewed_at>? ORDER BY r.reviewed_at DESC LIMIT 30",AI_REVIEWER,Math.floor(Date.now()/1000)-7*86400)).map(parse);
  // Every decision of the week, by the AI or by a person (Q-622: «Решено» listed only the AI and the administrator could
  // not find what he had turned down). `resubmitted`: the participant has sent the same thing again since.
  const decided=(await service.all("SELECT r.id,r.user_id,r.role,r.property_id,r.status,r.reviewed_at,r.reviewer_id,r.notes,u.name,u.synthetic,p.title,p.city,EXISTS(SELECT 1 FROM participant_reviews n WHERE n.user_id=r.user_id AND n.role=r.role AND COALESCE(n.property_id,'')=COALESCE(r.property_id,'') AND n.created_at>r.reviewed_at) resubmitted FROM participant_reviews r JOIN profiles u ON u.id=r.user_id LEFT JOIN properties p ON p.id=r.property_id WHERE r.status IN ('approved','rejected') AND r.reviewer_id IS NOT NULL AND r.reviewed_at>? ORDER BY r.reviewed_at DESC LIMIT 60",Math.floor(Date.now()/1000)-7*86400)).map(r=>({...r,by:r.reviewer_id===AI_REVIEWER?'ai':r.reviewer_id===service.userId?'you':'admin'}));
  const policy=await service.one("SELECT ai_review,ai_decides,require_owner_review,require_cleaner_review,version FROM pilot_policy WHERE id='global'");
  // Q-622: the decisions on IDs of the week sit beside those on requests (the audit log keeps them: lib/identity-docs.ts,
  // lib/ai-decides.ts); a turned-down ID waits for the participant until a new photo or a later decision comes (Codex PR #410).
  const ids=(await service.all("SELECT a.id,a.actor_id,a.entity_id user_id,a.action,a.created_at,u.name,u.synthetic,(EXISTS(SELECT 1 FROM identity_docs d WHERE d.user_id=a.entity_id AND d.created_at>a.created_at) OR EXISTS(SELECT 1 FROM audit_events b WHERE b.entity_id=a.entity_id AND (b.created_at>a.created_at OR (b.created_at=a.created_at AND b.rowid>a.rowid)) AND (b.action IN ('identity.checked','identity.ai_confirmed') OR instr(b.action,'\"identity.rejected\"')>0))) resubmitted FROM audit_events a JOIN profiles u ON u.id=a.entity_id WHERE a.created_at>? AND (a.action IN ('identity.checked','identity.ai_confirmed') OR instr(a.action,'\"identity.rejected\"')>0) ORDER BY a.created_at DESC LIMIT 60",Math.floor(Date.now()/1000)-7*86400)).map(a=>{
   let reason='';if(String(a.action).startsWith('{'))try{reason=String(JSON.parse(a.action).reason||'');}catch{}
   return {id:'identity:'+a.id,identity:true,user_id:a.user_id,role:'identity',name:a.name,synthetic:a.synthetic,status:String(a.action).includes('rejected')?'rejected':'approved',reviewed_at:a.created_at,notes:reason,resubmitted:a.resubmitted,by:a.actor_id===AI_REVIEWER||a.action==='identity.ai_confirmed'?'ai':a.actor_id===service.userId?'you':'admin'};
  });
  const all=[...decided,...ids].sort((x:Row,y:Row)=>Number(y.reviewed_at)-Number(x.reviewed_at));
  await service.audit(service.userId,'admin.reviews_viewed').run();return {...state,pendingReviews,aiDecided,decided:all,policy};
 }
 if(route==='reports'){
  // Message text stays behind an audited «Открыть»; the list carries only who reported, why, and what the AI concluded.
  // Pages of 50 with the full count, and a search by report number (audit 11, point 7).
  const page=Math.max(0,Math.min(1000,Math.floor(Number(params.page)||0))),search=String(params.search||'').trim().slice(0,100),where=search?" AND r.id LIKE ? ESCAPE '\\'":'',args=search?['%'+search.replace(/[%_\\]/g,m=>'\\'+m)+'%']:[];
  const queue=await service.all("SELECT r.id,r.role,r.target_kind,r.reason,r.status,r.created_at,(SELECT e.reason FROM moderation_access_events e WHERE e.id='ai-check:'||r.id) ai_note,(SELECT version FROM moderated_content m WHERE m.kind=r.target_kind AND m.target_id=r.target_id AND m.room_id=r.room_id) version FROM content_reports r WHERE r.status<>'resolved'"+where+" ORDER BY r.created_at LIMIT 50 OFFSET "+page*50,...args);
  const queueTotal=Number((await service.one("SELECT COUNT(*) n FROM content_reports r WHERE r.status<>'resolved'"+where,...args))?.n||0);
  const hidden=await service.all("SELECT r.id,r.role,r.target_kind,r.reason,r.resolution,e.created_at,(SELECT version FROM moderated_content m WHERE m.kind=r.target_kind AND m.target_id=r.target_id AND m.room_id=r.room_id) version,(SELECT hidden FROM moderated_content m WHERE m.kind=r.target_kind AND m.target_id=r.target_id AND m.room_id=r.room_id) hidden FROM moderation_access_events e JOIN content_reports r ON r.id=e.report_id WHERE e.actor_id='ai-administrator' AND e.action='hide' AND e.created_at>? ORDER BY e.created_at DESC LIMIT 50",Math.floor(Date.now()/1000)-7*86400);
  await service.audit(service.userId,'admin.reports_viewed').run();return {queue,queueTotal,limit:50,total:queueTotal,hidden,objections:await objectionQueue(service.db)};
 }
 if(route==='identity')return {queue:await identityQueue(service.db)};
 if(route==='identity/docs')return listIdentityDocs(service,String(params.userId||''),true);
 if(route==='identity/photo')return readIdentityDoc(service,String(params.id||''),config,true);
 if(route==='rights')return listRightDocs(service,String(params.propertyId||''),true);
 if(route==='rights/photo')return readRightDoc(service,String(params.id||''),config,true);
 if(route==='restrictions')return restrictionsList(service,true);
 if(route==='classes')return adminClassList(service,params);
 if(route==='bypass/warnings')return bypassWarningsOf(service.db,String(params.userId||''));
 if(route==='bypass'){const items=await bypassWatch(service.db);await service.audit(service.userId,'admin.bypass_viewed').run();return {items};}
 if(route==='billing/owners')return billingOwners(service,params);
 if(route==='billing/plans')return plansAdminState(service.db);
 if(route==='billing'){const state={...await billingState(service),plans:await plansAdminState(service.db),charges:await cardChargesAdmin(service.db),testPayments:(await one(service.db,"SELECT test_payments FROM platform_billing WHERE id='global'"))?.test_payments===1};await service.audit(service.userId,'admin.billing_viewed').run();return state;}
 if(route==='finance'){const state=await companyFinance(service.db,params);await service.audit(service.userId,'admin.finance_viewed').run();return state;}
 if(route==='accounting'){const state=await accountingState(service.db);await service.audit(service.userId,'admin.accounting_viewed').run();return state;}
 if(route==='governance')return {...await governanceState(service,'guest',true),admissions:[],testMode:config.TEST_DATA_ONLY==='1',sms:smsReady(config as {SMS_GATEWAY_URL?:string;SMS_GATEWAY_TOKEN?:string})};
 if(route==='health')return {runtime:await buildRuntimeHealth(service.db,config),queue:await operationalHealth(service,'guest',true),integrations:integrationStatus(config),aiBudget:await aiBudgetState(service,config,true)};
 if(route==='properties'){
  const search=String(params.search||'').trim();if(search.length>100)throw new DomainError('Сократите запрос.');
  const page=number(params.page||0,'Страница',0,100000),size=number(params.limit||25,'Количество',1,200),pattern=search,owner=String(params.ownerId||'').slice(0,100);
  // The tabs of «Объекты» are counted by the server over the whole base (audit 2026-12-02: a tab used to filter only the
  // page of 25 that was open, so a place waiting for a check out of 900 was never found).
  const last="(SELECT r.status FROM participant_reviews r WHERE r.property_id=p.id AND r.role='owner' ORDER BY r.created_at DESC,r.rowid DESC LIMIT 1)";
  const located='EXISTS(SELECT 1 FROM property_locations l WHERE l.property_id=p.id)',held='EXISTS(SELECT 1 FROM account_restrictions ar WHERE ar.user_id=p.owner_id)';
  // A place the owner removed keeps its row with archived_at (lib/service.ts removeProperty): it was counted as «Скрыт
  // владельцем» before and the admin could not tell it was deleted (2026-12-23). Now it lives only in «Удалены».
  const live='p.archived_at IS NULL';
  const filters:Row={all:live,waiting:`${live} AND ${last}='pending'`,check:`${live} AND COALESCE(${last},'')<>'approved'`,nomap:`${live} AND NOT ${located}`,hidden:`${live} AND (p.published=0 OR ${held})`,deleted:'p.archived_at IS NOT NULL'};
  const filter=Object.hasOwn(filters,String(params.filter||''))?String(params.filter):'all';
  // «Тестовые» (board D-019, 2026-12-21): real places by default, the participants of «Оживление» behind a switch.
  const kind=['real','test'].includes(String(params.kind||''))?String(params.kind):'';
  // The address, the district and the owner's number find a place too (Q-516): a complaint names the street, not the title.
  const phone=phoneDigits(search);
  const v=caseVariants(pattern);
  const base="p.demo_owner IS NULL AND (?='' OR "+['p.title',"COALESCE(p.city,'')","COALESCE(o.name,'')","COALESCE(p.district,'')","COALESCE(p.address,'')","COALESCE(o.contact,'')"].map(anyCaseSql).join(' OR ')+" OR (?<>'' AND instr("+digitsSql('o.contact')+",?)>0))"+(owner?' AND p.owner_id=?':'')+(kind==='real'?' AND COALESCE(o.synthetic,0)=0':kind==='test'?' AND o.synthetic=1':''),args=[pattern,...v,...v,...v,...v,...v,...v,phone,phone,...(owner?[owner]:[])];
  const counts=await service.one(`SELECT ${Object.entries(filters).map(([k,sql])=>`SUM(CASE WHEN ${sql} THEN 1 ELSE 0 END) c_${k}`).join(',')} FROM properties p LEFT JOIN profiles o ON o.id=p.owner_id WHERE ${base}`,...args);
  const where=base+' AND '+filters[filter];
  const items=(await service.all(`SELECT p.id,p.owner_id,p.title,p.city,p.district,p.price,p.published,p.archived_at,o.name owner_name,COALESCE(o.synthetic,0) synthetic,(SELECT kind FROM account_restrictions ar WHERE ar.user_id=p.owner_id) restriction,(SELECT COUNT(*) FROM property_right_docs rd WHERE rd.property_id=p.id) right_docs,COALESCE(json_array_length(d.photos),0) photos,json_extract(d.photos,'$[0]') cover,d.details,(SELECT pp.hourly_price FROM property_policies pp WHERE pp.property_id=p.id) hourly_price,(SELECT pp.extra_guest_price FROM property_policies pp WHERE pp.property_id=p.id) extra_guest_price,${located} has_location,${last} review_status FROM properties p LEFT JOIN profiles o ON o.id=p.owner_id LEFT JOIN property_details d ON d.property_id=p.id WHERE ${where} ORDER BY CASE WHEN ${last}='pending' THEN 0 ELSE 1 END,p.created_at DESC,p.id LIMIT ? OFFSET ?`,...args,size,page*size)).map(priced);
  const c=counts||{},n=(k:string)=>Number(c['c_'+k])||0;
  await service.audit(service.userId,'admin.properties_viewed').run();return {items,total:n(filter),counts:Object.fromEntries(Object.keys(filters).map(k=>[k,n(k)])),filter,page,limit:size};
 }
 // One place for its own page: what the guest will see (photos, text, the price in the words of its kind) and, for a
 // hidden place, what still keeps it off the map, so the administrator decides with the place in front of them.
 if(route==='property'){
  const id=String(params.id||'').slice(0,100);
  const p=await service.one(`SELECT p.id,p.owner_id,p.title,p.city,p.district,p.address,p.description,p.price,p.published,p.archived_at,(SELECT synthetic FROM profiles WHERE id=p.owner_id) synthetic,d.details,d.photos photo_ids,(SELECT pp.hourly_price FROM property_policies pp WHERE pp.property_id=p.id) hourly_price,(SELECT pp.extra_guest_price FROM property_policies pp WHERE pp.property_id=p.id) extra_guest_price,(SELECT r.status||'|'||COALESCE(r.notes,'') FROM participant_reviews r WHERE r.property_id=p.id AND r.role='owner' ORDER BY r.created_at DESC,r.rowid DESC LIMIT 1) review FROM properties p LEFT JOIN property_details d ON d.property_id=p.id WHERE p.id=? AND p.demo_owner IS NULL`,id);
  if(!p)throw new DomainError('Жильё не найдено.',404);
  let photos:string[]=[];try{photos=JSON.parse(p.photo_ids||'[]').filter((x:unknown)=>typeof x==='string').slice(0,30);}catch{}
  const [status,...notes]=String(p.review||'').split('|');
  const {photo_ids:_p,review:_r,...rest}=priced(p);
  await service.audit(id,'admin.property_viewed').run();
  return {...rest,photos,review_status:status||null,review_notes:notes.join('|'),missing:p.published||p.archived_at?[]:await showMissing(service.db,id)};
 }
 if(route==='property/photo'){
  const id=String(params.propertyId||'').slice(0,100),photo=String(params.id||'').slice(0,100);
  const m=await service.one("SELECT m.data,m.object_key,m.width,m.height FROM media m JOIN property_details d ON d.property_id=? JOIN json_each(d.photos) f ON f.value=m.id WHERE m.id=? AND m.kind='property'",id,photo);
  if(!m)throw new DomainError('Фотография недоступна.',404);return service.mediaBody(m,config.BUCKET);
 }
 // Q-824: a signal opened: the booking or the cleaning with the owner, the guest and the cleaner to call.
 if(route==='signal')return adminSignalCase(service.db,service.userId,String(params.id||''));
 if(route==='waiting')return {waiting:await adminWaiting(service.db,service.userId),ages:await adminWaitingAges(service.db,service.userId),signals:await adminSignals(service.db,service.userId),testSignals:await adminSignals(service.db,service.userId,undefined,true)};
 // D-060: «Деньги» by period (this month, the last one, the year so far): what was charged, what reached the bank, the costs.
 // Q-788: the numbers of the day on the admin home open their lists: the day's requests, the open cleanings with nobody.
 // Q-806: each row carries its object, so a tap opens the object with its owner.
 if(route==='today/requests'||route==='today/jobs'){
  const at=Math.floor(Date.now()/1000),dayStart=Math.floor((at+5*3600)/86400)*86400-5*3600;
  if(route==='today/requests')return {items:await service.all("SELECT b.id,b.status,b.start,b.end,b.amount,b.created_at,b.property_id,p.title,p.city,g.name guest_name FROM bookings b JOIN profiles g ON g.id=b.guest_id LEFT JOIN properties p ON p.id=b.property_id WHERE g.synthetic=0 AND b.created_at>=? ORDER BY b.created_at DESC LIMIT 100",dayStart)};
  return {items:await service.all("SELECT j.id,j.start,j.end,j.fee,j.created_at,j.property_id,p.title,p.city,o.name owner_name,j.owner_id,(SELECT COUNT(*) FROM applications a WHERE a.job_id=j.id AND a.status='pending') responses FROM cleaning_jobs j JOIN profiles o ON o.id=j.owner_id LEFT JOIN properties p ON p.id=j.property_id WHERE o.synthetic=0 AND j.status='open' AND j.assigned_to IS NULL AND j.end>? ORDER BY j.start LIMIT 100",at)};
 }
 if(route==='money')return {money:await moneySummary(service.db,String(params.period||''))};
 if(route==='overview'){
  const [users,properties,bookings,jobs,reviews,issues,reports]=await Promise.all([
   service.one('SELECT SUM(synthetic=0) count,SUM(synthetic=1) test FROM profiles'),service.one("SELECT COUNT(*) count,SUM(p.published=1) published,SUM(p.published=0 AND p.archived_at IS NULL) drafts,SUM(p.archived_at IS NOT NULL) deleted,SUM(p.published=1 AND NOT EXISTS(SELECT 1 FROM property_locations l WHERE l.property_id=p.id)) unmapped,SUM(p.published=1 AND COALESCE((SELECT json_array_length(d.photos) FROM property_details d WHERE d.property_id=p.id),0)=0) without_photos FROM properties p WHERE p.demo_owner IS NULL AND NOT EXISTS(SELECT 1 FROM profiles o WHERE o.id=p.owner_id AND o.synthetic=1)"),service.one("SELECT COUNT(*) count FROM bookings WHERE status IN ('requested','confirmed')"),service.one("SELECT COUNT(*) count FROM cleaning_jobs WHERE status IN ('open','assigned','in_progress','submitted')"),service.one("SELECT COUNT(*) count FROM participant_reviews WHERE status='pending' AND (ai_verdict<>'fix' OR (SELECT ai_review FROM pilot_policy WHERE id='global')=0)"),service.one("SELECT COUNT(*) count FROM administrator_issues i WHERE i.status<>'resolved' AND (NOT EXISTS(SELECT 1 FROM operator_tickets t WHERE t.issue_id=i.id) OR EXISTS(SELECT 1 FROM operator_tickets t WHERE t.issue_id=i.id AND t.status<>'resolved' AND (t.priority='urgent' OR t.deadline<=unixepoch() OR t.assigned_to IS NOT NULL)))"),service.one("SELECT (SELECT COUNT(*) FROM content_reports WHERE status<>'resolved')+(SELECT COUNT(*) FROM reliability_objections WHERE status='open') count")
  ]);
  // D-047: the day in one frame on the admin home — new people, requests (and how many confirmed), cleanings with nobody,
  // real participants only (the test world is counted apart). The day is the Almaty day.
  const at=Math.floor(Date.now()/1000),dayStart=Math.floor((at+5*3600)/86400)*86400-5*3600;
  const today=await service.one(`SELECT (SELECT COUNT(*) FROM profiles WHERE synthetic=0 AND created_at>=?1) people,
   (SELECT COUNT(*) FROM bookings b JOIN profiles g ON g.id=b.guest_id WHERE g.synthetic=0 AND b.created_at>=?1) requests,
   (SELECT COUNT(*) FROM bookings b JOIN profiles g ON g.id=b.guest_id WHERE g.synthetic=0 AND b.created_at>=?1 AND b.status IN ('confirmed','completed')) confirmed,
   (SELECT COUNT(*) FROM cleaning_jobs j JOIN profiles o ON o.id=j.owner_id WHERE o.synthetic=0 AND j.status='open' AND j.assigned_to IS NULL AND j.end>?2) unassigned`,dayStart,at);
  return {launchFree:await launchFree(service.db),today:{people:Number(today?.people)||0,requests:Number(today?.requests)||0,confirmed:Number(today?.confirmed)||0,unassigned:Number(today?.unassigned)||0},counts:{users:users?.count||0,testUsers:users?.test||0,properties:properties?.count||0,published:properties?.published||0,drafts:properties?.drafts||0,unmapped:properties?.unmapped||0,withoutPhotos:properties?.without_photos||0,bookings:bookings?.count||0,jobs:jobs?.count||0,reviews:reviews?.count||0,issues:issues?.count||0,reports:reports?.count||0},runtime:await buildRuntimeHealth(service.db,config),money:await moneySummary(service.db)};
 }
 throw new DomainError('Раздел управления не найден.',404);
}
// The overview's money card: this month in fact, cash, and what is owed to the budget.
// It never blocks the overview: before the finance tables exist the card is simply absent.
// period (D-060): '' this month, 'prev' the month before, 'year' the year up to this month.
async function moneySummary(db:D1Database,period=''){
 try{
  const now=(await companyFinance(db,{basis:'fact'})).month,month=period==='prev'?shiftMonth(now,-1):now;
  const [fin,acc,forecast]=await Promise.all([month===now?companyFinance(db,{basis:'fact'}):companyFinance(db,{basis:'fact',month}),accountingState(db),companyFinance(db,{basis:'forecast',...(month===now?{}:{month})})]);
  // Before the start of the books the month falls back to this one: the period then has nothing in it.
  const none=fin.month!==month;
  const pl=none?{}:period==='year'?fin.ytd?.pl||{}:fin.current?.pl||{},fpl=none?{}:period==='year'?forecast.ytd?.pl||{}:forecast.current?.pl||{};
  // Codex (PR #413): what reached the bank is the period's inflow, not the cash left after costs; the rest of the charged
  // commission still waits for the card charges.
  const cf=none?{}:period==='year'?fin.ytd?.cf||{}:fin.current?.cf||{};
  const revenue=Number(pl.revenue)||0,net=Number(pl.net)||0,received=Number(cf.inflow)||0,pending=Math.max(0,(Number(pl.gross)||0)-received);
  // D-095: what the month's costs went to, largest first (Wealthsimple «Categories»), and whether the launch is free.
  const costs=none||period==='year'?[]:(fin.costs||[]).filter((c:Row)=>Number(c.inMonth)>0).map((c:Row)=>({name:String(c.name),kind:String(c.kind),amount:Math.round(Number(c.inMonth)),currency:String(c.currency),original:Number(c.amount),period:String(c.period)})).sort((a:Row,b:Row)=>b.amount-a.amount).slice(0,8);
  const free=await launchFree(db).catch(()=>null);
  return {month,period:period==='prev'||period==='year'?period:'',revenue,forecastRevenue:Number(fpl.revenue)||0,net,expenses:net-revenue,received,pending,cash:fin.balance.assets.cash,taxesDue:acc.totals.due,overdue:acc.totals.overdue,next:acc.totals.next?{name:acc.totals.next.name,due:acc.totals.next.due,left:acc.totals.next.left}:null,costs,launchFree:free?{on:free.on,until:free.until}:null};
 }catch{return null;}
}
// «Принять всё без замечаний» (thread «Разгрузить проверки администратора», 2026-12-11): one swipe for the list.
// clean: real requests whose every rule passed and that carry no document of the right (a document needs a look, so it
// stays). Only the request is approved: an attached ID is not confirmed by the list, it waits in «Удостоверения».
// test: every request of the test participants (lib/synthetic.ts) the AI did not send back to the participant, with their
// documents and IDs; they are a closed world, nobody real relies on them.
async function approveAll(service:RentalService,body:Row,config:Config){
 if(body.confirmed!==true)throw new DomainError('Подтвердите, что просмотрели список.');
 const scope=body.scope==='test'?'test':'clean',at=Math.floor(Date.now()/1000);
 const list=await service.all(scope==='test'
  ?"SELECT r.id,r.role,r.version,r.property_id,r.user_id FROM participant_reviews r JOIN profiles u ON u.id=r.user_id WHERE r.status='pending' AND u.synthetic=1 AND r.ai_verdict<>'fix' ORDER BY r.created_at LIMIT 200"
  :"SELECT r.id,r.role,r.version,r.property_id,r.user_id,r.reference FROM participant_reviews r JOIN profiles u ON u.id=r.user_id WHERE r.status='pending' AND u.synthetic=0 AND r.ai_verdict='approve' AND r.reference NOT LIKE ? AND NOT EXISTS(SELECT 1 FROM property_right_docs rd WHERE rd.property_id=r.property_id AND rd.checked_at IS NULL) ORDER BY r.created_at LIMIT 200",...(scope==='test'?[]:[RIGHTS_REVIEW+'%']));
 let done=0,failed=0;
 for(const r of list){
  // The verdict may be older than the listing (the owner can edit text, photos and price meanwhile): the rules run again.
  if(scope==='clean'){const checks=await reviewChecks(service.db,r);if(!checks||verdictOf(checks)!=='approve'){failed++;continue;}}
  try{await decideParticipantReview(service,{id:r.id,status:'approved',expectedVersion:r.version,method:scope==='test'?'Администратор: тестовые участники списком':'Администратор: списком, все правила ИИ пройдены',notes:scope==='test'?'Тестовый участник':'Все правила пройдены, одобрено списком',validUntil:r.role==='cleaner'?new Date((at+180*86400)*1000).toISOString():undefined},true);done++;
   if(scope==='test'&&r.property_id)await settleRightDocs(service.db,r.property_id,service.userId,config);}
  catch(e){if(!(e instanceof DomainError))throw e;failed++;}
 }
 let ids=0;
 if(scope==='test')for(const u of await service.all("SELECT DISTINCT d.user_id FROM identity_docs d JOIN profiles u ON u.id=d.user_id WHERE u.synthetic=1 AND d.checked_at IS NULL LIMIT 200")){await decideIdentity(service,{userId:u.user_id,action:'confirm',namesMatch:true},config);ids++;}
 await service.audit(service.userId,'admin.reviews_bulk_'+scope).run();
 return {done,failed,ids,message:(scope==='test'?'Тестовые: одобрено '+done+(ids?', удостоверений '+ids:''):'Одобрено списком: '+done)+(failed?'. Не одобрено '+failed+': сведения изменились, откройте их по одной.':'.')};
}
// A place is approved only after the administrator compared the name on the document of the right to let it with the
// owner's profile and with the Kaspi recipient guests pay (lib/payout.ts): a stranger's title does not let a home.
function namesChecked(body:Row){if(body.namesMatch!==true)throw new DomainError('Отметьте, что ФИО в удостоверении и документах совпадает с профилем и получателем Kaspi.');}
export async function writePlatformAdmin(service:RentalService,route:string,body:Row,config:Config){
 requirePlatformAdmin(service.userId,config);
 if(route==='signals/done')return adminSignalDone(service.db,service.userId,body);
 if(route==='admins/add')return addAdmin(service,body,config);
 if(route==='admins/remove')return removeAdmin(service,body,config);
 if(route==='invites/create')return createPartnerCode(service,body);
 if(route==='invites/active')return setPartnerCodeActive(service,body);
 // «Кто проверяет»: «Я сам» (ai_review=0), «ИИ помогает» (the AI sorts, a person approves) or «ИИ решает» (lib/ai-decides.ts).
 if(route==='reviews/ai'){
  const mode=typeof body.mode==='string'?body.mode:typeof body.enabled==='boolean'?(body.enabled?'help':'self'):'';
  if(!['self','help','decide'].includes(mode))throw new DomainError('Выберите, кто проверяет заявки.');
  const on=mode!=='self',decide=mode==='decide';
  await service.db.batch([service.query("UPDATE pilot_policy SET ai_review=?,ai_decides=?,version=version+1,updated_by=?,updated_at=unixepoch() WHERE id='global'",on?1:0,decide?1:0,service.userId),service.audit(service.userId,'admin.ai_review_'+mode),...(on?[service.query("UPDATE participant_reviews SET ai_checked_at=NULL WHERE status='pending' AND ai_verdict IN ('approve','fix')")]:[])]);
  // No photo looks here: the administrator does not wait for the model, the next sweep looks at the documents.
  if(on)await sweepReviews(service.db,config,0);
  return {message:decide?'Теперь ИИ-администратор сам одобряет заявки и проверяет документы. Спорное приходит вам.':on?'Теперь заявки проверяет ИИ-администратор, спорные приходят вам.':'Теперь все заявки решаете вы. ИИ только показывает свои проверки.'};
 }
 if(route==='reviews/approve-all')return approveAll(service,body,config);
 if(route==='properties/approve'){if(body.confirmed!==true)throw new DomainError('Подтвердите, что проверили жильё и владельца.');namesChecked(body);const r=await adminApproveProperty(service,body);await settleRightDocs(service.db,String(body.propertyId),service.userId,config);const owner=await one(service.db,'SELECT owner_id FROM properties WHERE id=?',String(body.propertyId));if(owner)await confirmSeenIdentity(service,owner.owner_id,body.identityOnly,config);return r;}
 if(route==='identity/decide')return decideIdentity(service,body,config);
 if(route==='identity/ai')return lookIdentity(service,body,config);
 if(route==='rights/ai')return lookRightDocs(service,body,config);
 if(route==='restrictions/decide')return restrictAccount(service,body,true);
 if(route==='classes/set')return adminSetClass(service,body);
 if(route==='classes/undo')return adminUndoClass(service,body);
 if(route==='bypass/warn')return warnBypass(service,body,true);
 if(route==='properties/unlist')return unlistPlace(service,body,true);
 if(route==='reviews/decide'){
  if(body.confirmed!==true)throw new DomainError('Подтвердите фактическую проверку сведений.');
  const review=await one(service.db,'SELECT role,property_id,reference FROM participant_reviews WHERE id=?',String(body.id||''));
  const approving=body.status==='approved'&&review&&['owner','cleaner'].includes(review.role),place=approving&&review.role==='owner'&&review.property_id;if(approving)namesChecked(body);
  const r=await decideParticipantReview(service,body,true);
  if(place)await settleRightDocs(service.db,review.property_id,service.userId,config);
  // A document of the right turned down (a review of the document alone, or the administrator said the document is the
  // reason): its photos go and the owner attaches another one; the reason reached the owner with the decision.
  if(body.status==='rejected'&&review?.property_id&&(String(review.reference||'').startsWith(RIGHTS_REVIEW)||body.rejectRights===true))await dropRightDocs(service.db,review.property_id,config);
  // Q-621: the ID is confirmed with the place only when its photos were opened in this card (identityOnly).
  if(approving){const who=await one(service.db,'SELECT user_id FROM participant_reviews WHERE id=?',String(body.id));if(who)await confirmSeenIdentity(service,who.user_id,body.identityOnly,config);}
  return r;
 }
 if(route==='governance/policy'){
  if(config.TEST_DATA_ONLY==='1'&&[body.requireOwnerReview,body.requireCleanerReview,body.requirePhone].some(v=>v===true))throw new DomainError('Правила рабочего сервиса настраиваются вне учебного стенда.',409);
  return savePilotPolicy(service,body,true,smsReady(config as {SMS_GATEWAY_URL?:string;SMS_GATEWAY_TOKEN?:string}));
 }
 if(route==='objections/answer')return answerObjection(service.db,service.userId,body);
 if(route==='reports/action'){
  if(!['inspect','moderate','review'].includes(body.action))throw new DomainError('Неизвестное действие с жалобой.');
  return safetyAction(service,'guest',body.action,body,true);
 }
 if(route==='governance/ticket')return updateOperatorTicket(service,'guest',body,true);
 if(route==='billing/settings')return saveBillingSettings(service,body);
 if(route==='billing/test-payments')return setTestPayments(service,body);
 if(route==='billing/plans')return savePlanSettings(service,body);
 if(route==='billing/balance')return recordBalanceEntry(service,body);
 if(route==='billing/payout')return markCleanerPayout(service,body);
 if(route==='billing/charges')return cardChargesAction(service.db,service.userId,body);
 if(route==='finance/settings')return saveFinanceSettings(service,body);
 if(route==='finance/cost')return saveCost(service,body);
 if(route==='finance/cost/toggle')return toggleCost(service,body);
 if(route==='finance/cost/delete')return deleteCost(service,body);
 if(route==='finance/cash')return addCashEntry(service,body);
 if(route==='finance/cost-payment')return addCostPayment(service,body);
 if(route==='finance/cost-payment/delete')return deleteCostPayment(service,body);
 if(route==='finance/cash/delete')return deleteCashEntry(service,body);
 if(route==='accounting/pay')return payTaxes(service,body);
 if(route==='accounting/export'){const r=await accountingExport(service.db,body);await service.audit('company-finance','finance.exported').run();return r;}
 if(route==='accounting/reconcile')return reconcileStatement(service.db,body);
 if(route==='accounting/payment/delete')return deleteTaxPayment(service,body);
 if(route==='background/retry')return retryBackgroundJob(service,body,true);
 throw new DomainError('Операция управления не найдена.',404);
}
