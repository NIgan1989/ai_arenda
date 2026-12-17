import {t as tr} from './i18n';
type Row=Record<string,any>;

// A cleaning whose agreed end has passed while the work is not handed over. Both sides get a way out right in the
// card: the cleaner sends the report, asks for more time or gives the task back; the owner adds time, finds another
// cleaner, closes a cleaning that was in fact done, or cancels it. The AI administrator moves the steps on its own:
// 1 — reminded both sides at the deadline, 2 — no answer within the owner's «overdue_job» time (30 minutes by default), 3 — two hours: the service administrator.
export const extendChoices=[30,60,120] as const;
export const OVERDUE_SILENT=30*60,OVERDUE_ESCALATE=2*3600;
export function isOverdue(job:Row,t:number){return ['assigned','in_progress'].includes(job.status)&&!!job.assigned_to&&Number(job.end)<=t;}
// Nobody took the cleaning and its time is over: only the owner can move it on.
export function isUnclaimed(job:Row,t:number){return job.status==='open'&&!job.assigned_to&&Number(job.end)<=t;}
const clock=(at:number)=>new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Almaty'}).format(new Date(at*1000));
// The next guest of this place (Q-455/456, 2026-12-17): the time is said in the overdue box, only the «+N» that end
// before the arrival are offered, and once the guest is due there is nothing to extend.
export function nextArrival(job:Row):number{const v=Number(job.next_arrival);return v>0?v:0;}
export function guestDue(job:Row,t:number){const next=nextArrival(job);return !!next&&next<=t+OVERDUE_SILENT;}
export function fittingExtends(job:Row,t:number):number[]{const next=nextArrival(job),from=Math.max(Number(job.end)||0,t);return extendChoices.filter(m=>!next||from+m*60<=next);}
export function nextGuestLine(job:Row,t:number):string{const next=nextArrival(job);if(!next)return '';return next<=t?tr('Следующий гость уже приехал ({t})',{t:clock(next)}):tr('Следующий гость в {t}',{t:clock(next)});}
export function extendLabel(minutes:number){return minutes<60?tr('{n} мин',{n:minutes}):tr('{n} ч',{n:minutes/60});}
export function overdueNote(job:Row,role:'owner'|'cleaner',t:number):{title:string;text:string;ai:string}|null{
 if(role==='owner'&&isUnclaimed(job,t))return {title:tr('Срок уборки прошёл'),text:tr('Никто не взял уборку вовремя. Найдите исполнителя на новое время, закройте её, если убрали сами, или отмените.'),ai:Number(job.overdue_step)>=2?tr('ИИ-администратор не нашёл исполнителя и ждёт вашего решения.'):tr('ИИ-администратор сам перенесёт поиск на новое время, если жильё свободно и включён автопилот.')};
 if(!isOverdue(job,t))return null;
 const step=Number(job.overdue_step)||0,started=job.status==='in_progress',blocked=!started&&job.checkout_confirmed===false;
 const next=nextArrival(job),due=guestDue(job,t),at=next?clock(next):'';
 if(role==='cleaner'){
  if(due)return {title:tr('Срок уборки истёк'),text:next<=t?tr('Гость уже приехал ({t}): сдайте отчёт или напишите владельцу.',{t:at}):tr('Следующий гость в {t}: продлить уже нельзя. Сдайте отчёт или напишите владельцу.',{t:at}),ai:tr('ИИ-администратор сообщил владельцу о задержке.')};
  const text=started?tr('Если всё готово, отправьте отчёт. Нужно больше времени — продлите срок, владелец получит уведомление.'):blocked?tr('Начать нельзя, пока владелец не подтвердит выезд гостя. Можно продлить срок или отказаться от задания.'):tr('Начните уборку или продлите срок. Если не получится, откажитесь: ИИ-администратор найдёт замену.');
  const ai=step>=3?tr('ИИ-администратор передал задержку администратору сервиса.'):step>=2&&!started&&!blocked?tr('Без ответа ИИ-администратор передаст задание другому исполнителю.'):tr('ИИ-администратор сообщил владельцу о задержке.');
  return {title:tr('Срок уборки истёк'),text,ai};
 }
 if(due)return {title:tr('Уборка просрочена'),text:tr('Гость приезжает в {t}, а уборка не закончена: свяжитесь с исполнителем и гостем.',{t:at}),ai:tr('ИИ-администратор напомнил исполнителю о сроке.')};
 const text=blocked?tr('Исполнитель не может начать: выезд гостя не подтверждён. Подтвердите выезд в брони или продлите срок.'):started?tr('Продлите срок, если исполнителю нужно время. Если уборка уже сделана, закройте её сами. Можно и найти другого исполнителя.'):tr('Исполнитель так и не начал. Продлите срок или найдите другого исполнителя.');
 const ai=step>=3?tr('ИИ-администратор передал ситуацию администратору сервиса, с вами свяжутся.'):step>=2?(started?tr('Исполнитель не ответил на напоминание. Через 2 часа после срока ИИ-администратор подключит администратора сервиса.'):tr('Исполнитель не ответил на напоминание.')):(!started&&!blocked?tr('ИИ-администратор напомнил исполнителю о сроке. Если он не ответит, ИИ сам вернёт уборку в поиск в срок из настроек автопилота.'):tr('ИИ-администратор напомнил исполнителю о сроке.'));
 return {title:tr('Уборка просрочена'),text,ai};
}
