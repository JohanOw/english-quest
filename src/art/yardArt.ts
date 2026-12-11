// The yard in front of the house (Johan, 11/12/2026): a garden (level 14) and a pool (level 16), each with its own
// furniture in three qualities (basic, mid, luxury). Own art, no images. Coordinates are house units.
import { BRASS, PLUM, SAGE, TERRA, shade, type Iso, type Palette } from './iso';
import type { Ctx } from './houseRender';
import type { Box } from '../core/layout';

/** Where the yard starts (in front of the house's low front wall) and how deep it is. */
export const YARD_Y = 186, YARD_D = 76;
/** The pool water: furniture cannot stand on it. */
export const POOL_BASIN: [number, number, number, number] = [192, 198, 76, 44];

type Draw = (c: Ctx) => void;
export interface YardPiece { box: Box; mid: Draw; poor: Draw; lux: Draw }

const GOLD = '#E6C27A', CHROME = '#C9CED6', WHITE = '#F4F1EA';
const flowers = (I: Iso, x0: number, y0: number, x1: number, y1: number, z: number, cols: string[], step = 6) => {
  let n = 0;
  for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) {
    I.ell(x, y, z + 2, 1.6, 1.2, shade('#5E8A5A', 1.05));
    I.ell(x + 0.5, y, z + 4, 1.3, 1.1, cols[n++ % cols.length]);
  }
};
/** Shrub ball: three overlapping ellipses. */
const bush = (I: Iso, x: number, y: number, s: number, col = '#6E9A6A') => {
  for (const [dx, dy, dz, r] of [[0, 0, 2, 6], [-3, 3, 5, 4.6], [3, -2, 6, 4.4]])
    I.ell(x + dx * s, y + dy * s, dz * s, r * s, r * s * 0.8, shade(col, 1 + dz / 40), 'stroke="rgba(0,0,0,.12)" stroke-width=".5"');
};

