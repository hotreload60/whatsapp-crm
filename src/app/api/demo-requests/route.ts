// POST /api/demo-requests — the public website's free demo form.
// Open to everyone, so it only ever adds a request; it returns no data.

import { NextResponse } from 'next/server';

import { parseDemo } from '@/lib/demo/request';
import { saveDemoRequest } from '@/lib/demo/save';
import { checkRateLimit, getClientIp, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const FAILED = 'We could not save your request. Please try again, or message us on WhatsApp.';

export async function POST(request: Request) {
  const limit = checkRateLimit(`demo:${getClientIp(request)}`, RATE_LIMITS.demoRequest);
  if (!limit.success) return rateLimitResponse(limit);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // A hidden field people never see; only bots fill it in.
  if (body?.company_fax) return NextResponse.json({ error: FAILED }, { status: 400 });

  const parsed = parseDemo(body);
  if (!parsed.ok) return NextResponse.json({ errors: parsed.errors }, { status: 400 });

  try {
    const saved = await saveDemoRequest(getSupabaseAdmin(), parsed.value);
    if (!saved.ok) return NextResponse.json({ error: FAILED }, { status: saved.reason === 'busy' ? 429 : 500 });
    return NextResponse.json({ ok: true, repeat: saved.repeat });
  } catch (e) {
    console.error('[demo] request failed:', (e as Error).message);
    return NextResponse.json({ error: FAILED }, { status: 500 });
  }
}
