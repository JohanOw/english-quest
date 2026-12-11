// The player's house, drawn live from the save (owned furniture, next goal, locked rooms, Pip).
// Ported from house() and item_svg() in design/boards_v5_generator.py (board HomeV5 / Art). Own art, no images.
import { BRASS, C30, Iso, PLUM, SAGE, TERRA, THEMES, ghost, lampshade, plant, shade, shelfX, windowOn, type Palette, type Theme } from './iso';
import { PIP } from './pip';
import { TIER_ART } from './tierArt';
import { POOL_BASIN, YARD, YARD_D, YARD_SEATS, YARD_Y, drawYard } from './yardArt';
import { ANCHOR, FIXED, RUGS, footprint, isMoved, placeOf, tfOf, type Box, type Layout } from '../core/layout';

export const HOUSE_W = 300, HOUSE_D = 180, WH = 64, LW = 9;
export type RoomId = 'living' | 'kitchen' | 'gaming' | 'bedroom' | 'study' | 'garage' | 'garden' | 'pool';
export { POOL_BASIN };
export const ROOMS: { id: RoomId; name: string; x: number; y: number; w: number; d: number }[] = [
  { id: 'living', name: 'Living room', x: 0, y: 0, w: 100, d: 90 }, { id: 'kitchen', name: 'Kitchen', x: 100, y: 0, w: 100, d: 90 },
  { id: 'gaming', name: 'Gaming room', x: 200, y: 0, w: 100, d: 90 }, { id: 'bedroom', name: 'Bedroom', x: 0, y: 90, w: 100, d: 90 },
  { id: 'study', name: 'Study', x: 100, y: 90, w: 100, d: 90 }, { id: 'garage', name: 'Garage', x: 200, y: 90, w: 100, d: 90 },
  // the yard, in front of the house
  { id: 'garden', name: 'Garden', x: 0, y: YARD_Y, w: 150, d: YARD_D }, { id: 'pool', name: 'Pool', x: 150, y: YARD_Y, w: 150, d: YARD_D },
];
export type PipPose = 'sit' | 'cheer' | 'sleep';

export interface HouseOpts {
  rooms: readonly RoomId[]; // rooms the player has (the others are drawn locked)
  owned: readonly string[]; // catalog item ids
  next?: string; // drawn as a dashed "ghost" in its spot
  pip: PipPose;
  pipOn?: string; // item Pip sits on (by day); default: the bedroom floor
  places?: Layout; // moved, turned or stored pieces
  selected?: string; // piece being arranged: drawn with a dashed outline
  tiers?: Record<string, Tier>; // quality of each owned piece (default 1, the original drawing)
}
export interface HouseDrawing {
  svg: string;
  centers: Record<RoomId, [number, number]>;
  roomAt: (sx: number, sy: number) => RoomId | null;
  pip: [number, number]; // Pip on screen, for the tap
  floorAt: (sx: number, sy: number) => [number, number];
  /** Movable piece under a screen point in this room (front one first, rugs last), or null. */
  pick: (sx: number, sy: number, r: RoomId) => string | null;
}

type P3 = [number, number, number];

/** Pip from pip.ts (inner transform translate(0,4) scale(1.15)), placed at a floor point with scale s. */
function pipAt(I: Iso, at: P3, s: number, pose: PipPose): void {
  const [cx, cy] = I.p(...at);
  I.raw(`<g transform="translate(${cx.toFixed(1)},${(cy - (4 * s) / 1.15).toFixed(1)}) scale(${(s / 1.15).toFixed(3)})">${PIP[pose]}</g>`);
}

function armchair(I: Iso, x: number, y: number, s: number): void {
  const c = '#C98A5B';
  const b = (bx: number, by: number, bz: number, w: number, d: number, h: number, col: string) => I.box(x + bx * s, y + by * s, bz * s, w * s, d * s, h * s, col);
  b(0, 0, 0, 20, 5, 22, shade(c, 0.9)); b(0, 5, 0, 20, 15, 10, c);
  b(0, 0, 0, 4, 20, 15, shade(c, 0.95)); b(5, 5, 10, 10, 3, 8, '#F2C38E'); b(16, 0, 0, 4, 20, 15, shade(c, 0.95));
}

function wallGaps(I: Iso, axis: 'x' | 'y', c0: number, a0: number, a1: number, gaps: [number, number][], col: string, sill: string, thick = 3, topK = 1.18): void {
  const cuts = [a0, ...gaps.flat(), a1];
  for (let i = 0; i < cuts.length; i += 2) {
    const s0 = cuts[i], s1 = cuts[i + 1];
    if (s1 - s0 < 0.5) continue;
    if (axis === 'x') I.box(s0, c0, 0, s1 - s0, thick, LW, col, shade(col, topK));
    else I.box(c0, s0, 0, thick, s1 - s0, LW, col, shade(col, topK));
  }
  for (const [g0, g1] of gaps) {
    if (axis === 'x') I.poly([[g0, c0, 0.35], [g1, c0, 0.35], [g1, c0 + thick, 0.35], [g0, c0 + thick, 0.35]], sill, 'none');
    else I.poly([[c0, g0, 0.35], [c0 + thick, g0, 0.35], [c0 + thick, g1, 0.35], [c0, g1, 0.35]], sill, 'none');
  }
}

