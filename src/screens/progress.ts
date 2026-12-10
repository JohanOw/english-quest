// Progress (board 15): words you know / words you use, skill bars, top mistakes, backup file.
// GitHub sync lives in Settings only.
import { h, mount, toast } from '../ui/dom';
import { all, kvGet } from '../db/idb';
import type { Attempt, Item, Mistake, Pack, SrsCard, Word } from '../core/types';
import { getProfile, loadPacks } from '../app/store';
import { dayKey } from '../core/progress';
import { exportToFile } from '../data/backup';
import { go } from '../router';
import { icon, tabbar } from './shell';

type Skill = 'Vocabulary' | 'Grammar' | 'Reading' | 'Listening';
type MistakeGroup = 'Grammar' | 'Collocations' | 'Faux amis' | 'Words' | 'Reading' | 'Listening';

/** Which skill and which mistake group each pack item belongs to. */
function itemMap(packs: Pack[]): Map<string, { skill: Skill; group: MistakeGroup }> {
  const m = new Map<string, { skill: Skill; group: MistakeGroup }>();
  const put = (items: Item[], skill: Skill, group: MistakeGroup) => items.forEach((it) => m.set(it.id, { skill, group }));
  for (const p of packs) {
    p.expressions.forEach((e) => put(e.items, 'Vocabulary', 'Collocations'));
    p.fauxAmis.forEach((f) => put(f.items, 'Vocabulary', 'Faux amis'));
    p.grammar.forEach((g) => put(g.items, 'Grammar', 'Grammar'));
    p.passages.forEach((ps) => put(ps.items, ps.type === 'listening' ? 'Listening' : 'Reading', ps.type === 'listening' ? 'Listening' : 'Reading'));
    p.warmups.forEach((it) => put([it], it.kind === 'listenGap' ? 'Listening' : it.kind === 'tapError' || it.kind === 'rewrite' ? 'Grammar' : 'Vocabulary',
      it.kind === 'listenGap' ? 'Listening' : it.kind === 'tapError' || it.kind === 'rewrite' ? 'Grammar' : 'Collocations'));
  }
  return m;
}
const lookup = (map: ReturnType<typeof itemMap>, id: string) => (id.startsWith('word:') ? { skill: 'Vocabulary' as Skill, group: 'Words' as MistakeGroup } : map.get(id));

