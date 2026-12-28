import {placeWords} from '../../lib/place-words';
import {dateText,forms,t} from '../../lib/i18n';
import {FREE_DAILY,FREE_HOURLY} from '../../lib/cancellation';
import {roomKinds,unitWords} from '../../lib/listings';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { banquetWhen, plural, stayWhen } from '../../lib/map-search-request';
import { Photo } from './ListingMedia';
import { Action, h } from './SheetParts';
import { money, type Row } from './model';
import { windowBadge } from '../../lib/window-badge';
import { C, type } from './styles';
import { T } from './tokens';
import { ReliabilityBadge } from './Reliability';
import { titleSaysKind, titleSaysRooms } from '../../lib/listing-title';
import { allKinds, isHourly, noneWords, HOME_KINDS, WISHES, BANQUET_WISHES, BANQUET_TYPES, BATH_TYPES, askFirst, categoryOf, classWords, draftUnits, kindCategoryOf, shownReasons, withMode, withUnits, type GuestDraft } from './ai-request';
import { carouselIndex } from './map-motion';
import { Heart } from './Favorites';
import { markLabel, markOf, savedList, type Mine } from './favorites';
import { GuestHelpers, HelperTrail } from './GuestHelpers';
import { guestHelpers, narrowed, orderResults, stepWords, type Point, type ResultOrder } from './guest-helpers';
import { noteViews, takeViews, viewLog } from './guest-views';
import { request } from './api';
import { background } from './loading';

const chevron = require('../assets/ui/chevron.png');
// What was already told for the answer on screen. It outlives the sheet being lowered and raised again, so the same
// card is not counted twice for one answer.
const shownLog = viewLog();

type Props = {
  // The answer of /api/public/matching: flats that are free on these conditions, best first.
  preview: Row;
  // The conditions that were searched; the price of every flat is for this stay.
  draft: GuestDraft;
  // The guest's favourites and the homes of earlier stays: they are marked, and the heart on a card changes them.
  mine?: Mine;
  // Homes with the guest's own request or booking: «Ваша заявка» / «Ваша бронь» on the photo instead of «Лучший выбор».
  held?: Record<string, string>;
  // The guest's own request or booking at that home: its time and sum, said instead of the price, «Готово к» and the free cancellation (audit 2026-12-06, 3).
  heldWhen?: Record<string, string>;
  onFavorite?: (id: string) => void;
  selected: string;
  onSelect: (id: string) => void;
  // The card the guest has swiped to: its pin lifts and the map flies to it.
  onFocus?: (id: string) => void;
  onBook: (property: Row) => void;
  onOpen: (property: Row) => void;
  onRefine: () => void;
  // Present when the search was narrowed by a district, a budget or wishes: looks again without them.
  onWiden?: () => void;
  // Searches again with these conditions changed: the way out an empty answer offers.
  onTry?: (patch: Partial<GuestDraft>) => void;
  // Where «Забронировать» of the chosen flat ends, from the top of the sheet's content: the sheet opens that far.
  onBookEdge?: (bottom: number) => void;
  busy: boolean;
  // «Помогайки»: the steps the guest took to narrow the answer, the ones taken back, and where the guest is.
  steps?: string[];
  tried?: string[];
  from?: Point | null;
  // A step forward remembers the card in view; a step back returns to the card of that moment.
  onStep?: (id: string, inView: string) => void;
  onBack?: () => void;
  // The card to open the strip on after a step back.
  anchor?: string;
  // The sheet is fully open: every found place as a list, not one card at a time.
  full?: boolean;
  // «Готово к 18:00» or «Уточняем готовность»: the home at the searched arrival (arrival.ts); null when the answer has no strip.
  readiness?: (flat: Row) => { text: string; check: boolean } | null;
  // The answer over the map (concept of 2026-11-25): the strip of cards alone, a pin tapped scrolls it to its card;
  // the quick steps go up to the bar on top of the map through onChips.
  float?: boolean;
  onChips?: (chips: React.ReactNode) => void;
  // The full list opened by «Список»: «На карте» returns to the map.
  onMap?: () => void;
  // D-036: the full list hands its «Карта» button to the sheet's foot, so it stays under the thumb (MapHome footBar).
  onFoot?: (bar: React.ReactNode | null) => void;
  // The guest's catalogue (state.properties): a favourite that this search did not find is still shown in «Избранное».
  catalog?: Row[];
  refused?: string[]; // Q-635: homes whose owner turned this guest down for these dates
};

// The carousel: a card is a little narrower than the screen, so the next one peeks out and says «swipe».
const GAP = 12,
  CARD_MAX = 340,
  DOTS = 7;
// A dear card left this fast was not read: three of them and the price is offered first.
const GLANCE = 1500;

// The chosen flat rises into the sheet as if from its pin; with «reduce motion» it is simply there.
// onTop: where the card starts in the sheet's content; the rise moves it on screen only, never in the layout.
function Rise({ children, onTop }: { children: React.ReactNode; onTop: (y: number) => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(calm => {
        if (!live) return;
        if (calm) v.setValue(1);
        else Animated.spring(v, { toValue: 1, stiffness: 260, damping: 22, mass: 1, useNativeDriver: true }).start();
      })
      .catch(() => v.setValue(1));
    return () => {
      live = false;
    };
  }, []);
  return <Animated.View onLayout={e => onTop(Math.round(e.nativeEvent.layout.y))} style={{ opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>{children}</Animated.View>;
}

function stayWords(draft: GuestDraft) {
  // A hall: "80 гостей", the price is for the party.
  if (categoryOf(draft) === 'banquet') return draft.guests + ' ' + plural(draft.guests, 'гостя', 'гостей', 'гостей');
  const units = draftUnits(draft);
  if (draft.mode === 'night') return units + ' ' + plural(units, 'ночь', 'ночи', 'ночей');
  return draft.mode === 'hourly' ? units + ' ' + plural(units, 'час', 'часа', 'часов') : units + ' ' + plural(units, 'сутки', 'суток', 'суток');
}

// The free cancellation of the searched stay, as the guest offer counts it (lib/cancellation.ts): a hall always, a stay until
// a day before (two hours before an hourly one), later only until the owner confirms (guest audit 2026-12-04, 5).
function freeTag(draft: GuestDraft, now = Date.now() / 1000) {
  if (categoryOf(draft) === 'banquet') return t('✓ Бесплатная отмена');
  const until = Date.parse(draft.start + ':00+05:00') / 1000 - (draft.mode === 'hourly' ? FREE_HOURLY : FREE_DAILY);
  if (!(until > now)) return t('✓ Отмена до подтверждения');
  // Q-058: always the day and the time, as in the request («до 8 дек., 14:00»): a bare «до 14:00» read as «до заезда».
  return t('✓ Бесплатная отмена до {v}', { v: dateText(until * 1000, { timeZone: 'Asia/Almaty', day: 'numeric', month: 'short' }) + ', ' + dateText(until * 1000, { timeZone: 'Asia/Almaty', hour: '2-digit', minute: '2-digit' }) });
}

// What the guest sees after a search: a short list, then one flat with a way to book it and a way back.
// The server's time as the request form keeps it: Kazakhstan wall clock, 'YYYY-MM-DDTHH:mm'.
const kzLocal = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 16);

