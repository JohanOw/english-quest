import { describe, expect, it } from 'vitest';
import { parseStudioReply, studioPack, studioRequest } from '../src/core/studio';

const ctx = { level: 3, words: [{ term: 'cut corners', meaning: 'bâcler' }], mistakes: [{ prompt: 'I ___ here since May.', given: 'am', expected: 'have been', kind: 'gap' as const }], count: 10 };

describe('studio requests', () => {
  it('include context and ask for JSON only', () => {
    const m = studioRequest('mistakes', ctx);
    expect(m).toContain('he wrote: "am"');
    expect(m).toContain('"eqStudio":1');
    expect(studioRequest('vocab', ctx)).toContain('cut corners');
    expect(studioRequest('writing', { ...ctx, count: 3, focus: 'job interview' })).toContain('job interview');
  });
});

describe('studio replies', () => {
  const good = JSON.stringify({ eqStudio: 1, title: 'Present perfect', rule: 'since + start point', items: [
    { kind: 'mcq', prompt: 'I ___ here since May.', options: ['work', 'have worked'], answers: ['have worked'] },
    { kind: 'gap', prompt: 'She has ___ there for years.', answers: ['lived'] },
    { kind: 'tapError', prompt: 'Tap the wrong word.', words: ['I', 'am', 'here', 'since', 'May.'], answers: ['am'] },
    { kind: 'mcq', prompt: 'x ___', options: ['a', 'b'], answers: ['c'] },
    { kind: 'gap', prompt: 'no gap here', answers: ['x'] },
    { kind: 'translate', prompt: 'Translate.', answers: ['Hi'] },
    { kind: 'boom', prompt: 'x', answers: ['x'] },
  ], writing: [{ title: 'Email', task: 'Write to your manager.', targetWords: [60, 120], checklist: ['greeting'] }] });

  it('keeps valid rows and explains each rejected one', () => {
    const p = parseStudioReply(`Here you go:\n${good}\nEnjoy`, 1000);
    expect(p.items.map((i) => i.kind)).toEqual(['mcq', 'gap', 'tapError']);
    expect(p.writing).toHaveLength(1);
    expect(p.rejected).toHaveLength(4);
    expect(p.rejected.join(' ')).toMatch(/not one of the options/);
    expect(new Set([...p.items, ...p.writing].map((x) => x.id)).size).toBe(4);
  });
  it('wraps into a pack with grammar and writing', () => {
    const pack = studioPack(parseStudioReply(good, 1000), 1000);
    expect(pack.id).toMatch(/^studio-/);
    expect(pack.grammar[0].items).toHaveLength(3);
    expect(pack.writing).toHaveLength(1);
  });
  it('refuses foreign or broken JSON', () => {
    expect(() => parseStudioReply('{"items":[]}')).toThrow(/eqStudio/);
    expect(() => parseStudioReply('{oops')).toThrow();
    expect(() => parseStudioReply('{"eqStudio":1,"items":[{"kind":"gap","prompt":"no","answers":["x"]}]}')).toThrow(/Nothing valid/);
  });
});
