import { beforeEach, describe, expect, it, vi } from 'vitest';

import { blankLabel, fillChoices, guessFill, niceName, rememberTemplateUse, templateUses, type FillFacts } from './template-fill';

const next = { date: 'Sunday, 10 January 2027', time: '11:00 AM IST', when: '', link: 'https://zoom.us/j/1', past: false };
const facts: FillFacts = {
  name: 'Asha Rao', company: '', email: '', me: 'Ravi', business: 'Acme', booked: null, next,
  paymentLink: 'https://pay.example/1', balance: '₹3,000', custom: { City: 'Pune', Plan: '' },
};
const got = (text: string, key: string, f = facts) => {
  const r = guessFill(text, key, f);
  return r && [r.kind, r.value];
};

describe('guessFill', () => {
  it('fills the name after a greeting', () => {
    for (const t of ['Hi {{1}}', '*Hello {{1}}*,', 'Dear *{{1}}*', 'नमस्ते {{1}}', 'Happy New Year {{1}}!']) expect(got(t, '1')).toEqual(['name', 'Asha Rao']);
    expect(got('Your plan, {{customer_name}}', 'customer_name')).toEqual(['name', 'Asha Rao']);
  });
  it('fills the webinar details and the payment link', () => {
    const t = 'Your webinar is confirmed\n📅 Date: {{2}}\n🕒 Time: {{3}}\n🔗 Join link: {{4}}\n🔗 Payment link: {{5}}';
    expect(got(t, '2')).toEqual(['webinarDate', next.date]);
    expect(got(t, '3')).toEqual(['webinarTime', next.time]);
    expect(got(t, '4')).toEqual(['webinarLink', next.link]);
    expect(got(t, '5')).toEqual(['paymentLink', facts.paymentLink]);
    expect(got('Swapnil Gautam webinar on {{2}}', '2')).toEqual(['webinarDate', next.date]);
  });
  it('uses the booked session, but never a past one for an invitation', () => {
    const booked = { ...next, date: 'Sunday, 3 January 2027', past: true };
    expect(got('You missed the webinar. Date: {{1}}', '1', { ...facts, booked })).toEqual(['webinarDate', booked.date]);
    expect(got('Join the webinar. Date: {{1}}', '1', { ...facts, booked })).toEqual(['webinarDate', next.date]);
  });
  it('fills "today" only when it is', () => {
    const t = 'The webinar you registered for is {{2}}';
    expect(got(t, '2')).toBeNull();
    expect(got(t, '2', { ...facts, booked: { ...next, when: 'tomorrow' } })).toEqual(['webinarWhen', 'tomorrow']);
  });
  it('stays empty when the words do not tell', () => {
    for (const [t, k] of [
      ['Hi {{1}}, {{2}}', '2'],
      ['Hello {{1}},\n\n{{2}}', '2'],
      ['Your {{2}} is ready', '2'],
      ['Expected Date: {{3}}', '3'],
      ['Created for {{1}} (Order ID: {{2}})', '1'],
      ['Created for {{1}} (Order ID: {{2}})', '2'],
      ['Confirmed for {{2}} with Dr. {{3}}', '2'],
      ['Confirmed for {{2}} with Dr. {{3}}', '3'],
    ]) expect(got(t, k)).toBeNull();
  });
  it('fills a custom field by its name, and nothing when it is empty', () => {
    expect(got('City: {{1}}', '1')).toEqual(['custom', 'Pune']);
    expect(got('Plan: {{1}}', '1')).toBeNull();
  });
  it('fills nothing unknown', () => expect(got('Hi {{1}}', '1', { ...facts, name: '' })).toBeNull());
});

it('labels a blank with the words before it', () => {
  expect(blankLabel('Hi {{1}}\n🔗 Payment link: {{2}}', '2')).toBe('Payment link');
  expect(blankLabel('Hello {{1}},\n\n{{2}}', '2')).toBe('');
});

it('offers only what is known', () => {
  expect(fillChoices(facts).map((c) => c.field ?? c.kind)).toEqual(['name', 'me', 'business', 'webinarDate', 'webinarTime', 'webinarLink', 'paymentLink', 'balance', 'City']);
});

it('tidies names', () => {
  expect(niceName('asha rao')).toBe('Asha Rao');
  expect(niceName('McDonald')).toBe('McDonald');
  expect(niceName('919876543210')).toBe('');
});

describe('last used', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });
  it('is kept per workspace', () => {
    rememberTemplateUse('a', 't1', 'https://x/1.jpg');
    expect(templateUses('a').t1.media).toBe('https://x/1.jpg');
    expect(templateUses('b')).toEqual({});
  });
});
