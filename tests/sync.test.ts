import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { all, kvGet, putMany } from '../src/db/idb';
import { connect, pushNow, pullAndRestore, pullPacks, disconnect, reconcile, resolveConflict, b64ToUtf8, utf8ToB64, parseRepo, type SyncConfig } from '../src/data/sync';
import type { Word } from '../src/core/types';
import { buildBackup, restoreBackup } from '../src/data/backup';

/** In-memory GitHub: one repo, one file. */
function fakeGitHub(opts: { isPrivate?: boolean; push?: boolean } = {}) {
  const state = { file: null as null | { content: string; sha: string }, writes: 0, n: 0 };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const fetchFn = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const u = String(url);
    if (!String((init?.headers as Record<string, string>)?.Authorization).startsWith('Bearer ')) return json(401, {});
    if (u.endsWith('/repos/me/eq-save')) return json(200, { private: opts.isPrivate ?? true, permissions: { push: opts.push ?? true } });
    if (u.endsWith('/contents/data/english-quest.json')) {
      if ((init?.method ?? 'GET') === 'GET') return state.file ? json(200, { encoding: 'base64', content: state.file.content, sha: state.file.sha }) : json(404, { message: 'Not Found' });
      const body = JSON.parse(String(init!.body)) as { content: string; sha?: string };
      if (state.file && body.sha !== state.file.sha) return json(409, { message: 'sha mismatch' });
      state.file = { content: body.content, sha: `sha${++state.n}` };
      state.writes++;
      return json(200, { content: { sha: state.file.sha } });
    }
    return json(404, {});
  };
  return { state, fetchFn };
}

const word = (id: string): Word => ({ id, term: id, meaning: 'm', tags: [], source: 'mine', createdAt: 1, updatedAt: 1 });

describe('GitHub sync', () => {
  beforeEach(freshDb);

  it('parses owner/repo and GitHub URLs', () => {
    expect(parseRepo('me/eq-save')).toEqual({ owner: 'me', repo: 'eq-save' });
    expect(parseRepo('https://github.com/me/eq-save.git')).toEqual({ owner: 'me', repo: 'eq-save' });
  });

  it('base64 keeps accents and emoji', () => {
    expect(b64ToUtf8(utf8ToB64('déjà vu ✓'))).toBe('déjà vu ✓');
  });

  it('refuses a public repository', async () => {
    const gh = fakeGitHub({ isPrivate: false });
    await expect(connect('me/eq-save', 'tok', gh.fetchFn)).rejects.toThrow(/public/);
    expect(await kvGet('sync')).toBeUndefined();
  });

  it('pushes once, skips when unchanged, never uploads the token', async () => {
    const gh = fakeGitHub();
    await putMany('words', [word('a')]);
    expect(await connect('me/eq-save', 'github_pat_SECRET', gh.fetchFn)).toBeNull();
    expect(await pushNow({}, gh.fetchFn)).toBe('pushed');
    expect(await pushNow({}, gh.fetchFn)).toBe('unchanged');
    expect(gh.state.writes).toBe(1);
    expect(b64ToUtf8(gh.state.file!.content)).not.toContain('github_pat_SECRET');
  });

  it('never overwrites GitHub silently: a push after a change elsewhere becomes a conflict', async () => {
    const gh = fakeGitHub();
    await connect('me/eq-save', 'tok', gh.fetchFn);
    await pushNow({}, gh.fetchFn);
    const before = gh.state.writes;
    gh.state.file!.sha = 'changed-elsewhere';
    await putMany('words', [word('b')]);
    expect(await pushNow({}, gh.fetchFn)).toBe('conflict');
    expect(gh.state.writes).toBe(before);
    expect((await kvGet<SyncConfig>('sync'))?.conflict).toBe(true);
    await resolveConflict('phone', gh.fetchFn);
    expect(gh.state.writes).toBe(before + 1);
    expect((await kvGet<SyncConfig>('sync'))?.conflict).toBe(false);
  });

  it('reconcile: pulls GitHub when only GitHub changed, pushes when only the phone changed', async () => {
    const gh = fakeGitHub();
    await putMany('words', [word('a')]);
    await connect('me/eq-save', 'tok', gh.fetchFn);
    await pushNow({}, gh.fetchFn);
    expect(await reconcile(gh.fetchFn)).toBe('synced');

    // Phone 2 adds a word and pushes.
    const phone1 = await kvGet<SyncConfig>('sync');
    freshDb();
    await connect('me/eq-save', 'tok', gh.fetchFn);
    await pullAndRestore(gh.fetchFn);
    await putMany('words', [word('c')]);
    expect(await pushNow({}, gh.fetchFn)).toBe('pushed');

    // Back on phone 1 (simulated: its old config, data without 'c'): GitHub wins.
    freshDb();
    await putMany('words', [word('a')]);
    const { kvSet } = await import('../src/db/idb');
    await kvSet('sync', phone1);
    expect(await reconcile(gh.fetchFn)).toBe('pulled');
    expect((await all<Word>('words')).map((w) => w.id).sort()).toEqual(['a', 'c']);

    await putMany('words', [word('d')]);
    expect(await reconcile(gh.fetchFn)).toBe('pushed');
  });

  it('reconcile: both changed gives a conflict and touches nothing', async () => {
    const gh = fakeGitHub();
    await connect('me/eq-save', 'tok', gh.fetchFn);
    await pushNow({}, gh.fetchFn);
    gh.state.file!.sha = 'changed-elsewhere';
    await putMany('words', [word('x')]);
    const writes = gh.state.writes;
    expect(await reconcile(gh.fetchFn)).toBe('conflict');
    expect(gh.state.writes).toBe(writes);
    expect((await all<Word>('words')).map((w) => w.id)).toEqual(['x']);
  });

  it('a second phone connects, pulls and gets the same words', async () => {
    const gh = fakeGitHub();
    await putMany('words', [word('a'), word('b')]);
    await connect('me/eq-save', 'tok', gh.fetchFn);
    await pushNow({}, gh.fetchFn);

    freshDb(); // phone 2
    const remote = await connect('me/eq-save', 'tok', gh.fetchFn);
    expect(remote?.data.stores.words).toHaveLength(2);
    await pullAndRestore(gh.fetchFn);
    expect((await all<Word>('words')).map((w) => w.id).sort()).toEqual(['a', 'b']);
    expect((await kvGet<SyncConfig>('sync'))?.token).toBe('tok');
    await disconnect();
    expect(await kvGet('sync')).toBeUndefined();
  });
});

