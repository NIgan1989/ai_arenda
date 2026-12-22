import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPure} from './helpers/pure.mjs';

const {placeNow, takenNow, placeMark, ownerPlaceLine, homeState} = await loadPure('mobile/src/own-place.ts', 'lib/prepay.ts', 'lib/checkin-window.ts');
// 15 November 2026, 12:00 in Almaty (UTC+5).
const now = Date.UTC(2026, 10, 15, 7, 0) / 1000, h = 3600;

test('guests inside: until when', () => {
  const r = placeNow('p1', [{property_id: 'p1', status: 'confirmed', start: now - 2 * h, end: now + 22 * h, terms: {actual_checkin: now - h}}], now);
  assert.equal(r.busy, true);
  assert.equal(r.line, 'Гости до завтра 10:00');
});

test('the next arrival, today, and requests counted', () => {
  const r = placeNow('p1', [
    {property_id: 'p1', status: 'confirmed', start: now + 2 * h, end: now + 26 * h},
    {property_id: 'p1', status: 'requested', start: now + 50 * h, end: now + 70 * h},
    {property_id: 'p2', status: 'confirmed', start: now - h, end: now + h}
  ], now);
  assert.equal(r.busy, false);
  assert.equal(r.line, 'Заезд сегодня 14:00');
  assert.equal(r.requests, 1);
});

test('free when every booking is over or cancelled', () => {
  const r = placeNow('p1', [
    {property_id: 'p1', status: 'confirmed', start: now - 30 * h, end: now - 6 * h},
    {property_id: 'p1', status: 'cancelled', start: now + h, end: now + 5 * h}
  ], now);
  assert.equal(r.line, 'Свободно, броней впереди нет');
});

test('a guest past the planned end is still inside; a missed arrival is awaited', () => {
  const late = placeNow('p1', [{property_id: 'p1', status: 'confirmed', start: now - 26 * h, end: now - 2 * h, terms: {actual_checkin: now - 25 * h}}], now);
  assert.equal(late.busy, true);
  assert.equal(late.line, 'Гости ещё не выехали, выезд был сегодня 10:00');
  const waiting = placeNow('p1', [{property_id: 'p1', status: 'confirmed', start: now - h, end: now + 20 * h}], now);
  assert.equal(waiting.busy, false);
  assert.equal(waiting.line, 'Ждём гостя, заезд сегодня 11:00');
  const gone = placeNow('p1', [{property_id: 'p1', status: 'confirmed', start: now - 26 * h, end: now - 2 * h, terms: {actual_checkin: now - 25 * h, actual_checkout: now - 3 * h}}], now);
  assert.equal(gone.line, 'Свободно, броней впереди нет');
});

test('taken now: a guest inside, not a stay not let in yet or a later arrival', () => {
  const b = (o) => ({property_id: 'p1', status: 'confirmed', start: now - h, end: now + 20 * h, ...o});
  assert.equal(takenNow('p1', [b({})], now), false);
  assert.equal(takenNow('p1', [b({terms: {actual_checkin: now - 60}})], now), true);
  assert.equal(takenNow('p1', [b({start: now - 26 * h, end: now - 2 * h, terms: {actual_checkin: now - 25 * h}})], now), true);
  assert.equal(takenNow('p1', [b({start: now + 2 * h, end: now + 26 * h})], now), false);
  assert.equal(takenNow('p1', [b({status: 'requested'})], now), false);
  assert.equal(takenNow('p1', [b({terms: {actual_checkin: now - h, actual_checkout: now - 60}})], now), false);
  assert.equal(takenNow('p2', [b({})], now), false);
});

