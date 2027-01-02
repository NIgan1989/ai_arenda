import {L,dateText,t as tr} from './i18n';
import { checkinOpen, checkinOpensLabel } from './checkin-window';
import { dueNow } from './prepay';
import { wordsOf } from './stay-words';
import { recordSpan } from './record-span';
import { lateOpen, lateNote, lateLabel } from './late-arrival';
import { canRate } from './review-window';

type Row = Record<string, any>;

// One of the guest's bookings as a row in the sheet of the map: what it is, when, and what it waits for.
// Q-913: after an early leave the row and the review show the real time out, not the planned end of the stay.
export const stayEnd = (b: Row): number => { const out = Number(b.terms?.actual_checkout || b.terms?.checkout_reported_at || 0); return out > Number(b.start) && out < Number(b.end) ? out : Number(b.end); };
export type GuestTrip = {
  id: string;
  title: string;
  start: number;
  when: string;
  status: string;
  tone: 'active' | 'warning' | 'success' | 'neutral';
  /** Still ahead or going on; false for a stay that is over, cancelled or was refused. */
  open: boolean;
};

const PAST: Record<string, string> = L({
  completed: 'Проживание завершено', cancelled: 'Бронь отменена', rejected: 'Заявка отклонена', expired: 'Срок заявки истёк',
});

// The stay has ended and the guest never came in (no «я заселился», no check-in by the owner): nothing is the guest's to
// do any more, no payment, no check-in, no checkout. Until the owner marks the no-show the booking says so instead of
// asking to pay for a time that has passed (guest audit 2026-12-04, 2).
export function missedStay(b: Row | null | undefined, now: number): boolean {
  return !!b && b.status === 'confirmed' && !b.terms?.actual_checkin && !b.terms?.checkin_reported_at && Number(b.end) <= now;
}

// Q-775: a closed booking whose money still waits for the guest: the owner marked a refund the guest has not confirmed, or a
// deposit the owner holds has not come back. It stays among the open ones (top of «Мои брони», the plate of the map).
export function guestMoneyWaits(b: Row | null | undefined): number {
  // Q-924: a finished stay whose deposit is still with the owner waits too: «ждём депозит», before «оцените».
  if (!b || !['cancelled', 'expired', 'completed'].includes(String(b.status))) return 0;
  const t = b.terms || {}, refund = unconfirmedBack(t);
  // Q-845: the owner cancelled a stay the guest had paid and has not marked the refund of the rent yet: the guest waits
  // for that money, whatever happened to the deposit (it is returned apart, lib/finance.ts).
  const owed = guestRefundAwaited(b) ? Number(t.paid_amount) || 0 : 0;
  if (refund > 0 && !t.refund_confirmed_at) return refund + owed;
  // What is still with the owner: the server's balance (partial returns counted), else the old way for an older server.
  if (t.deposit_balance !== undefined && t.deposit_balance !== null) return owed + (t.deposit_status === 'owner_verified' && !t.deposit_returned_at ? Math.max(0, Number(t.deposit_balance) || 0) : 0);
  const deposit = t.deposit_status === 'owner_verified' && !t.deposit_returned_at ? Math.max(0, (Number(t.deposit) || 0) - (Number(t.deposit_kept) || 0)) : 0;
  return owed + deposit;
}
// Q-969: the money marked as returned that the guest has not confirmed yet: a deposit returned after the guest
// confirmed the refund of the rent is asked about alone («депозит 5 000 ₸»), not as 17 500 ₸ more.
export function unconfirmedBack(t: Row | null | undefined): number {
  const all = (Number(t?.refunded_amount) || 0) + (Number(t?.deposit_returned_amount) || 0);
  return Math.max(0, all - (Number(t?.back_confirmed) || 0));
}
// Q-845: cancelled by the owner after the payment, no refund marked yet: «Ждём возврат», not «Проверьте возврат».
export function guestRefundAwaited(b: Row | null | undefined): boolean {
  const t = b?.terms || {};
  return !!b && b.status === 'cancelled' && !!Number(b.owner_cancelled) && Number(t.paid_amount) > 0 && !t.refund_recorded_at && !(Number(t.refunded_amount) > 0);
}

// Q-924: the stay is over and the owner still holds the deposit, nothing marked as returned: «Ждём депозит 5 000 ₸».
export function guestDepositAwaited(b: Row | null | undefined): boolean {
  const t = b?.terms || {};
  return !!b && b.status === 'completed' && !(Number(t.deposit_returned_amount) > 0) && !(Number(t.refunded_amount) > 0) && guestMoneyWaits(b) > 0;
}

