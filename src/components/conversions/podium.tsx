'use client';

// The top three callers on a 3D podium (Conversions, admins). Plays when it
// opens, when the period changes and on "Celebrate again"; turns a little
// with the mouse. People who prefer less motion get it standing still.

import { useRef, useState, type CSSProperties } from 'react';
import { Maximize2, PartyPopper } from 'lucide-react';

import s from './podium.module.css';

export interface Winner {
  id: string;
  name: string;
  avatar: string | null;
  customers: number;
  revenue: number;
}

const LOOK = [
  { h: 250, wait: '0.75s', face: '#0f5c6e', lid: '#1b8199', side: '#0a4452', medal: '#ffc62e', rim: '#e09a00' },
  { h: 198, wait: '0.4s', face: '#14677a', lid: '#2290a8', side: '#0c4b5a', medal: '#d9e0e8', rim: '#9aa8b8' },
  { h: 158, wait: '0.1s', face: '#197388', lid: '#2a9db6', side: '#0e5364', medal: '#f0934a', rim: '#bf6420' },
];
const COLORS = ['#ef3e4a', '#ffc62e', '#1fb56b', '#7c4dff', '#ffffff', '#ff8a3d'];
/** Fixed "random" places, so server and browser draw the same. */
const BITS = Array.from({ length: 46 }, (_, i) => ({
  left: `${(i * 37) % 101}%`,
  width: 7 + ((i * 5) % 7),
  height: i % 3 === 0 ? 8 : 13,
  borderRadius: i % 4 === 0 ? '50%' : 2,
  background: COLORS[i % COLORS.length],
  '--t': `${3 + ((i * 13) % 26) / 10}s`,
  '--wait': `${0.9 + ((i * 7) % 24) / 10}s`,
  '--x': `${((i * 29) % 160) - 80}px`,
}));

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

export function Podium({ winners, period, money }: { winners: Winner[]; period: string; money: (n: number) => string }) {
  const stage = useRef<HTMLElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const [round, setRound] = useState(0);
  const top = winners.slice(0, 3);
  if (!top.length) return null;
  // Second on the left, first in the middle, third on the right.
  const order = [1, 0, 2].filter((i) => top[i]);

  return (
    <section
      ref={stage}
      aria-label={`Top callers, ${period}`}
      className={`${s.stage} rounded-2xl`}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const box = e.currentTarget.getBoundingClientRect();
        world.current?.style.setProperty('--turn', `${((e.clientX - box.left) / box.width - 0.5) * 34}deg`);
      }}
      onPointerLeave={() => world.current?.style.removeProperty('--turn')}
    >
      <span className={s.sun} aria-hidden />
      <span className={s.cloud} style={{ left: '5%', top: 120 }} aria-hidden />
      <span className={s.cloud} style={{ right: '3%', top: 210, animationDelay: '-7s' }} aria-hidden />
      <span className={s.ground} aria-hidden />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-4">
        <div className="rounded-xl bg-white px-4 py-2 text-slate-900">
          <h2 className="text-lg leading-tight font-bold">Top callers</h2>
          <p className="text-sm text-slate-600">{period}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setRound((n) => n + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:outline-none"
          >
            <PartyPopper className="size-4" aria-hidden /> Celebrate again
          </button>
          <button
            type="button"
            aria-label="Full screen"
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen?.())?.catch(() => {})}
            className="hidden size-10 place-items-center rounded-xl bg-white text-slate-900 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:outline-none sm:grid"
          >
            <Maximize2 className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div key={round}>
        {BITS.map((b, i) => (
          <span key={i} className={s.bit} style={b as CSSProperties} aria-hidden />
        ))}
        <div className="pt-24 pb-6">
          <div ref={world} className={s.world} role="list">
            {order.map((i) => {
              const w = top[i];
              const l = LOOK[i];
              const vars = { '--h': `${l.h}px`, '--wait': l.wait, '--face': l.face, '--lid': l.lid, '--side': l.side, '--medal': l.medal, '--rim': l.rim } as CSSProperties;
              return (
                <div key={w.id} role="listitem" className={s.place} style={vars}>
                  <div className={s.person} aria-hidden>
                    {i === 0 && (
                      <svg className={s.crown} viewBox="0 0 54 36">
                        <path d="M4 32 1 9l13 9L27 2l13 16 13-9-3 23z" fill="#ffc62e" stroke="#e09a00" strokeWidth="2.5" strokeLinejoin="round" />
                      </svg>
                    )}
                    <span className={s.face}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {w.avatar ? <img src={w.avatar} alt="" /> : initials(w.name)}
                    </span>
                  </div>
                  <div className={s.block}>
                    <span className={s.top} />
                    <span className={s.left} />
                    <span className={s.right} />
                    <span className={s.front} />
                    <div className={s.label}>
                      <span className={s.medal}>{i + 1}</span>
                      <p className="mt-1.5 w-full truncate text-base font-bold sm:text-xl">{w.name}</p>
                      <p className="text-xs font-medium sm:text-sm">{w.customers === 1 ? '1 customer' : `${w.customers} customers`}</p>
                      <p className="mt-0.5 text-xs tabular-nums sm:text-sm">{money(w.revenue)}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
