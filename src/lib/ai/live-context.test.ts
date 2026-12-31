import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const load = vi.hoisted(() => vi.fn());
vi.mock('@/lib/inbox/broadcast-messages', () => ({ loadBroadcastMessages: load }));

import { buildLiveContext } from './live-context';

/** A database where every table is empty. */
const chain = (): unknown =>
  new Proxy({}, { get: (_t, k) => (k === 'then' ? (f: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null, count: 0 }).then(f) : () => chain()) });
const db = { from: () => chain() } as unknown as SupabaseClient;
const now = new Date('2026-12-31T10:00:00Z');

describe('recent broadcasts in the AI facts', () => {
  beforeEach(() => {
    load.mockReset().mockResolvedValue([
      { status: 'delivered', content_text: 'Flat 20% off', created_at: '2026-12-31T08:00:00Z' },
      { status: 'failed', content_text: 'Never arrived', created_at: '2026-12-31T07:00:00Z' },
    ]);
  });
  it('are added for a normal workspace, without the failed ones', async () => {
    const facts = await buildLiveContext(db, 'a', 'c', false, now);
    expect(facts).toContain('Flat 20% off');
    expect(facts).not.toContain('Never arrived');
  });
  it('leave a webinar workspace exactly as it was', async () => {
    expect(await buildLiveContext(db, 'a', 'c', true, now)).not.toContain('Broadcasts');
    expect(load).not.toHaveBeenCalled();
  });
});
