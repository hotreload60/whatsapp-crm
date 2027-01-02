// What goes into the blanks of a template for one person. The words around a
// blank say what it is ("Hello {{1}}", "Payment link: {{2}}"); when they don't,
// it stays empty: a wrong value would reach the customer.

/** A webinar session as it is written in a message (IST). */
export interface SessionFact {
  date: string;
  time: string;
  /** "today" or "tomorrow", else empty. */
  when: string;
  link: string;
  past: boolean;
}

export interface FillFacts {
  name: string;
  company: string;
  email: string;
  /** The team member sending. */
  me: string;
  business: string;
  /** The session this person is booked for, and the next one on the calendar. */
  booked: SessionFact | null;
  next: SessionFact | null;
  paymentLink: string;
  balance: string;
  /** Custom fields: name → this person's value. */
  custom: Record<string, string>;
}

export type FillKind = 'name' | 'company' | 'email' | 'me' | 'business' | 'webinarDate' | 'webinarTime' | 'webinarWhen' | 'webinarLink' | 'paymentLink' | 'balance' | 'custom';
export interface Fill {
  kind: FillKind;
  value: string;
  /** The custom field. */
  field?: string;
}

const GREETING = /(?:^|[^\p{L}])(?:hi|hii|hello|hey|dear|namaste|namaskar|welcome|happy (?:new year|diwali|birthday|holi)|good (?:morning|afternoon|evening)|hola|ol[aá]|नमस्ते|नमस्कार)[\s,*_~]*$/iu;
const LINK = /(?:link|url|here|join|लिंक)[^\p{L}\p{N}]*$/iu;
const PAYMENT = /pay(?:ment)?|fees?|पेमेंट/iu;
const WEBINAR = /webinar|masterclass|workshop|session|वेबिनार/iu;
/** The message invites to a session that is still to come. */
const UPCOMING = /join|remind|see you|confirmed|new session|next .{0,40}session|rebooked|change/iu;

const tidy = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();

/** "asha RAO" stays; "asha rao" → "Asha Rao". A name that is only a number is no name. */
export function niceName(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!/\p{L}/u.test(n)) return '';
  return n === n.toLowerCase() ? n.replace(/(^|[\s.'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : n;
}

/** The words just before the blank, for its label: "Payment link". Empty when there are none. */
export function blankLabel(text: string, key: string): string {
  const before = text.slice(0, Math.max(0, text.indexOf(`{{${key}}}`)));
  const line = before.slice(Math.max(before.lastIndexOf('\n'), before.lastIndexOf('}}') + 1) + 1);
  const words = line.replace(/[*_~]/g, '').replace(/^[^\p{L}\p{N}]+|[\s:,–-]+$/gu, '').split(/\s+/);
  return words.slice(-5).join(' ');
}

/** The value for blank `key` of `text`, or null when nobody can tell. */
export function guessFill(text: string, key: string, f: FillFacts): Fill | null {
  const at = text.indexOf(`{{${key}}}`);
  if (at < 0) return null;
  const before = text.slice(0, at);
  const line = before.slice(before.lastIndexOf('\n') + 1);
  // What belongs to an earlier blank of the line says nothing about this one.
  const own = line.slice(line.lastIndexOf('}}') < 0 ? 0 : line.lastIndexOf('}}') + 2);
  const named = /^\d+$/.test(key) ? '' : tidy(key.replace(/_/g, ' '));
  const fill = (kind: FillKind, value: string | undefined, field?: string): Fill | null => (value?.trim() ? { kind, value: value.trim(), ...(field ? { field } : {}) } : null);

  // A custom field with the blank's own name or label.
  const label = named || tidy(own.split(/[.!?]/).pop() ?? '');
  const field = Object.keys(f.custom).find((n) => tidy(n).length > 2 && (label === tidy(n) || label.endsWith(` ${tidy(n)}`)));
  if (field) return fill('custom', f.custom[field], field);

  if (named ? /^(?:(?:customer|first|full|contact|lead|client|user) )?name$/.test(named) : GREETING.test(own)) return fill('name', f.name);
  if (/(?:my name is|this is|i am|i['’]m|regards,?)\s*$/i.test(own) || /^(?:agent|caller|sender) name$/.test(named)) return fill('me', f.me);
  if (/^(?:business|company|brand) name$/.test(named)) return fill('business', f.business);
  if (/(?:balance|amount due|due amount|remaining|pending amount)[^\p{L}\p{N}]*(?:(?:of|is|rs\.?|inr)[^\p{L}\p{N}]*)*$/iu.test(own) || named === 'balance') return fill('balance', f.balance);

  const isLink = LINK.test(own) || /link|url/.test(named);
  const about = own.slice(-60);
  if (isLink && (PAYMENT.test(about) || /pay/.test(named))) return fill('paymentLink', f.paymentLink);

  if (!WEBINAR.test(text)) return null;
  const s = f.booked && !(f.booked.past && UPCOMING.test(text)) ? f.booked : f.next;
  if (!s) return null;
  if (isLink) return s.past ? null : fill('webinarLink', s.link);
  if (/(?:date|day|📅)[^\p{L}\p{N}]*$/iu.test(own) || /date/.test(named) || /webinar[^.\n]* on\s*$/i.test(own)) return fill('webinarDate', s.date);
  if (/(?:time|starts at|🕒|⏰)[^\p{L}\p{N}]*$/iu.test(own) || /time/.test(named)) return fill('webinarTime', s.time);
  if (/webinar[^.\n]* is\s*$/i.test(own)) return fill('webinarWhen', s.when);
  return null;
}

/** Everything known about the person, to tap into an empty blank. */
export function fillChoices(f: FillFacts): Fill[] {
  const s = f.booked && !f.booked.past ? f.booked : f.next;
  const all: [FillKind, string | undefined][] = [
    ['name', f.name],
    ['company', f.company],
    ['me', f.me],
    ['business', f.business],
    ['webinarDate', s?.date],
    ['webinarTime', s?.time],
    ['webinarLink', s?.link],
    ['paymentLink', f.paymentLink],
    ['balance', f.balance],
  ];
  return [
    ...all.flatMap(([kind, value]) => (value?.trim() ? [{ kind, value: value.trim() }] : [])),
    ...Object.entries(f.custom).flatMap(([field, value]) => (value.trim() ? [{ kind: 'custom' as const, value: value.trim(), field }] : [])),
  ];
}

// ------------------------------------------------------------------
// What this browser used last: template order and header files.
// ------------------------------------------------------------------

const storeKey = (accountId: string) => `template-use:${accountId}`;
type Uses = Record<string, { at: number; media?: string }>;

export function templateUses(accountId: string): Uses {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(accountId)) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function rememberTemplateUse(accountId: string, templateId: string, media?: string): void {
  try {
    const all = { ...templateUses(accountId), [templateId]: { at: Date.now(), ...(media ? { media } : {}) } };
    const newest = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
    localStorage.setItem(storeKey(accountId), JSON.stringify(Object.fromEntries(newest)));
  } catch {
    // Private window or full storage: only the order is lost.
  }
}