test('the owner sees a request, a booking and its payment instead of «Готово к заселению»', () => {
  const b = (o) => ({property_id: 'p1', status: 'confirmed', start: now + 2 * h, end: now + 26 * h, amount: 10000, payment_status: 'unpaid', ...o});
  // A request holds the time until the owner answers.
  assert.equal(placeMark('p1', [b({status: 'requested', expires_at: now + 15 * 60})], now).label, 'Заявка · ответить до 12:15');
  assert.equal(placeMark('p1', [b({status: 'requested', expires_at: now - 60})], now), null);
  // Paid in advance (a booking without a share is paid in full), at the arrival, reported, verified.
  assert.deepEqual(placeMark('p1', [b({})], now), {label: 'Ждёт оплаты · заезд 14:00', tone: 'unpaid', tail: 'заезд 14:00'});
  assert.equal(placeMark('p1', [b({terms: {prepay_percent: 0}})], now).label, 'Забронировано · заезд 14:00');
  assert.equal(placeMark('p1', [b({terms: {prepay_percent: 0}, start: now + 10 * 60})], now).label, 'Ждёт оплаты · заезд 12:10');
  assert.equal(placeMark('p1', [b({terms: {prepay_percent: 0}})], now, true).label, 'Забронировано · бронь на 14:00');
  assert.equal(placeMark('p1', [b({terms: {payment_reported_at: now - 60}})], now).label, 'Проверьте оплату · заезд 14:00');
  assert.deepEqual(placeMark('p1', [b({payment_status: 'owner_verified', start: now + 26 * h, end: now + 50 * h})], now).label, 'Оплачено · заезд завтра 14:00');
  // A deposit reported after the stay was paid is checked; a deposit due at the door is awaited (Codex on PR #342).
  const paid = {payment_status: 'owner_verified', start: now + 10 * 60, terms: {paid_amount: 10000, deposit: 5000, deposit_status: 'pending'}};
  assert.equal(placeMark('p1', [b({...paid, terms: {...paid.terms, deposit_reported_at: now - 60}})], now).label, 'Проверьте оплату · заезд 12:10');
  assert.equal(placeMark('p1', [b(paid)], now).label, 'Ждёт оплаты · заезд 12:10');
  assert.equal(placeMark('p1', [b({...paid, terms: {...paid.terms, deposit_status: 'owner_verified'}})], now).label, 'Оплачено · заезд 12:10');
  // Guests inside, cancelled or someone else's booking: nothing added.
  assert.equal(placeMark('p1', [b({terms: {actual_checkin: now - 60}})], now), null);
  assert.equal(placeMark('p1', [b({status: 'cancelled'}), b({property_id: 'p2'})], now), null);
  // The line: the booking replaces «Готово к заселению», follows a home not ready, and stays out of a draft.
  const mark = placeMark('p1', [b({})], now);
  assert.equal(ownerPlaceLine('Готово к заселению', 'ready', mark), 'Ждёт оплаты · заезд 14:00');
  assert.equal(ownerPlaceLine('Ожидает уборки', 'awaiting_cleaning', mark), 'Ожидает уборки · заезд 14:00');
  assert.equal(ownerPlaceLine('Черновик', 'draft', mark), 'Черновик');
  assert.equal(ownerPlaceLine('Готово к заселению', 'ready', null), 'Готово к заселению');
});

test('the home with its cleanings: on acceptance, waiting for a cleaning, not marked ready', () => {
  const j = (o) => ({property_id: 'p1', status: 'assigned', start: now + 2 * h, end: now + 3 * h, ...o});
  assert.equal(homeState('p1', 'inspection', 'Требует проверки', [j({status: 'submitted'})], now), 'Уборка на приёмке');
  assert.equal(homeState('p1', 'cleaning', 'На уборке', [j({status: 'in_progress'})], now), 'На уборке');
  assert.match(homeState('p1', 'awaiting_cleaning', 'Ожидает уборки', [j({})], now), /^Ждёт уборки · /);
  assert.equal(homeState('p1', 'inspection', 'Требует проверки', [], now), 'Не отмечено готовым');
  assert.equal(homeState('p1', 'ready', 'Готово к заселению', [j({status: 'cancelled'})], now), 'Готово к заселению');
});

test('a home not marked ready with guests arriving within 6 hours (Q-019)', async () => {
  const {unreadyArrival} = await loadPure('mobile/src/own-place.ts', 'lib/prepay.ts', 'lib/checkin-window.ts');
  const places = [{id: 'p1', display_status: {code: 'inspection'}}, {id: 'p2', display_status: {code: 'ready'}}];
  const soon = [{property_id: 'p1', status: 'confirmed', start: now + 2 * h, end: now + 26 * h}, {property_id: 'p2', status: 'confirmed', start: now + h, end: now + 5 * h}];
  assert.equal(unreadyArrival(places, soon, now)?.property.id, 'p1');
  assert.equal(unreadyArrival(places, [{...soon[0], start: now + 8 * h}], now), null);
  assert.equal(unreadyArrival(places, [{...soon[0], terms: {actual_checkin: now}}], now), null);
  // Q-413: a cleaner assigned to the place makes it ready by the report, so the owner is not asked.
  assert.equal(unreadyArrival(places, soon, now, 6, [{property_id: 'p1', status: 'assigned', start: now}]), null);
  assert.equal(unreadyArrival(places, soon, now, 6, [{property_id: 'p1', status: 'completed', start: now}])?.property.id, 'p1');
  // The cleaning after these guests leave does not make the home ready for them.
  assert.equal(unreadyArrival(places, soon, now, 6, [{property_id: 'p1', status: 'assigned', start: now + 26 * h}])?.property.id, 'p1');
});

test('Q-401: a place of its own staff after its guests waits for the owner to mark it ready', async () => {
  const {staffCleanups} = await loadPure('mobile/src/own-place.ts', 'lib/prepay.ts', 'lib/checkin-window.ts');
  const now = 1_800_000_000, bath = {id: 'b', own_staff: 1, display_status: {code: 'awaiting_cleaning'}};
  const left = {property_id: 'b', status: 'completed', start: now - 7200, end: now - 3600};
  assert.deepEqual(staffCleanups([bath], [left], [], now).map(p => p.id), ['b']);
  assert.deepEqual(staffCleanups([{...bath, display_status: {code: 'ready'}}], [left], [], now), [], 'already marked');
  assert.deepEqual(staffCleanups([{...bath, own_staff: 0}], [left], [], now), [], 'a cleaner makes it ready');
  assert.deepEqual(staffCleanups([bath], [left], [{property_id: 'b', status: 'assigned'}], now), [], 'a cleaning is on its way');
  assert.deepEqual(staffCleanups([bath], [{...left, end: now - 5 * 86400}], [], now), [], 'long ago');
});
