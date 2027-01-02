import {amenities,isVenue,kindLabel} from './listings';
import {forms,t} from './i18n';
type Row = Record<string, any>;

// The place to clean, as the cleaner sees it before and after the assignment: photos, the kind of housing, the area
// of the city, its size and what there is to clean. The exact address stays hidden until the owner assigns the cleaner.
// The site (components/job-place.tsx) and the app (mobile/src/JobPlace.tsx) draw the same facts.

export type PlaceFact = { id: 'rooms' | 'area' | 'beds' | 'bath'; value: string; label: string };
export type JobPlaceView = {
  photos: string[];
  kind: string;
  where: string;
  /** «2 этаж из 9»: said next to the area of the city, so the size tiles stay in one row. */
  floor: string;
  /** Short line for a list row or the map: «Апартаменты · 1 комната · 45 м²». */
  summary: string;
  facts: PlaceFact[];
  /** Things on site that matter for cleaning: washer, iron, linen… */
  kit: string[];
  /** What to clean, one item a line. */
  tasks: string[];
  /** Expected time of the cleaning set by the owner, in minutes; 0 when unknown. */
  minutes: number;
  /** The address is known: the cleaner is assigned (or it is the owner). */
  exact: boolean;
  /** Before the assignment: the street and the house, without the flat. */
  street: string;
  /** After the assignment: the whole address with the flat (cleaner audit 2026-12-02: it was hidden behind the district). */
  address: string;
};

const parse = <T,>(value: unknown, fallback: T): T => {
  if (value && typeof value === 'object') return value as T;
  if (typeof value !== 'string' || !value) return fallback;
  try { return JSON.parse(value) as T ?? fallback; } catch { return fallback; }
};

export function plural(n: number, [one, few, many]: [string, string, string]) {
  const tens = n % 100, units = n % 10;
  return tens >= 11 && tens <= 14 ? many : units === 1 ? one : units >= 2 && units <= 4 ? few : many;
}

const KIT = ['washer', 'iron', 'linen', 'towels', 'kitchen', 'elevator'];

// «Сменить бельё, помыть ванную и кухню, вынести мусор» → three lines. Text that does not split cleanly stays whole.
export function cleaningTasks(text: unknown): string[] {
  const full = typeof text === 'string' ? text.trim() : '';
  if (!full) return [];
  // Q-473: the client's wishes of a home order (lib/home-cleaning.ts homeDescription) stay whole, as the client wrote
  // them: cut at commas, «Кот дома, не выпускайте» read as a house rule of its own.
  const at = full.search(/(?:^|\s)Пожелания:\s/u);
  if (at >= 0) {
    const wishes = full.slice(at).replace(/^\s*Пожелания:\s*/u, '').trim();
    return [...(at > 0 ? cleaningTasks(full.slice(0, at)) : []), ...(wishes ? ['Пожелания клиента: ' + wishes] : [])];
  }
  const value = full;
  // «Уборка после выезда: сменить бельё, …»: the heading before the colon is not a task of its own.
  const body = value.replace(/^[^:\n,.;]{3,40}:\s+(?=\S)/u, '');
  const parts = body.split(/\s*(?:\n|;|•|•|,\s+(?=[а-яёa-z])|\.\s+(?=[А-ЯЁA-Z]))\s*/u)
    .map(part => part.replace(/^[-–—*\d.)\s]+/u, '').replace(/[.;,\s]+$/u, '').trim())
    .filter(Boolean);
  if (parts.length < 2 || parts.length > 10 || parts.some(part => part.length < 3)) return [value];
  return parts.map(part => part[0].toLocaleUpperCase('ru') + part.slice(1));
}

// The street and the house, without the flat, entrance, floor or code: the cleaner sees how far it is before answering,
// the rest of the address comes with the assignment. «ул. Абая 12, кв. 45» → «ул. Абая 12».
const PRIVATE_PART = /^(кв|квартира|комн|комната|оф|офис|подъезд|под|этаж|эт|домофон|код|апарт|apt|room|ap)(?=[\s.\d№]|$)/iu;
export function streetAddress(address: unknown): string {
  const text = typeof address === 'string' ? address.trim() : '';
  if (!text) return '';
  const kept: string[] = [];
  for (const part of text.split(/\s*[,;]\s*/)) {
    if (!part || PRIVATE_PART.test(part)) break;
    const cut = part.split(/\s+(?=(?:кв|квартира|оф|офис|подъезд|этаж)(?=[\s.\d№]|$))/iu)[0];
    kept.push(cut);
    if (cut !== part) break;
  }
  return kept.join(', ');
}

export function cleaningTime(minutes: number) {
  if (!minutes) return '';
  // Q-899: one way of saying it everywhere, as «Рядом» and the offer do: «≈ 1,5 ч», under an hour «≈ 40 мин».
  if (minutes < 60) return '≈ ' + t('{n} мин', { n: minutes });
  return '≈ ' + t('{n} ч', { n: String(Math.round(minutes / 30) / 2).replace('.', ',') });
}

export function jobPlace(job: Row | null | undefined): JobPlaceView {
  const j = job || {}, d = parse<Row>(j.property_details, {}) || {};
  const photos = parse<unknown[]>(j.property_photos, []).filter((id): id is string => typeof id === 'string' && !!id);
  // Q-629: a bath, a hall or a court has no sleeping places and no «1 комната» — the room count is the home's words.
  const venue = !!d.type && isVenue(String(d.type));
  const rooms = venue ? 0 : Number(j.rooms) || 0, area = Number(d.area) || 0, beds = venue ? 0 : Number(d.beds) || 0, bath = Number(d.bathrooms) || 0;
  const floor = Number(d.floor), floors = Number(d.floors) || 0;
  const facts: PlaceFact[] = [];
  if (rooms && d.type !== 'room') facts.push({ id: 'rooms', value: String(rooms), label: forms(rooms, 'комната', 'комнаты', 'комнат') });
  if (area) facts.push({ id: 'area', value: t('{area} м²', { area }), label: t('площадь') });
  if (beds) facts.push({ id: 'beds', value: String(beds), label: forms(beds, 'спальное место', 'спальных места', 'спальных мест') });
  if (bath) facts.push({ id: 'bath', value: String(bath), label: forms(bath, 'санузел', 'санузла', 'санузлов') });
  const hasFloor = Number.isFinite(floor) && d.floor !== undefined && d.floor !== null && d.type !== 'house';
  // «Жильё», never «Квартира» for the cleaner (the owner's rule; cleaner audit 2026-12-02).
  const kind = d.type === 'apartment' ? t('Жильё') : kindLabel(d.type);
  const size = [rooms && d.type !== 'room' ? t(forms(rooms, '{n} комната', '{n} комнаты', '{n} комнат'), { n: rooms }) : '', area ? t('{area} м²', { area }) : ''].filter(Boolean);
  const list: string[] = Array.isArray(d.amenities) ? d.amenities : [];
  return {
    photos,
    kind,
    where: [j.city, j.district].filter(Boolean).join(', '),
    floor: !hasFloor ? '' : floor === 0 ? t('цокольный этаж') : floors ? t('{floor} этаж из {floors}', { floor, floors }) : t('{floor} этаж', { floor }),
    summary: [kind, ...size].join(' · '),
    facts,
    kit: KIT.filter(key => list.includes(key)).map(key => amenities[key]),
    tasks: cleaningTasks(j.description),
    minutes: Number(j.cleaning_minutes) || 0,
    exact: !!j.address,
    street: j.address ? '' : String(j.street || ''),
    address: j.address ? String(j.address).trim() : '',
  };
}
