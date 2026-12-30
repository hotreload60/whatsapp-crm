// Public Flowza landing page. Copy and data live in ./content; the moving
// 3D parts in ./scenes and ./dot-field. The examples shown are made up.

import type { ComponentType, ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Check,
  Gauge,
  GitBranch,
  GraduationCap,
  Inbox,
  KeyRound,
  Languages,
  MessageSquareWarning,
  PhoneCall,
  Plus,
  Radio,
  Rocket,
  Route,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Store,
  UserCheck,
  UtensilsCrossed,
  Webhook,
  Workflow,
  Wrench,
} from 'lucide-react';

import { WhatsAppIcon } from '@/components/inbox/whatsapp-icon';
import { CompareTable } from './compare-table';
import { CONTACT, FAQS, FEATURES, INDUSTRIES, MARKETING_MESSAGE_PRICE, PLANS, demoLink } from './content';
import { DotField } from './dot-field';
import { legalHref } from './legal-content';
import { PlanActions } from './plan-actions';
import { Reveal, SpotlightGrid } from './reveal';
import { HeroScene, PlatformLayers, StoryDeck, TiltCard } from './scenes';
import { SiteFooter, SiteHeader } from './site-chrome';

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  Inbox, Route, Radio, Gauge, Bot, Workflow, PhoneCall, MessageSquareWarning, ShieldCheck, Languages, GitBranch, Webhook,
  Store, Stethoscope, UtensilsCrossed, GraduationCap, Wrench, ShoppingBag, Rocket,
};

const TONES = ['bg-[#d3f2e2] text-[#07543c]', 'bg-[#dfeaf8] text-[#2c5688]', 'bg-[#fbe8d8] text-[#8a4d1d]', 'bg-[#ece6fa] text-[#5b459b]'];

function Heading({ title, body, dark }: { title: ReactNode; body?: string; dark?: boolean }) {
  return (
    <Reveal className="mx-auto mb-12 max-w-3xl text-center sm:mb-16">
      <h2 className={`text-4xl leading-[1.08] font-medium tracking-[-.035em] text-balance sm:text-5xl lg:text-[3.5rem] ${dark ? 'text-white' : 'text-[#0f1a15]'}`}>{title}</h2>
      {body && <p className={`mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty ${dark ? 'text-white/75' : 'text-[#55615b]'}`}>{body}</p>}
    </Reveal>
  );
}

const SAFEGUARDS = [
  { icon: UserCheck, title: '“Stop” means stop', body: 'Customers who opt out are left out of automated messages and broadcasts.' },
  { icon: ShieldCheck, title: 'Roles you control', body: 'Choose None, View or Edit for each area. Callers can be limited to their own leads.' },
  { icon: KeyRound, title: 'Keys stay encrypted', body: 'WhatsApp tokens and AI keys are encrypted before they are saved.' },
  { icon: MessageSquareWarning, title: 'Nothing fails silently', body: 'See which message WhatsApp refused and why, then send it again.' },
];

