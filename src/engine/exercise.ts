// Renders one exercise item and reports the outcome. Wording after a miss stays neutral and constructive.
import type { Item } from '../core/types';
import { checkAnswer, normalize, type Verdict } from '../core/check';
import type { AnswerHow } from '../core/progress';
import { h } from '../ui/dom';
import { speak, sound } from '../ui/audio';
import { fullSentence, OVERRIDE_KINDS, placeholderFor, sentenceText } from '../core/feedback';

export interface Outcome { correct: boolean; how: AnswerHow; given: string; /** Pressed "I was right" after an automatic miss. */ overridden?: boolean }

const NOT_YET = ['Not quite yet', 'Close, here is the form', 'Good try, here is the answer', 'Almost, one more look'];
const pick = (a: string[], id: string) => a[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % a.length];
const GOOD = ['Nice', 'Correct', 'Well done', 'Exactly', 'Spot on'];

/** One plain instruction per format, always shown above the question. */
export const TASK: Record<Item['kind'], string> = {
  mcq: 'Choose the best answer.',
  tfng: 'Does the text say this? True, False, or Not given (the text does not say).',
  tapError: 'One word is wrong. Tap it.',
  gap: 'Type the missing word or words.',
  rewrite: 'Rewrite the sentence as asked. Keep the same meaning.',
  translate: 'Translate into English. Several answers can be right.',
  listenGap: 'Press Play, listen, then type the missing word.',
  writing: 'Write your answer.',
};
const contextLabel = (it: Item) => (it.kind === 'tfng' ? 'Statement' : it.kind === 'translate' ? 'In French' : 'The sentence');

const promptFor = (it: Item) =>
  it.kind === 'gap' && it.prompt.includes('___')
    ? h('p', { class: 'prompt' }, it.prompt.split('___').flatMap((part, i) => (i ? [h('span', { class: 'chip teal' }, '___'), part] : [part])))
    : h('p', { class: 'prompt' }, it.prompt);

/**
 * Mounts the item into `host`. `onDone` fires when the learner presses Continue,
 * after the feedback card, so the answer is saved before moving on.
 */
