import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/ai/config', () => ({ loadAiConfig: vi.fn() }));
vi.mock('@/lib/ai/vision', () => ({ describeImageMessage: vi.fn() }));
vi.mock('@/lib/payments/tracking', () => ({ ensureTag: vi.fn(), stopRunsExitingOnTag: vi.fn() }));

import { classifyReceipt, dayRange, isDay, istDay, readAmount, syncReceipts } from './report';
import { reportAccess } from './report-access';
import { reportDayAt } from './report-job';
import { totalsOf, type Receipt } from './report-types';

const at = Date.parse('2026-12-28T06:00:00Z');
const H = 3600e3;
const kind = (text: string, ctx: Partial<Parameters<typeof classifyReceipt>[1]> = {}) => classifyReceipt({ text, at }, { before: [], recorded: 0, price: null, ...ctx });

describe('reading a receipt', () => {
  it('amounts as the image reader writes them', () => {
    expect(readAmount('PAYMENT RECEIPT: ₹12,600 paid to X on 28 Dec 2026.')).toBe(12600);
    expect(readAmount('PAYMENT RECEIPT: Rs. 1,000.50 to X')).toBe(1000.5);
    expect(readAmount('PAYMENT RECEIPT: INR 500 to X')).toBe(500);
    expect(readAmount('PAYMENT RECEIPT: paid on 28 Dec 2026')).toBeNull();
  });
  it('a small first payment is an advance', () => {
    expect(kind('PAYMENT RECEIPT: ₹1,000 successful')).toMatchObject({ tag: 'advance_paid', excluded: null });
    expect(kind('PAYMENT RECEIPT: ₹1,000 successful', { price: 13600 })).toMatchObject({ tag: 'advance_paid' });
  });
  it('advance plus the balance is a full payment', () => {
    const before = [{ at: at - 100 * H, amount: 1000 }];
    expect(kind('PAYMENT RECEIPT: ₹12,600 successful', { before, price: 13600 }).tag).toBe('full_paid');
    expect(kind('PAYMENT RECEIPT: ₹12,600 successful', { recorded: 1000, price: 13600 }).tag).toBe('full_paid');
    expect(kind('PAYMENT RECEIPT: ₹5,000 successful', { before, price: 13600 }).tag).toBe('partial_paid');
    // Receipt and record are the same money: not added together.
    expect(kind('PAYMENT RECEIPT: ₹11,700 successful', { before, recorded: 1000, price: 13600 }).tag).toBe('partial_paid');
  });
  it('money recorded before the screenshot arrived is not counted twice', () => {
    expect(kind('PAYMENT RECEIPT: ₹1,000 successful', { recorded: 13600, price: 13600 }).tag).toBe('advance_paid');
    expect(kind('PAYMENT RECEIPT: ₹6,300 successful', { before: [{ at: at - 48 * H, amount: 1000 }], recorded: 7300, price: 13600 }).tag).toBe('partial_paid');
  });
  it('without a price, at least the cheapest plan is full', () => {
    expect(kind('PAYMENT RECEIPT: ₹5,500 successful').tag).toBe('full_paid');
    expect(kind('PAYMENT RECEIPT: ₹1,000 successful', { price: 1000 }).tag).toBe('advance_paid');
  });
  it('the same receipt again, and a failed one, are not counted', () => {
    expect(kind('PAYMENT RECEIPT: ₹1,000 successful', { before: [{ at: at - H, amount: 1000 }] })).toMatchObject({ tag: null, excluded: 'repeat' });
    expect(kind('PAYMENT RECEIPT: ₹1,000 successful', { before: [{ at: at - 72 * H, amount: 1000 }] })).toMatchObject({ tag: 'partial_paid', excluded: null });
    expect(kind('PAYMENT RECEIPT: ₹1,000, payment pending')).toMatchObject({ tag: null, excluded: 'failed' });
  });
  it('an unreadable amount is left for a person', () => {
    expect(kind('PAYMENT RECEIPT: paid successfully')).toEqual({ amount: null, tag: null, excluded: null });
  });
});