export function LandingPage() {
  return (
    <div className="lp min-h-screen overflow-x-clip bg-white text-[#0f1a15] antialiased selection:bg-[#bdebd3]">
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative px-4 pt-28 pb-24 sm:px-6 sm:pt-36 sm:pb-32 lg:px-8">
          <div className="lp-hero-light pointer-events-none absolute inset-0" />
          <DotField className="inset-x-0 bottom-0 h-[70%] w-full" />
          <div className="relative mx-auto max-w-5xl text-center">
            <h1 className="lp-rise text-[clamp(2.6rem,7.2vw,5.25rem)] leading-[1.02] font-medium tracking-[-.045em] text-balance">
              The WhatsApp CRM that follows up for you
            </h1>
            <p className="lp-rise mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty text-[#45524b] [animation-delay:.08s] sm:text-xl">
              One inbox for your whole team, automatic follow-ups for every lead, and a clear record of every call and payment.
            </p>
            <div className="lp-rise mt-9 flex flex-col items-center justify-center gap-3 [animation-delay:.16s] sm:flex-row">
              <a href={demoLink()} target="_blank" rel="noopener noreferrer" data-cta="Book a free demo" data-cta-location="hero" className="group inline-flex h-13 w-full max-w-xs items-center justify-center gap-2 rounded-full bg-[#0f1a15] px-7 text-base font-medium text-white transition-colors hover:bg-[#0a6b4d] sm:w-auto">
                <WhatsAppIcon className="h-5 w-5 text-[#5fe0a5]" /> Book a free demo
              </a>
              <a href="#pricing" className="group inline-flex h-13 items-center justify-center gap-2 rounded-full px-6 text-base font-medium text-[#0f1a15] transition-colors hover:bg-[#0f1a15]/5">
                See plans from ₹999 <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </div>
          <div className="lp-rise relative mt-10 [animation-delay:.24s] sm:mt-12"><HeroScene /></div>
        </section>

        {/* Story */}
        <section id="product" className="scroll-mt-16 px-4 pt-20 pb-20 sm:px-6 sm:pt-28 lg:px-8 lg:pb-8">
          <div className="mb-12 lg:mb-0"><Heading title="From the first “hi” to the final payment" body="One customer, one record. Here is how a lead moves through Flowza." /></div>
          <StoryDeck />
        </section>

        {/* Platform */}
        <section id="platform" className="scroll-mt-16 bg-[#eef6f1] px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <Heading title="Built in layers, on the official API" body="Your own WhatsApp number at the base. Everything your team needs on top of it." />
          <PlatformLayers />
        </section>

        {/* Features */}
        <section className="px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <Heading title="Everything your team does on WhatsApp" />
          <SpotlightGrid className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => {
              const Icon = ICONS[f.icon] ?? Sparkles;
              return (
                <Reveal key={f.title} delay={(i % 3) * 70} className="h-full">
                  <TiltCard className="h-full">
                    <article data-spotlight className="lp-spot relative h-full overflow-hidden rounded-[28px] bg-[#f5f8f6] p-5 sm:p-7">
                      <div className="flex items-center justify-between">
                        <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${TONES[i % TONES.length]}`}><Icon className="h-6 w-6" /></span>
                        {f.tag && <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#07543c]">{f.tag}</span>}
                      </div>
                      <h3 className="mt-4 text-xl font-medium tracking-[-.01em] sm:mt-6">{f.title}</h3>
                      <p className="mt-2 text-base leading-relaxed text-[#55615b]">{f.body}</p>
                    </article>
                  </TiltCard>
                </Reveal>
              );
            })}
          </SpotlightGrid>
        </section>

        {/* Safeguards */}
        <section className="px-2 sm:px-4">
          <div className="relative mx-auto max-w-[1440px] overflow-hidden rounded-[36px] bg-[#0b1f17] px-5 py-20 sm:px-8 sm:py-28">
            <DotField className="inset-x-0 bottom-0 h-3/4 w-full" color="95, 224, 165" strength={0.4} />
            <div className="relative">
              <Heading dark title="Automatic, but never out of your hands" body="Automation should help your number’s reputation, not risk it." />
              <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                {SAFEGUARDS.map(({ icon: Icon, title, body }, i) => (
                  <Reveal key={title} delay={i * 70}>
                    <Icon className="h-7 w-7 text-[#5fe0a5]" />
                    <h3 className="mt-4 text-lg font-medium text-white">{title}</h3>
                    <p className="mt-2 text-base leading-relaxed text-white/75">{body}</p>
                  </Reveal>
                ))}
              </div>
              <p className="mt-14 text-center"><Link href={legalHref('security')} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-base font-medium text-white transition-colors hover:bg-white/10">How we protect your data <ArrowRight className="h-4 w-4" /></Link></p>
            </div>
          </div>
        </section>

        {/* Industries */}
        <section className="overflow-hidden py-20 sm:py-28" aria-label="Businesses Flowza is for">
          <div className="px-4"><Heading title="For any business that sells in chat" /></div>
          <div className="lp-marquee-mask">
            <div className="lp-industries flex w-max gap-4 px-2">
              {[...INDUSTRIES, ...INDUSTRIES].map((industry, i) => {
                const Icon = ICONS[industry.icon] ?? Store;
                return (
                  <div key={`${industry.name}-${i}`} aria-hidden={i >= INDUSTRIES.length} className="w-[270px] shrink-0 rounded-[28px] border border-[#e3e9e5] bg-white p-6">
                    <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${TONES[(i % INDUSTRIES.length) % TONES.length]}`}><Icon className="h-6 w-6" /></span>
                    <h3 className="mt-5 text-lg font-medium">{industry.name}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-[#55615b]">{industry.use}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-16 bg-[#f5f8f6] px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <Heading title="Simple monthly plans" body="Pay for one month at a time. Nothing renews on its own." />
          <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2 xl:grid-cols-4">
            {PLANS.map((plan, i) => (
              <Reveal key={plan.name} delay={i * 70} className="h-full">
                <article className={`flex h-full flex-col rounded-[28px] p-7 ${plan.highlight ? 'bg-[#0b1f17] text-white shadow-[0_40px_70px_-35px_rgba(11,60,42,.7)]' : 'border border-[#e3e9e5] bg-white'}`}>
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <h3 className="text-xl font-medium">{plan.name}</h3>
                    {plan.badge && <span className="rounded-full bg-[#5fe0a5] px-3 py-1 text-xs font-medium text-[#07301f]">{plan.badge}</span>}
                  </div>
                  <p className={`mt-2 min-h-12 text-[15px] leading-relaxed ${plan.highlight ? 'text-white/75' : 'text-[#55615b]'}`}>{plan.blurb}</p>
                  <p className="mt-5 flex items-baseline gap-1"><span className="text-[2.75rem] leading-none font-medium tracking-[-.04em]">{plan.price}</span><span className={`text-[15px] ${plan.highlight ? 'text-white/75' : 'text-[#5f6b65]'}`}>{plan.period}</span></p>
                  <PlanActions plan={plan} />
                  {plan.includes && <p className="mt-6 text-sm font-medium">{plan.includes}</p>}
                  <ul className={`${plan.includes ? 'mt-3' : 'mt-6'} space-y-3`}>
                    {plan.features.map((item) => (
                      <li key={item} className={`flex items-start gap-2.5 text-[15px] leading-snug ${plan.highlight ? 'text-white/85' : 'text-[#45524b]'}`}><Check className={`mt-0.5 h-4 w-4 shrink-0 ${plan.highlight ? 'text-[#5fe0a5]' : 'text-[#0a7f5a]'}`} />{item}</li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
          <p className="mx-auto mt-8 max-w-3xl text-center text-[15px] leading-relaxed text-[#55615b]">
            WhatsApp message charges are separate. Meta sets them, currently about {MARKETING_MESSAGE_PRICE} for each marketing message in India. See our <Link href={legalHref('refunds')} className="font-medium text-[#07684a] underline underline-offset-4">refund policy</Link>.
          </p>
        </section>

        {/* Compare */}
        <section id="compare" className="scroll-mt-16 px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <Heading title="Compare before you choose" body="Flowza next to two other well-known WhatsApp platforms." />
          <div className="mx-auto max-w-6xl"><Reveal><CompareTable /></Reveal></div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-16 px-4 pb-20 sm:px-6 sm:pb-28 lg:px-8">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[.8fr_1.2fr]">
            <h2 className="text-4xl leading-[1.08] font-medium tracking-[-.035em] sm:text-5xl">Questions, answered</h2>
            <div className="divide-y divide-[#e3e9e5] border-y border-[#e3e9e5]">
              {FAQS.map((faq) => (
                <details key={faq.q} className="lp-faq group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-medium [&::-webkit-details-marker]:hidden">{faq.q}<Plus className="h-5 w-5 shrink-0 text-[#0a7f5a] transition-transform duration-300 group-open:rotate-45" /></summary>
                  <p className="max-w-2xl pr-10 pb-6 text-base leading-relaxed text-[#55615b]">{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Demo */}
        <section id="demo" className="px-2 pb-4 sm:px-4">
          <div className="relative mx-auto max-w-[1440px] overflow-hidden rounded-[36px] bg-[#d7f3e5] px-5 py-24 text-center sm:py-32">
            <DotField className="inset-x-0 bottom-0 h-4/5 w-full" strength={0.8} />
            <Reveal className="relative">
              <h2 className="mx-auto max-w-3xl text-4xl leading-[1.06] font-medium tracking-[-.04em] text-balance sm:text-6xl">See your own work in Flowza</h2>
              <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-[#2f4a3e]">Tell us how you use WhatsApp today. We’ll show you the same work in Flowza, live and free.</p>
              <a href={demoLink()} target="_blank" rel="noopener noreferrer" data-cta="Message us on WhatsApp" data-cta-location="closing" className="mt-9 inline-flex h-13 items-center justify-center gap-2 rounded-full bg-[#0f1a15] px-7 text-base font-medium text-white transition-colors hover:bg-[#0a6b4d]"><WhatsAppIcon className="h-5 w-5 text-[#5fe0a5]" /> Message us on WhatsApp</a>
              <p className="mt-5 text-base text-[#2f4a3e]">or call <a href={`tel:+${CONTACT.phone}`} className="font-medium text-[#0f1a15] underline underline-offset-4">{CONTACT.phoneDisplay}</a></p>
            </Reveal>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
