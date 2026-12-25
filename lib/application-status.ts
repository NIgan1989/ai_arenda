// A cleaner's response to a job ends three ways (2026-12-08, Q-040/Q-071): the owner turned it down ('rejected'),
// the cleaner took it back before the owner answered ('withdrawn'), or the cleaner gave up a job already assigned
// ('released'). Only the first is the owner's word; the card says which one happened, and a job the cleaner gave up
// is not offered to them again. A fourth end (2026-12-10, Q-179): the AI administrator took the cleaner off a job they
// did not start ('removed'); that job is not offered to them again either, and the card does not blame the owner.
export const CLOSED_APPLICATIONS=['rejected','withdrawn','released','removed'] as const;
// The cleaner left this job for good: gave it up or was taken off it for not coming. The owner's own «Отклонить» is
// final too (Q-377, 2026-12-16: a new response brought the same person back to the owner); a response reset to
// 'rejected' by a new time of the cleaning is not (the server marks the owner's one as owner_rejected).
export const leftForGood=(status:unknown,ownerRejected?:unknown)=>status==='released'||status==='removed'||status==='rejected'&&!!Number(ownerRejected);
export const isLiveApplication=(status:unknown)=>!CLOSED_APPLICATIONS.includes(String(status) as typeof CLOSED_APPLICATIONS[number]);
// A response the cleaner may send again: after their own withdrawal or a reset by a new time, never after the owner's
// «Отклонить» or giving the job up. The regular cleaner of the object may take back a job they gave up (Q-782): the
// server lets them, so every card offers «Откликнуться» to them too.
export const canReapply=(status:unknown,ownerRejected?:unknown,regular?:unknown)=>status==='withdrawn'||status==='rejected'&&!Number(ownerRejected)||status==='released'&&!!Number(regular);
