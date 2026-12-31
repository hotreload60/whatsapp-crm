// The website's free demo form: the rules shared by the form and the server.

export const DEMO_HASH = '#book-demo';

export const DEMO_TIMES = ['morning', 'afternoon', 'evening'] as const;
export type DemoTime = (typeof DEMO_TIMES)[number];
export const DEMO_TIME_LABEL: Record<DemoTime, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
};

export const DEMO_STATUSES = ['new', 'contacted', 'done', 'not_interested'] as const;
export type DemoStatus = (typeof DEMO_STATUSES)[number];

export interface DemoInput {
  name: string;
  phone: string;
  business: string;
  best_time: DemoTime | null;
  plan: string | null;
  button: string | null;
  campaign: string | null;
}

export interface DemoRequest extends DemoInput {
  id: string;
  status: DemoStatus;
  times: number;
  created_at: string;
  requested_at: string;
}

export type DemoField = 'name' | 'phone' | 'business';
export type DemoErrors = Partial<Record<DemoField, string>>;

/** Digits with the country code. A number without one is taken as Indian. Null if it can't be a real number. */
export function demoPhone(raw: string): string | null {
  const s = raw.trim();
  let d = s.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (!s.startsWith('+')) {
    d = d.replace(/^0/, '');
    if (d.length === 10) d = `91${d}`;
    else if (!(d.length === 12 && d.startsWith('91'))) return null;
  }
  if (d.startsWith('91')) return /^91[6-9]\d{9}$/.test(d) ? d : null;
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const optional = (v: unknown, max: number) => text(v).slice(0, max) || null;

export function parseDemo(body: unknown): { ok: true; value: DemoInput } | { ok: false; errors: DemoErrors } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const name = text(b.name);
  const business = text(b.business);
  const phone = demoPhone(text(b.phone));
  const errors: DemoErrors = {};
  if (name.length < 2 || name.length > 80) errors.name = 'Please enter your name.';
  if (!phone) errors.phone = 'Please check this number. For India, enter 10 digits.';
  if (business.length < 2 || business.length > 120) errors.business = 'Please enter your business name.';
  if (!phone || Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      phone,
      business,
      best_time: DEMO_TIMES.find((t) => t === b.best_time) ?? null,
      plan: optional(b.plan, 40),
      button: optional(b.button, 80),
      campaign: optional(b.campaign, 120),
    },
  };
}

/** Which ad brought them, from the page address. */
export function campaignFrom(search: string): string | null {
  const q = new URLSearchParams(search);
  const named = [q.get('utm_source'), q.get('utm_campaign')].filter(Boolean).join(' / ');
  return named.slice(0, 120) || (q.has('fbclid') ? 'Facebook / Instagram' : null);
}