describe('days are days in India', () => {
  it('starts at midnight IST', () => {
    expect(dayRange('2026-12-28')).toEqual({ from: '2026-12-27T18:30:00.000Z', to: '2026-12-28T18:30:00.000Z' });
    expect(istDay(new Date('2026-12-27T18:30:00Z'))).toBe('2026-12-28');
    expect(istDay(new Date('2026-12-27T18:29:59Z'))).toBe('2026-12-27');
  });
  it('only real dates', () => {
    expect(isDay('2026-12-28')).toBe(true);
    for (const v of ['2026-02-30', '28-12-2026', '', null, '2026-12-28T00:00']) expect(isDay(v)).toBe(false);
  });
  it('saved from 11 PM; late ones after midnight', () => {
    expect(reportDayAt(new Date('2026-12-28T17:29:00Z'))).toBeNull();
    expect(reportDayAt(new Date('2026-12-28T17:30:00Z'))).toBe('2026-12-28');
    expect(reportDayAt(new Date('2026-12-28T18:35:00Z'))).toBe('2026-12-28');
    expect(reportDayAt(new Date('2026-12-28T19:30:00Z'))).toBeNull();
    expect(reportDayAt(new Date('2026-12-28T17:31:00Z'))).toBeNull(); // every fifth minute only
  });
});

it('totals leave out what is not counted', () => {
  const r = (x: Partial<Receipt>) => ({ amount: 1000, tag: 'advance_paid', excluded: null, matched: true, ...x }) as Receipt;
  const t = totalsOf([r({}), r({ amount: 13600, tag: 'full_paid' }), r({ tag: null, excluded: 'repeat' }), r({ amount: null, tag: null, matched: false })]);
  expect(t.all).toEqual({ count: 3, amount: 14600 });
  expect(t.byTag.advance_paid).toEqual({ count: 1, amount: 1000 });
  expect(t).toMatchObject({ notCounted: 1, unmatched: 1, noAmount: 1, untagged: { count: 1, amount: 0 } });
});

