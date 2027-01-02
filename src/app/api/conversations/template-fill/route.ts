// What the template window fills in by itself. Sends nothing.
//   ?contact=<id>     the facts about this person (FillFacts)
//   ?template=<name>  the file and texts of the last broadcast with it
// The contact, payments and broadcasts are read with the member's own
// permissions; the schedule and links belong to the whole workspace.

import { NextResponse } from 'next/server';

import { journeyVars } from '@/lib/ai/live-context';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { AREA_FEATURE, atLeast, levelFor, parseAccess } from '@/lib/auth/permissions';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { niceName, type FillFacts, type SessionFact } from '@/lib/inbox/template-fill';
import { UUID_RE } from '@/lib/journeys/api';
import { ledgerOf } from '@/lib/payments/ledger';

const TZ = 'Asia/Kolkata';
const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);

function sessionFact(startsAt: string, link: string | null | undefined, now: Date): SessionFact {
  const d = new Date(startsAt);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o }).format(d);
  return {
    date: f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    time: `${f({ hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()} IST`,
    when: day(d) === day(now) ? 'today' : day(d) === day(new Date(now.getTime() + 864e5)) ? 'tomorrow' : '',
    link: /^https?:\/\//.test(link ?? '') ? link! : '',
    past: d.getTime() <= now.getTime(),
  };
}

export async function GET(request: Request) {
  try {
    const { supabase, accountId, userId } = await getCurrentAccount();
    const url = new URL(request.url);

    const template = url.searchParams.get('template');
    if (template) {
      const { data: b } = await supabase
        .from('broadcasts')
        .select('id, template_variables')
        .eq('account_id', accountId)
        .eq('template_name', template)
        .neq('status', 'draft')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!b) return NextResponse.json({ media: null, texts: {} });
      const { data: r } = await supabase.from('broadcast_recipients').select('message_params').eq('broadcast_id', b.id).not('message_params', 'is', null).limit(1).maybeSingle();
      const media = (r?.message_params as { headerMediaUrl?: unknown } | null)?.headerMediaUrl;
      const texts: Record<string, string> = {};
      for (const [k, v] of Object.entries((b.template_variables ?? {}) as Record<string, { type?: string; value?: string } | null>)) {
        // With a {{name}} inside, the text belongs to another person's message.
        if (v?.type === 'static' && v.value?.trim() && !v.value.includes('{{')) texts[k.replace(/^body_/, '')] = v.value.trim();
      }
      return NextResponse.json({ media: typeof media === 'string' ? media : null, texts });
    }

    const id = url.searchParams.get('contact') ?? '';
    const { data: contact, error } = UUID_RE.test(id)
      ? await supabase.from('contacts').select('name, company, email').eq('id', id).eq('account_id', accountId).maybeSingle()
      : { data: null, error: null };
    if (error) throw error;
    if (!contact) return NextResponse.json({ error: 'Contact not found' }, { status: 404 });

    const admin = supabaseAdmin();
    const now = new Date();
    const [account, me, perms, off, sessions, runs, vars, fields, values, plans, installments, tracking] = await Promise.all([
      admin.from('accounts').select('name').eq('id', accountId).maybeSingle(),
      supabase.from('profiles').select('full_name').eq('user_id', userId).maybeSingle(),
      supabase.rpc('my_permissions'),
      supabase.rpc('my_disabled_features'),
      admin.from('webinar_sessions').select('starts_at, link').eq('account_id', accountId).eq('status', 'scheduled').gt('starts_at', now.toISOString()).order('starts_at').limit(1),
      admin.from('journey_enrollments').select('context').eq('account_id', accountId).eq('contact_id', id).order('entered_at', { ascending: false }).limit(1),
      journeyVars(admin, accountId).catch(() => ({}) as Record<string, string>),
      supabase.from('custom_fields').select('id, field_name').eq('account_id', accountId),
      supabase.from('contact_custom_values').select('custom_field_id, value').eq('contact_id', id),
      supabase.from('payment_plans').select('total_price, plan, updated_at').eq('account_id', accountId).eq('contact_id', id).limit(1),
      supabase.from('payment_installments').select('amount').eq('account_id', accountId).eq('contact_id', id),
      supabase.from('payment_tracking').select('currency').eq('account_id', accountId).limit(1),
    ]);

    const valueOf = new Map((values.data ?? []).map((v) => [v.custom_field_id as string, (v.value as string | null) ?? '']));
    const schedule = ((runs.data?.[0]?.context ?? {}) as { nodes?: { schedule?: { start_iso?: string; link?: string } } }).nodes?.schedule;
    const main = vars.webinar_link;
    const next = sessions.data?.[0];
    const disabled = (off.data ?? []) as string[];
    const seesPayments = !perms.error && !off.error && !plans.error && !installments.error && atLeast(levelFor(parseAccess(perms.data), 'payments'), 'view') && !disabled.includes(AREA_FEATURE.payments!);
    const balance = seesPayments ? ledgerOf((plans.data?.[0] as Record<string, unknown>) ?? null, installments.data ?? []).balance : null;
    const currency = (tracking.data?.[0]?.currency as string) || 'INR';

    const facts: FillFacts = {
      name: niceName(contact.name as string | null),
      company: (contact.company as string | null)?.trim() ?? '',
      email: (contact.email as string | null)?.trim() ?? '',
      me: niceName(me.data?.full_name as string | null),
      business: ((account.data?.name as string | null) ?? '').trim(),
      booked: schedule?.start_iso && !Number.isNaN(Date.parse(schedule.start_iso)) ? sessionFact(schedule.start_iso, schedule.link || main, now) : null,
      next: next ? sessionFact(next.starts_at as string, (next.link as string | null) || main, now) : null,
      paymentLink: /^https?:\/\//.test(vars.payment_link ?? '') ? vars.payment_link : '',
      balance: balance ? new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(balance) : '',
      custom: Object.fromEntries((fields.data ?? []).map((f) => [f.field_name as string, valueOf.get(f.id as string) ?? ''])),
    };
    return NextResponse.json({ facts });
  } catch (error) {
    return toErrorResponse(error);
  }
}