export async function progressScreen(): Promise<void> {
  const [attempts, cards, words, mistakes, packs, lastBackup, profile] = await Promise.all([all<Attempt>('attempts'), all<SrsCard>('srs'), all<Word>('words'), all<Mistake>('mistakes'), loadPacks(), kvGet<number>('lastBackup'), getProfile()]);
  const map = itemMap(packs);
  const wordIds = new Set(words.map((w) => w.id));
  const wc = cards.filter((c) => wordIds.has(c.id));
  const know = wc.filter((c) => c.rec.level >= 2).length; // recognised
  const use = wc.filter((c) => c.prod.level >= 2).length; // produced (typed or said)

  const recent = attempts.filter((a) => a.at > Date.now() - 28 * 86400000);
  const skills = new Map<Skill, { ok: number; n: number }>((['Vocabulary', 'Grammar', 'Reading', 'Listening'] as Skill[]).map((s) => [s, { ok: 0, n: 0 }]));
  for (const a of recent) { const k = lookup(map, a.itemId); if (!k) continue; const s = skills.get(k.skill)!; s.n++; if (a.correct) s.ok++; }

  const groups = new Map<MistakeGroup, number>();
  for (const m of mistakes) { const k = lookup(map, m.id); if (k) groups.set(k.group, (groups.get(k.group) ?? 0) + 1); }
  const top = [...groups].sort((a, b) => b[1] - a[1]).slice(0, 4);

  const tile = (n: number, label: string, color?: string) =>
    h('div', { class: 'paper grow', style: 'padding:12px 14px' }, h('div', { class: 'big-number', style: color ? `color:${color}` : '' }, String(n)), h('p', { class: 'small muted', style: 'margin-top:4px' }, label));
  const SKILL_COLOR: Record<Skill, string> = { Vocabulary: '#5B8CFF', Grammar: '#D8A657', Reading: '#8FAF94', Listening: '#D9825B' };
  const bar = (name: Skill, v: { ok: number; n: number }) => {
    const pct = v.n ? Math.round((v.ok / v.n) * 100) : 0;
    return h('div', {},
      h('div', { class: 'row between' }, h('b', { style: 'font-size:14px' }, name), h('span', { class: 'small muted', style: 'font-weight:700' }, v.n ? `${pct}%` : 'no answers yet')),
      h('div', { class: 'progress', style: 'height:8px;margin-top:5px' }, h('i', { style: `width:${pct}%;background:${SKILL_COLOR[name]}` })));
  };
  const when = lastBackup ? new Date(lastBackup).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'never';

  // Passport: one stamp per day of this month.
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const doneSet = new Set(profile.daysDone);
  const monthKey = (d: number) => dayKey(new Date(now.getFullYear(), now.getMonth(), d, 12).getTime());
  const stamps = Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
    const k = monthKey(d);
    const cls = doneSet.has(k) ? 'done' : d === now.getDate() ? 'today' : 'todo';
    return h('div', { class: `stamp mini ${cls}`, style: `--r:${[3, 1, -1, 2, -2][d % 5]}deg`, 'aria-label': `${d}${cls === 'done' ? ', done' : ''}` }, String(d));
  });
  const monthDone = [...Array(daysInMonth).keys()].filter((i) => doneSet.has(monthKey(i + 1))).length;

  mount(h('main', { class: 'screen', style: 'gap:12px' },
    h('div', { class: 'row between' }, h('h1', {}, 'Progress'),
      h('button', { class: 'gear', 'aria-label': 'Settings', onclick: () => go('#/settings') }, icon('gear', 18))),
    h('div', { class: 'row', style: 'gap:10px;align-items:stretch' }, tile(know, 'words you know'), tile(use, 'words you use', '#8FAF94')),
    h('div', {}, h('div', { class: 'row between', style: 'margin-bottom:8px' }, h('span', { class: 'cap' }, `${now.toLocaleDateString('en-GB', { month: 'long' })} · your passport`), h('span', { class: 'small muted' }, `${monthDone} stamp${monthDone === 1 ? '' : 's'} so far`)),
      h('div', { class: 'passport' }, stamps)),
    h('div', { class: 'paper stack', style: 'gap:10px;padding:14px 16px' }, [...skills].map(([k, v]) => bar(k, v))),
    h('div', { class: 'paper', style: 'padding:6px 16px 4px' },
      h('div', { class: 'cap', style: 'margin:6px 0 2px' }, 'To work on'),
      top.length
        ? top.map(([g, n]) => h('div', { class: 'row between', style: 'padding:7px 0;border-bottom:1px solid var(--line)' }, h('span', { style: 'font-size:14px' }, g),
            h('span', { class: 'row', style: 'gap:10px' }, h('span', { class: 'small muted', style: 'font-weight:700' }, String(n)), h('a', { href: '#/practice?quick', style: 'font-size:13px;font-weight:800;text-decoration:none' }, 'Train ›'))))
        : h('p', { class: 'small muted', style: 'padding:8px 0 10px' }, 'Nothing waiting. Missed items come back in your warm-ups, in another form.')),
    h('div', { class: 'row between small muted', style: 'padding:0 4px' },
      h('span', {}, `Backup · last ${when}`),
      h('button', { style: 'background:none;border:0;padding:8px 0;color:var(--text);font-weight:800', onclick: async () => { const r = await exportToFile(); if (r !== 'cancelled') { toast('Backup file ready'); void progressScreen(); } } }, 'Export ›'))),
    tabbar());
}
