import { describe, expect, it } from 'vitest';
import { checkAnswer, normalize, isTypo } from '../src/core/check';
import type { Item } from '../src/core/types';

const item = (p: Partial<Item>): Item => ({ id: 't', kind: 'gap', prompt: '', answers: [], ...p });

describe('normalize', () => {
  it('ignores case, curly apostrophes, final punctuation and contractions', () => {
    expect(normalize('  I Don’t   know. ')).toBe('i do not know');
    expect(normalize("can't")).toBe(normalize('cannot'));
    expect(normalize('can not')).toBe('cannot');
  });
});

describe('checkAnswer', () => {
  it('accepts listed alternatives', () => {
    const it1 = item({ kind: 'translate', answers: ['I have been working here for two years', "I've worked here for two years"] });
    expect(checkAnswer(it1, "I've worked here for two years.").result).toBe('correct');
  });

  it('never accepts a different word that only looks similar', () => {
    const g = item({ kind: 'gap', answers: ['lose'], options: ['loose'] });
    expect(checkAnswer(g, 'loose').result).toBe('wrong');
    // gap items test the form itself: no typo tolerance at all
    expect(checkAnswer(item({ kind: 'gap', answers: ['accommodation'] }), 'accomodation').result).toBe('wrong');
    expect(checkAnswer(item({ kind: 'gap', answers: ['went'] }), 'gone').result).toBe('wrong');
  });

  it('tolerates one slip on a long word in a translation, but not on short words', () => {
    const t = item({ kind: 'translate', answers: ['the meeting was postponed'] });
    expect(checkAnswer(t, 'the meeting was postponned').result).toBe('typo');
    expect(checkAnswer(t, 'the meating was postponed').result).toBe('typo'); // "meeting" is 7 letters: one slip accepted
    const s = item({ kind: 'translate', answers: ['she has left'] });
    expect(checkAnswer(s, 'she has lift').result).toBe('unsure'); // short word: not a typo, user decides
  });

  it('two slips are never a typo', () => {
    expect(isTypo('the meating was postponned', 'the meeting was postponed')).toBe(false);
  });

  it('open answers that match nothing go to self-assessment, never to wrong', () => {
    const r = item({ kind: 'rewrite', answers: ['Despite the rain, we went out'] });
    const v = checkAnswer(r, 'Even though it was raining, we went out');
    expect(v.result).toBe('unsure');
  });

  it('closed answers that match nothing are wrong, with the expected answer', () => {
    const m = item({ kind: 'mcq', options: ['make', 'do'], answers: ['make'] });
    expect(checkAnswer(m, 'do')).toEqual({ result: 'wrong', expected: 'make' });
  });
});
