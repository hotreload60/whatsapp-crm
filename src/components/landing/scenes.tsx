'use client';

// The moving parts of the landing page: the hero scene (your team's inbox
// and the customer's phone, telling the same story), the scroll-driven
// story deck, the platform layers, and cards that lean to the pointer.
// The names and amounts inside are made-up examples.

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Image from 'next/image';
import { ArrowUp, BadgeCheck, BookOpen, Bot, CalendarClock, Check, CheckCheck, GitBranch, Inbox, IndianRupee, Languages, Mic, Pause, Phone, PhoneCall, Play, Radio, Route, Search, Send, StickyNote, Tag, Users } from 'lucide-react';

import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';
import css from './scene.module.css';
import { CallbackPanel, InboxPanel, JourneyPanel, MoneyPanel } from './story-panels';
import { useReducedMotion } from './reveal';

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Calls `onMove` with the element's box while it is near the screen and the page scrolls. */
function useScrollBox(ref: RefObject<HTMLElement | null>, onMove: (box: DOMRect, viewport: number) => void, enabled: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      onMove(el.getBoundingClientRect(), window.innerHeight);
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        window.removeEventListener('scroll', ask);
        if (e.isIntersecting) window.addEventListener('scroll', ask, { passive: true });
        ask();
      },
      { rootMargin: '20% 0px' }
    );
    io.observe(el);
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, [ref, onMove, enabled]);
}

// ------------------------------------------------------------------ hero

type Line = { from: 'them' | 'us'; text: string; time: string; buttons?: string[] };
const CHAT: Line[] = [
  { from: 'them', text: 'Hi! Is the weekend batch still open?', time: '10:42' },
  { from: 'us', text: 'Yes, seats are open. How can we help?', time: '10:42', buttons: ['Send details', 'Request a call'] },
  { from: 'them', text: 'Request a call', time: '10:43' },
  { from: 'us', text: 'Done. Neha will call you today at 4:30 PM.', time: '10:43' },
  { from: 'them', text: 'Paid, thank you!', time: '17:05' },
];
const LAST = CHAT.length - 1;
const STEPS = ['New enquiry', 'Auto reply sent', 'Callback requested', 'Call booked', 'Payment recorded'];

function Bubble({ line, phone, fresh }: { line: Line; phone?: boolean; fresh: boolean }) {
  // On the customer's phone their own messages sit on the right.
  const right = phone ? line.from === 'them' : line.from === 'us';
  return (
    <div className={`${right ? 'self-end' : 'self-start'} ${fresh ? css.arrive : ''} max-w-[86%]`}>
      <div className={`rounded-2xl px-3 py-2 text-[12px] leading-snug shadow-[0_1px_1px_rgba(15,40,28,.08)] ${right ? 'rounded-br-md bg-[#d6f7e3] text-[#123524]' : 'rounded-bl-md bg-white text-[#22302a]'}`}>
        {line.text}
        <span className="ml-2 inline-flex translate-y-0.5 items-center gap-0.5 text-[9px] text-[#5f7a6c]">
          {line.time}
          {right && <CheckCheck className="h-3 w-3 text-[#2a8fd0]" />}
        </span>
      </div>
      {phone && line.buttons && (
        <div className="mt-1 grid gap-1">
          {line.buttons.map((b) => (
            <span key={b} className="rounded-xl bg-white py-1.5 text-center text-[11px] font-medium text-[#0a7f5a] shadow-[0_1px_1px_rgba(15,40,28,.08)]">{b}</span>
          ))}
        </div>
      )}
    </div>
  );
}

const Today = () => <span className="self-center rounded-full bg-white/80 px-3 py-1 text-[10px] text-[#5f6b65]">Today</span>;

