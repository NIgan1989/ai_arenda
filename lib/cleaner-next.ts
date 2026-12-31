import {t} from './i18n';
import {clock} from './change-words';

type Row=Record<string,any>;
// What the cleaner should expect next on one cleaning, said once on the card. The site and the app show the same words.
// `action` names the one thing the cleaner can do here, when there is one.
export type CleanerNext={title:string;text:string;tone:'info'|'warning'|'danger';action?:'request-review'};
export function cleanerNext(job:Row,application:Row|undefined,admission:string|undefined,userId:string):CleanerNext|null{
 if(job.assigned_to===userId){
  if(job.status==='assigned')return job.checkout_confirmed?{title:job.arrived_at?t('Вы на месте'):job.booking_id===null?t('Вы назначены'):t('Жильё свободно'),text:t('Можно начинать. Нажмите «Начать уборку», когда будете на месте.'),tone:'info'}:{title:t('Вы назначены'),text:t('Адрес и контакт владельца выше. Кнопка «Начать уборку» появится, когда владелец подтвердит выезд гостя.'),tone:'info'};
  if(job.status==='submitted')return {title:t('Отчёт у владельца'),text:t('Владелец проверит фото и чек-лист. Если нужно что-то исправить, он напишет в чат задания.'),tone:'info'};
  return null;
 }
 if(!application)return null;
 // Overlaps the cleaner's own waiting response elsewhere (Q-614, lib/job-steps.ts heldBy).
 if(application.status==='held'&&application.held)return {title:t('Время занято вашим откликом'),text:t('В это время вы откликнулись на уборку «{title}» {from}–{to}. Отзовите тот отклик, чтобы откликнуться сюда.',{title:String(application.held.title||t('жильё')),from:clock(Number(application.held.start)),to:clock(Number(application.held.end))}),tone:'info'};
 if(job.status!=='open')return {title:t('Выбран другой исполнитель'),text:t('На это задание назначен другой исполнитель. Посмотрите другие уборки в «Найти задания».'),tone:'warning'};
 // Q-976: the card's own line no longer repeats the title; a cleaner who warned about being late is told so honestly.
 if(application.status==='removed'&&Number(application.late_warned))return {title:t('ИИ снял вас с уборки'),text:t('Вы предупредили об опоздании, но не начали уборку вовремя. Она вернулась в поиск. Посмотрите другие уборки в «Найти задания».'),tone:'warning'};
 if(application.status==='removed')return {title:t('ИИ снял вас с уборки'),text:t('Уборка не началась к назначенному времени. Она вернулась в поиск. Посмотрите другие уборки в «Найти задания».'),tone:'warning'};
 // Q-753: the line of the card above already says «Вы отказались от задания.»: the plate says what happens next.
 if(application.status==='released')return {title:t('Уборка вернулась в поиск'),text:t('Посмотрите другие уборки в «Найти задания».'),tone:'info'};
 // Taken back by the assignment to another cleaning at the same time (Q-426): the cleaner did not withdraw anything and cannot
 // answer again while busy (queue Q-471). `application.busy` is that cleaning (lib/job-steps.ts busyWith).
 if(application.status==='withdrawn'&&application.busy&&typeof application.busy==='object')return {title:t('Отклик снят'),text:t('В это время у вас уборка «{title}» {from}–{to}. Посмотрите другие уборки в «Найти задания».',{title:String(application.busy.title||t('жильё')),from:clock(Number(application.busy.start)),to:clock(Number(application.busy.end))}),tone:'info'};
 if(application.status==='withdrawn')return {title:t('Вы отозвали отклик'),text:t('Можно откликнуться снова или посмотреть другие уборки в «Найти задания».'),tone:'info'};
 // Q-728: the owner took this cleaner off the job («Найти другого исполнителя»): not a declined response to answer again.
 if(application.status==='rejected'&&Number(application.owner_released))return {title:t('Владелец снял вас с уборки'),text:t('Уборка больше не в ваших заданиях. Посмотрите другие уборки в «Найти задания».'),tone:'warning'};
 if(application.status==='rejected')return {title:t('Отклик отклонён'),text:Number(application.owner_rejected)?t('Владелец отклонил отклик. Посмотрите другие уборки в «Найти задания».'):t('Владелец отклонил отклик. Можно откликнуться снова или посмотреть другие уборки в «Найти задания».'),tone:'warning'};
 if(admission==='none'||admission==='expired')return {title:t('Нужна проверка анкеты'),text:t('Владелец сможет назначить вас только после проверки анкеты администратором платформы. Отправьте её на проверку.'),tone:'warning',action:'request-review'};
 if(admission==='pending')return {title:t('Отклик у владельца, анкета на проверке'),text:t('Администратор платформы проверяет вашу анкету. После проверки владелец сможет вас назначить, мы пришлём уведомление.'),tone:'info'};
 if(admission==='rejected')return {title:t('Анкета не прошла проверку'),text:t('Пока проверка не пройдена, владелец не сможет вас назначить. Причину смотрите в профиле, во вкладке «Проверки».'),tone:'danger'};
 return {title:t('Отклик у владельца'),text:t('Ждём его решения. Когда вас назначат, здесь появятся адрес, контакт и кнопка «Начать уборку».'),tone:'info'};
}
