import {DomainError} from './domain';
import {epoch,q,rows,type Row} from './operation-core';

// «Автопилот: решения и сроки». Every question the AI administrator waits on a person for, with two settings the person
// chooses: whether the AI decides by itself when nobody answers, and how long it waits. The defaults are what the
// service did before the settings existed, so nothing changes for a person who never opens them.
export type RuleRole='guest'|'owner'|'cleaner';
export type RuleKey='request'|'assign'|'accept'|'accept_fast'|'accept_day'|'unpaid'|'no_show'|'overdue_job'|'checkout'|'guest_left'|'pay_remind';
// `onLabel`/`offLabel`: what the row says on the right instead of the time (a rule whose time is not chosen on the screen).
type Rule={key:RuleKey;role:RuleRole;title:string;auto?:string;off?:string;note:string;time:string;options:number[];minutes:number;on:boolean;onLabel?:string;offLabel?:string;hidden?:boolean};

export const DECISION_RULES:Rule[]=[
 {key:'request',role:'owner',title:'Заявка гостя',note:'Без ответа заявка истекает, а гостю ИИ предлагает похожее свободное жильё. В режиме «ИИ» заявки подтверждаются сразу.',time:'Время на решение',options:[10,15,30,60],minutes:15,on:true},
 {key:'assign',off:'Выключено: ИИ только предложит исполнителя, назначаете вы.',role:'owner',title:'Выбор исполнителя',auto:'ИИ назначает первого откликнувшегося',note:'Работает для жилья в режиме «ИИ». Если до уборки меньше часа, ИИ назначает сразу.',time:'Время на ваш выбор',options:[15,30,60],minutes:15,on:true},
 {key:'accept',off:'Выключено: принимаете вы. Отчёт без замечаний, который ждёт сутки, ИИ примет сам. Отчёт с замечаниями получит администратор сервиса.',role:'owner',title:'Приёмка уборки',auto:'ИИ принимает уборку по фотоотчёту',note:'Только при включённом автопилоте. Отчёт с замечаниями решаете вы. Отчёт без замечаний, который ждёт сутки, ИИ принимает в любом режиме.',time:'Время на проверку',options:[30,60,120],minutes:60,on:true},
 // Asked by the audit of 2026-11-22: accepting at once before a near arrival is a separate permission, off unless the
 // owner turns it on. The check sees the photos, their time and the marks of problems, not how well the place is cleaned.
 {key:'accept_fast',off:'Выключено: перед близким заездом ИИ сразу пишет вам, а принимаете уборку вы.',role:'owner',title:'Быстрая приёмка перед заездом',auto:'ИИ принимает отчёт без замечаний сразу',note:'Работает для жилья в режиме «ИИ», если включена «Приёмка уборки», и только перед подтверждённой бронью; о заявке ИИ просто напишет вам. ИИ проверяет, что есть фото «до» и «после», что они загружены во время уборки и что нет отметок о проблемах. Насколько чисто, ИИ по фото не оценивает.',time:'Если до заезда меньше',options:[60,120],minutes:120,on:false},
 // The day rule of lib/owner-silence.ts has no switch: since 2026-12-02 it is said under «Приёмка уборки», not as a row.
 {key:'accept_day',hidden:true,role:'owner',title:'Отчёт ждёт сутки',note:'В любом режиме, даже «Я сам»: отчёт без замечаний, который сутки ждал вашего ответа, ИИ принимает, чтобы исполнитель не ждал. Отчёт с замечаниями передаётся администратору сервиса.',time:'ИИ примет через',options:[1440],minutes:1440,on:true},
 {key:'unpaid',off:'Выключено: ИИ сообщит, что срок прошёл, решаете вы.',role:'owner',title:'Нет предоплаты',auto:'ИИ снимает бронь без предоплаты',note:'Срок предоплаты: время заезда, но не позже суток после брони. Бронь с частичной оплатой или с «Я оплатил» ИИ не снимает.',time:'Ждать после срока',options:[30,60,120],minutes:30,on:true},
 {key:'no_show',off:'Выключено: ИИ спросит гостя и сообщит вам, неявку отмечаете вы.',role:'owner',title:'Гость не приехал',auto:'ИИ снимает неоплаченную бронь',note:'Только при включённом автопилоте. Оплаченную бронь ИИ не снимает: спросит гостя, а неявку отмечаете вы. Почасовая бронь: не дольше 30 мин.',time:'Ждать после времени заезда',options:[60,120,240],minutes:120,on:true},
 {key:'overdue_job',off:'Выключено: ИИ напомнит исполнителю и сообщит вам, а замену ищете вы.',role:'owner',title:'Исполнитель не начал уборку',auto:'ИИ возвращает уборку в поиск',note:'Если жильё свободно и исполнитель не ответил на напоминание.',time:'Ждать после срока',options:[15,30,60],minutes:30,on:true},
 // «Выезд гостя» (2026-11-28): only the guest's own «Я выехал» can free the home without the owner; the performer's word
 // never does. On: the autopilot confirms at once, and without the autopilot the AI confirms after the owner's silence.
 {key:'guest_left',off:'Выключено: выезд подтверждаете только вы, исполнитель ждёт вашего сигнала.',role:'owner',title:'Выезд гостя',auto:'Выезд подтверждается сразу, когда гость отметит «Я выехал»',note:'Вам приходит сообщение, и вы отмечаете, как гость оставил жильё. Если гость отметил выезд, а закрыть бронь сразу не вышло, ИИ подтвердит его через это время. Слово исполнителя выездом не считается: он только сообщает, что на месте или что гость ещё здесь.',time:'Без автопилота ждать',options:[15,30,60],minutes:30,on:true,onLabel:'по слову гостя',offLabel:'только вы'},
 {key:'checkout',off:'Выключено: администратор сервиса не подключается, решаете вы.',role:'owner',title:'Гость не выехал',auto:'ИИ передаёт задержку администратору сервиса',note:'Через 30 минут после выезда ИИ в любом случае сообщит вам и исполнителю.',time:'Передать через',options:[60,120,240],minutes:120,on:true},
 {key:'pay_remind',off:'Выключено: ИИ не напоминает об оплате заранее.',role:'guest',title:'Оплата брони',auto:'Напоминать об оплате заранее',note:'Неоплаченная бронь снимается после срока оплаты, ИИ предупредит вас.',time:'Напомнить за',options:[60,180,720],minutes:180,on:true}
];
const byKey=new Map(DECISION_RULES.map(r=>[r.key,r]));