export const YARD: Record<string, YardPiece> = {
  // ---- garden (0..150, 186..262)
  flowerbed: {
    box: [8, 192, 0, 40, 12, 8],
    poor: ({ I }) => { I.box(8, 192, 0, 40, 12, 2, '#8A6A4E'); flowers(I, 14, 195, 42, 201, 2, ['#E8D36A'], 12); },
    mid: ({ I, wood }) => { I.box(8, 192, 0, 40, 12, 4, shade(wood, 0.9)); I.box(9, 193, 4, 38, 10, 0.5, '#7A5A40'); flowers(I, 12, 195, 44, 201, 4.5, [TERRA, '#F2C9D2', '#E8D36A']); },
    lux: ({ I }) => {
      I.box(8, 192, 0, 40, 12, 6, '#D9D2C6', '#ECE6DC'); I.box(10, 194, 6, 36, 8, 0.5, '#6A4E38');
      flowers(I, 12, 195, 44, 201, 6.5, ['#D94A5B', '#F2C9D2', PLUM, '#F4F1EA'], 4);
      I.box(8, 192, 6, 40, 1, 0.8, BRASS);
    },
  },
  bench: {
    box: [60, 190, 0, 34, 12, 18],
    poor: ({ I }) => { // a log and a plank
      I.ell(65, 196, 3, 4, 3, '#7A5A40'); I.ell(89, 196, 3, 4, 3, '#7A5A40');
      I.box(60, 192, 6, 34, 8, 2, '#A88B6A');
    },
    mid: ({ I, wood }) => {
      for (const x of [61, 90]) I.box(x, 192, 0, 3, 9, 8, shade(wood, 0.8));
      I.box(60, 191, 8, 34, 10, 2, wood);
      I.box(60, 190, 10, 34, 2, 7, shade(wood, 0.92));
    },
    lux: ({ I }) => { // wrought iron, cushions
      const iron = '#3B3A44';
      for (const x of [60, 92]) I.box(x, 191, 0, 2, 11, 14, iron);
      I.box(60, 191, 8, 34, 11, 1.5, iron);
      I.box(62, 192, 9.5, 30, 9, 2.5, SAGE, shade(SAGE, 1.12));
      I.box(60, 190, 9.5, 34, 1.5, 8.5, iron);
      for (let x = 64; x < 92; x += 5) I.line([x, 190, 11], [x, 190, 17], GOLD, 0.7);
      I.box(64, 191.5, 12, 8, 2.5, 5, TERRA); I.box(82, 191.5, 12, 8, 2.5, 5, PLUM);
    },
  },
  birdbath: {
    box: [110, 200, 0, 12, 12, 16],
    poor: ({ I }) => { I.box(113, 203, 0, 6, 6, 3, '#8A8A8A'); I.ell(116, 206, 3.2, 4, 2.4, '#9FC3D6', 'stroke="#6F7F88" stroke-width=".8"'); },
    mid: ({ I }) => {
      I.box(114, 204, 0, 4, 4, 11, '#C9C2B6'); I.ell(116, 206, 11, 6, 3.6, '#BDB5A8'); I.ell(116, 206, 12, 5, 3, '#A9D2E6');
    },
    lux: ({ I }) => { // marble fountain with a gold top
      I.box(111, 201, 0, 10, 10, 2, '#ECE6DC'); I.box(114, 204, 2, 4, 4, 10, '#F4F1EA'); I.ell(116, 206, 12, 6.5, 3.8, '#ECE6DC');
      I.ell(116, 206, 13, 5.5, 3.2, '#8CCBEA'); I.box(115, 205, 13, 2, 2, 3, GOLD); I.ell(116, 206, 16.5, 1.4, 1, GOLD);
    },
  },
  gardenlamp: {
    box: [132, 242, 0, 6, 6, 26],
    poor: ({ I, glows }) => { // a jar candle on a stick
      I.line([135, 245, 0], [135, 245, 14], '#7A5A40', 1.2); I.box(133.5, 243.5, 14, 3, 3, 4, 'rgba(255,240,200,.8)');
      glows.push([135, 245, 16, 0.4]);
    },
    mid: ({ I, glows }) => {
      I.box(134, 244, 0, 2, 2, 20, '#4A4A52'); I.box(132.5, 242.5, 20, 5, 5, 4, '#FFE2A8'); I.box(132, 242, 24, 6, 6, 1.2, '#4A4A52');
      glows.push([135, 245, 22, 0.7]);
    },
    lux: ({ I, glows }) => { // brass lantern post
      I.box(133, 243, 0, 4, 4, 2, BRASS); I.box(134, 244, 2, 2, 2, 18, BRASS);
      I.box(132, 242, 20, 6, 6, 5, '#FFE6B0'); I.box(131.5, 241.5, 25, 7, 7, 1.2, BRASS); I.ell(135, 245, 27, 1.2, 1, GOLD);
      glows.push([135, 245, 22, 1]);
    },
  },
  // ---- pool (150..300, 186..262), water in POOL_BASIN
  lounger: {
    box: [158, 206, 0, 16, 34, 12],
    poor: ({ I }) => { I.box(159, 208, 0, 14, 30, 1, '#4E8FB8'); I.box(159, 208, 1, 14, 6, 2, WHITE); }, // a beach towel
    mid: ({ I }) => {
      for (const y of [208, 236]) I.box(160, y, 0, 12, 2, 5, '#C9CED6');
      I.box(159, 208, 5, 14, 30, 1.5, WHITE);
      I.poly([[159, 208, 6.5], [173, 208, 6.5], [173, 214, 13], [159, 214, 13]], shade(WHITE, 0.95));
    },
    lux: ({ I }) => { // teak with a thick cushion
      const teak = '#9A6B43';
      I.box(158, 207, 0, 16, 32, 4, teak); I.box(159, 214, 4, 14, 24, 3, '#F2E6D2');
      I.poly([[159, 207, 4], [173, 207, 4], [173, 213, 13], [159, 213, 13]], '#F2E6D2');
      I.box(160, 208, 9, 12, 3, 3, TERRA);
    },
  },
  parasol: {
    box: [176, 246, 0, 12, 12, 30],
    poor: ({ I }) => { I.line([182, 252, 0], [182, 252, 20], '#8A8A8A', 1); I.ell(182, 252, 20, 7, 4, '#E8D36A', 'stroke="rgba(0,0,0,.2)" stroke-width=".5"'); },
    mid: ({ I }) => {
      I.box(180, 250, 0, 4, 4, 2, '#8A8A8A'); I.line([182, 252, 2], [182, 252, 25], WHITE, 1.2);
      I.poly([[175, 252, 22], [182, 245, 22], [189, 252, 22], [182, 259, 22]], TERRA);
      I.ell(182, 252, 26, 1.4, 1, TERRA);
    },
    lux: ({ I }) => { // big striped canopy, brass pole
      I.box(179, 249, 0, 6, 6, 2, '#3B3A44'); I.line([182, 252, 2], [182, 252, 29], BRASS, 1.4);
      const z = 25, r = 8;
      I.poly([[182 - r, 252, z], [182, 252 - r, z], [182 + r, 252, z], [182, 252 + r, z]], WHITE);
      I.poly([[182 - r, 252, z], [182, 252 - r, z], [182, 252, z + 4]], '#2F6F8F'); I.poly([[182 + r, 252, z], [182, 252 + r, z], [182, 252, z + 4]], '#2F6F8F');
      I.ell(182, 252, z + 4.5, 1.4, 1, GOLD);
    },
  },
  poolbar: {
    box: [276, 198, 0, 18, 30, 18],
    poor: ({ I }) => { // a cool box
      I.box(279, 206, 0, 12, 14, 8, '#4E8FB8', '#F4F1EA'); I.line([279, 213, 8.5], [291, 213, 8.5], '#3B3A44', 0.8);
    },
    mid: ({ I }) => { // drinks cart
      const m = CHROME;
      for (const y of [200, 224]) I.box(278, y, 0, 2, 2, 14, m);
      I.box(277, 199, 6, 16, 28, 1.2, WHITE); I.box(277, 199, 13, 16, 28, 1.2, WHITE);
      I.box(282, 205, 14.2, 3, 3, 4, '#7FC3A0'); I.box(282, 212, 14.2, 3, 3, 4, TERRA);
    },
    lux: ({ I }) => { // tiki bar with a roof
      const bam = '#C9A36A';
      I.box(278, 200, 0, 14, 26, 11, bam, shade(bam, 1.1));
      for (let y = 203; y < 226; y += 4) I.line([292, y, 0], [292, y, 11], shade(bam, 0.75), 0.6);
      I.box(277, 199, 11, 16, 28, 1.5, '#7A5A40');
      I.box(283, 205, 12.5, 3, 3, 4, '#F2C9D2'); I.box(283, 216, 12.5, 3, 3, 4, '#8CCBEA');
      I.poly([[276, 198, 17], [294, 198, 17], [294, 228, 17], [276, 228, 17]], '#B8944E');
    },
  },
};

