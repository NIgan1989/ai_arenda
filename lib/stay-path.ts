import {checkinOpen} from './checkin-window';
import {t} from './i18n';
import {prepaySum} from './prepay';

// «Этапы брони» («Что будет дальше») for a guest (the tester's notes of 2026-11-29): after «Забронировать» it was not clear how long to
// wait, when to pay, how the keys are handed and what the deposit is. The same words go to three places, so they never
// disagree: the path of a booking in its card (stayPath), the questions on the page of a home (stayQuestions) and the
// answer of the AI administrator to «где взять ключи» (keysAnswer). The rules themselves are in the guest terms
// (lib/legal-documents.ts, sections 2–4) and lib/prepay.ts.
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const tenge = (n: number) => Number(n).toLocaleString('ru-RU').replace(/ | /g, ' ') + ' ₸';

/** How the keys are handed for each check-in method of the listing (lib/listings.ts checkinMethods). */
export function keysWords(method: unknown): string {
  if (method === 'lockbox') return t('Ключи лежат в сейфе для ключей. Код от сейфа владелец присылает в чате брони перед заездом.');
  if (method === 'smartlock') return t('На двери кодовый замок. Код владелец присылает в чате брони перед заездом.');
  if (method === 'reception') return t('Ключи выдают на стойке регистрации: назовите имя, на которое оформлена бронь.');
  return t('Владелец встречает вас и передаёт ключи. Время встречи — время заезда из брони.');
}

export type PathStep = {id: 'request' | 'address' | 'pay' | 'checkin'; title: string; note: string; state: 'done' | 'now' | 'next'};

/**
 * The four steps of a booking as the guest goes through them: the request, the address with the instruction,
 * the payment to the owner, the check-in. Only for a request or a confirmed booking before the guest is inside.
 */
export function stayPath(b: Row | null | undefined, now: number): PathStep[] {
  if (!b || !['requested', 'confirmed'].includes(b.status) || b.terms?.actual_checkin || b.terms?.checkin_reported_at) return [];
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
  const owedBefore = !paid && prepay > 0 && !prepaid;
  const left = Math.max(0, Math.round(((Number(b.expires_at) || now) - now) / 60));
  const payNote = paid
    ? t('Оплата подтверждена.')
    : told
      ? t('Платёж на проверке у владельца.')
      : prepaid
        ? t('Предоплата получена, остаток при заселении.')
        : prepay > 0 && prepay < 100
          ? t('Предоплата {percent}%, остаток при заселении.', {percent: prepay})
          : prepay >= 100
            ? t('Полная предоплата после подтверждения.')
            : t('Оплата при заселении. Предоплата не требуется.');
  // How the money goes (the tester of 2026-12-01 asked whether to link a card and what «реквизиты» are): like a taxi
  // paid in cash, the guest transfers to the owner's Kaspi, the service takes nothing from the guest.
  const payHow = paid || told ? '' : requested
    ? t('Пока владелец не подтвердил, платить не нужно. Карту привязывать не нужно: вы переводите владельцу в Kaspi.')
    : (prepay === 0 || prepaid) && !arrivalOpen
      ? t('Карту привязывать не нужно: на месте переведите владельцу в Kaspi по номеру, который откроется здесь за 15 минут до заезда, и нажмите «Я оплатил».')
      : t('Карту привязывать не нужно: переведите владельцу в Kaspi по номеру из этой карточки и нажмите «Я оплатил».');
  const steps: Omit<PathStep, 'state'>[] = [
    {id: 'request', title: t('Подтверждение'), note: requested ? (left > 0 ? t('Ответ владельца в течение {n} мин. Без ответа заявка отменится автоматически.', {n: Math.min(15, left)}) : t('Ожидается ответ владельца.')) : t('Бронь подтверждена.')},
    // «Адрес и доступ» was not understood (2026-12-01): the guest already sees the street, «доступ» meant nothing.
    {id: 'address', title: t('Заселение и ключи'), note: requested ? t('После подтверждения здесь появятся точный адрес с номером квартиры и как получить ключи.') : t('Точный адрес — в этой карточке. Как получить ключи или код, придёт сюда за час до заезда.')},
    {id: 'pay', title: t('Оплата'), note: [payNote, payHow, deposit && !paid ? t('Депозит {sum} отдаёте владельцу при заселении, он вернёт его после выезда.', {sum: tenge(deposit)}) : ''].filter(Boolean).join(' ')},
    {id: 'checkin', title: t('Заселение'), note: t('После входа отметьте «Я заселился». Если нет доступа, нажмите «Не получается заселиться».')},
  ];
  // Where the guest is now: the request, then the payment owed before the arrival, then the arrival itself.
  const at = requested ? 0 : owedBefore && !told ? 2 : !arrivalOpen ? 1 : !paid ? 2 : 3;
  return steps.map((step, i) => ({...step, state: i < at || (i === 2 && paid) ? 'done' : i === at ? 'now' : 'next'}));
}

/** «Как проходит заселение» on the page of a home: the questions a guest asks before booking, answered for this home. */
export function stayQuestions(p: Row): {q: string; a: string}[] {
  const policy = p.policy || {}, d = p.details || {};
  const deposit = Number(policy.deposit) || 0;
  const prepay = Number(policy.prepay_percent);
  return [
    {q: t('Что после «Забронировать»?'), a: policy.auto_confirm ? t('Бронь подтверждается сразу. Адрес и что делать дальше появятся в карточке брони.') : t('Владелец отвечает в течение 15 минут. Пока он не подтвердил, платить ничего не нужно; если не ответит, заявка снимется сама.')},
    {q: t('Когда и как платить?'), a: (prepay === 0 ? t('При заселении, когда вы на месте.') : t('Как написано в карточке брони: при заселении или предоплата после подтверждения.')) + ' ' + t('Карту привязывать не нужно. Вы переводите деньги владельцу в Kaspi по номеру из карточки брони, нажимаете «Я оплатил» и прикладываете чек. Сервис с гостя комиссию не берёт.')},
    {q: t('Как получить ключи?'), a: keysWords(d.checkinMethod) + ' ' + t('Инструкция по заселению придёт в карточку брони за час до заезда.')},
    {q: t('Что с депозитом?'), a: deposit ? t('Депозит {sum} отдаёте владельцу при заселении. Он вернёт его в течение 3 рабочих дней после выезда, если не было ущерба.', {sum: tenge(deposit)}) : t('Для этого жилья депозит не нужен.')},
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
  if (b.status === 'requested') return t('Сначала владелец подтверждает заявку «{title}», обычно в течение 15 минут. Потом в карточке брони появятся адрес и инструкция.', {title: String(b.title || '')}) + ' ' + keysWords(method);
  return t('По брони «{title}», заезд {when}:', {title: String(b.title || ''), when: when(Number(b.start))}) + ' ' + keysWords(method) + ' ' + t('Инструкция по заселению придёт в карточку брони за час до заезда. Если чего-то не хватает, напишите владельцу в чате брони.');
}