export type RuleValue={on:boolean;minutes:number};
export function ruleDefault(key:RuleKey):RuleValue{const r=byKey.get(key)!;return {on:r.on,minutes:r.minutes};}

// The person's choice for one question, or the service's default.
export async function ruleFor(db:D1Database,userId:string,key:RuleKey):Promise<RuleValue>{
 const r=byKey.get(key)!,row=await q(db,'SELECT auto,minutes FROM decision_rules WHERE user_id=? AND role=? AND rule=?',userId,r.role,key).first<Row>().catch(()=>null);
 return row?{on:r.auto?!!Number(row.auto):true,minutes:r.options.includes(Number(row.minutes))?Number(row.minutes):r.minutes}:ruleDefault(key);
}

// The settings screen: every question of the role with its choices.
export async function rulesState(db:D1Database,userId:string,role:RuleRole){
 const saved=new Map((await rows(db,'SELECT rule,auto,minutes FROM decision_rules WHERE user_id=? AND role=?',userId,role)).map((r:Row)=>[r.rule,r]));
 const list=DECISION_RULES.filter(r=>r.role===role&&!r.hidden).map(r=>{const s=saved.get(r.key);return {key:r.key,title:r.title,auto:r.auto||null,off:r.off||null,note:r.note,time:r.onLabel?null:r.time,options:r.options,choices:r.options.map(m=>[m,minutesLabel(m)] as [number,string]),on:s&&r.auto?!!Number(s.auto):r.on,minutes:s&&r.options.includes(Number(s.minutes))?Number(s.minutes):r.minutes,onLabel:r.onLabel||null,offLabel:r.offLabel||null};});
 // «Быстрая приёмка» works only with «Приёмка уборки» on (lib/administrator-runtime.ts): hidden while that is off.
 const accept=list.find(r=>r.key==='accept');
 return {rules:list.filter(r=>r.key!=='accept_fast'||!accept||accept.on)};
}

export async function saveRule(db:D1Database,userId:string,role:RuleRole,body:Row){
 const r=byKey.get(body.rule as RuleKey);
 if(!r||r.role!==role)throw new DomainError('Такой настройки нет.',404);
 const current=await ruleFor(db,userId,r.key);
 const on=r.auto&&typeof body.on==='boolean'?body.on:current.on,minutes=body.minutes===undefined?current.minutes:Number(body.minutes);
 if(!r.options.includes(minutes))throw new DomainError('Выберите время из предложенных.',400);
 await q(db,'INSERT INTO decision_rules(user_id,role,rule,auto,minutes,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,role,rule) DO UPDATE SET auto=excluded.auto,minutes=excluded.minutes,updated_at=excluded.updated_at',userId,role,r.key,on?1:0,minutes,epoch()).run();
 return {message:'Сохранено.',...await rulesState(db,userId,role)};
}

// «15 мин», «1 ч», «12 ч»: the label of a choice.
export function minutesLabel(m:number){return m<60?m+' мин':m%60===0?m/60+' ч':Math.floor(m/60)+' ч '+m%60+' мин';}
