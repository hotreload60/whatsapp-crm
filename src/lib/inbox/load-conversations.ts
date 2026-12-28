// ============================================================
// Loads the Inbox chat list from the database, one page at a time.
//
// The filter, tags, company and search are applied by the DATABASE, so a
// chat is found however old it is. (The Inbox used to download every chat
// and look through those: a chat was missing until all had arrived.)
//
//   const loader = createInboxLoader(db, { accountId, userId, view });
//   const page = await loader.next(); // again for older chats
//
// A failed page throws and can simply be asked for again.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { resolveContactSearch, searchNote, type ContactSearch } from '@/lib/search/contacts';
import type { SearchNote } from '@/lib/search/smart';
import { fetchAll, fetchByIds } from '@/lib/supabase/fetch-all';
import type { Conversation } from '@/types';

import { CONVERSATION_SELECT, normalizeConversations } from './conversations';
import { isAwaitingReply, isWindowClosing, type InboxFilter } from './inbox-filters';

export const INBOX_PAGE = 100;

export interface InboxView {
  filter: InboxFilter;
  /** Any of these tags. */
  tagIds: string[];
  /** The company as stored (every spelling of spaces around it), or null. */
  companies: string[] | null;
  search: string;
}

export interface InboxPage {
  rows: Conversation[];
  /** Nothing older is left. */
  done: boolean;
  /** Every match newer than this is loaded (null: all, or not in time order). */
  edge: number | null;
  note: SearchNote;
}

/** Where a chat stands in the list: its last message, or when it began. */
export function chatTime(c: Pick<Conversation, 'last_message_at' | 'created_at'>): number {
  return Date.parse(c.last_message_at ?? c.created_at ?? '') || 0;
}

/**
 * Adds rows just read, newest chat first. A copy changed by a live update
 * while they were on their way is kept (only its contact is refreshed).
 */
export function mergeConversations(prev: Conversation[], rows: Conversation[]): Conversation[] {
  if (!rows.length) return prev;
  const byId = new Map(prev.map((c) => [c.id, c]));
  for (const r of rows) {
    const known = byId.get(r.id);
    const fresher = known && Date.parse(known.updated_at) > Date.parse(r.updated_at);
    byId.set(r.id, fresher ? { ...known, contact: r.contact ?? known.contact } : r);
  }
  return [...byId.values()].sort((a, b) => chatTime(b) - chatTime(a));
}

/**
 * The chats with these ids, in this order, with contact and tags.
 *
 * Always find the ids FIRST and read the details here. Asked in one go
 * (order + limit + contact + tags), Postgres reads the contact and tags of
 * EVERY chat, each behind a permission check, before it keeps 100: for an
 * owner or admin that ran past the database's time limit.
 */
export async function fetchChats(db: SupabaseClient, ids: readonly string[]): Promise<Conversation[]> {
  const raw = await fetchByIds(ids, (part) =>
    db.from('conversations').select(CONVERSATION_SELECT).in('id', part) as unknown as PromiseLike<{
      data: Parameters<typeof normalizeConversations>[0] | null;
      error: { message: string } | null;
    }>,
  );
  const byId = new Map(normalizeConversations(raw).map((c) => [c.id, c]));
  return ids.map((id) => byId.get(id)).filter((c) => c !== undefined);
}

interface Q {
  eq(c: string, v: unknown): Q;
  neq(c: string, v: unknown): Q;
  gt(c: string, v: unknown): Q;
  is(c: string, v: null): Q;
  not(c: string, op: string, v: unknown): Q;
  in(c: string, v: readonly string[]): Q;
  ilike(c: string, v: string): Q;
  or(f: string, o?: { referencedTable?: string }): Q;
}

/**
 * One condition: what to embed for it and how to narrow. Each embed has its
 * OWN alias: a filter on plain `contacts` would act on the `contact` we show.
 */
interface Condition {
  embed?: string;
  apply: (q: Q) => Q;
}

function viewConditions(view: InboxView, userId: string): Condition[] {
  const out: Condition[] = [];
  switch (view.filter) {
    case 'all':
      break;
    case 'unread':
      out.push({ apply: (q) => q.gt('unread_count', 0) });
      break;
    case 'waiting':
    case 'expiring':
      // The exact rule compares two columns: done on the rows (isAwaitingReply).
      out.push({ apply: (q) => q.neq('status', 'closed').not('last_inbound_at', 'is', null) });
      break;
    case 'unassigned':
      out.push({
        embed: 'free:contacts!inner(id)',
        apply: (q) =>
          q.eq('status', 'open').is('assigned_agent_id', null).not('last_inbound_at', 'is', null).is('free.assigned_caller_id', null),
      });
      break;
    case 'my_leads':
      out.push({
        embed: 'mine:contacts(id)',
        apply: (q) => q.eq('mine.assigned_caller_id', userId).or(`assigned_agent_id.eq.${userId},mine.not.is.null`),
      });
      break;
    default:
      out.push({ apply: (q) => q.eq('status', view.filter) });
  }
  if (view.tagIds.length)
    out.push({
      embed: 'tagged:contacts!inner(id, contact_tags!inner(tag_id))',
      apply: (q) => q.in('tagged.contact_tags.tag_id', view.tagIds),
    });
  if (view.companies)
    out.push({ embed: 'firm:contacts!inner(id)', apply: (q) => q.in('firm.company', view.companies!) });
  return out;
}

