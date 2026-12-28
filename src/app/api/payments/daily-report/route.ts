// ============================================================
// /api/payments/daily-report   (migration 124)
//   GET   ?date=YYYY-MM-DD   the payment screenshots of that day (IST)
//   PATCH { id, value?, amount? }   correct the tag / the amount read
//         value: advance_paid | full_paid | partial_paid | repeat | failed
// Callers see and change only their own leads' (RLS).
// ============================================================

import { NextResponse } from 'next/server';

import { ForbiddenError, getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { hasMinRole } from '@/lib/auth/roles';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { UUID_RE } from '@/lib/journeys/api';
import { isDay, isNotSetUp, istDay, readReceipts, syncReceipts } from '@/lib/payments/report';
import { reportAccess } from '@/lib/payments/report-access';
import { RECEIPT_TAGS, type ReceiptTag } from '@/lib/payments/report-types';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  try {
    const { supabase, accountId, role, userId } = await getCurrentAccount();
    const day = new URL(request.url).searchParams.get('date') ?? istDay(new Date());
    if (!isDay(day) || day > istDay(new Date())) return bad('Pick a valid date');

    const db = supabaseAdmin();
    const { scoped, canEdit } = await reportAccess(supabase, accountId);
    const unread = await syncReceipts(db, accountId, { day }, scoped ? userId : null);
    const [rows, { data: tracking }, { data: saved }] = await Promise.all([
      readReceipts(supabase, accountId, day),
      supabase.from('payment_tracking').select('currency').eq('account_id', accountId).maybeSingle(),
      // The saved PDFs hold everyone's leads: not for callers.
      scoped
        ? { data: [] }
        : db.from('payment_reports').select('day, screenshots, generated_at').eq('account_id', accountId).order('day', { ascending: false }).limit(14),
    ]);
    return NextResponse.json({ day, rows, unread, canEdit: canEdit && hasMinRole(role, 'agent'), currency: (tracking?.currency as string) || 'INR', saved: saved ?? [] });
  } catch (error) {
    if (isNotSetUp(error)) return bad('not_ready', 404);
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('agent');
    if (!(await reportAccess(supabase, accountId)).canEdit) throw new ForbiddenError();
    const body = (await request.json().catch(() => ({}))) as { id?: unknown; value?: unknown; amount?: unknown };
    if (!UUID_RE.test(String(body.id))) return bad('Invalid screenshot');

    const update: Record<string, unknown> = {};
    if (body.value !== undefined) {
      if (RECEIPT_TAGS.includes(body.value as ReceiptTag)) Object.assign(update, { tag: body.value, excluded: null });
      else if (body.value === 'repeat' || body.value === 'failed') Object.assign(update, { tag: null, excluded: body.value });
      else return bad('Pick a tag');
    }
    if (body.amount !== undefined) {
      const n = typeof body.amount === 'number' ? Math.round(body.amount * 100) / 100 : NaN;
      if (!(n > 0 && n < 1e10)) return bad('Enter the amount');
      update.amount = n;
    }
    if (!Object.keys(update).length) return bad('Nothing to change');

    // RLS client: a caller only finds their own leads' screenshots.
    const { data: seen, error: seenError } = await supabase.from('payment_screenshots').select('id').eq('id', body.id).eq('account_id', accountId).maybeSingle();
    if (seenError) throw seenError;
    if (!seen) return bad('Not found', 404);
    const { error } = await supabaseAdmin()
      .from('payment_screenshots')
      .update({ ...update, edited_by: userId, edited_at: new Date().toISOString() })
      .eq('id', body.id)
      .eq('account_id', accountId);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isNotSetUp(error)) return bad('not_ready', 404);
    return toErrorResponse(error);
  }
}
