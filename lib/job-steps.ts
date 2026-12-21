import { t } from './i18n';
import { canReapply } from './application-status';

type Row = Record<string, any>;

export type JobStepId = 'apply' | 'start' | 'report' | 'accept' | 'pick';
export type JobStep = { id: JobStepId; label: string };

// What the cleaner does next with a cleaning: answer an open one, start when the guest has left, send the report.
// The card of the job, the map of the site and the map of the app all offer this one step as their main button.
export function cleanerStep(job: Row | null | undefined, application: Row | undefined, userId: string): JobStep | null {
  if (!job) return null;
  if (job.status === 'open') return !application || canReapply(application.status, application.owner_rejected) ? { id: 'apply', label: t('Откликнуться') } : null;
  if (job.assigned_to !== userId) return null;
  if (job.status === 'assigned') return job.checkout_confirmed ? { id: 'start', label: t('Начать уборку') } : null;
  return job.status === 'in_progress' ? { id: 'report', label: t('Сдать отчёт') } : null;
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
export function cleanerLine(job: Row): string {
  // A finished cleaning never says «можно начинать» (cleaner audit 2026-12-02): accepted, then paid or waiting for the money.
  // «Оплачено» once the cleaner says the money came; the owner's mark alone is a transfer to check (cleaner audit 2026-12-04).
  if (job.status === 'completed') return job.payment_received_at || job.guarantee === 'paid' ? t('Принята · оплачено') : job.settled_at ? t('Принята · проверьте перевод') : t('Принята · ждёт оплаты');
  if (job.status === 'cancelled') return t('Отменена');
  if (job.status === 'submitted') return t('На приёмке у владельца');
  if (job.status === 'in_progress') return t('Уборка идёт, подготовьте отчёт');
  if (job.booking_id === null && job.checkout_confirmed) return t('Можно начинать в назначенное время');
  return job.checkout_confirmed ? t('Гость выехал, можно начинать') : t('Ждём выезда гостя');
}
