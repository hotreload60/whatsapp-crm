// ============================================================
// One history of a contact (the contact page), newest first. Pure: the
// route reads the rows (only of the areas the viewer may open), this
// turns them into plain sentences.
// ============================================================

export type EventKind = 'lead' | 'journey' | 'callback' | 'payment' | 'note' | 'caller' | 'deal';

export interface ContactEvent {
  at: string;
  kind: EventKind;
  title: string;
  detail: string | null;
  actor: string | null;
}

export interface TimelineRows {
  createdAt: string;
  journeys: { name: string; status: string; entered_at: string; completed_at: string | null }[];
  callbacks: { id: string; status: string; source: string | null; requested_at: string; handled_at: string | null; handled_by: string | null }[];
  callbackEvents: { callback_id: string; kind: string; value: string | null; detail: string | null; actor_id: string | null; created_at: string }[];
  payments: { amount: number; method: string | null; note: string | null; paid_on: string; created_at: string; created_by: string | null }[];
  screenshots: { amount: number | null; excluded: string | null; received_at: string }[];
  convertedAt: string | null;
  notes: { note_text: string; created_at: string; user_id: string | null }[];
  moves: { to_caller_id: string | null; actor_id: string | null; reason: string; created_at: string }[];
  deals: { title: string; created_at: string }[];
}

const CALLBACK_STATUS: Record<string, string> = { called: 'Callback marked as called', no_answer: 'Called, no answer', done: 'Callback done', new: 'Callback re-opened' };
const JOURNEY_END: Record<string, string> = { completed: 'Finished', exited: 'Left', failed: 'Stopped by an error in' };
export const METHOD_LABEL: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', cash: 'Cash', other: 'Other' };

export function buildTimeline(r: TimelineRows, nameOf: (id: string | null) => string | null, money: (n: number) => string): ContactEvent[] {
  const out: ContactEvent[] = [];
  const add = (at: string | null, kind: EventKind, title: string, detail: string | null = null, actor: string | null = null) => {
    if (at) out.push({ at, kind, title, detail, actor });
  };

  add(r.createdAt, 'lead', 'Added to contacts');
  for (const j of r.journeys) {
    add(j.entered_at, 'journey', `Started the journey “${j.name}”`);
    if (JOURNEY_END[j.status]) add(j.completed_at, 'journey', `${JOURNEY_END[j.status]} the journey “${j.name}”`);
  }
  const logged = new Set(r.callbackEvents.filter((e) => e.kind === 'status').map((e) => e.callback_id));
  for (const c of r.callbacks) {
    add(c.requested_at, 'callback', 'Asked for a callback', c.source);
    // Handled before each change was logged: only the last one is known.
    if (!logged.has(c.id) && c.status !== 'new') add(c.handled_at, 'callback', CALLBACK_STATUS[c.status] ?? 'Callback updated', null, nameOf(c.handled_by));
  }
  for (const e of r.callbackEvents) {
    const title = e.kind === 'note' ? 'Callback note' : e.kind === 'payment_link' ? 'Payment link sent' : (CALLBACK_STATUS[e.value ?? ''] ?? 'Callback updated');
    add(e.created_at, e.kind === 'payment_link' ? 'payment' : 'callback', title, e.kind === 'note' ? e.detail : null, nameOf(e.actor_id));
  }
  for (const p of r.payments) {
    const how = [p.method ? (METHOD_LABEL[p.method] ?? p.method) : null, `paid on ${p.paid_on.split('-').reverse().join('/')}`, p.note].filter(Boolean).join(' · ');
    add(p.created_at, 'payment', `Payment of ${money(p.amount)} recorded`, how, nameOf(p.created_by));
  }
  for (const s of r.screenshots) {
    const why = s.excluded === 'repeat' ? 'Same receipt sent again' : s.excluded === 'failed' ? 'The receipt says failed or pending' : null;
    add(s.received_at, 'payment', s.amount === null ? 'Sent a payment screenshot' : `Sent a payment screenshot of ${money(s.amount)}`, why);
  }
  add(r.convertedAt, 'payment', 'Became a customer');
  for (const n of r.notes) add(n.created_at, 'note', 'Note', n.note_text, nameOf(n.user_id));
  for (const m of r.moves)
    add(m.created_at, 'caller', m.to_caller_id ? `Given to ${nameOf(m.to_caller_id)}` : 'Caller removed', m.reason === 'ROUND_ROBIN' ? 'Shared out automatically' : null, nameOf(m.actor_id));
  for (const d of r.deals) add(d.created_at, 'deal', `Deal “${d.title}” added`);

  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
