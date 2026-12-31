import {unreadyNote} from './unready';
import type {Role} from './domain';
import {venueOr,wordsOf,isHome} from './stay-words';

type Row=Record<string,any>;
export type AdministratorTask={id:string;owner_id:string;user_id:string;role:Role;property_id:string;entity_kind:string;entity_id:string;stage:string;title:string;reason:string;section:string;deadline:number;priority:number};
export const administratorStages=['Заявка','Оплата и депозит','Подготовка','Заселение','Проживание','Выезд','Уборка','Приёмка','Расчёты'];
export function quietNow(settings:Row,t:number){
 const value=(s:string)=>{const [h,m]=s.split(':').map(Number);return h*60+m;};
 const minute=Math.floor(((t+18000)%86400)/60),start=value(settings.quietStart),end=value(settings.quietEnd);
 return !!settings.quietEnabled&&(start<end?minute>=start&&minute<end:minute>=start||minute<end);
}

// Facts and deadlines drive the workflow. The model never invents completion events.
export function planAdministrator(data:Row,t:number):AdministratorTask[]{
 const tasks:AdministratorTask[]=[],owner=data.ownerId,properties=new Map<string,Row>((data.properties||[]).map((p:Row)=>[p.id,p]));
 const add=(item:Row,kind:string,stage:string,user:string,role:Role,title:string,reason:string,deadline:number,priority=2)=>{
  if(!user)return;
  tasks.push({id:JSON.stringify([owner,kind,item.id,stage,user,role]),owner_id:owner,user_id:user,role,property_id:item.property_id,entity_kind:kind,entity_id:item.id,stage,title,reason,section:kind==='job'?(role==='owner'?'cleaning':'assignments'):kind==='property'?'properties':kind==='issue'?'assistant':'bookings',deadline,priority});
 };
 const setting=(user:string,role:Role)=>data.settings?.[user+':'+role]||{leadMinutes:60};
 const due=(at:number,user:string,role:Role)=>at<=t+setting(user,role).leadMinutes*60;
 const bookingTask=(b:Row,stage:string,title:string,reason:string,at:number,roles:Role[]= ['owner','guest'],urgent=false)=>{
  // The guest reads their own part in plain words: what to do and where, not the owner's checklist.
  // A bath and a hall are not lived in: their guest comes and leaves, and their words say so (lib/stay-words.ts).
  const w=wordsOf(b),home=(text:string,venue:string)=>venueOr(b,text,venue);
  const guestTitles:Record<string,string>={payment:home('Оплатить проживание','Оплатить бронь'),deposit:'Оплатить депозит',checkin:home('Заселиться','Отметить '+w.arriveAcc),checkout:home('Сообщить о выезде','Сообщить '+w.ofLeave)};
  const guestReasons:Record<string,string>={payment:'как оплатить, написано в карточке брони',deposit:'как передать депозит, написано в карточке брони; '+w.afterLeave+' его вернут',checkin:home('на месте отметьте заезд в карточке брони','на месте отметьте '+w.arriveAcc+' в карточке брони'),checkout:home('когда освободите жильё, проведите «я выехал»','когда уйдёте, отметьте это в карточке брони')};
  const subject=reason.split(' · ')[0];
  for(const role of roles){const user=role==='owner'?owner:b.guest_id;if(due(at,user,role))add(b,'booking',stage,user,role,role==='guest'?guestTitles[stage]||title:title,role==='guest'&&guestReasons[stage]?subject+' · '+guestReasons[stage]:reason,at,urgent||at<=t?3:2);}
 };
 for(const b of data.bookings||[]){
  const p=properties.get(b.property_id),terms=b.terms||{},subject=p?.title||b.title||'Жильё';
  if(b.status==='requested'&&b.expires_at>t){
   add(b,'booking','request',owner,'owner','Рассмотреть заявку',subject+' · '+(unreadyNote(p?.readiness,b.start,t,!isHome(b))||'ожидается решение владельца'),b.expires_at,b.expires_at-t<=600?3:2);
   add(b,'booking','request',b.guest_id,'guest','Ждём ответа владельца',subject+' · ответ придёт до срока в карточке брони',b.expires_at,1);
  }
  for(const c of b.changes||[])if(c.status==='pending'&&c.expires_at>t){
   const role=c.proposer_role==='owner'?'guest':'owner',user=role==='owner'?owner:b.guest_id;
   add(b,'booking','change:'+c.id,user,role,'Согласовать новые условия',subject+' · действуют прежние даты до принятия предложения',c.expires_at,c.expires_at-t<=600?3:2);
  }
  if(['cancelled','expired'].includes(b.status)&&terms.paid_amount>0&&!terms.refund_recorded_at)add(b,'booking','refund',owner,'owner','Проверить возврат оплаты',subject+' · бронь закрыта, возврат фактически полученной оплаты ещё не отмечен',b.created_at,2);
  if(b.status==='completed'){
   if(terms.deposit_status==='owner_verified'&&!terms.deposit_returned_at)add(b,'booking','deposit-return',owner,'owner','Закрыть расчёт по депозиту',subject+' · после проверки жилья отметьте фактический возврат или разберите спор',(terms.actual_checkout||b.end)+86400,t>=(terms.actual_checkout||b.end)+86400?3:2);
   continue;
  }
  if(b.status!=='confirmed')continue;
  // The owner's words follow the place too: a loft or a car bay has a visit, not a stay.
  const w=wordsOf(b),home=(text:string,venue:string)=>venueOr(b,text,venue);
  // The guest who said «Я оплатил» is not asked to pay again: the check is the owner's (owner audit 2026-12-04, 4: the
  // guest got «платить заново не нужно» and «Оплатить проживание» in the same second).
  if(b.payment_status!=='owner_verified')bookingTask(b,'payment',home('Проверить оплату проживания','Проверить оплату брони'),subject+' · отметьте, когда деньги придут',b.start,terms.payment_reported_at?['owner']:undefined);
  if(terms.deposit_status==='pending')bookingTask(b,'deposit','Проверить депозит',subject+' · ждём депозит от гостя',b.start,terms.deposit_reported_at?['owner']:undefined);
  // Q-934: the guest already said «я на месте»: the guest is not asked to mark the arrival again, and the owner gets one
  // line about the guest at the door instead of «Подготовить жильё» and «Проверить заселение» on top of the silence notices.
  if(!terms.actual_checkin&&!terms.actual_checkout&&terms.checkin_reported_at)bookingTask(b,'checkin',home('Гость у двери','Гость на месте'),subject+' · '+(p?.readiness!=='ready'?home('отметьте «Жильё готово»','отметьте готовность места'):'подтвердите деньги, остальное отметится само'),b.start,['owner']);
  else if(!terms.actual_checkin&&!terms.actual_checkout){
   if(p?.readiness!=='ready')bookingTask(b,'readiness',home('Подготовить жильё к заезду','Подготовить место'),home(subject+' · готовность жилья не подтверждена',subject+' · готовность места не подтверждена'),b.start,['owner']);
   bookingTask(b,'checkin',home('Проверить заселение','Проверить '+w.arriveAcc),home(subject+' · отметьте заезд после оплаты',subject+' · отметки «'+w.iAmIn+'» ещё нет; сначала нужны готовность, оплата и депозит'),b.start);
  }
  if(!terms.actual_checkout){
   if(terms.checkout_reported_at)add(b,'booking','checkout-reported',owner,'owner',home('Проверить сообщение о выезде','Проверить сообщение '+w.ofLeave),home(subject+' · гость сообщил о выезде; подтвердите освобождение после проверки',subject+' · гость сообщил '+w.ofLeave+'; подтвердите после проверки'),terms.checkout_reported_at+900,t>=terms.checkout_reported_at+900?3:2);
   // The guest never came (Q-062): over the time of the stay the task is «Гость не заселился» with the owner's «Гость не
   // приехал», not «Просрочен выезд» about someone who was never inside.
   if(b.end<=t&&!terms.actual_checkin&&!terms.checkin_reported_at)bookingTask(b,'checkout','Гость не заселился',subject+' · отметьте «Гость не приехал» в брони',b.end,['owner','guest'],true);
   else bookingTask(b,'checkout',home(b.end<=t?'Просрочен выезд':'Подготовиться к выезду',b.end<=t?'Время брони вышло':'Скоро '+w.leaveLow),home(subject+' · отметьте, когда гость уедет',subject+' · '+w.leaveLow+' подтверждается отдельно'),b.end,undefined,b.end<=t);
  }
  // Own staff cleans this property: no cleaning task for executors is expected.
  // Once the guest is out the place's own «ждёт уборки» task speaks for it (Q-089): one notice, not two about one home.
  if(!Number(p?.own_staff)&&!terms.actual_checkout&&!data.jobs.some((j:Row)=>j.booking_id===b.id&&j.status!=='cancelled'))add(b,'booking','missing-cleaning',owner,'owner','Запланировать уборку после выезда',subject+' · связанного задания нет; проверьте стоимость и создайте уборку',b.end,2);
 }
 for(const j of data.jobs||[]){
  const subject=properties.get(j.property_id)?.title||'Жильё',base=data.bookings.find((b:Row)=>b.id===j.booking_id);
  // Past its end an open cleaning is an overdue one (below), not a second reminder to find a cleaner.
  // Q-974: with the autopilot on the AI looks for a cleaner itself; the owner hears about it only once the start has come
  // (an overdue cleaning is told below as before).
  // Codex PR #441: only within the autopilot's cleaning budget (the AI assigns only j.fee<=cleaning_budget).
  const byAi=(p:Row|undefined)=>!!p&&Number(p.auto_assign_on)>0&&Number(j.fee)<=Number(p.cleaning_budget);
  if(j.status==='open'&&j.end>t&&!(byAi(properties.get(j.property_id))&&j.start>t)){
   const applicants=(data.applications||[]).filter((a:Row)=>a.job_id===j.id&&a.status==='pending');
   add(j,'job','assignment',owner,'owner',applicants.length?'Выбрать исполнителя из откликов':'Найти исполнителя уборки',subject+' · '+(applicants.length?'есть отклики; назначение ещё не выполнено':'откликов пока нет'),j.start,j.start<=t?3:due(j.start,owner,'owner')?2:1);
  }
  if(j.status==='assigned'){
   if(j.booking_id&&!base?.terms?.actual_checkout&&due(j.start,owner,'owner'))add(j,'job','vacancy',owner,'owner','Уборка ждёт подтверждения выезда',subject+' · исполнителю нельзя начинать, пока жильё не освобождено',j.start,j.start<=t?3:2);
   // Waiting for the guest to leave is not a task (cleaner audit 2026-12-02: «Дождаться освобождения жилья» came as a
   // notice): the cleaner hears «Можно начинать» when the owner confirms the checkout.
   if(due(j.start,j.assigned_to,'cleaner')&&!(j.booking_id&&!base?.terms?.actual_checkout))add(j,'job','start',j.assigned_to,'cleaner','Начать назначенную уборку',subject+' · проверьте время и адрес',j.start,j.start+900<=t?3:2);
   // The cleaner honestly waiting for the guest to leave is not «не отметил начало» (Q-489): the 15 minutes run from
   // the later of the start and the confirmed checkout, and not at all while the guest is still inside.
   const ready=j.booking_id&&base?Number(base.terms?.actual_checkout||0):j.start,from=Math.max(j.start,ready);
   if(ready&&from+900<=t)add(j,'job','no-start',owner,'owner','Исполнитель не отметил начало',subject+' · свяжитесь с исполнителем и проверьте необходимость замены',from+900,3);
  }
  if(['open','assigned','in_progress'].includes(j.status)&&j.end<=t){
   add(j,'job','overdue',owner,'owner','Уборка просрочена',subject+(j.status==='open'?' · срок истёк, исполнителя нет':' · срок истёк, результат ещё не передан'),j.end,3);
   if(j.assigned_to)add(j,'job','overdue',j.assigned_to,'cleaner','Передать результат или сообщить о задержке',subject+' · срок уборки истёк',j.end,3);
  }else if(j.status==='in_progress'&&due(j.end,j.assigned_to,'cleaner'))add(j,'job','report',j.assigned_to,'cleaner','Завершить уборку и передать отчёт',subject+' · заполните чек-лист и опишите результат',j.end,2);
  if(j.status==='submitted')add(j,'job','review',owner,'owner','Принять уборку или вернуть на доработку',subject+' · исполнитель передал отчёт; готовность ожидает проверки',(j.submitted_at||j.end)+1800,t>=(j.submitted_at||j.end)+1800?3:2);
  // A cleaning paid from the reserve is settled by the service, the owner owes nothing more.
  if(j.status==='completed'&&j.assigned_to&&!j.settled_at&&!j.guarantee)add(j,'job','settlement',owner,'owner','Рассчитаться с исполнителем',subject+' · работа принята; отметьте фактическую оплату после расчёта',j.end+86400,j.end+86400<=t?3:2);
  if(['open','assigned','in_progress','submitted'].includes(j.status)){
   const next=data.bookings.filter((b:Row)=>b.property_id===j.property_id&&b.id!==j.booking_id&&b.status==='confirmed'&&!b.terms?.actual_checkin&&!b.terms?.actual_checkout&&b.start>=j.start).sort((a:Row,b:Row)=>a.start-b.start)[0];
   if(next&&(j.end>next.start||next.start<=t+3600))add(j,'job','next-arrival',owner,'owner','Под угрозой следующий заезд',subject+' · уборка и проверка ещё не завершены; согласуйте подготовку и предупредите следующего гостя',next.start,3);
  }
 }
 // After a checkout the home waits for a cleaning; when no cleaning is on the way (cancelled, never created), nobody
 // would ever make it ready again, so the owner is told what to do.
 // Own staff cleans it (Q-402): the owner already got «Когда ваш персонал уберёт…», nobody orders a cleaning there.
 for(const p of data.properties||[]){
  if(p.readiness!=='awaiting_cleaning'||Number(p.own_staff)||(data.jobs||[]).some((j:Row)=>j.property_id===p.id&&['open','assigned','in_progress','submitted'].includes(j.status)))continue;
  // Q-089: the checkout notice of the last hour already says «уборки нет» (lib/service.ts): no second notice at once.
  if((data.bookings||[]).some((b:Row)=>b.property_id===p.id&&Number(b.terms?.actual_checkout)>t-3600))continue;
  add({id:p.id,property_id:p.id},'property','not-ready',owner,'owner','Жильё ждёт уборки',(p.title||'Жильё')+' · гость выехал, уборки нет. Закажите уборку или отметьте готовность в карточке брони',t,2);
 }
 for(const issue of data.issues||[]){
  if(issue.status!=='open')continue;
  const item={id:issue.id,property_id:issue.property_id};
  const recipients=new Map<string,{user:string;role:Role}>([[owner+':owner',{user:owner,role:'owner'}],[issue.other_user+':'+issue.other_role,{user:issue.other_user,role:issue.other_role}]]);
  // The sides of an appeal are not told to «разобрать» it (Q-686): that is the service administrator's work. The one who
  // wrote it reads that it was passed on, the other side that it is about them and they can answer in the card.
  for(const {user,role} of recipients.values())add(item,'issue','issue',user,role,user===issue.opened_by?'Обращение передано администратору сервиса':'Обращение о вас: ответьте в карточке',issue.description,issue.created_at+1800,t>=issue.created_at+1800?3:2);
 }
 return tasks.sort((a,b)=>b.priority-a.priority||a.deadline-b.deadline||a.id.localeCompare(b.id));
}

