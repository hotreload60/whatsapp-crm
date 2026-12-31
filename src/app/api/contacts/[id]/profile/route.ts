// ============================================================
// GET /api/contacts/[id]/profile
// Everything about one contact for its page: details, tags, notes, chat,
// journeys, callbacks, payments, deals and one history of it all.
//
// Reads run with the viewer's RLS (a caller finds only their own leads).
// The parts of other areas (payments, callbacks, ...) are left out, as
// null, when the viewer may not open that area or its feature is off.
// ============================================================

import { NextResponse } from 'next/server';

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { AREA_FEATURE, atLeast, callersLevel, levelFor, parseAccess, type Area } from '@/lib/auth/permissions';
import { buildTimeline } from '@/lib/contacts/timeline';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { loadBroadcastMessages, withBroadcasts } from '@/lib/inbox/broadcast-messages';
import { UUID_RE } from '@/lib/journeys/api';
import { paymentControl } from '@/lib/payments/access';
import { ledgerOf } from '@/lib/payments/ledger';
import { isNotSetUp } from '@/lib/payments/report';

/** The rows, or throw: a part that could not be read must not look empty. */
async function rows<T>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as T[];
}
const first = <T>(v: T | T[] | null) => (Array.isArray(v) ? (v[0] ?? null) : v);

