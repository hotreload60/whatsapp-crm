// GET /api/admin/demo-requests — the latest demo requests. System admin only.

import { NextResponse } from 'next/server';

import { requireSystemAdmin } from '@/lib/auth/system-admin-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export async function GET() {
  const guard = await requireSystemAdmin();
  if (!guard.ok) return guard.response;
  const { data, error } = await getSupabaseAdmin()
    .from('demo_requests')
    .select('*')
    .order('requested_at', { ascending: false })
    .limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ requests: data ?? [] });
}
