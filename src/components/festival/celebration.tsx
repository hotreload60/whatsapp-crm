'use client';

// The full-screen New Year celebration. Loaded only when it is about to
// play. Any key, any click on the background, or Skip closes it.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { festivalNow } from '@/hooks/use-festival';
import { startFireworks, type Fireworks } from './fireworks';
import { FoilYear } from './foil-year';
import styles from './festival.module.css';

const PARTY_MS = 7000;
const LEAVE_MS = 450;

// left %, depth px, size px, delay s, seconds to cross, colour
const BALLOONS: [number, number, number, number, number, string][] = [
  [6, 60, 92, 0.1, 9.3, '#ff5d7d'],
  [15, -260, 84, 0.9, 10.5, '#4c9dff'],
  [23, -80, 80, 1.9, 9.6, '#ff5d7d'],
  [33, -380, 84, 0.4, 11.1, '#25c2a0'],
  [44, -420, 80, 1.5, 10.8, '#ff9138'],
  [57, -360, 84, 0.2, 11.1, '#ff5d7d'],
  [67, -420, 80, 1.2, 10.5, '#4c9dff'],
  [76, -90, 82, 2, 9.3, '#25c2a0'],
  [85, -240, 86, 0.6, 10.2, '#ff9138'],
  [93, 70, 94, 0.3, 9.6, '#4c9dff'],
];

export interface CelebrationProps {
  year: number;
  greeting: string;
  wish: string;
  skipLabel: string;
  /** Set when it starts in the last seconds before midnight. */
  countdownTo?: number;
  onDone: () => void;
}

const secondsLeft = (to: number | undefined) => (to === undefined ? 0 : Math.max(0, Math.ceil((to - festivalNow()) / 1000)));

export default function Celebration({ year, greeting, wish, skipLabel, countdownTo, onDone }: CelebrationProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const works = useRef<Fireworks | null>(null);
  const [left, setLeft] = useState(() => secondsLeft(countdownTo));
  const [turned, setTurned] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [popped, setPopped] = useState<number[]>([]);
  const party = left === 0;
  const close = useCallback(() => setLeaving(true), []);

  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(onDone, LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [leaving, onDone]);

  useEffect(() => {
    if (party) return;
    const id = window.setInterval(() => setLeft(secondsLeft(countdownTo)), 100);
    return () => window.clearInterval(id);
  }, [party, countdownTo]);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (canvas.current && !still) works.current = startFireworks(canvas.current);
    return () => works.current?.stop();
  }, []);

  // The show itself, once the clock has run out.
  useEffect(() => {
    if (!party) return;
    const flipAt = countdownTo === undefined ? 1100 : 0;
    const at = (ms: number, run: () => void) => window.setTimeout(run, ms);
    const ids = [
      at(flipAt, () => setTurned(true)),
      ...[150, flipAt + 100, flipAt + 450, 2100, 2700, 3300, 4100, 4300, 4500, 5200].map((ms) => at(ms, () => works.current?.rocket())),
      at(flipAt + 350, () => works.current?.confetti()),
      at(4400, () => works.current?.confetti()),
      at(PARTY_MS, close),
    ];
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [party, countdownTo, close]);

  // Never in the way: whatever the person types goes to the CRM as usual.
  useEffect(() => {
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [close]);

  const tilt = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !stage.current) return;
    stage.current.style.setProperty('--rx', `${(0.5 - e.clientY / window.innerHeight) * 14}deg`);
    stage.current.style.setProperty('--ry', `${(e.clientX / window.innerWidth - 0.5) * 22}deg`);
  };

  const pop = (e: React.PointerEvent, i: number) => {
    e.stopPropagation();
    works.current?.burst(e.clientX, e.clientY, 0.45);
    setPopped((p) => [...p, i]);
  };

  return createPortal(
    <div className={`${styles.overlay} ${leaving ? styles.leaving : ''}`} onPointerDown={close} onPointerMove={tilt} data-festival="celebration">
      <canvas ref={canvas} className={styles.canvas} aria-hidden />
      <div className={styles.scene}>
        {party &&
          BALLOONS.map(([x, z, size, delay, seconds, color], i) =>
            popped.includes(i) ? null : (
              <div
                key={i}
                aria-hidden
                className={styles.balloon}
                style={{ left: `${x}%`, width: size, '--z': `${z}px`, '--c': color, animationDelay: `${delay}s`, animationDuration: `${seconds}s` } as React.CSSProperties}
                onPointerDown={(e) => pop(e, i)}
              >
                <span className={styles.skin} />
                <span className={styles.string} />
              </div>
            )
          )}
        <div ref={stage} className={styles.stage}>
          <FoilYear from={year - 1} to={year} turned={turned} />
          {party ? (
            <div role="status">
              <p className={styles.greeting} aria-label={greeting}>
                {greeting.split(' ').map((word, w, words) => (
                  <span key={w} className={styles.word} aria-hidden>
                    {[...word].map((letter, i) => (
                      <span key={i} className={styles.letter} style={{ '--i': words.slice(0, w).join('').length + i } as React.CSSProperties}>
                        {letter}
                      </span>
                    ))}
                  </span>
                ))}
              </p>
              <p className={styles.wish}>{wish}</p>
            </div>
          ) : (
            <p key={left} className={styles.seconds}>
              {left}
            </p>
          )}
        </div>
      </div>
      <button type="button" className={styles.skip} onClick={close}>
        {skipLabel}
      </button>
    </div>,
    document.body
  );
}
