// Own inline SVG illustrations for the session step title cards. Same palette as Pip (warm paper, brass, tabby, sage).
// Hand-drawn for this project, no third-party artwork. 48 x 48 grid, drawn to sit on a card.
import type { StepKind } from '../core/types';

const O = '#935425', ink = '#2E2A33', tabby = '#E39A5A', cream = '#F7DFC2', brass = '#D8A657', sage = '#9DBF5E', terra = '#D46F6A', sky = '#7FA6D9';
const st = `stroke="${O}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
const shadow = '<ellipse cx="24" cy="43" rx="14" ry="2.6" fill="rgba(0,0,0,.16)"/>';

export type StepArt = Exclude<StepKind, 'input'> | 'listening' | 'reading';

export const STEP_ART: Record<StepArt, string> = {
  // Sneaker: getting started.
  warmup: `${shadow}<path d="M7 33c0-6 2-12 6-15l5 3 4-5 9 9c4 1 8 2 10 5v4H7z" fill="${tabby}" ${st}/><path d="M7 37h34v3H8c-1 0-1-2-1-3z" fill="${cream}" ${st}/><path d="M17 27l3 3M22 24l3 3" ${st} fill="none"/><path d="M9 31c4 2 9 2 14 0" stroke="${brass}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M38 16l3-3M41 21h3M35 12v-3" stroke="${brass}" stroke-width="2" stroke-linecap="round"/>`,
  // Speech bubble.
  expression: `${shadow}<path d="M7 10h34a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H22l-9 8v-8H7a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2z" fill="${cream}" ${st}/><path d="M12 17h24M12 22h17" stroke="${brass}" stroke-width="2.4" stroke-linecap="round"/><circle cx="35" cy="24" r="2" fill="${terra}"/>`,
  // Puzzle piece.
  grammar: `${shadow}<path d="M9 14h9a4 4 0 1 1 8 0h9v9a4 4 0 1 1 0 8v8H9V31a4 4 0 1 0 0-8z" fill="${sage}" ${st}/><path d="M14 20c2-2 6-3 9-2" stroke="${cream}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>`,
  // Open book.
  reading: `${shadow}<path d="M24 12c-4-3-11-3-17-1v26c6-2 13-2 17 1 4-3 11-3 17-1V11c-6-2-13-2-17 1z" fill="${cream}" ${st}/><path d="M24 12v26" ${st} fill="none"/><path d="M11 18c3-1 6-1 9 0M11 24c3-1 6-1 9 0M28 18c3-1 6-1 9 0M28 24c3-1 6-1 9 0" stroke="${brass}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M36 11v9l-3-2-3 2v-9" fill="${terra}" ${st}/>`,
  // Headphones.
  listening: `${shadow}<path d="M9 28v-4a15 15 0 0 1 30 0v4" fill="none" stroke="${O}" stroke-width="3.4" stroke-linecap="round"/><path d="M9 28v-4a15 15 0 0 1 30 0v4" fill="none" stroke="${tabby}" stroke-width="1.8" stroke-linecap="round"/><rect x="6" y="27" width="9" height="14" rx="4" fill="${terra}" ${st}/><rect x="33" y="27" width="9" height="14" rx="4" fill="${terra}" ${st}/><path d="M19 22c2 1.5 2 5 0 6.500M24 19c3 2.5 3 8.5 0 11" stroke="${brass}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  // Two cards that look alike: false friend.
  faux: `${shadow}<rect x="6" y="9" width="21" height="28" rx="3" fill="${cream}" ${st} transform="rotate(-8 16 23)"/><rect x="21" y="11" width="21" height="28" rx="3" fill="${sky}" ${st} transform="rotate(7 31 25)"/><path d="M15 20h8M17 25h6" stroke="${brass}" stroke-width="2" stroke-linecap="round" transform="rotate(-8 16 23)"/><path d="M26 25l8 0M26 30h8" stroke="${cream}" stroke-width="2" stroke-linecap="round" transform="rotate(7 31 25)"/><path d="M20 21l8 8M28 21l-8 8" stroke="${terra}" stroke-width="2.6" stroke-linecap="round"/>`,
  // Target with an arrow.
  drill: `${shadow}<circle cx="22" cy="25" r="16" fill="${cream}" ${st}/><circle cx="22" cy="25" r="11" fill="${terra}" ${st}/><circle cx="22" cy="25" r="6" fill="${cream}" ${st}/><circle cx="22" cy="25" r="2.2" fill="${brass}"/><path d="M22 25L38 9" ${st} fill="none"/><path d="M34 6l8 0 0 8z" fill="${sage}" ${st}/><path d="M33 13l-2-2" ${st} fill="none"/>`,
  // Fanned word cards.
  words: `${shadow}<rect x="8" y="12" width="20" height="27" rx="3" fill="${cream}" ${st} transform="rotate(-12 18 25)"/><rect x="14" y="9" width="20" height="27" rx="3" fill="${sage}" ${st} transform="rotate(-2 24 22)"/><rect x="20" y="10" width="20" height="28" rx="3" fill="${tabby}" ${st} transform="rotate(9 30 24)"/><path d="M25 22h10M25 27h7" stroke="${cream}" stroke-width="2.2" stroke-linecap="round" transform="rotate(9 30 24)"/>`,
  // Quill pen on a line.
  writing: `${shadow}<path d="M38 5C28 7 20 15 17 27l-2 7 7-3C33 28 39 18 38 5z" fill="${cream}" ${st}/><path d="M38 5C30 12 23 20 15 34" fill="none" ${st}/><path d="M15 34l-4 7" stroke="${ink}" stroke-width="2" stroke-linecap="round"/><path d="M8 43c6-2 12 1 20-1" stroke="${brass}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
};

/** Builds the illustration as an inline SVG element (decorative: hidden from screen readers). */
export function stepArt(kind: StepArt): HTMLElement {
  const d = document.createElement('div');
  d.className = 'step-art';
  d.setAttribute('aria-hidden', 'true');
  d.innerHTML = `<svg viewBox="0 0 48 48" width="64" height="64">${STEP_ART[kind]}</svg>`;
  return d;
}
