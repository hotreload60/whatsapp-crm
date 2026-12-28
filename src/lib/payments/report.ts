// ============================================================
// Daily payment report (migration 124): the payment receipts people sent
// on WhatsApp, one row per screenshot in `payment_screenshots`.
//
// The image itself is read when it arrives (src/lib/ai/vision.ts); its
// description starts with "PAYMENT RECEIPT:". Here that becomes a row with
// amount and tag. The webhook adds a receipt at once; opening a day (and
// the 11 PM job) adds any that are missing, so earlier days fill in too.
//
// A day is a day in India (IST).
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchAll, fetchByIds } from '@/lib/supabase/fetch-all';

import type { Excluded, Receipt, ReceiptTag } from './report-types';
import { isSuccessfulPaymentReceipt } from './screenshot';

/** The cheapest plan. Less than this in one go is an advance, never a full payment. */
export const LOWEST_FULL_PRICE = 5500;
/** The same amount again within this time is the same receipt, sent twice. */
const REPEAT_MS = 48 * 3600e3;
/** Tags that make a contact a registered lead. */
const REGISTERED = ['webinar_registered', 'website_registration'];

export const RECEIPT_COLS =
  'id, contact_id, conversation_id, contact_name, phone, received_at, amount, image_url, tag, excluded, matched, edited_at';

export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

/** The date in India at this moment, YYYY-MM-DD. */
export const istDay = (at: Date) => new Date(at.getTime() + 330 * 60_000).toISOString().slice(0, 10);

export function dayRange(day: string): { from: string; to: string } {
  const from = Date.parse(`${day}T00:00:00+05:30`);
  return { from: new Date(from).toISOString(), to: new Date(from + 864e5).toISOString() };
}

/** Migration 124 is not there yet. */
export const isNotSetUp = (e: unknown) => {
  const x = e as { code?: string; message?: string } | null;
  return x?.code === '42P01' || x?.code === 'PGRST205' || /payment_(screenshots|reports).*(does not exist|schema cache)/i.test(x?.message ?? '');
};

export const isReceipt = (text: string | null | undefined) => /^\s*payment receipt\b/i.test(text ?? '');

