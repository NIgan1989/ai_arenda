import {t} from './i18n';

// «Что будет дальше» for a guest (the tester's notes of 2026-11-29): after «Забронировать» it was not clear how long to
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
  const arrivalOpen = now >= Math.min(Number(b.start) || 0, Number(terms.early_checkin_at) || Number(b.start) || 0) - 15 * 60;
  const left = Math.max(0, Math.round(((Number(b.expires_at) || now) - now) / 60));
  const payNote = paid
    ? t('Владелец подтвердил оплату.')
    : told
      ? t('Владелец проверяет перевод.')
      : prepay > 0 && prepay < 100
        ? t('Предоплата {percent}% после подтверждения, остальное при заселении.', {percent: prepay})
        : prepay >= 100
          ? t('Оплата после подтверждения, по реквизитам из карточки брони.')
          : t('Всю сумму платите при заселении, когда вы на месте. Заранее не переводите.');
  const steps: Omit<PathStep, 'state'>[] = [
    {id: 'request', title: t('Заявка'), note: requested ? (left > 0 ? t('Владелец ответит в течение {n} мин. Если не ответит, заявка снимется сама, деньги не нужны.', {n: Math.min(15, left)}) : t('Ждём ответа владельца.')) : t('Владелец подтвердил бронь.')},
    {id: 'address', title: t('Адрес и инструкция'), note: requested ? t('Точный адрес и инструкция появятся здесь после подтверждения.') : t('Адрес уже в карточке. Инструкция по заселению придёт за час до заезда.')},
    {id: 'pay', title: t('Оплата владельцу'), note: payNote + (deposit && !paid ? ' ' + t('Депозит {sum} — при заселении, владелец вернёт его после выезда.', {sum: tenge(deposit)}) : '')},
    {id: 'checkin', title: t('Заселение'), note: t('Войдите по инструкции и нажмите «Я заселился». Если вас не впускают, нажмите «Не получается заселиться».')},
  ];
  // Where the guest is now: the request, then the payment owed before the arrival, then the arrival itself.
  const payFirst = !paid && prepay > 0;
  const at = requested ? 0 : payFirst && !told ? 2 : !arrivalOpen ? 1 : !paid ? 2 : 3;
  return steps.map((step, i) => ({...step, state: i < at || (i === 2 && paid) ? 'done' : i === at ? 'now' : 'next'}));
}

/** «Как проходит заселение» on the page of a home: the questions a guest asks before booking, answered for this home. */
export function stayQuestions(p: Row): {q: string; a: string}[] {
  const policy = p.policy || {}, d = p.details || {};
  const deposit = Number(policy.deposit) || 0;
  const prepay = Number(policy.prepay_percent);
  return [
    {q: t('Что после «Забронировать»?'), a: policy.auto_confirm ? t('Бронь подтверждается сразу. Адрес и что делать дальше появятся в карточке брони.') : t('Владелец отвечает в течение 15 минут. Пока он не подтвердил, платить ничего не нужно; если не ответит, заявка снимется сама.')},
    {q: t('Когда и как платить?'), a: (prepay === 0 ? t('При заселении, когда вы на месте.') : t('Как написано в карточке брони: при заселении или предоплата после подтверждения.')) + ' ' + t('Деньги идут владельцу напрямую, только по реквизитам из карточки брони. После перевода нажмите «Я оплатил» и приложите чек. Сервис с гостя комиссию не берёт.')},
    {q: t('Как получить ключи?'), a: keysWords(d.checkinMethod) + ' ' + t('Инструкция по заселению придёт в карточку брони за час до заезда.')},
    {q: t('Что с депозитом?'), a: deposit ? t('Депозит {sum} отдаёте владельцу при заселении. Он вернёт его в течение 3 рабочих дней после выезда, если не было ущерба.', {sum: tenge(deposit)}) : t('Для этого жилья депозит не нужен.')},
    {q: t('Если что-то пошло не так?'), a: t('Не впускают или жилья нет по адресу — нажмите «Не получается заселиться» в карточке брони, обращение сразу получит сотрудник сервиса. Остальные вопросы — в чате брони.')},
  ];
}

// «Где взять ключи?», «как попасть в квартиру», «код от домофона»: asked of the AI administrator, answered from the
// guest's own nearest booking at once, without the model (the tester waited and got no answer, 2026-11-29).
const KEYS = /ключ|как\s+(?:попасть|войти|зайти|заселиться)|код\s+(?:от|для)\s+(?:двер|замк|сейф|домофон)|домофон|кодов\S*\s+замок/u;
export const keysQuestion = (text: string) => KEYS.test(String(text).toLocaleLowerCase('ru').replace(/ё/g, 'е'));

/** The answer to a keys question; `b` is the guest's nearest request or booking with `method` of its listing. */
export function keysAnswer(b: Row | null | undefined, method: unknown, when: (at: number) => string): string {
  if (!b) return t('Ключи передаёт владелец жилья после того, как подтвердит бронь. Как именно — написано на странице жилья в «Как проходит заселение», а после брони — в её карточке.');
  if (b.status === 'requested') return t('Сначала владелец подтверждает заявку «{title}», обычно в течение 15 минут. Потом в карточке брони появятся адрес и инструкция.', {title: String(b.title || '')}) + ' ' + keysWords(method);
  return t('По брони «{title}», заезд {when}:', {title: String(b.title || ''), when: when(Number(b.start))}) + ' ' + keysWords(method) + ' ' + t('Инструкция по заселению придёт в карточку брони за час до заезда. Если чего-то не хватает, напишите владельцу в чате брони.');
}
