import {DomainError,number,roles} from './domain';
export const defaultAccountSettings={payment_provider:'undecided',payment_notifications:1,version:0};
// Server configuration only. A declared owner role or a request body cannot grant this right.
export function isPlatformAdmin(userId:string,configuredIds:unknown){return typeof configuredIds==='string'&&configuredIds.split(',').map(v=>v.trim()).filter(Boolean).includes(userId);}
export function accountSettingsInput(body:Record<string,any>){
 if(!['undecided','kaspi','halyk'].includes(body.paymentProvider)||typeof body.paymentNotifications!=='boolean')throw new DomainError('Проверьте настройки оплаты.');
 return {provider:body.paymentProvider,notifications:body.paymentNotifications?1:0,version:number(body.expectedVersion,'Версия настроек аккаунта',0,1000000)};
}
export function userSearchInput(body:Record<string,any>){
 const role=String(body.role||''),search=String(body.search||'').trim(),kind=String(body.kind||'');if(role&&!roles.includes(role as any)||search.length>100||!['','real','test'].includes(kind))throw new DomainError('Проверьте фильтры пользователей.');
 // D1 refuses a LIKE pattern over 50 bytes (about 24 Cyrillic letters), so the search is a plain instr() and needs no
 // escaping (queue Q-251).
 // kind: '' everyone, 'real' people only, 'test' the synthetic participants of lib/synthetic.ts (2026-12-14).
 return {role,search,kind:kind as ''|'real'|'test',page:number(body.page??0,'Страница',0,100000),
  // D-078: «Показать ещё 25» asks for a longer first page instead of turning pages (25…200).
  limit:number(body.limit??25,'Количество',1,200)};
}
