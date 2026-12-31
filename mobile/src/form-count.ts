// What the guest's form says while it is being filled (concept of 2026-11-26, Airbnb «Show 307 places»): how many
// places the conditions find, how many of them are of each class, and what places usually cost here.
// One answer of /api/public/matching without the class counts every class; the class is then applied here, the same
// simple filter as lib/smart-matching.ts rankMatches. Nothing about the search changes. Covered by mobile/tests/form-count.test.mjs.
import { allKinds, categoryOf, draftUnits, type GuestDraft } from './ai-request';

type Row = Record<string, any>;
export type FormCount = {
  total: number; // what «Показать» will find
  classes: Record<string, number>; // places of each class among those found without the class
  low: number | null; // what a place usually costs per day (per hour, per guest): the middle half of the prices
  high: number | null;
  // The price slider (D-002): the cheapest and the dearest price per day of the places found without a price, and how
  // many places fall in each of BARS equal steps between them (the histogram over the slider).
  min: number | null;
  max: number | null;
  bars: number[];
  // D-092: the prices themselves while there are few of them: the slider draws a dot for each instead of bars.
  prices?: number[];
};
export const BARS = 16;
// D-092: under this many prices the histogram looks like a barcode; the slider shows a dot per place and quick chips.
export const FEW = 15;

/** The conditions the count asks for: every one but the class and the price, so that one answer counts every class
 * and draws the prices under the slider; both are applied here. */
export const countDraft = (draft: GuestDraft): GuestDraft => ({ ...draft, classes: [], maxPrice: '', minPrice: '', perUnit: true });

const round = (v: number) => (v >= 5000 ? Math.round(v / 1000) * 1000 : Math.round(v / 100) * 100);
const quartile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)))];

/** The count of an answer found for countDraft(draft): a matching search returns every match (lib/service.ts publicSearch). */
export function formCount(draft: GuestDraft, properties: Row[]): FormCount {
  const classes: Record<string, number> = {};
  const asked = draft.classes || [];
  // The price of one day (hour, guest) of the places found; the price the guest chose is applied here, as the server
  // does (smart-matching.ts rankMatches compares the whole stay, which is the price of one day times the days).
  const per = categoryOf(draft) === 'banquet' ? Math.max(1, draft.guests) : Math.max(1, draftUnits(draft));
  const each = (p: Row) => Number(p.estimate?.amount) / per;
  const whole = draft.perUnit ? 1 : per, top = Number(draft.maxPrice) / whole || Infinity, bottom = Number(draft.minPrice) / whole || 0;
  const priced = (p: Row) => (!Number.isFinite(top) || each(p) <= top) && each(p) >= bottom;
  // Q-604: the number by each class counts what «Показать» would find with that class: the price applies to it too.
  for (const p of properties) if (p.stay_class && priced(p)) classes[p.stay_class] = (classes[p.stay_class] || 0) + 1;
  const total = properties.filter(p => (!asked.length || asked.includes(p.stay_class)) && priced(p)).length;
  const prices = properties.map(each).filter(v => v > 0).sort((a, b) => a - b);
  const enough = prices.length >= 5;
  const min = prices.length ? Math.floor(prices[0]) : null, max = prices.length ? Math.ceil(prices[prices.length - 1]) : null;
  const bars = Array.from({ length: BARS }, () => 0);
  if (min !== null && max !== null) for (const v of prices) bars[Math.min(BARS - 1, Math.floor(((v - min) / Math.max(1, max - min)) * BARS))]++;
  return { total, classes, low: enough ? round(quartile(prices, 0.25)) : null, high: enough ? round(quartile(prices, 0.75)) : null, min, max, bars, prices: prices.length < FEW ? prices.map(v => Math.round(v)) : undefined };
}

/** «Сбросить»: what the guest chose is taken off; the day, the guests, the city and the category stay. */
export function resetDraft(draft: GuestDraft): GuestDraft {
  const category = categoryOf(draft);
  return { ...draft, district: '', near: null, maxPrice: '', minPrice: '', perUnit: true, priority: 'balanced', features: [], kinds: allKinds(category), rooms: '', classes: [], maxFloor: 0 };
}
/** Whether «Сбросить» has anything to take off. */
export function hasChoices(draft: GuestDraft) {
  const clean = resetDraft(draft);
  return draft.district.trim() !== '' || !!draft.near || !!draft.maxPrice || !!draft.minPrice || draft.priority !== 'balanced' || draft.features.length > 0
    || draft.kinds.length !== clean.kinds.length || !!draft.rooms || !!draft.classes?.length || !!draft.maxFloor;
}