function personCondition(s: ContactSearch): Condition {
  if (s.kind === 'similar') return { apply: (q) => q.in('contact_id', s.ids) };
  if (s.kind === 'tag')
    return { embed: 'hit:contacts!inner(id, contact_tags!inner(tag_id))', apply: (q) => q.eq('hit.contact_tags.tag_id', s.id) };
  return { embed: 'hit:contacts!inner(id)', apply: (q) => s.all.reduce((x, c) => x.or(c, { referencedTable: 'hit' }), q) };
}

/** Every typed word is in the last message. Null: nothing to look for. */
function lastMessageCondition(search: string): Condition | null {
  const words = search.replace(/\*/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return null;
  return { apply: (q) => words.reduce((x, w) => x.ilike('last_message_text', `%${w.replace(/[\\%_]/g, '\\$&')}%`), q) };
}

export function createInboxLoader(
  db: SupabaseClient,
  { accountId, userId, view }: { accountId: string; userId: string; view: InboxView },
) {
  const base = viewConditions(view, userId);

  const query = (columns: string, conditions: Condition[]) => {
    const select = [columns, ...conditions.map((c) => c.embed).filter(Boolean)].join(', ');
    const q = db.from('conversations').select(select).eq('account_id', accountId);
    return conditions.reduce((x, c) => c.apply(x as unknown as Q) as unknown as typeof q, q);
  };

  /** Newest first. The place is kept by last row, not by count: chats move while people write. */
  const stream = (conditions: Condition[]) => {
    let after: { at: string | null; id: string } | null = null;
    let done = false;
    return async () => {
      if (done) return { rows: [] as Conversation[], done, last: undefined, keep: () => {} };
      let q = query('id, last_message_at', conditions);
      if (after)
        q = after.at
          ? q.or(`last_message_at.lt."${after.at}",and(last_message_at.eq."${after.at}",id.gt.${after.id}),last_message_at.is.null`)
          : q.is('last_message_at', null).gt('id', after.id);
      const { data, error } = await q
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .order('id')
        .limit(INBOX_PAGE);
      if (error) throw error;
      const found = (data ?? []) as unknown as { id: string; last_message_at: string | null }[];
      const rows = await fetchChats(db, found.map((c) => c.id));
      const end = found.length < INBOX_PAGE;
      const last = found.at(-1);
      return {
        rows,
        done: end,
        last,
        keep: () => {
          done = end;
          if (last) after = { at: last.last_message_at, id: last.id };
        },
      };
    };
  };

  // ---- Search: people (name, phone, tag, close spelling) and last messages.
  const search = view.search.trim();
  let streams: ReturnType<typeof stream>[] | null = null;
  let note: SearchNote = null;
  const nextFound = async (): Promise<InboxPage> => {
    let using = streams;
    let first: Awaited<ReturnType<ReturnType<typeof stream>>>[] | null = null;
    if (!using) {
      const inMessage = lastMessageCondition(search);
      const messages = inMessage ? stream([...base, inMessage]) : null;
      const [person, found] = await Promise.all([resolveContactSearch(db, accountId, search), messages?.() ?? null]);
      // A guess (close spelling, tag) only when nothing matches as typed.
      const people = person && (person.kind === 'text' || !found?.rows.length) ? person : null;
      const byPerson = people ? stream([...base, personCondition(people)]) : null;
      const pages = [byPerson ? await byPerson() : null, found];
      first = pages.filter((p) => p !== null);
      using = [byPerson, messages].filter((s) => s !== null);
      note = searchNote(people);
    }
    const pages = first ?? (await Promise.all(using.map((s) => s())));
    // Only now that all of them arrived: a failed page is asked for again whole.
    streams = using;
    pages.forEach((p) => p.keep());
    return { rows: mergeConversations([], pages.flatMap((p) => p.rows)), done: pages.every((p) => p.done), edge: null, note };
  };

  // ---- Waiting / window closing: longest waiting first.
  let queue: string[] | null = null;
  const nextWaiting = async (): Promise<InboxPage> => {
    if (!queue) {
      const now = Date.now();
      const all = await fetchAll<Conversation>((lo, hi) =>
        query('id, status, last_inbound_at, last_reply_at', base).order('id').range(lo, hi) as unknown as PromiseLike<{
          data: Conversation[] | null;
          error: { message: string } | null;
        }>,
      );
      queue = all
        .filter((c) => (view.filter === 'waiting' ? isAwaitingReply(c) : isWindowClosing(c, now)))
        .sort((a, b) => (a.last_inbound_at ?? '').localeCompare(b.last_inbound_at ?? ''))
        .map((c) => c.id);
    }
    const ids = queue.slice(0, INBOX_PAGE);
    const rows = await fetchChats(db, ids);
    queue = queue.slice(INBOX_PAGE);
    return { rows, done: !queue.length, edge: null, note: null };
  };

  const list = stream(base);
  const nextList = async (): Promise<InboxPage> => {
    const p = await list();
    p.keep();
    const at = p.last?.last_message_at;
    return { rows: p.rows, done: p.done, edge: p.done || !at ? null : Date.parse(at), note: null };
  };

  return {
    next: search ? nextFound : view.filter === 'waiting' || view.filter === 'expiring' ? nextWaiting : nextList,
  };
}

export type InboxLoader = ReturnType<typeof createInboxLoader>;
