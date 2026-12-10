import { describe, expect, it } from 'vitest';
import { pickWords, translateItem } from '../src/core/practice';
import { checkAnswer } from '../src/core/check';
import type { Mistake, SrsCard, Word } from '../src/core/types';

const w = (id: string, term: string, meaning: string, extra: Partial<Word> = {}): Word =>
  ({ id, term, meaning, tags: [], source: 'starter', createdAt: 1, updatedAt: 1, ...extra });
const words = [w('a', 'reliable', 'fiable'), w('b', 'to deal with', 'gérer'), w('c', 'eventually', 'finalement'), w('d', 'actually', 'en fait', { source: 'mine', createdAt: 9 })];

describe('translateItem', () => {
  it('FR → EN typed is a strict gap on the English term (production side)', () => {
    const it1 = translateItem(words[0], 'fr-en', 'type', words);
    expect(it1.id).toBe('word:a:prod');
    expect(it1.kind).toBe('gap');
    expect(checkAnswer(it1, 'reliable').result).toBe('correct');
    expect(checkAnswer(it1, 'reliabel').result).not.toBe('correct');
  });
  it('EN → FR typed is open: never auto-accepted on similarity (recognition side)', () => {
    const it1 = translateItem(words[0], 'en-fr', 'type', words);
    expect(it1.id).toBe('word:a:rec');
    expect(it1.kind).toBe('translate');
  });
  it('choices have 4 distinct options including the answer', () => {
    for (const dir of ['en-fr', 'fr-en'] as const) {
      const it1 = translateItem(words[1], dir, 'choices', words);
      expect(it1.kind).toBe('mcq');
      expect(new Set(it1.options).size).toBe(4);
      expect(it1.options).toContain(it1.answers[0]);
    }
  });
});

describe('pickWords', () => {
  const card = (id: string, seen: number, correct: number, level: number): SrsCard =>
    ({ id, ref: 'word', rec: { level, due: 0, seen, correct }, prod: { level: 0, due: 0, seen: 0, correct: 0 } } as SrsCard);
  it('mine keeps only your own words, recent sorts newest first', () => {
    expect(pickWords(words, new Map(), [], 'mine').map((x) => x.id)).toEqual(['d']);
    expect(pickWords(words, new Map(), [], 'recent')[0].id).toBe('d');
  });
  it('weak = open mistakes first, then low accuracy; unseen words are left out', () => {
    const cards = new Map([['b', card('b', 4, 1, 0)], ['c', card('c', 6, 6, 5)]]);
    const mistakes = [{ id: 'word:a:prod' } as Mistake];
    expect(pickWords(words, cards, mistakes, 'weak').map((x) => x.id)).toEqual(['a', 'b']);
  });
});
