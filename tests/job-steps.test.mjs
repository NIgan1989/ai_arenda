import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { load } from './helpers/platform.mjs';

const { cleanerStep, ownerJobStep, cleanerLine } = await load('job-steps');
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const me = 'cleaner-1';

test('the cleaner has one step a cleaning: answer, start, report', () => {
  assert.equal(cleanerStep({ status: 'open' }, undefined, me)?.id, 'apply');
  assert.equal(cleanerStep({ status: 'open' }, { status: 'pending' }, me), null, 'an answer already sent waits for the owner');
  assert.equal(cleanerStep({ status: 'open' }, { status: 'rejected', owner_rejected: 1 }, me), null, 'the owner\'s «no» is final (Q-377)');
  assert.equal(cleanerStep({ status: 'open' }, { status: 'rejected', owner_rejected: 0 }, me)?.id, 'apply', 'a reset by a new time is not the owner\'s «no»');
  assert.equal(cleanerStep({ status: 'open' }, { status: 'withdrawn' }, me)?.id, 'apply');
  assert.equal(cleanerStep({ status: 'assigned', assigned_to: me }, undefined, me), null, 'the guest has not left yet');
  assert.equal(cleanerStep({ status: 'assigned', assigned_to: me, checkout_confirmed: 1 }, undefined, me)?.label, 'Начать уборку');
  assert.equal(cleanerStep({ status: 'in_progress', assigned_to: me }, undefined, me)?.label, 'Сдать отчёт');
  assert.equal(cleanerStep({ status: 'submitted', assigned_to: me }, undefined, me), null);
  assert.equal(cleanerStep({ status: 'in_progress', assigned_to: 'someone-else' }, undefined, me), null);
  assert.equal(cleanerStep(null, undefined, me), null);
});

test('the owner chooses among the answers and accepts the report', () => {
  assert.equal(ownerJobStep({ status: 'open' }, 0), null);
  assert.equal(ownerJobStep({ status: 'open' }, 1)?.label, 'Выбрать исполнителя');
  assert.equal(ownerJobStep({ status: 'open' }, 3)?.label, 'Выбрать исполнителя · 3');
  assert.equal(ownerJobStep({ status: 'submitted' }, 0)?.id, 'accept');
  assert.equal(ownerJobStep({ status: 'in_progress' }, 0), null);
});

test('a stop of the day says what it waits for', () => {
  assert.equal(cleanerLine({ status: 'assigned' }), 'Ждём выезда гостя');
  assert.equal(cleanerLine({ status: 'assigned', checkout_confirmed: true }), 'Гость выехал, можно начинать');
  assert.equal(cleanerLine({ status: 'in_progress' }), 'Уборка идёт, подготовьте отчёт');
  assert.equal(cleanerLine({ status: 'submitted' }), 'На приёмке у владельца');
  assert.equal(cleanerLine({ status: 'completed', checkout_confirmed: true }), 'Принята · ждёт оплаты');
  assert.equal(cleanerLine({ status: 'completed', settled_at: 1 }), 'Принята · проверьте перевод');
  assert.equal(cleanerLine({ status: 'completed', settled_at: 1, payment_received_at: 2 }), 'Принята · оплачено');
});

test('the map of the app takes the cleaner\'s step from the shared rule', () => {
  const app = read('mobile/src/MapHome.tsx');
  assert.match(app, /cleanerStep\(j,undefined,userId,clock\)/);
  // «Начать уборку» on the map opens the job, where the start is a swipe (cleaner audit 2026-12-02).
  assert.match(app, /step\?\.id==='start'\?<DarkButton title=\{step\.label\} onPress=\{\(\)=>onOpenProcess\('job',j\.id\)\}/);
});

test('Q-642: no «Начать уборку» earlier than an hour before the job, the line says from when', () => {
  const clock = Date.UTC(2026, 11, 22, 5, 0) / 1000; // 10:00 Almaty
  const job = { status: 'assigned', assigned_to: me, checkout_confirmed: 1, booking_id: null, start: clock + 86400 + 5.5 * 3600 }; // завтра 15:30
  assert.equal(cleanerStep(job, undefined, me, clock), null);
  assert.equal(cleanerLine(job, clock), 'Начать можно с завтра 14:30');
  const soon = { ...job, start: clock + 1800 };
  assert.equal(cleanerStep(soon, undefined, me, clock)?.id, 'start');
  assert.equal(cleanerStep(job, undefined, me)?.id, 'start', 'without the clock the old answer stays');
  assert.doesNotMatch(read('mobile/App.tsx'), /clock<j\.start-3600\)&&\{title:tr\('Начать уборку'\)/);
});

test('Q-625: a bath, a hall or a box has its own report points, without bed linen and kitchen', async () => {
  const { VENUE_ITEMS } = await load('cleaning-report');
  for (const list of Object.values(VENUE_ITEMS)) {
    assert.ok(list.length >= 4 && list.length <= 12);
    assert.ok(!list.some(v => /бельё|кухн/i.test(v)));
  }
  const app = read('mobile/App.tsx');
  assert.match(app, /VENUE_ITEMS\[kindCategory\(type\)\]/);
  assert.match(app, /!Object\.values\(VENUE_ITEMS\)\.includes\(items\)/, 'sent as plain ticks, the server takes 4 to 12');
});
