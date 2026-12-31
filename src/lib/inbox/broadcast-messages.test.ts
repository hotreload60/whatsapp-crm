import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import { loadBroadcastMessages, withBroadcasts, type BroadcastMessage } from './broadcast-messages';

const TEMPLATE = { id: 't', user_id: 'u', name: 'promo', language: 'en', category: 'Marketing', body_text: 'Hello {{1}},\n{{2}}', header_type: 'image', header_media_url: 'https://x/old.png' };
const row = (o: object) => ({ id: 'r1', status: 'delivered', sent_at: '2026-12-30T10:00:00Z', created_at: '2026-12-30T09:59:00Z', whatsapp_message_id: 'w1', template_params: ['Asha', 'Big sale'], message_params: { headerMediaUrl: 'https://x/new.png' }, error_code: null, error_message: null, broadcasts: { id: 'b1', name: 'New Year', template_name: 'promo', template_language: 'en' }, ...o });

function db(rows: object[]) {
  const asked: string[] = [];
  const q = (data: unknown) => {
    const c: Record<string, unknown> = { then: (f: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(f) };
    for (const k of ['select', 'eq', 'not', 'neq', 'gte', 'order', 'limit']) c[k] = (...a: unknown[]) => (asked.push([k, ...a].join(' ')), c);
    return c;
  };
  return { asked, client: { from: (t: string) => q(t === 'message_templates' ? [TEMPLATE] : rows) } as unknown as SupabaseClient };
}
const load = (rows: object[]) => loadBroadcastMessages(db(rows).client, { accountId: 'a', contactId: 'c', conversationId: 'chat' });

describe('loadBroadcastMessages', () => {
  it('shows the text the customer got, with the image that was sent', async () => {
    const [m] = await load([row({})]);
    expect(m).toMatchObject({ id: 'broadcast:r1', conversation_id: 'chat', sender_type: 'agent', content_type: 'template', content_text: 'Hello Asha,\nBig sale', media_url: 'https://x/new.png', status: 'delivered', created_at: '2026-12-30T10:00:00Z', broadcast: { id: 'b1', name: 'New Year' } });
  });
  it('counts a reply as read and carries the reason of a failure', async () => {
    const [failed, replied] = await load([row({ status: 'replied', sent_at: '2026-12-31T10:00:00Z' }), row({ id: 'r2', status: 'failed', error_code: 131049, error_message: 'limit' })]);
    expect(replied.status).toBe('read');
    expect(failed).toMatchObject({ status: 'failed', error_code: 131049, error_title: 'limit' });
  });
  it('asks only for this account, this contact and sends WhatsApp accepted', async () => {
    const d = db([]);
    await loadBroadcastMessages(d.client, { accountId: 'a', contactId: 'c' });
    for (const s of ['eq contact_id c', 'eq broadcasts.account_id a', 'not whatsapp_message_id is ', 'neq status pending']) expect(d.asked).toContain(s);
  });
});

describe('withBroadcasts', () => {
  const m = (id: string, at: string) => ({ id, created_at: at, message_id: id });
  const b = (id: string, at: string) => ({ ...m(id, at), broadcast: { id: 'b', name: 'n' } }) as unknown as BroadcastMessage;
  const chat = [m('1', '2026-12-30T10:00:00Z'), m('2', '2026-12-30T12:00:00Z')];
  const ids = (x: { id: string }[]) => x.map((y) => y.id).join();
  it('puts broadcasts in time order', () => expect(ids(withBroadcasts(chat, [b('b1', '2026-12-30T11:00:00Z')]))).toBe('1,b1,2'));
  it('shows a broadcast in a chat with no messages', () => expect(ids(withBroadcasts([], [b('b1', '2026-12-30T11:00:00Z')], true))).toBe('b1'));
  it('holds back older ones until older messages are loaded', () => {
    const old = [b('b0', '2026-12-01T11:00:00Z')];
    expect(withBroadcasts(chat, old, true)).toBe(chat);
    expect(ids(withBroadcasts(chat, old, false))).toBe('b0,1,2');
  });
  it('never shows one message twice', () => expect(withBroadcasts(chat, [b('2', '2026-12-30T12:00:00Z')])).toBe(chat));
});
