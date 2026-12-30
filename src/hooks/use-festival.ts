'use client';

// One shared answer to "is a festival on?". Every festive piece reads it, so
// they all switch on and off together, without a page reload.

import { useSyncExternalStore } from 'react';

import { activeFestival, nextChange, previewShift, type ActiveFestival } from '@/lib/festivals/calendar';

const EFFECTS_KEY = 'flowza.festival.effects';
const MAX_WAIT = 30 * 60_000; // re-check at least this often (sleep, clock changes)

let shift = 0;
let preview = false;
let current: ActiveFestival | null = null;
let started = false;
let timer: number | undefined;
let replays = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** The current time, moved when a preview link is open. */
export const festivalNow = () => Date.now() + shift;
export const isFestivalPreview = () => preview;

function check() {
  const now = festivalNow();
  const next = activeFestival(now);
  if (next?.festival.id !== current?.festival.id || next?.phase !== current?.phase) {
    current = next;
    emit();
  }
  window.clearTimeout(timer);
  const change = nextChange(now);
  if (change !== null) timer = window.setTimeout(check, Math.min(change - now, MAX_WAIT));
}

const onVisible = () => {
  if (!document.hidden) check();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    const moved = previewShift(new URLSearchParams(window.location.search).get('festival'), Date.now());
    if (moved !== null) {
      shift = moved;
      preview = true;
    }
    document.addEventListener('visibilitychange', onVisible);
    check();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useFestival(): ActiveFestival | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

function readEffects(): boolean {
  try {
    return localStorage.getItem(EFFECTS_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** The person's own switch for animations and the full-screen celebration. */
export function useFestivalEffects(): boolean {
  return useSyncExternalStore(subscribe, readEffects, () => true);
}

export function setFestivalEffects(on: boolean) {
  try {
    if (on) localStorage.removeItem(EFFECTS_KEY);
    else localStorage.setItem(EFFECTS_KEY, 'off');
  } catch {
    // Storage blocked: the switch just doesn't stick.
  }
  emit();
}

/** Goes up by one each time someone asks to see the celebration again. */
export function useFestivalReplays(): number {
  return useSyncExternalStore(subscribe, () => replays, () => 0);
}

export function replayFestival() {
  replays += 1;
  emit();
}

const seenKey = (id: string, userId: string) => `flowza.festival.seen.${id}.${userId}`;

export function hasSeenFestival(id: string, userId: string): boolean {
  try {
    return localStorage.getItem(seenKey(id, userId)) !== null;
  } catch {
    return true; // can't remember it, so never risk showing it on every page load
  }
}

export function markFestivalSeen(id: string, userId: string) {
  try {
    localStorage.setItem(seenKey(id, userId), '1');
  } catch {
    // ignored
  }
}
