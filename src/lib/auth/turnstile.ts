// ============================================================
// Cloudflare Turnstile, server side: is this request from a person?
//
// Used where OUR server does the work (invite sign-up). Login, sign-up,
// password reset and the password change go from the browser straight to
// Supabase Auth, so there Supabase checks the token itself (Dashboard →
// Authentication → Bot and Abuse Protection). See docs/turnstile.md.
//
// Off until both the site key and the secret are set.
// ============================================================

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const turnstileOn = () => !!process.env.TURNSTILE_SECRET && !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** True when the check passed (or Turnstile is off). Any doubt is a no. */
export async function passesTurnstile(token: unknown, action: string, ip?: string): Promise<boolean> {
  if (!turnstileOn()) return true;
  const hostnames = (process.env.TURNSTILE_HOSTNAMES ?? '').split(',').map((h) => h.trim()).filter(Boolean);
  if (!hostnames.length) {
    console.error('[turnstile] TURNSTILE_HOSTNAMES is not set: every request is refused');
    return false;
  }
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET!, response: token });
    if (ip && ip !== 'unknown') body.set('remoteip', ip);
    const res = await fetch(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    const r = (await res.json()) as { success?: boolean; action?: string; hostname?: string; 'error-codes'?: string[] };
    const ok = r.success === true && r.action === action && hostnames.includes(r.hostname ?? '');
    if (!ok) console.warn('[turnstile] refused:', { codes: r['error-codes'], action: r.action, hostname: r.hostname });
    return ok;
  } catch (e) {
    console.error('[turnstile] check failed:', (e as Error).message);
    return false;
  }
}
