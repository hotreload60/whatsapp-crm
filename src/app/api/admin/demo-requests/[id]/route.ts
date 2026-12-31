// PATCH { status } and DELETE for one demo request. System admin only.

import { NextResponse } from 'next/server';

import { requireSystemAdmin } from '@/lib/auth/system-admin-guard';
import { DEMO_STATUSES } from '@/lib/demo/request';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const guard = await requireSystemAdmin();
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const status = DEMO_STATUSES.find((s) => s === body?.status);
  if (!UUID_RE.test(id) || !status) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  const { data, error } = await getSupabaseAdmin().from('demo_requests').update({ status }).eq('id', id).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const guard = await requireSystemAdmin();
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  const { error } = await getSupabaseAdmin().from('demo_requests').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