const lockedFloor = (I: Iso, T: Palette, night: boolean, x0: number, y0: number, w = 100, d = 90) =>
  I.poly([[x0 + 2, y0 + 2, 0.4], [x0 + w - 2, y0 + 2, 0.4], [x0 + w - 2, y0 + d - 2, 0.4], [x0 + 2, y0 + d - 2, 0.4]], night ? 'rgba(20,18,28,.45)' : 'rgba(255,251,245,.55)', T.mu, 'stroke-dasharray="4 3" stroke-width="1.1"');

interface Ctx { I: Iso; T: Palette; night: boolean; wood: string; k: number; glows: [number, number, number, number, string?][]; flip?: boolean }
export type { Ctx };
/** Quality of a piece: 0 poor, 1 mid (the original drawings), 2 luxury. */
export type Tier = 0 | 1 | 2;
interface Piece { box: Box; draw: (c: Ctx) => void }

/** Every piece of furniture, in drawing order (back to front), with the box used for its ghost and thumbnail. */
const PIECES: Record<string, Piece> = {
  livingrug: { box: [22, 30, 0, 58, 50, 1], draw: ({ I, T }) => {
    I.poly([[22, 30, 0.2], [80, 30, 0.2], [80, 80, 0.2], [22, 80, 0.2]], T.rug);
    I.poly([[25, 33, 0.3], [77, 33, 0.3], [77, 77, 0.3], [25, 77, 0.3]], 'none', T.rug2, 'stroke-dasharray="2 2"');
  } },
  rug: { box: [52, 120, 0, 36, 50, 1], draw: ({ I }) => I.poly([[52, 120, 0.2], [88, 120, 0.2], [88, 170, 0.2], [52, 170, 0.2]], SAGE, 'rgba(0,0,0,.15)', 'opacity=".75"') },
  gamingrug: { box: [220, 30, 0, 62, 52, 1], draw: ({ I }) => I.poly([[220, 30, 0.2], [282, 30, 0.2], [282, 82, 0.2], [220, 82, 0.2]], PLUM, 'rgba(0,0,0,.15)', 'opacity=".55"') },
  frames: { box: [0, 16, 34, 1, 30, 16], draw: ({ I, wood }) => {
    for (const [y0, y1, z0, z1, art] of [[16, 32, 34, 50, '#E2A36F'], [37, 46, 38, 48, SAGE]] as [number, number, number, number, string][]) {
      I.poly([[0, y0, z0], [0, y1, z0], [0, y1, z1], [0, y0, z1]], shade(wood, 0.9));
      I.poly([[0, y0 + 1.5, z0 + 1.5], [0, y1 - 1.5, z0 + 1.5], [0, y1 - 1.5, z1 - 1.5], [0, y0 + 1.5, z1 - 1.5]], art, 'none');
    }
  } },
  // ---- living room (0..100, 0..90)
  shelf: { box: [0, 54, 0, 12, 30, 46], draw: ({ I, wood }) => {
    shelfX(I, 0, 54, 0, 30, 46, shade(wood, 0.95), 3);
    I.box(3, 60, 46, 6, 6, 6, TERRA); I.ell(6, 63, 54, 3.4, 2.4, SAGE);
  } },
  sofa: { box: [54, 1, 0, 36, 17, 21], draw: ({ I, night }) => {
    const sofa = night ? '#7C8FB8' : '#8EA3C9';
    I.box(54, 1, 0, 36, 5, 21, shade(sofa, 0.9)); I.box(54, 6, 0, 36, 12, 10, sofa);
    I.box(54, 1, 0, 4, 17, 15, shade(sofa, 0.95));
    I.box(60, 5, 10, 10, 3, 9, '#E2A36F'); I.box(73, 5, 10, 10, 3, 9, SAGE);
    I.box(86, 1, 0, 4, 17, 15, shade(sofa, 0.95));
  } },
  lamp: { box: [92, 3, 0, 6, 6, 46], draw: ({ I, glows }) => {
    I.line([95, 6, 0], [95, 6, 44], shade(BRASS, 0.7), 1.6); I.ell(95, 6, 0.5, 3, 1.5, shade(BRASS, 0.7));
    lampshade(I, 95, 6, 44, '#F2C38E', 1.0); glows.push([95, 6, 40, 1]);
  } },
  coffeetable: { box: [40, 44, 0, 26, 17, 14], draw: ({ I, T, wood }) => {
    for (const [lx, ly] of [[42, 46], [62, 46], [42, 58], [62, 58]]) I.box(lx, ly, 0, 2, 2, 8, shade(wood, 0.75));
    I.box(40, 44, 8, 26, 17, 2, wood);
    I.box(55, 48, 10, 4, 4, 4.5, TERRA); I.box(45, 49, 10, 8, 6, 1.4, T.paper);
  } },
  armchair: { box: [70, 56, 0, 18, 18, 20], draw: ({ I }) => armchair(I, 70, 56, 0.9) },
  plant: { box: [81, 71, 0, 10, 10, 24], draw: ({ I }) => plant(I, 86, 76) },
  // ---- kitchen (100..200, 0..90)
  units: { box: [101, 0, 0, 64, 16, 57], draw: ({ I, night }) => {
    const cab = night ? '#5E7A6A' : '#8FAF94';
    I.box(104, 0, 42, 34, 9, 15, cab);
    I.line([121, 9, 43], [121, 9, 56], shade(cab, 0.7), 0.6);
    I.box(102, 0, 0, 62, 15, 21, cab);
    for (const xx of [117, 133, 149]) I.line([xx, 15, 2], [xx, 15, 19], shade(cab, 0.7), 0.6);
    I.box(101, 0, 21, 64, 16, 2, night ? '#B9AFA3' : '#E9E1D3');
    I.poly([[110, 3, 23.1], [126, 3, 23.1], [126, 12, 23.1], [110, 12, 23.1]], shade('#B9C3C7', night ? 0.8 : 1));
    I.line([118, 1.5, 23], [118, 1.5, 29], '#9AA3A8', 1.2); I.line([118, 1.5, 29], [118, 5, 29], '#9AA3A8', 1.2);
    I.poly([[140, 2, 23.1], [160, 2, 23.1], [160, 14, 23.1], [140, 14, 23.1]], '#2E2A33');
    I.ell(145, 6, 23.3, 3, 1.6, 'none', 'stroke="#6B6575" stroke-width=".8"'); I.ell(155, 10, 23.3, 3, 1.6, 'none', 'stroke="#6B6575" stroke-width=".8"');
    I.box(151, 6, 23.2, 8, 8, 4, '#C9CDD2'); I.line([159, 10, 26], [164, 10, 26], '#2E2A33', 1.2);
  } },
  fridge: { box: [176, 0, 0, 20, 17, 52], draw: ({ I, night }) => {
    const fr = night ? '#B8B2C2' : '#E9E5DD';
    I.box(176, 0, 0, 20, 17, 52, fr);
    I.line([176, 17, 34], [196, 17, 34], shade(fr, 0.75), 0.6);
    I.line([193, 17, 38], [193, 17, 46], '#8E86A0', 1.2); I.line([193, 17, 24], [193, 17, 30], '#8E86A0', 1.2);
  } },
  dining: { box: [126, 47, 0, 28, 24, 22], draw: ({ I, wood }) => {
    for (const [lx, ly] of [[130, 50], [150, 50], [130, 68], [150, 68]]) I.box(lx, ly, 0, 2, 2, 17, shade(wood, 0.75));
    I.box(126, 47, 17, 28, 24, 2, wood);
    I.ell(140, 58, 19.6, 4.5, 2.4, '#F2EBDD'); I.ell(139, 57, 21, 1.5, 1.2, '#E87979'); I.ell(141.5, 58.5, 21, 1.5, 1.2, BRASS);
  } },
  stools: { box: [117, 56, 0, 47, 7, 13], draw: ({ I, wood }) => {
    for (const sx of [117, 157]) { I.box(sx + 2, 58, 0, 2, 2, 11, shade(wood, 0.7)); I.box(sx, 56, 11, 7, 7, 2, TERRA); }
  } },
  pendant: { box: [136, 55, 36, 8, 8, 36], draw: ({ I, glows }) => {
    I.line([140, 59, WH + 8], [140, 59, 40], '#6B6575', 0.8);
    lampshade(I, 140, 59, 40, BRASS, 1.0); glows.push([140, 59, 34, 1]);
  } },
  // ---- gaming room (200..300, 0..90)
  led: { box: [202, 0, 56, 96, 1, 4], draw: ({ I, glows }) => { I.line([202, 0, 58], [298, 0, 58], '#F29ACB', 1.8, 'opacity=".9"'); glows.push([250, 0, 58, 0.7, '#F29ACB']); } },
  poster: { box: [270, 0, 28, 22, 1, 22], draw: ({ I }) => {
    const [x0, x1, z0, z1, a1, a2] = [270, 292, 28, 50, '#5B8CFF', PLUM] as const;
    I.poly([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], '#2E2A33');
    I.poly([[x0 + 1.5, 0, z0 + 1.5], [x1 - 1.5, 0, z0 + 1.5], [x1 - 1.5, 0, z1 - 1.5], [x0 + 1.5, 0, z1 - 1.5]], a1, 'none');
    I.poly([[x0 + 1.5, 0, z0 + 1.5], [x1 - 1.5, 0, z0 + 1.5], [x1 - 1.5, 0, z0 + 9], [x0 + 1.5, 0, z0 + 9]], a2, 'none');
    I.ell(x0 + 11, 0, z0 + 14, 2.6, 2.6, '#F7E7B8');
  } },
  desk: { box: [210, 1, 0, 52, 21, 46], draw: ({ I, night, glows }) => {
    const dk = night ? '#3A3548' : '#5E5568';
    for (const [lx, ly] of [[212, 3], [258, 3], [212, 19], [258, 19]]) I.box(lx, ly, 0, 2, 2, 22, shade(dk, 0.8));
    I.box(210, 1, 22, 52, 21, 2.5, dk);
    I.box(234, 3, 24.5, 4, 3, 3, '#2E2A33');
    I.box(220, 3, 27.5, 32, 3, 18, '#22202B');
    I.poly([[221.5, 6.05, 29], [250.5, 6.05, 29], [250.5, 6.05, 44], [221.5, 6.05, 44]], night ? '#3B5BCC' : '#6E8FE8', 'none');
    I.poly([[221.5, 6.06, 29], [250.5, 6.06, 29], [250.5, 6.06, 35], [221.5, 6.06, 35]], '#3E8E6A', 'none');
    I.ell(244, 6.07, 40, 1.8, 1.8, '#F7E7B8');
    I.box(225, 10, 24.5, 20, 6, 0.9, '#3A3646'); I.box(249, 11, 24.5, 4, 5, 0.9, '#3A3646');
    glows.push([236, 8, 36, 0.8, '#8FA8FF']);
  } },
  pc: { box: [264, 2, 0, 11, 17, 26], draw: ({ I }) => {
    I.box(264, 2, 0, 11, 17, 26, '#2B2733');
    I.line([266, 19, 4], [266, 19, 22], PLUM, 1.2); I.line([272, 19, 4], [272, 19, 22], '#F29ACB', 1.2);
  } },
  gchair: { box: [222, 26, 0, 17, 17, 29], draw: ({ I }) => {
    const chair = '#E87979';
    I.box(229, 32, 0, 3, 3, 9, '#2E2A33');
    I.box(222, 26, 9, 17, 15, 3, chair);
    I.box(222, 40, 9, 17, 3, 20, shade(chair, 0.9));
    I.box(224, 40.5, 24, 13, 2.6, 3, '#2E2A33');
  } },
  beanbag: { box: [262, 56, 0, 24, 16, 12], draw: ({ I, night }) => {
    const bb = night ? '#C97AA6' : '#F29ACB';
    I.ell(274, 64, 4, 13, 8, shade(bb, 0.85), 'stroke="rgba(0,0,0,.15)" stroke-width=".6"');
    I.ell(274, 63, 8, 10, 6, bb, 'stroke="rgba(0,0,0,.12)" stroke-width=".5"');
    I.ell(271, 62, 10, 4, 2.2, shade(bb, 1.2), 'opacity=".8"');
    I.ell(278, 64, 11, 3, 1.6, '#2E2A33');
  } },
  gplant: { box: [283, 71, 0, 10, 10, 22], draw: ({ I }) => plant(I, 288, 76, 0, 0.9) },
  // ---- bedroom (0..100, 90..180)
  bedlamp: { box: [0, 122, 0, 12, 11, 24], draw: ({ I, wood, glows }) => {
    I.box(0, 122, 0, 12, 11, 14, wood); I.box(3, 125, 14, 4, 4, 1.4, BRASS);
    lampshade(I, 5, 127, 20, '#F2C38E', 0.7); glows.push([5, 127, 18, 0.8]);
  } },
  bed: { box: [0, 138, 0, 50, 34, 24], draw: ({ I, wood }) => {
    I.box(0, 138, 0, 4, 34, 24, shade(wood, 0.85));
    I.box(4, 138, 0, 46, 34, 8, wood);
    I.box(4, 139, 8, 45, 32, 5, '#F1ECE4');
    I.box(6, 141, 13, 11, 13, 3, '#FFFDF8'); I.box(6, 156, 13, 11, 13, 3, '#FFFDF8');
    I.box(20, 138, 8, 30, 34, 7.5, TERRA, shade(TERRA, 1.12));
    I.line([20, 155, 15.5], [50, 155, 15.5], shade(TERRA, 0.8), 0.6);
  } },
  dresser: { box: [64, 94, 0, 28, 12, 31], draw: ({ I, wood }) => {
    I.box(64, 94, 0, 28, 12, 22, shade(wood, 1.05));
    for (const zz of [8, 15]) I.line([64, 106, zz], [92, 106, zz], shade(wood, 0.7), 0.6);
    I.box(70, 97, 22, 8, 6, 9, '#F2EBDD');
  } },
  // ---- study (100..200, 90..180)
  bookshelf: { box: [101.5, 124, 0, 12, 40, 36], draw: ({ I, wood }) => {
    shelfX(I, 101.5, 124, 0, 40, 28, shade(wood, 0.95), 2, 3);
    I.ell(110, 140, 34, 4, 4, '#5B8CFF', 'stroke="rgba(0,0,0,.2)" stroke-width=".6"'); I.box(107, 138, 28, 5, 5, 1.5, BRASS);
  } },
  sdesk: { box: [122, 93, 0, 44, 18, 30], draw: ({ I, T, wood }) => {
    for (const [lx, ly] of [[124, 94], [162, 94], [124, 108], [162, 108]]) I.box(lx, ly, 0, 2, 2, 26, shade(wood, 0.75));
    I.box(122, 93, 26, 44, 18, 2.5, wood);
    I.box(146, 96, 28.5, 11, 8, 1.2, '#EDE6F6'); I.box(146.5, 96.5, 29.7, 10, 7, 1, T.paper);
  } },
  desklamp: { box: [128, 96, 28, 10, 10, 16], draw: ({ I, glows }) => {
    I.box(128, 96, 28.5, 5, 5, 1.4, BRASS);
    I.line([130.5, 98.5, 30], [133, 101, 40], shade(BRASS, 0.8), 1.8);
    lampshade(I, 135, 103, 42, TERRA, 0.8); glows.push([135, 103, 36, 0.9]);
  } },
  schair: { box: [137, 115, 0, 13, 14, 32], draw: ({ I, wood }) => {
    for (const [cx, cy] of [[138, 116], [148, 116], [138, 125], [148, 125]]) I.box(cx, cy, 0, 2, 2, 15, shade(wood, 0.7));
    I.box(137, 115, 15, 13, 12, 2.5, shade(TERRA, 0.9)); I.box(137, 126, 17.5, 13, 2.5, 14, shade(wood, 0.85));
  } },
  splant: { box: [176, 154, 0, 12, 12, 28], draw: ({ I }) => plant(I, 182, 160, 0, 1.2) },
  // ---- garage (200..300, 90..180)
  workbench: { box: [202, 150, 0, 15, 28, 26], draw: ({ I, wood }) => {
    I.box(202, 150, 0, 15, 28, 20, shade(wood, 0.9));
    for (const zz of [7, 13]) I.line([217, 151, zz], [217, 177, zz], shade(wood, 0.65), 0.6);
    I.box(204, 154, 20, 8, 10, 5, '#E87979'); I.line([206, 156, 25], [210, 162, 25], '#2E2A33', 0.9);
    I.box(205, 168, 20, 5, 5, 6, '#5B8CFF'); I.box(211, 169, 20, 4, 4, 4, BRASS);
  } },
  toolbox: { box: [203, 95, 0, 12, 14, 10], draw: ({ I }) => {
    I.box(203, 95, 0, 12, 14, 9, '#B05555');
    I.box(203, 95, 9, 12, 14, 1.2, shade('#B05555', 1.2));
  } },
  car: { box: [228, 104, 0, 46, 62, 24], draw: ({ I, night }) => {
    const car = night ? '#5E7CB8' : '#6F93D6';
    I.box(228, 104, 3, 42, 62, 11, car);
    I.box(232, 120, 14, 34, 32, 10, shade(car, 1.08));
    const glass = night ? '#2B3866' : '#BFD8F2';
    I.poly([[266.05, 122, 15.5], [266.05, 150, 15.5], [266.05, 150, 22.5], [266.05, 122, 22.5]], glass, 'none');
    I.line([266.1, 136, 15.5], [266.1, 136, 22.5], shade(car, 1.08), 1.4);
    I.poly([[234, 152.05, 15.5], [264, 152.05, 15.5], [264, 152.05, 22.5], [234, 152.05, 22.5]], glass, 'none');
    I.poly([[231, 166.05, 8], [237, 166.05, 8], [237, 166.05, 11], [231, 166.05, 11]], '#E8564E', 'none');
    I.poly([[261, 166.05, 8], [267, 166.05, 8], [267, 166.05, 11], [261, 166.05, 11]], '#E8564E', 'none');
    I.poly([[243, 166.05, 6], [255, 166.05, 6], [255, 166.05, 9], [243, 166.05, 9]], '#F2EBDD', 'none');
    for (const wy of [114, 156]) { I.ell(270.2, wy, 4.5, 5.2, 5.2, '#26232D'); I.ell(270.4, wy, 4.5, 2.1, 2.1, '#A9AEB4'); }
  } },
  bike: { box: [278, 124, 0, 16, 8, 24], draw: ({ I, k, flip }) => {
    const [bx, by] = I.p(286, 128, 0);
    // flat side view: a turned bike is the same drawing mirrored left to right
    I.raw(`<g transform="translate(${bx.toFixed(1)},${by.toFixed(1)}) scale(${(flip ? -k : k).toFixed(2)},${k.toFixed(2)})" fill="none" stroke="#2E2A33" stroke-width="1.6" stroke-linecap="round">`
      + `<circle cx="-9" cy="-8" r="7"/><circle cx="9" cy="-8" r="7"/><path d="M-9 -8 L-2 -18 L7 -18 L9 -8 M-2 -18 L1 -8 L-9 -8 M7 -18 l1 -4 m-3 0 h5 M-2 -18 l-1 -3 h-3" stroke="${TERRA}"/></g>`);
  } },
  striplight: { box: [230, 134, 60, 40, 2, 3], draw: ({ I, glows }) => { I.line([230, 135, WH - 2], [270, 135, WH - 2], '#F7F2E6', 2.4); glows.push([250, 135, 40, 0.7, '#E8F0FF']); } },
};
for (const [id, y] of Object.entries(YARD)) PIECES[id] = { box: y.box, draw: y.mid };
export const PIECE_IDS = Object.keys(PIECES);
/** Bright dashed outline around the piece being arranged (readable by day and by night). */
function selectBox(I: Iso, f: [number, number, number, number], z: number, h: number): void {
  const [x, y, w, d] = f, st = 'stroke-dasharray="4 3" stroke-width="1.6" data-sel="1"';
  I.poly([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], 'rgba(244,184,96,.16)', BRASS, st);
  I.poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], 'none', BRASS, st);
  I.poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], 'none', BRASS, st);
  I.poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], 'rgba(244,184,96,.10)', BRASS, st);
}
export const pieceBox = (id: string): Box | undefined => PIECES[id]?.box;

