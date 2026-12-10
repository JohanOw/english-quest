// The daily programme: step intro, items one by one, saved after every answer, exact resume.
import type { PlannedStep, SessionState } from '../core/types';
import { h, mount, sheet } from '../ui/dom';
import { speak, stopSpeaking, sound } from '../ui/audio';
import { renderItem } from '../engine/exercise';
import { finishStep, loadPacks, recordAnswer, resolveItem, saveSession, todaySession } from '../app/store';
import { go } from '../router';
import { syncSoon } from '../app/autosync';
import { stepArt, type StepArt } from '../art/steps';

const STEP_LABEL: Record<PlannedStep['kind'], string> = { warmup: 'Warm-up', expression: 'New expression', grammar: 'Grammar', input: 'Read & listen', faux: 'False friend', drill: 'Level drill', words: 'Your words', writing: 'Writing' };

async function introFor(step: PlannedStep): Promise<HTMLElement | null> {
  const packs = await loadPacks();
  const f = <T extends { id: string }>(list: T[]) => list.find((x) => x.id === step.ref);
  if (step.kind === 'expression') {
    const e = f(packs.flatMap((p) => p.expressions)); if (!e) return null;
    return h('div', { class: 'card stack' }, h('h2', {}, e.phrase), h('p', { class: 'muted' }, e.meaning),
      h('p', { class: 'context' }, e.example), e.note ? h('p', { class: 'small' }, e.note) : null,
      h('button', { class: 'btn small ghost speak', onclick: () => speak(e.example) }, '▶ Listen'));
  }
  if (step.kind === 'grammar') {
    const g = f(packs.flatMap((p) => p.grammar)); if (!g) return null;
    return h('div', { class: 'card stack' }, h('h2', {}, g.title), h('p', {}, g.rule));
  }
  if (step.kind === 'faux') {
    const x = f(packs.flatMap((p) => p.fauxAmis)); if (!x) return null;
    return h('div', { class: 'card stack' }, h('h2', {}, `${x.en} ≠ ${x.fr}`), h('p', {}, `“${x.en}” means: `, h('b', {}, x.means)));
  }
  if (step.kind === 'input') {
    const p = f(packs.flatMap((p) => p.passages)); if (!p) return null;
    if (p.type === 'listening') return h('div', { class: 'card stack' }, h('h2', {}, p.title), h('p', { class: 'muted' }, 'Listen first. You can play it again at any time.'),
      h('div', { class: 'row' }, h('button', { class: 'btn small speak', onclick: () => speak(p.text) }, '▶ Play'), h('button', { class: 'btn small ghost speak', onclick: () => speak(p.text, true) }, 'Slower')),
      h('details', {}, h('summary', { class: 'small muted' }, 'Show the text'), h('p', {}, p.text)));
    return h('div', { class: 'card stack' }, h('h2', {}, p.title), h('p', {}, p.text));
  }
  return null;
}

/** Reading and listening passages get their own picture. */
async function artFor(step: PlannedStep): Promise<StepArt> {
  if (step.kind !== 'input') return step.kind;
  const p = (await loadPacks()).flatMap((x) => x.passages).find((x) => x.id === step.ref);
  return p?.type === 'listening' ? 'listening' : 'reading';
}

/** One plain sentence per step: what the learner does in it. */
async function howTo(step: PlannedStep): Promise<string> {
  const n = step.itemIds.length;
  const q = `${n} question${n === 1 ? '' : 's'}`;
  switch (step.kind) {
    case 'warmup': return `${q} mixed from earlier days. Answer each one, then press Continue.`;
    case 'expression': return `Read the expression and its example. Then ${q} check that you can recognise and use it.`;
    case 'grammar': return `Read the rule. Then ${q}: spot the error, fill the gap or rewrite.`;
    case 'faux': return `A word that looks French but means something else. Then ${q} to fix it in memory.`;
    case 'drill': return `${q} from your question packs, mixed formats. They start at C1 and get harder as you answer well.`;
    case 'words': return `Your own words. See the meaning or a sentence, then choose or type the English word.`;
    case 'writing': return 'Write a short text (at least 20 words). There is no wrong answer here.';
    case 'input': {
      const packs = await loadPacks();
      const p = packs.flatMap((x) => x.passages).find((x) => x.id === step.ref);
      return p?.type === 'listening'
        ? `Press Play and listen to the whole recording. Then answer ${q} about it. You can play it again at any time.`
        : `Read the text. Then answer ${q} about it. The text stays above the questions.`;
    }
  }
}

/** Passages stay visible above the questions; other intros are shown once, before the first item. */
const keepIntro = (s: PlannedStep) => s.kind === 'input';

