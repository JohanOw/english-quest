// Free furniture layout (My Home, part B). Each owned piece can move on a 5-unit grid inside its own room,
// turn (mirror on its diagonal: the two facings an isometric piece can show) or go to storage.
// Pure functions: the house art gives the boxes, the store saves the layout in HomeState.placed.

export type Box = [number, number, number, number, number, number]; // x, y, z, w, d, h in house units
export type Rect = [number, number, number, number]; // x, y, w, d on the floor
export interface Place { dx: number; dy: number; flip: boolean; stored: boolean }
export type Layout = Record<string, Place>;

export const GRID = 5;
export const HOME_PLACE: Place = { dx: 0, dy: 0, flip: false, stored: false };
/** Wall, ceiling and desk-top pieces stay put (the desk lamp moves with the study desk). */
export const FIXED = new Set(['frames', 'poster', 'led', 'striplight', 'pendant', 'desklamp']);
/** Rugs go under other furniture, so they never block a move. */
export const RUGS = new Set(['rug', 'livingrug', 'gamingrug']);
/** A piece that sits on another one moves with it. */
export const ANCHOR: Record<string, string> = { desklamp: 'sdesk' };

export const placeOf = (l: Layout, id: string): Place => ({ ...HOME_PLACE, ...l[id] });
export const isMoved = (p: Place) => p.dx !== 0 || p.dy !== 0 || p.flip;

/** Maps a floor point of the piece's drawing to where it is now (turn around its centre, then move). */
export function tfOf(box: Box, pl: Place): (x: number, y: number) => [number, number] {
  const cx = box[0] + box[3] / 2, cy = box[1] + box[4] / 2;
  return pl.flip ? (x, y) => [cx + (y - cy) + pl.dx, cy + (x - cx) + pl.dy] : (x, y) => [x + pl.dx, y + pl.dy];
}

/** Floor rectangle the piece covers at this place. */
export function footprint(box: Box, pl: Place): Rect {
  const [w, d] = pl.flip ? [box[4], box[3]] : [box[3], box[4]];
  const cx = box[0] + box[3] / 2 + pl.dx, cy = box[1] + box[4] / 2 + pl.dy;
  return [cx - w / 2, cy - d / 2, w, d];
}

export const overlaps = (a: Rect, b: Rect) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/** Inside the room: back walls at 0, inner walls take 1 unit on each side. The house is 300 x 180. */
export function inRoom(f: Rect, room: { x: number; y: number; w?: number; d?: number }): boolean {
  const e = 0.01, w = room.w ?? 100, d = room.d ?? 90;
  const x0 = room.x + (room.x ? 1 : 0), y0 = room.y + (room.y ? 1 : 0);
  const x1 = room.x + w - (room.x + w < 300 ? 1 : 0), y1 = room.y + d - (room.y + d < 180 ? 1 : 0);
  return f[0] >= x0 - e && f[1] >= y0 - e && f[0] + f[2] <= x1 + e && f[1] + f[3] <= y1 + e;
}

/**
 * Can the piece stand at `pl`? It must stay in its room and not run into other furniture (`others`: their floor
 * rectangles; rugs excluded by the caller). With `from`, pieces it already touches there do not block it, so a
 * piece that starts against another one can always slide away.
 */
export function canPlace(id: string, box: Box, pl: Place, room: { x: number; y: number; w?: number; d?: number }, others: Rect[], from?: Place): boolean {
  const f = footprint(box, pl);
  if (!inRoom(f, room)) return false;
  if (RUGS.has(id)) return true;
  const was = from ? footprint(box, from) : null;
  return others.every((o) => !overlaps(f, o) || (!!was && overlaps(was, o)));
}

/** A free place for a piece coming back from storage: its usual spot if free, else the nearest free grid spot. */
export function freeSpot(id: string, box: Box, room: { x: number; y: number; w?: number; d?: number }, others: Rect[]): Place | null {
  const tries: Place[] = [];
  for (const flip of [false, true])
    for (let dx = -100; dx <= 100; dx += GRID)
      for (let dy = -90; dy <= 90; dy += GRID) tries.push({ dx, dy, flip, stored: false });
  tries.sort((a, b) => Math.abs(a.dx) + Math.abs(a.dy) + (a.flip ? 1 : 0) - (Math.abs(b.dx) + Math.abs(b.dy) + (b.flip ? 1 : 0)));
  return tries.find((p) => canPlace(id, box, p, room, others)) ?? null;
}
