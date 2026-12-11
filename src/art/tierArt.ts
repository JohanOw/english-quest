// Poor and luxury drawings of each piece (the mid quality is the original drawing in houseRender).
// Each drawing stays inside the piece's box, so layout, collisions and Pip's seats are unchanged.
import { BRASS, SAGE, TERRA, PLUM, booksX, lampshade, shade, shelfX, type Iso } from './iso';
import type { Ctx } from './houseRender';

const GOLD = '#E0B24F', MARBLE = '#EDEAF0', CHROME = '#C9CDD2', DARK = '#2E2A33', PAPER = '#F2EBDD';

/** Flat quad on the plane x = x (the face turned to the right). */
const fx = (I: Iso, x: number, y0: number, y1: number, z0: number, z1: number, col: string, st = 'none', ex = '') =>
  I.poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], col, st, ex);
/** Flat quad on the plane y = y (the face turned to the left-front). */
const fy = (I: Iso, y: number, x0: number, x1: number, z0: number, z1: number, col: string, st = 'none', ex = '') =>
  I.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], col, st, ex);
/** Flat quad lying on a floor or table top at height z. */
const fz = (I: Iso, x0: number, y0: number, x1: number, y1: number, z: number, col: string, st = 'none', ex = '') =>
  I.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, st, ex);
/** Circle lying on the floor (radius r in house units). */
const disc = (I: Iso, x: number, y: number, z: number, r: number, fill: string, ex = '') => I.ell(x, y, z, r * 1.2247, r * 0.7071, fill, ex);

// ---- rugs
function rugPoor(I: Iso, x: number, y: number, w: number, d: number, col: string): void {
  fz(I, x + 4, y + 4, x + w - 4, y + d - 4, 0.2, col);
  I.line([x + 4, y + d / 2, 0.3], [x + w - 4, y + d / 2, 0.3], shade(col, 0.8), 1.2);
  for (const yy of [y + d / 2 - 3, y + d / 2 + 3]) { I.line([x + 4, yy, 0.3], [x + 7, yy, 0.3], shade(col, 1.25), 0.8); I.line([x + w - 7, yy, 0.3], [x + w - 4, yy, 0.3], shade(col, 1.25), 0.8); }
}
function rugLux(I: Iso, x: number, y: number, w: number, d: number, base: string, trim: string, accent: string): void {
  for (let yy = y + 2; yy < y + d - 1; yy += 3) { I.line([x, yy, 0.3], [x + 2.4, yy, 0.3], trim, 0.9); I.line([x + w - 2.4, yy, 0.3], [x + w, yy, 0.3], trim, 0.9); }
  fz(I, x + 2, y, x + w - 2, y + d, 0.2, base);
  fz(I, x + 4.5, y + 2.5, x + w - 4.5, y + d - 2.5, 0.3, 'none', trim, 'stroke-width="1.3"');
  fz(I, x + 7, y + 5, x + w - 7, y + d - 5, 0.3, 'none', accent, 'stroke-dasharray="2 2"');
  const cx = x + w / 2, cy = y + d / 2, r = Math.min(w, d) * 0.19;
  disc(I, cx, cy, 0.3, r, shade(base, 0.85), `stroke="${trim}" stroke-width="1"`);
  disc(I, cx, cy, 0.35, r * 0.6, accent, 'opacity=".9"');
  disc(I, cx, cy, 0.4, r * 0.25, trim);
}

// ---- plants (drawn inside the box, centred on it)
function plantTier(I: Iso, ox: number, oy: number, w: number, h: number, lux: boolean): void {
  const s = h / 24, cx = ox + w / 2, cy = oy + w / 2;
  if (!lux) {
    const pw = w - 3;
    I.box(ox + 1.5, oy + 1.5, 0, pw, pw, 6 * s, '#8C8F94');
    I.box(ox + 1.5, oy + 1.5, 6 * s, pw, pw, 0.9, shade('#8C8F94', 1.15));
    for (const [dx, dz, r, c] of [[0, 14, 2.6, '#9A9A5A'], [-2.6, 11.5, 2.2, '#B59A4E'], [2.8, 12.5, 2.2, '#7D8F5E']] as [number, number, number, string][]) {
      I.line([cx, cy, 7 * s], [cx + dx * s, cy, (dz - 1) * s], '#6B7A55', 0.8);
      I.ell(cx + dx * s, cy, dz * s, r * s, r * s * 0.6, c, 'stroke="rgba(0,0,0,.12)" stroke-width=".6"');
    }
    return;
  }
  I.box(ox, oy, 0, w, w, 9 * s, '#F2EBDD');
  I.box(ox, oy, 9 * s, w, w, 1.3, GOLD);
  I.line([ox + w, oy + w, 2], [ox + w, oy, 2], shade(GOLD, 0.8), 0.7);
  const greens = ['#3F7F57', '#4F9467', '#5FA277', '#3B6F4E', '#6BAE80'];
  const L: [number, number, number][] = [[0, 22, 5], [-4.4, 19, 4.4], [4.6, 19.5, 4.4], [-2.2, 15.5, 4.2], [2.6, 15, 4], [-5, 13.5, 3.3], [5.4, 13.5, 3.3], [0.2, 25, 3]];
  L.forEach(([dx, dz, r], i) => I.ell(cx + dx * s * 0.9, cy, dz * s, r * s, r * s * 0.72, greens[i % greens.length], 'stroke="rgba(0,0,0,.14)" stroke-width=".6"'));
  I.ell(cx, cy, 25.5 * s, 1.1 * s, 1.1 * s, '#F29ACB');
}

