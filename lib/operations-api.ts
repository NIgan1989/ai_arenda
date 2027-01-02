import {guessStayClass,setStayClass} from './stay-class-db';
import {safetyState,safetyAction} from './account-safety';
import {matchingAction} from './smart-matching';
import {aiDataPermission,saveAIDataPermission} from './ai-data-permission';
import {buildBeamRoute,buildJourneyRoute} from './journey-routing';
import {mapSearch,saveMapPoint,journeyAction,geocodeFlat,placeFlatByAddress,flatSpot,findPlace} from './map-workspace';
import {administratorConversation} from './administrator-conversation';
import {DomainError,required,type Role} from './domain';
import {RentalService} from './service';
import {savePayout} from './payout';
import {financeState,recordFinance,createPaymentIntent,acceptPaymentEvent,testPayment} from './finance';
import {dispatchState,saveOperationRules,saveWorkerDispatch,decideOffer,declineAssignment,coordinateDispatch} from './dispatch';
import {regularState,pinRegular,unpinRegular,findRegular} from './regular-cleaner';
import {saveHomeRepeat} from './home-repeat';
import {saveEvidence,saveDamagePhoto,listEvidence,readEvidence,removeEvidence} from './evidence';
import {calendarSources,saveCalendarSource,refreshCalendar,commitCalendarImport,previewCalendarImport,createCalendarExport,exportCalendar,flatCalendars,connectCalendar} from './external-calendar';
import {importState,previewPropertyImport,commitPropertyImport} from './property-import';
import {governanceState,savePilotPolicy,updateOperatorTicket,requestCleanerAdmission} from './pilot-governance';
import {deliveryState,createTelegramLink,telegramStatus,setDeliveryChannel,acceptTelegramLink,integrationStatus,acceptDeliveryReceipt} from './delivery';
import {smsReady} from './sms';
import {securityState,requestPhoneCode,verifyPhoneCode,requestParticipantReview,decideParticipantReview,savePropertyAccess,revealPropertyAccess} from './participant-security';
import {operationalHealth,retryBackgroundJob} from './background';
import {listCommands,decideAdministratorCommand} from './administrator-commands';
import {epoch,q,one,rows,validSignature,type Row,type OperationConfig} from './operation-core';
import {aiBudgetState,saveAIBudget} from './ai-budget';
import {boundedRequestText} from './request-body';
import {saveStayReview} from './stay-reviews';
import {setFavorite} from './favorites';
import {staffState,assignStaff,removeStaff,markBusy,freeBusy,staffToday,staffMark} from './staff';
import {postsOf,bayMark,bayPaid,bayWaiting,bayNoShow,requestTimes,answerRequest} from './bays';
import {closeDay,openDay} from './closed-days';
import {addHall,renameVenue,venueOf} from './venue';
import {setRoomCount,setFreeToday} from './room-units';
import {understandSearch} from './search-understand';
import {understandListing} from './listing-understand';
import {similarRange} from './price-advice';
import {saveStayPhoto,listStayPhotos,readStayPhoto,saveHandover} from './stay-handover';
import {serviceBillingState,serviceBillingAction} from './service-dues';
import {saveReceipt,listReceipts,readReceipt} from './payment-receipts';
import {rulesState,saveRule,type RuleRole} from './decision-rules';
import {inviteState,redeemInvite} from './invites';
import {guaranteeState,switchStay} from './checkin-guarantee';
import {planState,startOwnerPlan,startCleanerPlan,stopPlan,saveCleanerRules,awayToday,backToday,planRequired,setTier} from './autopilot-plans';
import {saveIdentityDoc,removeIdentityDoc,listIdentityDocs,readIdentityDoc} from './identity-docs';
import {saveRightDoc,removeRightDoc,listRightDocs,readRightDoc} from './property-rights';
import {restrictAccount,restrictionsList,unlistPlace} from './account-restrictions';
import {startCall,incomingCall,callState,answerCall,endCall,publishCall,subscribeCall,renegotiateCall} from './chat-calls';
import {discussionCandidates,openDiscussion,readDiscussion,sendDiscussionMessage,discussionInbox,discussionPhoto,discussionAudio,discussionTyping,discussionAvatar,arrangeDiscussion} from './process-discussions';

