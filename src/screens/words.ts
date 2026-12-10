import { h, mount, sheet, toast, levelBars } from '../ui/dom';
import { all, del, put, putMany, get } from '../db/idb';
import type { SrsCard, Word } from '../core/types';
import { MASTERED, isDue } from '../core/srs';
import { applyEnrichment, enrichPrompt } from '../core/enrich';
import { speak } from '../ui/audio';
import { tabbar } from './shell';
import { go } from '../router';
import { syncSoon } from '../app/autosync';

type Filter = 'all' | 'due' | 'learning' | 'mastered' | 'mine';
let filter: Filter = 'all';
let query = '';
export const selected = new Set<string>();

export async function wordsScreen(): Promise<void> {
  const [words, cards] = await Promise.all([all<Word>('words'), all<SrsCard>('srs')]);
  const card = new Map(cards.map((c) => [c.id, c]));
  const list = h('div', { class: 'list' });
  const practiseBtn = h('button', { class: 'btn', onclick: () => go('#/practice') });

  const matches = (w: Word) => {
    const c = card.get(w.id);
    if (query && !`${w.term} ${w.meaning} ${w.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (filter === 'due') return !!c && (isDue(c.rec) || (c.rec.level >= 2 && isDue(c.prod)));
    if (filter === 'learning') return !c || c.prod.level < MASTERED;
    if (filter === 'mastered') return !!c && c.rec.level >= MASTERED && c.prod.level >= MASTERED;
    if (filter === 'mine') return w.source === 'mine';
    return true;
  };

  const paint = () => {
    const shown = words.filter(matches).sort((a, b) => a.term.localeCompare(b.term));
    list.replaceChildren(...(shown.length ? shown.map((w) => {
      const c = card.get(w.id);
      const box = h('input', { type: 'checkbox', 'aria-label': `Select ${w.term}`, checked: selected.has(w.id), onchange: (e: Event) => { (e.target as HTMLInputElement).checked ? selected.add(w.id) : selected.delete(w.id); paintBtn(); } });
      return h('div', { class: 'wrow' }, box,
        h('button', { class: 'grow', style: 'background:none;border:0;text-align:left;padding:0;color:inherit', onclick: () => void edit(w) },
          h('div', { class: 'wterm' }, w.term, w.enriched ? h('span', { class: 'small muted' }, ' ✦') : null),
          h('div', { class: 'wmean' }, h('span', { class: 'tag' }, 'FR'), w.meaning),
          w.example ? h('div', { class: 'wex' }, w.example) : null),
        h('div', { class: 'stack', style: 'gap:4px;align-items:flex-end' }, h('span', { class: 'small muted' }, 'R ', levelBars(c?.rec.level ?? 0)), h('span', { class: 'small muted' }, 'P ', levelBars(c?.prod.level ?? 0))));
    }) : [h('p', { class: 'muted' }, words.length ? 'No word matches.' : 'No words yet. Add the ones you meet this week.')]));
    paintBtn();
  };
  const paintBtn = () => { practiseBtn.textContent = selected.size ? `Practise ${selected.size} selected` : 'Practise due words'; };

  const dueN = words.filter((w) => { const c = card.get(w.id); return !!c && (isDue(c.rec) || (c.rec.level >= 2 && isDue(c.prod))); }).length;
  const noExample = words.filter((w) => !w.example && !w.enriched).length;
  const chipLabel = (f: Filter) => (f === 'due' ? `Due ${dueN}` : f[0].toUpperCase() + f.slice(1));
  const chips = (['all', 'mine', 'due', 'learning', 'mastered'] as Filter[]).map((f) =>
    h('button', { class: `chip ${filter === f ? 'on' : ''}`, 'aria-pressed': String(filter === f), onclick: () => { filter = f; void wordsScreen(); } }, chipLabel(f)));

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row between' }, h('h1', {}, 'My words'), h('span', { class: 'small muted', style: 'font-weight:700' }, `${words.length} words`)),
    h('input', { class: 'field', type: 'search', placeholder: 'Search', 'aria-label': 'Search words', value: query, oninput: (e: Event) => { query = (e.target as HTMLInputElement).value; paint(); } }),
    h('div', { class: 'chips' }, chips),
    noExample ? h('button', { class: 'paper row between', style: 'padding:10px 14px;text-align:left;color:inherit', onclick: () => void enrich(words) },
      h('span', { class: 'small', style: 'font-weight:700' }, `${noExample} word${noExample === 1 ? ' has' : 's have'} no example yet`), h('span', { style: 'color:var(--accent);font-weight:800;font-size:13px' }, 'Enrich ›')) : null,
    h('p', { class: 'small muted' }, 'R = you recognise it, P = you can produce it. Both bars full = mastered.'),
    list, practiseBtn,
    h('button', { class: 'btn fab', onclick: () => void edit() }, '+ Add a word')), tabbar());
  paint();
}

async function edit(w?: Word): Promise<void> {
  const term = h('input', { class: 'field', placeholder: 'English word or phrase', value: w?.term ?? '' });
  const meaning = h('input', { class: 'field', placeholder: 'Meaning (French is fine)', value: w?.meaning ?? '' });
  const example = h('input', { class: 'field', placeholder: 'Example sentence (optional)', value: w?.example ?? '' });
  const notes = h('input', { class: 'field', placeholder: 'Notes (optional)', value: w?.notes ?? '' });
  const extra = w?.enriched ? h('div', { class: 'card small stack' },
    w.enriched.synonyms?.length ? h('p', {}, h('b', {}, 'Synonyms: '), w.enriched.synonyms.join(', ')) : null,
    w.enriched.collocations?.length ? h('p', {}, h('b', {}, 'Collocations: '), w.enriched.collocations.join(', ')) : null,
    w.enriched.examples?.map((e) => h('p', { class: 'muted' }, e))) : null;
  const body = h('div', { class: 'stack' }, term, meaning, example, notes, extra, w ? h('button', { class: 'btn small ghost', onclick: () => speak(w.term) }, '▶ Hear it') : null);
  const r = await sheet(w ? 'Edit word' : 'Add a word', body, [{ label: 'Save', value: 'save' }, ...(w ? [{ label: 'Delete', value: 'delete' as const, kind: 'danger' as const }] : []), { label: 'Cancel', value: 'cancel', kind: 'ghost' }]);
  if (r === 'delete' && w) {
    const sure = await sheet(`Delete “${w.term}”?`, h('p', { class: 'muted' }, 'Its review history goes too.'), [{ label: 'Delete', value: 'yes', kind: 'danger' }, { label: 'Keep it', value: 'no', kind: 'ghost' }]);
    if (sure === 'yes') { await del('words', w.id); await del('srs', w.id); selected.delete(w.id); toast('Deleted'); syncSoon(); }
  }
  if (r === 'save') {
    const t = term.value.trim(), m = meaning.value.trim();
    if (!t || !m) { toast('A word and its meaning are needed'); return edit(w); }
    const now = Date.now();
    const dup = !w && (await all<Word>('words')).some((x) => x.term.toLowerCase() === t.toLowerCase());
    if (dup) { toast(`“${t}” is already in your list`); return; }
    await put<Word>('words', { ...(w ?? { id: `w-${now.toString(36)}`, tags: [], source: 'mine', createdAt: now }), term: t, meaning: m, example: example.value.trim() || undefined, notes: notes.value.trim() || undefined, updatedAt: now } as Word);
    toast(w ? 'Saved' : 'Added');
    syncSoon();
  }
  await wordsScreen();
}

/** Enrich words with Claude (copy prompt, paste reply). Used in Words and in Settings › Content generation. */
export async function enrich(words: Word[], after: () => Promise<void> = wordsScreen): Promise<void> {
  const todo = words.filter((w) => !w.enriched).slice(0, 30);
  const prompt = enrichPrompt(todo.length ? todo : words.slice(0, 30));
  const paste = h('textarea', { class: 'field', rows: 5, placeholder: 'Paste Claude’s reply here' });
  const body = h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, `1. Copy the prompt (${todo.length || Math.min(30, words.length)} words). 2. Paste it into Claude. 3. Paste the reply below. Your own text is never changed.`),
    h('button', { class: 'btn small ghost', onclick: async () => { try { await navigator.clipboard.writeText(prompt); toast('Prompt copied'); } catch { paste.value = prompt; paste.select(); toast('Copy it from the box'); } } }, 'Copy the prompt'),
    paste);
  const r = await sheet('Enrich with Claude', body, [{ label: 'Import the reply', value: 'import' }, { label: 'Cancel', value: 'cancel', kind: 'ghost' }]);
  if (r !== 'import') return;
  try {
    const res = applyEnrichment(paste.value, await all<Word>('words'));
    await putMany('words', res.updated);
    toast(`${res.updated.length} words enriched${res.unknown.length ? `, ${res.unknown.length} not found` : ''}`);
    syncSoon();
    await after();
  } catch (e) { toast((e as Error).message, 4000); }
}

export const wordById = (id: string) => get<Word>('words', id);
