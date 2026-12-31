'use client';

// The free demo form. It opens for any link to #book-demo, so the phone's
// back button closes it and an ad can link straight to it. Meta gets one
// Lead when a request is saved, and never the details typed here.

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, Loader2, X } from 'lucide-react';

import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';
import { trackLead } from '@/lib/analytics/meta-pixel';
import {
  campaignFrom, DEMO_HASH, DEMO_TIME_LABEL, DEMO_TIMES, parseDemo,
  type DemoErrors, type DemoField, type DemoInput, type DemoTime,
} from '@/lib/demo/request';
import { bookedLink, CONTACT, demoLink } from './content';
import { legalHref } from './legal-content';

const CLOSED = 'demo-form-closed';
const subscribe = (onChange: () => void) => {
  const events = ['hashchange', 'popstate', CLOSED];
  events.forEach((e) => window.addEventListener(e, onChange));
  return () => events.forEach((e) => window.removeEventListener(e, onChange));
};
const isOpen = () => window.location.hash === DEMO_HASH;

function close() {
  if (!isOpen()) return;
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  window.dispatchEvent(new Event(CLOSED));
}

interface Origin {
  cta: string;
  location: string;
  plan: string | null;
}
const DIRECT: Origin = { cta: 'Book a free demo', location: 'direct_link', plan: null };

export function DemoForm() {
  const open = useSyncExternalStore(subscribe, isOpen, () => false);
  const [origin, setOrigin] = useState<Origin>(DIRECT);

  // Remember which button was pressed; the link itself opens the form.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>(`a[href="${DEMO_HASH}"]`) : null;
      if (!link) return;
      setOrigin({
        cta: link.dataset.cta ?? DIRECT.cta,
        location: link.dataset.ctaLocation ?? 'other',
        plan: link.dataset.plan ?? null,
      });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return open ? <DemoDialog origin={origin} /> : null;
}

const FIELD =
  'mt-1.5 h-12 w-full rounded-xl border bg-white px-4 text-base text-[#0f1a15] outline-none transition-colors placeholder:text-[#7b8781] focus:border-[#0a7f5a] focus:ring-3 focus:ring-[#0a7f5a]/15';

