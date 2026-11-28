import {L} from './i18n';
// Слова брони по виду объекта. В жильё заезжают и из него выезжают, в баню приходят на несколько часов,
// в зале проходит мероприятие. Шаги брони одни и те же (lib/guest-trips.ts, lib/owner-steps.ts), меняются только слова.
// Списки типов повторяют категории bath и banquet из lib/listings.ts: файл остаётся без зависимостей, его читает и приложение.
const BATH = ['banya', 'sauna'], HALL = ['banquet', 'cafe'];
// «Досуг», «Спорт», «Авто» (lib/listings.ts categories, 2026-11-28): one comes for a few hours, as to a bath, and the place is not heated.
const VISIT = ['loft', 'photostudio', 'meeting', 'karaoke_room', 'playroom', 'gazebo', 'quest', 'field', 'court', 'sporthall', 'billiard', 'gameclub', 'carwash', 'tires', 'carservice', 'detailing'];

export type StayWords = {
  arrive: string; arriveLow: string; arriveGen: string; arriveAcc: string;
  stay: string; leave: string; leaveLow: string; leaveGen: string; ofLeave: string; afterLeave: string;
  youIn: string; youAre: string; guestIn: string; aiIn: string; youInside: string; guestInside: string;
  leaveOk: string; aiOut: string; guestOut: string; canIn: string;
  iAmIn: string; swipeIn: string; swipeOut: string; swipeGuestOut: string;
  done: string; rate: string; rateBtn: string; ready: string; readyLow: string;
  ofArrive: string; arriveOk: string; leaveNotOk: string; notIn: string; notOut: string;
  waitArrive: string; untilLeave: string;
  // The owner's settings and the admin's check (thread «Формы под каждый тип», 2026-11-28): the place by its own word.
  place: string; placeLow: string; checked: string; unchecked: string; readyFor: string;
  arrivals: string; closeIn: string; openIn: string; extend: string; extendLine: string;
};

