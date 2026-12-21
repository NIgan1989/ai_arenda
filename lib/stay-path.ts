import {checkinOpen} from './checkin-window';
import {t} from './i18n';
import {prepaySum} from './prepay';
import {missedStay} from './guest-trips';

// «Этапы брони» («Что будет дальше») for a guest (the tester's notes of 2026-11-29): after «Забронировать» it was not clear how long to
// wait, when to pay, how the keys are handed and what the deposit is. The same words go to three places, so they never
// disagree: the path of a booking in its card (stayPath), the questions on the page of a home (stayQuestions) and the
// answer of the AI administrator to «где взять ключи» (keysAnswer). The rules themselves are in the guest terms
// (lib/legal-documents.ts, sections 2–4) and lib/prepay.ts.
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const tenge = (n: number) => Number(n).toLocaleString('ru-RU').replace(/ | /g, ' ') + ' ₸';

/** How the keys are handed for each check-in method of the listing (lib/listings.ts checkinMethods). */
// The code itself is in the owner's instruction «Как заселиться» of the booking card (mobile/src/CheckinGuide.tsx), which opens
// once the owner confirms the payment: one place for the keys (guest audit 2026-12-02, the chat was a third promise).
export function keysWords(method: unknown): string {
  if (method === 'lockbox') return t('Ключи в сейфе. Код — в «Как заселиться».');
  if (method === 'smartlock') return t('На двери кодовый замок. Код — в «Как заселиться».');
  if (method === 'reception') return t('Ключи выдают на стойке регистрации: назовите имя, на которое оформлена бронь.');
  return t('Владелец встречает вас и передаёт ключи. Время встречи — время заезда из брони.');
}

/** When the owner's instruction with the keys opens: the same rule as /api/operations/access/open (payment confirmed). */
// After a code method the guide was just named («Код — в «Как заселиться»»): the sentence does not repeat it (queue Q-480).
export const keysWhen = (method?: unknown) => method === 'lockbox' || method === 'smartlock'
  ? t('Она откроется в карточке брони после подтверждения оплаты.')
  : t('Инструкция «Как заселиться» с ключами откроется в карточке брони, когда владелец подтвердит оплату.');

/** The deposit in one sentence everywhere: it goes with the payment by Kaspi and comes back within 3 working days (terms 3.4). */
export const depositWords = (sum: number) => t('Депозит {sum} переводите владельцу вместе с оплатой. Депозит вернётся в течение 3 рабочих дней после выезда, если нет ущерба.', {sum: tenge(sum)});

export type PathStep = {id: 'request' | 'pay' | 'checkin'; title: string; note: string; state: 'done' | 'now' | 'next'};

/**
 * The three steps of a booking as the guest goes through them: the owner's answer, the payment with the keys, the check-in.
 * Only for a request or a confirmed booking before the guest is inside. The address is a line of the card itself, not a step
 * (guest audit 2026-12-02: «Заселение и ключи» and «Заселение» were two steps of one moment, the payment between them).
 */
export function stayPath(b: Row | null | undefined, now: number): PathStep[] {
  if (!b || !['requested', 'confirmed'].includes(b.status) || b.terms?.actual_checkin || b.terms?.checkin_reported_at || missedStay(b, now)) return [];
  const requested = b.status === 'requested';
  const terms = b.terms || {};
  const prepay = terms.prepay_percent == null ? 100 : Number(terms.prepay_percent) || 0;
  const deposit = Number(terms.deposit) || 0;
  const paid = b.payment_status === 'owner_verified' && (!deposit || terms.deposit_status !== 'pending');
  const told = !!terms.payment_reported_at;
  const arrivalOpen = checkinOpen(Number(b.start) || 0, now, terms.early_checkin_at);
  // A part prepayment the owner already confirmed keeps payment_status «unpaid» until the rest is paid at the door
  // (lib/finance.ts): it is received, and nothing more is owed before the arrival (the same rule as lib/prepay.ts dueNow).
  const received = Number(terms.paid_amount) || 0;
  const prepaid = !paid && prepay > 0 && prepay < 100 && received > 0 && received >= prepaySum(Number(b.amount) || 0, prepay);
  // When to pay has one answer (guest audit 2026-12-02 found four): at the door the owner's Kaspi number opens here
  // 15 minutes before the arrival; with a prepayment, right after the confirmation.
  const atDoor = prepay === 0 || prepaid;
  const payNote = paid
    ? t('Оплата подтверждена.')
    : told
      ? t('Платёж на проверке у владельца.')
      : [
          prepaid ? t('Предоплата получена, остаток на месте.') : prepay > 0 && prepay < 100 ? t('Предоплата {percent}% после подтверждения, остаток на месте.', {percent: prepay}) : prepay >= 100 ? t('Полная предоплата после подтверждения.') : '',
          requested ? t('Пока владелец не подтвердил, платить не нужно.') : '',
          atDoor && !arrivalOpen
            ? t('Платите на месте: номер Kaspi владельца откроется здесь за 15 минут до заезда.')
            : requested ? '' : t('Переведите владельцу в Kaspi по номеру из этой карточки и проведите «Я оплатил».'),
          t('Карту привязывать не нужно.'),
        ].filter(Boolean).join(' ');
  const steps: Omit<PathStep, 'state'>[] = [
    // The minutes left are on the timer right above: the step does not count them a second time.
    {id: 'request', title: t('Подтверждение'), note: requested ? t('Владелец отвечает в течение 15 минут. Без ответа заявка отменится сама.') : t('Бронь подтверждена.')},
    {id: 'pay', title: t('Оплата и ключи'), note: [payNote, deposit && !paid && !told ? depositWords(deposit) : '', paid ? t('Ключи в «Как заселиться» ниже.') : keysWhen()].filter(Boolean).join(' ')},
    {id: 'checkin', title: t('Заселение'), note: t('На месте проведите «я заселился». Нет доступа — нажмите «Не получается заселиться».')},
  ];
  const at = requested ? 0 : !paid ? 1 : 2;
  return steps.map((step, i) => ({...step, state: i < at ? 'done' : i === at ? 'now' : 'next'}));
}