/** Where Pip sits on a piece (its newest seat). */
const SEATS: Record<string, P3> = {
  rug: [70, 146, 0.3], livingrug: [50, 56, 0.3], sofa: [72, 12, 10], armchair: [79, 66, 9], gamingrug: [240, 60, 0.3],
  beanbag: [270, 62, 11], gchair: [230, 32, 12], schair: [143, 120, 17.5], dining: [134, 54, 19], ...YARD_SEATS,
};
const PIP_HOME: P3 = [74, 134, 0];
export const hasSeat = (id: string) => id in SEATS;

const ROOM_AT = (x: number, y: number) => ROOMS.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.d)?.id ?? null;
const ROOM_OF = (x: number, y: number) => ROOM_AT(x, y)!;
/** The room a piece belongs to (where its usual spot is). */
export const roomOfPiece = (id: string): RoomId => ROOM_OF(PIECES[id].box[0], PIECES[id].box[1]);
export const roomRect = (r: RoomId) => ROOMS.find((q) => q.id === r)!;
const WALL_FIRST = ['frames', 'led', 'poster'], CEILING_LAST = ['pendant', 'striplight'];

/** Six rooms on one floor (3 x 2), Sims-style cutaway: back walls up, front walls cut low. Only owned pieces are drawn. */
export function drawHouse(t: Theme, w: number, h: number, k: number, o: HouseOpts): HouseDrawing {
  const T = THEMES[t], night = t === 'night', W = HOUSE_W, D = HOUSE_D, DT = YARD_Y + YARD_D;
  const I = new Iso(k, w / 2 - ((W - DT + 4) / 2) * C30 * k, 72 * k + Math.max(0, (h - 350 * k) / 2));
  const wood = T.wood;
  const open = new Set(o.rooms), owned = new Set(o.owned);
  const c: Ctx = { I, T, night, wood, k, glows: [] };
  const places = o.places ?? {};
  const placeFor = (id: string) => placeOf(places, ANCHOR[id] ?? id);
  const seat = o.pip === 'sleep' ? null : o.pipOn && owned.has(o.pipOn) && SEATS[o.pipOn] && !placeFor(o.pipOn).stored ? o.pipOn : null;
  const bedOut = !owned.has('bed') || placeFor('bed').stored;
  const hits: { id: string; x0: number; y0: number; x1: number; y1: number }[] = [];
  let pipXY: [number, number] = [0, 0];
  const pipHere = (at: P3, s: number, pose: PipPose) => { pipAt(I, at, s * k, pose); const [x, y] = I.p(...at); pipXY = [x, y - 10 * s * k]; };
  const piece = (id: string) => {
    const pc = PIECES[id];
    const [x, y, z, pw, pd, ph] = pc.box;
    if (!open.has(ROOM_OF(x, y))) return;
    if (owned.has(id)) {
      const anchor = ANCHOR[id] ?? id, pl = placeFor(id);
      if (pl.stored) return;
      I.tf = isMoved(pl) ? tfOf(PIECES[anchor].box, pl) : undefined;
      const g0 = c.glows.length;
      c.flip = pl.flip;
      drawTier(id, o.tiers?.[id] ?? 1, c);
      c.flip = false;
      if (I.tf) for (const g of c.glows.slice(g0)) [g[0], g[1]] = I.tf(g[0], g[1]);
      if (seat === id) pipHere(SEATS[id], 0.62, o.pip);
      if (id === 'bed' && o.pip === 'sleep') pipHere([36, 152, 15.5], 0.55, 'sleep');
      if (!FIXED.has(id)) {
        const pts = [0, 1].flatMap((a) => [0, 1].flatMap((b) => [0, 1].map((cc) => I.p(x + a * pw, y + b * pd, z + cc * ph))));
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        hits.push({ id, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      }
      I.tf = undefined;
      if (o.selected === id) selectBox(I, footprint(pc.box, pl), z, Math.max(ph, 1));
    } else if (o.next === id) ghost(I, T, x, y, z, pw, pd, Math.max(ph, 1));
  };
  const room = (r: RoomId, ids: string[]) => {
    const R = ROOMS.find((q) => q.id === r)!;
    if (!open.has(r)) { lockedFloor(I, T, night, R.x, R.y, R.w, R.d); return; }
    if (!ids.some((id) => isMoved(placeFor(id)))) { ids.forEach(piece); return; }
    // something was moved: wall pieces, then floor pieces back to front, then ceiling lights
    const depth = (id: string) => { const f = footprint(PIECES[id].box, placeFor(id)); return f[0] + f[2] / 2 + f[1] + f[3] / 2; };
    const floorIds = ids.filter((id) => !WALL_FIRST.includes(id) && !CEILING_LAST.includes(id) && !ANCHOR[id]).sort((a, b) => depth(a) - depth(b));
    ids.filter((id) => WALL_FIRST.includes(id)).forEach(piece);
    for (const id of floorIds) { piece(id); for (const [d, a] of Object.entries(ANCHOR)) if (a === id && ids.includes(d)) piece(d); }
    ids.filter((id) => CEILING_LAST.includes(id)).forEach(piece);
  };
  // garden + foundation
  const gr = night ? '#3E5743' : '#A3C48F';
  I.box(-10, -10, -10, W + 34, DT + 12, 7, shade(gr, 0.85), gr);
  I.box(-4, -4, -3, W + 8, D + 8, 3, night ? '#4A4458' : '#D9CFC2');
  I.poly([[W + 4, 98, -2.9], [W + 24, 98, -2.9], [W + 24, 172, -2.9], [W + 4, 172, -2.9]], night ? '#5A5468' : '#CFC6BA', 'none');
  // floors
  const floor = (x0: number, y0: number, col: string, opt: { tile?: string; plain?: boolean } = {}) => {
    I.poly([[x0, y0, 0], [x0 + 100, y0, 0], [x0 + 100, y0 + 90, 0], [x0, y0 + 90, 0]], col);
    if (opt.tile) {
      for (let i = 0; i < 100; i += 12) for (let j = 0; j < 90; j += 12)
        if ((i / 12 + j / 12) % 2) I.poly([[x0 + i, y0 + j, 0], [x0 + Math.min(i + 12, 100), y0 + j, 0], [x0 + Math.min(i + 12, 100), y0 + Math.min(j + 12, 90), 0], [x0 + i, y0 + Math.min(j + 12, 90), 0]], opt.tile, 'none');
    } else if (!opt.plain) for (let j = 10; j < 90; j += 10) I.line([x0, y0 + j, 0], [x0 + 100, y0 + j, 0], shade(col, 0.84), 0.6);
  };
  floor(0, 0, T.floor);
  floor(100, 0, night ? '#5A5266' : '#EFE5D6', { tile: night ? '#4C455A' : '#E2D2BE' });
  floor(200, 0, shade(T.floor, 0.82));
  floor(0, 90, shade(T.floor, 1.08));
  floor(100, 90, shade(T.floor, 0.94));
  floor(200, 90, night ? '#4E4B57' : '#D6D1C8', { plain: true });
  if (open.has('garage')) I.ell(244, 160, 0.1, 9, 4, 'rgba(0,0,0,.12)'); // oil stain
  ['livingrug', 'rug', 'gamingrug'].forEach(piece);
  // back walls
  I.box(-4, -4, 0, 4, D + 4, WH, T.wall2, shade(T.wall2, 1.15));
  I.box(0, -4, 0, W, 4, WH, T.wall, shade(T.wall, 1.15));
  I.poly([[100, 0, 0], [200, 0, 0], [200, 0, WH], [100, 0, WH]], shade(T.wall, night ? 0.95 : 1.04), 'none'); // kitchen paint
  I.poly([[200, 0, 0], [W, 0, 0], [W, 0, WH], [200, 0, WH]], night ? '#332C4A' : '#DED6EC', 'none'); // gaming paint
  I.poly([[0, 90, 0], [0, D, 0], [0, D, WH], [0, 90, WH]], night ? '#37403F' : '#DCE5D6', 'none'); // bedroom paint
  I.poly([[0, 0, 0], [W, 0, 0], [W, 0, 5], [0, 0, 5]], shade(T.wall, 0.82), 'none');
  I.poly([[0, 0, 0], [0, D, 0], [0, D, 5], [0, 0, 5]], shade(T.wall2, 0.82), 'none');
  windowOn(I, T, night, 'y', 20, 46, 24, 52);
  windowOn(I, T, night, 'y', 146, 170, 38, 58);
  windowOn(I, T, night, 'x', 104, 128, 26, 52);
  piece('frames');
  // kitchen splashback
  I.poly([[102, 0, 23], [198, 0, 23], [198, 0, 35], [102, 0, 35]], night ? '#46505A' : '#D7E2E4', 'rgba(0,0,0,.1)');
  for (let xx = 108; xx < 198; xx += 6) I.line([xx, 0, 23], [xx, 0, 35], 'rgba(0,0,0,.08)', 0.5);
  I.line([102, 0, 29], [198, 0, 29], 'rgba(0,0,0,.08)', 0.5);

  const sill = shade(wood, 1.18);
  room('living', ['shelf', 'sofa', 'lamp', 'coffeetable', 'armchair', 'plant']);
  wallGaps(I, 'y', 98.5, 0, 90, [[64, 84]], T.wall, sill); // living <-> kitchen
  wallGaps(I, 'x', 88.5, 0, 98.5, [[22, 42]], T.wall2, sill); // living <-> bedroom
  room('kitchen', ['units', 'fridge', 'dining', 'stools', 'pendant']);
  wallGaps(I, 'y', 198.5, 0, 90, [[64, 84]], T.wall, sill); // kitchen <-> gaming
  room('gaming', ['led', 'poster', 'desk', 'pc', 'gchair', 'beanbag', 'gplant']);
  wallGaps(I, 'x', 88.5, 201.5, 300, [[212, 232]], T.wall, sill); // gaming <-> garage
  room('bedroom', ['bedlamp', 'bed', 'dresser']);
  if (o.pip !== 'sleep' && !seat) pipHere(PIP_HOME, 0.62, o.pip);
  if (o.pip === 'sleep' && bedOut) pipHere(PIP_HOME, 0.55, 'sleep');
  wallGaps(I, 'x', 88.5, 101.5, 198.5, [[170, 190]], T.wall, sill); // kitchen <-> study
  wallGaps(I, 'y', 98.5, 91.5, 180, [[108, 122]], T.wall2, sill); // bedroom <-> study
  room('study', ['bookshelf', 'sdesk', 'desklamp', 'schair', 'splant']);
  wallGaps(I, 'y', 198.5, 91.5, 180, [[116, 136]], T.wall, sill); // study <-> garage
  room('garage', ['workbench', 'toolbox', 'car', 'bike', 'striplight']);
  // front walls (low): entrance into the gaming room, garage door
  I.box(W, 0, 0, 4, 28, LW, T.wall, shade(T.wall, 1.18));
  I.box(W, 52, 0, 4, 44, LW, T.wall, shade(T.wall, 1.18));
  const gd = night ? '#6F6880' : '#C9C2B6';
  I.box(W, 96, 0, 4, 78, LW, gd, shade(gd, 1.12));
  for (const zz of [3, 6]) I.line([W + 4, 97, zz], [W + 4, 173, zz], shade(gd, 0.75), 0.6);
  I.box(W, 174, 0, 4, D + 4 - 174, LW, T.wall, shade(T.wall, 1.18));
  I.box(0, D, 0, W, 4, LW, T.wall2, shade(T.wall2, 1.18));
  I.poly([[W, 28, 0], [W + 4, 28, 0], [W + 4, 52, 0], [W, 52, 0]], shade(wood, 1.1));
  I.poly([[W + 6, 31, -2.9], [W + 15, 31, -2.9], [W + 15, 49, -2.9], [W + 6, 49, -2.9]], TERRA);
  [W + 19, W + 24].forEach((px, i) => I.ell(px, 40 + (i % 2) * 2, -2.9, 2.6, 1.8, night ? '#6F6880' : '#C9BFB2'));
  // the yard in front: garden (left) and pool (right)
  drawYard(I, T, night, open, W);
  room('garden', ['flowerbed', 'bench', 'birdbath', 'gardenlamp']);
  room('pool', ['parasol', 'lounger', 'poolbar']);
  for (const [bx_, by_] of [[W + 14, 8], [W + 14, 76], [W + 12, 196], [W + 12, 250]])
    for (const [dx, dy, dz, r] of [[0, 0, 2, 6], [-3, 3, 5, 4.6], [3, -2, 6, 4.4]])
      I.ell(bx_ + dx, by_ + dy, dz, r, r * 0.8, shade(night ? '#4F6E53' : '#6E9A6A', 1 + dz / 40), 'stroke="rgba(0,0,0,.12)" stroke-width=".5"');

  let svg = I.out.join('');
  let defs = '';
  if (night) c.glows.forEach(([gx, gy, gz, s, col = '#FFC878'], i) => {
    const [px, py] = I.p(gx, gy, gz);
    defs += `<radialGradient id="hg${t}${i}" cx="${px.toFixed(0)}" cy="${py.toFixed(0)}" r="${(70 * k * s).toFixed(0)}" gradientUnits="userSpaceOnUse">`
      + `<stop offset="0" stop-color="${col}" stop-opacity=".45"/><stop offset=".55" stop-color="${col}" stop-opacity=".12"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
    svg += `<rect width="${w}" height="${h}" fill="url(#hg${t}${i})" style="mix-blend-mode:screen"/>`;
  });
  const centers = Object.fromEntries(ROOMS.map((r) => [r.id, I.p(r.x + r.w / 2, r.y + r.d / 2, 0)])) as Record<RoomId, [number, number]>;
  const roomAt = (sx: number, sy: number): RoomId | null => {
    const [x, y] = I.floorAt(sx, sy);
    return ROOM_AT(x, y);
  };
  const pick = (sx: number, sy: number, r: RoomId): string | null => {
    const inside = hits.filter((q) => roomOfPiece(q.id) === r && sx >= q.x0 && sx <= q.x1 && sy >= q.y0 && sy <= q.y1);
    const solid = inside.filter((q) => !RUGS.has(q.id));
    return (solid.length ? solid : inside).at(-1)?.id ?? null;
  };
  const floorAt = (sx: number, sy: number) => I.floorAt(sx, sy);
  return { floorAt, pick, svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs>${defs}</defs>${svg}</svg>`, centers, roomAt, pip: pipXY };
}

/** Shop thumbnail of one piece: the same drawing as in the house, framed on its box. */
/** Draws one piece at a quality; a missing poor or luxury drawing falls back to the original one. */
function drawTier(id: string, tier: Tier, c: Ctx): void {
  const y = YARD[id];
  if (y) return (tier === 0 ? y.poor : tier === 2 ? y.lux : y.mid)(c);
  const alt = tier === 1 ? undefined : TIER_ART[id]?.[tier === 0 ? 'poor' : 'lux'];
  (alt ?? PIECES[id].draw)(c);
}
export function drawItem(id: string, t: Theme, w = 78, h = 58, tier: Tier = 1): string {
  const pc = PIECES[id];
  if (!pc) return '';
  const T = THEMES[t], I = new Iso(1, 0, 0);
  const [x, y, z, pw, pd, ph] = pc.box;
  I.ell(x + pw / 2, y + pd / 2, 0, Math.max(pw, pd) * 0.55, Math.max(pw, pd) * 0.27, 'rgba(0,0,0,.22)');
  drawTier(id, tier, { I, T, night: t === 'night', wood: T.wood, k: 1, glows: [] });
  const pts = [0, 1].flatMap((a) => [0, 1].flatMap((b) => [0, 1].map((cc) => I.p(x + a * pw, y + b * pd, z + cc * ph))));
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const pad = 4, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const vw = Math.max(...xs) - x0 + pad, vh = Math.max(...ys) - y0 + pad;
  return `<svg width="${w}" height="${h}" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" aria-hidden="true">${I.out.join('')}</svg>`;
}