const HOME: StayWords = L({
  arrive: 'Заезд', arriveLow: 'заезд', arriveGen: 'заезда', arriveAcc: 'заселение',
  stay: 'Проживание', leave: 'Выезд', leaveLow: 'выезд', leaveGen: 'выезда', ofLeave: 'о выезде', afterLeave: 'после выезда',
  youIn: 'Вы заселились', youAre: 'Вы заселены', guestIn: 'Гость заселился', aiIn: 'ИИ заселил гостя', youInside: 'Вы в жилье', guestInside: 'Гость в жилье',
  leaveOk: 'Выезд подтверждён', aiOut: 'ИИ подтвердил выезд', guestOut: 'Гость выехал', canIn: 'Можно заселяться',
  iAmIn: 'Я заселился', swipeIn: 'я заселился', swipeOut: 'я выехал', swipeGuestOut: 'гость выехал',
  done: 'Проживание завершено', rate: 'Оцените проживание', rateBtn: 'Оценить проживание', ready: 'Жильё готово', readyLow: 'жильё убрано и готово',
  ofArrive: 'о заселении', arriveOk: 'Заселение подтверждено', leaveNotOk: 'Выезд пока не подтверждён', notIn: 'гость ещё не заселился', notOut: 'гость не выехал',
  waitArrive: 'Ожидаем заселения', untilLeave: 'До выезда',
  place: 'Жильё', placeLow: 'жильё', checked: 'Жильё проверено', unchecked: 'Жильё не проверено', readyFor: 'Готово к заселению',
  arrivals: 'заезды', closeIn: 'Закрыть заезды', openIn: 'Открыть заезды', extend: 'Продлевать проживание', extendLine: 'По просьбе гостя, если жильё свободно',
});
const BATH_RAW: StayWords = {
  arrive: 'Приход', arriveLow: 'приход', arriveGen: 'прихода', arriveAcc: 'приход',
  stay: 'Отдых', leave: 'Уход', leaveLow: 'уход', leaveGen: 'ухода', ofLeave: 'об уходе', afterLeave: 'после ухода',
  youIn: 'Вы на месте', youAre: 'Вы на месте', guestIn: 'Гость на месте', aiIn: 'ИИ отметил приход гостя', youInside: 'Вы отдыхаете', guestInside: 'Гость отдыхает',
  leaveOk: 'Уход подтверждён', aiOut: 'ИИ подтвердил уход', guestOut: 'Гость ушёл', canIn: 'Можно приходить',
  iAmIn: 'Я на месте', swipeIn: 'я на месте', swipeOut: 'мы ушли', swipeGuestOut: 'гость ушёл',
  done: 'Отдых завершён', rate: 'Оцените отдых', rateBtn: 'Оценить отдых', ready: 'Баня готова', readyLow: 'баня убрана и готова',
  ofArrive: 'о приходе', arriveOk: 'Приход подтверждён', leaveNotOk: 'Уход пока не подтверждён', notIn: 'гость ещё не пришёл', notOut: 'гость не ушёл',
  waitArrive: 'Ожидаем прихода', untilLeave: 'До ухода',
  place: 'Баня', placeLow: 'баня', checked: 'Баня проверена', unchecked: 'Баня не проверена', readyFor: 'Готова к приёму гостей',
  arrivals: 'брони', closeIn: 'Закрыть брони', openIn: 'Открыть брони', extend: 'Продлевать время', extendLine: 'По просьбе гостя, если баня свободна',
};
const BATH_WORDS: StayWords = L(BATH_RAW);
const VISIT_WORDS: StayWords = L({
  arrive: 'Приход', arriveLow: 'приход', arriveGen: 'прихода', arriveAcc: 'приход',
  stay: 'Время брони', leave: 'Уход', leaveLow: 'уход', leaveGen: 'ухода', ofLeave: 'об уходе', afterLeave: 'после ухода',
  youIn: 'Вы на месте', youAre: 'Вы на месте', guestIn: 'Гость на месте', aiIn: 'ИИ отметил приход гостя', youInside: 'Время брони идёт', guestInside: 'Гость на месте',
  leaveOk: 'Уход подтверждён', aiOut: 'ИИ подтвердил уход', guestOut: 'Гость ушёл', canIn: 'Можно приходить',
  iAmIn: 'Я на месте', swipeIn: 'я на месте', swipeOut: 'мы ушли', swipeGuestOut: 'гость ушёл',
  done: 'Бронь завершена', rate: 'Оцените место', rateBtn: 'Оценить место', ready: 'Место готово', readyLow: 'место убрано и готово',
  ofArrive: 'о приходе', arriveOk: 'Приход подтверждён', leaveNotOk: 'Уход пока не подтверждён', notIn: 'гость ещё не пришёл', notOut: 'гость не ушёл',
  waitArrive: 'Ожидаем прихода', untilLeave: 'До ухода',
  place: 'Место', placeLow: 'место', checked: 'Место проверено', unchecked: 'Место не проверено', readyFor: 'Готово к приёму гостей',
  arrivals: 'брони', closeIn: 'Закрыть брони', openIn: 'Открыть брони', extend: 'Продлевать время', extendLine: 'По просьбе гостя, если место свободно',
});
const HALL_WORDS: StayWords = L({
  arrive: 'Начало', arriveLow: 'начало', arriveGen: 'начала', arriveAcc: 'начало',
  stay: 'Мероприятие', leave: 'Окончание', leaveLow: 'окончание', leaveGen: 'окончания', ofLeave: 'об окончании', afterLeave: 'после мероприятия',
  youIn: 'Вы на месте', youAre: 'Вы на месте', guestIn: 'Гости на месте', aiIn: 'ИИ отметил начало', youInside: 'Мероприятие идёт', guestInside: 'Мероприятие идёт',
  leaveOk: 'Окончание подтверждено', aiOut: 'ИИ подтвердил окончание', guestOut: 'Гости ушли', canIn: 'Можно приходить',
  iAmIn: 'Мы на месте', swipeIn: 'мы на месте', swipeOut: 'мероприятие закончилось', swipeGuestOut: 'гости ушли',
  done: 'Мероприятие завершено', rate: 'Оцените зал', rateBtn: 'Оценить зал', ready: 'Зал готов', readyLow: 'зал убран и готов',
  ofArrive: 'о начале мероприятия', arriveOk: 'Начало подтверждено', leaveNotOk: 'Окончание пока не подтверждено', notIn: 'гости ещё не пришли', notOut: 'гости не ушли',
  waitArrive: 'Ожидаем начала', untilLeave: 'До окончания',
  place: 'Зал', placeLow: 'зал', checked: 'Зал проверен', unchecked: 'Зал не проверен', readyFor: 'Готов к приёму гостей',
  arrivals: 'брони', closeIn: 'Закрыть брони', openIn: 'Открыть брони', extend: 'Продлевать мероприятие', extendLine: 'По просьбе гостей, если зал свободен',
});

// A sauna is a bath by its steps, and by its own name in the words that name the place.
const SAUNA_WORDS: StayWords = L({ ...BATH_RAW, ready: 'Сауна готова', readyLow: 'сауна убрана и готова', place: 'Сауна', placeLow: 'сауна', checked: 'Сауна проверена', unchecked: 'Сауна не проверена', extendLine: 'По просьбе гостя, если сауна свободна' });
export const stayWords = (type?: string | null): StayWords => HALL.includes(type || '') ? HALL_WORDS : type === 'sauna' ? SAUNA_WORDS : BATH.includes(type || '') ? BATH_WORDS : VISIT.includes(type || '') ? VISIT_WORDS : HOME;
// Бронь в ответе сервера несёт тип объекта в property_type.
export const wordsOf = (b?: { property_type?: string | null } | null): StayWords => stayWords(b?.property_type);
// Жильё говорит прежними словами, баня и зал своими: venueOr(b, 'текст для жилья', 'текст для бани и зала').
export const isHome = (b?: { property_type?: string | null } | null) => wordsOf(b) === HOME;
export const venueOr = (b: { property_type?: string | null } | null | undefined, home: string, venue: string) => isHome(b) ? home : venue;
// Тип объекта рядом с бронью в запросе, где properties идёт как p.
export const TYPE_SQL = "(SELECT json_extract(details,'$.type') FROM property_details WHERE property_id=p.id) property_type";
// Taken by the hour (a bath, «Досуг», «Спорт», «Авто»), for the pins of the owner's map that may not load lib/listings.ts.
export const isHourlyKind = (type?: string | null) => BATH.includes(type || '') || VISIT.includes(type || '');