const NAV_ITEMS = [
  { icon: Inbox, label: 'Inbox' },
  { icon: Users, label: 'Contacts' },
  { icon: Route, label: 'Journeys' },
  { icon: PhoneCall, label: 'Callbacks' },
  { icon: IndianRupee, label: 'Payments' },
];
const OTHERS = [
  { initials: 'RK', name: 'Ravi K.', text: 'Thanks, got it.', tone: 'bg-[#dfeaf8] text-[#2c5688]' },
  { initials: 'NM', name: 'Nidhi M.', text: 'Can I pay in two parts?', tone: 'bg-[#fbe8d8] text-[#8a4d1d]' },
  { initials: 'AS', name: 'Arjun S.', text: 'See you on Sunday', tone: 'bg-[#ece6fa] text-[#5b459b]' },
];

export function HeroScene() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  // The server (and anyone who prefers less motion) sees the finished story.
  const [step, setStep] = useState(LAST);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const moving = playing && visible && !reduce;

  const onScroll = useCallback((box: DOMRect, vh: number) => {
    ref.current?.style.setProperty('--p', String(clamp(1 - (box.top - vh * 0.1) / (vh * 0.6))));
  }, []);
  useScrollBox(ref, onScroll, !reduce);

  useEffect(() => {
    if (reduce) ref.current?.style.setProperty('--p', '1');
  }, [reduce]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!moving) return;
    const id = setTimeout(() => setStep((s) => (s >= LAST ? 0 : s + 1)), step >= LAST ? 4200 : 1900);
    return () => clearTimeout(id);
  }, [moving, step]);

  const lines = CHAT.slice(0, step + 1);
  const paid = step >= LAST;

  return (
    <div className="relative">
      <p className="sr-only">
        Example: a customer asks a question on WhatsApp, Flowza replies at once, books a call with the team, and the payment is recorded against the same customer.
      </p>
      <div
        ref={ref}
        aria-hidden="true"
        className={`${css.stage} ${moving ? '' : css.paused} mx-auto h-[520px] max-w-[1180px] select-none md:h-[590px]`}
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== 'mouse') return;
          const b = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty('--mx', String(clamp(((e.clientX - b.left) / b.width) * 2 - 1, -1, 1)));
          e.currentTarget.style.setProperty('--my', String(clamp(((e.clientY - b.top) / b.height) * 2 - 1, -1, 1)));
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.setProperty('--mx', '0');
          e.currentTarget.style.setProperty('--my', '0');
        }}
      >
        <div className={css.world}>
          {/* Your team's screen */}
          <div className={`${css.plane} ${css.window} hidden md:block`}>
            <div className={css.slab} />
            <div className="absolute inset-0 grid grid-cols-[168px_210px_minmax(0,1fr)] overflow-hidden rounded-3xl border border-[#dfe7e2] bg-white text-left">
              <div className="border-r border-[#e8eeea] bg-[#f6f9f7] p-4">
                <div className="flex items-center gap-2 pb-5">
                  <Image src="/brand/flowza-circle-192.png" alt="" width={24} height={24} className="rounded-full" />
                  <span className="text-sm font-semibold text-[#0f1a15]">Flowza</span>
                </div>
                {NAV_ITEMS.map(({ icon: Icon, label }, i) => (
                  <div key={label} className={`mb-1 flex items-center gap-2.5 rounded-full px-3 py-2 text-[12px] ${i === 0 ? 'bg-[#d3f2e2] font-semibold text-[#07543c]' : 'text-[#55615b]'}`}>
                    <Icon className="h-4 w-4" /> {label}
                  </div>
                ))}
              </div>
              <div className="border-r border-[#e8eeea]">
                <div className="m-3 flex items-center gap-2 rounded-full bg-[#eff4f1] px-3 py-2 text-[11px] text-[#6a766f]"><Search className="h-3.5 w-3.5" /> Search chats</div>
                <div className="mx-2 flex items-center gap-2.5 rounded-2xl bg-[#e7f6ef] p-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0a7f5a] text-[11px] font-semibold text-white">PS</span>
                  <span className="min-w-0"><span className="block text-[12px] font-semibold text-[#0f1a15]">Priya S.</span><span className="block truncate text-[11px] text-[#55615b]">{lines[lines.length - 1].text}</span></span>
                </div>
                {OTHERS.map((o) => (
                  <div key={o.initials} className="mx-2 flex items-center gap-2.5 p-2.5">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${o.tone}`}>{o.initials}</span>
                    <span className="min-w-0"><span className="block text-[12px] font-medium text-[#22302a]">{o.name}</span><span className="block truncate text-[11px] text-[#6a766f]">{o.text}</span></span>
                  </div>
                ))}
              </div>
              <div className="flex min-w-0 flex-col bg-[#f1f5f2]">
                <div className="flex items-center gap-2.5 border-b border-[#e8eeea] bg-white px-4 py-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0a7f5a] text-[11px] font-semibold text-white">PS</span>
                  <span className="text-[13px] font-semibold text-[#0f1a15]">Priya S.</span>
                  <span className="rounded-full bg-[#e7f6ef] px-2 py-0.5 text-[10px] font-medium text-[#07543c]">{STEPS[step]}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2 overflow-hidden p-4 pr-28">
                  <Today />
                  {lines.map((l, i) => <Bubble key={l.text} line={l} fresh={moving && i === step} />)}
                </div>
                <div className="m-3 mr-28 flex items-center rounded-full bg-white px-4 py-2 text-[12px] text-[#6a766f]">Type a reply <span className="ml-auto flex h-6 w-6 items-center justify-center rounded-full bg-[#0f1a15] text-white"><ArrowUp className="h-3.5 w-3.5" /></span></div>
              </div>
            </div>
          </div>

          {/* The customer's phone */}
          <div className={`${css.plane} ${css.phone}`}>
            <div className={css.phoneSlab} />
            <div className="absolute inset-0 rounded-[42px] border-[7px] border-[#101a15] bg-[#e9efe9] text-left">
              <div className="flex h-full flex-col overflow-hidden rounded-[35px]">
                <div className="flex items-center gap-2 bg-[#0a6b4d] px-4 pt-6 pb-3 text-white">
                  <Image src="/brand/flowza-circle-192.png" alt="" width={30} height={30} className="rounded-full ring-2 ring-white/40" />
                  <span><span className="flex items-center gap-1 text-[13px] font-semibold">Your business <BadgeCheck className="h-3.5 w-3.5" /></span><span className="block text-[10px] text-white/80">online</span></span>
                </div>
                <div className="flex flex-1 flex-col gap-2 overflow-hidden p-2.5">
                  <Today />
                  {lines.map((l, i) => <Bubble key={l.text} line={l} phone fresh={moving && i === step} />)}
                </div>
                <div className="m-2 rounded-full bg-white px-3.5 py-2 text-[11px] text-[#6a766f]">Message</div>
              </div>
            </div>
          </div>

          {/* The journey, moving with the chat */}
          <div className={`${css.plane} ${css.cardA} hidden md:block`}>
            <div className={`${css.bob} w-[208px] rounded-3xl border border-[#e3e9e5] bg-white p-4 text-left shadow-[0_30px_60px_-20px_rgba(15,60,42,.35)]`}>
              <p className="flex items-center gap-2 text-[12px] font-semibold text-[#0f1a15]"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e7f6ef] text-[#0a7f5a]"><Route className="h-3.5 w-3.5" /></span> Journey</p>
              <div className="mt-3 space-y-2">
                {STEPS.map((s, i) => (
                  <div key={s} className="flex items-center gap-2 text-[11px]">
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full transition-colors duration-500 ${i <= step ? 'bg-[#0a7f5a] text-white' : 'border border-[#cfd9d3]'}`}>{i <= step && <Check className="h-2.5 w-2.5" strokeWidth={4} />}</span>
                    <span className={`transition-colors duration-500 ${i <= step ? 'text-[#0f1a15]' : 'text-[#7b8781]'}`}>{s}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* What the team gets out of it */}
          <div className={`${css.plane} ${css.cardB}`}>
            <div className={`${css.bobLate} w-[232px] rounded-3xl bg-[#0f1a15] p-4 text-left text-white shadow-[0_30px_60px_-18px_rgba(10,30,22,.6)]`}>
              <div key={paid ? 'paid' : 'call'} className={`flex items-center gap-3 ${moving ? css.arrive : ''}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5fe0a5] text-[#07301f]">{paid ? <IndianRupee className="h-5 w-5" /> : <CalendarClock className="h-5 w-5" />}</span>
                <span>
                  <span className="block text-[13px] font-semibold">{paid ? '₹2,499 recorded' : step >= 2 ? 'Callback, 4:30 PM' : 'Waiting for a reply'}</span>
                  <span className="block text-[11px] text-white/70">{paid ? 'Priya S. · by Neha' : step >= 2 ? 'Assigned to Neha' : 'Follow-up is ready'}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {!reduce && (
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? 'Pause the example' : 'Play the example'}
          className="absolute bottom-0 left-1 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-[#dfe7e2] bg-white text-[#0f1a15] shadow-sm transition-colors hover:bg-[#eff4f1] md:right-2 md:-bottom-4 md:left-auto"
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ story

const STORY = [
  { icon: Inbox, title: 'Every chat lands in one inbox', body: 'Your whole team answers from one number. Assign a chat, see who is online, and read the customer’s full history before you reply.', Panel: InboxPanel },
  { icon: Route, title: 'Follow-ups go out by themselves', body: 'Draw the journey once: a welcome, a reminder, a wait, a different path for each reply. It stops when someone pays or opts out.', Panel: JourneyPanel },
  { icon: PhoneCall, title: 'Call requests reach a person', body: 'When a customer asks for a call, it joins your team’s queue with a time and a reminder. No answer? The next attempt is planned.', Panel: CallbackPanel },
  { icon: IndianRupee, title: 'Payments stay with the customer', body: 'Record full payments and instalments against each customer, see what is still due, and know who brought the sale in.', Panel: MoneyPanel },
];

export function StoryDeck() {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const onScroll = useCallback((box: DOMRect, vh: number) => {
    const raw = clamp(-box.top / Math.max(1, box.height - vh)) * (STORY.length - 1);
    // Each card rests for a while, then changes over quickly.
    const at = Math.min(Math.floor(raw), STORY.length - 2);
    const f = clamp((raw - at - 0.25) / 0.5);
    const s = at + f * f * (3 - 2 * f);
    ref.current?.style.setProperty('--s', s.toFixed(4));
    setActive(Math.round(s));
  }, []);
  useScrollBox(ref, onScroll, true);

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (i / (STORY.length - 1)) * (el.offsetHeight - window.innerHeight) });
  };

  return (
    <>
      {/* Computers: the deck stays in view while the page scrolls through it. */}
      <div ref={ref} className={`${css.deck} relative hidden h-[330vh] lg:block`}>
        <div className="sticky top-0 mx-auto grid h-screen max-w-6xl grid-cols-[.9fr_1.1fr] items-center gap-20">
          <ol className="space-y-2">
            {STORY.map(({ icon: Icon, title, body }, i) => (
              <li key={title}>
                <button type="button" onClick={() => goTo(i)} aria-current={active === i ? 'step' : undefined} className={`w-full rounded-3xl px-6 py-5 text-left transition-colors duration-500 ${active === i ? 'bg-[#eef6f1]' : 'hover:bg-[#f6f9f7]'}`}>
                  <span className={`flex items-center gap-3 text-xl font-medium tracking-[-.01em] transition-colors duration-500 ${active === i ? 'text-[#0f1a15]' : 'text-[#66726c]'}`}><Icon className="h-5 w-5 shrink-0" /> {title}</span>
                  <span className={`grid transition-[grid-template-rows,opacity] duration-500 ${active === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                    <span className="overflow-hidden"><span className="block pt-2 pl-8 text-base leading-relaxed text-[#55615b]">{body}</span></span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div aria-hidden="true" className={`${css.deckWorld} h-[440px]`}>
            {STORY.map(({ title, Panel }, i) => (
              <div key={title} className={css.deckCard} style={{ '--i': i } as React.CSSProperties}><Panel /></div>
            ))}
          </div>
        </div>
      </div>

      {/* Phones and tablets: one after the other. */}
      <div className="space-y-14 lg:hidden">
        {STORY.map(({ icon: Icon, title, body, Panel }) => (
          <div key={title} className="mx-auto max-w-xl">
            <h3 className="flex items-center gap-3 text-xl font-medium text-[#0f1a15]"><Icon className="h-5 w-5 shrink-0 text-[#0a7f5a]" /> {title}</h3>
            <p className="mt-2 text-base leading-relaxed text-[#55615b]">{body}</p>
            <div aria-hidden="true" className="mt-5 h-[400px]"><Panel /></div>
          </div>
        ))}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ platform layers

const LAYERS = [
  { title: 'Official WhatsApp Business API', body: 'Your own number, connected through Meta’s Cloud API.', icons: [WhatsAppIcon, BadgeCheck, Phone, Send], face: 'bg-[#0a7f5a] text-white/90', edge: 'bg-[#075c41]' },
  { title: 'Shared inbox and contacts', body: 'Chats, notes, tags and owners in one customer record.', icons: [Inbox, Users, Tag, StickyNote], face: 'bg-[#8fdcb8] text-[#07432f]', edge: 'bg-[#69bd97]' },
  { title: 'Journeys, broadcasts, callbacks', body: 'The follow-up work that runs without anyone remembering it.', icons: [Route, Radio, PhoneCall, GitBranch], face: 'bg-[#d7f3e5] text-[#0a5f45]', edge: 'bg-[#aeddc5]' },
  { title: 'AI, with your own key', body: 'Reply drafts, translation and answers from your knowledge base.', icons: [Bot, Languages, Mic, BookOpen], face: 'bg-white text-[#0a7f5a]', edge: 'bg-[#d5dfd9]' },
];

export function PlatformLayers() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [on, setOn] = useState<number | null>(null);
  const onScroll = useCallback((box: DOMRect, vh: number) => {
    ref.current?.style.setProperty('--e', clamp((vh * 0.85 - box.top) / (vh * 0.6)).toFixed(3));
  }, []);
  useScrollBox(ref, onScroll, !reduce);

  return (
    <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
      <div ref={ref} aria-hidden="true" className={`${css.layers} relative h-[360px] sm:h-[520px]`}>
        <div className={`${css.layersWorld} max-sm:scale-[.74]`}>
          {LAYERS.map((l, i) => (
            <div key={l.title} data-on={on === i} className={css.layer} style={{ '--i': i } as React.CSSProperties}>
              <div className={`${css.layerEdge} ${l.edge} shadow-[0_0_50px_rgba(10,70,48,.22)]`} />
              <div className={`absolute inset-0 grid grid-cols-2 gap-4 rounded-[40px] p-7 ${l.face}`}>
                {l.icons.map((Icon, k) => (
                  <span key={k} className="flex items-center justify-center rounded-3xl bg-current/10"><Icon className="h-9 w-9" strokeWidth={1.6} /></span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <ul className="flex flex-col-reverse">
        {LAYERS.map((l, i) => (
          <li key={l.title} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} className="border-t border-[#dbe5df] py-5 transition-colors first:border-b">
            <p className="flex items-center gap-3 text-xl font-medium tracking-[-.01em] text-[#0f1a15]"><span className={`h-4 w-4 shrink-0 rounded-md border border-[#0a7f5a]/25 ${l.face}`} /> {l.title}</p>
            <p className="mt-1 pl-7 text-base leading-relaxed text-[#55615b]">{l.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ tilt

export function TiltCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div
      className={`${css.tilt} ${className}`}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return;
        const b = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--ry', `${(((e.clientX - b.left) / b.width) * 2 - 1) * 5}deg`);
        e.currentTarget.style.setProperty('--rx', `${(((e.clientY - b.top) / b.height) * 2 - 1) * -5}deg`);
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty('--rx');
        e.currentTarget.style.removeProperty('--ry');
      }}
    >
      {children}
    </div>
  );
}