// An empty answer: the reason the server found (lib/smart-matching.ts emptyHint) and one way out of it.
export function emptyAnswer(empty: Row | undefined, draft: GuestDraft, narrowed: boolean): { title: string; note: string; action?: { title: string; patch: Partial<GuestDraft> } } {
  const guests = (n: number) => n + ' ' + plural(n, 'гостя', 'гостей', 'гостей');
  // What was asked for, by its type: «нет караоке-кабинок», never «нет жилья» to a guest who chose a karaoke room.
  const what = noneWords(draft);
  if (empty?.reason === 'city') return { title: t('В городе {city} пока нет {what}',{city:t(draft.city),what}), note: t('Их ещё не добавили. Выберите другой тип или другой город в «Изменить условия».') };
  if (empty?.reason === 'guests') {
    const most = Number(empty.maxGuests) || 1;
    return { title: t('Нет {what} на {v}',{what,v:guests(draft.guests)}), note: categoryOf(draft) === 'stay' ? t('Самое большое жильё здесь — до {v}. Для {n} возьмите два объекта рядом.',{v:guests(most),n:draft.guests + (draft.guests % 10 === 1 && draft.guests % 100 !== 11 ? ' гостя' : ' гостей')}) : t('Самое большое место здесь — до {v}.',{v:guests(most)}), action: { title: t('Искать на {v}',{v:guests(most)}), patch: { guests: most } } };
  }
  if (empty?.reason === 'hourly') return { title: t('На часы здесь пока не сдают'), note: t('Есть жильё на сутки.'), action: { title: t('Искать на сутки'), patch: withMode(draft, 'daily') } };
  if (empty?.reason === 'now') {
    const count = Number(empty.count) || 0;
    return {
      title: t('Нет {what} с мгновенным подтверждением сейчас',{what}),
      note: categoryOf(draft) === 'stay' ? t('Свободно ещё {found}: там владелец отвечает до 15 минут или жильё ещё готовят к заезду.',{found:count + ' ' + plural(count, 'вариант', 'варианта', 'вариантов')}) : t('Свободно ещё {found}: там владелец отвечает до 15 минут или место ещё готовят.',{found:count + ' ' + plural(count, 'вариант', 'варианта', 'вариантов')}),
      action: { title: t('Показать все варианты'), patch: { now: false } }
    };
  }
  if (empty?.reason === 'minHours') {
    const least = Number(empty.minHours) || 2, hours = least + ' ' + plural(least, 'час', 'часа', 'часов');
    return { title: t('Так ненадолго здесь не бронируют'), note: t('Минимум — {hours}.',{hours}), action: { title: t('Искать на {hours}',{hours}), patch: withUnits(draft, least) } };
  }
  if (empty?.reason === 'prep' && empty.next) {
    // Free, but the place is made ready before the guests (a bath is heated): the first hour it can start.
    const start = kzLocal(empty.next.start), end = kzLocal(empty.next.end), minutes = Number(empty.prepMinutes) || 0;
    const long = [Math.floor(minutes / 60) ? t('{h} ч',{h:Math.floor(minutes / 60)}) : '', minutes % 60 ? t('{m} мин',{m:(minutes % 60)}) : ''].filter(Boolean).join(' ');
    return { title: t('Так скоро не успеют подготовить'), note: categoryOf(draft) === 'bath' ? t('Баню топят {long} до гостей. Ближайшее начало — {time}.',{long,time:start.slice(11)}) : t('Место готовят {long} до гостей. Ближайшее начало — {time}.',{long,time:start.slice(11)}), action: { title: t('Показать с {time}',{time:start.slice(11)}), patch: { start, end, now: false } } };
  }
  if (empty?.reason === 'busy') {
    const next = empty.next;
    if (!next) return { title: t('На это время всё занято'), note: t('Свободного нет и в ближайшую неделю. Попробуйте другие даты.') };
    const start = kzLocal(next.start), end = kzLocal(next.end), when = categoryOf(draft) === 'banquet' ? banquetWhen(start) : stayWhen(start, end, draft.mode);
    return { title: t('На это время всё занято'), note: categoryOf(draft) === 'banquet' ? t('Ближайшее свободное на то же время — {when}.',{when}) : t('Ближайшее свободное на тот же срок — {when}.',{when}), action: { title: t('Показать на {when}',{when}), patch: { start, end, now: false } } };
  }
  if (empty?.reason === 'budget') {
    const cheapest = Number(empty.cheapest), units = draftUnits(draft), unit = draft.mode === 'hourly' ? t('час') : draft.mode === 'night' ? t('ночь') : t('сутки');
    const limit = draft.perUnit ? Math.ceil(cheapest / units / 100) * 100 : Math.ceil(cheapest / 100) * 100;
    return {
      title: t('В пределах бюджета свободного нет'),
      note: units > 1 ? t('Самое доступное на это время — {sum} за всё ({each} за {unit}).',{sum:money(cheapest),each:money(Math.round(cheapest / units)),unit}) : t('Самое доступное на это время — {sum}.',{sum:money(cheapest)}),
      action: { title: draft.perUnit ? t('Показать до {sum} за {unit}',{sum:money(limit),unit}) : t('Показать до {sum}',{sum:money(limit)}), patch: { maxPrice: String(limit), minPrice: '' } }
    };
  }
  if (empty?.reason === 'filters') {
    const count = Number(empty.count) || 0;
    if (categoryOf(draft) === 'banquet') {
      if (count && empty.blocker === 'features') return { title: t('Свободного зала с этим нет: {v}',{v:BANQUET_WISHES.filter(([id]) => draft.features.includes(id)).map(([, name]) => name.toLocaleLowerCase('ru')).join(', ')}), note: t('Без этого условия свободно: {count}.',{count}), action: { title: t('Искать без пожеланий'), patch: { features: [] } } };
      if (count && empty.blocker === 'kinds') return { title: t('Такого зала свободного нет'), note: t('Других залов на это время свободно: {count}.',{count}), action: { title: t('Показать любой зал'), patch: { kinds: [...BANQUET_TYPES] } } };
      if (!count || !empty.blocker) return { title: t('С этими условиями свободного зала нет'), note: count ? t('Без района и пожеланий свободно: {count}.',{count}) : t('Попробуйте другой день, другое время или меньше гостей.') };
    }
    // One condition empties the answer on its own: it is named, with one tap to search without it.
    const free = t('Без этого условия свободно: {count}.',{count});
    if (count && empty.blocker === 'kinds' && isHourly(categoryOf(draft)) && categoryOf(draft) !== 'bath') return { title: t('Свободных {what} нет',{what}), note: t('Других мест этого раздела на это время свободно: {count}.',{count}), action: { title: t('Показать любое место'), patch: { kinds: allKinds(categoryOf(draft)) } } };
    if (count && empty.blocker === 'kinds' && categoryOf(draft) === 'bath') return { title: t('Свободных {what} нет',{what}), note: t('Других бань и саун на это время свободно: {count}.',{count}), action: { title: t('Показать любую баню'), patch: { kinds: [...BATH_TYPES] } } };
    if (count && empty.blocker === 'kinds') return { title: t('Свободных {what} нет',{what}), note: t('Другого жилья на это время свободно: {count}.',{count}), action: { title: t('Показать любое жильё'), patch: { kinds: [] } } };
    if (count && empty.blocker === 'classes') return { title: t('Свободного жилья класса «{v}» нет',{v:classWords(draft.classes)}), note: t('Другого класса свободно: {count}.',{count}), action: { title: t('Показать любой класс'), patch: { classes: [] } } };
    if (count && empty.blocker === 'rooms') return { title: t('С таким числом комнат свободного нет'), note: free, action: { title: t('Показать с любым числом комнат'), patch: { rooms: '' } } };
    if (count && empty.blocker === 'district') return { title: t('В районе {district} свободного нет',{district:draft.district}), note: t('В других районах свободно: {count}.',{count}), action: { title: t('Искать по всему городу'), patch: { district: '' } } };
    if (count && empty.blocker === 'features') {
      const v = WISHES.filter(([id]) => draft.features.includes(id)).map(([, name]) => (name === 'Wi-Fi' ? name : name.toLocaleLowerCase('ru'))).join(', ');
      return { title: categoryOf(draft) === 'stay' ? t('Свободного жилья с этим нет: {v}',{v}) : t('Свободного места с этим нет: {v}',{v}), note: free, action: { title: t('Искать без пожеланий'), patch: { features: [] } } };
    }
    if (count && empty.blocker === 'maxFloor') return { title: t('Так низко свободного нет'), note: free, action: { title: t('Искать на любом этаже'), patch: { maxFloor: 0 } } };
    if (count && empty.blocker === 'near') return { title: t('Рядом с этим местом свободного нет'), note: t('В городе свободно: {count}.',{count}), action: { title: t('Искать по всему городу'), patch: { near: null, priority: 'balanced' } } };
    return { title: t('С этими условиями свободного нет'), note: count ? (categoryOf(draft) === 'stay' ? t('Без района, типа жилья и пожеланий свободно: {count}.',{count}) : t('Без района, типа и пожеланий свободно: {count}.',{count})) : (categoryOf(draft) === 'stay' ? t('Даже без района, типа жилья и пожеланий свободного нет. Попробуйте другое время.') : t('Даже без района, типа и пожеланий свободного нет. Попробуйте другое время.')) };
  }
  if (categoryOf(draft) === 'banquet') return { title: t('На этот день свободного зала нет'), note: narrowed ? t('Поиск сужают район, цена на гостя или пожелания. Можно искать без них.') : t('Попробуйте другой день, другое время или меньше гостей.') };
  return { title: t('На эти условия свободных {what} нет',{what}), note: narrowed ? t('Поиск сужают район, бюджет или пожелания. Можно искать без них.') : t('Попробуйте другое время или другой срок.') };
}

