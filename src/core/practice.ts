// Practice drill builders (pure, tested): translate items and word filters.
import type { Item, Mistake, SrsCard, Word } from './types';

export type Direction = 'en-fr' | 'fr-en' | 'mix';
export type Answer = 'choices' | 'type';
export type Filter = 'all' | 'weak' | 'recent' | 'mine';

export const shuffle = <T,>(a: T[]) => a.map((v) => ({ v, k: Math.random() })).sort((x, y) => x.k - y.k).map((x) => x.v);
const dedupe = (a: string[]) => [...new Set(a)];

/**
 * One translate item. Ids stay `word:<id>:rec|prod` so answers feed the same spaced repetition:
 * EN → FR = recognition, FR → EN = production. French typed answers are open (you compare and decide);
 * English typed answers are checked strictly, like any gap.
 */
export function translateItem(w: Word, dir: 'en-fr' | 'fr-en', answer: Answer, words: Word[]): Item {
  const others = shuffle(words.filter((o) => o.id !== w.id && o.term !== w.term && o.meaning !== w.meaning)).slice(0, 3);
  if (dir === 'en-fr') {
    return answer === 'choices'
      ? { id: `word:${w.id}:rec`, kind: 'mcq', prompt: `“${w.term}” in French?`, context: w.example, options: shuffle(dedupe([w.meaning, ...others.map((o) => o.meaning)])), answers: [w.meaning] }
      : { id: `word:${w.id}:rec`, kind: 'translate', task: 'Answer in French, then compare.', prompt: `Say “${w.term}” in French.`, answers: [w.meaning], explain: w.example };
  }
  return answer === 'choices'
    ? { id: `word:${w.id}:prod`, kind: 'mcq', prompt: `“${w.meaning}” in English?`, options: shuffle(dedupe([w.term, ...others.map((o) => o.term)])), answers: [w.term], explain: w.example }
    : { id: `word:${w.id}:prod`, kind: 'gap', task: 'Type the English word or expression.', prompt: `Type the English for “${w.meaning}”.`, answers: [w.term], explain: w.example };
}

/** Words for the chosen filter, best candidates first. */
export function pickWords(words: Word[], cards: Map<string, SrsCard>, mistakes: Mistake[], filter: Filter): Word[] {
  if (filter === 'mine') return shuffle(words.filter((w) => w.source === 'mine'));
  if (filter === 'recent') return [...words].sort((a, b) => b.createdAt - a.createdAt);
  if (filter === 'weak') {
    const missed = new Set(mistakes.filter((m) => m.id.startsWith('word:')).map((m) => m.id.split(':')[1]));
    const score = (w: Word) => {
      if (missed.has(w.id)) return -1;
      const c = cards.get(w.id);
      if (!c || !(c.rec.seen + c.prod.seen)) return 99; // never practised: not "weak" yet
      const seen = c.rec.seen + c.prod.seen, ok = c.rec.correct + c.prod.correct;
      return ok / Math.max(1, seen); // accuracy
    };
    // Weak = an open mistake, or under 75% right so far. Lowest first.
    return words.map((w) => ({ w, s: score(w) })).filter((x) => x.s < 0.75).sort((a, b) => a.s - b.s).map((x) => x.w);
  }
  return shuffle(words);
}
