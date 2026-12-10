// Spaced repetition with two independent sides per card: recognition (understand) and production (use).
import type { SrsCard, SrsSide } from './types';

const DAY = 86_400_000;
/** Days until the next review, by level. Level 6 = mastered. */
export const INTERVALS = [0, 1, 2, 4, 8, 16, 32];
export const MASTERED = 5;

export const newSide = (now: number): SrsSide => ({ level: 0, due: now, seen: 0, correct: 0 });

export function newCard(id: string, ref: SrsCard['ref'], now = Date.now()): SrsCard {
  return { id, ref, rec: newSide(now), prod: newSide(now) };
}

/** Moves one side after an answer. A miss goes back two levels and is due again today. */
export function review(side: SrsSide, correct: boolean, now = Date.now()): SrsSide {
  const level = correct ? Math.min(side.level + 1, INTERVALS.length - 1) : Math.max(side.level - 2, 0);
  const due = correct ? startOfDay(now) + INTERVALS[level] * DAY : now;
  return { level, due, seen: side.seen + 1, correct: side.correct + (correct ? 1 : 0) };
}

export function applyAnswer(card: SrsCard, which: 'rec' | 'prod', correct: boolean, now = Date.now()): SrsCard {
  const next = { ...card, [which]: review(card[which], correct, now) };
  // Producing a word correctly proves recognition too: recognition never lags behind production.
  if (which === 'prod' && correct && next.rec.level < next.prod.level) next.rec = { ...next.rec, level: next.prod.level, due: next.prod.due };
  return next;
}

export const isDue = (side: SrsSide, now = Date.now()) => side.due <= now;

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
