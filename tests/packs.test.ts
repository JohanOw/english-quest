import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { all, put } from '../src/db/idb';
import { importPack, importedPacks, parsePackText, PackError, PACK_FORMAT } from '../src/core/packs';
import { buildBackup, restoreBackup } from '../src/data/backup';
import { checkAnswer } from '../src/core/check';
import { itemIndex, levelItems, planToday } from '../src/core/planner';
import { eligible, levelState, pickByLevel } from '../src/core/levels';
import type { Attempt, Item, Pack, PackRecord, Profile, Settings, Word } from '../src/core/types';

// Invented, generic fixtures only.
const mk = (id: string, level: Item['level'], extra: Partial<Item> = {}): Item => ({
  id, kind: 'mcq', prompt: `Pick the colour ${id}`, options: ['red', 'blue', 'green', 'pink'], answers: ['blue'], level, strict: true, ...extra,
});
const demo = (over: Partial<Pack> = {}): Pack => ({
  id: 'demo-pack', version: 1, title: 'Demo', expressions: [], grammar: [], fauxAmis: [], warmups: [], writing: [],
  passages: [{ id: 'g1', title: 'T', topic: 'daily', items: [mk('a1', 'C1'), mk('a2', 'C2'), mk('a3', 'C1', { tipId: 't1' }), mk('a4', 'C2++', { trap: 'Watch the colour.' })] } as never],
  drills: [mk('d1', 'C1'), mk('d2', 'C1'), mk('d3', 'C2'), mk('d4', 'C2++', { trap: 'Mind the trap.' })],
  words: [{ id: 'w-demo-1', term: 'to demo', meaning: 'montrer', topic: 'daily', source: 'own' } as never],
  tips: [{ id: 't1', tip: 'Read all options first.' }], ...over,
});
const file = (p: Pack) => JSON.stringify({ format: PACK_FORMAT, schema: 1, pack: p });

describe('pack import', () => {
  beforeEach(freshDb);

  it('imports twice without duplicating anything', async () => {
    const a = await importPack(file(demo()));
    expect(a).toMatchObject({ items: 8, wordsAdded: 1, replaced: false });
    const b = await importPack(file(demo()));
    expect(b).toMatchObject({ items: 8, wordsAdded: 0, replaced: true });
    expect((await importedPacks()).length).toBe(1);
    expect((await all<Word>('words')).length).toBe(1);
  });

  it('keeps the learner version of a word that already exists', async () => {
    await put<Word>('words', { id: 'w-demo-1', term: 'to demo', meaning: 'my own note', tags: [], source: 'mine', createdAt: 1, updatedAt: 1 });
    await importPack(file(demo()));
    expect((await all<Word>('words'))[0].meaning).toBe('my own note');
  });

  it('an updated file replaces the stored pack', async () => {
    await importPack(file(demo()));
    await importPack(file(demo({ version: 2, title: 'Demo v2' })));
    const rows = await importedPacks();
    expect(rows.length).toBe(1);
    expect(rows[0].data!.title).toBe('Demo v2');
  });

  it('is part of the backup and survives a restore', async () => {
    await importPack(file(demo()));
    const b = await buildBackup('test');
    expect((b.stores.packs as PackRecord[]).some((r) => r.id === 'demo-pack')).toBe(true);
    await restoreBackup(b);
    expect((await importedPacks()).length).toBe(1);
  });

  it('drops bad items with a reason and refuses bad files', () => {
    const p = demo();
    p.drills = [mk('x1', 'C1', { answers: ['purple'] }), mk('x2', 'C9' as never), mk('d1', 'C1'), mk('d1', 'C1'), mk('x3', 'C1', { kind: 'gap', prompt: 'no blank here', options: undefined })];
    const r = parsePackText(file(p));
    expect(r.pack.drills!.map((i) => i.id)).toEqual(['d1']);
    expect(r.dropped.length).toBe(4);
    expect(() => parsePackText('nope')).toThrow(PackError);
    expect(() => parsePackText(JSON.stringify({ format: 'other', schema: 1, pack: p }))).toThrow(PackError);
    expect(() => parsePackText(file(demo({ id: 'core-1' })))).toThrow(PackError);
    expect(() => parsePackText(file(demo({ id: 'studio-x' })))).toThrow(PackError);
  });

  it('removes a tip link that points nowhere', () => {
    const r = parsePackText(file(demo({ tips: [] })));
    expect(r.pack.passages[0].items.find((i) => i.id === 'a3')!.tipId).toBeUndefined();
    expect(r.dropped.some((d) => d.includes('tip link'))).toBe(true);
  });
});

