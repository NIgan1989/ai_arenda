import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPure} from './helpers/pure.mjs';

const {dayRoute, progress, cleanerPin, routeLines, routeSummary, shownJobs} = await loadPure('mobile/src/cleaner-map.ts', 'mobile/src/owner-map.ts', 'lib/stay-words.ts');
const {lineOrigin} = await loadPure('mobile/src/map-motion.ts');

// 2026-11-13 10:00 in Kazakhstan (UTC+5).
const now = Date.UTC(2026, 10, 13, 5) / 1000;
const at = (hour, minute = 0, days = 0) => Date.UTC(2026, 10, 13 + days, hour - 5, minute) / 1000;
const job = (id, status, start, end, extra = {}) => ({id, status, start, end, assigned_to: 'me', fee: 5000, ...extra});

test('the day route puts the cleaning under way first, then today by time, without tomorrow or other people', () => {
  const jobs = [
    job('late', 'assigned', at(15), at(18)),
    job('early', 'assigned', at(11), at(14)),
    job('now', 'in_progress', at(9), at(12)),
    job('tomorrow', 'assigned', at(11, 0, 1), at(14, 0, 1)),
    job('done', 'submitted', at(8), at(10)),
    job('other', 'assigned', at(12), at(15), {assigned_to: 'someone'}),
    job('overdue', 'assigned', at(8), at(9, 30))
  ];
  assert.deepEqual(dayRoute(jobs, 'me', now).map(s => [s.id, s.order]), [['now', 1], ['early', 2], ['late', 3]]);
});

test('progress runs from the start of the cleaning to the end of its window', () => {
  assert.equal(progress(at(9), at(11), now), 0.5);
  assert.equal(progress(at(9), at(9, 30), now), 1);
  assert.equal(progress(null, at(11), now), undefined);
  assert.equal(progress(at(11), at(10), now), undefined);
});

test('a job pin says what to do now', () => {
  const stop = {id: 'a', order: 2, start: at(11), end: at(14), status: 'assigned'};
  assert.deepEqual(cleanerPin(job('a', 'assigned', at(11), at(14)), stop, now, false), {label: '11:00', tone: 'offer', order: 2});
  assert.deepEqual(cleanerPin(job('a', 'assigned', at(9), at(14), {checkout_confirmed: false}), {...stop, start: at(9)}, now, false), {label: 'Ждём выезда', tone: 'offer', order: 2});
  assert.deepEqual(cleanerPin(job('a', 'assigned', at(9, 50), at(14), {checkout_confirmed: true}), {...stop, start: at(9, 50)}, now, false), {label: 'Начинайте', tone: 'offer', order: 2});
  // A quarter of an hour late with the flat free, or past the deadline: the pin turns red.
  assert.deepEqual(cleanerPin(job('a', 'assigned', at(9), at(14), {checkout_confirmed: true}), {...stop, start: at(9)}, now, false), {label: 'Пора начинать', tone: 'alert', order: 2});
  assert.deepEqual(cleanerPin(job('a', 'in_progress', at(7), at(9, 30), {started_at: at(7)}), {...stop, order: 1}, now, false), {label: 'Срок вышел', tone: 'alert', order: 1});
  // An assigned job nobody started, past its window: the route has dropped it, the pin still warns.
  assert.deepEqual(cleanerPin(job('a', 'assigned', at(7), at(9, 30), {checkout_confirmed: true}), undefined, now, false), {label: 'Срок вышел', tone: 'alert'});
  assert.deepEqual(cleanerPin(job('a', 'in_progress', at(9), at(11), {started_at: at(9)}), {...stop, order: 1}, now, false), {label: 'Уборка до 11:00', tone: 'active', order: 1, progress: 0.5});
  assert.deepEqual(cleanerPin(job('a', 'submitted', at(8), at(10)), undefined, now, false), {label: 'На приёмке', tone: 'booking'});
  // Queue Q-596: an accepted cleaning waits for the transfer, then is done; it never shows the open job's price again.
  assert.deepEqual(cleanerPin({...job('b', 'completed', at(8), at(10)), fee: 3000}, undefined, now, false), {label: 'Ждём перевод', tone: 'booking'});
  // Q-663: the owner marked the transfer, the cleaner has not confirmed it: not «Готово» yet.
  assert.deepEqual(cleanerPin({...job('c', 'completed', at(8), at(10)), fee: 3000, settled_at: now}, undefined, now, false), {label: 'Проверьте оплату', tone: 'pending'});
  assert.deepEqual(cleanerPin({...job('c', 'completed', at(8), at(10)), fee: 3000, settled_at: now, payment_received_at: now}, undefined, now, false), {label: 'Готово', tone: 'job'});
  assert.deepEqual(cleanerPin(job('a', 'assigned', at(11, 0, 1), at(14, 0, 1)), undefined, now, false), {label: 'завтра 11:00', tone: 'offer'});
  assert.deepEqual(cleanerPin(job('a', 'open', at(11), at(14)), undefined, now, true), {label: 'Отклик ✓', tone: 'job'});
  assert.deepEqual(cleanerPin(job('a', 'open', at(11), at(14), {fee: 3000}), undefined, now, false), {label: '3 000 ₸', tone: 'home', plain: true, rank: 997000});
});

