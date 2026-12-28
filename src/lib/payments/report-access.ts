// Who may see the Daily report. Parts of it are read through the service
// role (saved PDFs, unread images), so a failed check must refuse, not pass.

import type { SupabaseClient } from '@supabase/supabase-js';

import { ForbiddenError } from '@/lib/auth/account';

/** `scoped`: a caller who sees only their own leads. Throws without Payments access. */
export async function reportAccess(supabase: SupabaseClient, accountId: string): Promise<{ scoped: boolean; canEdit: boolean }> {
  const [feature, level, restricted] = await Promise.all([
    supabase.rpc('account_has_feature', { p_account_id: accountId, p_feature: 'payments' }),
    supabase.rpc('my_area_level', { p_area: 'payments' }),
    supabase.rpc('my_caller_restricted'),
  ]);
  const error = feature.error ?? level.error ?? restricted.error;
  if (error) throw error;
  if (feature.data !== true || !(Number(level.data) >= 1)) throw new ForbiddenError();
  return { scoped: restricted.data !== false, canEdit: Number(level.data) >= 2 };
}
