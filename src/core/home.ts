// My Home rules: rooms (level + coins), furniture (coins), the next goal. Pure functions, no storage.
import CATALOG from '../config/catalog.json';
import type { RoomId } from '../art/houseRender';
import type { LedgerLine } from './types';

export interface CatalogItem { id: string; name: string; article: string; room: RoomId; price: number; start?: boolean }
export interface RoomInfo { name: string; minLevel: number; price: number }
export const ITEMS = CATALOG.items as CatalogItem[];
export const ROOM_INFO = CATALOG.rooms as Record<RoomId, RoomInfo>;
export const ROOM_IDS = Object.keys(ROOM_INFO) as RoomId[];
export const START_ITEMS = ITEMS.filter((i) => i.start).map((i) => i.id);
export const START_ROOMS = ROOM_IDS.filter((r) => ROOM_INFO[r].price === 0);
export const itemById = (id: string) => ITEMS.find((i) => i.id === id);
export const ROOM_KEY = (r: RoomId) => `room:${r}`;

export interface InvLine { id: string; boughtAt: number }

/** What the player has, from the inventory lines. Old saves keep their rooms: owning an item opens its room. */
export function homeFromInventory(lines: InvLine[]): { items: Set<string>; rooms: Set<RoomId>; newest?: string } {
  const items = new Set(START_ITEMS), rooms = new Set<RoomId>(START_ROOMS);
  let newest: InvLine | undefined;
  for (const l of lines) {
    if (l.id.startsWith('room:')) { const r = l.id.slice(5) as RoomId; if (r in ROOM_INFO) rooms.add(r); continue; }
    const it = itemById(l.id);
    if (!it) continue;
    items.add(it.id); rooms.add(it.room);
    if (!newest || l.boughtAt >= newest.boughtAt) newest = l;
  }
  return { items, rooms, newest: newest?.id };
}

export type BuyCheck = 'ok' | 'unknown' | 'owned' | 'level' | 'room' | 'coins';

export function canBuy(id: string, owned: Set<string>, rooms: Set<RoomId>, coins: number): BuyCheck {
  const it = itemById(id);
  if (!it) return 'unknown';
  if (owned.has(id)) return 'owned';
  if (!rooms.has(it.room)) return 'room';
  if (coins < it.price) return 'coins';
  return 'ok';
}

export function canBuyRoom(r: RoomId, rooms: Set<RoomId>, coins: number, level: number): BuyCheck {
  const info = ROOM_INFO[r];
  if (!info) return 'unknown';
  if (rooms.has(r)) return 'owned';
  if (level < info.minLevel) return 'level';
  if (coins < info.price) return 'coins';
  return 'ok';
}

export type Goal = { kind: 'item'; item: CatalogItem; price: number } | { kind: 'room'; room: RoomId; price: number };

/**
 * The next goal. Furniture first (the cheapest piece left in the rooms you have), so a new piece comes every
 * 1 or 2 sessions; when the open rooms are full, the next room the level allows.
 */
export function nextGoal(owned: Set<string>, rooms: Set<RoomId>, level: number): Goal | undefined {
  const items = ITEMS.filter((i) => !owned.has(i.id) && rooms.has(i.room)).sort((a, b) => a.price - b.price);
  if (items[0]) return { kind: 'item', item: items[0], price: items[0].price };
  const r = ROOM_IDS.find((q) => !rooms.has(q) && level >= ROOM_INFO[q].minLevel);
  return r ? { kind: 'room', room: r, price: ROOM_INFO[r].price } : undefined;
}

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
