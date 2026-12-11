import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { all, kvGet, kvSet } from '../src/db/idb';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { buyItem, getHome, getProfile, ownedItems, saveProfile } from '../src/app/store';
import { canBuy, coinsPerDay, lockedRooms, nextGoal, openRoomCount, sessionsTo } from '../src/core/home';
import { drawHouse } from '../src/art/houseRender';
import type { LedgerLine } from '../src/core/types';

const DAY = 86_400_000;
const line = (at: number, coins: number): LedgerLine => ({ id: String(at), at, xp: 0, coins, reason: 'x' });

describe('home rules', () => {
  it('opens the study at level 8 and the garage at level 12', () => {
    expect(lockedRooms(1)).toEqual(['study', 'garage']);
    expect(openRoomCount(1)).toBe(4);
    expect(lockedRooms(8)).toEqual(['garage']);
    expect(openRoomCount(12)).toBe(6);
  });

  it('checks coins, level and ownership before a purchase', () => {
    expect(canBuy('armchair', new Set(), 449, 1)).toBe('coins');
    expect(canBuy('armchair', new Set(), 450, 1)).toBe('ok');
    expect(canBuy('armchair', new Set(['armchair']), 999, 1)).toBe('owned');
    expect(canBuy('shelf', new Set(), 999, 5)).toBe('level');
    expect(canBuy('nope', new Set(), 999, 20)).toBe('unknown');
  });

  it('picks the next goal in catalog order, within the level', () => {
    expect(nextGoal(new Set(), 1)?.id).toBe('armchair');
    expect(nextGoal(new Set(['armchair', 'lamp', 'rug']), 1)).toBeUndefined();
    expect(nextGoal(new Set(['armchair', 'lamp', 'rug']), 6)?.id).toBe('shelf');
  });

  it('estimates sessions from real income, ignoring purchases', () => {
    const now = 100 * DAY;
    const ledger = [line(now - DAY, 60), line(now - 2 * DAY, 40), line(now - 2 * DAY, -450), line(now - 30 * DAY, 999)];
    expect(coinsPerDay(ledger, now)).toBe(50);
    expect(coinsPerDay([line(now, 10)], now)).toBe(70); // too little history: fallback
    expect(sessionsTo(450, 300, 50)).toBe(3);
    expect(sessionsTo(450, 450, 50)).toBe(0);
  });
});

describe('buying furniture', () => {
  beforeEach(freshDb);

  it('cannot buy without enough coins', async () => {
    await saveProfile({ ...(await getProfile()), coins: 100 });
    expect(await buyItem('armchair')).toBe('coins');
    expect((await getProfile()).coins).toBe(100);
    expect(await all('inventory')).toHaveLength(0);
  });

  it('buys once: coins out, ledger line, inventory, placed in the room', async () => {
    await saveProfile({ ...(await getProfile()), coins: 500 });
    expect(await buyItem('armchair')).toBe('ok');
    expect((await getProfile()).coins).toBe(50);
    const ledger = await all<LedgerLine>('ledger');
    expect(ledger.map((l) => [l.coins, l.reason])).toEqual([[-450, 'buy armchair']]);
    expect([...(await ownedItems())]).toEqual(['armchair']);
    expect((await getHome()).placed).toEqual([{ slot: 'living.armchair', itemId: 'armchair' }]);
  });

  it('cannot buy the same item twice', async () => {
    await saveProfile({ ...(await getProfile()), coins: 2000 });
    expect(await buyItem('lamp')).toBe('ok');
    expect(await buyItem('lamp')).toBe('owned');
    expect((await getProfile()).coins).toBe(1850);
  });

  it('a backup round trip keeps the house', async () => {
    await saveProfile({ ...(await getProfile()), coins: 300 });
    await buyItem('rug');
    const text = JSON.stringify(await buildBackup());
    freshDb();
    await kvSet('profile', { id: 'me', xp: 0, coins: 0, daysDone: [] });
    await restoreBackup(JSON.parse(text));
    expect([...(await ownedItems())]).toEqual(['rug']);
    expect((await kvGet<{ placed: unknown[] }>('home'))?.placed).toHaveLength(1);
    expect((await getProfile()).coins).toBe(180);
  });
});

describe('house drawing', () => {
  const base = { locked: [], owned: [], pip: 'sit' } as const;
  it('draws owned furniture, the next item as a ghost, and lock overlays', () => {
    const empty = drawHouse('night', 354, 272, 0.74, { ...base, locked: ['study', 'garage'], owned: [] }).svg;
    const withRug = drawHouse('night', 354, 272, 0.74, { ...base, owned: ['rug'] }).svg;
    expect(withRug).toContain('opacity=".75"');
    expect(empty).not.toContain('opacity=".75"');
    expect(empty).toContain('stroke-dasharray="4 3"');
    const ghostArm = drawHouse('day', 354, 272, 0.74, { ...base, next: 'armchair' }).svg;
    expect(ghostArm.length).toBeGreaterThan(drawHouse('day', 354, 272, 0.74, { ...base }).svg.length);
  });

  it('maps a tap back to the room under it', () => {
    const d = drawHouse('day', 354, 272, 0.74, { ...base });
    for (const [room, [x, y]] of Object.entries(d.centers)) expect(d.roomAt(x, y)).toBe(room);
    expect(d.roomAt(0, 0)).toBeNull();
  });
});
