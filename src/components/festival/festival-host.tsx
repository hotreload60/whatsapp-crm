'use client';

// Decides when the celebration plays: once per person on each device, never
// over someone's typing or an open window. Renders nothing otherwise.

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  festivalNow,
  hasSeenFestival,
  isFestivalPreview,
  markFestivalSeen,
  useFestival,
  useFestivalEffects,
  useFestivalReplays,
} from '@/hooks/use-festival';
import { FestivalSafe } from './festival-safe';

const Celebration = dynamic(() => import('./celebration'), { ssr: false });

const FINAL_COUNTDOWN_MS = 10_000;
const TYPING_QUIET_MS = 15_000;

/** Someone is in the middle of something the celebration would cover. */
function isBusy(lastInput: number): boolean {
  if (Date.now() - lastInput < TYPING_QUIET_MS) return true;
  const el = document.activeElement;
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.trim()) return true;
  if (el instanceof HTMLElement && el.isContentEditable && el.textContent?.trim()) return true;
  return document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]') !== null;
}

export function FestivalHost({ userId, name }: { userId: string; name: string | null }) {
  return (
    <FestivalSafe>
      <Host userId={userId} name={name} />
    </FestivalSafe>
  );
}

function Host({ userId, name }: { userId: string; name: string | null }) {
  const t = useTranslations('Festival');
  const active = useFestival();
  const effects = useFestivalEffects();
  const replays = useFestivalReplays();
  const [show, setShow] = useState<{ countdownTo?: number } | null>(null);
  const [replayed, setReplayed] = useState(0);
  const lastInput = useRef(0);
  const played = useRef(false);

  if (replays !== replayed) {
    setReplayed(replays);
    if (active) setShow({});
  }

  const festival = active?.festival;
  const phase = active?.phase;

  useEffect(() => {
    if (!festival) return;
    const onInput = () => {
      lastInput.current = Date.now();
    };
    window.addEventListener('input', onInput, true);
    return () => window.removeEventListener('input', onInput, true);
  }, [festival]);

  useEffect(() => {
    if (!festival || !effects) return;
    const done = () => played.current || (!isFestivalPreview() && hasSeenFestival(festival.id, userId));
    if (done()) return;
    const start = Date.parse(festival.startsAt);
    const play = (countdownTo?: number) => {
      played.current = true;
      if (!isFestivalPreview()) markFestivalSeen(festival.id, userId);
      setShow({ countdownTo });
    };
    if (phase === 'countdown') {
      const id = window.setTimeout(() => {
        if (!document.hidden && !isBusy(lastInput.current) && !done()) play(start);
      }, Math.max(0, start - FINAL_COUNTDOWN_MS - festivalNow()));
      return () => window.clearTimeout(id);
    }
    // Live: wait for a free moment, then play.
    const id = window.setInterval(() => {
      if (done()) return window.clearInterval(id);
      if (document.hidden || isBusy(lastInput.current)) return;
      window.clearInterval(id);
      play();
    }, 1500);
    return () => window.clearInterval(id);
  }, [festival, phase, effects, userId]);

  const close = useCallback(() => setShow(null), []);

  if (!show || !festival) return null;
  const first = (name ?? '').trim().split(/\s+/)[0];
  return (
    <Celebration
      year={festival.year}
      greeting={first ? t(`${festival.theme}.greetingName`, { name: first }) : t(`${festival.theme}.greeting`)}
      wish={t(`${festival.theme}.wish`, { year: String(festival.year) })}
      skipLabel={t('skip')}
      countdownTo={show.countdownTo}
      onDone={close}
    />
  );
}
