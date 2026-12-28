// Shared by the server and the Daily report page (no server imports here).

export type ReceiptTag = 'advance_paid' | 'full_paid' | 'partial_paid';
/** Why a screenshot is not counted. hidden (125): not a payment to report at all, e.g. a test. */
export type Excluded = 'repeat' | 'failed' | 'hidden';

export const RECEIPT_TAGS: readonly ReceiptTag[] = ['advance_paid', 'full_paid', 'partial_paid'];
export const TAG_LABEL: Record<ReceiptTag, string> = { advance_paid: 'Advance paid', full_paid: 'Full paid', partial_paid: 'Partial paid' };
export const EXCLUDED_LABEL: Record<Excluded, string> = { repeat: 'Same receipt again', failed: 'Not a completed payment', hidden: 'Hidden from the report' };

export interface Receipt {
  id: string;
  contact_id: string | null;
  conversation_id: string | null;
  contact_name: string | null;
  phone: string | null;
  received_at: string;
  amount: number | null;
  image_url: string | null;
  tag: ReceiptTag | null;
  excluded: Excluded | null;
  matched: boolean;
  edited_at: string | null;
}

export interface Totals {
  all: { count: number; amount: number };
  byTag: Record<ReceiptTag, { count: number; amount: number }>;
  untagged: { count: number; amount: number };
  notCounted: number;
  unmatched: number;
  noAmount: number;
}

export function totalsOf(rows: readonly Receipt[]): Totals {
  const zero = () => ({ count: 0, amount: 0 });
  const t: Totals = {
    all: zero(),
    byTag: { advance_paid: zero(), full_paid: zero(), partial_paid: zero() },
    untagged: zero(),
    notCounted: 0,
    unmatched: 0,
    noAmount: 0,
  };
  for (const r of rows) {
    if (!r.matched) t.unmatched++;
    if (r.excluded) {
      t.notCounted++;
      continue;
    }
    if (r.amount === null) t.noAmount++;
    for (const sum of [t.all, r.tag ? t.byTag[r.tag] : t.untagged]) {
      sum.count++;
      sum.amount += r.amount ?? 0;
    }
  }
  return t;
}