type Draw = (c: Ctx) => void;
export const TIER_ART: Record<string, { poor?: Draw; lux?: Draw }> = {
  // ================= rugs
  livingrug: {
    poor: ({ I, night }) => rugPoor(I, 22, 30, 58, 50, night ? '#8A8178' : '#B3AA9D'),
    lux: ({ I, night }) => rugLux(I, 22, 30, 58, 50, night ? '#7A2A3E' : '#8E2F45', GOLD, PAPER),
  },
  rug: {
    poor: ({ I, night }) => rugPoor(I, 52, 120, 36, 50, night ? '#7F8A7F' : '#9FAE9F'),
    lux: ({ I, night }) => rugLux(I, 52, 120, 36, 50, night ? '#CFC6B0' : '#EFE6D0', '#5F8A6D', GOLD),
  },
  gamingrug: {
    poor: ({ I, night }) => {
      const col = night ? '#524868' : '#6A5B85';
      fz(I, 224, 34, 278, 78, 0.2, col);
      for (let i = 0; i < 4; i++) fz(I, 224 + i * 13.5, 34, 224 + i * 13.5 + 6.7, 78, 0.25, shade(col, 0.85), 'none');
      fz(I, 224, 34, 231, 41, 0.3, shade(col, 1.3), 'none');
    },
    lux: ({ I, night }) => rugLux(I, 220, 30, 62, 52, night ? '#3E2468' : '#4B2C7A', '#F29ACB', '#5B8CFF'),
  },
  // ================= wall pieces
  frames: {
    poor: ({ I }) => {
      fx(I, 0, 19, 29, 37, 49, '#F5F0E6', 'rgba(0,0,0,.25)');
      fx(I, 0, 21, 27, 41, 46, '#E2A36F', 'none');
      fx(I, 0, 18.5, 21.5, 47.2, 49.5, '#E6D9A0', 'none'); fx(I, 0, 26.5, 29.5, 47.2, 49.5, '#E6D9A0', 'none');
      fx(I, 0, 38, 45, 40, 48, '#F5F0E6', 'rgba(0,0,0,.25)');
      fx(I, 0, 39.5, 43.5, 42, 46, SAGE, 'none');
      fx(I, 0, 37.5, 40, 46.7, 48.5, '#E6D9A0', 'none');
    },
    lux: ({ I }) => {
      I.box(0, 16, 34, 1, 17, 19, GOLD);
      fx(I, 1.05, 17.5, 31.5, 35.5, 51.5, PAPER, 'none');
      fx(I, 1.06, 19, 30, 37.5, 49.5, '#8EB6E8', 'none');
      I.poly([[1.07, 19, 37.5], [1.07, 30, 37.5], [1.07, 30, 42], [1.07, 25, 44.5], [1.07, 19, 41]], '#5F8A6D', 'none');
      I.ell(1.07, 26, 47, 1.9, 1.9, '#F7E7B8');
      I.box(0, 36, 38, 1, 10, 12, GOLD);
      fx(I, 1.05, 37.3, 44.7, 39.3, 48.7, PAPER, 'none');
      fx(I, 1.06, 38.5, 43.5, 40.5, 47.5, PLUM, 'none');
      I.ell(1.07, 41, 44, 2.1, 2.1, GOLD);
      fx(I, 1.05, 39, 43, 36.4, 37.6, BRASS, 'none');
    },
  },
  // ================= living room
  shelf: {
    poor: ({ I }) => {
      const c = '#C79B63';
      const crate = (y: number, z: number, item?: string) => {
        I.box(0, y, z, 12, 14, 10, c);
        fx(I, 12, y + 1.5, y + 12.5, z + 1.5, z + 8.5, shade(c, 0.4));
        if (item) I.box(2, y + 2.5, z + 1.5, 9, 9, 5, item);
        I.line([12, y + 1, z + 5], [12, y + 13, z + 5], shade(c, 0.7), 0.6);
      };
      crate(54, 0, '#5B8CFF'); crate(70, 0); crate(54, 10); crate(70, 10, '#E87979'); crate(62, 20, SAGE);
      I.box(2, 66, 30, 5, 5, 4, TERRA);
    },
    lux: ({ I, wood }) => {
      const dk = shade(wood, 0.62);
      shelfX(I, 0, 54, 0, 30, 47, dk, 3, 2);
      fx(I, 12.05, 55, 83, 1.5, 45.5, 'rgba(255,255,255,.10)', 'none');
      I.line([12.1, 56, 12], [12.1, 62, 40], 'rgba(255,255,255,.4)', 0.8);
      I.line([12.1, 54.3, 0], [12.1, 54.3, 47], GOLD, 1); I.line([12.1, 83.7, 0], [12.1, 83.7, 47], GOLD, 1);
      I.box(0, 54, 47, 12, 30, 2.5, shade(dk, 1.15));
      I.line([12, 54, 49.4], [12, 84, 49.4], GOLD, 1);
      I.box(5, 67.5, 49.5, 3, 3, 1.2, GOLD); I.ell(6.5, 69, 52.2, 2.8, 2.8, '#5B8CFF', 'stroke="rgba(0,0,0,.2)" stroke-width=".6"');
    },
  },
  sofa: {
    poor: ({ I, night }) => {
      const s = night ? '#7E7C86' : '#9B9AA3';
      I.box(55, 1, 0, 34, 4, 17, shade(s, 0.9)); I.box(55, 5, 0, 34, 12, 10, s);
      I.box(55, 1, 0, 3, 16, 13, shade(s, 0.95)); I.box(86, 1, 0, 3, 16, 13, shade(s, 0.95));
      I.line([72, 5, 10], [72, 17, 10], shade(s, 0.7), 0.6);
      fz(I, 62, 8, 68, 14, 10.05, shade(s, 1.25));
      I.box(75, 6, 10, 9, 3, 5, '#CFC8B8');
    },
    lux: ({ I, night }) => {
      const s = night ? '#8E2F52' : '#A33A5E';
      for (const [lx, ly] of [[55, 2], [87, 2], [55, 15], [87, 15]]) I.box(lx, ly, 0, 1.8, 1.8, 1.8, GOLD);
      I.box(54, 1, 1.8, 36, 5, 23, shade(s, 0.9));
      I.box(54, 6, 1.8, 36, 12, 8.7, s);
      I.box(54, 1, 1.8, 5, 17, 14, shade(s, 0.95)); I.box(85, 1, 1.8, 5, 17, 14, shade(s, 0.95));
      for (const xx of [66, 78]) I.line([xx, 6, 10.5], [xx, 18, 10.5], shade(s, 0.7), 0.6);
      I.line([54, 6, 24.8], [90, 6, 24.8], GOLD, 1);
      for (const zz of [14.5, 20]) for (let xx = 62; xx < 84; xx += 5.5) I.ell(xx, 6.05, zz, 0.7, 0.7, GOLD);
      I.box(60, 5, 10.5, 9, 3, 8, GOLD); I.box(75, 5, 10.5, 9, 3, 8, PAPER);
      for (let yy = 3; yy < 17; yy += 3.5) I.ell(90.05, yy, 8, 0.7, 0.7, GOLD);
    },
  },
  lamp: {
    poor: ({ I, glows }) => {
      I.ell(95, 6, 0.5, 3, 1.4, DARK);
      I.line([95, 6, 0], [95, 6, 34], '#6B6575', 1);
      I.line([95, 6, 34], [96.2, 6, 37], '#6B6575', 1);
      I.box(95.4, 5.4, 36, 1.6, 1.6, 2.4, DARK);
      I.ell(96.2, 6, 40.5, 1.9, 1.9, '#FFE9A8', 'stroke="rgba(0,0,0,.15)" stroke-width=".5"');
      glows.push([96, 6, 40, 0.8]);
    },
    lux: ({ I, glows }) => {
      I.box(92.2, 3.2, 0, 5.6, 5.6, 3, MARBLE);
      I.line([95, 6, 3], [95, 6, 42], GOLD, 1.9);
      for (const zz of [14, 26]) I.ell(95, 6, zz, 1.5, 1.2, shade(GOLD, 0.8));
      lampshade(I, 95, 6, 47, '#F6E4BC', 1.25);
      glows.push([95, 6, 44, 1.3]);
    },
  },
  coffeetable: {
    poor: ({ I }) => {
      const c = '#C79B63';
      I.box(41, 45, 0, 24, 15, 8, c);
      fy(I, 60, 41, 65, 2.4, 3.2, shade(c, 0.7)); fy(I, 60, 41, 65, 5.2, 6, shade(c, 0.7));
      fy(I, 60.05, 47, 57, 3.3, 5.2, shade(c, 0.4));
      I.box(55, 49, 8, 3, 3, 3.2, '#E6E1D8'); I.box(45, 50, 8, 8, 6, 0.6, '#E6E1D8');
    },
    lux: ({ I }) => {
      for (const [lx, ly] of [[41, 45], [63, 45], [41, 59], [63, 59]]) I.box(lx, ly, 0, 1.6, 1.6, 9, GOLD);
      I.box(41, 45, 3, 24, 15, 0.8, '#9CC3D9');
      I.box(40, 44, 9, 26, 17, 2.5, MARBLE);
      I.line([40, 61, 9.2], [66, 61, 9.2], GOLD, 0.9);
      I.box(55, 48, 11.5, 5, 5, 2.4, GOLD);
      I.box(44, 50, 11.5, 9, 6, 1.2, '#2F3E5C'); I.box(44.6, 50.6, 12.7, 8, 5, 1.2, '#8E2F45');
      I.box(60.5, 54, 11.5, 2.4, 2.4, 3.4, '#5B8CFF');
      I.line([61.7, 55.2, 14.9], [61.7, 55.2, 16.6], '#3F7F57', 0.8); I.ell(61.7, 55.2, 16.8, 1.4, 1.4, '#F29ACB');
    },
  },
  armchair: {
    poor: ({ I }) => {
      const p = '#E8E1D0';
      for (const [lx, ly] of [[71, 58], [85, 58], [71, 71], [85, 71]]) I.box(lx, ly, 0, 1.4, 1.4, 8, '#8E9399');
      I.box(70, 57, 8, 18, 16, 1.4, p);
      I.box(72, 56, 9.4, 14, 1.8, 10, p);
      for (const xx of [76, 79, 82]) I.line([xx, 57.9, 12], [xx, 57.9, 18], shade(p, 0.6), 0.7);
    },
    lux: ({ I, night }) => {
      const a = night ? '#2F6F78' : '#3A8E96';
      for (const [lx, ly] of [[71, 57], [85, 57], [71, 71], [85, 71]]) I.box(lx, ly, 0, 1.6, 1.6, 2, GOLD);
      I.box(70, 56, 2, 18, 5, 22, shade(a, 0.9));
      I.box(70, 61, 2, 18, 13, 7.5, a);
      I.box(70, 56, 2, 4, 18, 13, shade(a, 0.95)); I.box(84, 56, 2, 4, 18, 13, shade(a, 0.95));
      I.line([70, 61, 24], [88, 61, 24], GOLD, 1);
      I.box(75, 61.5, 9.5, 10, 3, 7, GOLD);
      for (let yy = 59; yy < 73; yy += 4) I.ell(88, yy, 7, 0.8, 0.8, GOLD);
    },
  },
  plant: {
    poor: ({ I }) => plantTier(I, 81, 71, 10, 24, false),
    lux: ({ I }) => plantTier(I, 81, 71, 10, 24, true),
  },
  // ================= kitchen
  units: {
    poor: ({ I, night, wood }) => {
      const cab = night ? '#9A8F7A' : '#D9CCB0';
      I.box(102, 0, 0, 62, 15, 19, cab);
      for (const xx of [117, 133, 149]) I.line([xx, 15, 1], [xx, 15, 18], shade(cab, 0.7), 0.6);
      I.box(101, 0, 19, 64, 16, 1.5, shade(cab, 0.85));
      fz(I, 108, 3, 124, 12, 20.6, '#B9C3C7');
      I.line([116, 1.5, 20.5], [116, 1.5, 26], '#9AA3A8', 1.2);
      I.box(146, 5, 20.5, 12, 9, 4, '#8E9399');
      I.ell(149.5, 8, 24.7, 2, 1.1, DARK); I.ell(154.5, 11, 24.7, 2, 1.1, DARK);
      I.box(160, 8, 20.5, 3, 3, 6, '#C7A33A');
      I.box(104, 0, 38, 34, 6, 1.4, wood);
      I.line([108, 6, 38], [108, 6, 33], '#8E9399', 1); I.line([134, 6, 38], [134, 6, 33], '#8E9399', 1);
      I.box(108, 1, 39.4, 3, 3, 3.5, '#E6E1D8'); I.box(116, 1, 39.4, 8, 5, 2.6, PAPER); I.box(128, 1, 39.4, 3, 3, 3.5, '#E87979');
    },
    lux: ({ I, night }) => {
      const cab = night ? '#2C3A5A' : '#34476E';
      I.box(103, 0, 41, 38, 9, 19, cab);
      for (const xx of [116, 129]) I.line([xx, 9, 42], [xx, 9, 59], shade(cab, 0.7), 0.6);
      for (const xx of [113.5, 118.5, 126.5, 131.5]) I.line([xx, 9, 44], [xx, 9, 50], BRASS, 1);
      I.box(102, 0, 0, 62, 15, 21, cab);
      for (const xx of [117, 133, 149]) I.line([xx, 15, 2], [xx, 15, 19], shade(cab, 0.7), 0.6);
      for (const xx of [117, 133, 149]) { I.line([xx - 3, 15, 14], [xx - 1, 15, 14], BRASS, 1.1); I.line([xx + 1, 15, 14], [xx + 3, 15, 14], BRASS, 1.1); }
      I.box(101, 0, 21, 64, 16, 3, MARBLE);
      fz(I, 108, 3, 126, 12, 24.1, '#B9C3C7');
      I.line([117, 1.5, 24], [117, 1.5, 31], BRASS, 1.5); I.line([117, 1.5, 31], [117, 5, 31], BRASS, 1.5);
      fz(I, 140, 2, 160, 14, 24.1, '#1C1A22');
      for (const [ex, ey] of [[145, 5.5], [155, 5.5], [145, 10.5], [155, 10.5]]) I.ell(ex, ey, 24.3, 2.6, 1.4, 'none', `stroke="${BRASS}" stroke-width=".9"`);
      I.box(141, 0, 44, 22, 12, 4, CHROME); I.box(147, 0, 48, 10, 8, 12, shade(CHROME, 0.9));
      I.box(151, 7, 24.2, 7, 6, 4, CHROME); I.box(163, 7, 24, 1.2, 1.2, 4, GOLD);
    },
  },
  fridge: {
    poor: ({ I, night }) => {
      const fr = night ? '#A7A19F' : '#D8D3CB';
      I.box(177, 1, 0, 18, 15, 32, fr);
      I.line([177, 16, 21], [195, 16, 21], shade(fr, 0.75), 0.6);
      I.line([192, 16, 24], [192, 16, 30], '#8E86A0', 1.2); I.line([192, 16, 8], [192, 16, 16], '#8E86A0', 1.2);
      I.box(177, 2, 32, 17, 12, 10, '#6F6A73');
      fy(I, 14.05, 179, 188, 34, 40, DARK);
      fy(I, 14.05, 190, 193, 34, 40, '#8E86A0');
    },
    lux: ({ I, night }) => {
      const fr = night ? '#9AA6AD' : '#B9C3C9';
      I.box(176, 0, 0, 20, 17, 58, fr);
      I.line([186, 17, 1], [186, 17, 57], shade(fr, 0.6), 0.8);
      I.line([176, 17, 40], [196, 17, 40], shade(fr, 0.7), 0.6);
      I.line([184, 17, 20], [184, 17, 36], CHROME, 1.6); I.line([188, 17, 20], [188, 17, 36], CHROME, 1.6);
      fy(I, 17.05, 178, 183, 44, 54, DARK); fy(I, 17.06, 179, 182, 46, 52, '#5B8CFF');
      I.ell(190, 17.05, 52, 0.8, 0.8, '#7FD39A');
      I.line([196, 5, 3], [196, 5, 55], shade(fr, 0.55), 0.6);
    },
  },
  dining: {
    poor: ({ I }) => {
      for (const [lx, ly] of [[128, 49], [150, 49], [128, 68], [150, 68]]) I.box(lx, ly, 0, 1.3, 1.3, 17, '#9AA0A8');
      I.line([128.6, 69, 8], [151, 69, 8], '#9AA0A8', 1);
      I.box(126, 47, 17, 28, 24, 1.5, '#D9D2C4');
      I.box(138, 56, 18.5, 2, 2, 2.6, '#E87979');
      I.ell(144, 62, 18.7, 3, 1.6, '#F5F0E6');
    },
    lux: ({ I }) => {
      const dk = '#4F2F23';
      I.box(129, 48, 0, 3, 22, 16, dk); I.box(149, 48, 0, 3, 22, 16, dk);
      I.box(129, 48, 0, 3, 22, 1, GOLD); I.box(149, 48, 0, 3, 22, 1, GOLD);
      I.box(126, 47, 16, 28, 24, 1, GOLD);
      I.box(126, 47, 17, 28, 24, 2.5, MARBLE);
      fz(I, 128, 55, 152, 63, 19.6, '#8E2F45');
      I.box(140, 52, 19.6, 1.2, 1.2, 6, GOLD); I.box(146, 52, 19.6, 1.2, 1.2, 6, GOLD);
      I.ell(140.6, 52.6, 26.4, 0.8, 1.2, '#FFE2A8'); I.ell(146.6, 52.6, 26.4, 0.8, 1.2, '#FFE2A8');
      I.box(142, 63, 19.6, 3, 3, 4, '#5B8CFF'); I.ell(143.5, 64.5, 24.5, 2, 1.4, '#F29ACB');
      I.ell(135, 65, 19.8, 3.5, 1.9, PAPER); I.ell(149, 65, 19.8, 3.5, 1.9, PAPER);
    },
  },
  stools: {
    poor: ({ I }) => {
      ([['#8EB6E0', 117], ['#E8A6A0', 157]] as [string, number][]).forEach(([c, sx]) => {
        I.box(+sx + 0.5, 56.5, 0, 6, 6, 10.5, c);
        fy(I, 62.5, +sx + 1.5, +sx + 5.5, 3, 5, shade(c, 0.6));
        I.line([+sx + 0.5, 56.5, 10.5], [+sx + 6.5, 62.5, 10.5], shade(c, 1.3), 0.6);
      });
    },
    lux: ({ I }) => {
      for (const sx of [117, 157]) {
        for (const [dx, dy] of [[0.6, 56.6], [5.4, 56.6], [0.6, 61.4], [5.4, 61.4]]) I.box(sx + dx, dy, 0, 1, 1, 9.5, GOLD);
        I.line([sx + 1, 57, 4], [sx + 6, 62, 4], BRASS, 0.9);
        I.box(sx, 56, 9, 7, 7, 3.5, '#2F3E5C');
        I.box(sx, 56, 12.5, 7, 1.6, 3, '#2F3E5C');
        I.line([sx, 57.6, 15.5], [sx + 7, 57.6, 15.5], GOLD, 0.9);
        I.line([sx, 63, 12.5], [sx + 7, 63, 12.5], GOLD, 0.8);
      }
    },
  },
  pendant: {
    poor: ({ I, glows }) => {
      I.line([140, 59, 72], [140, 59, 46], '#6B6575', 0.8);
      I.box(139, 58, 43.5, 2, 2, 3, DARK);
      I.ell(140, 59, 41.5, 1.9, 1.9, '#FFE9A8', 'stroke="rgba(0,0,0,.15)" stroke-width=".5"');
      glows.push([140, 59, 40, 0.9]);
    },
    lux: ({ I, glows }) => {
      I.line([140, 59, 72], [140, 59, 56], BRASS, 1.2);
      I.box(138.5, 57.5, 52, 3, 3, 4, GOLD);
      const pts: [number, number][] = [[136, 59], [144, 59], [140, 55], [140, 63]];
      I.ell(140, 59, 46, 4.9, 2.8, 'none', `stroke="${GOLD}" stroke-width="1.4"`);
      for (const [px, py] of pts) {
        I.line([140, 59, 52], [px, py, 46], GOLD, 1);
        I.box(px - 0.5, py - 0.5, 46, 1, 1, 3, PAPER);
        I.ell(px, py, 50.2, 1, 1.5, '#FFE2A8');
        I.line([px, py, 46], [px, py, 41.5], '#BFD8F2', 0.7); I.ell(px, py, 41, 0.9, 1.1, '#DCEBFA');
      }
      glows.push([140, 59, 46, 1.3]);
    },
  },
  // ================= gaming room
  led: {
    poor: ({ I, glows }) => {
      I.line([202, 0, 58], [238, 0, 58], '#F7F2E6', 1.2, 'opacity=".75"');
      I.line([238, 0, 58], [238, 0, 53], '#6B6575', 0.8);
      glows.push([220, 0, 58, 0.35, '#F7F2E6']);
    },
    lux: ({ I, glows }) => {
      I.box(202, 0, 56, 96, 1, 1.1, shade(CHROME, 0.9));
      const cols = ['#F29ACB', PLUM, '#5B8CFF', '#4FD1D9', '#7FD39A', '#F2C38E'];
      cols.forEach((c, i) => { I.line([202 + i * 16, 1.1, 58.2], [218 + i * 16, 1.1, 58.2], c, 2.6, 'opacity=".95"'); glows.push([210 + i * 16, 0, 58, 0.5, c]); });
    },
  },
  poster: {
    poor: ({ I }) => {
      fy(I, 0, 276, 286, 32, 46, '#F5F0E6', 'rgba(0,0,0,.25)');
      fy(I, 0, 277.5, 284.5, 38, 44.5, '#5B8CFF', 'none');
      I.ell(281, 0, 41.3, 1.6, 1.6, '#F7E7B8');
      fy(I, 0, 275, 278.5, 44.2, 46.4, '#E6D9A0', 'none'); fy(I, 0, 283.5, 287, 44.2, 46.4, '#E6D9A0', 'none');
    },
    lux: ({ I }) => {
      I.box(270, 0, 28, 22, 1, 25, GOLD);
      fy(I, 1.05, 271.5, 290.5, 29.5, 51.5, '#2E2A33');
      fy(I, 1.06, 272.5, 289.5, 30.5, 50.5, '#2B3866');
      fy(I, 1.07, 272.5, 289.5, 30.5, 40, '#5B8CFF');
      fy(I, 1.08, 272.5, 289.5, 30.5, 35, '#F29ACB');
      I.ell(282, 1.09, 38, 3.2, 3.2, '#F7E7B8');
      I.poly([[272.5, 1.1, 30.5], [278, 1.1, 41], [283, 1.1, 34], [288, 1.1, 43], [289.5, 1.1, 40], [289.5, 1.1, 30.5]], '#4A3F78', 'none');
      I.line([271.5, 1.1, 51.5], [290.5, 1.1, 51.5], shade(GOLD, 1.3), 0.7);
    },
  },
  desk: {
    poor: ({ I, glows }) => {
      for (const [lx, ly] of [[212, 3], [259, 3], [212, 19.5], [259, 19.5]]) I.box(lx, ly, 0, 1.3, 1.3, 21, '#8E9399');
      I.box(210, 1, 21, 52, 21, 1.8, '#B79B77');
      I.box(231, 2, 23, 12, 3, 9, '#BDB5A3');
      I.box(226, 5, 22.8, 20, 8, 14, '#D3CCBA');
      fy(I, 13.05, 228, 244, 25, 34.5, '#2F4A3C');
      for (const [zz, ww] of [[32, 10], [30, 7], [28, 12]]) I.line([229.5, 13.06, zz], [229.5 + ww, 13.06, zz], '#7FD39A', 0.7);
      I.ell(245, 13.06, 26, 0.7, 0.7, '#E87979');
      I.box(224, 14.5, 22.8, 18, 5, 1.5, '#CFC8B8');
      I.line([225, 18.2, 24.4], [241, 18.2, 24.4], shade('#CFC8B8', 0.7), 0.6);
      I.box(252, 12, 22.8, 3, 3, 3.5, '#E87979');
      glows.push([236, 12, 30, 0.5, '#7FD39A']);
    },
    lux: ({ I, night, glows }) => {
      const dk = night ? '#4A3626' : '#6B4A33';
      I.box(212, 2, 0, 3, 19, 22, shade(dk, 0.8)); I.box(257, 2, 0, 3, 19, 22, shade(dk, 0.8));
      I.box(210, 1, 22, 52, 21, 2.5, dk);
      I.line([210, 22, 24.5], [262, 22, 24.5], GOLD, 1);
      fz(I, 218, 9, 250, 19.5, 24.6, '#22202B');
      I.box(232, 3.5, 24.5, 6, 3, 3, DARK);
      I.box(214, 3, 27.5, 40, 3, 20, '#15131B');
      fy(I, 6.05, 215.5, 252.5, 29, 46, night ? '#3B5BCC' : '#6E8FE8');
      fy(I, 6.06, 215.5, 252.5, 29, 35, '#3E8E6A');
      I.poly([[215.5, 6.07, 35], [226, 6.07, 40], [236, 6.07, 35]], '#2F6E58', 'none');
      I.ell(246, 6.08, 41, 2, 2, '#F7E7B8');
      I.box(210.5, 3, 24.5, 3, 4, 8, DARK); I.box(257, 3, 24.5, 3, 4, 8, DARK);
      I.box(224, 11, 24.6, 22, 6, 1, DARK);
      I.line([225, 17.1, 25.7], [245, 17.1, 25.7], '#F29ACB', 1.3);
      I.box(250, 12, 24.6, 3, 4.5, 1.2, DARK);
      I.box(255.5, 15, 24.5, 3, 3, 3.5, GOLD);
      glows.push([236, 8, 38, 1, '#8FA8FF'], [235, 17, 26, 0.6, '#F29ACB']);
    },
  },
  pc: {
    poor: ({ I }) => {
      I.box(265, 3, 0, 9, 15, 20, '#CFC8B8');
      fy(I, 18.05, 267, 272, 14, 15.2, '#7A7468'); fy(I, 18.05, 267, 272, 11, 12, '#7A7468');
      fy(I, 18.05, 267, 270, 3, 5, '#E87979');
      I.line([273, 18.05, 2], [273, 18.05, 8], '#9A9488', 1.4);
    },
    lux: ({ I, glows }) => {
      I.box(264, 2, 0, 11, 17, 28, '#15131B');
      fx(I, 275.05, 3.5, 17.5, 2, 26, '#232038', 'none');
      fx(I, 275.06, 5, 16, 14, 17, '#2B2733', 'none');
      fx(I, 275.07, 5, 9, 4, 12, '#F29ACB', 'none', 'opacity=".9"'); fx(I, 275.07, 10, 14, 4, 12, '#5B8CFF', 'none', 'opacity=".9"');
      fx(I, 275.07, 5, 8.5, 19, 23, PLUM, 'none'); fx(I, 275.07, 10, 13.5, 19, 23, '#4FD1D9', 'none');
      I.line([266, 19, 3], [266, 19, 26], '#5B8CFF', 1.3); I.line([270, 19, 3], [270, 19, 26], '#F29ACB', 1.3); I.line([273, 19, 3], [273, 19, 26], '#7FD39A', 1.3);
      glows.push([270, 19, 14, 0.6, '#F29ACB']);
    },
  },
  gchair: {
    poor: ({ I }) => {
      const c = '#6E6A75';
      for (const [lx, ly] of [[223, 27], [235, 27], [223, 38.5], [235, 38.5]]) I.box(lx, ly, 0, 1.5, 1.5, 9, '#8E9399');
      I.box(222, 26, 9, 17, 15, 3, c);
      I.box(223, 40, 9, 15, 2.2, 14, c);
      fz(I, 227, 30, 232, 35, 12.05, '#8E9399');
    },
    lux: ({ I }) => {
      const red = '#C0344B', blk = '#1C1A22';
      I.box(229.5, 32.5, 0, 2.5, 2.5, 9, CHROME);
      for (const [px, py] of [[224, 28], [237, 28], [224, 40], [237, 40]]) { I.line([230.7, 33.7, 1.2], [px, py, 1.2], CHROME, 1.5); I.ell(px, py, 0.8, 1.1, 0.8, DARK); }
      I.box(222, 26, 9, 17, 15, 3, blk);
      I.box(222, 26, 12, 3, 15, 1.8, red); I.box(236, 26, 12, 3, 15, 1.8, red);
      I.box(223, 40, 9, 15, 3, 25, blk);
      fy(I, 43.05, 225.5, 227.5, 14, 31, red); fy(I, 43.05, 233.5, 235.5, 14, 31, red);
      I.box(226, 40.5, 28, 9, 2.6, 6, red);
      I.line([223, 43.1, 12], [238, 43.1, 12], CHROME, 0.8);
    },
  },
  beanbag: {
    poor: ({ I, night }) => {
      const bb = night ? '#838992' : '#9AA0A8';
      I.ell(274, 64, 3, 12, 7.5, shade(bb, 0.85), 'stroke="rgba(0,0,0,.15)" stroke-width=".6"');
      I.ell(274, 63, 7.5, 9.5, 5.8, bb, 'stroke="rgba(0,0,0,.12)" stroke-width=".5"');
      I.ell(270, 63, 8.4, 2.4, 1.5, '#E8C25A');
      I.line([275, 62, 8], [281, 66, 8], shade(bb, 0.6), 0.6);
    },
    lux: ({ I, night }) => {
      const bb = night ? '#7C4F9B' : '#8E5CB8';
      I.ell(274, 64, 4, 13.5, 8.5, shade(bb, 0.85), 'stroke="rgba(0,0,0,.15)" stroke-width=".6"');
      I.ell(274, 64, 4.3, 13.9, 8.8, 'none', `stroke="${GOLD}" stroke-width=".9"`);
      I.ell(274, 63, 8, 11, 6.5, bb, 'stroke="rgba(0,0,0,.12)" stroke-width=".5"');
      I.ell(270, 62, 10.5, 4.5, 2.4, shade(bb, 1.3), 'opacity=".8"');
      I.ell(274, 63, 8.1, 11, 6.5, 'none', `stroke="${GOLD}" stroke-width=".9"`);
      for (const [tx, ty] of [[271, 62], [276, 63.5], [278, 61]]) I.ell(tx, ty, 11, 1, 0.7, GOLD);
    },
  },
  gplant: {
    poor: ({ I }) => plantTier(I, 283, 71, 10, 22, false),
    lux: ({ I }) => plantTier(I, 283, 71, 10, 22, true),
  },
  // ================= bedroom
  bedlamp: {
    poor: ({ I, glows }) => {
      const c = '#C79B63';
      I.box(1, 123, 0, 10, 9, 10, c);
      fy(I, 132, 1, 11, 3.3, 4.1, shade(c, 0.7)); fy(I, 132, 1, 11, 6.4, 7.2, shade(c, 0.7));
      fy(I, 132.05, 4, 8, 4.5, 6.2, shade(c, 0.4));
      I.line([5, 127, 10], [5, 127, 17], '#6B6575', 0.9);
      I.ell(5, 127, 19, 1.8, 1.8, '#FFE9A8', 'stroke="rgba(0,0,0,.15)" stroke-width=".5"');
      glows.push([5, 127, 18, 0.7]);
    },
    lux: ({ I, wood, glows }) => {
      const dk = shade(wood, 0.7);
      for (const [lx, ly] of [[0.6, 122.6], [10, 122.6], [0.6, 131.2], [10, 131.2]]) I.box(lx, ly, 0, 1.2, 1.2, 2, GOLD);
      I.box(0.5, 122.5, 2, 11, 10, 12.5, dk);
      I.line([0.5, 132.5, 8.5], [11.5, 132.5, 8.5], shade(dk, 0.7), 0.6);
      I.ell(6, 132.55, 5.5, 0.9, 0.9, GOLD); I.ell(6, 132.55, 11.5, 0.9, 0.9, GOLD);
      I.box(0, 122, 14.5, 12, 11, 1.3, MARBLE);
      I.box(4, 125, 15.8, 4, 4, 2, GOLD);
      I.line([6, 127, 17.8], [6, 127, 21], GOLD, 1.4);
      lampshade(I, 6, 127, 25, '#F2C38E', 0.85);
      glows.push([6, 127, 22, 1]);
    },
  },
  bed: {
    poor: ({ I }) => {
      const frame = '#8E9399';
      for (const [lx, ly] of [[2, 140], [46, 140], [2, 168], [46, 168]]) I.box(lx, ly, 0, 1.4, 1.4, 6, frame);
      I.line([3, 141, 3], [47, 169, 3], frame, 0.9);
      I.box(1, 139, 6, 48, 32, 2.5, '#8A8F6B');
      I.box(3, 142, 8.5, 9, 12, 2, '#D9D2C4');
      I.box(22, 139.5, 8.5, 26, 31, 2.2, '#5E7A6A');
      I.line([22, 155, 10.7], [48, 155, 10.7], shade('#5E7A6A', 0.7), 0.6);
    },
    lux: ({ I, wood }) => {
      const dk = shade(wood, 0.62), vel = '#2F3E5C', gold = GOLD;
      for (const [lx, ly] of [[5, 139], [47, 139], [5, 169.4], [47, 169.4]]) I.box(lx, ly, 0, 2, 2, 2, gold);
      I.box(4, 138, 2, 46, 34, 6, dk);
      I.line([4, 172, 6], [50, 172, 6], gold, 0.9);
      I.box(0, 138, 0, 4, 34, 28, vel);
      for (let yy = 144; yy < 170; yy += 6) for (const zz of [10, 18, 25]) I.ell(4.05, yy, zz, 0.8, 0.8, gold);
      I.box(48, 138, 0, 2, 34, 10, dk);
      I.box(4, 139, 8, 44, 32, 5, '#F1ECE4');
      I.box(6, 140.5, 13, 10, 12, 3.2, '#FFFDF8'); I.box(6, 156.5, 13, 10, 12, 3.2, '#FFFDF8');
      I.box(8, 143, 16.2, 6, 7, 2, gold); I.box(8, 159, 16.2, 6, 7, 2, '#F6E4BC');
      I.box(20, 138, 8, 28, 34, 7.5, '#8E2F45', shade('#8E2F45', 1.12));
      I.line([20, 155, 15.5], [48, 155, 15.5], shade('#8E2F45', 0.75), 0.6);
      I.box(40, 138, 8, 8, 34, 7.7, gold);
      I.line([40, 155, 15.7], [48, 155, 15.7], shade(gold, 0.75), 0.6);
    },
  },
  dresser: {
    poor: ({ I }) => {
      const c = '#A8C5DA';
      I.box(65, 95, 0, 26, 10, 22, c);
      const tones = ['#E8A6B8', '#F2D58E', '#9FD3B8'];
      [0, 1, 2].forEach((i) => { fy(I, 105.05, 66, 90, 1 + i * 7, 6.5 + i * 7, tones[i], 'rgba(0,0,0,.2)'); I.ell(78, 105.1, 3.8 + i * 7, 0.8, 0.8, '#6B6575'); });
      I.box(69, 97, 22, 8, 6, 5, '#C79B63');
    },
    lux: ({ I, wood }) => {
      const dk = shade(wood, 0.72);
      I.box(64, 94, 0, 28, 12, 22, dk);
      for (const zz of [7.3, 14.6]) I.line([64, 106, zz], [92, 106, zz], shade(dk, 0.6), 0.6);
      I.line([78, 106, 14.6], [78, 106, 22], shade(dk, 0.6), 0.6);
      for (const [x0, zz] of [[69, 3.6], [83, 3.6], [69, 11], [83, 11], [69, 18.3], [83, 18.3]]) I.line([x0, 106, zz], [x0 + 4, 106, zz], BRASS, 1.3);
      I.box(64, 94, 22, 28, 12, 1.4, MARBLE);
      I.box(68, 95, 23.4, 20, 1.8, 12, GOLD);
      fy(I, 96.85, 69.5, 86.5, 24.9, 34.5, '#CFE3F2');
      I.line([73, 96.9, 27], [77, 96.9, 32], '#fff', 0.9, 'opacity=".7"');
      I.box(71, 99, 23.4, 6, 4, 1, GOLD);
      I.box(86, 99, 23.4, 3, 3, 5, '#2F3E5C');
    },
  },
  // ================= study
  bookshelf: {
    poor: ({ I }) => {
      const blk = '#9C9A96', pine = '#D4B68A';
      for (const [zz] of [[0], [10.8]]) {
        for (const y of [125, 141, 157]) { I.box(102, y, zz, 10, 6, 9, blk); fx(I, 112.05, y + 1, y + 5, zz + 2, zz + 7, '#6E6C68'); }
        I.box(101.5, 124, zz + 9, 12, 40, 1.8, pine);
        booksX(I, 102.5, 131.5, 140.5, zz + 10.8, 10, zz ? 2 : 4);
        booksX(I, 102.5, 147.5, 156.5, zz + 10.8, 10, zz ? 5 : 1);
      }
    },
    lux: ({ I, wood }) => {
      const dk = shade(wood, 0.6);
      shelfX(I, 101.5, 124, 0, 40, 42, dk, 3, 5);
      I.box(101.5, 124, 42, 12, 40, 2, shade(dk, 1.15));
      I.line([113.5, 124, 43.9], [113.5, 164, 43.9], GOLD, 1);
      I.line([113.5, 125, 1], [113.5, 125, 42], GOLD, 0.9); I.line([113.5, 163, 1], [113.5, 163, 42], GOLD, 0.9);
      I.line([113.5, 150, 0], [113.5, 153, 40], BRASS, 1.1); I.line([113.5, 156, 0], [113.5, 159, 40], BRASS, 1.1);
      for (const zz of [8, 18, 28]) I.line([113.5, 150 + zz * 0.075, zz], [113.5, 156 + zz * 0.075, zz], BRASS, 0.9);
      I.box(105.5, 138.5, 44, 3, 3, 1.2, GOLD); I.ell(107, 140, 47, 3, 3, '#5B8CFF', 'stroke="rgba(0,0,0,.2)" stroke-width=".6"');
    },
  },
  sdesk: {
    poor: ({ I }) => {
      const pine = '#D4B68A';
      for (const xx of [126, 160]) for (const ya of [95, 109]) I.line([xx, ya, 26.5], [xx + (xx < 140 ? -2.5 : 2.5), ya, 0], '#8E7A5E', 2);
      I.line([123, 95, 10], [165, 95, 10], '#8E7A5E', 1.4); I.line([123, 109, 10], [165, 109, 10], '#8E7A5E', 1.4);
      I.box(122, 93, 26.5, 44, 18, 1.8, pine);
      for (const yy of [99, 105]) I.line([122, yy, 28.3], [166, yy, 28.3], shade(pine, 0.75), 0.6);
      I.box(146, 96, 28.3, 9, 7, 1, '#EDE6F6');
    },
    lux: ({ I, wood }) => {
      const dk = shade(wood, 0.65);
      I.box(123, 94, 0, 12, 16, 26, dk); I.box(153, 94, 0, 12, 16, 26, dk);
      I.box(135, 108, 4, 18, 2, 22, shade(dk, 0.8));
      I.box(122, 93, 26, 44, 18, 2.5, dk, shade(dk, 1.15));
      for (const zz of [8.7, 17.3]) { I.line([123, 110, zz], [135, 110, zz], shade(dk, 0.6), 0.6); I.line([153, 110, zz], [165, 110, zz], shade(dk, 0.6), 0.6); }
      for (const zz of [4.3, 13, 21.6]) { I.line([127, 110, zz], [131, 110, zz], BRASS, 1.3); I.line([157, 110, zz], [161, 110, zz], BRASS, 1.3); }
      fz(I, 138, 95, 164, 109, 28.55, '#2F5D45', GOLD);
      I.box(146, 97, 28.6, 10, 7, 0.8, PAPER);
      I.line([158, 100, 29.4], [162, 105, 29.4], GOLD, 1.1);
      I.box(158, 96, 28.6, 5, 4, 1.8, GOLD);
    },
  },
  desklamp: {
    poor: ({ I, glows }) => {
      I.box(128, 96, 28.5, 4, 4, 1.4, '#8E9399');
      I.line([130, 98, 30], [132, 100, 37], '#8E9399', 1.1);
      I.box(132.2, 100.2, 36.5, 1.6, 1.6, 2, DARK);
      I.ell(133, 101, 40.5, 1.8, 1.8, '#FFE9A8', 'stroke="rgba(0,0,0,.15)" stroke-width=".5"');
      glows.push([133, 101, 40, 0.7]);
    },
    lux: ({ I, glows }) => {
      I.box(128, 96, 28.5, 6, 6, 1.6, BRASS); I.box(129, 97, 30.1, 4, 4, 1, shade(BRASS, 1.1));
      I.line([131, 99, 31], [133, 101, 40], GOLD, 2);
      lampshade(I, 135, 103, 43, '#2F7D5B', 0.95);
      I.ell(131, 99, 33, 1.1, 1.1, BRASS);
      glows.push([135, 103, 38, 1]);
    },
  },
  schair: {
    poor: ({ I }) => {
      const p = '#CFC8B8';
      for (const [cx, cy] of [[138, 116], [148, 116], [138, 125], [148, 125]]) I.box(cx, cy, 0, 1.3, 1.3, 15.5, '#8E9399');
      I.line([138.6, 116.6, 6], [148.6, 116.6, 6], '#8E9399', 0.9);
      I.box(137, 115, 15.5, 13, 12, 2, p);
      I.box(137, 126, 17.5, 13, 1.8, 9, p);
      for (const xx of [141, 144, 147]) I.line([xx, 127.85, 19.5], [xx, 127.85, 25], shade(p, 0.6), 0.7);
    },
    lux: ({ I }) => {
      const lea = '#4A2F26';
      I.box(142, 120, 3, 2.5, 2.5, 11, CHROME);
      for (const [px, py] of [[138, 116], [148, 116], [138, 126], [148, 126]]) { I.line([143.2, 121.2, 3], [px, py, 2.4], CHROME, 1.5); I.ell(px, py, 1.4, 1.1, 0.8, DARK); }
      I.box(137, 115, 14, 13, 12, 3.5, lea);
      I.box(137, 117, 17.5, 1.8, 8, 1.8, CHROME); I.box(148.2, 117, 17.5, 1.8, 8, 1.8, CHROME);
      I.box(138, 126, 17.5, 11, 2.6, 16, lea);
      I.box(139.5, 126.1, 33.5, 8, 2.4, 4, shade(lea, 1.15));
      I.line([143.5, 128.65, 19], [143.5, 128.65, 32], shade(lea, 0.6), 0.6);
      I.line([138, 128.65, 26], [149, 128.65, 26], shade(lea, 0.6), 0.6);
      I.ell(143.5, 128.7, 26, 0.8, 0.8, GOLD);
    },
  },
  splant: {
    poor: ({ I }) => plantTier(I, 176, 154, 12, 28, false),
    lux: ({ I }) => plantTier(I, 176, 154, 12, 28, true),
  },
  // ================= garage
  workbench: {
    poor: ({ I }) => {
      const pine = '#D4B68A';
      for (const [lx, ly] of [[203, 151], [203, 175], [214, 151], [214, 175]]) I.box(lx, ly, 0, 1.6, 1.6, 20, '#8E7A5E');
      I.box(202, 150, 7, 15, 28, 1.5, '#B59A72');
      I.box(204, 160, 8.5, 6, 6, 6, '#8EB6E0');
      I.box(202, 150, 20, 15, 28, 2, pine);
      I.line([205, 156, 22.5], [211, 162, 22.5], '#8E6A44', 1.3);
      I.box(210.5, 161, 22, 2.5, 2.5, 2.5, '#555');
      I.box(206, 168, 22, 4, 4, 4, '#C9B64A');
    },
    lux: ({ I }) => {
      const red = '#B03A3A';
      I.box(202, 150, 0, 15, 28, 20, red);
      for (const zz of [5, 10, 15]) { I.line([217, 151, zz], [217, 177, zz], shade(red, 0.6), 0.6); I.line([217, 156, zz - 2.5], [217, 172, zz - 2.5], CHROME, 1.3); }
      I.box(202, 150, 20, 15, 28, 2.5, '#C79B63');
      I.box(202, 150, 22.5, 1.5, 28, 8, '#8E9399');
      for (let yy = 153; yy < 176; yy += 4) I.ell(203.6, yy, 28.5, 0.5, 0.5, '#3A3646');
      I.line([203.6, 154, 27], [203.6, 158, 30], '#3A3646', 1); I.line([203.6, 164, 26], [203.6, 170, 26], '#E87979', 1.3);
      I.box(204, 153, 22.5, 4, 5, 4, '#555');
      I.box(205, 168, 22.5, 5, 5, 3.4, BRASS); I.box(211, 170, 22.5, 3, 3, 4, '#5B8CFF');
    },
  },
  toolbox: {
    poor: ({ I }) => {
      I.box(203.5, 95.5, 0, 11, 13, 6, '#8E959C');
      fz(I, 205, 97, 213, 108, 6.05, '#4A4F55');
      I.line([204, 96, 6], [214, 100, 11], '#E87979', 1.2);
      I.line([205, 100, 6], [206, 106, 9], '#C9B64A', 1);
    },
    lux: ({ I }) => {
      const red = '#B8302F';
      for (const [wx, wy] of [[204.5, 96.5], [213.5, 96.5], [204.5, 108], [213.5, 108]]) I.ell(wx, wy, 1, 1.1, 1.1, DARK);
      I.box(203, 95, 2, 12, 14, 8.5, red);
      I.box(203, 95, 10.5, 12, 14, 1.6, shade(red, 0.82));
      for (const zz of [4.8, 7.6]) { I.line([215, 95.5, zz], [215, 108.5, zz], shade(red, 0.6), 0.6); I.line([203.5, 109, zz], [214.5, 109, zz], shade(red, 0.6), 0.6); }
      I.line([215, 99, 6.2], [215, 105, 6.2], CHROME, 1.2); I.line([215, 99, 9], [215, 105, 9], CHROME, 1.2);
      I.line([207, 109, 6.2], [211, 109, 6.2], CHROME, 1.2);
      fy(I, 109.05, 205, 209, 9, 10, GOLD);
    },
  },
  car: {
    poor: ({ I, night }) => {
      const body = night ? '#9A5733' : '#B0613A', glass = night ? '#2B3866' : '#BFD8F2', rust = '#6E3B22';
      I.box(231, 108, 4, 36, 52, 7, body);
      I.box(235, 121, 11, 28, 24, 7, shade(body, 1.05));
      fx(I, 263.05, 123, 143, 12.2, 16.8, glass); I.line([263.1, 128, 12.2], [263.1, 134, 16.8], '#fff', 0.6, 'opacity=".7"');
      fy(I, 145.05, 237, 261, 12.2, 16.8, glass);
      fx(I, 267.05, 112, 119, 5, 9.5, rust); fx(I, 267.05, 140, 149, 7, 10.5, rust);
      fx(I, 267.05, 124, 136, 5, 10.5, '#8FA3B3');
      fy(I, 160.05, 233, 238, 6, 9, '#E8564E'); fy(I, 160.05, 258, 263, 6, 9, '#7A2E2A');
      I.box(231, 160, 3.5, 36, 2, 2.4, '#6B6B70');
      fy(I, 162.05, 242, 252, 4, 6.5, PAPER);
      for (const [wy, ry] of [[116, 4.2], [150, 3.5]] as [number, number][]) { I.ell(267.2, wy, 4, 4.2, ry, '#26232D'); I.ell(267.4, wy, 4, 1.7, 1.7, '#8E9399'); }
      I.ell(238, 165, 4.5, 3, 1.8, 'rgba(120,120,125,.55)'); I.ell(240, 165, 7, 2.2, 1.4, 'rgba(120,120,125,.4)');
    },
    lux: ({ I, night }) => {
      const paint = night ? '#8E2B44' : '#7B1E34', glass = night ? '#101828' : '#223049';
      I.box(228, 104, 3, 44, 62, 9, paint);
      I.box(230, 104, 12, 40, 18, 1.5, shade(paint, 1.06));
      I.box(232, 124, 12, 36, 28, 8.5, shade(paint, 1.04));
      I.box(231, 152, 12, 38, 12, 2, paint);
      I.box(231, 161, 14, 38, 4, 1.5, '#1C1A22');
      I.line([234, 162, 12], [234, 162, 14], CHROME, 1); I.line([266, 162, 12], [266, 162, 14], CHROME, 1);
      fz(I, 247, 104, 253, 124, 13.55, GOLD);
      fx(I, 270.05, 126, 150, 13.5, 19.5, glass); I.line([270.1, 138, 13.5], [270.1, 138, 19.5], shade(paint, 1.04), 1.4);
      fy(I, 152.05, 234, 266, 14.5, 19.5, glass);
      I.line([270.1, 106, 8], [270.1, 164, 8], GOLD, 1.3);
      fy(I, 166.05, 230, 240, 7, 10.5, '#E8564E'); fy(I, 166.05, 260, 270, 7, 10.5, '#E8564E');
      fy(I, 166.05, 240, 260, 8.4, 9.5, '#C0392B');
      fy(I, 166.05, 244, 256, 3.5, 7, PAPER, GOLD);
      for (const ex of [235, 265]) { I.ell(ex, 166.2, 4.2, 1.8, 1.8, CHROME); I.ell(ex, 166.3, 4.2, 1, 1, DARK); }
      for (const wy of [114, 156]) { I.ell(272.2, wy, 4.5, 5.4, 5.4, '#26232D'); I.ell(272.4, wy, 4.5, 3.7, 3.7, CHROME); I.ell(272.6, wy, 4.5, 1.3, 1.3, GOLD); }
    },
  },
  bike: {
    poor: ({ I, k, flip }) => {
      const [bx, by] = I.p(286, 128, 0);
      I.raw(`<g transform="translate(${bx.toFixed(1)},${by.toFixed(1)}) scale(${(flip ? -k : k).toFixed(2)},${k.toFixed(2)})" fill="none" stroke="#2E2A33" stroke-width="1.6" stroke-linecap="round">`
        + '<circle cx="-9" cy="-7" r="6" stroke-width="1.8"/><ellipse cx="9" cy="-6.2" rx="6" ry="5.2" stroke-width="1.8"/>'
        + '<path d="M-9 -7 L-3 -16 L6 -16 L9 -6 M-3 -16 L0 -7 L-9 -7 M6 -16 l1 -4 m-3 0 h5 M-3 -16 l-1 -3 h-3" stroke="#8A5A3C"/>'
        + '<circle cx="-2" cy="-12" r="1" fill="#B0613A" stroke="none"/><circle cx="3" cy="-15.5" r="0.9" fill="#B0613A" stroke="none"/><circle cx="8" cy="-8" r="0.9" fill="#B0613A" stroke="none"/></g>');
    },
    lux: ({ I, k, flip }) => {
      const [bx, by] = I.p(286, 128, 0);
      const wheel = (cx: number) => `<circle cx="${cx}" cy="-8" r="7" stroke="#26232D" stroke-width="2.2"/><circle cx="${cx}" cy="-8" r="5.6" stroke="${CHROME}" stroke-width=".8"/>`
        + `<path d="M${cx - 5.6} -8 H${cx + 5.6} M${cx} -13.6 V-2.4 M${cx - 4} -12 L${cx + 4} -4 M${cx - 4} -4 L${cx + 4} -12" stroke="${CHROME}" stroke-width=".5"/>`;
      I.raw(`<g transform="translate(${bx.toFixed(1)},${by.toFixed(1)}) scale(${(flip ? -k : k).toFixed(2)},${k.toFixed(2)})" fill="none" stroke="#2E2A33" stroke-width="1.6" stroke-linecap="round">`
        + wheel(-9) + wheel(9)
        + `<path d="M-9 -8 L-3 -18 L7 -18 L9 -8 M-3 -18 L1 -8 L-9 -8 M7 -18 L1 -8" stroke="${GOLD}" stroke-width="2.2"/>`
        + `<circle cx="1" cy="-8" r="2.2" stroke="${CHROME}" stroke-width="1"/><path d="M1 -8 l2 3 h2" stroke="#2E2A33" stroke-width="1.2"/>`
        + '<path d="M7 -18 L8 -21.5 q3.5 0 3.5 3" stroke-width="1.6"/><path d="M-3 -18 l-.5 -2.6 h-4.5" stroke-width="2.4"/></g>');
    },
  },
  striplight: {
    poor: ({ I, glows }) => {
      I.line([236, 135, 62], [264, 135, 62], '#F4EBC2', 1.3);
      I.line([236, 135, 62], [236, 135, 64], '#6B6575', 0.8); I.line([264, 135, 62], [264, 135, 64], '#6B6575', 0.8);
      glows.push([250, 135, 40, 0.45, '#F4EBC2']);
    },
    lux: ({ I, glows }) => {
      I.box(230, 134, 61, 40, 2, 2.5, GOLD);
      fy(I, 136.05, 232, 268, 61.3, 62.7, '#FFF6D8');
      I.line([231, 136.1, 63.2], [269, 136.1, 63.2], shade(GOLD, 1.3), 0.7);
      glows.push([240, 135, 40, 0.8, '#FFF1CC'], [260, 135, 40, 0.8, '#FFF1CC']);
    },
  },
};