export function renderItem(it: Item, host: HTMLElement, onAnswer: (o: Outcome) => Promise<void> | void, onContinue: () => void): void {
  host.replaceChildren();
  const body = h('div', { class: 'stack' });
  const feedback = h('div', { 'aria-live': 'polite' });
  const checkBtn = h('button', { class: 'btn', disabled: true }, 'Check');
  const bottom = h('div', { class: 'bottom' }, feedback, checkBtn);
  host.append(body, bottom);

  let value = '';
  let finished = false;
  const setValue = (v: string) => { value = v; checkBtn.disabled = !v.trim(); };

  const lockBody = () => {
    body.querySelectorAll('button, input, textarea').forEach((el) => ((el as HTMLButtonElement).disabled = true));
    body.querySelectorAll('.speak').forEach((el) => ((el as HTMLButtonElement).disabled = false));
  };
  const finish = async (o: Outcome, card: HTMLElement) => {
    finished = true;
    feedback.replaceChildren(card);
    lockBody();
    await onAnswer(o);
    checkBtn.textContent = 'Continue';
    checkBtn.disabled = false;
    checkBtn.onclick = onContinue;
    checkBtn.focus();
  };
  /**
   * A typed answer marked wrong can be contested by the learner, never by the app. The result is therefore
   * recorded only when they press Continue (as a miss) or "I was right" (as correct, flagged overridden).
   */
  const finishContestable = (given: string, card: HTMLElement) => {
    finished = true;
    let saved = false;
    const save = async (o: Outcome) => { if (saved) return; saved = true; await onAnswer(o); };
    const mine = h('button', { class: 'btn small ghost', onclick: async () => {
      if (saved) return;
      mine.disabled = true;
      sound.good();
      feedback.replaceChildren(overrideCard());
      await save({ correct: true, how: 'self', given, overridden: true });
    } }, 'I was right');
    card.append(h('div', { class: 'fb-override' }, mine));
    feedback.replaceChildren(card);
    lockBody();
    checkBtn.textContent = 'Continue';
    checkBtn.disabled = false;
    checkBtn.onclick = async () => { checkBtn.disabled = true; await save({ correct: false, how: 'auto', given }); onContinue(); };
    checkBtn.focus();
  };

  const explain = it.explain || it.trap || it.tip
    ? h('div', { class: 'stack', style: 'gap:6px' },
        it.explain ? h('div', { class: 'fb-why' }, h('span', { class: 'fb-label' }, 'Why'), h('span', {}, it.explain)) : null,
        it.trap ? h('div', { class: 'fb-why fb-trap' }, h('span', { class: 'fb-label' }, 'Watch for'), h('span', {}, it.trap)) : null,
        it.tip ? h('div', { class: 'fb-why fb-tip' }, h('span', { class: 'fb-label' }, 'Tip'), h('span', {}, it.tip)) : null)
    : null;
  /** The full correct sentence in context (fixed word highlighted for tapError), so the whole form is seen and can be heard. */
  const sentenceRow = (answer: string) => {
    const parts = fullSentence(it, answer);
    if (!parts) return null;
    const text = sentenceText(parts);
    const spans = parts.flatMap((p, i) => [i ? ' ' : '', p.fixed ? h('mark', { class: 'fix' }, p.t) : p.wrong ? h('mark', { class: 'wrongword' }, p.t) : p.t]);
    return h('div', { class: 'fb-sentence' }, h('span', { class: 'grow' }, ...spans), h('button', { class: 'btn small ghost speak', 'aria-label': 'Listen to the sentence', onclick: () => speak(text) }, '▶'));
  };
  const goodCard = (extra?: string) => h('div', { class: 'feedback good' }, h('strong', {}, pick(GOOD, it.id + value)), extra ? h('span', {}, extra) : null, sentenceRow(it.answers[0]), explain);
  /** After "I was right": neutral, no praise and no blame. */
  const overrideCard = () => h('div', { class: 'feedback self' }, h('strong', {}, 'Counted as correct'), h('span', { class: 'small muted' }, 'Noted as your call. Check the form below once.'),
    h('div', { class: 'fb-pair' }, h('span', { class: 'fb-label' }, 'Accepted'), h('b', {}, it.answers[0])), sentenceRow(it.answers[0]), explain);
  const warmCard = (expected: string, accepted?: string[]) => h('div', { class: 'feedback warm' }, h('strong', {}, pick(NOT_YET, it.id)),
    value.trim() ? h('div', { class: 'fb-pair' }, h('span', { class: 'fb-label' }, 'You'), h('span', { class: 'fb-given' }, value)) : null,
    it.kind === 'tapError'
      ? h('div', { class: 'fb-pair' }, h('span', { class: 'fb-label' }, 'Wrong word'), h('b', {}, expected))
      : h('div', { class: 'fb-pair' }, h('span', { class: 'fb-label' }, 'Answer'), h('b', {}, expected)),
    accepted && accepted.length > 1 && (it.kind === 'translate' || it.kind === 'rewrite' || it.kind === 'gap')
      ? h('div', { class: 'fb-pair' }, h('span', { class: 'fb-label' }, 'Also accepted'), h('span', {}, accepted.slice(1, 5).join(' / '))) : null,
    sentenceRow(expected), explain);

  const decide = async (v: Verdict) => {
    if (v.result === 'correct') { sound.good(); return finish({ correct: true, how: 'auto', given: value }, goodCard()); }
    if (v.result === 'typo') { sound.good(); return finish({ correct: true, how: 'typo', given: value }, goodCard(`Accepted. Spelling: ${v.matched}`)); }
    if (v.result === 'wrong') {
      sound.soft(); markOptions(v.expected);
      if (OVERRIDE_KINDS.includes(it.kind)) return finishContestable(value, warmCard(v.expected, v.accepted));
      return finish({ correct: false, how: 'auto', given: value }, warmCard(v.expected, v.accepted));
    }
    // Unsure: show model answers, the learner decides honestly.
    const card = h('div', { class: 'feedback self' },
      h('strong', {}, 'Compare with these answers'),
      h('ul', { class: 'small' }, v.models.slice(0, 3).map((m) => h('li', {}, m))),
      explain,
      h('span', { class: 'small muted' }, 'Same meaning and correct English? You decide.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small grow', onclick: () => { sound.good(); void finish({ correct: true, how: 'self', given: value }, goodCard('Counted as correct.')); } }, 'Mine is right'),
        h('button', { class: 'btn small ghost grow', onclick: () => { sound.soft(); void finish({ correct: false, how: 'self', given: value }, warmCard(v.models[0])); } }, 'Not yet')));
    feedback.replaceChildren(card);
    checkBtn.hidden = true;
    body.querySelectorAll('input, textarea').forEach((el) => ((el as HTMLInputElement).disabled = true));
    const restore = () => { checkBtn.hidden = false; };
    card.querySelectorAll('button').forEach((b) => b.addEventListener('click', restore));
  };

  const markOptions = (expected: string) => {
    body.querySelectorAll<HTMLElement>('[data-v]').forEach((el) => {
      const v = el.dataset.v!;
      if (normalize(v) === normalize(expected)) el.classList.add('good');
      else if (v === value) el.classList.add('bad');
    });
  };

  checkBtn.onclick = () => { if (!finished && value.trim()) void decide(checkAnswer(it, value)); };

  body.append(h('p', { class: 'task' }, it.task ?? TASK[it.kind]), promptFor(it));
  const nudge = it.tip || it.hint;
  if (nudge && it.kind !== 'writing') {
    const reveal = h('div', { class: 'fb-why fb-tip tip-open', hidden: true }, h('span', { class: 'fb-label' }, 'Tip'), h('span', {}, nudge));
    const tipBtn = h('button', { class: 'btn small ghost tip-btn', 'aria-expanded': 'false', onclick: () => { reveal.hidden = false; tipBtn.hidden = true; } }, 'Tip');
    body.append(tipBtn, reveal);
  }

  switch (it.kind) {
    case 'mcq':
    case 'tfng': {
      if (it.context) body.append(h('p', { class: 'context', 'data-label': contextLabel(it) }, it.context));
      const opts = h('div', { class: 'options', role: 'radiogroup' });
      for (const o of it.options ?? []) {
        const b = h('button', { class: 'opt', 'data-v': o, role: 'radio', 'aria-checked': 'false', onclick: () => {
          opts.querySelectorAll('.opt').forEach((x) => { x.classList.remove('sel'); x.setAttribute('aria-checked', 'false'); });
          b.classList.add('sel'); b.setAttribute('aria-checked', 'true'); setValue(o);
        } }, o);
        opts.append(b);
      }
      body.append(opts);
      break;
    }
    case 'tapError': {
      const words = h('div', { class: 'words' });
      for (const w of it.words ?? []) {
        const clean = w.replace(/[^\w'-]/g, '');
        const b = h('button', { class: 'word', 'data-v': clean, onclick: () => { words.querySelectorAll('.word').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); setValue(clean); } }, w);
        words.append(b);
      }
      body.append(words);
      break;
    }
    default: {
      if (it.kind === 'listenGap') {
        body.append(h('div', { class: 'row' },
          h('button', { class: 'btn small speak', onclick: () => speak(it.context ?? '') }, '▶ Play'),
          h('button', { class: 'btn small ghost speak', onclick: () => speak(it.context ?? '', true) }, 'Slower')));
      } else if (it.context) body.append(h('p', { class: 'context', 'data-label': contextLabel(it) }, it.context));
      const long = it.kind === 'rewrite' || it.kind === 'translate';
      const field = long
        ? h('textarea', { class: 'field', rows: 3, placeholder: placeholderFor(it.kind), autocapitalize: 'sentences', spellcheck: false, oninput: (e: Event) => setValue((e.target as HTMLTextAreaElement).value) })
        : h('input', { class: 'field', placeholder: placeholderFor(it.kind), autocapitalize: 'off', autocomplete: 'off', spellcheck: false, oninput: (e: Event) => setValue((e.target as HTMLInputElement).value),
            onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') checkBtn.click(); } });
      body.append(field);
      if (long) body.append(h('p', { class: 'small muted' }, 'Tip: tap the microphone on your keyboard to say it out loud.'));
      setTimeout(() => field.focus(), 50);
    }
  }
}