type Named = { name: string } | null;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, accountId, role } = await getCurrentAccount();
    const { id } = await params;
    if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Contact not found' }, { status: 404 });

    const [found, perms, off] = await Promise.all([
      supabase.from('contacts').select('*').eq('id', id).eq('account_id', accountId).maybeSingle(),
      supabase.rpc('my_permissions'),
      supabase.rpc('my_disabled_features'),
    ]);
    const failed = found.error ?? perms.error ?? off.error;
    if (failed) throw failed;
    const contact = found.data;
    if (!contact) return NextResponse.json({ error: 'Contact not found' }, { status: 404 });

    const access = parseAccess(perms.data);
    const disabled = (off.data ?? []) as string[];
    const sees = (area: Area) => atLeast(levelFor(access, area), 'view') && !(AREA_FEATURE[area] && disabled.includes(AREA_FEATURE[area]));
    const part = <T>(ok: boolean, q: () => Promise<T[]>): Promise<T[]> => (ok ? q() : Promise.resolve([]));

    const [tags, fields, values, notes, deals, chats, journeys, callbacks, callbackEvents, moves, tracking] = await Promise.all([
      rows<{ tags: unknown }>(supabase.from('contact_tags').select('tags(id, name, color)').eq('contact_id', id)),
      rows<{ id: string; field_name: string }>(supabase.from('custom_fields').select('id, field_name').eq('account_id', accountId).order('field_name')),
      rows<{ custom_field_id: string; value: string | null }>(supabase.from('contact_custom_values').select('custom_field_id, value').eq('contact_id', id)),
      rows<{ id: string; note_text: string; created_at: string; user_id: string | null }>(
        supabase.from('contact_notes').select('id, note_text, created_at, user_id').eq('contact_id', id).order('created_at', { ascending: false }).limit(200),
      ),
      part(sees('pipelines'), () =>
        rows<{ id: string; title: string; value: number; currency: string | null; status: string | null; created_at: string; stage: unknown }>(
          supabase.from('deals').select('id, title, value, currency, status, created_at, stage:pipeline_stages(name, color)').eq('contact_id', id).order('created_at', { ascending: false }).limit(50),
        ),
      ),
      part(sees('inbox'), () =>
        rows<{ id: string; unread_count: number | null; last_message_at: string | null; last_customer_message_at: string | null }>(
          supabase
            .from('conversations')
            .select('id, unread_count, last_message_at, last_customer_message_at')
            .eq('contact_id', id)
            .order('last_message_at', { ascending: false, nullsFirst: false })
            .limit(1),
        ),
      ),
      part(sees('journeys'), () =>
        rows<{ id: string; journey_id: string; status: string; entered_at: string; completed_at: string | null; next_run_at: string | null; steps_taken: number; journeys: Named | Named[] }>(
          supabase
            .from('journey_enrollments')
            .select('id, journey_id, status, entered_at, completed_at, next_run_at, steps_taken, journeys(name)')
            .eq('contact_id', id)
            .order('entered_at', { ascending: false })
            .limit(50),
        ),
      ),
      part(sees('callbacks'), () =>
        rows<{ id: string; status: string; source: string | null; requested_at: string; handled_at: string | null; handled_by: string | null; scheduled_for: string | null; no_answer_count: number | null }>(
          supabase
            .from('callback_requests')
            .select('id, status, source, requested_at, handled_at, handled_by, scheduled_for, no_answer_count')
            .eq('contact_id', id)
            .order('requested_at', { ascending: false })
            .limit(50),
        ),
      ),
      part(sees('callbacks'), () =>
        rows<{ callback_id: string; kind: string; value: string | null; detail: string | null; actor_id: string | null; created_at: string }>(
          supabase.from('callback_events').select('callback_id, kind, value, detail, actor_id, created_at').eq('contact_id', id).order('created_at', { ascending: false }).limit(300),
        ),
      ),
      part(!disabled.includes('caller_management') && callersLevel(access, role) !== 'none', () =>
        rows<{ to_caller_id: string | null; actor_id: string | null; reason: string; created_at: string }>(
          supabase.from('caller_assignment_history').select('to_caller_id, actor_id, reason, created_at').eq('contact_id', id).order('created_at', { ascending: false }).limit(50),
        ),
      ),
      part(sees('payments'), () => rows<{ currency: string }>(supabase.from('payment_tracking').select('currency').eq('account_id', accountId).limit(1))),
    ]);

    // Payments: only where the account tracks them.
    const pays = tracking.length > 0;
    const chat = chats[0] ?? null;
    const [plans, installments, control, screenshots, conversion, messages, broadcasts] = await Promise.all([
      part(pays, () => rows<Record<string, unknown>>(supabase.from('payment_plans').select('total_price, plan, updated_at').eq('account_id', accountId).eq('contact_id', id))),
      part(pays, () =>
        rows<Record<string, unknown>>(
          supabase
            .from('payment_installments')
            .select('id, amount, method, paid_on, note, created_by, updated_by, created_at, updated_at')
            .eq('account_id', accountId)
            .eq('contact_id', id)
            .order('paid_on')
            .order('created_at'),
        ),
      ),
      pays ? paymentControl({ supabase, role }) : null,
      part(pays, () =>
        rows<{ amount: number | null; excluded: string | null; received_at: string }>(
          supabase.from('payment_screenshots').select('amount, excluded, received_at').eq('contact_id', id).order('received_at', { ascending: false }).limit(50),
        ).catch((e) => {
          if (isNotSetUp(e)) return [];
          throw e;
        }),
      ),
      part(pays, () => rows<{ converted_at: string }>(supabase.from('conversions').select('converted_at').eq('contact_id', id).limit(1))),
      part(!!chat, () =>
        rows<{ id: string; sender_type: string; content_type: string; content_text: string | null; status: string | null; created_at: string }>(
          supabase.from('messages').select('id, sender_type, content_type, content_text, status, created_at').eq('conversation_id', chat!.id).order('created_at', { ascending: false }).limit(6),
        ),
      ),
      // Service role: a caller sees the broadcasts of their own lead (found above with their RLS).
      part(sees('inbox'), () => loadBroadcastMessages(supabaseAdmin(), { accountId, contactId: id, limit: 6 })),
    ]);

    const ledger = pays ? ledgerOf(plans[0] ?? null, installments) : null;

    const ids = [
      ...notes.map((n) => n.user_id),
      ...callbacks.map((c) => c.handled_by),
      ...callbackEvents.map((e) => e.actor_id),
      ...moves.flatMap((m) => [m.to_caller_id, m.actor_id]),
      ...(ledger?.installments ?? []).map((p) => p.created_by),
    ].filter((x): x is string => !!x);
    const people = ids.length
      ? await rows<{ user_id: string; full_name: string | null }>(supabase.from('profiles').select('user_id, full_name').in('user_id', [...new Set(ids)]))
      : [];
    const names = new Map(people.map((p) => [p.user_id, p.full_name?.trim() || 'Team member']));
    const nameOf = (uid: string | null) => (uid ? (names.get(uid) ?? 'Former member') : null);

    const currency = tracking[0]?.currency || 'INR';
    const money = (n: number) => {
      try {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
      } catch {
        return `${currency} ${n}`; // not a real currency code: never break the page
      }
    };
    const runs = journeys.map(({ journeys: j, ...r }) => ({ ...r, name: first(j)?.name ?? 'Journey' }));
    const valueOf = new Map(values.map((v) => [v.custom_field_id, v.value ?? '']));

    return NextResponse.json({
      contact,
      tags: tags.map((t) => first(t.tags as { id: string; name: string; color: string } | null)).filter(Boolean),
      fields: fields.map((f) => ({ id: f.id, name: f.field_name, value: valueOf.get(f.id) ?? '' })),
      notes: notes.map((n) => ({ id: n.id, text: n.note_text, at: n.created_at, by: nameOf(n.user_id) })),
      deals: sees('pipelines') ? deals.map((d) => ({ ...d, stage: first(d.stage as { name: string; color: string } | null) })) : null,
      chat: sees('inbox') ? { conversation: chat, messages: withBroadcasts(messages.reverse(), broadcasts).slice(-6) } : null,
      journeys: sees('journeys') ? runs : null,
      callbacks: sees('callbacks') ? callbacks : null,
      payments: ledger ? { currency, plan: ledger.plan, paid: ledger.paid, balance: ledger.balance, canDelete: control !== null, customerSince: conversion[0]?.converted_at ?? null } : null,
      timeline: buildTimeline(
        {
          createdAt: contact.created_at as string,
          journeys: runs,
          callbacks,
          callbackEvents: pays ? callbackEvents : callbackEvents.filter((e) => e.kind !== 'payment_link'),
          payments: ledger?.installments ?? [],
          screenshots: screenshots.filter((s) => s.excluded !== 'hidden').map((s) => ({ ...s, amount: s.amount === null ? null : Number(s.amount) })),
          convertedAt: conversion[0]?.converted_at ?? null,
          notes,
          moves,
          deals,
        },
        nameOf,
        money,
      ),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
