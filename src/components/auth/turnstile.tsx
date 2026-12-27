'use client';

// Cloudflare Turnstile box for a form. Shows nothing (and blocks nothing)
// until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. See docs/turnstile.md.

import { useCallback, useEffect, useRef, useState } from 'react';

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;
function loadApi(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((ok, no) => {
    const s = document.createElement('script');
    const fail = () => {
      loading = null; // the next form tries again
      s.remove();
      no(new Error('turnstile script'));
    };
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? ok(window.turnstile) : fail());
    s.onerror = fail;
    document.head.appendChild(s);
  });
  return loading;
}

export interface TurnstileCheck {
  box: (el: HTMLDivElement | null) => void;
  /** Send this along; undefined when there is none. */
  token: string | undefined;
  /** Still checking: keep the button off. */
  pending: boolean;
  /** The check could not run here. The form may still be sent; the server decides. */
  failed: boolean;
  /** A token works once: call after every attempt that stays on the page. */
  reset: () => void;
}

/** One check for one form. `action` must match what the server expects. */
export function useTurnstile(action: string): TurnstileCheck {
  // State, not a ref: the box may come later or go (another step of the page).
  const [el, box] = useState<HTMLDivElement | null>(null);
  const id = useRef<string | undefined>(undefined);
  const [token, setToken] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!SITE_KEY || !el) return;
    let gone = false;
    loadApi().then(
      (api) => {
        if (gone) return;
        id.current = api.render(el, {
          sitekey: SITE_KEY,
          action,
          size: 'flexible',
          // The CRM's own mode, not the computer's; the login card is always light.
          theme: !el.closest('.lp-auth') && document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light',
          callback: (t: string) => {
            setFailed(false);
            setToken(t);
          },
          'expired-callback': () => setToken(undefined),
          'error-callback': () => {
            setToken(undefined);
            setFailed(true);
            return true;
          },
          'unsupported-callback': () => setFailed(true),
        });
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      if (id.current) window.turnstile?.remove(id.current);
      id.current = undefined;
    };
  }, [action, el]);

  const reset = useCallback(() => {
    setToken(undefined);
    if (id.current) window.turnstile?.reset(id.current);
  }, []);

  return { box, token, pending: !!SITE_KEY && !token && !failed, failed, reset };
}

export function TurnstileBox({ check: { box, failed } }: { check: TurnstileCheck }) {
  if (!SITE_KEY) return null;
  return (
    <div>
      <div ref={box} className="min-h-[65px]" />
      {failed && (
        <p className="text-xs text-muted-foreground">The security check could not load. If this does not work, turn off your ad blocker or VPN and reload the page.</p>
      )}
    </div>
  );
}
