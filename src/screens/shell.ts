// Shared chrome: the tab bar (lamp, books, door, quill, stamp) and the stroke icon set (v5 boards).
import { h } from '../ui/dom';
import { currentPath } from '../router';
import { all } from '../db/idb';
import type { SrsCard, Word } from '../core/types';
import { isDue } from '../core/srs';

const P: Record<string, string> = {
  // Tab and UI icons from the v5 boards (stroke, 24 grid).
  today: '<path d="M8 4h8l3 7H5z"/><path d="M12 11v8M8 20h8"/>',
  words: '<path d="M5 4v16M9 4v16"/><path d="M13 5l3-1 4 15-3 1z"/><path d="M4 20h17"/>',
  home: '<path d="M6 21V4h12v17"/><path d="M4 21h16"/><circle cx="14.5" cy="12.5" r="1" fill="currentColor"/>',
  practice: '<path d="M5 19c4-1 9-5 13-13l1-2-2 1C9 9 6 13 5 19z"/><path d="M5 19l5-5"/>',
  progress: '<path d="M6 4h12v12H6z" stroke-dasharray="2 2"/><path d="M9 7h6v6H9z"/><path d="M5 20h14"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M10.3 3h3.4l.5 2.4 1.9.8 2-1.4 2.4 2.4-1.4 2 .8 1.9 2.4.5v3.4l-2.4.5-.8 1.9 1.4 2-2.4 2.4-2-1.4-1.9.8-.5 2.4h-3.4l-.5-2.4-1.9-.8-2 1.4-2.4-2.4 1.4-2-.8-1.9L3 13.7v-3.4l2.4-.5.8-1.9-1.4-2 2.4-2.4 2 1.4 1.9-.8z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  speaker: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  ear: '<path d="M7 9a5 5 0 0 1 10 0c0 4-4 4-4 8a3 3 0 0 1-6 0"/>',
};

/** Inline stroke icon. Colour follows `currentColor`. */
export function icon(name: keyof typeof P | string, size = 20): HTMLSpanElement {
  const s = h('span', { class: 'ico', 'aria-hidden': 'true' });
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name] ?? ''}</svg>`;
  return s;
}

const TABS: [string, string, string][] = [['/', 'today', 'Today'], ['/words', 'words', 'Words'], ['/home', 'home', 'My Home'], ['/practice', 'practice', 'Practice'], ['/progress', 'progress', 'Progress']];

/** Words that are due for review now (same rule as the Words "Due" filter). */
export async function dueWordCount(): Promise<number> {
  const [words, cards] = await Promise.all([all<Word>('words'), all<SrsCard>('srs')]);
  const ids = new Set(words.map((w) => w.id));
  return cards.filter((c) => ids.has(c.id) && (isDue(c.rec) || (c.rec.level >= 2 && isDue(c.prod)))).length;
}

export const tabbar = () => {
  const bar = h('div', { class: 'tabbar' }, h('nav', { 'aria-label': 'Main' },
    TABS.map(([path, ic, label]) => h('a', { href: `#${path}`, class: currentPath() === path ? 'on' : '', 'aria-current': currentPath() === path ? 'page' : null }, icon(ic, 22), h('span', {}, label)))));
  // Words-due badge on the Words tab (not on the Words screen itself).
  if (currentPath() !== '/words') {
    void dueWordCount().then((n) => {
      if (n > 0) bar.querySelector('a[href="#/words"]')?.append(h('span', { class: 'bdg', 'aria-label': `${n} to revisit` }, n > 99 ? '99+' : String(n)));
    }).catch(() => undefined);
  }
  return bar;
};
