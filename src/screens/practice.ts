// Practice tab (board 13): extra exercises on demand. Translate drill on your words, or a writing task.
// Also runs the quick round (mistakes + due words, `#/practice?quick`) and the words selected in Words.
// Small rewards, coins capped per day. Creating new material lives in Settings > Content generation.
import { h, mount, toast } from '../ui/dom';
import { all } from '../db/idb';
import type { Attempt, Item, Mistake, SrsCard, Word, WritingPrompt } from '../core/types';
import { eligible, levelState, LEVELS, pickByLevel, rankOf } from '../core/levels';
import { itemIndex, spreadKinds } from '../core/planner';
import { pickWords, shuffle, translateItem, type Answer, type Direction, type Filter } from '../core/practice';
import { isDue } from '../core/srs';
import { renderItem } from '../engine/exercise';
import { loadPacks, practiceReward, recordAnswer, resolveItem, wordItem } from '../app/store';
import { selected } from './words';
import { go } from '../router';
import { syncSoon } from '../app/autosync';
import { icon, tabbar } from './shell';
import { sound } from '../ui/audio';
import { scorePage } from './done';

interface Prefs { mode: 'translate' | 'writing'; dir: Direction; answer: Answer; filter: Filter; count: number }
/** Remembered while the app is open, so "Another round" keeps the same choices. */
const prefs: Prefs = { mode: 'translate', dir: 'fr-en', answer: 'type', filter: 'all', count: 10 };

export async function practiceScreen(): Promise<void> {
  if (selected.size) return runSelected();
  if (location.hash.includes('quick')) return runQuick();
  if (location.hash.includes('pack')) return runPack();
  return setupScreen();
}

/* ---------- setup (board 13) ---------- */

