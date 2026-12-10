// Settings › Content generation: create and import new learning material with Claude.
// Copy a request, paste the reply, validate, preview, import. No API. Word enrichment reuses the Words flow.
import { h, mount, toast } from '../ui/dom';
import { all, put } from '../db/idb';
import type { Mistake, PackRecord, Word } from '../core/types';
import { forgetPacks, getProfile, loadPacks } from '../app/store';
import { levelFromXp } from '../core/progress';
import { itemIndex } from '../core/planner';
import { parseStudioReply, studioPack, studioRequest, type StudioKind, type StudioParsed } from '../core/studio';
import { syncSoon } from '../app/autosync';
import { icon } from './shell';
import { enrich } from './words';
import { go } from '../router';

const KINDS: { k: StudioKind; label: string; hint: string; count: number }[] = [
  { k: 'writing', label: 'Writing', hint: 'New writing tasks, as many as you like.', count: 3 },
  { k: 'vocab', label: 'Vocabulary', hint: 'Exercises built on your own words.', count: 10 },
  { k: 'grammar', label: 'Grammar', hint: 'One grammar point, easy to harder.', count: 10 },
  { k: 'mistakes', label: 'Mistakes', hint: 'New sentences that train what went wrong.', count: 10 },
];

let current: StudioKind = 'mistakes';