/** «Как проходит заселение» on the page of a home: the questions a guest asks before booking, answered for this home. */
export function stayQuestions(p: Row): {q: string; a: string}[] {
  const policy = p.policy || {}, d = p.details || {};
  const deposit = Number(policy.deposit) || 0;
  const prepay = Number(policy.prepay_percent);
  return [
    {q: t('Что после «Забронировать»?'), a: policy.auto_confirm ? t('Бронь подтверждается сразу. Адрес и что делать дальше появятся в карточке брони.') : t('Владелец отвечает в течение 15 минут. Пока он не подтвердил, платить ничего не нужно; если не ответит, заявка снимется сама.')},
    {q: t('Когда и как платить?'), a: (prepay === 0 ? t('Платите на месте: номер Kaspi владельца откроется в карточке брони за 15 минут до заезда.') : t('Как написано в карточке брони: на месте или предоплата после подтверждения.')) + ' ' + t('Карту привязывать не нужно: переводите владельцу в Kaspi, нажимаете «Я оплатил» и прикладываете чек. Сервис с гостя комиссию не берёт.')},
    {q: t('Как получить ключи?'), a: keysWords(d.checkinMethod) + ' ' + keysWhen(d.checkinMethod)},
    {q: t('Что с депозитом?'), a: deposit ? depositWords(deposit) : t('Для этого жилья депозит не нужен.')},
    {q: t('Если что-то пошло не так?'), a: t('Не впускают или жилья нет по адресу — нажмите «Не получается заселиться» в карточке брони, обращение сразу получит сотрудник сервиса. Остальные вопросы — в чате брони.')},
  ];
}

// «Где взять ключи?», «как попасть в квартиру», «код от домофона»: asked of the AI administrator, answered from the
// guest's own nearest booking at once, without the model (the tester waited and got no answer, 2026-11-29).
// «ключ» only at the start of a word: «включено в стоимость» is not about keys; «как войти» only into the home.
const KEYS = /(?:^|[^\p{L}])ключ|как\s+(?:попасть|зайти|заселиться)|как\s+войти\s+(?:в\s+(?:квартир|дом|жиль|номер|подъезд)|внутрь)|код\s+(?:от|для)\s+(?:двер|замк|сейф|домофон)|домофон|кодов\S*\s+замок/u;
export const keysQuestion = (text: string) => KEYS.test(String(text).toLocaleLowerCase('ru').replace(/ё/g, 'е'));

/** The answer to a keys question; `b` is the guest's nearest request or booking with `method` of its listing. */
export function keysAnswer(b: Row | null | undefined, method: unknown, when: (at: number) => string): string {
  if (!b) return t('Ключи передаёт владелец жилья после того, как подтвердит бронь. Как именно — написано на странице жилья в «Как проходит заселение», а после брони — в её карточке.');
  if (b.status === 'requested') return t('Сначала владелец подтверждает заявку «{title}», обычно в течение 15 минут. Потом в карточке брони появятся адрес и инструкция «Как заселиться».', {title: String(b.title || '')}) + ' ' + keysWords(method);
  return t('По брони «{title}», заезд {when}:', {title: String(b.title || ''), when: when(Number(b.start))}) + ' ' + keysWords(method) + ' ' + keysWhen(method) + ' ' + t('Если чего-то не хватает, напишите владельцу в чате брони.');
}