async function setupScreen(): Promise<void> {
  const [words, cards, mistakes, packs, attempts] = await Promise.all([all<Word>('words'), all<SrsCard>('srs'), all<Mistake>('mistakes'), loadPacks(), all<Attempt>('attempts')]);
  const index = itemIndex(packs);
  const levelled = [...index.values()].filter((it) => rankOf(it) !== undefined);
  const open = levelState(attempts, index).unlocked;
  const card = new Map(cards.map((c) => [c.id, c]));
  const writing = packs.flatMap((p) => p.writing);
  const body = h('div', { class: 'stack' });
  const startBtn = h('button', { class: 'btn' }, 'Start');
  const note = h('p', { class: 'small muted center', 'aria-live': 'polite' });

  const group = (label: string, box: HTMLElement) => h('div', { class: 'field-group' }, h('p', { class: 'cap' }, label), box);
  const choice = <T extends string | number>(kind: 'seg' | 'chips', label: string, opts: [T, string][], get: () => T, set: (v: T) => void) => {
    const box = h('div', { class: 'row wrap', style: 'gap:8px', role: 'group', 'aria-label': label });
    const paint = () => box.replaceChildren(...opts.map(([v, t]) => h('button', { class: `chip${get() === v ? ' on' : ''}`, 'data-kind': kind, 'aria-pressed': String(get() === v), onclick: () => { set(v); paint(); refresh(); } }, t)));
    paint();
    return group(label, box);
  };

  const available = () => pickWords(words, card, mistakes, prefs.filter);
  const refresh = () => {
    if (prefs.mode === 'writing') {
      note.textContent = writing.length ? `${writing.length} writing task${writing.length > 1 ? 's' : ''} · no score, just your text` : 'No writing tasks yet. Add some in Settings › Content generation.';
      startBtn.disabled = !writing.length;
      startBtn.replaceChildren('Start writing');
      return;
    }
    const n = available().length;
    const choicesOk = words.length >= 4;
    startBtn.disabled = !n || (prefs.answer === 'choices' && !choicesOk);
    startBtn.replaceChildren(`Start · ${Math.min(n || prefs.count, prefs.count)} questions`);
    note.textContent = !n
      ? prefs.filter === 'weak' ? 'No weak words yet: practise some first, or pick All.' : prefs.filter === 'mine' ? 'No words of your own yet. Add them in Words.' : 'Add some words first.'
      : prefs.answer === 'choices' && !choicesOk ? 'Choices need at least 4 words.'
      : n < prefs.count ? `Only ${n} word${n > 1 ? 's' : ''} in this group: the round will be shorter.` : '';
  };

  const tile = (mode: Prefs['mode'], ic: string, title: string, sub: string) =>
    h('button', { class: `glass-tile pick${prefs.mode === mode ? ' on' : ''}`, style: 'flex:1;flex-direction:column;align-items:flex-start;gap:6px;padding:11px 10px;border-radius:16px;min-width:0', 'aria-pressed': String(prefs.mode === mode), onclick: () => { prefs.mode = mode; draw(); } },
      h('span', { class: `tile-icon ${mode === 'translate' ? 'teal' : 'amber'}`, style: 'width:32px;height:32px;border-radius:10px' }, icon(ic, 18)), h('b', { style: 'font-size:14px' }, title), h('span', { class: 'small muted', style: 'font-size:12px' }, sub));
  const quickTile = () =>
    h('a', { class: 'glass-tile pick', style: 'flex:1;flex-direction:column;align-items:flex-start;gap:6px;padding:11px 10px;border-radius:16px;min-width:0', href: '#/practice?quick' },
      h('span', { class: 'tile-icon', style: 'width:32px;height:32px;border-radius:10px;background:rgba(217,130,91,.16);color:#D9825B' }, icon('check', 18)), h('b', { style: 'font-size:14px' }, 'Quick drill'), h('span', { class: 'small muted', style: 'font-size:12px' }, 'Mistakes and due words'));

  const draw = () => {
    body.replaceChildren(
      h('div', { class: 'row', style: 'gap:8px;align-items:stretch' }, tile('translate', 'practice', 'Translate', 'Your words, both ways'), quickTile(), tile('writing', 'pen', 'Writing', 'Any day')),
      ...(prefs.mode === 'translate' ? [
        h('div', { class: 'paper stack', style: 'gap:14px' },
          choice<Direction>('seg', 'Direction', [['en-fr', 'EN → FR'], ['fr-en', 'FR → EN'], ['mix', 'Mix']], () => prefs.dir, (v) => (prefs.dir = v)),
          choice<Answer>('seg', 'Answer', [['choices', 'Choices'], ['type', 'Type or speak']], () => prefs.answer, (v) => (prefs.answer = v)),
          choice<Filter>('chips', 'Words', [['all', 'All'], ['weak', 'Weak'], ['recent', 'Recent'], ['mine', 'Mine']], () => prefs.filter, (v) => (prefs.filter = v)),
          choice<number>('chips', 'Questions', [[5, '5'], [10, '10'], [20, '20'], [50, '50']], () => prefs.count, (v) => (prefs.count = v))),
      ] : [
        h('p', { class: 'small muted' }, 'A writing task from your packs and from Content generation. Your draft stays on this device until you finish.'),
      ]),
    );
    refresh();
  };
  draw();

  startBtn.onclick = () => {
    if (prefs.mode === 'writing') return runWriting(writing);
    const list = available().slice(0, prefs.count);
    const items = list.map((w, i) => translateItem(w, prefs.dir === 'mix' ? (i % 2 ? 'en-fr' : 'fr-en') : prefs.dir, prefs.answer, words));
    runRound(prefs.dir === 'mix' ? shuffle(items) : items, 'Translate', () => void setupScreen());
  };

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row between' }, h('h1', { class: 't1' }, 'Practice'), h('span', { class: 'small muted' }, 'Any day, no pressure')),
    body,
    h('a', { class: 'quick-link', href: '#/practice?quick' }, icon('check', 16), h('span', { class: 'grow' }, 'Quick round: your mistakes and due words'), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
    levelled.length ? h('a', { class: 'quick-link', href: '#/practice?pack', 'data-testid': 'pack-link' }, icon('check', 16), h('span', { class: 'grow' }, `Pack questions: ${levelled.filter((it) => eligible(it, open)).length} open, up to ${LEVELS[open]}`), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')) : null,
    h('div', { class: 'bottom tabbed' }, note, startBtn)),
    tabbar());
}

/* ---------- runners ---------- */

async function runSelected(): Promise<void> {
  const [words, cards] = await Promise.all([all<Word>('words'), all<SrsCard>('srs')]);
  const card = new Map(cards.map((c) => [c.id, c]));
  const side = (w: Word) => ((card.get(w.id)?.rec.level ?? 0) >= 2 ? 'prod' : 'rec');
  const items = words.filter((w) => selected.has(w.id)).map((w) => wordItem(w, side(w), words)).slice(0, 50);
  selected.clear();
  if (!items.length) return setupScreen();
  runRound(items, 'Your words', () => go('#/words'));
}

/** The quick round: open mistakes first, then due words, else random words. */
async function runQuick(): Promise<void> {
  const [words, cards, mistakes] = await Promise.all([all<Word>('words'), all<SrsCard>('srs'), all<Mistake>('mistakes')]);
  const card = new Map(cards.map((c) => [c.id, c]));
  const side = (w: Word) => ((card.get(w.id)?.rec.level ?? 0) >= 2 ? 'prod' : 'rec');
  const due = words.filter((w) => { const c = card.get(w.id); return c && (isDue(c.rec) || (c.rec.level >= 2 && isDue(c.prod))); }).map((w) => wordItem(w, side(w), words));
  const fromMistakes = (await Promise.all(mistakes.map((m) => resolveItem(m.id)))).flatMap((r) => (r.item ? [r.item] : []));
  let items = [...fromMistakes, ...due];
  if (!items.length) items = shuffle(words).map((w) => wordItem(w, side(w), words));
  items = items.slice(0, 10);
  if (!items.length) { toast('Add some words first'); return go('#/words'); }
  runRound(items, 'Quick round', () => go('#/practice?quick'));
}