/** The first amount of money in the description ("₹12,600", "Rs. 1,000.00"). */
export function readAmount(text: string | null | undefined): number | null {
  const m = /(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text ?? '');
  const n = m ? Number(m[1].replace(/,/g, '')) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

interface Earlier {
  at: number;
  amount: number | null;
}

/**
 * What a receipt most likely is. `before`: this person's earlier completed
 * receipts; `recorded`: what Payments says they had paid before this day;
 * `price`: their full price in Payments, if set.
 *   full     with what they paid before, the price is reached
 *            (no price set: at least the cheapest plan)
 *   advance  their first payment, smaller than any plan
 *   partial  any other part of the price
 * The team can change it on the page.
 */
export function classifyReceipt(
  r: { text: string; at: number },
  ctx: { before: Earlier[]; recorded: number; price: number | null },
): { amount: number | null; tag: ReceiptTag | null; excluded: Excluded | null } {
  const amount = readAmount(r.text);
  if (!isSuccessfulPaymentReceipt(r.text)) return { amount, tag: null, excluded: 'failed' };
  if (amount === null) return { amount, tag: null, excluded: null };
  if (ctx.before.some((b) => b.amount === amount && r.at - b.at <= REPEAT_MS)) return { amount, tag: null, excluded: 'repeat' };

  // Some leads have just the advance typed in as their price: not a price.
  const price = ctx.price !== null && ctx.price >= LOWEST_FULL_PRICE ? ctx.price : LOWEST_FULL_PRICE;
  // Their receipts say what came before. Without any, what the team recorded;
  // unless that would be more than the price: then it holds this payment too.
  const sent = ctx.before.reduce((s, b) => s + (b.amount ?? 0), 0);
  const paid = sent || (ctx.recorded + amount <= price ? ctx.recorded : 0);
  if (paid + amount >= price) return { amount, tag: 'full_paid', excluded: null };
  return { amount, tag: paid > 0 || amount >= LOWEST_FULL_PRICE ? 'partial_paid' : 'advance_paid', excluded: null };
}

interface ImageRow {
  id: string;
  conversation_id: string;
  created_at: string;
  media_url: string | null;
  transcript: string | null;
  conversations: {
    contact_id: string | null;
    contacts: { name: string | null; phone: string | null; assigned_caller_id: string | null; contact_tags: { tags: { name: string } | null }[] } | null;
  };
}

/** Images people sent that day (or this one message). `db`: service role. */
async function images(db: SupabaseClient, accountId: string, which: { day: string } | { messageId: string }): Promise<ImageRow[]> {
  return fetchAll<ImageRow>((lo, hi) => {
    let q = db
      .from('messages')
      .select(
        'id, conversation_id, created_at, media_url, transcript, conversations!inner(contact_id, contacts(name, phone, assigned_caller_id, contact_tags(tags(name))))',
      )
      .eq('conversations.account_id', accountId)
      .eq('sender_type', 'customer')
      .eq('content_type', 'image');
    if ('messageId' in which) q = q.eq('id', which.messageId);
    else {
      const { from, to } = dayRange(which.day);
      q = q.gte('created_at', from).lt('created_at', to);
    }
    return q.order('created_at').order('id').range(lo, hi) as unknown as PromiseLike<{ data: ImageRow[] | null; error: { message: string } | null }>;
  });
}

const isRegistered = (m: ImageRow) =>
  (m.conversations.contacts?.contact_tags ?? []).some((t) => REGISTERED.includes(t.tags?.name.trim().toLowerCase() ?? ''));

/** Images nobody could read (no AI key at that time, a failed download): the team must look. */
export interface UnreadImage {
  conversation_id: string;
  name: string | null;
  phone: string | null;
  received_at: string;
}

/**
 * Add the receipts of a day (or of one message) that are not stored yet.
 * Stored rows keep their amount and tag; only "matched" is brought up to
 * date when the person registered later. `db`: service role.
 * `callerId`: only this caller's leads in the returned images.
 */
export async function syncReceipts(
  db: SupabaseClient,
  accountId: string,
  which: { day: string } | { messageId: string },
  callerId: string | null = null,
): Promise<UnreadImage[]> {
  const all = await images(db, accountId, which);
  const receipts = all.filter((m) => isReceipt(m.transcript));

  if (receipts.length) {
    const stored = new Map(
      (
        await fetchByIds<{ id: string; message_id: string; matched: boolean }>(
          receipts.map((m) => m.id),
          (ids) => db.from('payment_screenshots').select('id, message_id, matched').in('message_id', ids),
        )
      ).map((r) => [r.message_id, r]),
    );
    const missing = receipts.filter((m) => !stored.has(m.id));
    if (missing.length) await store(db, accountId, missing);

    const nowMatched = receipts.filter((m) => stored.get(m.id)?.matched === false && isRegistered(m)).map((m) => stored.get(m.id)!.id);
    if (nowMatched.length) {
      const { error } = await db.from('payment_screenshots').update({ matched: true }).in('id', nowMatched);
      if (error) throw error;
    }
  }

  return all
    .filter((m) => !m.transcript && (!callerId || m.conversations.contacts?.assigned_caller_id === callerId))
    .map((m) => ({
      conversation_id: m.conversation_id,
      name: m.conversations.contacts?.name ?? null,
      phone: m.conversations.contacts?.phone ?? null,
      received_at: m.created_at,
    }));
}

async function store(db: SupabaseClient, accountId: string, missing: ImageRow[]): Promise<void> {
  const contactIds = [...new Set(missing.map((m) => m.conversations.contact_id).filter((id) => id !== null))];
  const [sent, counted, hidden, plans, payments] = await Promise.all([
    fetchByIds<{ id: string; conversation_id: string; created_at: string; transcript: string }>(
      [...new Set(missing.map((m) => m.conversation_id))],
      (ids) =>
        db
          .from('messages')
          .select('id, conversation_id, created_at, transcript')
          .in('conversation_id', ids)
          .eq('sender_type', 'customer')
          .eq('content_type', 'image')
          .ilike('transcript', 'payment receipt%')
          .order('created_at'),
    ),
    // Read later but stored first (two images at once): the other one is the repeat.
    fetchByIds<{ conversation_id: string; amount: number | null; received_at: string }>([...new Set(missing.map((m) => m.conversation_id))], (ids) =>
      db.from('payment_screenshots').select('conversation_id, amount, received_at').in('conversation_id', ids).is('excluded', null).is('edited_at', null),
    ),
    fetchByIds<{ message_id: string }>([...new Set(missing.map((m) => m.conversation_id))], (ids) =>
      db.from('payment_screenshots').select('message_id').in('conversation_id', ids).eq('excluded', 'hidden'),
    ),
    fetchByIds<{ contact_id: string; total_price: number }>(contactIds, (ids) =>
      db.from('payment_plans').select('contact_id, total_price').eq('account_id', accountId).in('contact_id', ids),
    ),
    fetchByIds<{ contact_id: string; amount: number; paid_on: string }>(contactIds, (ids) =>
      db.from('payment_installments').select('contact_id, amount, paid_on').eq('account_id', accountId).in('contact_id', ids),
    ),
  ]);
  // A hidden one (a test) is not something they paid before.
  const hiddenIds = new Set(hidden.map((h) => h.message_id));
  const history = sent.filter((h) => !hiddenIds.has(h.id));
  const priceOf = new Map(plans.map((p) => [p.contact_id, Number(p.total_price)]));

  // Two in the same second: the lower id is the first one.
  const isBefore = (a: { id: string; created_at: string }, b: { id: string; created_at: string }) =>
    (Date.parse(a.created_at) - Date.parse(b.created_at) || (a.id < b.id ? -1 : 1)) < 0;

  const rows = missing.map((m) => {
    const at = Date.parse(m.created_at);
    const day = istDay(new Date(at));
    const contactId = m.conversations.contact_id;
    const before = history
      .filter((h) => h.conversation_id === m.conversation_id && h.id !== m.id && isBefore(h, m) && isSuccessfulPaymentReceipt(h.transcript))
      .map((h) => ({ at: Date.parse(h.created_at), amount: readAmount(h.transcript) }))
      // A receipt sent twice was paid once.
      .filter((h, i, list) => !list.slice(0, i).some((x) => x.amount === h.amount && h.at - x.at <= REPEAT_MS));
    const recorded = payments.filter((p) => p.contact_id === contactId && p.paid_on < day).reduce((s, p) => s + Number(p.amount), 0);
    const kind = classifyReceipt({ text: m.transcript!, at }, { before, recorded, price: (contactId && priceOf.get(contactId)) || null });
    const twin =
      kind.tag !== null &&
      counted.some((c) => {
        const later = Date.parse(c.received_at) - at;
        return c.conversation_id === m.conversation_id && Number(c.amount) === kind.amount && later >= 0 && later <= REPEAT_MS;
      });
    return {
      account_id: accountId,
      contact_id: contactId,
      conversation_id: m.conversation_id,
      message_id: m.id,
      contact_name: m.conversations.contacts?.name ?? null,
      phone: m.conversations.contacts?.phone ?? null,
      received_at: m.created_at,
      image_url: m.media_url,
      matched: isRegistered(m),
      ...(twin ? { ...kind, tag: null, excluded: 'repeat' as const } : kind),
    };
  });
  // Two at the same moment (webhook + page): the first one stays.
  const { error } = await db.from('payment_screenshots').upsert(rows, { onConflict: 'message_id', ignoreDuplicates: true });
  if (error) throw error;
}

/** The day's receipts the given client may see, oldest first, without the hidden ones. */
export const readReceipts = async (db: SupabaseClient, accountId: string, day: string): Promise<Receipt[]> =>
  (await readAllReceipts(db, accountId, day)).filter((r) => r.excluded !== 'hidden');

export async function readAllReceipts(db: SupabaseClient, accountId: string, day: string): Promise<Receipt[]> {
  const { from, to } = dayRange(day);
  const rows = await fetchAll<Receipt>((lo, hi) =>
    db
      .from('payment_screenshots')
      .select(RECEIPT_COLS)
      .eq('account_id', accountId)
      .gte('received_at', from)
      .lt('received_at', to)
      .order('received_at')
      .order('id')
      .range(lo, hi),
  );
  return rows.map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) }));
}