export async function sessionScreen(): Promise<void> {
  let s = await todaySession();
  if (s.done) return go('#/done');
  const host = h('div', { class: 'stack grow' });
  const bar = h('i', {});
  const label = h('span', { class: 'chip' });
  const exit = h('button', { class: 'icon-btn', 'aria-label': 'Leave the session', onclick: () => void leave() }, '✕');
  mount(h('main', { class: 'screen session' }, h('div', { class: 'top' }, exit, h('div', { class: 'progress', role: 'progressbar' }, bar), label), host));

  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.scrim')) void leave(); };
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', () => { document.removeEventListener('keydown', onKey); stopSpeaking(); }, { once: true });

  async function leave() {
    const r = await sheet('Take a break?', h('p', { class: 'muted' }, 'Your progress is saved. You will start again at this exact question.'),
      [{ label: 'Keep going', value: 'stay' }, { label: 'Leave for now', value: 'leave', kind: 'ghost' }]);
    if (r === 'leave') { syncSoon(); go('#/'); }
  }

  const totalItems = () => s.steps.reduce((n, st) => n + st.itemIds.length, 0);
  const doneItems = () => s.steps.slice(0, s.step).reduce((n, st) => n + st.itemIds.length, 0) + s.question;
  const paint = () => { bar.style.width = `${Math.round((doneItems() / Math.max(1, totalItems())) * 100)}%`; label.textContent = `${s.step + 1}/${s.steps.length}`; };

  async function showStep(withIntro: boolean): Promise<void> {
    // Resumed after the last answer of a step was saved but before Continue: move on instead of reading past the end.
    if (s.steps[s.step] && s.question >= s.steps[s.step].itemIds.length) {
      s = await finishStep(s);
      if (s.done) { sound.done(); syncSoon(); return go('#/done'); }
      return showStep(true);
    }
    paint();
    const step = s.steps[s.step];
    host.replaceChildren();
    const intro = await introFor(step);
    if (withIntro && s.question === 0 && (intro || step.kind === 'warmup' || step.kind === 'drill' || step.kind === 'words')) {
      host.append(h('div', { class: 'intro stack' },
        h('div', { class: 'row step-head' }, stepArt(await artFor(step)), h('p', { class: 'chip teal' }, STEP_LABEL[step.kind])),
        intro ?? h('div', { class: 'card' }, h('h2', {}, step.title)),
        h('div', { class: 'how' }, h('span', { class: 'fb-label' }, 'What to do'), h('p', {}, await howTo(step)))),
        h('div', { class: 'bottom' }, h('button', { class: 'btn', onclick: () => void showStep(false) }, 'Start')));
      return;
    }
    if (step.kind === 'writing') return writingStep(step);
    const res = await resolveItem(step.itemIds[s.question]);
    if (!res.item) { await next(); return; } // a word was deleted meanwhile: skip it
    const area = h('div', { class: 'stack grow' });
    if (keepIntro(step) && intro) host.append(h('details', { class: 'card', open: s.question === 0 }, h('summary', {}, step.title), intro));
    host.append(area);
    renderItem(res.item, area,
      async (o) => {
        const r = await recordAnswer(res.item!, o.correct, o.how, o.given, true, o.overridden);
        s = { ...s, xp: s.xp + r.xp, coins: s.coins + r.coins, total: s.total + 1, correct: s.correct + (o.correct ? 1 : 0), question: s.question + 1 };
        await saveSession(s);
        s = { ...s, question: s.question - 1 }; // stay on screen until Continue
      },
      () => void next());
  }

  async function next(): Promise<void> {
    s.question += 1;
    if (s.question < s.steps[s.step].itemIds.length) { await saveSession(s); return showStep(false); }
    s = await finishStep(s);
    if (s.done) { sound.done(); syncSoon(); return go('#/done'); }
    return showStep(true);
  }

  async function writingStep(step: PlannedStep): Promise<void> {
    const res = await resolveItem(step.itemIds[0]);
    const w = res.writing;
    if (!w) { s = await finishStep(s, true); return s.done ? go('#/done') : showStep(true); }
    const draftKey = `eq-draft-${w.id}`;
    const ta = h('textarea', { class: 'field', rows: 8, placeholder: 'Write here…', oninput: () => { localStorage.setItem(draftKey, ta.value); count.textContent = `${words()} words · aim ${w.targetWords[0]}–${w.targetWords[1]}`; } });
    ta.value = localStorage.getItem(draftKey) ?? '';
    const words = () => ta.value.trim().split(/\s+/).filter(Boolean).length;
    const count = h('p', { class: 'small muted' }, `${words()} words · aim ${w.targetWords[0]}–${w.targetWords[1]}`);
    const checks = w.checklist.map((c) => h('label', { class: 'set' }, h('span', {}, c), h('input', { type: 'checkbox' })));
    host.replaceChildren(
      h('p', { class: 'chip teal' }, 'Writing · optional'),
      h('div', { class: 'card stack' }, h('h2', {}, w.title), h('p', {}, w.task)),
      ta, count,
      h('div', { class: 'card stack' }, h('h3', {}, 'Check your text'), checks),
      h('div', { class: 'bottom' },
        h('button', { class: 'btn', onclick: async () => { if (words() < 20) return; localStorage.removeItem(draftKey); s = await finishStep(s); sound.done(); syncSoon(); go('#/done'); } }, 'Done'),
        h('button', { class: 'btn ghost', onclick: async () => { s = await finishStep(s, true); syncSoon(); go('#/done'); } }, 'Skip today')));
  }

  await showStep(true);
}

export type { SessionState };
