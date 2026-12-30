'use client';

// Festive pieces that need no translations, so the public site stays light.

import { PartyPopper } from 'lucide-react';
import { useEffect, useState } from 'react';

import { festivalNow, useFestival, useFestivalEffects } from '@/hooks/use-festival';
import { formatCountdown } from '@/lib/festivals/calendar';
import styles from './festival.module.css';

export function FestivalClock({ to }: { to: string }) {
  const [left, setLeft] = useState(() => Date.parse(to) - festivalNow());
  useEffect(() => {
    const id = window.setInterval(() => setLeft(Date.parse(to) - festivalNow()), 1000);
    return () => window.clearInterval(id);
  }, [to]);
  return <span className="font-semibold tabular-nums">{formatCountdown(left)}</span>;
}

const BULBS = ['#ffcf3f', '#ff5d7d', '#25c2a0', '#4c9dff'];

/** A string of small lights hanging under the top bar. The parent must be `relative`. */
export function FestivalLights() {
  const active = useFestival();
  const effects = useFestivalEffects();
  if (!active) return null;
  return (
    <div className={`${styles.lights} ${effects ? '' : styles.still}`} aria-hidden>
      <svg>
        <defs>
          <pattern id="festival-wire" width="112" height="16" patternUnits="userSpaceOnUse">
            <path d="M0 1Q28 9 56 1T112 1" fill="none" stroke="#8d8a78" strokeWidth="1" />
          </pattern>
          {[0, 1].map((k) => (
            <pattern key={k} id={`festival-bulbs-${k}`} width="112" height="16" patternUnits="userSpaceOnUse">
              {[0, 1].map((n) => (
                <ellipse key={n} cx={14 + (k + n * 2) * 28} cy={9} rx="2.6" ry="4" fill={BULBS[k + n * 2]} />
              ))}
            </pattern>
          ))}
        </defs>
        <rect width="100%" height="16" fill="url(#festival-wire)" />
        <rect width="100%" height="16" fill="url(#festival-bulbs-0)" className={styles.glowA} />
        <rect width="100%" height="16" fill="url(#festival-bulbs-1)" className={styles.glowB} />
      </svg>
    </div>
  );
}

/** One line for the public site and the login pages. English, like the rest of the public site. */
export function FestivalStrip({ className = '' }: { className?: string }) {
  const active = useFestival();
  if (!active) return null;
  const { festival, phase } = active;
  return (
    <div className={`relative flex h-9 items-center justify-center gap-2 bg-[#1b1a4b] px-4 text-sm text-[#fff8e6] ${className}`}>
      <PartyPopper className="size-4 text-[#ffd257]" aria-hidden />
      {phase === 'countdown' ? (
        <span>
          {festival.year} begins in <FestivalClock to={festival.startsAt} />
        </span>
      ) : (
        <span>Happy New Year {festival.year} from Flowza</span>
      )}
      <FestivalLights />
    </div>
  );
}
