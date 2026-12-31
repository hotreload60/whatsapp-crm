import type { SupabaseClient } from '@supabase/supabase-js';

import { SYSTEM_ADMIN_EMAIL } from '@/lib/auth/admin';
import { DEMO_TIME_LABEL, type DemoInput } from './request';

/** Most new requests saved in an hour, whatever the source: a stop for floods. */
export const HOURLY_LIMIT = 100;

export type SaveResult = { ok: true; repeat: boolean } | { ok: false; reason: 'busy' | 'failed' };

/** Save a request. The same number asking again updates its row, so one person is one lead. */
export async function saveDemoRequest(db: SupabaseClient, input: DemoInput, now = new Date()): Promise<SaveResult> {
  const { count, error: countError } = await db
    .from('demo_requests')
    .select('id', { count: 'exact', head: true })
    .gte('requested_at', new Date(now.getTime() - 3600e3).toISOString());
  if (countError) {
    console.error('[demo] could not read demo_requests:', countError.message);
    return { ok: false, reason: 'failed' };
  }
  if ((count ?? 0) >= HOURLY_LIMIT) return { ok: false, reason: 'busy' };

  const { error } = await db.from('demo_requests').insert({ ...input, requested_at: now.toISOString() });
  if (!error) {
    await notifySystemAdmins(db, input);
    return { ok: true, repeat: false };
  }
  if (error.code !== '23505') {
    console.error('[demo] could not save:', error.message);
    return { ok: false, reason: 'failed' };
  }

  const { data: old } = await db.from('demo_requests').select('times').eq('phone', input.phone).maybeSingle();
  // Keep what they told us before when they leave it empty this time.
  const given = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null));
  const { error: updateError } = await db
    .from('demo_requests')
    .update({ ...given, status: 'new', times: ((old?.times as number | undefined) ?? 1) + 1, requested_at: now.toISOString() })
    .eq('phone', input.phone);
  if (updateError) {
    console.error('[demo] could not update:', updateError.message);
    return { ok: false, reason: 'failed' };
  }
  return { ok: true, repeat: true };
}

/** A bell alert for the platform owner. The request is already saved, so a failure here is only logged. */
async function notifySystemAdmins(db: SupabaseClient, input: DemoInput) {
  try {
    const { data, error } = await db
      .from('profiles')
      .select('user_id, account_id')
      .or(`role.in.(admin,superadmin),email.eq.${SYSTEM_ADMIN_EMAIL}`);
    if (error) throw error;
    const rows = (data ?? [])
      .filter((p) => p.user_id && p.account_id)
      .map((p) => ({
        account_id: p.account_id,
        user_id: p.user_id,
        type: 'demo_request',
        title: `New demo request: ${input.name}`,
        body: [input.business, `+${input.phone}`, input.best_time && DEMO_TIME_LABEL[input.best_time], input.plan && `${input.plan} plan`]
          .filter(Boolean)
          .join(' · '),
      }));
    if (!rows.length) return;
    const { error: insertError } = await db.from('notifications').insert(rows);
    if (insertError) throw insertError;
  } catch (e) {
    console.error('[demo] alert failed:', (e as { message?: string }).message);
  }
}