const active=(role:Role,allowed:Role[])=>{if(!allowed.includes(role))throw new DomainError('Операция недоступна в текущей роли.',403);};
export async function readOperations(service:RentalService,role:Role,path:string[],config:OperationConfig={},platformAdmin=false){
 await service.authorizeWorkspace(role,'operations');
 const route=path.join('/');
 if(route==='discussion/blocks')return {userId:service.userId,blocks:await rows(service.db,'SELECT room_id FROM discussion_blocks WHERE blocker_id=? AND blocker_role=?',service.userId,role)};
 if(route==='ai-data-permission')return {permission:await aiDataPermission(service)};
 if(route==='safety')return safetyState(service,role,platformAdmin);
 if(route==='administrator/conversation')return administratorConversation(service,role);
 if(route==='discussion/inbox')return discussionInbox(service,role);
 if(route==='discussion/candidates')return discussionCandidates(service,role);
 if(route==='commands')return {commands:await listCommands(service,role)};
 if(route==='import/state'){active(role,['owner']);return importState(service);}
 if(route==='autopilot/state')return planState(service,planRequired(role));
 if(route==='invite/state'){active(role,['owner']);return inviteState(service);}
 // «Гарантия заселения»: the guest's card after «Не получается заселиться» (lib/checkin-guarantee.ts).
 if(path[0]==='guarantee'&&path.length===2){active(role,['guest']);return guaranteeState(service,path[1]);}
 if(route==='service-billing/state'){active(role,['owner','cleaner']);return serviceBillingState(service,config);}
 if(route==='decision-rules/state')return rulesState(service.db,service.userId,role as RuleRole);
 if(path[0]==='receipts'&&path[1]&&path[2])return path[1]==='photo'?readReceipt(service,path[2],config,platformAdmin):listReceipts(service,path[1],path[2],platformAdmin);
 if(route==='identity')return listIdentityDocs(service,service.userId);
 if(path[0]==='identity'&&path[1]&&path[2]==='photo')return readIdentityDoc(service,path[1],config);
 if(path[0]==='rights'&&path[1])return path[2]==='photo'?readRightDoc(service,path[1],config,platformAdmin):listRightDocs(service,path[1],platformAdmin);
 if(route==='restrictions')return restrictionsList(service,platformAdmin);
 if(path[0]==='stay-photos'&&path[1]){active(role,['guest','owner']);return path[2]==='photo'?readStayPhoto(service,path[1],config):listStayPhotos(service,path[1]);}
 if(path[0]==='evidence'&&path[1])return path[2]==='photo'?readEvidence(service,role,path[1],config):{photos:await listEvidence(service,role,path[1])};
 if(route!=='state')throw new DomainError('Раздел не найден.',404);
 const [finance,dispatch,delivery,security,health,commands]=await Promise.all([financeState(service,role),dispatchState(service,role),deliveryState(service,role,config),securityState(service,role,platformAdmin),operationalHealth(service,role,platformAdmin),listCommands(service,role)]);
 const properties=role==='owner'?await rows(service.db,'SELECT p.id,p.title,COALESCE(r.version,0) rules_version,COALESCE(r.auto_offers,0) auto_offers,COALESCE(r.auto_replace,0) auto_replace,COALESCE(r.require_photos,0) require_photos,COALESCE(r.offer_minutes,10) offer_minutes,COALESCE(a.version,0) access_version FROM properties p LEFT JOIN operation_rules r ON r.property_id=p.id LEFT JOIN property_access a ON a.property_id=p.id WHERE p.owner_id=? AND p.archived_at IS NULL ORDER BY p.created_at DESC',service.userId):[];
 const sources=role==='owner'?await calendarSources(service):[];
 return {finance,dispatch,delivery,security,health:{...health,cloudBackupConfigured:!!(config.BUCKET&&config.ACCESS_ENCRYPTION_KEY)},commands,properties,sources,aiBudget:await aiBudgetState(service,config,platformAdmin),governance:{...await governanceState(service,role,platformAdmin),testMode:config.TEST_DATA_ONLY==='1'},imports:role==='owner'?await importState(service):null,configured:integrationStatus(config),photoStorage:config.BUCKET?'object-storage':'local-database',providers:{kaspi:'not_connected',halyk:'not_connected',note:'Прямой банковский адаптер подключается после договора и получения документированного API. Общий шлюз работает по проверяемому контракту.'}};
}
export async function writeOperations(service:RentalService,role:Role,path:string[],body:Row,config:OperationConfig={},platformAdmin=false){
 await service.authorizeWorkspace(role,'operations');const route=path.join('/');
 if(path[0]==='matching')return matchingAction(service,role,path[1],body);
 if(route==='ai-data-permission')return saveAIDataPermission(service,body);
 if(path[0]==='safety')return safetyAction(service,role,path[1],body,platformAdmin);
 if(route==='administrator/history')return administratorConversation(service,role,body.before);
 if(route==='map/route')return buildJourneyRoute(service,role,body,config);
 if(route==='map/beam')return buildBeamRoute(service,role,body,config);
 if(route==='map/search')return mapSearch(service,role,body,config);
 if(route==='map/location')return saveMapPoint(service,role,body);
 if(route==='map/geocode')return geocodeFlat(service,role,body,fetch,config);
 if(route==='map/spot')return flatSpot(service,role,body,fetch,config);
 if(route==='map/place')return placeFlatByAddress(service,role,body,fetch,config);
 if(path[0]==='map'&&path[1]==='journey')return journeyAction(service,role,path[2],body);
 if(route==='discussion/open')return openDiscussion(service,role,body);
 if(route==='call/start')return startCall(service,role,body,config);
 if(route==='call/incoming')return incomingCall(service);
 if(route==='call/state')return callState(service,role,body);
 if(route==='call/answer')return answerCall(service,role,body);
 if(route==='call/end')return endCall(service,role,body);
 if(route==='call/publish')return publishCall(service,role,body,config);
 if(route==='call/subscribe')return subscribeCall(service,role,body,config);
 if(route==='call/renegotiate')return renegotiateCall(service,role,body,config);
 if(route==='discussion/read')return readDiscussion(service,role,body,config);
 if(route==='discussion/avatar')return discussionAvatar(service,role,body);
 if(route==='discussion/photo')return discussionPhoto(service,role,body);
 if(route==='discussion/audio')return discussionAudio(service,role,body);
 if(route==='discussion/typing')return discussionTyping(service,role,body);
 if(route==='discussion/arrange')return arrangeDiscussion(service,role,body);
 if(route==='discussion/send')return sendDiscussionMessage(service,role,body,config);
 if(route==='ai-budget')return saveAIBudget(service,body);
 if(route==='commands')return decideAdministratorCommand(service,role,body);
 if(route==='import/preview'){active(role,['owner']);return previewPropertyImport(service,body);}
 if(route==='import/commit'){active(role,['owner']);return commitPropertyImport(service,body);}
 if(route==='governance/policy'){if(platformAdmin&&config.TEST_DATA_ONLY==='1'&&[body.requireOwnerReview,body.requireCleanerReview,body.requirePhone].some(v=>v===true))throw new DomainError('На учебном стенде обязательные проверки отключены, чтобы проходить тестовые процессы. Рабочие проверки настраиваются отдельно.',409);return savePilotPolicy(service,body,platformAdmin,smsReady(config));}
 if(route==='governance/ticket')return updateOperatorTicket(service,role,body,platformAdmin);
 if(route==='delivery/telegram')return createTelegramLink(service,role,config);
 if(route==='delivery/status')return telegramStatus(service,role,config);
 if(route==='delivery/channel')return setDeliveryChannel(service,role,body,config);
 if(route==='review'){active(role,['guest']);return saveStayReview(service,body);}
 if(route==='home-repeat'){active(role,['owner']);return saveHomeRepeat(service,body);}
 if(route==='receipt'){active(role,['guest','owner']);return saveReceipt(service,role,body,config);}
 if(route==='service-billing'){active(role,['owner','cleaner']);return serviceBillingAction(service,body,config);}
 if(route==='stay-photo'){active(role,['guest','owner']);return saveStayPhoto(service,role,body,config);}
 if(route==='listing/understand'){active(role,['owner']);return understandListing(service,body,config);}
 if(route==='listing/price-hint'){active(role,['owner']);return similarRange(service,body);}
 // Классы жилья (lib/stay-class.ts): the AI's guess while the owner adds a place, and the owner's choice.
 if(route==='listing/class-guess'){active(role,['owner']);return guessStayClass(service,body,config);}
 if(route==='listing/class'){active(role,['owner']);return setStayClass(service,body);}
 if(route==='search/understand'){active(role,['guest']);return understandSearch(service,body,config);}
 if(route==='search/place'){active(role,['guest']);return findPlace(service,body,fetch,config);}
 if(route==='favorite'){active(role,['guest']);return setFavorite(service,body);}
 // «Сотрудник» и «Занято» (lib/staff.ts). The owner names the person; the marks are open to the owner and to that person in any role.
 if(route==='staff/state'){active(role,['owner']);return staffState(service,required(body.propertyId,'Объект',100));}
 if(route==='staff/assign'){active(role,['owner']);return assignStaff(service,body);}
 if(route==='staff/remove'){active(role,['owner']);return removeStaff(service,body);}
 if(route==='staff/today')return staffToday(service);
 if(route==='staff/mark')return staffMark(service,body);
 if(route==='staff/busy')return markBusy(service,body);
 if(route==='staff/free')return freeBusy(service,body);
 // «Посты» of a car place (lib/bays.ts): the boxes, the cars waiting, «Не приехал».
 if(route==='staff/posts')return postsOf(service,body);
 if(route==='staff/bay')return bayMark(service,body);
 if(route==='staff/waiting')return bayWaiting(service,body);
 if(route==='staff/no-show')return bayNoShow(service,body);
 if(route==='staff/bay-paid')return bayPaid(service,body);
 if(route==='staff/request-times')return requestTimes(service,body);
 if(route==='staff/request')return answerRequest(service,body);
 // «Закрыть день» in the owner's calendar (lib/closed-days.ts).
 if(route==='calendar/close-day'){active(role,['owner']);return closeDay(service,body);}
 if(route==='calendar/open-day'){active(role,['owner']);return openDay(service,body);}
 // «Заведение с залами» (lib/venue.ts).
 if(route==='venue/state'){active(role,['owner']);const id=required(body.propertyId,'Объект',100);if(!await service.one('SELECT id FROM properties WHERE id=? AND owner_id=?',id,service.userId))throw new DomainError('Объект недоступен.',404);return {venue:await venueOf(service.db,id)};}
 if(route==='venue/hall'){active(role,['owner']);return addHall(service,body);}
 if(route==='venue/rename'){active(role,['owner']);return renameVenue(service,body);}
 // «Номера одного типа» (lib/room-units.ts): how many such rooms, and how many are free today in the hotel's own system.
 if(route==='rooms/count'){active(role,['owner']);return setRoomCount(service,body);}
 if(route==='rooms/free'){active(role,['owner']);return setFreeToday(service,body);}
 if(route==='handover'){active(role,['owner']);return saveHandover(service,body);}
 if(route==='payout'){active(role,['owner','cleaner']);return savePayout(service,body,role==='cleaner'?'cleaner':'owner');}
 if(route==='finance'){active(role,['owner']);return recordFinance(service,body);}
 if(route==='payment-intent'){active(role,['guest']);return createPaymentIntent(service,body,config);}
 if(route==='payment-test'){active(role,['guest']);return testPayment(service,body,config,id=>new RentalService(service.db,id));}
 if(route==='dispatch/preferences'){active(role,['cleaner']);return saveWorkerDispatch(service,body);}
 if(route==='autopilot/start')return planRequired(role)==='owner'?startOwnerPlan(service,body):startCleanerPlan(service,body);
 if(route==='autopilot/stop')return stopPlan(service,planRequired(role));
 if(route==='invite/redeem'){active(role,['owner']);return redeemInvite(service,body);}
 if(route==='guarantee/switch'){active(role,['guest']);return switchStay(service,body);}
 if(route==='autopilot/tier')return setTier(service,planRequired(role),body);
 if(route==='decision-rules')return saveRule(service.db,service.userId,role as RuleRole,body);
 if(route==='autopilot/rules'){active(role,['cleaner']);await saveCleanerRules(service,body);return {message:'Правила сохранены.',state:await planState(service,'cleaner')};}
 if(route==='autopilot/away'){active(role,['cleaner']);return awayToday(service);}
 if(route==='autopilot/back'){active(role,['cleaner']);return backToday(service);}
 if(route==='dispatch/offer'){active(role,['cleaner']);const r=await decideOffer(service,body);if(body.action!=='accept'||(r as Row).assigned)return r;
  // A «yes» to an offer is a response too (Q-383): the profile goes to the platform check by itself, as after «Откликнуться»,
  // or the owner sees «Анкета ещё не отправлена» with no way to assign and the cleaner waits for nothing.
  const admission=await requestCleanerAdmission(service,config,String((await one(service.db,'SELECT job_id FROM cleaning_offers WHERE id=? AND worker_id=?',String(body.id),service.userId))?.job_id||''));
  return {...r,admission,...(admission==='pending'?{message:'Вы согласились. Анкету проверит администратор платформы, после этого владелец сможет вас назначить.'}:admission==='rejected'?{message:'Вы согласились, но анкета не прошла проверку платформы. Владелец не сможет назначить вас, пока проверка не пройдена.'}:{})};}
 if(route==='dispatch/decline'){active(role,['cleaner']);return declineAssignment(service,body);}
 if(route==='rules'){active(role,['owner']);return saveOperationRules(service,body);}
 if(route==='regular/state'){active(role,['owner']);return regularState(service,required(body.propertyId,'Жильё',100));}
 if(route==='regular/find'){active(role,['owner']);return findRegular(service,body);}
 if(route==='regular/pin'){active(role,['owner']);const r=await pinRegular(service,body);/* Q-1017: open cleanings go to the new regular cleaner at once. */try{await coordinateDispatch(service);}catch(e){if(!(e instanceof DomainError))throw e;}return r;}
 if(route==='regular/unpin'){active(role,['owner','cleaner']);return unpinRegular(service,role,body);}
 if(route==='evidence/remove'){active(role,['cleaner']);return removeEvidence(service,body,config);}
 if(route==='evidence'){active(role,['cleaner','owner']);return role==='owner'?saveDamagePhoto(service,body,config):saveEvidence(service,body,config);}
 if(route==='calendar/source'){active(role,['owner']);if(body.ics)throw new DomainError('Создайте источник, затем проверьте файл в предпросмотре.');return saveCalendarSource(service,body,config);}
 if(route==='calendar/flat'){active(role,['owner']);return flatCalendars(service,body);}
 if(route==='calendar/connect'){active(role,['owner']);return connectCalendar(service,body,config);}
 if(route==='calendar/preview'){active(role,['owner']);return previewCalendarImport(service,body);}
 if(route==='calendar/import'){active(role,['owner']);return commitCalendarImport(service,body);}
 if(route==='calendar/refresh'){active(role,['owner']);const source=await one(service.db,'SELECT id FROM calendar_sources WHERE id=? AND owner_id=? AND enabled=1',required(body.sourceId,'Источник',100),service.userId);if(!source)throw new DomainError('Источник недоступен.',403);return refreshCalendar(service.db,source.id,config);}
 if(route==='calendar/export'){active(role,['owner']);return createCalendarExport(service,body,config);}
 if(route==='calendar/revoke'){active(role,['owner']);const propertyId=required(body.propertyId,'Жильё',100);await q(service.db,'UPDATE calendar_exports SET revoked_at=? WHERE property_id=? AND owner_id=? AND revoked_at IS NULL',epoch(),propertyId,service.userId).run();return {message:'Ранее выданные ссылки на календарь отозваны.'};}
 if(route==='phone/request')return requestPhoneCode(service,config);
 if(route==='phone/verify')return verifyPhoneCode(service,body);
 if(route==='reviews/request')return requestParticipantReview(service,role,body,config);
 if(route==='identity/save')return saveIdentityDoc(service,body,config);
 if(route==='identity/remove')return removeIdentityDoc(service,body,config);
 if(route==='rights/save')return saveRightDoc(service,role,body,{...config});
 if(route==='rights/remove')return removeRightDoc(service,role,body,config);
 if(route==='restrictions/decide')return restrictAccount(service,body,platformAdmin);
 if(route==='restrictions/unlist')return unlistPlace(service,body,platformAdmin);
 if(route==='reviews/decide')return decideParticipantReview(service,body,platformAdmin);
 if(route==='access/save'){active(role,['owner']);return savePropertyAccess(service,body,config);}
 if(route==='access/open')return revealPropertyAccess(service,role,body,config);
 if(route==='background/retry'){active(role,['owner']);return retryBackgroundJob(service,body,platformAdmin);}
 throw new DomainError('Операция не найдена.',404);
}
export async function publicOperationsRequest(db:D1Database,request:Request,path:string[],config:OperationConfig){
 if(request.method==='GET'&&path.length===3&&path[0]==='calendar'&&path[1]==='feed'){
  if(!/^[a-f0-9]{48}(?:\.ics)?$/.test(path[2]))throw new DomainError('Календарь недоступен.',404);
  return new Response(await exportCalendar(db,path[2].replace(/\.ics$/,'')),{headers:{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(path.length!==2||path[0]!=='hooks')return null;
 if(request.method!=='POST')throw new DomainError('Используйте POST.',405);
 const raw=await boundedRequestText(request,64000);
 if(path[1]==='telegram'){let body:Row;try{body=JSON.parse(raw);}catch{throw new DomainError('Неверный формат события.');}return Response.json(await acceptTelegramLink(db,body,request.headers.get('X-Telegram-Bot-Api-Secret-Token'),config,id=>new RentalService(db,id)));}
 if(path[1]==='payment'){
  if(!await validSignature(config.PAYMENT_WEBHOOK_SECRET,raw,request.headers.get('X-Event-Timestamp'),request.headers.get('X-Event-Signature')))throw new DomainError('Подпись события не подтверждена.',403);
  return Response.json(await acceptPaymentEvent(db,raw,id=>new RentalService(db,id)));
 }
 if(path[1]==='delivery'){
  if(!await validSignature(config.DELIVERY_WEBHOOK_SECRET,raw,request.headers.get('X-Event-Timestamp'),request.headers.get('X-Event-Signature')))throw new DomainError('Подпись доставки не подтверждена.',403);
  return Response.json(await acceptDeliveryReceipt(db,raw));
 }
 throw new DomainError('Обработчик не найден.',404);
}