// "Стандарт · до 2 гостей": what the home is, said on the card before why it was chosen. The title in its one format
// (lib/listing-title.ts) already says the type and the rooms of a flat, so the line does not say them again.
export function homeLine(flat: Row) {
  const kind = titleSaysKind(flat.title) ? '' : HOME_KINDS[flat.details?.type] || '', rooms = titleSaysRooms(flat.title) ? 0 : Number(flat.rooms), capacity = Number(flat.capacity);
  // The class (lib/stay-class.ts) right after the type: «Квартира · Комфорт · 2 комн. · до 4 гостей».
  const level = kindCategoryOf(flat.details?.type) === 'stay' ? classWords(flat.stay_class ? [flat.stay_class] : []) : '';
  return [kind, level, rooms > 0 && flat.details?.type !== 'studio' && !roomKinds.includes(flat.details?.type) && kindCategoryOf(flat.details?.type) === 'stay' ? t('{rooms} комн.',{rooms}) : '', capacity > 0 && kindCategoryOf(flat.details?.type) !== 'auto' ? t('до {guests}',{guests:capacity + ' ' + plural(capacity, 'гостя', 'гостей', 'гостей')}) : ''].filter(Boolean).join(' · ');
}

export function GuestResults({ preview, draft, mine, held = {}, heldWhen = {}, onFavorite, selected, onSelect, onFocus, onBook, onOpen, onRefine, onWiden, onTry, onBookEdge, busy, steps = [], tried = [], from = null, onStep, onBack, anchor = '', full = false, readiness, float = false, onChips, onMap, onFoot, catalog = [], refused = [] }: Props) {
  // «Избранное» in the full list: the heart in its head shows only the homes the guest saved (2026-11-27).
  const [favOnly, setFavOnly] = useState(false);
  const [order, setOrder] = useState<ResultOrder>('best');
  const found: Row[] = preview.properties || [];
  // Dear cards the guest swiped past without reading, in this answer.
  const [pricey, setPricey] = useState(0);
  const context = { draft, from, tried, pricey, taken: steps };
  // Q-635: homes whose owner turned this guest down for these dates go last (a stable sort keeps the rest in order).
  const flats = (steps.length ? narrowed(found, steps, context) : found).map((flat, i) => ({ flat, i })).sort((x, y) => Number(refused.includes(x.flat.id)) - Number(refused.includes(y.flat.id)) || x.i - y.i).map(x => x.flat);
  const chosen = float ? undefined : flats.find(flat => flat.id === selected);
  const width = useWindowDimensions().width,
    card = Math.min(CARD_MAX, width - 64),
    step = card + GAP;
  // index: the card in view; seen: the farthest card reached, so photos load only near what the guest has looked at.
  const [index, setIndex] = useState(0),
    [seen, setSeen] = useState(0);
  const list = flats;
  const helpers = onStep ? guestHelpers(flats, context) : [];
  const middle = [...flats.map(flat => Number(flat.estimate?.amount) || 0)].sort((x, y) => x - y)[Math.floor((flats.length - 1) / 2)] || 0;
  const arrived = useRef(Date.now());
  useEffect(() => { setPricey(0); setFavOnly(false); }, [preview]);
  // Another set of cards (a step forward or back): the strip opens on the remembered card, else on the first.
  const listKey = flats.map(flat => flat.id).join();
  useEffect(() => {
    const at = Math.max(0, flats.findIndex(flat => flat.id === anchor));
    setIndex(at);
    setSeen(at);
    arrived.current = Date.now();
    strip.current?.scrollTo({ x: at * step, animated: false });
    if (flats[at] && (steps.length || anchor)) onFocus?.(flats[at].id);
  }, [listKey]);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const strip = useRef<ScrollView>(null);
  // Back from a result: the carousel opens again on the card the guest was looking at, as the counter and the map say.
  // The same after the full list: the strip is mounted anew there, and must not start from its first card.
  useEffect(() => {
    if (!chosen && !full && index) strip.current?.scrollTo({ x: index * step, animated: false });
  }, [!!chosen, full]);
  // «Забронировать» ends where the chosen card starts in the sheet plus where the button ends in the card.
  const [cardTop, setCardTop] = useState(0),
    [buttonBottom, setButtonBottom] = useState(0);
  // The strip of cards ends with its dots: the half-open sheet shows the card in view whole.
  const [stripBottom, setStripBottom] = useState(0);
  useEffect(() => {
    if (chosen) { if (buttonBottom) onBookEdge?.(cardTop + buttonBottom); }
    else onBookEdge?.(full || !flats.length ? 0 : stripBottom);
  }, [cardTop, buttonBottom, chosen?.id, stripBottom, full, flats.length]);
  useEffect(() => () => onBookEdge?.(0), []);
  useEffect(() => () => clearTimeout(settle.current), []);
  // «Показы»: the card in view (every row of the full list) is counted for its owner, once for this answer.
  // Sent a little later and in one go, so swiping does not turn into a request per card.
  const viewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sendViews = () => {
    const ids = takeViews(shownLog);
    if (ids.length) background(() => request('/api/public/views', { ids })).catch(() => {});
  };
  useEffect(() => {
    // An opened place takes the strip's seat: then it is the one the guest sees.
    const onScreen = chosen ? [String(chosen.id)] : full ? list.map(flat => String(flat.id)) : list[index] ? [String(list[index].id)] : [];
    if (!noteViews(shownLog, String(preview.serverTime || ''), onScreen)) return;
    clearTimeout(viewTimer.current);
    viewTimer.current = setTimeout(sendViews, 2000);
  }, [preview.serverTime, index, full, listKey, chosen?.id]);
  useEffect(() => () => { clearTimeout(viewTimer.current); sendViews(); }, []);
  // The map follows once the swipe has stopped, not on every card that passes by.
  const scrolled = (x: number) => {
    const at = carouselIndex(x, step, list.length);
    if (at !== index) {
      if (at > index && Date.now() - arrived.current < GLANCE && (Number(list[index]?.estimate?.amount) || 0) > middle) setPricey(n => n + 1);
      arrived.current = Date.now();
      setIndex(at);
    }
    if (at > seen) setSeen(at);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      if (!list[at]) return;
      // Over the map one price is lit: the pin tapped before lets go once another card is swiped to (2026-11-29).
      if (float && selected && selected !== list[at].id) onSelect('');
      onFocus?.(list[at].id);
    }, 160);
  };
  // «Сейчас»: the time on the way comes first, it is what the guest decides by.
  const mark = (flat: Row) => (mine ? markLabel(markOf(flat.id, mine), kindCategoryOf(flat.details?.type) !== 'stay') : '');
  // «Заведение»: a hall says which venue it belongs to, when the venue has more than one hall and another name.
  const venueName = (flat: Row) => (flat.venue && Number(flat.venue.halls) > 1 && flat.venue.title !== flat.title ? String(flat.venue.title) : '');
  // The other free halls of the chosen one's venue: the guest switches between them without going back to the list.
  const otherHalls = (flat: Row) => (flat.venue ? flats.filter(x => x.id !== flat.id && x.venue?.id === flat.venue.id) : []);
  const quiet = draft.occasion === 'memorial';
  // A bath or a sauna: the total with its hours and the guests' surcharge beside it (audit of 2026-11-22).
  const bathSum = (flat: Row) => { const e = flat.estimate || {}, n = Number(e.periods) || 0, add = Number(e.surcharge) || 0; if (e.unitLabel === 'услуга') return t('от {v} за услугу',{v:money(Number(e.amount) || 0)}); if (!isHourly(kindCategoryOf(flat.details?.type)) || e.billingMode !== 'hourly' || !n) return ''; return t('{n} ч × {rate}',{n,rate:money((Number(e.rate) || 0) - add)}) + (add ? ' + ' + t('{v} за гостей',{v:money(add * n)}) : ''); };
  // «Номера одного типа»: one card for many rooms alike, with how many of them are free at the asked time.
  // Rooms of a hotel, fields, tables or bays of one card (lib/listings.ts unitWords).
  const roomsLeft = (flat: Row) => { if (!flat.units || Number(flat.units.total) <= 1) return ''; const w = unitWords(flat.details?.type), hotel = w.title === 'Номера'; return flat.units.free !== undefined ? t(w.free,{free:flat.units.free,total:flat.units.total}) : hotel ? t('Номеров: {total}',{total:flat.units.total}) : t(forms(Number(flat.units.total), ...w.forms),{n:flat.units.total}); };
  const perGuest = (flat: Row) => (kindCategoryOf(flat.details?.type) === 'banquet' ? Number(flat.policy?.extra_guest_price) || 0 : 0);
  const least = (flat: Row) => Number(flat.policy?.included_guests) || 0;
  // Q-741: a hall priced for its least order says so: «за 30 гостей · наименьший заказ», never «за 1 гостя».
  // Q-864: a stay of several days shows its price per day next to the total, the one the price filter speaks of.
  const perDay = (flat: Row) => { const e = flat.estimate || {}, n = Number(e.periods) || 0; return n > 1 && (e.billingMode === 'daily' || e.billingMode === 'nightly') ? money(Math.round(Number(e.amount) / n)) + ' / ' + (e.billingMode === 'nightly' ? t('ночь') : t('сутки')) : ''; };
  const forStay = (flat: Row) => { const n = least(flat); return categoryOf(draft) === 'banquet' && n > draft.guests ? t('за {v} · наименьший заказ',{v:n + ' ' + plural(n, 'гостя', 'гостей', 'гостей')}) : t('за {stay}',{stay:stayWords(draft)}); };
  // With the arrival line the card says readiness itself, for the asked time; the general «готово» would repeat it.
  const reasonsOf = (flat: Row) => shownReasons(flat.match?.reasons, draft, kindCategoryOf(flat.details?.type) !== 'stay').filter(x => !(readiness?.(flat) && x === t('Готово к заселению')));
  const about = (flat: Row) => {
    const reasons = reasonsOf(flat);
    // A hall: the price per guest is what halls are compared by.
    if (perGuest(flat)) return [venueName(flat), mark(flat), t('{v} за гостя',{v:money(perGuest(flat))}), homeLine(flat), flat.district, ...reasons].filter(Boolean).join(' · ');
    return (draft.now ? [...reasons.slice(0, 1), venueName(flat), mark(flat), homeLine(flat), flat.district, ...reasons.slice(1)] : [venueName(flat), mark(flat), homeLine(flat), flat.district, ...reasons]).filter(Boolean).join(' · ');
  };

  const ready = (flat: Row, long = false) => {
    const said = readiness?.(flat);
    return said ? <Text numberOfLines={long ? 2 : 1} style={[r.ready, said.check && r.readyCheck]}>{said.check ? (long ? said.text : t('Уточняем готовность')) : '✓ ' + said.text}</Text> : null;
  };

  const why = (flat: Row) => reasonsOf(flat).slice(0, 3).join(' · ');
  // D-075: the row says the reasons short: «★ 4,7 (3) · ответ за 1 мин». The stars are the place's own reviews, the same
  // as on the map carousel (Q-863); the owner's reliability stays in the card, under «Владелец». The budget, already in the
  // filter, is not repeated, so the line is not cut (Q-858).
  const rowWhy = (flat: Row) => [Number(flat.rating?.count) > 0 ? '★ ' + Number(flat.rating.average).toFixed(1).replace('.', ',') + ' (' + flat.rating.count + ')' : '', ...reasonsOf(flat).filter((x: string) => !/бюджет|budget/i.test(x)).slice(0, 2).map((x: string) => x.replace(/Отвечает в среднем за (\d+) минут[уы]?/, (_m, n) => t('ответ за {n} мин',{n})).replace(/Отвечает в среднем за/, t('ответ за')))].filter(Boolean).join(' · ');
  // The same readiness on every row is said once, under the list's head (D-003).
  const saids = list.map(flat => readiness?.(flat)), firstSaid = saids[0];
  const commonReady = list.length > 1 && !!firstSaid && !firstSaid.check && saids.every(x => !!x && !x.check && x.text === firstSaid.text) ? firstSaid.text : '';
  // Q-550: many hours of a home cost more than its day; the guest is told before paying three times over.
  const dayCheaper = (flat: Row) => { const e = flat.estimate || {}; return draft.mode === 'hourly' && e.billingMode === 'hourly' && !isHourly(kindCategoryOf(flat.details?.type)) && Number(flat.price) > 0 && Number(e.amount) >= Number(flat.price) ? t('На сутки дешевле: {v}',{v:money(Number(flat.price))}) : ''; };
  const what = (flat: Row) => [dayCheaper(flat), venueName(flat), mark(flat), perGuest(flat) ? t('{v} за гостя',{v:money(perGuest(flat))}) : '', bathSum(flat), roomsLeft(flat), homeLine(flat), bathSum(flat) ? '' : flat.district].filter(Boolean).join(' · ');
  const bestWords = quiet ? t('Подходит лучше других') : t('Лучший выбор');
  const trail = steps.length > 0 && !!onBack && <HelperTrail words={stepWords(steps, draft)} count={flats.length + ' ' + plural(flats.length, 'вариант', 'варианта', 'вариантов')} onBack={onBack} busy={busy} />;
  const tips = <GuestHelpers helpers={helpers} busy={busy} onPress={helper => onStep?.(helper.id, list[index]?.id || '')} />;

  // Over the map: the quick steps go up to the bar, and a pin tapped brings its card into view.
  const chipsKey = helpers.map(x => x.id + ':' + x.count).join() + '|' + steps.join() + '|' + busy;
  // On the map only the prices (the user's rule): the quick phrases stay in the list, the map keeps only «↩ Вернуть».
  useEffect(() => { if (!float || !onChips) return; onChips(trail ? <View style={r.floatChips}>{trail}</View> : null); }, [float, chipsKey]);
  useEffect(() => () => { if (float) onChips?.(null); }, [float]);
  // D-036 (Klook): back to the map is one dark «Карта» button at the bottom of the full list, not a link in its head.
  const listShown = (full || favOnly) && !chosen && (flats.length > 0 || favOnly);
  useEffect(() => {
    if (!onFoot) return;
    onFoot(listShown && onMap ? <View style={r.mapFoot}><Pressable accessibilityRole="button" accessibilityLabel={t('Карта')} onPress={onMap} style={({ pressed }) => [r.mapPill, pressed && h.dim]}><Text style={r.mapPillText}>{t('Карта')}</Text></Pressable></View> : null);
  }, [onFoot, listShown, !!onMap]);
  useEffect(() => () => onFoot?.(null), [onFoot]);
  useEffect(() => {
    if (!float || !selected) return;
    const at = list.findIndex(flat => flat.id === selected);
    if (at < 0 || at === index) return;
    setIndex(at); if (at > seen) setSeen(at);
    strip.current?.scrollTo({ x: at * step, animated: true });
  }, [float, selected]);

  // «Избранное»: saved homes, newest first; one this search found keeps its price for these dates.
  const saved: Row[] = mine ? savedList(found, catalog, mine) : [];

  // Nothing found: the saved homes stay one tap away, since this is when the guest needs them most.
  if (!flats.length && !favOnly) {
    const answer = emptyAnswer(preview.empty, draft, !!onWiden), way = answer.action;
    // The way out says how many places it opens, when the server counted them.
    const opens = way && (preview.empty?.reason === 'now' || (preview.empty?.reason === 'filters' && preview.empty?.blocker)) ? Number(preview.empty?.count) || 0 : 0;
    return (
      <><Text accessibilityRole="header" style={h.cardTitle}>{answer.title}</Text><Text style={h.note}>{answer.note}</Text>{!!way && !!onTry && <Action title={busy ? t('Ищем…') : way.title + (opens ? ' · ' + opens : '')} disabled={busy} onPress={() => onTry(way.patch)} />}{saved.length > 0 && <Action secondary title={'♡ ' + t('Избранное: {n}',{n:saved.length})} onPress={() => setFavOnly(true)} />}{!way && !!onWiden && preview.empty?.reason !== 'city' && <Action title={busy ? t('Ищем…') : t('Искать без этих условий')} disabled={busy} onPress={onWiden} />}<Action secondary title={t('Изменить условия')} disabled={busy} onPress={onRefine} /></>
    );
  }

  if (chosen) {
    // The name, the price and the way to book come first, so they are on screen in the half-open sheet;
    // the photo and the rest are below.
    return (
      <Rise key={chosen.id} onTop={setCardTop}><Pressable accessibilityRole="button" accessibilityLabel={t('Все варианты')} onPress={() => onSelect('')} style={({ pressed }) => [r.back, pressed && h.dim]}><Image source={chevron} style={r.backIcon} accessibilityIgnoresInvertColors /><Text style={r.backText}>{flats.length > 1 ? t('Все варианты · {length}',{length:flats.length}) : t('К вариантам')}</Text></Pressable><View style={r.chosen}><View style={h.grow}>{!!chosen.match?.best && <Text style={r.best}>{quiet ? t('Подходит лучше других') : t('Лучший выбор для вас')}</Text>}<Text accessibilityRole="header" numberOfLines={2} style={h.cardTitle}>{chosen.title}</Text>{ready(chosen, true)}{!!about(chosen) && (
              <Text numberOfLines={2} style={h.note}>{about(chosen)}</Text>
            )}</View>{!!mine && !!onFavorite && <Heart on={mine.favorites.includes(chosen.id)} title={chosen.title} onPress={() => onFavorite(chosen.id)} />}<View style={r.amount}><Text style={h.price}>{money(chosen.estimate.amount)}</Text><Text style={h.note}>{chosen.estimate.unitLabel === 'услуга' ? t('за самую простую услугу') : forStay(chosen)}{chosen.estimate.billingMode === 'nightly' ? t(' · ночная цена') : ''}</Text>{!!windowBadge(chosen.estimate.window) && <Text style={r.window}>{windowBadge(chosen.estimate.window)}</Text>}{!!chosen.estimate.deal && <Text style={r.deal}>{t('Цена выгодная')}</Text>}</View></View>{otherHalls(chosen).length > 0 && (
          <View style={r.halls}><Text style={r.hallsTitle}>{t('Ещё свободные залы')}{chosen.venue?.title ? ' · ' + chosen.venue.title : ''}</Text><View style={r.hallsRow}>{otherHalls(chosen).map(x => (
                <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={t('Зал: {title}, до {capacity} гостей, {v}',{title:x.title,capacity:x.capacity,v:money(x.estimate.amount)})} disabled={busy} onPress={() => { onFocus?.(x.id); onSelect(x.id); }} style={({ pressed }) => [r.hall, pressed && h.dim]}><Text numberOfLines={1} style={r.hallName}>{x.title}</Text><Text numberOfLines={1} style={r.hallMeta}>{t('до {n}',{n:x.capacity})} · {money(x.estimate.amount)}</Text></Pressable>
              ))}</View></View>
        )}{perGuest(chosen) > 0 && (
          <View style={r.halls}><Text style={r.hallsTitle}>{t('{sum} за гостя',{sum:money(perGuest(chosen))})}{least(chosen) > 1 ? ' · ' + t('заказ от {guests}',{guests:least(chosen) + ' ' + plural(least(chosen), 'гостя', 'гостей', 'гостей')}) : ''}</Text>{draft.guests < least(chosen) && <Text style={h.note}>{t('У вас гостей меньше: цена как за {n}.',{n:least(chosen)})}</Text>}{!!chosen.details?.menu && <Text style={h.note}>{t('Меню: {v}',{v:String(chosen.details.menu)})}</Text>}<Text style={h.note}>{t('При отмене вся оплата возвращается.')}</Text></View>
        )}{!!chosen.host && <View style={{ marginBottom: 12 }}><ReliabilityBadge value={chosen.host} title={t('Владелец')} subtleAttention /></View>}<View onLayout={e => setButtonBottom(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height))}><Action title={t('Забронировать')} disabled={busy} onPress={() => onBook(chosen)} /></View>{askFirst(chosen) && <Text style={h.note}>{t('Спросим владельца и ещё двух подходящих: ответ за 2 минуты, без вашего имени и телефона. Бронь создаётся после вашего подтверждения.')}</Text>}{!!chosen.photos?.[0] && <Photo id={chosen.photos[0]} alt={t('{title}, фото',{title:chosen.title})} />}<Action secondary title={kindCategoryOf(chosen.details?.type) === 'banquet' ? t('Подробнее о зале') : kindCategoryOf(chosen.details?.type) === 'bath' ? t('Подробнее') : t('Подробнее о жилье')} disabled={busy} onPress={() => onOpen(chosen)} /></Rise>
    );
  }

  if (full || favOnly) {
    // Every found place at once: the guest who wants the whole list pulls the sheet up.
    // A row opens the place's own page with «Забронировать» (2026-11-26): no short card in between that says the same.
    return (
      <>{!favOnly && trail}{/* D-036 (Turo): one row of chips over the list, «♡ Избранное» among the quick steps. */}<View style={r.chipRow}>{!!mine && <Pressable accessibilityRole="button" accessibilityState={{ selected: favOnly }} accessibilityLabel={favOnly ? t('Показать все варианты') : t('Показать избранное: {n}',{n:saved.length})} hitSlop={4} onPress={() => setFavOnly(!favOnly)} style={({ pressed }) => [r.favToggle, favOnly && r.favToggleOn, pressed && h.dim]}><Text style={[r.favToggleText, favOnly && r.favToggleTextOn]}>{/* D-075: a small «♡ N» chip in the row of the order chips (DoorDash), the word only when it is on. */}{favOnly ? '♥\uFE0E ' + t('Избранное') + (saved.length ? ' ' + saved.length : '') : '♡ ' + saved.length}</Text></Pressable>}{!favOnly && <View style={r.orderRow} accessibilityRole="tablist">{([['best', t('Рекомендуем')], ['price', t('Цена')], ['class', t('Класс')]] as [ResultOrder, string][]).map(([id, title]) => { const on = order === id; return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t('Порядок: {v}',{v:title})} onPress={() => setOrder(id)} style={({ pressed }) => [r.orderChip, on && r.orderChipOn, pressed && !on && h.dim]}><Text numberOfLines={1} style={[r.orderText, on && r.orderTextOn]}>{title}</Text></Pressable>; })}</View>}</View><View style={r.listHead}><View style={h.grow}><Text accessibilityRole="header" style={h.cardTitle}>{favOnly ? t('Избранное: {n}',{n:saved.length}) : flats.length + ' ' + plural(flats.length, 'вариант', 'варианта', 'вариантов') + ' ' + t('на {stay}',{stay:stayWords(draft)})}</Text>{!favOnly && <Text style={h.note}>{/* D-075: what the guest searches, said under the count. */}{[categoryOf(draft) === 'banquet' ? '' : draft.guests + ' ' + plural(draft.guests, 'гость', 'гостя', 'гостей'), commonReady ? (/^Готово/.test(commonReady) ? commonReady.replace(/^Готово/, t('все готовы')) : t('у всех: {v}',{v:commonReady})) : ''].filter(Boolean).join(' · ')}</Text>}</View>{!onFoot && !!onMap && <Pressable accessibilityRole="button" onPress={onMap} style={({ pressed }) => [r.onMap, pressed && h.dim]}><Text style={r.onMapText}>{t('На карте')}</Text></Pressable>}</View>{favOnly ? <View>{saved.length ? saved.map(flat => {
            const here = !!flat.estimate;
            return <Pressable key={flat.id} accessibilityRole="button" accessibilityLabel={flat.title + (here ? ', ' + money(flat.estimate.amount) : '')} onPress={() => { if (here) onFocus?.(flat.id); onOpen(flat); }} style={({ pressed }) => [r.line, pressed && r.cardPressed]}><View style={r.lineThumb}><Photo id={flat.photos?.[0]} alt={t('{title}, фото',{title:flat.title})} fill /></View><View style={h.grow}><Text numberOfLines={2} style={h.eventTitle}>{flat.title}</Text><Text numberOfLines={2} style={h.note}>{here ? (what(flat) || t('за {v}',{v:stayWords(draft)})) : [flat.district, typeof flat.price === 'number' ? (flat.details?.type ? placeWords(flat).priceNote.toLocaleLowerCase('ru') : t('за сутки')) : ''].filter(Boolean).join(' · ')}</Text><Text numberOfLines={1} style={here ? r.why : h.note}>{here ? t('Свободно на {v}',{v:stayWords(draft)}) : t('Не нашлось на эти условия')}</Text>{/* Q-865: the price on its own line, right and below, as in the list (D-075). */}{here ? <Text style={[h.rowPrice, r.perDay]}>{money(flat.estimate.amount)}</Text> : typeof flat.price === 'number' && <Text style={[h.rowPrice, r.perDay]}>{flat.details?.type ? placeWords(flat).price : money(flat.price)}</Text>}</View>{!!onFavorite && <Heart plain on title={flat.title} onPress={() => onFavorite(flat.id)} />}</Pressable>;
          }) : <Text style={[h.note, r.favEmpty]}>{t('Пока пусто. Нажмите ♡ на карточке жилья, и оно появится здесь.')}</Text>}</View> : <View>{orderResults(list, order).map(flat => (
            // D-003: a row of the list is a photo with its heart, the name on two lines, what tells the place apart and
            // the price for the stay at the bottom; what every row would repeat («Готово к 14:00») is said once above.
            <Pressable key={flat.id} accessibilityRole="button" accessibilityLabel={flat.title + ', ' + money(flat.estimate.amount)} onPress={() => { onFocus?.(flat.id); onOpen(flat); }} style={({ pressed }) => [r.row, pressed && r.cardPressed]}><View style={r.rowPhoto}><Photo id={flat.photos?.[0]} alt={t('{title}, фото',{title:flat.title})} fill />{!!flat.match?.best && <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={r.rowBest}>{bestWords}</Text>}{!!mine && !!onFavorite && <View style={r.rowHeart}><Heart on={mine.favorites.includes(flat.id)} title={flat.title} onPress={() => onFavorite(flat.id)} /></View>}</View><View style={r.rowBody}><Text numberOfLines={2} style={r.rowTitle}>{flat.title}</Text><Text numberOfLines={2} style={h.note}>{what(flat) || t('за {v}',{v:stayWords(draft)})}</Text>{!commonReady && ready(flat)}{!!rowWhy(flat) && <Text numberOfLines={2} style={r.rowWhy}>{rowWhy(flat)}</Text>}<View style={r.rowPrice}><Text style={r.rowAmount}>{money(flat.estimate.amount)}</Text><Text style={h.note}>{forStay(flat)}</Text></View>{!!perDay(flat) && <Text style={[h.note, r.perDay]}>{perDay(flat)}</Text>}</View></Pressable>
          ))}</View>}</>
    );
  }

  return (
    <View style={r.strip} onLayout={e => setStripBottom(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height))}>{!float && trail}<ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        scrollEventThrottle={32}
        onScroll={e => scrolled(e.nativeEvent.contentOffset.x)}
        style={[r.carousel, float && r.carouselFloat]}
        contentContainerStyle={r.carouselContent}
      >{list.map((flat, i) => (
          // The heart is a button of its own: it lies over the card, not inside its button (tester 2026-12-07, Q-017).
          <View key={flat.id} style={{ width: card }}><Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Открыть: {title}',{title:(held[flat.id] ? held[flat.id] + '. ' : flat.match?.best ? (quiet ? t('Подходит лучше других. ') : t('Лучший выбор для вас. ')) : '') + flat.title + ', ' + money(flat.estimate.amount)})}
            onPress={() => {
              // The map flies to the chosen card's pin, even when the swipe that showed it has not settled yet.
              // The card opens the page of the place (photos, rules, «Забронировать» at the bottom), as in Airbnb.
              clearTimeout(settle.current);
              setIndex(i);
              onFocus?.(flat.id);
              onOpen(flat);
            }}
            disabled={busy}
            style={({ pressed }) => [r.card, float && r.cardFlat, { width: card }, pressed && r.cardPressed]}
          ><View style={r.cardRow}><View style={[r.cardPhoto, float && r.cardPhotoSide]}><Photo id={Math.abs(i - index) <= 2 || i <= seen + 2 ? flat.photos?.[0] : null} alt={t('{title}, фото',{title:flat.title})} fill />{held[flat.id] ? <Text style={[r.bestTag, r.bestOnPhoto]}>{held[flat.id]}</Text> : !!flat.match?.best && <Text style={[r.bestTag, r.bestOnPhoto]}>{bestWords}</Text>}</View><View style={[r.cardBody, float && r.cardBodyFlat]}><View style={[r.cardTop, !!mine && !!onFavorite && r.cardTopHeart]}><Text numberOfLines={float ? 2 : 1} style={[h.eventTitle, h.grow]}>{flat.title}</Text>{Number(flat.rating?.count) > 0 && <Text style={r.rating}>★ {Number(flat.rating.average).toFixed(1).replace('.', ',')} ({flat.rating.count})</Text>}</View>{heldWhen[flat.id] ? <Text numberOfLines={2} style={h.note}>{heldWhen[flat.id]}</Text> : <><Text numberOfLines={1} style={h.note}>{what(flat) || t('за {v}',{v:stayWords(draft)})}</Text>{ready(flat)}<View style={r.priceRow}><Text style={r.cardPrice}>{money(flat.estimate.amount)}</Text><Text style={h.note}>{flat.estimate.unitLabel === 'услуга' ? t('за самую простую услугу') : forStay(flat)}</Text>{!!flat.estimate.window && <Text style={r.window}>−{flat.estimate.window.percent}%</Text>}{!float && <Text style={r.freeTag}>{freeTag(draft)}</Text>}</View>{!!perDay(flat) && <Text numberOfLines={1} style={h.note}>{perDay(flat)}</Text>}</>}</View></View></Pressable>{!!mine && !!onFavorite && <View style={[r.heartOnPhoto, r.heartOnCard]}><Heart on={mine.favorites.includes(flat.id)} title={flat.title} onPress={() => onFavorite(flat.id)} /></View>}</View>
        ))}</ScrollView>{list.length > 1 && !float && (
        <View style={r.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{Array.from({ length: Math.min(DOTS, list.length) }, (_, i) => {
            // More cards than dots: the dots follow the card in view like a window over the strip.
            const first = Math.max(0, Math.min(list.length - DOTS, index - Math.floor(DOTS / 2)));
            return <View key={i} style={[r.dot, first + i === index && r.dotOn]} />;
          })}</View>
      )}{!float && <Text accessibilityRole="header" style={r.counterText}>{list.length > 1 ? t('{v} из {length}',{v:(index + 1),length:list.length}) + ' · ' + t('на {stay}',{stay:stayWords(draft)}) : t('Свободно на {v}',{v:stayWords(draft)})}</Text>}{!float && tips}</View>
  );
}

