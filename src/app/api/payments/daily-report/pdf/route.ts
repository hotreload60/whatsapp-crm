// ============================================================
// GET /api/payments/daily-report/pdf?date=YYYY-MM-DD   (migration 124)
// The day's report as a PDF, with the tags as they are now. A caller gets
// their own leads. &saved=1: the file kept by the 11 PM job (not for
// callers: it holds everyone's leads).
// ============================================================

import { NextResponse } from 'next/server';

import { ForbiddenError, getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { isDay, isNotSetUp, istDay, readReceipts, syncReceipts } from '@/lib/payments/report';
import { reportAccess } from '@/lib/payments/report-access';
import { makePdf, REPORT_BUCKET } from '@/lib/payments/report-job';

export const maxDuration = 120;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const p = new URL(request.url).searchParams;
    const day = p.get('date');
    if (!isDay(day) || day > istDay(new Date())) return bad('Pick a valid date');

    const { scoped } = await reportAccess(supabase, accountId);
    const db = supabaseAdmin();
    let pdf: Buffer;
    if (p.get('saved') === '1') {
      if (scoped) throw new ForbiddenError();
      const { data: row, error } = await db.from('payment_reports').select('path').eq('account_id', accountId).eq('day', day).maybeSingle();
      if (error) throw error;
      if (!row) return bad('No saved report for this day', 404);
      const file = await db.storage.from(REPORT_BUCKET).download(row.path as string);
      if (file.error) throw file.error;
      pdf = Buffer.from(await file.data.arrayBuffer());
    } else {
      await syncReceipts(db, accountId, { day });
      pdf = await makePdf(db, accountId, day, await readReceipts(supabase, accountId, day));
    }
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="payment-report-${day}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (isNotSetUp(error)) return bad('not_ready', 404);
    return toErrorResponse(error);
  }
}
