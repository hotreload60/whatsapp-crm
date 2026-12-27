import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { passesTurnstile } from './turnstile';

const net = vi.fn();
const answer = (body: object, status = 200) => net.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
const good = { success: true, action: 'signup', hostname: 'crm.test' };

beforeEach(() => {
  vi.stubGlobal('fetch', net.mockReset());
  vi.stubEnv('TURNSTILE_SECRET', 's');
  vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'k');
  vi.stubEnv('TURNSTILE_HOSTNAMES', 'crm.test, www.crm.test');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('passes only a good token for this action and this site', async () => {
  answer(good);
  expect(await passesTurnstile('t', 'signup', '1.2.3.4')).toBe(true);
  expect(Object.fromEntries(net.mock.calls[0][1].body)).toEqual({ secret: 's', response: 't', remoteip: '1.2.3.4' });
  for (const bad of [{ success: false }, { ...good, action: 'login' }, { ...good, hostname: 'evil.test' }]) {
    answer(bad);
    expect(await passesTurnstile('t', 'signup')).toBe(false);
  }
});

it('refuses a missing token without asking, and when Cloudflare cannot be reached', async () => {
  expect(await passesTurnstile(undefined, 'signup')).toBe(false);
  expect(await passesTurnstile('x'.repeat(2049), 'signup')).toBe(false);
  expect(net).not.toHaveBeenCalled();
  net.mockRejectedValueOnce(new Error('down'));
  expect(await passesTurnstile('t', 'signup')).toBe(false);
  answer({}, 500);
  expect(await passesTurnstile('t', 'signup')).toBe(false);
});

it('refuses when the allowed sites are not set, and is off without keys', async () => {
  vi.stubEnv('TURNSTILE_HOSTNAMES', '');
  expect(await passesTurnstile('t', 'signup')).toBe(false);
  vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
  expect(await passesTurnstile(undefined, 'signup')).toBe(true);
  expect(net).not.toHaveBeenCalled();
});
