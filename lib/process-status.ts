import {t} from './i18n';
import {isHome,wordsOf} from './stay-words';
import {missedStay} from './guest-trips';
type Row=Record<string,any>;
// Q-760: a booking the owner cancelled says the refund the owner marked until the guest confirms it (Codex PR #418:
// only a recorded refund, not a deposit still held).
const markedRefund=(item:Row)=>item.terms?.refund_confirmed_at?0:Math.max(0,(Number(item.terms?.refunded_amount)||0)+(Number(item.terms?.deposit_returned_amount)||0)-(Number(item.terms?.back_confirmed)||0));
// Q-139: a booking the AI closed says who and why: «Снял ИИ: оплата не пришла», «Неявка отмечена ИИ» (ai_closed from audit_events).
export function processStatus(kind:string,item:Row,role:string,userId:string,application?:Row){
 if(kind==='property')return {label:item.display_status?.label?t(item.display_status.label):t('Ожидает проверки'),tone:['ready','good'].includes(item.display_status?.tone)?'success':item.display_status?.tone==='danger'?'danger':item.display_status?.tone==='warning'?'warning':'neutral',bucket:'active'};
 if(kind==='job'&&role==='cleaner'&&item.assigned_to!==userId&&application){if(application.status==='pending')return {label:t('Отклик отправлен'),tone:'warning',bucket:'waiting'};if(application.status==='rejected')return {label:t('Отклик отклонён'),tone:'neutral',bucket:'done'};if(application.status==='withdrawn')return {label:application.busy?t('Снят: вы заняты в это время'):t('Отклик отозван'),tone:'neutral',bucket:'done'};if(application.status==='released')return {label:t('Вы отказались'),tone:'neutral',bucket:'done'};if(application.status==='removed')return {label:t('Снят с уборки'),tone:'neutral',bucket:'done'};}
 // Overlaps the cleaner's own waiting response to another cleaning (Q-614): no «Можно откликнуться» there.
 if(kind==='job'&&role==='cleaner'&&item.status==='open'&&application?.status==='held'&&application.held)return {label:t('Пересекается с вашим откликом {v}',{v:new Date(Number(application.held.start)*1000).toLocaleTimeString('ru-RU',{timeZone:'Asia/Qyzylorda',hour:'2-digit',minute:'2-digit'})}),tone:'neutral',bucket:'waiting'};
 // An overdue cleaning reads as such already in the list, before the card is opened.
 if(kind==='job'&&['assigned','in_progress'].includes(item.status)&&item.assigned_to&&Number(item.end)<=Date.now()/1000)return {label:t('Уборка просрочена'),tone:'danger',bucket:'active'};
 if(kind==='job'&&role==='owner'&&item.status==='open'&&!item.assigned_to&&Number(item.end)<=Date.now()/1000)return {label:t('Срок прошёл · нет исполнителя'),tone:'danger',bucket:'active'};
 // The guest reads the booking in their own words (guest audit 2026-12-02: «Гость заселён» was shown to the guest).
 const guest=kind==='booking'&&role==='guest'&&(!userId||item.guest_id===userId);
 // The time of the stay passed without a check-in: said as it is, not «Бронь подтверждена» (guest audit 2026-12-04, 2).
 if(guest&&missedStay(item,Date.now()/1000))return {label:t('Время брони прошло'),tone:'neutral',bucket:'active'};
 const marked=kind==='booking'?markedRefund(item):0;
 const labels:Row=kind==='booking'?{requested:guest?t('Ждёт ответа владельца'):t('Ожидает подтверждения'),confirmed:guest?(item.terms?.checkout_reported_at?t('{leave} отмечен',{leave:wordsOf(item).leave}):item.terms?.actual_checkin?wordsOf(item).youIn:item.terms?.checkin_reported_at?t('Ждём владельца'):t('Бронь подтверждена')):item.terms?.actual_checkin?(isHome(item)?t('Гость заселён'):wordsOf(item).guestIn):t('Бронь подтверждена'),completed:wordsOf(item).done,cancelled:guest&&item.owner_cancelled?(marked>0?t('Владелец вернул {sum} · проверьте',{sum:new Intl.NumberFormat('ru-RU').format(marked).replace(/\u00a0|\u202f/g,' ')+' ₸'}):t('Отменил владелец')):item.ai_closed==='booking.unpaid_released'?t('Снял ИИ: оплата не пришла'):/^booking\.no_show/.test(String(item.ai_closed||''))?t('Неявка отмечена ИИ'):Number(item.owner_rejected_at)>0?t('Заявка отклонена'):t('Бронь отменена'),rejected:t('Заявка отклонена'),expired:t('Срок заявки истёк')}:{open:role==='cleaner'?t('Можно откликнуться'):t('Нужен исполнитель'),assigned:role==='cleaner'&&item.assigned_to===userId?t('Вы назначены'):t('Исполнитель назначен'),in_progress:t('Уборка в работе'),submitted:t('На приёмке'),completed:Number(item.ai_accepted)?t('Принято ИИ-администратором'):t('Уборка принята'),cancelled:t('Задание отменено')};
 const done=['completed','cancelled','rejected','expired'].includes(item.status),waiting=['requested','open','submitted'].includes(item.status);
 return {label:labels[item.status]||t('Ожидает проверки'),tone:done?(item.status==='completed'?'success':'neutral'):waiting?'warning':'active',bucket:done?'done':waiting?'waiting':'active'};
}