// What the booking waits for, in the guest's own words: the next thing the guest (or the owner) has to do.
function state(b: Row, now: number): Pick<GuestTrip, 'status' | 'tone'> {
  const w = wordsOf(b);
  if (b.status === 'requested') {
    return b.expires_at && b.expires_at <= now ? { status: PAST.expired, tone: 'neutral' } : { status: tr('Ждём ответа владельца'), tone: 'warning' };
  }
  const back = guestMoneyWaits(b);
  if (back) return { status: guestDepositAwaited(b) ? tr('Ждём депозит {sum}', { sum: money(back) }) : guestRefundAwaited(b) ? tr('Ждём возврат {sum}', { sum: money(back) }) : tr('Проверьте возврат {sum}', { sum: money(back) }), tone: 'warning' };
  if (b.status !== 'confirmed') {
    return canRate(b, now)
      ? { status: w.rate, tone: 'active' }
      : { status: b.status === 'completed' ? w.done : b.status === 'cancelled' && Number(b.owner_rejected_at) > 0 ? PAST.rejected : PAST[b.status] || tr('Бронь закрыта'), tone: 'neutral' };
  }
  if (b.terms?.actual_checkout) return { status: w.done, tone: 'neutral' };
  if (missedStay(b, now)) return { status: tr('Время брони прошло'), tone: 'neutral' };
  if (b.end <= now) {
    return b.terms?.checkout_reported_at ? { status: tr('{leave} на проверке',{leave:w.leave}), tone: 'neutral' } : { status: tr('Сообщите {ofLeave}',{ofLeave:w.ofLeave}), tone: 'warning' };
  }
  if (b.terms?.actual_checkin) return { status: w.youAre, tone: 'success' };
  if (b.payment_status !== 'owner_verified') return { status: tr('Ждёт оплаты'), tone: 'warning' };
  if (b.terms?.deposit > 0 && b.terms?.deposit_status === 'pending') return { status: tr('Ждёт депозита'), tone: 'warning' };
  return b.start <= now ? { status: tr('Время {arriveGen} наступило',{arriveGen:w.arriveGen}), tone: 'success' } : { status: tr('Оплачено'), tone: 'success' };
}

// The guest's bookings for the sheet of the map. What is going on or still ahead comes first, the nearest on top;
// under it the stays that are over, the latest first, and only a few of them: the sheet is not an archive.
export function guestTrips(data: Row | null | undefined, now: number, past = 5): GuestTrip[] {
  const userId = data?.user?.id;
  if (!userId) return [];
  const mine: Row[] = (data.bookings || []).filter((b: Row) => b.guest_id === userId);
  const open = (b: Row) => guestMoneyWaits(b) > 0 || (b.status === 'requested' ? b.expires_at === undefined || b.expires_at > now : b.status === 'confirmed' && !b.terms?.actual_checkout && !missedStay(b, now));
  const row = (b: Row, isOpen: boolean): GuestTrip => ({ id: b.id, title: b.title, start: b.start, when: recordSpan(b.start, stayEnd(b)), ...state(b, now), open: isOpen });
  return [
    ...mine.filter(open).sort((a, b) => a.start - b.start).map(b => row(b, true)),
    ...mine.filter(b => !open(b)).sort((a, b) => b.start - a.start).slice(0, past).map(b => row(b, false)),
  ];
}

// «Мои брони · 2»: the number counts only what is still ahead or going on.
export function guestTripsLabel(trips: GuestTrip[]) {
  const open = trips.filter(trip => trip.open).length;
  return open ? tr('Мои брони · {open}',{open}) : tr('Мои брони');
}

export type GuestStepId = 'pay' | 'deposit' | 'late' | 'checkin' | 'checkout' | 'review';
export type GuestStep = { id: GuestStepId; label: string; disabled?: boolean; note?: string };

const money = (value: number) => new Intl.NumberFormat('ru-RU').format(value) + ' ₸';

// Everything the guest can do next with a booking, in the order it is done. The card of the booking shows all of
// it; the map shows only the first step that can be taken now (guestStep).
// What the guest still has to transfer to the owner: the unpaid part of the stay and a deposit not yet received.
// `reported` is true once the guest has said «Я оплатил» for everything that is due.
export function payDue(b: Row, now = Math.floor(Date.now() / 1000)): { left: number; deposit: number; sum: number; reported: boolean } {
  // The prepayment before the arrival, the rest and the deposit at it (lib/prepay.ts).
  const d = dueNow(b, now);
  return { left: d.left, deposit: d.deposit, sum: d.sum, reported: d.reported };
}