describe('Question packs from GitHub packs/', () => {
  beforeEach(freshDb);

  const packText = (id: string, title: string) => JSON.stringify({ format: 'english-quest-pack', schema: 1, pack: {
    id, version: 1, title, expressions: [], grammar: [], fauxAmis: [], writing: [], passages: [],
    warmups: [{ id: `${id}-w1`, kind: 'mcq', prompt: 'Pick blue', options: ['red', 'blue'], answers: ['blue'], level: 'C1', strict: true }],
    words: [{ id: `w-${id}`, term: `term ${id}`, meaning: 'm', topic: 'daily', source: 'own' }],
  } });

  function withPacks(files: Record<string, string>) {
    const gh = fakeGitHub();
    const reads: string[] = [];
    const sha = (t: string) => `s${t.length}`;
    const fetchFn = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if (u.endsWith('/contents/packs')) return new Response(JSON.stringify(Object.entries(files).map(([name, t]) => ({ type: 'file', name, path: `packs/${name}`, sha: sha(t) }))), { status: 200 });
      const m = u.match(/\/contents\/packs\/(.+)$/);
      if (m) { reads.push(m[1]); return files[m[1]] !== undefined ? new Response(files[m[1]], { status: 200 }) : new Response('{}', { status: 404 }); }
      return gh.fetchFn(url, init);
    };
    return { gh, fetchFn, reads };
  }

  it('imports new packs once, skips bad files, keeps own words and stays out of backups', async () => {
    const { fetchFn, reads } = withPacks({ 'a.json': packText('pa', 'Pack A'), 'bad.json': 'not json', 'b.json': packText('pb', 'Pack B') });
    await connect('me/eq-save', 'tok', fetchFn);
    await putMany('words', [{ ...word('w-pa'), term: 'my own version' }]);
    const r = await pullPacks(fetchFn);
    expect(r.added.sort()).toEqual(['Pack A', 'Pack B']);
    expect(r.failed).toEqual(['bad.json']);
    const words = await all<Word>('words');
    expect(words.find((w) => w.id === 'w-pa')!.term).toBe('my own version');
    expect(words.some((w) => w.id === 'w-pb')).toBe(true);
    reads.length = 0;
    expect((await pullPacks(fetchFn)).added).toEqual([]);
    expect(reads).toEqual(['bad.json']); // unchanged packs are not downloaded again
    const backup = await buildBackup();
    expect(backup.stores.packs.map((p) => p.id)).toEqual([]);
    expect(backup.stores.kv.some((k) => k.id === 'packSync' || k.id === 'sync')).toBe(false);
    await restoreBackup(backup);
    expect((await all<{ id: string }>('packs')).map((p) => p.id).sort()).toEqual(['pa', 'pb']);
  });

  it('does nothing without a token or a packs folder', async () => {
    expect(await pullPacks(fakeGitHub().fetchFn)).toEqual({ added: [], failed: [] });
    const gh = fakeGitHub();
    await connect('me/eq-save', 'tok', gh.fetchFn);
    expect(await pullPacks(gh.fetchFn)).toEqual({ added: [], failed: [] });
  });
});