const r = StyleSheet.create({
  halls: { gap: 8, marginBottom: 12 },
  hallsTitle: { ...type.caption, color: C.muted, fontWeight: '600' },
  hallsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hall: { minHeight: T.control.touch, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: T.radius.md, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.surface, maxWidth: '100%' },
  hallName: { ...type.label, color: C.ink, fontWeight: '600' },
  hallMeta: { ...type.caption, color: C.muted },
  carousel: { marginHorizontal: -16, marginBottom: 4 },
  carouselFloat: { marginHorizontal: 0, marginBottom: 0 },
  carouselContent: { paddingHorizontal: 16, paddingVertical: 8, gap: GAP },
  card: { borderRadius: T.radius.lg, backgroundColor: C.surface, padding: 8, gap: 8, shadowColor: C.ink, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 14, elevation: 4 },
  cardPressed: { opacity: 0.85 },
  // In the sheet under the map the card is flat with a frame (D-001); D-073 (Airbnb): the photo on top across the card,
  // a little lower than in the strip, the name whole on two lines and no «Отмена до подтверждения» (it is in the request).
  cardFlat: { shadowOpacity: 0, elevation: 0, borderWidth: 1, borderColor: C.line, padding: 0, overflow: 'hidden' },
  cardPhotoSide: { height: 132, borderRadius: 0 },
  // The photo comes first and wide, as on the big rental apps (Mobbin, Airbnb): the guest chooses by the picture,
  // then reads the name and the price under it.
  cardRow: { gap: 10 },
  cardPhoto: { width: '100%', height: 156, borderRadius: T.radius.md, overflow: 'hidden', backgroundColor: C.surfaceAlt },
  bestOnPhoto: { position: 'absolute', left: 8, top: 8 },
  bestTag: { ...type.caption, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: T.radius.full, overflow: 'hidden', backgroundColor: C.surface, color: C.ink, fontWeight: '600' },
  heartOnPhoto: { position: 'absolute', right: 4, top: 4 },
  heartOnCard: { right: 12, top: 12 },
  cardBody: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center', paddingHorizontal: 4, paddingBottom: 4 },
  cardBodyFlat: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 12 },
  rating: { ...type.caption, color: C.ink, fontWeight: '600', flexShrink: 0 },
  // Q-712: the rating keeps clear of the ♡ in the corner of the card.
  cardTopHeart: { paddingRight: 40 },
  cardPrice: { ...type.subtitle, color: C.ink, fontWeight: '600' },
  freeTag: { ...type.caption, marginLeft: 'auto', color: C.inkSoft, fontWeight: '600' },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  why: { ...type.caption, color: C.muted, fontWeight: '600' },
  ready: { ...type.caption, color: C.success, fontWeight: '600' },
  readyCheck: { color: C.warning },
  strip: { gap: 12 },
  floatChips: { gap: 8 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  onMap: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
  onMapText: { ...type.label, color: C.accent, fontWeight: '600' },
  // The heart in the list's head: outline when off, black pill when it shows only the saved homes. No red.
  favToggle: { minWidth: 40, height: 36, paddingHorizontal: 12, borderRadius: T.radius.full, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  favToggleOn: { backgroundColor: C.ink, borderColor: C.ink },
  favToggleText: { ...type.label, color: C.ink, fontWeight: '600' },
  favToggleTextOn: { color: C.surface },
  favEmpty: { paddingVertical: 16 },
  counterText: { ...type.label, color: C.inkSoft, fontWeight: '600', textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.lineStrong },
  dotOn: { width: 18, backgroundColor: C.accent },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowPhoto: { width: 112, height: 112, borderRadius: T.radius.md, overflow: 'hidden', backgroundColor: C.surfaceAlt },
  rowHeart: { position: 'absolute', right: 0, top: 0 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowBest: { ...type.caption, position: 'absolute', left: 4, right: 4, bottom: 4, alignSelf: 'flex-start', textAlign: 'center', paddingHorizontal: 4, paddingVertical: 2, borderRadius: T.radius.full, overflow: 'hidden', backgroundColor: C.surface, color: C.ink, fontWeight: '600' },
  rowWhy: { ...type.caption, color: C.ink, fontWeight: '500' },
  perDay: { textAlign: 'right' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  mapFoot: { alignItems: 'center' },
  mapPill: { minHeight: 44, paddingHorizontal: 24, borderRadius: T.radius.full, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  mapPillText: { ...type.label, color: C.surface, fontWeight: '600' },
  rowTitle: { ...type.body, color: C.ink, fontWeight: '600' },
  rowPrice: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'flex-end', gap: 6, marginTop: 'auto' },
  // Codex on #396: on a 320 dp screen the chips after «♡ Избранное» wrap to the next line instead of running off.
  orderRow: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  orderChip: { minHeight: 36, paddingHorizontal: 12, borderRadius: T.radius.full, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  orderChipOn: { backgroundColor: C.ink, borderColor: C.ink },
  orderText: { ...type.label, color: C.ink, fontWeight: '600' },
  orderTextOn: { color: C.surface },
  rowAmount: { ...type.body, color: C.ink, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  lineThumb: { width: 56, height: 56, borderRadius: T.radius.md, overflow: 'hidden', backgroundColor: C.surfaceAlt },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badges: { flexDirection: 'row', gap: 8 },
  back: { minHeight: T.control.touch, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingRight: 12 },
  backIcon: { width: 16, height: 16, tintColor: C.accent, transform: [{ rotate: '180deg' }] },
  backText: { ...type.label, color: C.accent, fontWeight: '600' },
  chosen: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  amount: { alignItems: 'flex-end' },
  best: { ...type.caption, alignSelf: 'flex-start', marginBottom: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: T.radius.full, overflow: 'hidden', backgroundColor: C.accentSoft, color: C.accent, fontWeight: '600' },
  deal: { ...type.caption, marginTop: 4, color: C.muted },
  window: { ...type.caption, marginTop: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: T.radius.full, overflow: 'hidden', backgroundColor: C.accentSoft, color: C.accent, fontWeight: '600' },
  book: { minHeight: 40, borderRadius: T.radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent },
  bookText: { ...type.label, color: C.onAccent, fontWeight: '600' }
});
