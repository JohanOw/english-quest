import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { planToday, itemIndex } from '../src/core/planner';
import { checkAnswer } from '../src/core/check';
import { newCard } from '../src/core/srs';
import type { Pack, Profile, Settings, Word } from '../src/core/types';

const pack = JSON.parse(readFileSync('public/packs/core-1.json', 'utf8')) as Pack;
const profile = (p: Partial<Profile> = {}): Profile => ({ id: 'me', xp: 0, coins: 0, daysDone: [], bonusWeeks: [], seen: { expressions: [], grammar: [], passages: [], faux: [], writing: [] }, tier: { grammar: 1, input: 1 }, programmeCount: 0, createdAt: 0, ...p });
const settings: Settings = { id: 'settings', sound: true, speechRate: 1, writing: 'alternate', backupReminderDays: 7 };
const words: Word[] = pack.words.map((w) => ({ id: w.id, term: w.term, meaning: w.meaning, example: w.example, tags: [], source: 'starter', createdAt: 0, updatedAt: 0 }));
const base = { packs: [pack], settings, mistakes: [], srs: [], words, now: Date.UTC(2026, 11, 10) };

describe('content pack quality gates', () => {
  const index = itemIndex([pack]);
  it('every item accepts each of its own answers', () => {
    for (const it of index.values()) for (const a of it.answers) expect(['correct'], `${it.id}: ${a}`).toContain(checkAnswer(it, a).result);
  });
  it('mcq / tfng answers are among the options; tapError answers are in the sentence', () => {
    for (const it of index.values()) {
      if (it.kind === 'mcq' || it.kind === 'tfng') expect(it.options, it.id).toContain(it.answers[0]);
      if (it.kind === 'tapError') expect(it.words!.map((w) => w.replace(/[^\w']/g, '')), it.id).toContain(it.answers[0]);
    }
  });
});

describe('planner', () => {
  it('day 1: 6 steps, reading, no writing; nothing unknown', () => {
    const steps = planToday({ ...base, profile: profile() });
    expect(steps.map((s) => s.kind)).toEqual(['warmup', 'expression', 'grammar', 'input', 'faux', 'words']);
    expect(steps[3].ref).toBe('rd-cafe');
    const index = itemIndex([pack]);
    for (const s of steps.filter((s) => s.kind !== 'words')) for (const id of s.itemIds) expect(index.has(id), id).toBe(true);
  });
  it('day 2: listening and a skippable writing step; next expression', () => {
    const steps = planToday({ ...base, profile: profile({ programmeCount: 1, seen: { expressions: ['ex-hang'], grammar: ['gr-perfect'], passages: ['rd-cafe'], faux: ['fa-actually'], writing: [] } }) });
    expect(steps.find((s) => s.kind === 'input')?.ref).toBe('ls-dentist');
    expect(steps.find((s) => s.kind === 'expression')?.ref).toBe('ex-page');
    expect(steps.at(-1)).toMatchObject({ kind: 'writing', skippable: true });
  });
  it('a mistake comes back in another format', () => {
    const steps = planToday({ ...base, profile: profile(), mistakes: [{ id: 'gr-makedo-3', itemKind: 'tapError', given: 'did', at: 1, fixed: 0 }] });
    const first = steps[0].itemIds;
    expect(first).not.toContain('gr-makedo-3');
    expect(first.some((id) => id.startsWith('gr-makedo-'))).toBe(true);
  });
  it('no format twice in a row inside the warm-up when avoidable', () => {
    const index = itemIndex([pack]);
    for (let d = 0; d < 6; d++) {
      const ids = planToday({ ...base, profile: profile({ programmeCount: d }) })[0].itemIds;
      const kinds = ids.map((id) => index.get(id)!.kind);
      const distinct = new Set(kinds).size;
      if (distinct > 1) for (let i = 1; i < kinds.length; i++) if (kinds[i] === kinds[i - 1]) expect(kinds.slice(i).every((k) => k === kinds[i])).toBe(true);
    }
  });
  it('due words come first and switch to production once recognised', () => {
    const c = newCard('w-tackle', 'word', 0);
    c.rec.level = 3;
    const steps = planToday({ ...base, profile: profile(), srs: [c] });
    expect(steps.find((s) => s.kind === 'words')!.itemIds[0]).toBe('word:w-tackle:prod');
  });
});

describe('warm-up variety', () => {
  it('mixes exercise kinds on every day', () => {
    for (let n = 0; n < 8; n++) {
      const plan = planToday({ ...base, profile: profile({ programmeCount: n }) });
      const kinds = plan.find((s) => s.kind === 'warmup')!.itemIds.map((id: string) => itemIndex([pack]).get(id)?.kind);
      expect(new Set(kinds).size, `day ${n}: ${kinds}`).toBeGreaterThan(1);
    }
  });
});
