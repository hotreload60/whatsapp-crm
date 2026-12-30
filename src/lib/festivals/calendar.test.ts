import { describe, expect, it } from 'vitest';

import en from '../../../messages/en.json';
import es from '../../../messages/es.json';
import ko from '../../../messages/ko.json';
import pt from '../../../messages/pt.json';
import { activeFestival, FESTIVALS, formatCountdown, nextChange, previewShift } from './calendar';

const at = (iso: string) => Date.parse(iso);

describe('festival calendar', () => {
  it('turns New Year on and off by itself, in India time', () => {
    expect(activeFestival(at('2026-12-30T23:59:59+05:30'))).toBeNull();
    expect(activeFestival(at('2026-12-31T00:00:00+05:30'))?.phase).toBe('countdown');
    expect(activeFestival(at('2026-12-31T23:59:59+05:30'))?.phase).toBe('countdown');
    expect(activeFestival(at('2027-01-01T00:00:00+05:30'))?.phase).toBe('live');
    // Midnight in India is still the evening of the 31st in UTC.
    expect(activeFestival(at('2026-12-31T18:30:00Z'))?.phase).toBe('live');
    expect(activeFestival(at('2027-01-03T23:59:59+05:30'))?.phase).toBe('live');
    expect(activeFestival(at('2027-01-04T00:00:00+05:30'))).toBeNull();
  });

  it('knows when to look again', () => {
    expect(nextChange(at('2026-12-31T10:00:00+05:30'))).toBe(at('2027-01-01T00:00:00+05:30'));
    expect(nextChange(at('2027-02-01T00:00:00+05:30'))).toBeNull();
  });

  it('previews through the same calendar', () => {
    const now = at('2026-12-30T12:00:00+05:30');
    expect(activeFestival(now + previewShift('new-year', now)!)?.phase).toBe('live');
    const soon = now + previewShift('new-year-countdown', now)!;
    expect(activeFestival(soon)?.phase).toBe('countdown');
    expect(activeFestival(soon + 20_000)?.phase).toBe('live');
    expect(previewShift('unknown', now)).toBeNull();
    expect(previewShift(null, now)).toBeNull();
  });

  it('formats the countdown', () => {
    expect(formatCountdown(3_661_000)).toBe('01:01:01');
    expect(formatCountdown(86_400_000)).toBe('24:00:00');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });

  it('has ordered dates and texts in every language', () => {
    for (const f of FESTIVALS) {
      expect(at(f.countdownFrom)).toBeLessThan(at(f.startsAt));
      expect(at(f.startsAt)).toBeLessThan(at(f.endsAt));
      const keys = Object.keys(en.Festival[f.theme]);
      for (const m of [es, ko, pt]) expect(Object.keys(m.Festival[f.theme])).toEqual(keys);
    }
  });
});
