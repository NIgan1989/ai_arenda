// A cleaner's response to a job ends three ways (2026-12-08, Q-040/Q-071): the owner turned it down ('rejected'),
// the cleaner took it back before the owner answered ('withdrawn'), or the cleaner gave up a job already assigned
// ('released'). Only the first is the owner's word; the card says which one happened, and a job the cleaner gave up
// is not offered to them again. A fourth end (2026-12-10, Q-179): the AI administrator took the cleaner off a job they
// did not start ('removed'); that job is not offered to them again either, and the card does not blame the owner.
export const CLOSED_APPLICATIONS=['rejected','withdrawn','released','removed'] as const;
// The cleaner left this job for good: gave it up or was taken off it for not coming. The owner's «no» is final too
// (Q-377, 2026-12-16): a response sent again after «Отклонить» brought the same person back to the owner.
export const leftForGood=(status:unknown)=>status==='released'||status==='removed'||status==='rejected';
export const isLiveApplication=(status:unknown)=>!CLOSED_APPLICATIONS.includes(String(status) as typeof CLOSED_APPLICATIONS[number]);
// A response the cleaner may send again: only after their own withdrawal, never after the owner's no or giving the job up.
export const canReapply=(status:unknown)=>status==='withdrawn';
