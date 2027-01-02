import { beforeEach, describe, expect, it, vi } from 'vitest';

const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const MINE = '33333333-3333-4333-8333-333333333333';
const THEIRS = '44444444-4444-4444-8444-444444444444';

type Row = Record<string, unknown>;
let contacts: Row[];
let chats: Row[];
let scoped: boolean;
let refuse: { code: string } | null;

/** rls: hides other callers' contacts, like migration 086. */
const db = (rls: boolean) => ({
  rpc: async () => ({ data: scoped, error: null }),
  from(table: string) {
    const all = table === 'contacts' ? contacts : table === 'conversations' ? chats : [];
    let rows = all.filter((r) => !(rls && scoped && table === 'contacts') || r.assigned_caller_id === ME);
    let error: { code: string } | null = null;
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), b);
    b.in = (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), b);
    b.insert = (v: Row) => {
      if (refuse && table === 'contacts') error = refuse;
      else {
        rows = [{ id: `55555555-5555-4555-8555-55555555555${all.length}`, ...v }];
        all.push(rows[0]);
      }
      return b;
    };
    const one = async () => ({ data: error ? null : (rows[0] ?? null), error });
    b.maybeSingle = b.single = one;
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error }).then(ok);
    return b;
  },
});

vi.mock('@/lib/auth/account', () => ({
  requireRole: async () => ({ supabase: db(true), accountId: 'a', userId: ME }),
  toErrorResponse: (e: Error) => new Response(JSON.stringify({ error: e.message }), { status: 500 }),
}));
vi.mock('@/lib/flows/admin-client', () => ({ supabaseAdmin: () => db(false) }));

import { POST } from './route';

const open = async (body: unknown) => {
  const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }));
  return { status: res.status, ...((await res.json()) as { conversation_id?: string; error?: string }) };
};

beforeEach(() => {
  scoped = false;
  refuse = null;
  contacts = [
    { id: MINE, account_id: 'a', phone: '919876543210', phone_normalized: '919876543210', assigned_caller_id: ME },
    { id: THEIRS, account_id: 'a', phone: '919876543211', phone_normalized: '919876543211', assigned_caller_id: OTHER },
  ];
  chats = [{ id: 'chat-mine', account_id: 'a', contact_id: MINE }];
});

describe('POST /api/conversations', () => {
  it('finds the existing chat, by contact or number', async () => {
    expect((await open({ contact_id: MINE })).conversation_id).toBe('chat-mine');
    expect((await open({ phone: '919876543210' })).conversation_id).toBe('chat-mine');
    expect(chats).toHaveLength(1);
  });
  it('makes the chat of a contact without one', async () => {
    expect((await open({ contact_id: THEIRS })).status).toBe(200);
    expect(chats[1]).toMatchObject({ account_id: 'a', contact_id: THEIRS, user_id: ME });
  });
  it('adds a new number; an admin does not become its caller', async () => {
    expect((await open({ phone: '+91 98765 43212', name: ' Asha ' })).status).toBe(200);
    expect(contacts[2]).toMatchObject({ phone: '919876543212', name: 'Asha' });
    expect(contacts[2]).not.toHaveProperty('assigned_caller_id');
  });
  it('gives a caller the number they add', async () => {
    scoped = true;
    expect((await open({ phone: '919876543212' })).status).toBe(200);
    expect(contacts[2].assigned_caller_id).toBe(ME);
  });
  it("keeps a caller out of another caller's lead", async () => {
    scoped = true;
    expect((await open({ contact_id: THEIRS })).status).toBe(404);
    expect((await open({ phone: '919876543211' })).status).toBe(409);
    expect(chats).toHaveLength(1);
  });
  it('refuses bad input and a role that may not add contacts', async () => {
    for (const b of [{}, { phone: '123' }, { contact_id: 'nope' }]) expect((await open(b)).status).toBeGreaterThanOrEqual(400);
    refuse = { code: '42501' };
    expect((await open({ phone: '919876543212' })).status).toBe(403);
    expect(contacts).toHaveLength(2);
  });
});
