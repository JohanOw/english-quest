// Shared chrome: the floating glass tab bar and the stroke icon set (from the v3 boards).
import { h } from '../ui/dom';
import { currentPath } from '../router';

const P: Record<string, string> = {
  today: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  words: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  practice: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  progress: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4M12 8v1.5M12 15.5V17"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  speaker: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
};

/** Inline stroke icon. Colour follows `currentColor`. */
export function icon(name: keyof typeof P | string, size = 20): HTMLSpanElement {
  const s = h('span', { class: 'ico', 'aria-hidden': 'true' });
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${P[name] ?? ''}</svg>`;
  return s;
}

const TABS: [string, string, string][] = [['/', 'today', 'Today'], ['/words', 'words', 'Words'], ['/home', 'home', 'My Home'], ['/practice', 'practice', 'Practice'], ['/progress', 'progress', 'Progress']];

export const tabbar = () =>
  h('div', { class: 'tabbar' }, h('nav', { class: 'glass', 'aria-label': 'Main' },
    TABS.map(([path, ic, label]) => h('a', { href: `#${path}`, class: currentPath() === path ? 'on' : '', 'aria-current': currentPath() === path ? 'page' : null }, icon(ic, 22), h('span', {}, label)))));
