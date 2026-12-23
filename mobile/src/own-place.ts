import {dateText,t} from '../../lib/i18n';
import {dueNow} from '../../lib/prepay';
// One line on what is happening with an owner's object now, for its short card in «Моё жильё» (OwnProperties.tsx):
// guests inside, the next arrival, or free. Bookings that are cancelled, rejected, expired or over are ignored.
// Covered by mobile/tests/own-place.test.mjs.
type Row = Record<string, unknown>;

const part = (v: number, options: Intl.DateTimeFormatOptions) =>
  dateText(v * 1000,{ timeZone: 'Asia/Almaty', ...options });
const day = (v: number) => part(v, { day: 'numeric', month: 'long' });
const time = (v: number) => part(v, { hour: '2-digit', minute: '2-digit' });
// «сегодня 14:00», «завтра 12:00» or «18 ноября, 14:00», in Kazakhstan time.
export function when(v: number, now: number) {
  if (day(v) === day(now)) return t('сегодня {time}',{time:time(v)});
  if (day(v) === day(now + 86400)) return t('завтра {time}',{time:time(v)});
  return day(v) + ', ' + time(v);
}

export type PlaceNow = { line: string; busy: boolean; requests: number };

// Guests are inside from the actual check-in to the actual checkout (terms.actual_checkin/actual_checkout, as in
// lib/process-threads.ts), so a guest staying past the planned end still occupies the object.
export function placeNow(propertyId: string, bookings: Row[], now = Date.now() / 1000, bath = false): PlaceNow {
  const terms = (b: Row) => (b.terms || {}) as Row;
  const own = bookings.filter(b => b.property_id === propertyId);
  const requests = own.filter(b => b.status === 'requested' && Number(b.end) > now).length;
  const confirmed = own.filter(b => b.status === 'confirmed' && !terms(b).actual_checkout);
  const inside = confirmed.find(b => terms(b).actual_checkin);
  if (inside) {
    const end = Number(inside.end);
    return { line: t(end > now ? 'Гости до {when}' : bath ? 'Гости ещё не ушли, время вышло {when}' : 'Гости ещё не выехали, выезд был {when}', { when: when(end, now) }), busy: true, requests };
  }
  const next = confirmed.filter(b => Number(b.end) > now).sort((a, b) => Number(a.start) - Number(b.start))[0];
  if (next) return { line: t(Number(next.start) <= now ? (bath ? 'Ждём гостей, бронь {when}' : 'Ждём гостя, заезд {when}') : bath ? 'Гости {when}' : 'Заезд {when}', { when: when(Number(next.start), now) }), busy: false, requests };
  return { line: t('Свободно, броней впереди нет'), busy: false, requests };
}

// Taken now, for the owner's top plate «{a} из {b} заняты» (MapHome.tsx): guests inside, from the check-in to the checkout.
// A stay whose time has come but who was not let in yet is not «гости в доме» (owner audit 2026-12-04, 5).
export function takenNow(propertyId: string, bookings: Row[], now = Date.now() / 1000) {
  void now;
  return bookings.some(b => {
    const terms = (b.terms || {}) as Row;
    return b.property_id === propertyId && b.status === 'confirmed' && !terms.actual_checkout && !!terms.actual_checkin;
  });
}

// The state of the home itself with its cleanings (owner audit 2026-12-04, 5): the server says «Требует проверки» both for
// a new place nobody marked ready and for a cleaning waiting for the owner's acceptance; the cleaning says which it is.
export function homeState(propertyId: string, code: string, label: string, jobs: Row[], now = Date.now() / 1000) {
  const own = jobs.filter(j => j.property_id === propertyId && j.status !== 'cancelled');
  if (own.some(j => j.status === 'submitted')) return t('Уборка на приёмке');
  if (own.some(j => j.status === 'in_progress')) return t('На уборке');
  if (code !== 'inspection' && code !== 'awaiting_cleaning') return label;
  const next = own.filter(j => ['open', 'assigned'].includes(String(j.status)) && Number(j.end) > now).sort((a, b) => Number(a.start) - Number(b.start))[0];
  if (next) return t('Ждёт уборки · {when}', { when: when(Number(next.start), now) });
  return code === 'inspection' ? t('Не отмечено готовым') : label;
}

// A place cleaned by its own staff (a bath, a hotel) after its guests left (Q-401): no cleaner will make it ready, so it
// stays «Ожидает уборки» until the owner marks it. Those places, so the feed and the pin ask for it instead of «Готово ✓».
export function staffCleanups(places: Row[], bookings: Row[], jobs: Row[], now = Date.now() / 1000): Row[] {
  return places.filter(p => {
    if (!Number(p.own_staff)) return false;
    if (String(((p.display_status || {}) as Row).code || '') !== 'awaiting_cleaning') return false;
    if (jobs.some(j => j.property_id === p.id && ['open', 'assigned', 'in_progress', 'submitted'].includes(String(j.status)))) return false;
    return bookings.some(b => b.property_id === p.id && (b.status === 'completed' || b.status === 'confirmed' && !!((b.terms || {}) as Row).actual_checkout) && Number(b.end) > now - 2 * 86400 && Number(b.start) < now);
  });
}

