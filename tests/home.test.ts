import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { all, kvGet, kvSet, put } from '../src/db/idb';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { buyItem, buyRoom, getHome, getProfile, myHome, saveProfile } from '../src/app/store';
import { ITEMS, ROOM_INFO, canBuy, canBuyRoom, coinsPerDay, homeFromInventory, itemById, nextGoal, sessionsTo, tierName, tierPrice } from '../src/core/home';
import { ECONOMY } from '../src/core/progress';
import { PIECE_IDS, drawHouse, drawItem } from '../src/art/houseRender';
import type { LedgerLine } from '../src/core/types';

const DAY = 86_400_000;
const line = (at: number, coins: number): LedgerLine => ({ id: String(at), at, xp: 0, coins, reason: 'x' });
const S = (...a: string[]) => new Set(a);

describe('home economy', () => {
  it('starts with one bedroom, a bed and a bedside lamp', () => {
    const h = homeFromInventory([]);
    expect([...h.rooms]).toEqual(['bedroom']);
    expect([...h.items].sort()).toEqual(['bed', 'bedlamp']);
  });

  it('every piece of furniture costs 60 to 220 coins, so a new one every 1 or 2 sessions', () => {
    for (const it of ITEMS.filter((i) => !i.start)) { expect(it.price).toBeGreaterThanOrEqual(60); expect(it.price).toBeLessThanOrEqual(220); }
    // two full sessions (all steps + programme + only 15 correct answers each) pay for the dearest piece
    const day = ECONOMY.programmeDone.coins + Object.values(ECONOMY.stepDone).reduce((a, s) => a + s.coins, 0) + 15 * ECONOMY.answer.rec.coins;
    expect(2 * day).toBeGreaterThanOrEqual(Math.max(...ITEMS.map((i) => i.price)));
  });

  it('every catalog item has a drawing and every drawing is in the catalog', () => {
    expect(ITEMS.map((i) => i.id).sort()).toEqual([...PIECE_IDS].sort());
    for (const it of ITEMS) expect(drawItem(it.id, 'day')).toContain('<svg');
  });

  it('rooms need the level AND the coins', () => {
    const rooms = S('bedroom') as Set<never>;
    expect(ROOM_INFO.kitchen).toMatchObject({ minLevel: 2, price: 200 });
    expect(canBuyRoom('kitchen', rooms, 999, 1)).toBe('level');
    expect(canBuyRoom('kitchen', rooms, 199, 2)).toBe('coins');
    expect(canBuyRoom('kitchen', rooms, 200, 2)).toBe('ok');
    expect(canBuyRoom('bedroom', rooms, 0, 1)).toBe('owned');
    expect(canBuyRoom('garage', rooms, 5000, 11)).toBe('level');
  });

  it('furniture needs its room, the coins, and is bought once', () => {
    const rooms = S('bedroom') as Set<never>;
    expect(canBuy('rug', S('bed'), rooms, 89)).toBe('coins');
    expect(canBuy('rug', S('bed'), rooms, 90)).toBe('ok');
    expect(canBuy('fridge', S(), rooms, 999)).toBe('room');
    expect(canBuy('bed', S('bed'), rooms, 999)).toBe('ok'); // the upgrade
    expect(canBuy('bed', S('bed'), rooms, 999, new Map([['bed', 2]]))).toBe('owned'); // already luxury
    expect(canBuy('nope', S(), rooms, 999)).toBe('unknown');
  });

  it('next goal: a new piece first, then the cheapest upgrade or room', () => {
    const rooms = S('bedroom') as Set<never>;
    expect(nextGoal(S('bed', 'bedlamp'), rooms, 1)).toMatchObject({ kind: 'item', price: 90, tier: 0 });
    // bedroom full: the camping bed (free at the start) upgrades for 180
    expect(nextGoal(S('bed', 'bedlamp', 'rug', 'dresser'), rooms, 1)).toMatchObject({ kind: 'item', price: 180, tier: 1 });
    const lux = new Map([['bed', 2], ['bedlamp', 2], ['rug', 2], ['dresser', 2]] as const);
    expect(nextGoal(S('bed', 'bedlamp', 'rug', 'dresser'), rooms, 1, lux)).toBeUndefined();
    expect(nextGoal(S('bed', 'bedlamp', 'rug', 'dresser'), rooms, 2, lux)).toEqual({ kind: 'room', room: 'kitchen', price: 200 });
  });

  it('three qualities per piece: basic at the catalog price, mid about x3, luxury x8, each with its own name', () => {
    const rug = itemById('rug')!;
    expect([0, 1, 2].map((t) => tierPrice(rug, t as 0))).toEqual([90, 270, 720]);
    expect([0, 1, 2].map((t) => tierPrice(itemById('bed')!, t as 0))).toEqual([0, 180, 480]);
    for (const it of ITEMS) {
      const names = [0, 1, 2].map((t) => tierName(it, t as 0));
      expect(new Set(names).size, it.id).toBe(3);
      for (const t of [0, 1, 2] as const) expect(drawItem(it.id, 'day', 78, 58, t)).toContain('<svg');
      expect(drawItem(it.id, 'day', 78, 58, 0), it.id).not.toBe(drawItem(it.id, 'day', 78, 58, 1));
      expect(drawItem(it.id, 'day', 78, 58, 2), it.id).not.toBe(drawItem(it.id, 'day', 78, 58, 1));
    }
  });

  it('the garden and the pool are the last rooms: level 14 and 16', () => {
    expect(ROOM_INFO.garden).toMatchObject({ minLevel: 14, price: 2600 });
    expect(ROOM_INFO.pool).toMatchObject({ minLevel: 16, price: 3500 });
    expect(ITEMS.filter((i) => i.room === 'garden').length).toBeGreaterThan(2);
    expect(ITEMS.filter((i) => i.room === 'pool').length).toBeGreaterThan(2);
  });

  it('reads the quality of each piece from the inventory', () => {
    const h = homeFromInventory([{ id: 'rug', boughtAt: 1 }, { id: 'rug@1', boughtAt: 2 }, { id: 'bed@1', boughtAt: 3 }, { id: 'bed@2', boughtAt: 4 }]);
    expect(h.tiers.get('rug')).toBe(1);
    expect(h.tiers.get('bed')).toBe(2);
    expect(h.tiers.get('bedlamp')).toBe(0);
    expect(h.newest).toBe('bed');
  });

  it('old saves keep their furniture and its room', () => {
    const h = homeFromInventory([{ id: 'armchair', boughtAt: 5 }, { id: 'room:kitchen', boughtAt: 9 }, { id: 'gone', boughtAt: 7 }]);
    expect(h.items.has('armchair')).toBe(true);
    expect([...h.rooms].sort()).toEqual(['bedroom', 'kitchen', 'living']);
    expect(h.newest).toBe('armchair');
  });

  it('estimates sessions from real income, ignoring purchases', () => {
    const now = 100 * DAY;
    const ledger = [line(now - DAY, 60), line(now - 2 * DAY, 40), line(now - 2 * DAY, -450), line(now - 30 * DAY, 999)];
    expect(coinsPerDay(ledger, now)).toBe(50);
    expect(coinsPerDay([line(now, 10)], now)).toBe(70);
    expect(sessionsTo(220, 100, 110)).toBe(2);
    expect(sessionsTo(90, 90, 50)).toBe(0);
  });
});

