import { describe, expect, it } from 'vitest';

import { buildTimeline, type TimelineRows } from './timeline';

const none: TimelineRows = { createdAt: '2026-12-01T00:00:00Z', journeys: [], callbacks: [], callbackEvents: [], payments: [], screenshots: [], convertedAt: null, notes: [], moves: [], deals: [] };
const name = (id: string | null) => (id ? `N-${id}` : null);
const build = (r: Partial<TimelineRows>) => buildTimeline({ ...none, ...r }, name, (n) => `₹${n}`);

describe('contact timeline', () => {
  it('newest first, whatever the source', () => {
    const t = build({
      notes: [{ note_text: 'Call after 5', created_at: '2026-12-03T00:00:00Z', user_id: 'a' }],
      payments: [{ amount: 1000, method: 'upi', note: null, paid_on: '2026-12-04', created_at: '2026-12-04T09:00:00Z', created_by: 'b' }],
      moves: [{ to_caller_id: 'c', actor_id: null, reason: 'ROUND_ROBIN', created_at: '2026-12-02T00:00:00Z' }],
    });
    expect(t.map((e) => e.title)).toEqual(['Payment of ₹1000 recorded', 'Note', 'Given to N-c', 'Added to contacts']);
    expect(t[0]).toMatchObject({ detail: 'UPI · paid on 04/12/2026', actor: 'N-b' });
  });

  it('a running journey has a start only, a finished one also an end', () => {
    const j = { name: 'Webinar', entered_at: '2026-12-02T00:00:00Z' };
    expect(build({ journeys: [{ ...j, status: 'waiting', completed_at: null }] })).toHaveLength(2);
    expect(build({ journeys: [{ ...j, status: 'exited', completed_at: '2026-12-05T00:00:00Z' }] })[0].title).toBe('Left the journey “Webinar”');
  });

  it('a callback change is listed once, logged or not', () => {
    const c = { id: 'x', status: 'done', source: 'Call me', requested_at: '2026-12-02T00:00:00Z', handled_at: '2026-12-03T00:00:00Z', handled_by: 'a' };
    const titles = (r: Partial<TimelineRows>) => build(r).map((e) => e.title);
    const want = ['Callback done', 'Asked for a callback', 'Added to contacts'];
    expect(titles({ callbacks: [c] })).toEqual(want);
    expect(titles({ callbacks: [c], callbackEvents: [{ callback_id: 'x', kind: 'status', value: 'done', detail: null, actor_id: 'a', created_at: '2026-12-03T00:00:00Z' }] })).toEqual(want);
  });
});
