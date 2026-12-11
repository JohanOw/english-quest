import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { getHome, getLayout, saveLayout } from '../src/app/store';
import { canPlace, footprint, freeSpot, inRoom, tfOf, type Box } from '../src/core/layout';
import { drawHouse, pieceBox, roomOfPiece, roomRect } from '../src/art/houseRender';

const BED = pieceBox('bed')!;
const bedroom = roomRect('bedroom');
const draw = (places = {}, selected?: string) => drawHouse('day', 354, 272, 0.74, { rooms: ['bedroom'], owned: ['bed', 'bedlamp', 'dresser'], pip: 'idle' as never, places, selected });

describe('layout math', () => {
  it('turning swaps width and depth around the centre', () => {
    const b: Box = [10, 100, 0, 30, 10, 5];
    expect(footprint(b, { dx: 0, dy: 0, flip: true, stored: false })).toEqual([20, 90, 10, 30]);
    const t = tfOf(b, { dx: 5, dy: 0, flip: true, stored: false });
    expect(t(10, 100)).toEqual([25, 90]);
  });
  it('keeps pieces inside their room', () => {
    expect(inRoom([0, 91, 20, 20], bedroom)).toBe(true);
    expect(inRoom([0, 85, 20, 20], bedroom)).toBe(false);
    expect(inRoom([90, 120, 20, 20], bedroom)).toBe(false);
  });
  it('blocks moves into other furniture, but lets a piece slide out of an overlap', () => {
    const other = footprint(BED, { dx: 0, dy: 0, flip: false, stored: false });
    const box: Box = [other[0] + other[2] + 2, other[1], 0, 10, 10, 10];
    const home = { dx: 0, dy: 0, flip: false, stored: false };
    expect(canPlace('x', box, { ...home, dx: -5 }, bedroom, [other])).toBe(false);
    expect(canPlace('rug', box, { ...home, dx: -5 }, bedroom, [other])).toBe(true);
    const stuck = { ...home, dx: -5 };
    expect(canPlace('x', box, { ...home, dx: -10 }, bedroom, [other], stuck)).toBe(true);
  });
  it('finds a free spot, the usual one first', () => {
    expect(freeSpot('bed', BED, bedroom, [])).toEqual({ dx: 0, dy: 0, flip: false, stored: false });
    const spot = freeSpot('bed', BED, bedroom, [footprint(BED, { dx: 0, dy: 0, flip: false, stored: false })])!;
    expect(spot.dx !== 0 || spot.dy !== 0 || spot.flip).toBe(true);
    expect(roomOfPiece('bed')).toBe('bedroom');
  });
});

describe('saved layout', () => {
  beforeEach(freshDb);
  it('round-trips moves and storage without losing the bought pieces', async () => {
    await saveLayout({ bed: { dx: 10, dy: 5, flip: true, stored: false }, dresser: { dx: 0, dy: 0, flip: false, stored: true } });
    expect(await getLayout()).toEqual({ bed: { dx: 10, dy: 5, flip: true, stored: false }, dresser: { dx: 0, dy: 0, flip: false, stored: true } });
    const h = await getHome();
    expect(h.placed.find((x) => x.itemId === 'bed')?.slot).toBe('bedroom.bed');
  });
});

describe('drawing a layout', () => {
  it('mirrors the bike drawing when it is turned', () => {
    const g = (flip: boolean) => drawHouse('day', 354, 272, 0.74, { rooms: ['bedroom', 'garage'], owned: ['bed', 'bike'], pip: 'idle' as never, places: { bike: { dx: 0, dy: 0, flip, stored: false } } }).svg;
    expect(g(false)).not.toMatch(/scale\(-/);
    expect(g(true)).toMatch(/scale\(-/);
  });
  it('draws a moved piece somewhere else and leaves a stored one out', () => {
    const a = draw().svg, b = draw({ bed: { dx: 20, dy: 0, flip: false, stored: false } }).svg;
    expect(b).not.toBe(a);
    const c = draw({ dresser: { dx: 0, dy: 0, flip: false, stored: true } }).svg;
    expect(c.length).toBeLessThan(a.length);
  });
  it('picks the piece under a point, and follows it when moved', () => {
    const h = draw();
    const I = h.floorAt;
    // centre of the bed on screen: search the drawing for a point the bed covers
    const [bx, by] = [BED[0] + BED[3] / 2, BED[1] + BED[4] / 2];
    let hit: [number, number] | null = null;
    for (let sx = 0; sx < 354 && !hit; sx += 2) for (let sy = 0; sy < 272 && !hit; sy += 2) {
      const [fx, fy] = I(sx, sy);
      if (Math.abs(fx - bx) < 2 && Math.abs(fy - by) < 2) hit = [sx, sy];
    }
    expect(hit).not.toBeNull();
    expect(h.pick(hit![0], hit![1], 'bedroom')).toBe('bed');
    expect(draw({ bed: { dx: 0, dy: 0, flip: false, stored: true } }).pick(hit![0], hit![1], 'bedroom')).not.toBe('bed');
    expect(draw({}, 'bed').svg).toContain('data-sel="1"');
    expect(draw().svg).not.toContain('data-sel');
  });
});
