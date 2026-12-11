// Isometric SVG drawing kit, ported line by line from design/boards_v5_generator.py (class Iso, shade, helpers).
// Own art, no third-party images. Coordinates: x right-back, y left-back, z up, in house units.

export const C30 = Math.cos(Math.PI / 6);
export const S30 = 0.5;
export const BRASS = '#D8A657', TERRA = '#D9825B', SAGE = '#8FAF94', PLUM = '#A58BFA';

export type Theme = 'night' | 'day';
export const THEMES = {
  night: { bg: '#1B1925', mu: '#A9A1B4', wall: '#3A3348', wall2: '#332D40', floor: '#6B4A3A', rug: '#B5654A', rug2: '#E2A36F', wood: '#8A6047', sky: '#2B3866', skyb: '#5E6FB0', paper: '#EFE6D6' },
  day: { bg: '#F5EFE6', mu: '#7A7180', wall: '#EBDFD0', wall2: '#E2D4C2', floor: '#C79A72', rug: '#D9825B', rug2: '#F2C38E', wood: '#A87652', sky: '#BFD8F2', skyb: '#EAF3FB', paper: '#FFFDF8' },
} as const;
export type Palette = (typeof THEMES)[Theme];

type P3 = [number, number, number];
const f1 = (n: number) => n.toFixed(1);
const hex2 = (n: number) => n.toString(16).padStart(2, '0');

/** Darken (f < 1) or lighten towards white (f > 1), like the generator's shade(). */
export function shade(hex: string, f: number): string {
  const h = hex.replace('#', '');
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (f < 1) [r, g, b] = [r, g, b].map((c) => Math.trunc(c * f));
  else [r, g, b] = [r, g, b].map((c) => Math.trunc(c + (255 - c) * (f - 1)));
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

export class Iso {
  out: string[] = [];
  constructor(public k: number, public ox: number, public oy: number) {}
  /** Optional floor transform (a moved or turned piece); floorAt() ignores it. */
  tf?: (x: number, y: number) => [number, number];
  p(x: number, y: number, z: number): [number, number] {
    if (this.tf) [x, y] = this.tf(x, y);
    return [this.ox + (x - y) * C30 * this.k, this.oy + (x + y) * S30 * this.k - z * this.k];
  }
  /** Inverse of p() on the floor (z = 0): screen point -> house units. */
  floorAt(sx: number, sy: number): [number, number] {
    const a = (sx - this.ox) / (C30 * this.k), b = (sy - this.oy) / (S30 * this.k);
    return [(a + b) / 2, (b - a) / 2];
  }
  poly(pts: P3[], fill: string, stroke = 'rgba(0,0,0,.18)', extra = ''): void {
    const d = pts.map((q) => this.p(...q).map(f1).join(',')).join(' ');
    this.out.push(`<polygon points="${d}" fill="${fill}" stroke="${stroke}" stroke-width=".6" stroke-linejoin="round" ${extra}/>`);
  }
  line(a: P3, b: P3, col: string, w = 0.8, extra = ''): void {
    const [x1, y1] = this.p(...a), [x2, y2] = this.p(...b);
    this.out.push(`<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`);
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, c: string, top?: string): void {
    this.poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], shade(c, 0.78));
    this.poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], shade(c, 0.9));
    this.poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], top ?? shade(c, 1.08));
  }
  raw(t: string): void { this.out.push(t); }
  ell(x: number, y: number, z: number, rx: number, ry: number, fill: string, extra = ''): void {
    const [cx, cy] = this.p(x, y, z);
    this.out.push(`<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx * this.k)}" ry="${f1(ry * this.k)}" fill="${fill}" ${extra}/>`);
  }
}

export function booksX(I: Iso, x0: number, y0: number, y1: number, z0: number, depth = 10, seed = 0): void {
  const bk: [string, number][] = [['#5B8CFF', 4], ['#E87979', 3], [BRASS, 5], [SAGE, 3], [PLUM, 4], [TERRA, 3], ['#F29ACB', 4]];
  let y = y0;
  for (let i = 0; ; i++) {
    const [c, bw] = bk[(i + seed) % 7];
    const bh = 8 + ((i * 3 + seed) % 4);
    if (y + bw > y1) break;
    I.box(x0, y, z0, depth, bw, bh, c);
    I.line([x0 + depth, y + bw / 2, z0 + 2], [x0 + depth, y + bw / 2, z0 + bh - 3], shade(c, 1.4), 0.5);
    y += bw + 0.4;
  }
}