function DemoDialog({ origin }: { origin: Origin }) {
  const ref = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [time, setTime] = useState<DemoTime | null>(null);
  const [errors, setErrors] = useState<DemoErrors>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<DemoInput | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  function show(found: DemoErrors) {
    setErrors(found);
    const first = (['name', 'phone', 'business'] as DemoField[]).find((f) => found[f]);
    if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const data = new FormData(e.currentTarget);
    const body = {
      name: data.get('name'),
      phone: data.get('phone'),
      business: data.get('business'),
      company_fax: data.get('company_fax'),
      best_time: time,
      plan: origin.plan,
      button: `${origin.cta} (${origin.location})`,
      campaign: campaignFrom(window.location.search),
    };
    setFailed(null);
    const parsed = parseDemo(body);
    if (!parsed.ok) return show(parsed.errors);
    setErrors({});
    setSending(true);
    try {
      const res = await fetch('/api/demo-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; repeat?: boolean; errors?: DemoErrors } | null;
      if (res.ok && json?.ok) {
        if (!json.repeat) trackLead(origin.cta, origin.location);
        setDone(parsed.value);
      } else if (json?.errors) show(json.errors);
      else setFailed('We could not save your request. Please try again, or message us on WhatsApp.');
    } catch {
      setFailed('You seem to be offline. Please check your internet and try again.');
    } finally {
      setSending(false);
    }
  }

  const field = (name: DemoField, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => (
    <div>
      <label htmlFor={`demo-${name}`} className="text-[15px] font-medium text-[#0f1a15]">{label}</label>
      <input
        id={`demo-${name}`}
        name={name}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] || hint ? `demo-${name}-note` : undefined}
        onChange={() => errors[name] && setErrors((x) => ({ ...x, [name]: undefined }))}
        className={`${FIELD} ${errors[name] ? 'border-[#c2362b]' : 'border-[#cfd9d3]'}`}
        {...props}
      />
      {(errors[name] || hint) && (
        <p id={`demo-${name}-note`} className={`mt-1.5 text-sm ${errors[name] ? 'text-[#b02a20]' : 'text-[#5f6b65]'}`}>{errors[name] ?? hint}</p>
      )}
    </div>
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby="demo-title"
      onClose={close}
      onMouseDown={(e) => e.target === e.currentTarget && !sending && close()}
      className="mx-auto mt-auto mb-0 max-h-[94dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-white p-0 text-[#0f1a15] shadow-2xl backdrop:bg-[#0f1a15]/55 backdrop:backdrop-blur-sm motion-safe:animate-[lp-pop_.25s_ease-out] sm:my-auto sm:max-w-[460px] sm:rounded-[28px]"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id="demo-title" className="text-[28px] leading-tight font-medium tracking-[-.03em]">
            {done ? `Thank you, ${done.name.split(' ')[0]}` : 'Book your free demo'}
          </h2>
          <button type="button" onClick={close} aria-label="Close" className="-mt-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#55615b] transition-colors hover:bg-[#0f1a15]/5 hover:text-[#0f1a15]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <div role="status">
            <p className="mt-3 flex items-start gap-3 rounded-2xl bg-[#e7f6ef] p-4 text-base leading-relaxed text-[#0b4a35]">
              <Check className="mt-1 h-5 w-5 shrink-0" />
              <span>Your request is saved. We will contact you on <b className="font-medium">+{done.phone}</b> to fix a time.</span>
            </p>
            <p className="mt-5 text-base leading-relaxed text-[#45524b]">Want to talk sooner? Send us a message now. It is already written for you.</p>
            <a href={bookedLink(done)} target="_blank" rel="noopener noreferrer" className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#0f1a15] px-6 text-base font-medium text-white transition-colors hover:bg-[#0a6b4d]">
              <WhatsAppIcon className="h-5 w-5 text-[#5fe0a5]" /> Continue on WhatsApp
            </a>
            <button type="button" onClick={close} className="mt-2 h-12 w-full rounded-full text-base font-medium text-[#45524b] transition-colors hover:bg-[#0f1a15]/5">Done</button>
          </div>
        ) : (
          <>
            <p className="mt-2 text-base leading-relaxed text-[#45524b]">
              {origin.plan ? `We will show you Flowza live and set up the ${origin.plan} plan with you.` : 'See Flowza live with your own use case. No payment needed.'}
            </p>
            <form ref={formRef} onSubmit={submit} noValidate className="mt-6 space-y-4">
              {field('name', 'Your name', { autoComplete: 'name', maxLength: 80 })}
              {field('phone', 'WhatsApp number', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 24, placeholder: '98765 43210' }, 'Outside India? Start with + and your country code.')}
              {field('business', 'Business name', { autoComplete: 'organization', maxLength: 120 })}
              <div className="absolute -left-[9999px]" aria-hidden="true">
                <input name="company_fax" tabIndex={-1} autoComplete="off" />
              </div>
              <fieldset>
                <legend className="text-[15px] font-medium">Best time to reach you <span className="font-normal text-[#5f6b65]">(optional)</span></legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {DEMO_TIMES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={time === t}
                      onClick={() => setTime(time === t ? null : t)}
                      className={`h-11 rounded-full border text-[15px] transition-colors ${time === t ? 'border-[#0a7f5a] bg-[#e7f6ef] font-medium text-[#07684a]' : 'border-[#cfd9d3] text-[#3c4a43] hover:border-[#0a7f5a]'}`}
                    >
                      {DEMO_TIME_LABEL[t]}
                    </button>
                  ))}
                </div>
              </fieldset>
              {failed && (
                <p role="alert" className="rounded-xl bg-[#fdeceb] p-3 text-[15px] text-[#8f2018]">
                  {failed}{' '}
                  <a href={demoLink(origin.plan ?? undefined)} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">WhatsApp {CONTACT.phoneDisplay}</a>
                </p>
              )}
              <button type="submit" disabled={sending} className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-[#0f1a15] px-6 text-base font-medium text-white transition-colors hover:bg-[#0a6b4d] disabled:opacity-70">
                {sending && <Loader2 className="h-5 w-5 animate-spin" />}
                {sending ? 'Sending…' : 'Book my free demo'}
              </button>
              <p className="text-center text-sm leading-relaxed text-[#5f6b65]">
                We will call or message you about this demo only.{' '}
                <Link href={legalHref('privacy')} className="underline underline-offset-2 hover:text-[#0f1a15]">Privacy policy</Link>
              </p>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
