import { t } from './i18n';
import { canReapply } from './application-status';

type Row = Record<string, any>;

export type JobStepId = 'apply' | 'start' | 'report' | 'accept' | 'pick';
export type JobStep = { id: JobStepId; label: string };

// What the cleaner does next with a cleaning: answer an open one, start when the guest has left, send the report.
// The card of the job, the map of the site and the map of the app all offer this one step as their main button.
// With the clock given, «Начать уборку» is not offered earlier than an hour before the start: the server refuses it (Q-642).
export function cleanerStep(job: Row | null | undefined, application: Row | undefined, userId: string, clock?: number): JobStep | null {
  if (!job) return null;
  if (job.status === 'open') return !application || canReapply(application.status, application.owner_rejected, job.regular) ? { id: 'apply', label: t('Откликнуться') } : null;
  if (job.assigned_to !== userId) return null;
  if (job.status === 'assigned') return job.checkout_confirmed && !tooEarly(job, clock) ? { id: 'start', label: t('Начать уборку') } : null;
  return job.status === 'in_progress' ? { id: 'report', label: t('Сдать отчёт') } : null;
}

// The server lets the work start one hour before the job (lib/service.ts, action start).
export function tooEarly(job: Row, clock?: number): boolean {
  return clock !== undefined && Number(job.start) - 3600 > clock;
}

// Q-896: «Поехали» six hours early led to a route and a «я на месте» the server refuses (409, not earlier than an hour).
// The way there is offered from an hour and a half before the start; before that the card says when to leave.
export function goEarly(job: Row, clock?: number): boolean {
  return clock !== undefined && Number(job.start) - 5400 > clock;
}
// Q-936: never «Выезд к завтра 11:55». Q-1003: «Выйти к 11:30», not «Выезд»: next to «ждём выезда гостя» it read as the
// guest's checkout. The row already names the day of the cleaning, so the day is said only when one leaves the day before.
export function leaveBy(job: Row, clock: number): string {
  const leave = Number(job.start) - 1800, when = startFrom(leave, clock), at = when.lastIndexOf(' '), day = at < 0 ? '' : when.slice(0, at);
  const almaty = (x: number) => Math.floor((x + 5 * 3600) / 86400), sameDay = almaty(leave) === almaty(Number(job.start));
  // Q-978: «02.01» next to «2 января» of the same row read as a code: a date in digits is left out, the row names the day.
  return at < 0 || sameDay || /^\d{1,2}\.\d{2}$/.test(day) ? t('Выйти к {time}', { time: at < 0 ? when : when.slice(at + 1) }) : t('Выйти {day} к {time}', { day, time: when.slice(at + 1) });
}
// The server takes «я на месте» from an hour before the start (lib/service.ts): until then the route says from when.
export function arriveFrom(job: Row, clock?: number): string {
  return tooEarly(job, clock) ? t('Отметить «я на месте» можно с {time}', { time: startFrom(Number(job.start) - 3600, clock!) }) : '';
}

// An open cleaning that overlaps one already assigned to this cleaner (Q-426): a response would only bring the owner a
// 409 on «Выбрать», so the card offers no «Откликнуться» and a response taken back by the assignment says why.
export function busyWith(job: Row | null | undefined, jobs: Row[] | undefined, userId: string): Row | undefined {
  if (!job || job.status !== 'open' || !userId) return undefined;
  return (jobs || []).find(o => o.id !== job.id && o.assigned_to === userId && ['assigned', 'in_progress', 'submitted'].includes(o.status) && Number(o.start) < Number(job.end) && Number(o.end) > Number(job.start));
}

// An open cleaning that overlaps the cleaner's own waiting response to another open one (Q-614): the server answers 409
// («Это время пересекается с вашим откликом…»), so «Все задания» says it instead of «Можно откликнуться».
export function heldBy(job: Row | null | undefined, jobs: Row[] | undefined, applications: Row[] | undefined, userId: string): Row | undefined {
  if (!job || job.status !== 'open' || !userId) return undefined;
  const pending = new Set((applications || []).filter(a => a.user_id === userId && a.status === 'pending').map(a => String(a.job_id)));
  return (jobs || []).filter(o => o.id !== job.id && o.status === 'open' && pending.has(String(o.id)) && Number(o.start) < Number(job.end) && Number(o.end) > Number(job.start)).sort((a, b) => Number(a.start) - Number(b.start))[0];
}

