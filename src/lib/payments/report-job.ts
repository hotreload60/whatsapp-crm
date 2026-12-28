// ============================================================
// The saved PDF of each day (migration 124), run by the automations cron every
// fifth minute of two hours (a failed save is tried again):
//   23:00-23:59 IST  today's report, once
//   00:00-00:59 IST  yesterday's again if something came or was corrected
//                    after it was saved
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { dayRange, isNotSetUp, istDay, readReceipts, syncReceipts } from './report';
import { buildReportPdf } from './report-pdf';
import type { Receipt } from './report-types';

export const REPORT_BUCKET = 'payment-reports';

/** The day to save now, or null outside the two hours. */
export function reportDayAt(now: Date): string | null {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const hour = ist.getUTCHours();
  if (ist.getUTCMinutes() % 5 !== 0) return null;
  if (hour === 23) return istDay(now);
  if (hour === 0) return istDay(new Date(now.getTime() - 2 * 3600e3));
  return null;
}

export async function makePdf(db: SupabaseClient, accountId: string, day: string, rows: Receipt[]): Promise<Buffer> {
  const [{ data: account }, { data: tracking }] = await Promise.all([
    db.from('accounts').select('name').eq('id', accountId).maybeSingle(),
    db.from('payment_tracking').select('currency').eq('account_id', accountId).maybeSingle(),
  ]);
  return buildReportPdf({ day, rows, business: (account?.name as string) || '', currency: (tracking?.currency as string) || 'INR' });
}

export async function saveReport(db: SupabaseClient, accountId: string, day: string, rows: Receipt[], pdf: Buffer): Promise<void> {
  const path = `${accountId}/${day}.pdf`;
  const up = await db.storage.from(REPORT_BUCKET).upload(path, pdf, { contentType: 'application/pdf', upsert: true });
  if (up.error) throw up.error;
  const { error } = await db
    .from('payment_reports')
    .upsert({ account_id: accountId, day, path, screenshots: rows.length, generated_at: new Date().toISOString() }, { onConflict: 'account_id,day' });
  if (error) throw error;
}

/** Never throws; one account failing does not stop the others. */
export async function runNightlyReports(db: SupabaseClient, now = new Date()): Promise<number> {
  const day = reportDayAt(now);
  if (!day) return 0;
  let saved = 0;
  try {
    const { data: accounts, error } = await db.from('payment_tracking').select('account_id, accounts(disabled_features)');
    if (error) throw error;
    const { data: done, error: doneError } = await db.from('payment_reports').select('account_id, screenshots, generated_at').eq('day', day);
    if (doneError) throw doneError;
    const savedAs = new Map((done ?? []).map((r) => [r.account_id as string, { count: Number(r.screenshots), at: Date.parse(r.generated_at as string) }]));
    for (const a of (accounts ?? []) as unknown as { account_id: string; accounts: { disabled_features: string[] | null } | null }[]) {
      try {
        if (a.accounts?.disabled_features?.includes('payments')) continue;
        const known = savedAs.get(a.account_id);
        if (known && day === istDay(now)) continue;
        await syncReceipts(db, a.account_id, { day });
        const rows = await readReceipts(db, a.account_id, day);
        if (known && known.count === rows.length && !rows.some((r) => r.edited_at && Date.parse(r.edited_at) > known.at)) continue;
        if (!rows.length) {
          // An account that never gets receipts needs no empty reports.
          const { data: any } = await db.from('payment_screenshots').select('id').eq('account_id', a.account_id).lt('received_at', dayRange(day).to).limit(1);
          if (!any?.length) continue;
        }
        await saveReport(db, a.account_id, day, rows, await makePdf(db, a.account_id, day, rows));
        saved++;
      } catch (e) {
        console.error('[payment report] nightly:', a.account_id, (e as Error).message);
      }
    }
  } catch (e) {
    if (!isNotSetUp(e)) console.error('[payment report] nightly:', (e as Error).message);
  }
  return saved;
}
