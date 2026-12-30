'use client';

// The small festive touches inside the CRM. Each one renders nothing when no
// festival is on.

import { PartyPopper, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { replayFestival, useFestival, useFestivalEffects } from '@/hooks/use-festival';
import { FestivalSafe } from './festival-safe';
import { FestivalClock } from './festival-strip';
import { FoilYear } from './foil-year';
import styles from './festival.module.css';

/** Top bar: the countdown, then the greeting that plays the celebration again. */
export function FestivalChip() {
  const t = useTranslations('Festival');
  const active = useFestival();
  const effects = useFestivalEffects();
  if (!active) return null;
  const { festival, phase } = active;
  // Not on phones: there the top bar has room for the work alerts only.
  const look = `${styles.chip} hidden h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs sm:flex`;
  if (phase === 'countdown') {
    return (
      <span className={look}>
        <span className="hidden xl:inline">{t(`${festival.theme}.countdown`)}</span>
        <FestivalClock to={festival.startsAt} />
      </span>
    );
  }
  const greeting = t(`${festival.theme}.greeting`);
  if (!effects) return <span className={look.replace('sm:flex', 'xl:flex')}>{greeting}</span>;
  return (
    <button type="button" onClick={replayFestival} title={t('playAgain')} aria-label={`${greeting}. ${t('playAgain')}`} className={`${look} transition-colors`}>
      <PartyPopper className="size-3.5" />
      <span className="hidden xl:inline">{greeting}</span>
    </button>
  );
}

/** A party hat on the logo. The parent must be `relative`. */
export function FestivalHat() {
  if (!useFestival()) return null;
  return (
    <svg viewBox="0 0 24 26" aria-hidden className="pointer-events-none absolute -top-2 -left-1.5 size-5 -rotate-[24deg]">
      <path d="M12 4 21 23Q12 27 3 23Z" fill="#ff5d7d" />
      <path d="M8.9 10.6 17.6 15.8 19.3 19.4 6.4 15.8ZM4.7 19.4 13.6 24.9 7 24.4 3 23Z" fill="#ffcf3f" />
      <circle cx="12" cy="4" r="3.2" fill="#fff8e6" stroke="#e3b52c" strokeWidth=".8" />
    </svg>
  );
}

const bannerKey = (id: string) => `flowza.festival.banner.${id}`;

/** Dashboard: the countdown on phones, then the greeting on the festival days. */
export function FestivalBanner({ name }: { name: string | null }) {
  const t = useTranslations('Festival');
  const active = useFestival();
  if (!active) return null;
  if (active.phase === 'countdown') {
    // Phones only: larger screens have it in the top bar.
    return (
      <p className={`${styles.chip} mb-4 flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm sm:hidden`}>
        {t(`${active.festival.theme}.countdown`)} <FestivalClock to={active.festival.startsAt} />
      </p>
    );
  }
  return (
    <FestivalSafe>
      <Banner id={active.festival.id} theme={active.festival.theme} year={active.festival.year} name={name} />
    </FestivalSafe>
  );
}

function Banner({ id, theme, year, name }: { id: string; theme: 'newYear'; year: number; name: string | null }) {
  const t = useTranslations('Festival');
  const effects = useFestivalEffects();
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(bannerKey(id)) === null;
    } catch {
      return true;
    }
  });
  if (!open) return null;
  const first = (name ?? '').trim().split(/\s+/)[0];
  const close = () => {
    try {
      localStorage.setItem(bannerKey(id), 'closed');
    } catch {
      // ignored
    }
    setOpen(false);
  };
  return (
    <section className={`${styles.banner} ${effects ? '' : styles.still} mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl py-4 pr-14 pl-5`}>
      <FoilYear from={year} to={year} turned={false} className={styles.bannerYear} />
      <div className="min-w-48 flex-1">
        <h2 className="text-lg font-bold">{first ? t(`${theme}.greetingName`, { name: first }) : t(`${theme}.greeting`)}</h2>
        <p className="text-sm text-[var(--soft)]">{t(`${theme}.wish`, { year: String(year) })}</p>
      </div>
      {effects && (
        <button type="button" onClick={replayFestival} className="h-10 rounded-full bg-[#ffd257] px-4 text-sm font-semibold text-[#17163a] transition-colors hover:bg-[#ffe08a]">
          {t('playAgain')}
        </button>
      )}
      <button type="button" onClick={close} aria-label={t('close')} className="absolute top-2 right-2 flex size-9 items-center justify-center rounded-full text-[var(--soft)] transition-colors hover:text-[var(--ink)]">
        <X className="size-4" />
      </button>
    </section>
  );
}
