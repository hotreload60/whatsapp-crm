// GET /api/conversations/[id]/broadcasts — the broadcasts this customer got,
// as chat messages. Whoever may open the chat may see them, also a caller
// without access to the Broadcasts page: the chat is read with the viewer's
// RLS, the broadcasts with the service role.

import { NextResponse } from 'next/server';

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { loadBroadcastMessages } from '@/lib/inbox/broadcast-messages';
import { UUID_RE } from '@/lib/journeys/api';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const { id } = await params;
    const { data: chat, error } = UUID_RE.test(id)
      ? await supabase.from('conversations').select('contact_id').eq('id', id).eq('account_id', accountId).maybeSingle()
      : { data: null, error: null };
    if (error) throw error;
    if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    if (!chat.contact_id) return NextResponse.json({ messages: [] });
    return NextResponse.json({ messages: await loadBroadcastMessages(supabaseAdmin(), { accountId, contactId: chat.contact_id as string, conversationId: id }) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