describe('strict checking', () => {
  const gap: Item = { id: 's1', kind: 'gap', prompt: 'He ___ home.', answers: ['went', 'has gone'], strict: true };
  const tr: Item = { id: 's2', kind: 'translate', prompt: 'Translate', context: 'Il pleut.', answers: ['It is raining.'], strict: true };
  it('accepts only listed answers', () => {
    expect(checkAnswer(gap, 'went').result).toBe('correct');
    expect(checkAnswer(gap, 'has gone').result).toBe('correct');
    expect(checkAnswer(gap, 'goed')).toMatchObject({ result: 'wrong', accepted: ['went', 'has gone'] });
  });
  it('gives no typo tolerance and no self-assessment', () => {
    expect(checkAnswer(tr, 'It is raining').result).toBe('correct');
    expect(checkAnswer(tr, 'It is rainin').result).toBe('wrong');
    expect(checkAnswer(tr, 'It rains.').result).toBe('wrong');
  });
});

const att = (id: string, ok: boolean, at: number): Attempt => ({ id: `${id}-${at}`, itemId: id, kind: 'mcq', correct: ok, how: 'auto', at });

describe('level progression', () => {
  const p = demo();
  const index = itemIndex([p]);
  const many = (id: string, n: number, okEvery: number) => Array.from({ length: n }, (_, i) => att(id, (i + 1) % okEvery !== 0 || okEvery === 0, i + 1));
  it('starts at C1 and keeps harder levels closed', () => {
    const s = levelState([], index);
    expect(s.unlocked).toBe(0);
    expect(eligible(index.get('d3')!, 0)).toBe(false);
    expect(eligible(index.get('d1')!, 0)).toBe(true);
  });
  it('opens C2 after 10 good C1 answers, not after weak ones', () => {
    expect(levelState(many('d1', 10, 0), index).unlocked).toBe(1);
    expect(levelState(many('d1', 10, 2), index).unlocked).toBe(0);
    expect(levelState(many('d1', 9, 0), index).unlocked).toBe(0);
  });
  it('holds trap items until the top level is open', () => {
    expect(eligible(index.get('d4')!, 2)).toBe(false);
    expect(eligible(index.get('d4')!, 3)).toBe(true);
  });
  it('picks mostly the open level and never a closed one', () => {
    const pool = [...index.values()].filter((i) => eligible(i, 1));
    const out = pickByLevel(pool, 1, 4, new Map());
    expect(out.every((i) => i.level === 'C1' || i.level === 'C2')).toBe(true);
    expect(out.length).toBe(4);
  });
  it('a container pads up to three questions with the lowest levels', () => {
    const items = index.get('a1') ? p.passages[0].items : [];
    const out = levelItems(items, 0);
    expect(out.length).toBeGreaterThanOrEqual(3);
    expect(out.some((i) => i.trap)).toBe(false);
  });
});

describe('planner with imported packs', () => {
  const profile: Profile = { id: 'me', xp: 0, coins: 0, daysDone: [], bonusWeeks: [], seen: { expressions: [], grammar: [], passages: [], faux: [], writing: [] }, tier: { grammar: 1, input: 1 }, programmeCount: 0, createdAt: 0 };
  const settings: Settings = { id: 'settings', sound: true, speechRate: 1, writing: 'alternate', backupReminderDays: 7 };
  const run = (attempts: Attempt[]) => planToday({ packs: [demo()], profile, settings, mistakes: [], srs: [], words: [], attempts, now: 0 });
  it('adds a level drill with C1 only for a fresh profile', () => {
    const drill = run([]).find((s) => s.kind === 'drill')!;
    expect(drill).toBeTruthy();
    const index = itemIndex([demo()]);
    expect(drill.itemIds.every((id) => index.get(id)!.level === 'C1')).toBe(true);
  });
  it('resolves the tip text and keeps the trap text on items', () => {
    const index = itemIndex([demo()]);
    expect(index.get('a3')!.tip).toBe('Read all options first.');
    expect(index.get('d4')!.trap).toBe('Mind the trap.');
  });
});

describe('Pack enrichment', () => {
  beforeEach(freshDb);
  it('fills enrichment on new words and on existing words that have none, never changing user text', async () => {
    const { put: putRow } = await import('../src/db/idb');
    await putRow('words', { id: 'w-demo-1', term: 'my term', meaning: 'my meaning', tags: [], source: 'mine', createdAt: 1, updatedAt: 1 } as Word);
    const enr = { synonyms: ['show'], collocations: ['demo a tool'], examples: ['We demoed it.'], register: 'neutral' };
    const words = [{ id: 'w-demo-1', term: 'to demo', meaning: 'montrer', topic: 'daily', enriched: enr }, { id: 'w-demo-2', term: 'to pilot', meaning: 'piloter', topic: 'work', enriched: enr }];
    const s = await importPack(JSON.stringify({ format: PACK_FORMAT, schema: 1, pack: demo({ words: words as never }) }));
    expect(s.wordsAdded).toBe(1);
    const all2 = await all<Word>('words');
    const one = all2.find((w) => w.id === 'w-demo-1')!;
    expect(one.term).toBe('my term');
    expect(one.enriched?.synonyms).toEqual(['show']);
    expect(all2.find((w) => w.id === 'w-demo-2')!.enriched?.collocations).toEqual(['demo a tool']);
  });
});