export async function studioScreen(): Promise<void> {
  const [p, words, mistakes, packs, records] = await Promise.all([getProfile(), all<Word>('words'), all<Mistake>('mistakes'), loadPacks(), all<PackRecord>('packs')]);
  const index = itemIndex(packs);
  const ctx = () => ({
    level: levelFromXp(p.xp).level,
    words: [...words].sort((a, b) => b.updatedAt - a.updatedAt),
    mistakes: [...mistakes].sort((a, b) => b.at - a.at).flatMap((m) => { const it = index.get(m.id); return it ? [{ prompt: [it.prompt, it.context].filter(Boolean).join(' · '), given: m.given, expected: it.answers[0], kind: m.itemKind }] : []; }),
    focus: focus.value,
    count: KINDS.find((x) => x.k === current)!.count,
  });

  const focus = h('input', { class: 'field', placeholder: 'Optional focus: a topic, a tense, a situation…', autocomplete: 'off' });
  const hint = h('p', { class: 'small muted' });
  const seg = h('div', { class: 'seg', role: 'tablist' });
  const paintSeg = () => {
    seg.replaceChildren(...KINDS.map((x) => h('button', { class: x.k === current ? 'on' : '', role: 'tab', 'aria-selected': String(x.k === current), onclick: () => { current = x.k; paintSeg(); } }, x.label)));
    hint.textContent = KINDS.find((x) => x.k === current)!.hint + (current === 'mistakes' && !mistakes.length ? ' No mistakes saved yet: Claude will use common errors.' : '');
  };
  paintSeg();

  const copy = async () => {
    const text = studioRequest(current, ctx());
    try { await navigator.clipboard.writeText(text); toast('Request copied. Paste it into Claude.'); }
    catch { paste.value = text; paste.select(); toast('Copy it from the box below'); }
  };

  const paste = h('textarea', { class: 'field mono', rows: 5, placeholder: 'Paste Claude’s reply here', spellcheck: false });
  const status = h('div', { class: 'studio-status small', 'aria-live': 'polite' });
  const preview = h('div', { class: 'stack' });
  const importBtn = h('button', { class: 'btn', disabled: true }, 'Import');
  let parsed: StudioParsed | null = null;

  const check = () => {
    parsed = null; preview.replaceChildren(); importBtn.disabled = true; importBtn.textContent = 'Import';
    const txt = paste.value.trim();
    if (!txt) { status.replaceChildren(); return; }
    try {
      parsed = parseStudioReply(txt);
      const n = parsed.items.length + parsed.writing.length;
      status.replaceChildren(h('span', { class: 'ok-dot', 'aria-hidden': 'true' }), `${n} ready${parsed.rejected.length ? ` · ${parsed.rejected.length} skipped` : ''} · your progress is kept`);
      preview.replaceChildren(...[
        h('p', { class: 'small' }, h('b', {}, parsed.title), parsed.rule ? ` · ${parsed.rule}` : ''),
        h('ul', { class: 'preview-list' },
          parsed.items.slice(0, 6).map((it) => h('li', {}, h('span', { class: 'tag' }, it.kind), ' ', it.context ?? it.prompt)),
          parsed.writing.map((w) => h('li', {}, h('span', { class: 'tag amber' }, 'writing'), ' ', w.title)),
          parsed.items.length > 6 ? h('li', { class: 'muted' }, `+ ${parsed.items.length - 6} more`) : null),
        parsed.rejected.length ? h('details', {}, h('summary', { class: 'small muted' }, 'Why some were skipped'), h('ul', { class: 'small muted' }, parsed.rejected.map((r) => h('li', {}, r)))) : null].filter((x): x is NonNullable<typeof x> => !!x));
      importBtn.disabled = false; importBtn.textContent = `Import ${n}`;
    } catch (e) { status.replaceChildren(h('span', { class: 'no-dot', 'aria-hidden': 'true' }), (e as Error).message); }
  };
  paste.addEventListener('input', check);

  importBtn.addEventListener('click', async () => {
    if (!parsed) return;
    const pack = studioPack(parsed);
    await put<PackRecord>('packs', { id: pack.id, version: 1, importedAt: Date.now(), data: pack });
    forgetPacks(); syncSoon();
    toast(`Added. ${parsed.writing.length ? 'Writing comes in your next writing day.' : 'They come first in your next programmes.'}`, 3500);
    void studioScreen();
  });

  const mine = records.filter((r) => r.data && r.id.startsWith('studio-'));
  const toEnrich = words.filter((w) => !w.enriched).length;
  mount(h('main', { class: 'screen' },
    h('div', { class: 'row' }, h('button', { class: 'icon-btn', 'aria-label': 'Back to Settings', onclick: () => go('#/settings') }, '‹'),
      h('div', {}, h('p', { class: 'cap' }, 'Settings'), h('h1', {}, 'Content generation'))),
    h('p', { class: 'small muted' }, 'Create new learning material with Claude and import it. No API, no cost: copy, paste into Claude, paste back. To learn, use Practice.'),
    h('section', { class: 'card stack' },
      h('h2', {}, 'Vocabulary enrichment'),
      h('p', { class: 'small muted' }, words.length ? `Adds examples and notes to your words. ${toEnrich} of ${words.length} not enriched yet. Your own text is never changed.` : 'Add some words first.'),
      h('button', { class: 'btn small ghost', disabled: !words.length, onclick: () => void enrich(words, studioScreen) }, '✦ Enrich my words')),
    h('section', { class: 'studio stack' },
      h('div', { class: 'studio-head' }, h('span', { class: 'spark', 'aria-hidden': 'true' }, '✦'), h('div', {}, h('h2', { class: 'h2' }, 'New exercises'), h('p', { class: 'small muted' }, 'Writing tasks, vocabulary, grammar, or exercises built on your mistakes.'))),
      h('div', { class: 'step' }, h('span', { class: 'num' }, '1'), h('b', {}, 'Choose and copy the request')),
      seg, hint, focus,
      h('button', { class: 'btn ghost', onclick: () => void copy() }, icon('copy'), 'Copy request'),
      h('div', { class: 'step' }, h('span', { class: 'num' }, '2'), h('b', {}, 'Paste Claude’s reply')),
      paste, status, preview, importBtn),
    mine.length ? h('p', { class: 'small muted center' }, `${mine.length} set${mine.length > 1 ? 's' : ''} from Claude in your library. Curated content stays as the offline base.`) : null));
}