export type PlaceMark = { label: string; tone: 'request' | 'unpaid' | 'booked'; tail: string };
const clock = (v: number, now: number) => day(v) === day(now) ? time(v) : when(v, now);

// The owner's status of an object with its bookings (owner's report 2026-12-02: after a guest booked, the list and the
// card under the map still said «Готово к заселению» while the owner waited for the payment). The physical state of the
// home (ready, cleaning, guests inside) comes from the server; this is what the bookings add to it: an open request
// with the time to answer, or the nearest booking not yet moved into, with its payment first, as the plate is short.
// Guests inside are said by the server («Проживают гости»), so a stay already checked into gives nothing here.
export function placeMark(propertyId: string, bookings: Row[], now = Date.now() / 1000, venue = false): PlaceMark | null {
  const terms = (b: Row) => (b.terms || {}) as Row;
  const own = bookings.filter(b => b.property_id === propertyId);
  if (own.some(b => b.status === 'confirmed' && terms(b).actual_checkin && !terms(b).actual_checkout)) return null;
  const ask = own.filter(b => b.status === 'requested' && Number(b.expires_at) > now && Number(b.end) > now).sort((a, b) => Number(a.expires_at) - Number(b.expires_at))[0];
  if (ask) return { label: t('Заявка · ответить до {time}', { time: clock(Number(ask.expires_at), now) }), tone: 'request', tail: t('заявка') };
  const next = own.filter(b => b.status === 'confirmed' && !terms(b).actual_checkout && Number(b.end) > now).sort((a, b) => Number(a.start) - Number(b.start))[0];
  if (!next) return null;
  const tail = t(venue ? 'бронь на {when}' : 'заезд {when}', { when: clock(Number(next.start), now) });
  const mark = (head: string, tone: PlaceMark['tone']): PlaceMark => ({ label: t(head) + ' · ' + tail, tone, tail });
  // The guest said «Я оплатил» for the stay or the deposit: the owner checks the transfer. Then what is due now: before
  // the arrival only a prepayment, from 15 minutes before it the stay and the deposit (lib/prepay.ts). Nothing due and the
  // stay verified: paid; nothing due yet: booked, the guest pays at the arrival.
  if ((terms(next).payment_reported_at && next.payment_status !== 'owner_verified') || (terms(next).deposit_reported_at && terms(next).deposit_status === 'pending')) return mark('Проверьте оплату', 'unpaid');
  const due = dueNow(next, now);
  if ((next.payment_status === 'owner_verified' ? due.deposit : due.sum) > 0) return mark('Ждёт оплаты', 'unpaid');
  if (next.payment_status === 'owner_verified') return mark('Оплачено', 'booked');
  return mark('Забронировано', 'booked');
}

// One line for the owner: the bookings first when the object is ready (a booked home is not just «Готово к заселению»),
// the state of the home first when it is not (cleaning, repair), with the booking after it.
export function ownerPlaceLine(state: string, code: string, mark: PlaceMark | null) {
  if (!mark || code === 'draft' || code === 'occupied') return state;
  return code === 'ready' ? mark.label : state + ' · ' + mark.tail;
}

// A home that is not marked ready while guests arrive within `hours` (owner audit 2026-12-07, Q-019): the owner's line
// under «Сейчас» says it instead of «Всё по плану». `places` are the owner's objects with the server's display_status.
export function unreadyArrival(places: Row[], bookings: Row[], now = Date.now() / 1000, hours = 6, jobs: Row[] = []): { property: Row; start: number } | null {
  const terms = (b: Row) => (b.terms || {}) as Row;
  let best: { property: Row; start: number } | null = null;
  for (const p of places) {
    const code = String(((p.display_status || {}) as Row).code || '');
    if (code !== 'inspection' && code !== 'awaiting_cleaning') continue;
    for (const b of bookings) {
      if (b.property_id !== p.id || b.status !== 'confirmed' || terms(b).actual_checkin) continue;
      const start = Number(b.start);
      // A cleaner is on the cleaning before this arrival (Q-413): the report, not the owner's own «готово», makes the
      // home ready. A cleaning after these guests leave does not count.
      if (jobs.some(j => j.property_id === p.id && ['assigned', 'in_progress', 'submitted'].includes(String(j.status)) && Number(j.start) < start)) continue;
      if (start + 3600 < now || start - now > hours * 3600) continue;
      if (!best || start < best.start) best = { property: p, start };
    }
  }
  return best;
}
export const arrivalClock = (v: number, now: number) => clock(v, now);
