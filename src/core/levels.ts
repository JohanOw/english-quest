// Level mix for imported content. Pure functions, no storage.
// Start at C1. A harder level opens only when the recent accuracy on the level below is good.
// Items with a trap (the C2++ items) wait for the top level.
import type { Attempt, Item, Level } from './types';

export const LEVELS: Level[] = ['C1', 'C2', 'C2+', 'C2++'];
/** Recent accuracy needed on level N to open level N + 1. The last step is the strictest. */
export const UNLOCK_AT = [0.7, 0.75, 0.85];
export const WINDOW = 20;
export const MIN_ANSWERS = 10;

/** 0..3 for an item with a level, undefined otherwise (older content is not level-filtered). */
export const rankOf = (it: Item): number | undefined => (it.level ? LEVELS.indexOf(it.level) : undefined);

export interface LevelState {
  /** Highest level rank that may be played: 0 = C1 only ... 3 = everything. */
  unlocked: number;
  /** Last attempt time per item id, to rotate through items. */
  lastSeen: Map<string, number>;
}

/** Derives the open level from the answer history. Stateless: no stored counter can drift. */
export function levelState(attempts: Pick<Attempt, 'itemId' | 'correct' | 'at'>[], index: Map<string, Item>): LevelState {
  const byRank: boolean[][] = LEVELS.map(() => []);
  const lastSeen = new Map<string, number>();
  for (const a of [...attempts].sort((x, y) => x.at - y.at)) {
    lastSeen.set(a.itemId, a.at);
    const it = index.get(a.itemId);
    const r = it ? rankOf(it) : undefined;
    if (r !== undefined && r >= 0) byRank[r].push(a.correct);
  }
  let unlocked = 0;
  while (unlocked < LEVELS.length - 1) {
    const recent = byRank[unlocked].slice(-WINDOW);
    if (recent.length < MIN_ANSWERS || recent.filter(Boolean).length / recent.length < UNLOCK_AT[unlocked]) break;
    unlocked++;
  }
  return { unlocked, lastSeen };
}

/** May this item be played at the open level? Items without a level always may. */
export function eligible(it: Item, unlocked: number): boolean {
  const r = rankOf(it);
  if (r === undefined) return true;
  if (it.trap && unlocked < LEVELS.length - 1) return false;
  return r <= unlocked;
}

/**
 * Picks `n` items from `pool` (already filtered by `eligible`), mixing levels:
 * the open level gets the biggest share, lower levels keep coming back. Within a level,
 * items not seen before come first, then the least recently seen. Deterministic.
 */
export function pickByLevel(pool: Item[], unlocked: number, n: number, lastSeen: Map<string, number>): Item[] {
  const groups = LEVELS.map((_, r) => pool.filter((it) => rankOf(it) === r)
    .sort((a, b) => (lastSeen.get(a.id) ?? -1) - (lastSeen.get(b.id) ?? -1) || a.id.localeCompare(b.id)));
  // Weights: open level 4, one below 3, then 2, then 1.
  const weight = (r: number) => Math.max(1, 4 - (unlocked - r));
  const open = groups.map((g, r) => (r <= unlocked && g.length ? r : -1)).filter((r) => r >= 0);
  const take: number[] = LEVELS.map(() => 0);
  let left = Math.min(n, open.reduce((s, r) => s + groups[r].length, 0));
  while (left > 0) {
    const room = open.filter((r) => take[r] < groups[r].length);
    if (!room.length) break;
    const total = room.reduce((s, r) => s + weight(r), 0);
    // Largest share of what is left goes first; every pass hands out at least one item.
    let given = 0;
    for (const r of room) {
      const q = Math.min(groups[r].length - take[r], Math.max(1, Math.floor((left * weight(r)) / total)), left - given);
      take[r] += q; given += q;
      if (given >= left) break;
    }
    left -= given;
  }
  const out: Item[] = [];
  for (const r of open) out.push(...groups[r].slice(0, take[r]));
  // Items without a level (rank undefined) are not part of a level mix.
  return out;
}
