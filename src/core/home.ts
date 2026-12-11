// My Home rules: rooms open by level, the shop, the next goal. Pure functions, no storage.
import CATALOG from '../config/catalog.json';
import type { ItemArt, RoomId } from '../art/houseRender';
import type { LedgerLine } from './types';

export interface CatalogItem { id: string; name: string; article: string; room: RoomId; art: ItemArt; price: number; minLevel: number }
export const ITEMS = CATALOG.items as CatalogItem[];
export const ROOM_INFO = CATALOG.rooms as Record<RoomId, { name: string; minLevel: number }>;
export const ROOM_IDS = Object.keys(ROOM_INFO) as RoomId[];
export const itemById = (id: string) => ITEMS.find((i) => i.id === id);

export const lockedRooms = (level: number) => ROOM_IDS.filter((r) => level < ROOM_INFO[r].minLevel);
export const openRoomCount = (level: number) => ROOM_IDS.length - lockedRooms(level).length;

export type BuyCheck = 'ok' | 'unknown' | 'owned' | 'level' | 'room' | 'coins';
export function canBuy(id: string, owned: Set<string>, coins: number, level: number): BuyCheck {
  const it = itemById(id);
  if (!it) return 'unknown';
  if (owned.has(id)) return 'owned';
  if (level < it.minLevel) return 'level';
  if (level < ROOM_INFO[it.room].minLevel) return 'room';
  if (coins < it.price) return 'coins';
  return 'ok';
}

/** The next goal: the first item not owned that the level allows, in catalog order. */
export const nextGoal = (owned: Set<string>, level: number) =>
  ITEMS.find((i) => !owned.has(i.id) && level >= i.minLevel && level >= ROOM_INFO[i.room].minLevel);

/** Coins earned per active day over the last 14 days (purchases do not count). */
export function coinsPerDay(ledger: LedgerLine[], now = Date.now(), fallback = 70): number {
  const since = now - 14 * 86_400_000;
  const days = new Map<string, number>();
  for (const l of ledger) if (l.at >= since && l.coins > 0) {
    const d = new Date(l.at).toDateString();
    days.set(d, (days.get(d) ?? 0) + l.coins);
  }
  if (days.size < 2) return fallback;
  return [...days.values()].reduce((a, b) => a + b, 0) / days.size;
}

/** "about N sessions" to afford a price: 0 when it is already affordable. */
export const sessionsTo = (price: number, coins: number, perDay: number) =>
  coins >= price ? 0 : Math.max(1, Math.ceil((price - coins) / Math.max(1, perDay)));
