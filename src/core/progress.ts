// Levels, rewards and the week. Pure functions: easy to test, no storage here.
import economy from '../config/economy.json';
import type { ItemKind, StepKind } from './types';
import { sideOf } from './check';

export const ECONOMY = economy;

/** XP needed to go from level L to L+1. */
export const xpForNext = (level: number) => economy.levels.base + economy.levels.step * (level - 1);

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = xp;
  while (rest >= xpForNext(level)) { rest -= xpForNext(level); level++; }
  return { level, into: rest, need: xpForNext(level) };
}

export type AnswerHow = 'auto' | 'typo' | 'self';

/** Reward for one correct answer. `timesToday` = correct answers already given to this item today. */
export function answerReward(kind: ItemKind, how: AnswerHow, timesToday: number): { xp: number; coins: number } {
  if (timesToday >= economy.antiGrind.maxRewardedPerItemPerDay) return { xp: 0, coins: 0 };
  if (how === 'typo') return economy.answer.typo;
  if (how === 'self') return economy.answer.selfCorrect;
  return economy.answer[sideOf(kind)];
}

export const stepReward = (kind: StepKind) => economy.stepDone[kind];

/** YYYY-MM-DD in local time. */
export function dayKey(t = Date.now()): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** ISO week key, such as 2026-W50 (weeks start on Monday). */
export function weekKey(t = Date.now()): string {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  const n = 1 + Math.round(((d.getTime() - week1.getTime()) / 86_400_000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-W${String(n).padStart(2, '0')}`;
}

/** Monday..Sunday of the current week, with done flags. */
export function weekDays(daysDone: string[], t = Date.now()): { key: string; label: string; done: boolean; today: boolean }[] {
  const d = new Date(t);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const today = dayKey(t);
  return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => {
    const day = new Date(d.getTime() + i * 86_400_000);
    const key = dayKey(day.getTime());
    return { key, label, done: daysDone.includes(key), today: key === today };
  });
}

/** Week bonus: paid once per week when the target number of days is reached. */
export function weekBonusDue(daysDone: string[], bonusWeeks: string[], t = Date.now()): boolean {
  const wk = weekKey(t);
  if (bonusWeeks.includes(wk)) return false;
  return weekDays(daysDone, t).filter((d) => d.done).length >= economy.weekBonus.days;
}
