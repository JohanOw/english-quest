import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { all, kvGet, kvSet, put, putMany } from '../src/db/idb';
import { buildBackup, parseBackupText, restoreBackup, undoRestore, validateBackup, BackupError, BACKUP_FORMAT } from '../src/data/backup';
import type { Word, SrsCard, Mistake, LedgerLine, InventoryLine } from '../src/core/types';

const word = (id: string, term: string): Word => ({ id, term, meaning: 'sens', tags: [], source: 'mine', createdAt: 1, updatedAt: 1 });

async function seed() {
  await putMany<Word>('words', [word('w1', 'to tackle'), word('w2', 'a hindrance')]);
  await put<SrsCard>('srs', { id: 'w1', ref: 'word', rec: { level: 3, due: 5, seen: 4, correct: 3 }, prod: { level: 1, due: 2, seen: 2, correct: 1 } });
  await put<Mistake>('mistakes', { id: 'g1', itemKind: 'gap', given: 'did went', at: 9, fixed: 0 });
  await put<LedgerLine>('ledger', { id: 'l1', at: 1, xp: 50, coins: 20, reason: 'programme' });
  await put<InventoryLine>('inventory', { id: 'lamp', boughtAt: 3 });
  await kvSet('profile', { id: 'me', xp: 50, coins: 20, daysDone: ['2026-12-10'] });
  await kvSet('settings', { id: 'settings', sound: false });
  await kvSet('home', { id: 'home', stage: 1, placed: [] });
  await kvSet('sync', { owner: 'o', repo: 'r', token: 'github_pat_SECRET' });
}

describe('backup', () => {
  beforeEach(freshDb);

  it('exports everything except the token', async () => {
    await seed();
    const b = await buildBackup();
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(b.stores.words).toHaveLength(2);
    expect(b.stores.inventory).toHaveLength(1);
    const text = JSON.stringify(b);
    expect(text).not.toContain('github_pat_SECRET');
    expect(text).toContain('"home"');
  });

  it('round trip: export, wipe by restoring other data, restore, same data', async () => {
    await seed();
    const original = await buildBackup();
    const text = JSON.stringify(original);

    // Another device state replaces this one...
    await restoreBackup(validateBackup({ ...original, stores: { words: [word('x', 'other')] } }));
    expect((await all<Word>('words')).map((w) => w.id)).toEqual(['x']);
    expect(await all('srs')).toHaveLength(0);

    // ...then the file is restored.
    await restoreBackup(parseBackupText(text));
    const again = await buildBackup();
    expect(again.stores).toEqual(original.stores);
    // The token stays on the phone and is not replaced by a restore.
    expect((await kvGet<{ token: string }>('sync'))?.token).toBe('github_pat_SECRET');
  });

  it('undo puts back the data from before the restore', async () => {
    await seed();
    const before = await buildBackup();
    await restoreBackup(validateBackup({ ...before, stores: { words: [] } }));
    expect(await all('words')).toHaveLength(0);
    expect(await undoRestore()).toBe(true);
    expect((await buildBackup()).stores).toEqual(before.stores);
  });

  it('refuses files that are not backups, with a readable message', () => {
    expect(() => parseBackupText('hello')).toThrow(BackupError);
    expect(() => validateBackup({ format: 'other' })).toThrow(/not an English Quest backup/i);
    expect(() => validateBackup({ format: BACKUP_FORMAT, schema: 999, stores: {} })).toThrow(/newer/i);
    expect(() => validateBackup({ format: BACKUP_FORMAT, schema: 1, stores: { words: 'x' } })).toThrow(BackupError);
  });
});