// What the owner does next with a cleaning: choose among those who answered, accept the report.
export function ownerJobStep(job: Row | null | undefined, pending: number): JobStep | null {
  if (!job) return null;
  if (job.status === 'submitted') return { id: 'accept', label: t('Рассмотреть отчёт') };
  return job.status === 'open' && pending > 0 ? { id: 'pick', label: pending > 1 ? t('Выбрать исполнителя') + ' · ' + pending : t('Выбрать исполнителя') } : null;
}

// One line about a cleaning of the cleaner's day, in the cleaner's words.
export function cleanerLine(job: Row, clock?: number): string {
  // A finished cleaning never says «можно начинать» (cleaner audit 2026-12-02): accepted, then paid or waiting for the money.
  // «Оплачено» once the cleaner says the money came; the owner's mark alone is a transfer to check (cleaner audit 2026-12-04).
  if (job.status === 'completed') return job.payment_received_at || job.guarantee === 'paid' ? t('Принята · оплачено') : job.settled_at ? t('Принята · проверьте перевод') : t('Принята · ждёт оплаты');
  if (job.status === 'cancelled') return t('Отменена');
  if (job.status === 'submitted') return t('На приёмке у владельца');
  if (job.status === 'in_progress') return t('Уборка идёт, подготовьте отчёт');
  if (job.status === 'assigned' && job.checkout_confirmed && tooEarly(job, clock)) return startLine(Number(job.start) - 3600, clock!);
  if (job.booking_id === null && job.checkout_confirmed) return t('Можно начинать в назначенное время');
  return job.checkout_confirmed ? t('Гость выехал, можно начинать') : t('Ждём выезда гостя');
}

// Q-956: «Начать можно с 14:02» today, «Начать можно завтра с 14:02», «Начать можно 31.12 с 14:02» further on.
function startLine(at: number, clock: number): string {
  const when = startFrom(at, clock), cut = when.lastIndexOf(' ');
  if (cut < 0) return t('Начать можно с {time}', { time: when });
  const hm = when.slice(cut + 1), day = when.slice(0, cut);
  return day === t('завтра {time}', { time: '' }).trim() ? t('Начать можно завтра с {time}', { time: hm }) : t('Начать можно {date} с {time}', { date: day, time: hm });
}

// «14:30» today, «завтра 14:30», «24.12 14:30» further on; Almaty time as everywhere in the app.
function startFrom(at: number, clock: number): string {
  const d = (x: number) => new Date((x + 5 * 3600) * 1000), a = d(at), c = d(clock);
  const hm = String(a.getUTCHours()).padStart(2, '0') + ':' + String(a.getUTCMinutes()).padStart(2, '0');
  const day = (x: Date) => Math.floor(x.getTime() / 86400000), gap = day(a) - day(c);
  return gap <= 0 ? hm : gap === 1 ? t('завтра {time}', { time: hm }) : String(a.getUTCDate()).padStart(2, '0') + '.' + String(a.getUTCMonth() + 1).padStart(2, '0') + ' ' + hm;
}

// Q-897: in «Задания рядом» the jobs one cannot answer (they clash with one's own cleaning or response) go to the end of
// their day, as in «Рядом» (JobList clashLast); the heading of the day stays on its first row.
export function clashLastRows<R extends { id: string; title: string }>(rows: R[], clash: (id: string) => boolean): R[] {
  const groups: R[][] = [];
  rows.forEach((r, i) => { if (i === 0 || r.title) groups.push([]); groups[groups.length - 1].push(r); });
  return groups.flatMap(g => {
    const head = g[0].title, list = [...g.filter(r => !clash(r.id)), ...g.filter(r => clash(r.id))];
    return list.map((r, i) => ({ ...r, title: i === 0 ? head : '' }));
  });
}