describe('storing the receipts of a day', () => {
  let tables: Record<string, unknown[]>;
  let writes: { table: string; op: string; v: unknown }[];
  let hiddenRows: unknown[] = [];
  const db = {
    from(table: string) {
      const b: Record<string, unknown> = {};
      let onlyHidden = false;
      for (const m of ['select', 'eq', 'in', 'gte', 'lt', 'is', 'ilike', 'order', 'range']) b[m] = (_c: unknown, v: unknown) => ((onlyHidden ||= v === 'hidden'), b);
      b.upsert = (v: unknown) => (writes.push({ table, op: 'upsert', v }), b);
      b.update = (v: unknown) => (writes.push({ table, op: 'update', v }), b);
      b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: onlyHidden ? hiddenRows : (tables[table] ?? []), error: null }).then(ok);
      return b;
    },
  } as never;
  const image = (id: string, transcript: string | null, tags: string[] = ['webinar_registered'], caller = 'c1') => ({
    id,
    conversation_id: `v-${id}`,
    created_at: '2026-12-28T06:00:00Z',
    media_url: 'u',
    transcript,
    conversations: { contact_id: `p-${id}`, contacts: { name: id, phone: '91', assigned_caller_id: caller, contact_tags: tags.map((name) => ({ tags: { name } })) } },
  });
  beforeEach(() => ((tables = {}), (writes = []), (hiddenRows = [])));

  it('adds new receipts, leaves other images and stored rows alone', async () => {
    tables = {
      messages: [image('a', 'PAYMENT RECEIPT: ₹1,000 successful'), image('b', 'A plate of food'), image('c', 'PAYMENT RECEIPT: ₹2,000 successful', []), image('d', null), image('e', null, [], 'c2')],
      payment_screenshots: [{ id: 's-c', message_id: 'c', matched: false }],
    };
    const unread = await syncReceipts(db, 'acct', { day: '2026-12-28' }, 'c1');
    expect(writes).toHaveLength(1);
    expect(writes[0].v).toEqual([expect.objectContaining({ message_id: 'a', amount: 1000, tag: 'advance_paid', matched: true, contact_name: 'a' })]);
    // Unread images: only this caller's leads.
    expect(unread.map((u) => u.name)).toEqual(['d']);
  });

  it('the same receipt twice in one second counts once', async () => {
    const same = (id: string) => ({ ...image(id, 'PAYMENT RECEIPT: ₹1,000 successful'), conversation_id: 'v' });
    tables = { messages: [same('a'), same('b')] };
    await syncReceipts(db, 'acct', { day: '2026-12-28' });
    expect((writes[0].v as { excluded: string | null }[]).map((x) => x.excluded)).toEqual([null, 'repeat']);
  });

  it('read last but sent first: the one already counted stays the only one', async () => {
    const first = { ...image('a', 'PAYMENT RECEIPT: ₹1,000 successful'), conversation_id: 'v' };
    const counted = (received_at: string) => [{ id: 's', message_id: 'b', matched: true, conversation_id: 'v', amount: 1000, received_at }];
    tables = { messages: [first], payment_screenshots: counted('2026-12-28T06:00:04Z') };
    await syncReceipts(db, 'acct', { messageId: 'a' });
    expect(writes[0].v).toEqual([expect.objectContaining({ tag: null, excluded: 'repeat' })]);
    // A payment ten days later is another payment.
    writes = [];
    tables.payment_screenshots = counted('2027-01-07T06:00:00Z');
    await syncReceipts(db, 'acct', { messageId: 'a' });
    expect(writes[0].v).toEqual([expect.objectContaining({ tag: 'advance_paid', excluded: null })]);
  });

  it('a hidden test does not count as paid before', async () => {
    const one = (id: string, h: number, text: string) => ({ ...image(id, `PAYMENT RECEIPT: ${text} successful`), conversation_id: 'v', created_at: `2026-12-28T0${h}:00:00Z` });
    const day = [one('test', 5, '₹3,000'), one('real', 6, '₹1,000')];
    const tagOfReal = async (excluded: string) => {
      writes = [];
      hiddenRows = excluded === 'hidden' ? [{ message_id: 'test' }] : [];
      tables = { messages: day, payment_screenshots: [{ id: 's', message_id: 'test', matched: true, conversation_id: 'v', amount: 3000, received_at: day[0].created_at }] };
      await syncReceipts(db, 'acct', { day: '2026-12-28' });
      return (writes[0].v as { tag: string }[])[0].tag;
    };
    expect(await tagOfReal('failed')).toBe('partial_paid');
    expect(await tagOfReal('hidden')).toBe('advance_paid');
  });

  it('someone who registered later is matched, nothing else changes', async () => {
    tables = { messages: [image('c', 'PAYMENT RECEIPT: ₹2,000 successful')], payment_screenshots: [{ id: 's-c', message_id: 'c', matched: false }] };
    await syncReceipts(db, 'acct', { day: '2026-12-28' });
    expect(writes).toEqual([{ table: 'payment_screenshots', op: 'update', v: { matched: true } }]);
  });
});

describe('who may see the report', () => {
  const supabase = (r: Record<string, { data?: unknown; error?: unknown }>) => ({
    rpc: async (fn: string) => ({ data: { account_has_feature: true, my_area_level: 2, my_caller_restricted: false }[fn], error: null, ...r[fn] }),
  }) as never;
  it('staff see all, a caller is limited, a failed check refuses', async () => {
    expect(await reportAccess(supabase({}), 'a')).toEqual({ scoped: false, canEdit: true });
    expect(await reportAccess(supabase({ my_caller_restricted: { data: true }, my_area_level: { data: 1 } }), 'a')).toEqual({ scoped: true, canEdit: false });
    await expect(reportAccess(supabase({ my_area_level: { data: 0 } }), 'a')).rejects.toThrow();
    await expect(reportAccess(supabase({ account_has_feature: { data: false } }), 'a')).rejects.toThrow();
    await expect(reportAccess(supabase({ my_caller_restricted: { data: null, error: new Error('down') } }), 'a')).rejects.toThrow('down');
  });
});
