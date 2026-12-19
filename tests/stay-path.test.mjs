import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './helpers/platform.mjs';

// The tester of 2026-11-29 did not know what comes after «Забронировать» and got no answer to «где взять ключи».
const now = 1_800_000_000;
const states = steps => steps.map(s => s.id + ':' + s.state).join(' ');

test('a request shows the whole way, the owner\'s answer first', async () => {
  const {stayPath} = await load('stay-path');
  const steps = stayPath({status: 'requested', start: now + 86400, end: now + 2 * 86400, expires_at: now + 600, terms: {prepay_percent: 0}}, now);
  assert.equal(states(steps), 'request:now pay:next checkin:next');
  // The minutes are on the timer above the steps (guest audit 2026-12-02): the step does not repeat them.
  assert.match(steps[0].note, /15 минут/);
});

test('a confirmed booking paid at the door: the payment with the keys, then the check-in', async () => {
  const {stayPath} = await load('stay-path');
  const b = {status: 'confirmed', start: now + 7200, end: now + 86400, payment_status: 'unpaid', terms: {prepay_percent: 0, deposit: 5000, deposit_status: 'pending'}};
  assert.equal(states(stayPath(b, now)), 'request:done pay:now checkin:next');
  assert.match(stayPath(b, now)[1].note, /на месте: номер Kaspi владельца откроется здесь за 15 минут/);
  assert.match(stayPath(b, now + 7200)[1].note, /номеру из этой карточки/);
  const paid = {...b, payment_status: 'owner_verified', terms: {...b.terms, deposit_status: 'owner_verified'}};
  assert.equal(states(stayPath(paid, now + 7200)), 'request:done pay:done checkin:now');
  assert.deepEqual(stayPath({...paid, terms: {...paid.terms, actual_checkin: now}}, now + 7300), []);
});

test('a prepayment is the step right after the confirmation', async () => {
  const {stayPath} = await load('stay-path');
  const b = {status: 'confirmed', start: now + 86400, end: now + 2 * 86400, payment_status: 'unpaid', terms: {prepay_percent: 30}};
  assert.equal(states(stayPath(b, now)), 'request:done pay:now checkin:next');
  // Codex on #317: a 30% prepayment the owner confirmed leaves payment_status «unpaid» until the rest is paid.
  const prepaid = {...b, amount: 20000, terms: {...b.terms, paid_amount: 6000}};
  assert.match(stayPath(prepaid, now)[1].note, /Предоплата получена.*на месте/);
  assert.match(stayPath({...prepaid, terms: {...prepaid.terms, paid_amount: 3000}}, now)[1].note, /Предоплата 30%/);
});

test('«где взять ключи» is answered from the booking and its way of check-in', async () => {
  const {keysQuestion, keysAnswer, stayQuestions} = await load('stay-path');
  for (const q of ['Где взять ключи?', 'как попасть в квартиру', 'Код от домофона какой?']) assert.ok(keysQuestion(q), q);
  for (const q of ['Ключи где?', 'а ключ от сейфа']) assert.ok(keysQuestion(q), q);
  for (const q of ['Хочу квартиру на завтра', 'Сколько стоит?', 'Что включено в стоимость?', 'Включена ли уборка?', 'Как войти в аккаунт?']) assert.ok(!keysQuestion(q), q);
  const when = () => '30 ноября, 14:00';
  assert.match(keysAnswer({status: 'confirmed', title: 'Студия', start: now}, 'lockbox', when), /Студия.*Ключи в сейфе\. Код — в «Как заселиться»\. Она откроется/s);
  assert.match(keysAnswer({status: 'requested', title: 'Студия', start: now}, 'meet', when), /подтверждает заявку/);
  assert.match(keysAnswer(null, '', when), /после того, как подтвердит бронь/);
  const faq = stayQuestions({policy: {deposit: 10000, prepay_percent: 0}, details: {checkinMethod: 'smartlock'}});
  assert.equal(faq.length, 5);
  assert.match(faq.map(x => x.a).join(' '), /кодовый замок/);
  assert.match(faq.map(x => x.a).join(' '), /10 000 ₸/);
});

test('the AI administrator answers «где взять ключи» from the guest\'s booking at once, without a model', async () => {
  const {fixture} = await import('./helpers/platform.mjs');
  const f = await fixture();
  try {
    const original = globalThis.fetch;let called = 0;globalThis.fetch = async () => {called++;throw new Error('no model');};
    try {
      const reply = await f.guest.chat({role: 'guest', text: 'Где взять ключи?'});
      assert.equal(reply.mode, 'scenario');
      assert.equal(reply.fromAccount, true);
      assert.match(reply.text, /Test apartment/);
      assert.match(reply.text, /ключ/i);
      assert.doesNotMatch(reply.text, /PRIVATE|адрес:/i);
      assert.equal(reply.screen, 'bookings');
      assert.equal(called, 0);
    } finally {globalThis.fetch = original;}
  } finally {f.db.close();}
});

test('the steps say plainly how to pay and where the keys come from (tester 2026-12-01, guest audit 2026-12-02)', async () => {
  const {stayPath, stayQuestions} = await load('stay-path');
  const asked = stayPath({status: 'requested', start: now + 86400, end: now + 2 * 86400, expires_at: now + 600, terms: {prepay_percent: 0, deposit: 5000}}, now);
  assert.equal(asked[1].title, 'Оплата и ключи');
  assert.match(asked[1].note, /платить не нужно/);
  assert.match(asked[1].note, /Карту привязывать не нужно/);
  assert.match(asked[1].note, /Депозит 5 000 ₸ переводите владельцу вместе с оплатой/);
  assert.match(asked[1].note, /«Как заселиться» с ключами/);
  assert.doesNotMatch(asked.map(s => s.note).join(' '), /реквизит|отдаёте|квартир|за час до/i);
  const due = stayPath({status: 'confirmed', start: now + 86400, end: now + 2 * 86400, payment_status: 'unpaid', terms: {prepay_percent: 100}}, now);
  assert.match(due[1].note, /номеру из этой карточки.*«Я оплатил»/);
  const told = stayPath({status: 'confirmed', start: now + 86400, end: now + 2 * 86400, payment_status: 'unpaid', terms: {prepay_percent: 100, payment_reported_at: now}}, now);
  assert.doesNotMatch(told[1].note, /Карту привязывать/);
  // The page of a home says the same as the card: when to pay, the deposit, the keys.
  const faq = stayQuestions({policy: {prepay_percent: 0, deposit: 5000}, details: {checkinMethod: 'lockbox'}}).map(x => x.a).join(' ');
  assert.match(faq, /номер Kaspi владельца откроется в карточке брони за 15 минут/);
  assert.match(faq, /Депозит 5 000 ₸ переводите владельцу вместе с оплатой/);
  assert.doesNotMatch(faq, /в чате брони перед заездом|за час до/);
});
