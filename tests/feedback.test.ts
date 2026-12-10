import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb } from './helpers';
import { fullSentence, OVERRIDE_KINDS, placeholderFor, sentenceText, tapErrorParts } from '../src/core/feedback';
import { recordAnswer } from '../src/app/store';
import { all } from '../src/db/idb';
import type { Attempt, Item } from '../src/core/types';

const tap: Item = { id: 't1', kind: 'tapError', prompt: 'Tap the wrong word.', words: ["I'd", 'have', 'booked', 'if', 'I', 'would', 'have', 'known', 'about', 'the', 'delay.'], answers: ['would'], corrected: "I'd have booked if I had known about the delay." };

describe('feedback sentence', () => {
  it('tapError shows the full corrected sentence with the changed words flagged', () => {
    const parts = tapErrorParts(tap);
    expect(sentenceText(parts)).toBe("I'd have booked if I had known about the delay.");
    expect(parts.filter((p) => p.fixed).map((p) => p.t)).toEqual(['had']);
    expect(sentenceText(fullSentence(tap, 'would')!)).toBe("I'd have booked if I had known about the delay.");
  });
  it('flags every changed word, including two edits in one sentence', () => {
    const it2: Item = { ...tap, words: ['Do', 'you', 'know', 'what', 'time', 'does', 'the', 'train', 'leave?'], answers: ['does'], corrected: 'Do you know what time the train leaves?' };
    const parts = tapErrorParts(it2);
    expect(sentenceText(parts)).toBe('Do you know what time the train leaves?');
    expect(parts.filter((p) => p.fixed).map((p) => p.t)).toEqual(['leaves?']);
  });
  it('without a corrected sentence the wrong word is flagged, never silently replaced', () => {
    const { corrected: _c, ...noFix } = tap;
    expect(tapErrorParts(noFix as Item).filter((p) => p.wrong).map((p) => p.t)).toEqual(['would']);
  });
  it('gap and mcq put the answer in the sentence, dropping a leading instruction', () => {
    const gap: Item = { id: 'g', kind: 'gap', prompt: "Type the missing word or words. If he hadn't left, he ___ be here.", answers: ["wouldn't"] };
    expect(sentenceText(fullSentence(gap, "wouldn't")!)).toBe("If he hadn't left, he wouldn't be here.");
    const mcq: Item = { id: 'm', kind: 'mcq', prompt: 'She is ___ of the team.', options: ['a', 'b'], answers: ['b'] };
    expect(sentenceText(fullSentence(mcq, 'b')!)).toBe('She is b of the team.');
    const tf: Item = { id: 'f', kind: 'tfng', prompt: 'x', options: ['True', 'False', 'Not given'], answers: ['True'] };
    expect(fullSentence(tf, 'True')).toBeNull();
  });
  it('listenGap shows the heard sentence', () => {
    const lg: Item = { id: 'l', kind: 'listenGap', prompt: 'Type the missing word.', context: 'She left early.', answers: ['early'] };
    expect(sentenceText(fullSentence(lg, 'early')!)).toBe('She left early.');
  });
});

describe('placeholders', () => {
  it('fit the kind', () => {
    expect(placeholderFor('translate')).toBe('Type it in English');
    expect(placeholderFor('rewrite')).toBe('Rewrite the sentence');
    expect(placeholderFor('gap')).toBe('Type the missing word');
    expect(placeholderFor('listenGap')).toBe('Type the missing word');
  });
});

describe('"I was right"', () => {
  it('is offered on typed kinds only', () => {
    expect([...OVERRIDE_KINDS].sort()).toEqual(['gap', 'listenGap', 'rewrite', 'translate']);
    for (const k of ['mcq', 'tfng', 'tapError'] as const) expect(OVERRIDE_KINDS).not.toContain(k);
  });
  describe('attempts', () => {
    beforeEach(() => {
      freshDb();
      // Shipped packs are fetched by URL: serve an empty pack so recordAnswer can run offline.
      vi.stubGlobal('fetch', async () => ({ json: async () => ({ id: 'core-1', title: 't', version: 1, items: [], words: [], expressions: [], grammar: [], fauxAmis: [], passages: [], writing: [], tips: [] }) }));
    });
    const gap: Item = { id: 'g1', kind: 'gap', prompt: 'a ___ b', answers: ['x'], strict: true };
    it('records the flag and counts as correct', async () => {
      const r = await recordAnswer(gap, true, 'self', 'y', true, true);
      const a = (await all<Attempt>('attempts'))[0];
      expect(a.overridden).toBe(true);
      expect(a.correct).toBe(true);
      expect(r.xp).toBeGreaterThan(0);
    });
    it('a normal answer carries no flag', async () => {
      await recordAnswer(gap, false, 'auto', 'y');
      expect((await all<Attempt>('attempts'))[0].overridden).toBeUndefined();
    });
  });
});

describe('shipped pack', () => {
  it('every tapError item carries a corrected sentence that differs from the original', async () => {
    const { readFileSync } = await import('node:fs');
    const pack = JSON.parse(readFileSync('public/packs/core-1.json', 'utf8'));
    const taps: Item[] = [];
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === 'object') { if ((o as Item).kind === 'tapError') taps.push(o as Item); Object.values(o).forEach(walk); }
    };
    walk(pack);
    expect(taps.length).toBeGreaterThan(0);
    for (const it of taps) {
      expect(it.corrected, it.id).toBeTruthy();
      expect(it.corrected, it.id).not.toBe(it.words!.join(' '));
      expect(sentenceText(tapErrorParts(it)), it.id).toBe(it.corrected); // pure deletions flag nothing, the sentence is still complete
    }
  });
});
