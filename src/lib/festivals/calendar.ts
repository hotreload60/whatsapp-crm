// Festival calendar. A festival switches itself on and off by date, so a
// theme can be merged days early. To add one: add an entry here, its texts
// under "Festival" in messages/*.json, and its look in components/festival.

export type FestivalTheme = 'newYear';
export type FestivalPhase = 'countdown' | 'live';

export interface Festival {
  /** Unique per occasion; remembers who has already seen the celebration. */
  id: string;
  /** Used in the preview link: ?festival=<slug>. */
  slug: string;
  theme: FestivalTheme;
  year: number;
  /** All times are exact moments, written in India time. */
  countdownFrom: string;
  startsAt: string;
  endsAt: string;
}

export interface ActiveFestival {
  festival: Festival;
  phase: FestivalPhase;
}

export const FESTIVALS: readonly Festival[] = [
  {
    id: 'new-year-2027',
    slug: 'new-year',
    theme: 'newYear',
    year: 2027,
    countdownFrom: '2026-12-31T00:00:00+05:30',
    startsAt: '2027-01-01T00:00:00+05:30',
    endsAt: '2027-01-04T00:00:00+05:30',
  },
];

export function activeFestival(now: number, list: readonly Festival[] = FESTIVALS): ActiveFestival | null {
  for (const festival of list) {
    if (now < Date.parse(festival.countdownFrom) || now >= Date.parse(festival.endsAt)) continue;
    return { festival, phase: now < Date.parse(festival.startsAt) ? 'countdown' : 'live' };
  }
  return null;
}

/** The next moment at which activeFestival() gives a different answer. */
export function nextChange(now: number, list: readonly Festival[] = FESTIVALS): number | null {
  const times = list
    .flatMap((f) => [f.countdownFrom, f.startsAt, f.endsAt])
    .map((t) => Date.parse(t))
    .filter((t) => t > now);
  return times.length ? Math.min(...times) : null;
}

/** Seconds before the start in the "-countdown" preview. */
const PREVIEW_LEAD_MS = 20_000;

/**
 * Preview: "new-year" acts as if the festival started an hour ago,
 * "new-year-countdown" as if it starts in 20 seconds. Returns how far to
 * move the clock, or null for an unknown value.
 */
export function previewShift(value: string | null, now: number, list: readonly Festival[] = FESTIVALS): number | null {
  if (!value) return null;
  for (const f of list) {
    if (value === f.slug) return Date.parse(f.startsAt) + 3_600_000 - now;
    if (value === `${f.slug}-countdown`) return Date.parse(f.startsAt) - PREVIEW_LEAD_MS - now;
  }
  return null;
}

/** 3 661 000 → "01:01:01". Never negative. */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
