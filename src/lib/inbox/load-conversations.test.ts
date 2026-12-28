import { createClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Conversation } from '@/types';

import { createInboxLoader, INBOX_PAGE, mergeConversations, type InboxView } from './load-conversations';

const ALL: InboxView = { filter: 'all', tagIds: [], companies: null, search: '' };
const chat = (n: number, at: string | null = new Date(1e12 - n * 1000).toISOString(), extra = {}) =>
  ({ id: `c${n}`, last_message_at: at, created_at: '2020-01-01T00:00:00Z', status: 'open', unread_count: 0, ...extra }) as Conversation;
const many = (from: number, count: number) => Array.from({ length: count }, (_, i) => chat(from + i));

let asked: URL[];
/** Requests for the details of chats already found; answered from what was found. */
let details: URL[];
let detailsFail: boolean;
let found: Map<string, unknown>;
/** Answers in order for one table; the last one repeats. */
let answers: Record<string, (unknown[] | 'fail')[]>;
beforeEach(() => {
  asked = [];
  details = [];
  detailsFail = false;
  found = new Map();
  answers = {};
});
const db = createClient('http://db.test', 'key', {
  auth: { persistSession: false },
  global: {
    fetch: async (input) => {
      const url = new URL(String(input));
      const ids = /^in\.\((.*)\)$/.exec(url.searchParams.get('id') ?? '')?.[1].split(',');
      if (ids) {
        details.push(url);
        if (detailsFail) return new Response('{"message":"down"}', { status: 400 });
        // In no special order, as the database does.
        const rows = ids.map((id) => found.get(id)).filter(Boolean).reverse();
        return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      asked.push(url);
      const queue = answers[url.pathname.split('/').pop()!] ?? [[]];
      const a = queue.length > 1 ? queue.shift()! : queue[0];
      if (a !== 'fail') for (const row of a as { id: string }[]) found.set(row.id, row);
      return a === 'fail'
        ? new Response('{"message":"down"}', { status: 400 })
        : new Response(JSON.stringify(a), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  },
});
const load = (view: Partial<InboxView>) =>
  createInboxLoader(db, { accountId: 'acct', userId: 'me', view: { ...ALL, ...view } });
const chatsAsked = () => asked.filter((u) => u.pathname.endsWith('/conversations'));

describe('inbox loader', () => {
  it('goes on after the last chat, not at a row number, until nothing is left', async () => {
    answers.conversations = [many(0, INBOX_PAGE), many(INBOX_PAGE, 5)];
    const l = load({});
    const one = await l.next();
    expect(one).toMatchObject({ done: false, edge: Date.parse(one.rows.at(-1)!.last_message_at!) });
    const two = await l.next();
    expect(two).toMatchObject({ done: true, edge: null });
    expect(two.rows).toHaveLength(5);
    const or = asked[1].searchParams.get('or')!;
    expect(or).toContain(`last_message_at.lt."${one.rows.at(-1)!.last_message_at}"`);
    expect(or).toContain('id.gt.c99');
    expect(or).toContain('last_message_at.is.null');
    expect(asked[1].searchParams.has('offset')).toBe(false);
  });

  it('a failed page throws and the same page is asked for again', async () => {
    answers.conversations = [many(0, INBOX_PAGE), 'fail', many(INBOX_PAGE, 1)];
    const l = load({});
    await l.next();
    await expect(l.next()).rejects.toBeTruthy();
    expect((await l.next()).rows.map((c) => c.id)).toEqual(['c100']);
    expect(asked[2].search).toBe(asked[1].search);
  });

  it('finds the chats first, then reads contact and tags of those only', async () => {
    answers.conversations = [many(0, INBOX_PAGE)];
    const page = await load({}).next();
    expect(asked).toHaveLength(1);
    expect(asked[0].searchParams.get('select')).toBe('id,last_message_at');
    expect(details).toHaveLength(1);
    expect(details[0].searchParams.get('select')).toContain('contact_tags');
    expect(details[0].searchParams.has('order')).toBe(false);
    expect(page.rows.map((c) => c.id)).toEqual(many(0, INBOX_PAGE).map((c) => c.id));
  });

  it('when the details fail the page fails, and is asked for again whole', async () => {
    answers.conversations = [many(0, 2)];
    const l = load({});
    detailsFail = true;
    await expect(l.next()).rejects.toBeTruthy();
    detailsFail = false;
    expect((await l.next()).rows).toHaveLength(2);
  });

  it('every condition on the contact has its own alias, never the shown contact', async () => {
    await load({ filter: 'unassigned', tagIds: ['t1'], companies: ['Acme, Inc'] }).next();
    const p = asked[0].searchParams;
    expect(p.get('select')).toContain('free:contacts!inner(id)');
    expect(p.get('free.assigned_caller_id')).toBe('is.null');
    expect(p.get('tagged.contact_tags.tag_id')).toBe('in.(t1)');
    expect(p.get('firm.company')).toBe('in.("Acme, Inc")');
    expect([...p.keys()].some((k) => /^contacts?\./.test(k))).toBe(false);
  });

  it('my leads: my chats and the chats of my leads', async () => {
    await load({ filter: 'my_leads' }).next();
    expect(asked[0].searchParams.get('mine.assigned_caller_id')).toBe('eq.me');
    expect(asked[0].searchParams.get('or')).toBe('(assigned_agent_id.eq.me,mine.not.is.null)');
  });

  it('waiting: longest waiting first, answered chats left out', async () => {
    answers.conversations = [
      [
        chat(1, undefined, { last_inbound_at: '2026-01-02T00:00:00Z', last_reply_at: null }),
        chat(2, undefined, { last_inbound_at: '2026-01-01T00:00:00Z', last_reply_at: null }),
        chat(3, undefined, { last_inbound_at: '2026-01-01T00:00:00Z', last_reply_at: '2026-01-03T00:00:00Z' }),
      ],
      [],
    ];
    expect(await load({ filter: 'waiting' }).next()).toMatchObject({ done: true });
    expect(details[0].searchParams.get('id')).toBe('in.(c2,c1)');
  });

  it('search: a number is looked up in the database, whatever its age', async () => {
    answers.contacts = [[{ id: 'p1' }]];
    answers.conversations = [[chat(569)]];
    const page = await load({ search: '+91 93484 04053' }).next();
    expect(page).toMatchObject({ done: true, note: null });
    expect(page.rows.map((c) => c.id)).toEqual(['c569']);
    expect(chatsAsked().some((u) => u.searchParams.get('hit.or')?.includes('9348404053'))).toBe(true);
  });

  it('search: words in the last message, with % and _ taken as typed', async () => {
    await load({ search: '50%_off' }).next();
    expect(chatsAsked()[0].searchParams.get('last_message_text')).toBe('ilike.%50\\%\\_off%');
  });

  it('search: a failure is an error, not "nothing found"', async () => {
    answers.contacts = [[{ id: 'p1' }]];
    answers.conversations = ['fail'];
    await expect(load({ search: 'prabhu' }).next()).rejects.toBeTruthy();
  });
});

describe('mergeConversations', () => {
  it('replaces by id and keeps newest first', () => {
    const newer = chat(3, new Date(2e12).toISOString());
    expect(mergeConversations([chat(1), chat(2), chat(3)], [newer, chat(0)]).map((c) => c.id)).toEqual(['c3', 'c0', 'c1', 'c2']);
  });
  it('a live update that landed meanwhile is kept, with the contact just read', () => {
    const live = chat(1, undefined, { updated_at: '2026-01-02T00:00:00Z', unread_count: 5 });
    const read = chat(1, undefined, { updated_at: '2026-01-01T00:00:00Z', unread_count: 0, contact: { id: 'p1' } });
    expect(mergeConversations([live], [read])[0]).toMatchObject({ unread_count: 5, contact: { id: 'p1' } });
    expect(mergeConversations([read], [live])[0]).toMatchObject({ unread_count: 5 });
  });
  it('a chat without messages stands where it began', () => {
    const fresh = chat(9, null, { created_at: new Date(2e12).toISOString() });
    expect(mergeConversations([chat(1)], [fresh])[0].id).toBe('c9');
  });
});
