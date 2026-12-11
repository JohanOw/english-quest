// My Home rules: rooms (level + coins), furniture (coins), the next goal. Pure functions, no storage.
import CATALOG from '../config/catalog.json';
import type { RoomId, Tier } from '../art/houseRender';
import TIER_NAMES from '../config/tiers.json';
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

/* Quality tiers (Johan, 11/12/2026): each piece comes as basic, mid and luxury, bought in that order; the new one
   replaces the old one. Basic costs the catalog price, mid about 3 times, luxury 8 times. */
export const TIER_LABEL = ['Basic', 'Mid', 'Luxury'] as const;
/** Free start pieces (camping bed, lamp) upgrade as if their basic quality cost 60. */
export const tierPrice = (it: CatalogItem, t: Tier) => {
  const base = it.price || 60;
  return t === 0 ? it.price : t === 1 ? Math.round((base * 3) / 10) * 10 : base * 8;
};
export const tierName = (it: CatalogItem, t: Tier) => (TIER_NAMES as Record<string, string[]>)[it.id]?.[t] ?? it.name;
export const TIER_KEY = (id: string, t: Tier) => (t === 0 ? id : `${id}@${t}`);
/** The next quality to buy for a piece, or null when it is already luxury. */
export const nextTier = (id: string, owned: Set<string>, tiers: Map<string, Tier>): Tier | null =>
  !owned.has(id) ? 0 : (tiers.get(id) ?? 0) < 2 ? (((tiers.get(id) ?? 0) + 1) as Tier) : null;

export interface InvLine { id: string; boughtAt: number }

/** What the player has, from the inventory lines. Old saves keep their rooms: owning an item opens its room. */
export function homeFromInventory(lines: InvLine[]): { items: Set<string>; rooms: Set<RoomId>; tiers: Map<string, Tier>; newest?: string } {
  const items = new Set(START_ITEMS), rooms = new Set<RoomId>(START_ROOMS), tiers = new Map<string, Tier>(START_ITEMS.map((i) => [i, 0]));
  let newest: InvLine | undefined;
  for (const l of lines) {
    if (l.id.startsWith('room:')) { const r = l.id.slice(5) as RoomId; if (r in ROOM_INFO) rooms.add(r); continue; }
    const [id, t] = l.id.split('@');
    const it = itemById(id);
    if (!it) continue;
    const tier = Math.min(2, Number(t ?? 0) || 0) as Tier;
    items.add(it.id); rooms.add(it.room);
    tiers.set(it.id, Math.max(tiers.get(it.id) ?? 0, tier) as Tier);
    if (!newest || l.boughtAt >= newest.boughtAt) newest = l;
  }
  return { items, rooms, tiers, newest: newest?.id.split('@')[0] };
}

export type BuyCheck = 'ok' | 'unknown' | 'owned' | 'level' | 'room' | 'coins';

/** Can the player buy the next quality of this piece? */
export function canBuy(id: string, owned: Set<string>, rooms: Set<RoomId>, coins: number, tiers = new Map<string, Tier>()): BuyCheck {
  const it = itemById(id);
  if (!it) return 'unknown';
  const t = nextTier(id, owned, tiers);
  if (t === null) return 'owned';
  if (!rooms.has(it.room)) return 'room';
  if (coins < tierPrice(it, t)) return 'coins';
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

export type Goal = { kind: 'item'; item: CatalogItem; price: number; tier: Tier } | { kind: 'room'; room: RoomId; price: number };

/**
 * The next goal: the cheapest thing you can buy next. New basic pieces come first (60 to 220 coins, a new piece
 * every 1 or 2 sessions), then upgrades and the next room the level allows, by price.
 */
export function nextGoal(owned: Set<string>, rooms: Set<RoomId>, level: number, tiers = new Map<string, Tier>()): Goal | undefined {
  const goals: Goal[] = [];
  for (const it of ITEMS) {
    const t = nextTier(it.id, owned, tiers);
    if (t !== null && rooms.has(it.room)) goals.push({ kind: 'item', item: it, price: tierPrice(it, t), tier: t });
  }
  const r = ROOM_IDS.find((q) => !rooms.has(q) && level >= ROOM_INFO[q].minLevel);
  if (r) goals.push({ kind: 'room', room: r, price: ROOM_INFO[r].price });
  const fresh = goals.filter((g) => g.kind === 'item' && g.tier === 0);
  return (fresh.length ? fresh : goals).sort((a, b) => a.price - b.price)[0];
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