describe('buying', () => {
  beforeEach(freshDb);

  it('cannot buy without enough coins', async () => {
    await saveProfile({ ...(await getProfile()), coins: 50 });
    expect(await buyItem('rug')).toBe('coins');
    expect((await getProfile()).coins).toBe(50);
    expect(await all('inventory')).toHaveLength(0);
  });

  it('buys a piece once: coins out, ledger line, inventory, placed in the room', async () => {
    await saveProfile({ ...(await getProfile()), coins: 200 });
    expect(await buyItem('rug')).toBe('ok');
    expect(await buyItem('rug')).toBe('coins'); // the mid rug costs 270
    expect((await getProfile()).coins).toBe(110);
    expect((await all<LedgerLine>('ledger')).map((l) => [l.coins, l.reason])).toEqual([[-90, 'buy rug']]);
    expect((await myHome()).items.has('rug')).toBe(true);
    expect((await getHome()).placed).toEqual([{ slot: 'bedroom.rug', itemId: 'rug' }]);
  });

  it('upgrades a piece in order; the new quality replaces the old one where it stands', async () => {
    await saveProfile({ ...(await getProfile()), coins: 1000 });
    expect(await buyItem('bed')).toBe('ok'); // camping bed -> bed, 180
    expect((await myHome()).tiers.get('bed')).toBe(1);
    expect(await buyItem('bed')).toBe('ok'); // -> luxury, 480
    expect(await buyItem('bed')).toBe('owned');
    expect((await getProfile()).coins).toBe(340);
    expect((await all<LedgerLine>('ledger')).map((l) => l.reason).sort()).toEqual(['buy bed@1', 'buy bed@2']);
    expect((await getHome()).placed).toEqual([]); // still in its usual spot
  });

  it('opens a room with level + coins, then its furniture can be bought', async () => {
    await saveProfile({ ...(await getProfile()), coins: 400, xp: 0 });
    expect(await buyRoom('kitchen')).toBe('level');
    await saveProfile({ ...(await getProfile()), xp: 250 }); // level 2
    expect(await buyItem('fridge')).toBe('room');
    expect(await buyRoom('kitchen')).toBe('ok');
    expect((await getProfile()).coins).toBe(200);
    expect((await myHome()).rooms.has('kitchen')).toBe(true);
    expect(await buyItem('fridge')).toBe('ok');
  });

  it('a backup round trip keeps the house', async () => {
    await saveProfile({ ...(await getProfile()), coins: 300 });
    await buyItem('rug');
    await put('inventory', { id: 'room:kitchen', boughtAt: 1 });
    const text = JSON.stringify(await buildBackup());
    freshDb();
    await kvSet('profile', { id: 'me', xp: 0, coins: 0, daysDone: [] });
    await restoreBackup(JSON.parse(text));
    const h = await myHome();
    expect(h.items.has('rug') && h.rooms.has('kitchen')).toBe(true);
    expect((await kvGet<{ placed: unknown[] }>('home'))?.placed).toHaveLength(1);
    expect((await getProfile()).coins).toBe(210);
  });
});

