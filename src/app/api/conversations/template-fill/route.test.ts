import { beforeEach, describe, expect, it, vi } from 'vitest';

const ID = '11111111-1111-4111-8111-111111111111';
type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let access: unknown;

const db = {
  rpc: async (fn: string) => ({ data: fn === 'my_permissions' ? access : [], error: null }),
  from(table: string) {
    let rows = tables[table] ?? [];
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'neq', 'not', 'gt', 'order', 'limit']) b[m] = () => b;
    b.eq = (c: string, v: unknown) => ((rows = rows.filter((r) => !(c in r) || r[c] === v)), b);
    b.maybeSingle = async () => ({ data: rows[0] ?? null, error: null });
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok);
    return b;
  },
};
vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: async () => ({ supabase: db, accountId: 'a', userId: 'u' }),
  toErrorResponse: (e: Error) => new Response(JSON.stringify({ error: e.message }), { status: 500 }),
}));
vi.mock('@/lib/flows/admin-client', () => ({ supabaseAdmin: () => db }));
vi.mock('@/lib/ai/live-context', () => ({ journeyVars: async () => ({ payment_link: 'https://pay.example/1' }) }));

import { GET } from './route';
const get = async (q: string) => {
  const res = await GET(new Request(`http://x/?${q}`));
  return { status: res.status, body: await res.json() };
};

beforeEach(() => {
  access = null;
  tables = {
    accounts: [{ id: 'a', name: 'Acme' }],
    contacts: [{ id: ID, account_id: 'a', name: 'asha rao', company: null, email: null }],
    custom_fields: [{ id: 'f', field_name: 'City' }],
    contact_custom_values: [{ custom_field_id: 'f', value: 'Pune' }],
    webinar_sessions: [{ starts_at: '2099-01-04T05:30:00Z', link: 'https://zoom.us/j/1' }],
  };
});

describe('GET /api/conversations/template-fill', () => {
  it('gives what is known about the person', async () => {
    const { body } = await get(`contact=${ID}`);
    expect(body.facts).toMatchObject({ name: 'Asha Rao', business: 'Acme', custom: { City: 'Pune' }, paymentLink: 'https://pay.example/1', next: { time: '11:00 AM IST', link: 'https://zoom.us/j/1' }, booked: null });
  });
  it('404s for a contact the member may not see', async () => {
    tables.contacts = [];
    expect((await get(`contact=${ID}`)).status).toBe(404);
    expect((await get('contact=nonsense')).status).toBe(404);
  });
  it('gives the last broadcast file and its fixed texts only', async () => {
    tables.broadcasts = [{ id: 'b', account_id: 'a', template_name: 'promo', template_variables: { body_1: { type: 'field', value: 'name' }, body_2: { type: 'static', value: 'Lunch is ready' }, body_3: { type: 'static', value: 'Hi {{name}}' } } }];
    tables.broadcast_recipients = [{ broadcast_id: 'b', message_params: { headerMediaUrl: 'https://x/1.jpg' } }];
    expect((await get('template=promo')).body).toEqual({ media: 'https://x/1.jpg', texts: { '2': 'Lunch is ready' } });
    expect((await get('template=other')).body).toEqual({ media: null, texts: {} });
  });
});
