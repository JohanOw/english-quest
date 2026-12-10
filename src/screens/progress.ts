// Progress (board 15): words you know / words you use, skill bars, top mistakes, backup file.
// GitHub sync lives in Settings only.
import { h, mount, toast } from '../ui/dom';
import { all, kvGet } from '../db/idb';
import type { Attempt, Item, Mistake, Pack, SrsCard, Word } from '../core/types';
import { loadPacks } from '../app/store';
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
  const [attempts, cards, words, mistakes, packs, lastBackup] = await Promise.all([all<Attempt>('attempts'), all<SrsCard>('srs'), all<Word>('words'), all<Mistake>('mistakes'), loadPacks(), kvGet<number>('lastBackup')]);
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

  const tile = (n: number, label: string, tone: 'teal' | 'amber', ic: Parameters<typeof icon>[0]) =>
    h('div', { class: 'card grow', style: 'padding:14px' }, h('span', { class: `tile-icon ${tone}` }, icon(ic, 20)), h('div', { class: 'big-number', style: 'margin-top:8px' }, String(n)), h('p', { class: 'small muted' }, label));
  const bar = (name: Skill, v: { ok: number; n: number }) => {
    const pct = v.n ? Math.round((v.ok / v.n) * 100) : 0;
    return h('div', { class: 'item' }, h('div', { class: 'grow' },
      h('div', { class: 'row between' }, h('b', {}, name), h('span', { class: 'small muted' }, v.n ? `${pct}%` : 'no answers yet')),
      h('div', { class: 'progress', style: 'margin-top:8px' }, h('i', { style: `width:${pct}%` }))));
  };
  const when = lastBackup ? new Date(lastBackup).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'never';

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row between' },
      h('div', { class: 'head' }, h('p', { class: 'cap' }, 'Progress'), h('h1', { class: 't1' }, 'How it is going')),
      h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => go('#/settings') }, icon('gear', 20))),
    h('div', { class: 'row', style: 'gap:12px;align-items:stretch' }, tile(know, 'words you know', 'teal', 'words'), tile(use, 'words you use', 'amber', 'star')),
    h('p', { class: 'cap', style: 'margin:6px 2px -4px' }, 'Skills · last 4 weeks'),
    h('div', { class: 'list' }, [...skills].map(([k, v]) => bar(k, v))),
    h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('b', {}, 'Top mistakes'), mistakes.length ? h('a', { href: '#/practice?quick', class: 'small', style: 'font-weight:700;color:var(--accent)' }, 'Train ›') : null),
      top.length
        ? h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;margin-top:10px' }, top.map(([g, n]) => h('span', { class: 'chip' }, `${g} ${n}`)))
        : h('p', { class: 'small muted', style: 'margin-top:6px' }, 'Nothing waiting. Missed items come back in your warm-ups, in another form.')),
    h('div', { class: 'card row between' },
      h('div', {}, h('b', {}, 'Backup file'), h('p', { class: 'small muted' }, `Last: ${when}`)),
      h('button', { class: 'btn small', style: 'width:auto', onclick: async () => { const r = await exportToFile(); if (r !== 'cancelled') { toast('Backup file ready'); void progressScreen(); } } }, 'Export'))),
    tabbar());
}