/** Open bookcase whose front faces +x. */
export function shelfX(I: Iso, x: number, y: number, z: number, d: number, h: number, wood: string, rows: number, seed = 0): void {
  I.box(x, y, z, 12, d, h, wood);
  const oh = (h - (3 * (rows + 1)) / 2) / rows;
  for (let r = 0; r < rows; r++) {
    const zz = z + 2 + r * (oh + 1.5);
    I.poly([[x + 12, y + 2, zz], [x + 12, y + d - 2, zz], [x + 12, y + d - 2, zz + oh], [x + 12, y + 2, zz + oh]], shade(wood, 0.45), 'none');
    booksX(I, x + 1.5, y + 2.5, y + d - 2.5, zz, 10, seed + r);
  }
}

/** Window on a back wall. plane 'y' = wall y=0 (u is x), plane 'x' = wall x=0 (u is y). */
export function windowOn(I: Iso, T: Palette, night: boolean, plane: 'x' | 'y', u0: number, u1: number, z0: number, z1: number): void {
  const P = (u: number, z: number): P3 => (plane === 'y' ? [u, 0, z] : [0, u, z]);
  const fr = shade(T.wood, 1.2);
  I.poly([P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], fr);
  I.poly([P(u0 + 2, z0 + 2), P(u1 - 2, z0 + 2), P(u1 - 2, z1 - 2), P(u0 + 2, z1 - 2)], T.sky, 'none');
  I.poly([P(u0 + 2, z0 + 2), P(u1 - 2, z0 + 2), P(u1 - 2, z0 + 12), P(u0 + 2, z0 + 12)], T.skyb, 'none', 'opacity=".55"');
  const um = (u0 + u1) / 2, zm = (z0 + z1) / 2;
  if (night) {
    I.ell(...P(u1 - 7, z1 - 7), 1.8, 1.8, '#F7E7B8');
    for (const [du, dz] of [[4, -5], [9, -11], [-6, -8]]) I.ell(...P(um + du, zm + dz + 6), 0.45, 0.45, '#F7E7B8', 'opacity=".8"');
  } else {
    I.ell(...P(u0 + 7, z1 - 8), 3.4, 1.4, '#fff', 'opacity=".9"');
    I.ell(...P(u0 + 10, z1 - 7), 2.6, 1.2, '#fff', 'opacity=".9"');
  }
  I.line(P(um, z0 + 2), P(um, z1 - 2), fr, 1.3);
  I.line(P(u0 + 2, zm), P(u1 - 2, zm), fr, 1.3);
  if (plane === 'y') I.box(u0 - 1, 0, z0 - 2, u1 - u0 + 2, 3, 2, shade(T.wood, 1.1));
  else I.box(0, u0 - 1, z0 - 2, 3, u1 - u0 + 2, 2, shade(T.wood, 1.1));
}

/** Dashed outline box: the "next object" spot or furniture of a locked room. */
export function ghost(I: Iso, T: Palette, x: number, y: number, z: number, w: number, d: number, h: number): void {
  const st = 'stroke-dasharray="3 2.5" stroke-width="1"';
  I.poly([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], 'rgba(255,255,255,.05)', T.mu, st);
  I.poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], 'rgba(255,255,255,.04)', T.mu, st);
  I.poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], 'rgba(255,255,255,.04)', T.mu, st);
  I.poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], 'rgba(255,255,255,.06)', T.mu, st);
}

export function plant(I: Iso, x: number, y: number, z = 0, s = 1): void {
  I.box(x, y, z, 9 * s, 9 * s, 11 * s, TERRA);
  I.box(x, y, z + 11 * s, 9 * s, 9 * s, 1.4, shade(TERRA, 1.15));
  for (const [dx, dz, r] of [[0, 18, 5], [-3.5, 23, 4.2], [3.5, 25, 4.6], [0, 29, 3.8], [-2, 15, 4.2]])
    I.ell(x + 4.5 * s + dx * s, y + 4.5 * s, z + dz * s, r * s, r * s * 0.75, shade(SAGE, 0.8 + (dz % 7) / 20), 'stroke="rgba(0,0,0,.12)" stroke-width=".6"');
}

export function lampshade(I: Iso, x: number, y: number, z: number, col = TERRA, s = 1): void {
  const [lx, ly] = I.p(x, y, z);
  const k = I.k * s;
  I.raw(`<path d="M${f1(lx - 6 * k)} ${f1(ly + 6 * k)} L${f1(lx - 3 * k)} ${f1(ly - 2 * k)} L${f1(lx + 3 * k)} ${f1(ly - 2 * k)} L${f1(lx + 6 * k)} ${f1(ly + 6 * k)} Z" fill="${col}" stroke="rgba(0,0,0,.2)" stroke-width=".6"/>`
    + `<ellipse cx="${f1(lx)}" cy="${f1(ly + 6 * k)}" rx="${f1(6 * k)}" ry="${f1(1.6 * k)}" fill="#FFE2A8"/>`);
}