/** Questions from imported packs at the open level: C1 first, harder ones as accuracy rises. */
async function runPack(): Promise<void> {
  const [packs, attempts] = await Promise.all([loadPacks(), all<Attempt>('attempts')]);
  const index = itemIndex(packs);
  const { unlocked, lastSeen } = levelState(attempts, index);
  const pool = [...index.values()].filter((it) => rankOf(it) !== undefined && eligible(it, unlocked));
  const items = spreadKinds(pickByLevel(pool, unlocked, 10, lastSeen));
  if (!items.length) { toast('No pack questions yet. Import a pack in Settings.'); return go('#/practice'); }
  runRound(items, `Pack · up to ${LEVELS[unlocked]}`, () => go('#/practice?pack'));
}

function runRound(items: Item[], label: string, again: () => void): void {
  let i = 0, right = 0, xp = 0, coins = 0;
  const area = h('div', { class: 'stack grow' });
  const bar = h('i', {});
  mount(h('main', { class: 'screen session' },
    h('div', { class: 'top' }, h('button', { class: 'icon-btn', 'aria-label': 'Stop practice', onclick: () => { syncSoon(); go('#/practice'); } }, '✕'), h('div', { class: 'progress' }, bar), h('span', { class: 'chip' }, label)),
    area));

  const show = () => {
    bar.style.width = `${Math.round((i / items.length) * 100)}%`;
    if (i >= items.length) {
      syncSoon(); sound.done();
      void scorePage({ title: 'Practice done', correct: right, total: items.length, xp, coins, words: items.filter((x) => x.id.startsWith('word:')).length },
        () => go('#/'), [h('button', { class: 'btn ghost', onclick: again }, 'Another round')]).then((page) => area.replaceChildren(page));
      return;
    }
    renderItem(items[i], area, async (o) => {
      await recordAnswer(items[i], o.correct, o.how, o.given, false, o.overridden);
      if (o.correct) { right++; const r = await practiceReward(); xp += r.xp; coins += r.coins; }
    }, () => { i++; show(); });
  };
  show();
}

/** A writing task outside the programme: write, tick the checklist. No score. */
function runWriting(tasks: WritingPrompt[]): void {
  let at = Math.floor(Math.random() * tasks.length);
  const area = h('div', { class: 'stack grow' });
  mount(h('main', { class: 'screen session' },
    h('div', { class: 'top' }, h('button', { class: 'icon-btn', 'aria-label': 'Stop writing', onclick: () => void setupScreen() }, '✕'), h('span', { class: 'grow' }), h('span', { class: 'chip' }, 'Writing')),
    area));
  const show = () => {
    const w = tasks[at];
    const draftKey = `eq-draft-${w.id}`;
    const count = h('p', { class: 'small muted' });
    const done = h('button', { class: 'btn', onclick: async () => {
      localStorage.removeItem(draftKey);
      const r = await practiceReward(); syncSoon(); sound.done();
      toast(`Well done · +${r.xp} XP`, 2500);
      void setupScreen();
    } }, 'Done');
    const ta = h('textarea', { class: 'field', rows: 8, placeholder: 'Write here…', oninput: () => { localStorage.setItem(draftKey, ta.value); paintCount(); } });
    const words = () => ta.value.trim().split(/\s+/).filter(Boolean).length;
    const paintCount = () => { count.textContent = `${words()} words · aim ${w.targetWords[0]}–${w.targetWords[1]}`; done.disabled = words() < 20; };
    ta.value = localStorage.getItem(draftKey) ?? '';
    paintCount();
    area.replaceChildren(
      h('div', { class: 'intro stack' },
        h('div', { class: 'card stack' }, h('h2', {}, w.title), h('p', {}, w.task)),
        h('div', { class: 'how' }, h('span', { class: 'fb-label' }, 'What to do'), h('p', {}, 'Write at least 20 words. Then read your text against the checklist.'))),
      ta, count,
      h('div', { class: 'card stack' }, h('h3', {}, 'Check your text'), w.checklist.map((c) => h('label', { class: 'set' }, h('span', {}, c), h('input', { type: 'checkbox' })))),
      h('div', { class: 'bottom' }, done,
        tasks.length > 1 ? h('button', { class: 'btn ghost', onclick: () => { at = (at + 1) % tasks.length; show(); } }, 'Another task') : null));
  };
  show();
}
