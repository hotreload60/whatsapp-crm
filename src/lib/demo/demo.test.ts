import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';

import { campaignFrom, demoPhone, parseDemo } from './request';
import { HOURLY_LIMIT, saveDemoRequest } from './save';

const good = { name: ' Asha  Rao ', phone: '98765 43210', business: 'Rao Clinic', best_time: 'evening', plan: 'Growth' };

describe('demo form rules', () => {
  it('reads Indian and foreign numbers, and refuses wrong ones', () => {
    for (const p of ['98765 43210', '09876543210', '+91 98765-43210', '919876543210', '00919876543210']) expect(demoPhone(p)).toBe('919876543210');
    expect(demoPhone('+1 415 555 2671')).toBe('14155552671');
    for (const p of ['', '12345', '1234567890', '98765432101234', '+91 12345 67890', 'abc']) expect(demoPhone(p)).toBeNull();
  });

  it('cleans the input and drops unknown values', () => {
    expect(parseDemo({ ...good, best_time: 'midnight', status: 'done' })).toEqual({
      ok: true,
      value: { name: 'Asha Rao', phone: '919876543210', business: 'Rao Clinic', best_time: null, plan: 'Growth', button: null, campaign: null },
    });
    const bad = parseDemo(null);
    expect(bad.ok ? [] : Object.keys(bad.errors)).toEqual(['name', 'phone', 'business']);
  });

  it('names the ad they came from', () => {
    expect(campaignFrom('?utm_source=ig&utm_campaign=launch')).toBe('ig / launch');
    expect(campaignFrom('?fbclid=x')).toBe('Facebook / Instagram');
    expect(campaignFrom('')).toBeNull();
  });
});

describe('saveDemoRequest', () => {
  const input = (() => {
    const p = parseDemo(good);
    if (!p.ok) throw new Error('bad fixture');
    return p.value;
  })();

  function fake(o: { count?: number; insertError?: { code: string; message: string }; alertError?: boolean }) {
    const inserted: Record<string, unknown[]> = { demo_requests: [], notifications: [] };
    const update = vi.fn(() => ({ eq: async () => ({ error: null }) }));
    const from = (table: string) => ({
      select: () => ({
        gte: async () => ({ count: o.count ?? 0, error: null }),
        eq: () => ({ maybeSingle: async () => ({ data: { times: 2 } }) }),
        or: async () => ({ data: [{ user_id: 'u', account_id: 'a' }, { user_id: 'x', account_id: null }], error: null }),
      }),
      insert: async (row: unknown) => {
        inserted[table].push(row);
        if (table === 'notifications') return { error: o.alertError ? { message: 'no' } : null };
        return { error: o.insertError ?? null };
      },
      update,
    });
    return { db: { from } as unknown as SupabaseClient, inserted, update };
  }

  it('saves a new person and alerts the system admin', async () => {
    const f = fake({});
    expect(await saveDemoRequest(f.db, input)).toEqual({ ok: true, repeat: false });
    expect(f.inserted.notifications).toEqual([[{
      account_id: 'a', user_id: 'u', type: 'demo_request',
      title: 'New demo request: Asha Rao', body: 'Rao Clinic · +919876543210 · Evening · Growth plan',
    }]]);
  });

  it('the same number again updates its row and is not a second lead', async () => {
    const f = fake({ insertError: { code: '23505', message: 'duplicate' } });
    expect(await saveDemoRequest(f.db, input)).toEqual({ ok: true, repeat: true });
    expect(f.update).toHaveBeenCalledWith(expect.not.objectContaining({ campaign: null }));
    expect(f.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'new', times: 3 }));
    expect(f.inserted.notifications).toEqual([]);
  });

  it('says so when nothing was saved, and survives a failed alert', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await saveDemoRequest(fake({ insertError: { code: '42P01', message: 'missing' } }).db, input)).toEqual({ ok: false, reason: 'failed' });
    expect(await saveDemoRequest(fake({ count: HOURLY_LIMIT }).db, input)).toEqual({ ok: false, reason: 'busy' });
    expect(await saveDemoRequest(fake({ alertError: true }).db, input)).toEqual({ ok: true, repeat: false });
  });
});
