// Header and footer shared by the landing page and the policy pages.

import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

import { CONTACT, demoLink } from './content';
import { LEGAL_PAGES, legalHref } from './legal-content';
import { MobileMenu } from './mobile-menu';
import { FestivalStrip } from '@/components/festival/festival-strip';

const NAV = [
  { href: '/#product', label: 'Product' },
  { href: '/#platform', label: 'Platform' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#compare', label: 'Compare' },
  { href: '/#faq', label: 'FAQ' },
];

function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Flowza home">
      <Image src="/brand/flowza-circle-192.png" alt="" width={32} height={32} className="h-8 w-8 rounded-full" />
      <span className="text-xl font-medium tracking-[-.03em] text-[#0f1a15]">Flowza</span>
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-white/90 backdrop-blur-xl">
      <FestivalStrip />
      <nav className="mx-auto flex h-16 max-w-7xl items-center gap-5 px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
        <Logo />
        <div className="hidden items-center gap-1 pl-4 text-[15px] text-[#3c4a43] md:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="rounded-full px-3.5 py-2 transition-colors hover:bg-[#0f1a15]/5 hover:text-[#0f1a15]">{n.label}</a>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/login" className="hidden rounded-full px-4 py-2 text-[15px] text-[#3c4a43] transition-colors hover:bg-[#0f1a15]/5 hover:text-[#0f1a15] min-[420px]:block">Sign in</Link>
          <a href={demoLink()} target="_blank" rel="noopener noreferrer" data-cta="Book a demo" data-cta-location="nav" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0f1a15] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0a6b4d] sm:px-5">
            Book a demo <ArrowUpRight className="h-4 w-4" />
          </a>
          <MobileMenu links={NAV} demoHref={demoLink()} />
        </div>
      </nav>
    </header>
  );
}

const COLUMNS: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  {
    title: 'Product',
    links: [...NAV, { href: '/login', label: 'Sign in' }, { href: '/signup', label: 'Create an account' }],
  },
  {
    title: 'Legal',
    links: ['privacy', 'terms', 'refunds', 'cookies'].map((s) => ({ href: legalHref(s), label: LEGAL_PAGES.find((p) => p.slug === s)!.short })),
  },
  {
    title: 'Trust and support',
    links: ['acceptable-use', 'data-deletion', 'security', 'contact'].map((s) => ({ href: legalHref(s), label: LEGAL_PAGES.find((p) => p.slug === s)!.short })),
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-[#e3e9e5] bg-[#f5f8f6] px-4 pt-14 pb-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-[#55615b]">The WhatsApp CRM that keeps chats, follow-ups, calls and payments together.</p>
            <a href={demoLink()} target="_blank" rel="noopener noreferrer" data-cta="WhatsApp number" data-cta-location="footer" className="mt-4 inline-block py-1 text-[15px] font-medium text-[#07684a] underline decoration-[#07684a]/30 underline-offset-4 hover:decoration-[#07684a]">WhatsApp {CONTACT.phoneDisplay}</a>
          </div>
          {COLUMNS.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <h2 className="text-sm font-medium text-[#0f1a15]">{c.title}</h2>
              <ul className="mt-3">
                {c.links.map((l) => (
                  <li key={l.href}><Link href={l.href} className="inline-block py-1.5 text-[15px] text-[#55615b] transition-colors hover:text-[#0f1a15]">{l.label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-[#dbe5df] pt-6 text-sm text-[#5f6b65] md:flex-row md:justify-between">
          <p>© {new Date().getFullYear()} Flowza</p>
          <p>WhatsApp and Meta are trademarks of Meta Platforms, Inc. Flowza is an independent service.</p>
        </div>
      </div>
    </footer>
  );
}