export const YARD_SEATS: Record<string, [number, number, number]> = { bench: [77, 196, 11], lounger: [166, 224, 7] };

/** The yard ground: a lawn strip with a path for the garden, paving and the pool water for the pool. */
export function drawYard(I: Iso, T: Palette, night: boolean, open: Set<string>, W: number): void {
  const y0 = YARD_Y, y1 = YARD_Y + YARD_D, mid = W / 2;
  const lawn = night ? '#4A6A4E' : '#B5D39C';
  if (open.has('garden')) {
    I.poly([[0, y0, 0], [mid, y0, 0], [mid, y1, 0], [0, y1, 0]], lawn, 'rgba(0,0,0,.1)');
    I.poly([[52, y1, 0.2], [64, y1, 0.2], [64, 206, 0.2], [52, 206, 0.2]], night ? '#6F6880' : '#E2D8C6', 'none'); // path to the bench
    bush(I, 8, 254, 0.8, night ? '#4F6E53' : '#6E9A6A');
  }
  if (open.has('pool')) {
    const pave = night ? '#5E5A6C' : '#E8E1D4';
    I.poly([[mid, y0, 0], [W, y0, 0], [W, y1, 0], [mid, y1, 0]], pave, 'rgba(0,0,0,.1)');
    for (let x = mid + 10; x < W; x += 10) I.line([x, y0, 0.1], [x, y1, 0.1], shade(pave, 0.9), 0.5);
    const [bx, by, bw, bd] = POOL_BASIN, deep = 6;
    // inner walls (back and left), then the water a little lower, then the white coping
    I.poly([[bx, by, 0.2], [bx + bw, by, 0.2], [bx + bw, by, -deep], [bx, by, -deep]], night ? '#24506A' : '#5EAFD4', 'none');
    I.poly([[bx, by, 0.2], [bx, by + bd, 0.2], [bx, by + bd, -deep], [bx, by, -deep]], night ? '#1F4A60' : '#4FA2C8', 'none');
    I.poly([[bx, by, -2], [bx + bw, by, -2], [bx + bw, by + bd, -2], [bx, by + bd, -2]], night ? '#2D5F78' : '#7CC4E4', 'none');
    for (const [wx, wy] of [[bx + 16, by + 12], [bx + 44, by + 26], [bx + 60, by + 10]]) I.line([wx, wy, -1.9], [wx + 9, wy, -1.9], 'rgba(255,255,255,.6)', 0.8);
    I.poly([[bx, by, 0.2], [bx + bw, by, 0.2], [bx + bw, by + bd, 0.2], [bx, by + bd, 0.2]], 'none', WHITE, 'stroke-width="1.8"');
  }
  void T;
}
