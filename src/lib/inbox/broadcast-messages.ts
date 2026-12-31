// ============================================================
// Broadcasts as chat messages.
//
// A broadcast send is recorded only on broadcast_recipients. It is shown in
// the customer's chat from there instead of being copied into `messages`:
// a copy would count as our reply (waiting times), alert on every failed
// send and lift every chat to the top. Ticks and failure reasons are
// therefore always the ones on the Broadcasts page, and older broadcasts
// show too.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { resolveTemplateRow, templateBodyParams, templateContentText, templateHeaderMediaUrl } from '@/lib/whatsapp/template-body';
import type { Message, MessageStatus } from '@/types';

/** A broadcast shown in a chat: a message plus the broadcast it came from. */
export type BroadcastMessage = Message & { broadcast: { id: string; name: string } };

const ID_PREFIX = 'broadcast:';
const LIMIT = 50;

interface Row {
  id: string;
  status: string;
  sent_at: string | null;
  created_at: string;
  whatsapp_message_id: string;
  template_params: unknown;
  message_params: unknown;
  error_code: number | null;
  error_message: string | null;
  broadcasts: BroadcastRow | BroadcastRow[];
}
interface BroadcastRow {
  id: string;
  name: string;
  template_name: string;
  template_language: string | null;
}

/** "replied" means they read it; anything unknown counts as sent. */
const STATUS: Record<string, MessageStatus> = { sent: 'sent', delivered: 'delivered', read: 'read', replied: 'read', failed: 'failed' };

/**
 * Broadcasts that went out to a contact, oldest first. Only sends WhatsApp
 * accepted (they have a message id): the others never reached anyone.
 * Check that the viewer may see the chat before calling this with an
 * admin client.
 */
export async function loadBroadcastMessages(
  db: SupabaseClient,
  args: { accountId: string; contactId: string; conversationId?: string; since?: Date; limit?: number },
): Promise<BroadcastMessage[]> {
  let q = db
    .from('broadcast_recipients')
    .select('id, status, sent_at, created_at, whatsapp_message_id, template_params, message_params, error_code, error_message, broadcasts!inner(id, name, template_name, template_language, account_id)')
    .eq('contact_id', args.contactId)
    .eq('broadcasts.account_id', args.accountId)
    .not('whatsapp_message_id', 'is', null)
    .neq('status', 'pending');
  if (args.since) q = q.gte('sent_at', args.since.toISOString());
  const { data, error } = await q.order('created_at', { ascending: false }).limit(args.limit ?? LIMIT);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as Row[];
  const templates = new Map<string, ReturnType<typeof resolveTemplateRow>>();
  const out = await Promise.all(
    rows.map(async (r): Promise<BroadcastMessage> => {
      const b = Array.isArray(r.broadcasts) ? r.broadcasts[0] : r.broadcasts;
      const key = `${b.template_name}\n${b.template_language ?? ''}`;
      if (!templates.has(key)) templates.set(key, resolveTemplateRow(db, args.accountId, b.template_name, b.template_language));
      const { row } = await templates.get(key)!;
      return {
        id: ID_PREFIX + r.id,
        conversation_id: args.conversationId ?? '',
        sender_type: 'agent',
        content_type: 'template',
        content_text: templateContentText(row, templateBodyParams(r.template_params as string[] | null, r.message_params)) ?? undefined,
        media_url: templateHeaderMediaUrl(row, r.message_params) ?? undefined,
        template_name: b.template_name,
        message_id: r.whatsapp_message_id,
        status: STATUS[r.status] ?? 'sent',
        created_at: r.sent_at ?? r.created_at,
        ...(r.status === 'failed' ? { error_code: r.error_code, error_title: r.error_message } : {}),
        broadcast: { id: b.id, name: b.name },
      };
    }),
  );
  return out.sort(byTime);
}

const byTime = (a: { created_at: string }, b: { created_at: string }) => Date.parse(a.created_at) - Date.parse(b.created_at);

/**
 * The chat with its broadcasts in time order. While older messages are not
 * loaded yet, broadcasts older than the loaded ones wait for them.
 */
export function withBroadcasts<T extends { created_at: string; message_id?: string }>(messages: T[], broadcasts: BroadcastMessage[], hasOlder = false): (T | BroadcastMessage)[] {
  if (!broadcasts.length) return messages;
  const known = new Set(messages.map((m) => m.message_id).filter(Boolean));
  const from = hasOlder && messages.length ? Date.parse(messages[0].created_at) : -Infinity;
  const extra = broadcasts.filter((b) => !known.has(b.message_id) && Date.parse(b.created_at) >= from);
  return extra.length ? [...messages, ...extra].sort(byTime) : messages;
}