describe('house drawing', () => {
  const base = { rooms: ['bedroom'], owned: ['bed', 'bedlamp'], pip: 'sit' } as const;
  it('draws only owned pieces, the next one as a ghost, and other rooms locked', () => {
    const start = drawHouse('night', 354, 272, 0.74, base).svg;
    const withRug = drawHouse('night', 354, 272, 0.74, { ...base, owned: [...base.owned, 'rug'] }).svg;
    expect(withRug).toContain('opacity=".75"');
    expect(start).not.toContain('opacity=".75"');
    expect(start).toContain('stroke-dasharray="4 3"'); // locked rooms
    const ghost = drawHouse('day', 354, 272, 0.74, { ...base, next: 'rug' }).svg;
    expect(ghost).toContain('stroke-dasharray="3 2.5"');
    // a piece in a room you do not have is never drawn
    expect(drawHouse('day', 354, 272, 0.74, { ...base, owned: [...base.owned, 'fridge'] }).svg).toBe(drawHouse('day', 354, 272, 0.74, base).svg);
  });

  it('maps a tap back to the room under it, and knows where Pip is', () => {
    const d = drawHouse('day', 354, 272, 0.74, base);
    for (const [room, [x, y]] of Object.entries(d.centers)) expect(d.roomAt(x, y)).toBe(room);
    expect(d.roomAt(0, 0)).toBeNull();
    expect(d.roomAt(...d.pip)).toBe('bedroom');
    const onRug = drawHouse('day', 354, 272, 0.74, { ...base, rooms: ['bedroom', 'living'], owned: ['armchair'], pipOn: 'armchair' });
    expect(onRug.roomAt(onRug.pip[0], onRug.pip[1] + 6)).toBe('living');
  });
});
