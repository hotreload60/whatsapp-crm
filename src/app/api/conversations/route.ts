// POST /api/conversations — open a chat from our side: with a contact
// ({ contact_id }) or a number ({ phone, name? }; the contact is added when
// new). Sends nothing. Everything is read and written with the member's own
// permissions, so a caller can only open chats with their own leads; a number
// a caller adds becomes their lead.

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { isScopedCaller } from '@/lib/callers/scope';
import { findExistingContact, isUniqueViolation } from '@/lib/contacts/dedupe';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { UUID_RE } from '@/lib/journeys/api';
import { ensureConversation } from '@/lib/journeys/engine';
import { isValidE164 } from '@/lib/whatsapp/phone-utils';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('agent');
    const body = ((await request.json().catch(() => null)) ?? {}) as { contact_id?: unknown; phone?: unknown; name?: unknown };

    let contactId: string | null = null;
    if (typeof body.contact_id === 'string') {
      if (!UUID_RE.test(body.contact_id)) return fail('Contact not found', 404);
      contactId = body.contact_id;
    } else {
      const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '') : '';
      if (!isValidE164(phone)) return fail('Enter the full number with its country code.', 400);

      // Looked up across the workspace: RLS hides other callers' leads.
      const known = await findExistingContact(supabaseAdmin(), accountId, phone);
      if (known) contactId = known.id;
      else {
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
        const { data, error } = await supabase
          .from('contacts')
          .insert({
            account_id: accountId,
            user_id: userId,
            phone,
            name: name || null,
            ...((await isScopedCaller(supabase)) ? { assigned_caller_id: userId } : {}),
          })
          .select('id')
          .single();
        if (data) contactId = data.id as string;
        else if (isUniqueViolation(error)) contactId = (await findExistingContact(supabaseAdmin(), accountId, phone))?.id ?? null;
        else if (error?.code === '42501') return fail('Your role cannot add new contacts. Ask your admin.', 403);
        if (!contactId) {
          console.error('[new chat] contact insert failed:', error?.message);
          return fail('Could not add this number. Please try again.', 500);
        }
      }
    }

    const { data: visible, error: readError } = await supabase.from('contacts').select('id').eq('id', contactId).eq('account_id', accountId).maybeSingle();
    if (readError) throw readError;
    if (!visible)
      return body.contact_id ? fail('Contact not found', 404) : fail('This number is already a lead of another team member. Ask your admin to assign it to you.', 409);

    const open = () => ensureConversation(supabase, accountId, contactId, userId);
    // Lost a race with a message that just came in: the chat exists now.
    return NextResponse.json({ conversation_id: await open().catch(open) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