test('the route joins the stops in order and has no search point', () => {
  const lines = routeLines([[76.9, 52.28], null, [76.95, 52.3], [76.97, 52.31]]);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map(l => [l.from, l.to, l.tone]), [[[76.9, 52.28], [76.95, 52.3], 'route'], [[76.95, 52.3], [76.97, 52.31], 'route']]);
  assert.equal(new Set(lines.map(l => l.key)).size, 2);
  assert.equal(lineOrigin(lines), null);
  assert.deepEqual(lineOrigin([{key: 'beam:a', from: [1, 2], to: [3, 4], tone: 'ask'}]), [1, 2]);
});

test('the route summary counts cleanings, kilometres and pay', () => {
  assert.equal(routeSummary([]), '');
  assert.equal(routeSummary([{fee: 5000, point: [76.9, 52.28]}]), '1 уборка · 5 000 ₸');
  const text = routeSummary([{fee: 5000, point: [76.9, 52.28]}, {fee: 4500, point: [76.95, 52.3]}, {fee: 4000, point: null}]);
  assert.equal(text, "3 уборки · 4,1 км · 13 500 ₸");
});

const pick = await loadPure('mobile/src/cleaner-map.ts', 'mobile/src/owner-map.ts', 'lib/stay-words.ts');

test('a job that overlaps the person\'s own cleaning is found, other people and finished work are not', () => {
  const jobs = [
    job('mine', 'assigned', at(17), at(18, 30)),
    job('done', 'completed', at(12), at(13)),
    job('theirs', 'assigned', at(14), at(15), {assigned_to: 'someone'}),
  ];
  assert.equal(pick.clashOf({id: 'x', start: at(18), end: at(19)}, jobs, 'me')?.id, 'mine');
  assert.equal(pick.clashOf({id: 'x', start: at(18, 30), end: at(19)}, jobs, 'me'), undefined);
  assert.equal(pick.clashOf({id: 'x', start: at(12), end: at(13)}, jobs, 'me'), undefined);
  assert.equal(pick.clashOf({id: 'x', start: at(14), end: at(15)}, jobs, 'me'), undefined);
});

test('the best job is near and soon, the money only breaks a tie; the list sorts three ways', () => {
  const far = {id: 'far', start: at(11), fee: 9000}, near = {id: 'near', start: at(15), fee: 3000}, nearSoon = {id: 'nearSoon', start: at(12), fee: 2500};
  const metres = j => ({far: 6000, near: 800, nearSoon: 1500})[j.id];
  assert.equal(pick.bestJob([far, near, nearSoon], metres).id, 'nearSoon');
  assert.equal(pick.bestJob([far, near], () => null).id, 'far');
  assert.deepEqual(pick.sortJobs([far, near, nearSoon], 'near', metres).map(j => j.id), ['near', 'nearSoon', 'far']);
  assert.deepEqual(pick.sortJobs([far, near, nearSoon], 'fee', metres).map(j => j.id), ['far', 'near', 'nearSoon']);
  assert.deepEqual(pick.sortJobs([far, near, nearSoon], 'soon', metres).map(j => j.id), ['far', 'nearSoon', 'near']);
});

test('days and distances are said shortly', () => {
  assert.deepEqual(pick.byDays([{start: at(11)}, {start: at(15)}, {start: at(9, 0, 1)}, {start: at(9, 0, 3)}], now).map(g => [g.title, g.jobs.length]), [['Сегодня', 2], ['Завтра', 1], ['16 ноября', 1]]);
  assert.equal(pick.clock(at(9, 5)), '09:05');
  assert.equal(pick.kmLabel(420), '400 м');
  assert.equal(pick.kmLabel(1240), '1,2 км');
  assert.equal(pick.kmLabel(14200), '14 км');
});

test('«Показать ещё» never hides a job of today (Q-644)', () => {
  const later = Array.from({length: 14}, (_, i) => job('l' + i, 'open', at(12, 0, 1 + (i % 3)), at(14, 0, 1 + (i % 3))));
  const today = Array.from({length: 9}, (_, i) => job('t' + i, 'open', at(11 + i), at(12 + i)));
  const sorted = [...later.slice(0, 6), ...today, ...later.slice(6)];
  const {shown, hidden} = shownJobs(sorted, now, 12);
  for (const j of today) assert.ok(shown.includes(j), j.id);
  assert.equal(shown.length, 12);
  assert.equal(hidden, 11);
  assert.deepEqual(shown.map(j => j.id), sorted.filter(j => shown.includes(j)).map(j => j.id));
  const all = shownJobs(sorted, now, 40);
  assert.equal(all.hidden, 0);
});
