// A cleaner's response to a job ends three ways (2026-12-08, Q-040/Q-071): the owner turned it down ('rejected'),
// the cleaner took it back before the owner answered ('withdrawn'), or the cleaner gave up a job already assigned
// ('released'). Only the first is the owner's word; the card says which one happened, and a job the cleaner gave up
// is not offered to them again.
export const CLOSED_APPLICATIONS=['rejected','withdrawn','released'] as const;
export const isLiveApplication=(status:unknown)=>!CLOSED_APPLICATIONS.includes(String(status) as typeof CLOSED_APPLICATIONS[number]);
// A response the cleaner may send again: after the owner's no or their own withdrawal, never after giving the job up.
export const canReapply=(status:unknown)=>status==='rejected'||status==='withdrawn';
