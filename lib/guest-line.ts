import {t} from './i18n';
// One line under the guest's booking card: what the guest does now, or what the booking waits for.
// The steps are guestSteps (lib/guest-trips.ts); null leaves the card with the general hint of the process.
import { guestSteps, payDue } from './guest-trips';
import { threadWhen } from './process-threads';
import { wordsOf } from './stay-words';
import { dueNow, prepayOf } from './prepay';
import { checkinOpen } from './checkin-window';

const tenge = (n: number) => Number(n).toLocaleString('ru-RU').replace(/\u00a0|\u202f/g, ' ') + ' ₸';

type Row = Record<string, any>;

export function guestLine(b: Row | null | undefined, now: number, paymentMode?: string): string | null {
  if (!b) return null;
  if (b.status === 'requested') return t('Ждём ответа владельца.');
  const w0 = wordsOf(b);
  // Said at the door, not yet let in (guest audit 2026-12-02: the card wrote «Вы в жилье» with «Не могу попасть» under it).
  if (b.status === 'confirmed' && b.terms?.checkin_reported_at && !b.terms?.actual_checkin) return b.payment_status === 'owner_verified' && b.terms?.deposit_status !== 'pending' ? t('Ждём, когда владелец отметит готовность') : t('Ждём, когда владелец увидит перевод');
  // Said «я выехал»: the card says so at once and what comes next (it kept the timer and «Сфотографируйте жильё»).
  if (b.status === 'confirmed' && b.terms?.checkout_reported_at && !b.terms?.actual_checkout) return Number(b.terms?.deposit) > 0 ? t('{leave} отмечен. Владелец проверит жильё и вернёт депозит {sum} в течение 3 рабочих дней', {leave: w0.leave, sum: tenge(Number(b.terms.deposit))}) : t('{leave} отмечен. Владелец проверит жильё', {leave: w0.leave});
  const step = guestSteps(b, now, paymentMode).find(s => s.id !== 'late');
  if (!step) return null;
  const w = wordsOf(b);
  // The guest transfers the stay and the refundable deposit to the owner directly and says «Я оплатил».
  // Inside after an extension (Q-263): the extra money is a side line, the arrival is long past.
  if (step.id === 'pay' && b.terms?.actual_checkin) return t('Доплата {sum} владельцу', {sum: tenge(payDue(b, now).sum)}) + ' · ' + w.leave + ' ' + threadWhen(b.end, now);
  if (step.id === 'pay') return (payDue(b, now).left > 0 ? (payDue(b, now).deposit ? t('Переведите владельцу оплату и депозит') : t('Переведите оплату владельцу')) : t('Переведите владельцу депозит, он вернётся {afterLeave}',{afterLeave:w.afterLeave})) + ' · ' + w.arrive + ' ' + threadWhen(b.start, now);
  if (step.id === 'checkin') {
    // The owner confirms the check-in only after the payment, the deposit and the readiness of the home:
    // «Всё готово» is said when all three are there, otherwise the line names what is still waited for.
    const arrive = ' · ' + w.arrive + ' ' + threadWhen(b.start, now);
    // Paid at the arrival (lib/prepay.ts): nothing is owed yet, the details open 15 minutes before it.
    if (b.payment_status !== 'owner_verified' && dueNow(b, now).phase === 'prepay') return (prepayOf(b.terms) ? (dueNow(b, now).sum ? t('Владелец проверяет перевод предоплаты') : t('Предоплата получена, остальное при заселении')) : t('Платите на месте: номер Kaspi откроется за 15 минут до {arrive}', { arrive: w.arriveGen })) + arrive;
    if (b.payment_status !== 'owner_verified') return t('Владелец проверяет перевод и подтвердит оплату') + arrive;
    // The deposit is paid only at the door, together with the rest (2026-11-28): before it opens nothing is to check.
    if (b.terms?.deposit > 0 && b.terms?.deposit_status === 'pending' && !b.terms?.deposit_reported_at && !checkinOpen(Number(b.start), now, b.terms?.early_checkin_at)) return t('Депозит {sum} — при заселении', { sum: tenge(Number(b.terms.deposit)) }) + arrive;
    if (b.terms?.deposit > 0 && b.terms?.deposit_status === 'pending') return t('Владелец проверяет перевод и подтвердит депозит') + arrive;
    return b.readiness === 'ready' ? t('Всё готово') + arrive : null;
  }
  // Inside: the time of leaving is on the timer of the card, the line says how to leave (guest audit 2026-12-02).
  // Q-412: the time passed with the guest inside: say what to do, not only the red timer.
  // Q-843: a hall or a bath has no «выезд»: its time of the end passed.
  if (step.id === 'checkout' && b.terms?.actual_checkin && Number(b.end) <= now) return w.stay !== wordsOf({}).stay ? t('Время окончания {v} прошло. Проведите «{what}» или продлите', {v: threadWhen(Number(b.end), now), what: w.swipeOut}) : t('Время выезда {v} прошло. Уйдите и проведите «{what}» или продлите', {v: threadWhen(Number(b.end), now), what: w.swipeOut});
  if (step.id === 'checkout') return b.terms?.actual_checkin ? t('Когда уйдёте, проведите «{what}»', {what: w.swipeOut}) : w.youInside + ' · ' + w.leave + ' ' + threadWhen(b.end, now);
  return t('{done}. Оцените его, это помогает другим гостям.',{done:w.done});
}