export async function readAdministratorState(db:D1Database,userId:string,role:Role){
 const scope=role==='owner'?'owner_id=?':'user_id=? AND role=?',args=role==='owner'?[userId]:[userId,role];
 // Five reads in one round trip to the base: the main screen of every role waits for them.
 const [taskRows,counts,issueRows,run,heartbeat]=await Promise.all([
  db.prepare(`SELECT * FROM administrator_tasks WHERE ${scope} AND status='open' ORDER BY priority DESC,deadline,id LIMIT 100`).bind(...args).all<Row>(),
  db.prepare(`SELECT COUNT(*) total,SUM(CASE WHEN priority=3 THEN 1 ELSE 0 END) urgent FROM administrator_tasks WHERE ${scope} AND status='open'`).bind(...args).first<Row>(),
  db.prepare("SELECT i.*,EXISTS(SELECT 1 FROM operator_history h WHERE h.issue_id=i.id AND h.action='escalated') with_admin FROM administrator_issues i WHERE (i.owner_id=? AND ?='owner') OR (i.opened_by=? AND i.opened_role=?) OR (i.other_user=? AND i.other_role=?) ORDER BY i.status='open' DESC,i.created_at DESC LIMIT 50").bind(userId,role,userId,role,userId,role).all<Row>(),
  db.prepare("SELECT checked_at,last_success,last_error FROM administrator_runs WHERE id=?").bind('owner:'+userId).first<Row>(),
  db.prepare("SELECT last_success,last_error FROM administrator_runs WHERE id='scheduler'").first<Row>(),
 ]);
 const tasks=taskRows.results,issues=issueRows.results;
 return {name:'ИИ-администратор',stages:administratorStages,tasks,total:counts?.total||0,urgent:counts?.urgent||0,issues,checkedAt:role==='owner'?run?.last_success||null:tasks.reduce((at,n)=>Math.max(at,n.updated_at),0)||null,backgroundAlive:!!heartbeat?.last_success&&heartbeat.last_success>Math.floor(Date.now()/1000)-180,backgroundError:heartbeat?.last_error?true:false};
}