export function guestSteps(b: Row, now: number, paymentMode?: string): GuestStep[] {
  const w = wordsOf(b);
  if (b.status === 'completed') return canRate(b, now) ? [{ id: 'review', label: w.rateBtn }] : [];
  if (b.status !== 'confirmed' || missedStay(b, now)) return [];
  const steps: GuestStep[] = [];
  // The guest transfers the stay and the deposit straight to the owner and says so in one tap («Я оплатил»);
  // after that the step is the owner's (he checks the bank and confirms), so the guest sees no payment button.
  const due = payDue(b, now);
  if (due.sum > 0 && !due.reported) steps.push({ id: 'pay', label: 'Я оплатил ' + money(due.sum) });
  if (!b.terms?.actual_checkin && !b.terms?.checkin_reported_at && b.end > now) {
    steps.push({
      id: 'checkin', label: w.iAmIn,
      ...(checkinOpen(b.start, now, b.terms?.early_checkin_at) ? {} : { disabled: true, note: 'Кнопка станет активной за 15 минут до ' + w.arriveGen + ': ' + checkinOpensLabel(b.start, now, b.terms?.early_checkin_at) + '.' }),
    });
  }
  // «Задерживаюсь на час»: the guest warns the owner before the AI has to ask (lib/late-arrival.ts).
  const late = { start: b.start, end: b.end, arrival_eta: b.terms?.arrival_eta, late_count: b.terms?.late_count };
  if (!b.terms?.actual_checkin && !b.terms?.checkin_reported_at && lateOpen(late, now)) {
    steps.push({ id: 'late', label: lateLabel(late), note: lateNote(late, now) || undefined });
  }
  if (b.start <= now && !b.terms?.checkout_reported_at) steps.push({ id: 'checkout', label: w.swipeOut.charAt(0).toUpperCase() + w.swipeOut.slice(1) }); // Q-084: the same words as the swipe «я выехал»
  return steps;
}

export function guestStep(b: Row | null | undefined, now: number, paymentMode?: string): GuestStep | null {
  return b ? guestSteps(b, now, paymentMode).find(step => !step.disabled && step.id !== 'late') || null : null;
}

// The guest's booking on the map: what it waits for, in one short label and a state colour.
// Yellow while a payment is due, green from the moment the check-in opens (15 minutes before the arrival),
// calm while the guest lives there. The step rules are guestSteps above.
export function guestPin(b: Row, now: number, paymentMode?: string): { label: string; tone: 'pending' | 'booked' | 'booking' } | null {
  if (b.status !== 'confirmed' || missedStay(b, now)) return null;
  const clock = (at: number) => { const d = new Date((at + 5 * 3600) * 1000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
  const step = guestStep(b, now, paymentMode);
  // Inside after an extension the pin keeps «Вы здесь до …»; the extra payment is in the card (Q-263).
  if (step?.id === 'pay' && !b.terms?.actual_checkin) return { label: tr('Оплатить'), tone: 'pending' };
  // «Я оплатил» sent, the owner has not confirmed the transfer: the card has no «я заселился» yet, so the pin is not
  // the green «Можно заселяться» either (Q-679).
  if (step?.id === 'checkin' && b.terms?.payment_reported_at && b.payment_status !== 'owner_verified') return { label: tr('Перевод на проверке'), tone: 'pending' };
  // Q-950: a home still awaiting its cleaning is not «Можно заселяться», neither before «я на месте» nor after it.
  const preparing = !b.terms?.actual_checkin && ['awaiting_cleaning', 'cleaning', 'inspection'].includes(String(b.readiness || ''));
  if (step?.id === 'checkin' && preparing) return { label: tr('Готовят к заезду'), tone: 'pending' };
  if (step?.id === 'checkin') return { label: wordsOf(b).canIn, tone: 'booked' };
  // Not today: the day too («Заезд 6 дек. 19:17», «Вы здесь до 10 дек. 12:00»), a pin must not read as tonight's (Q-112).
  const day = (at: number) => dateText(at * 1000, { timeZone: 'Asia/Almaty', day: 'numeric', month: 'short' });
  // Past the end and not out yet (Q-269): not «Вы здесь до 09:35» at 09:40.
  if ((b.terms?.actual_checkin || b.terms?.checkin_reported_at) && !b.terms?.actual_checkout && now >= Number(b.end)) return { label: tr('Время выезда прошло'), tone: 'pending' };
  // Q-680: «я у двери» with the transfer on the owner's check is not «Вы здесь до …»: the guest is still outside.
  if (!b.terms?.actual_checkin && b.terms?.checkin_reported_at && b.terms?.payment_reported_at && b.payment_status !== 'owner_verified') return { label: tr('Ждём владельца у двери'), tone: 'pending' };
  if (preparing && b.terms?.checkin_reported_at && now < Number(b.end)) return { label: tr('Готовят к заезду'), tone: 'pending' };
  if (b.terms?.actual_checkin || b.terms?.checkin_reported_at) return { label: tr('Вы здесь до {v}',{v:(day(b.end) === day(now) ? '' : day(b.end) + ' ') + clock(b.end)}), tone: 'booking' };
  return { label: wordsOf(b).arrive + ' ' + (day(b.start) === day(now) ? '' : day(b.start) + ' ') + clock(b.start), tone: 'booking' };
}
