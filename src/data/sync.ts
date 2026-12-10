// Automatic sync with a PRIVATE GitHub repository (REST "contents" API), no server. Same approach as AppMuscu.
// One file (data/english-quest.json in english-quest-private) is replaced on each push; GitHub keeps every previous version in its history.
// GitHub is the source of truth. The phone database is a working copy for offline use:
// at launch and when the app comes back to the front, reconcile() pulls GitHub's version if it changed, or pushes local changes.
// Conflict rule (both changed since the last sync): nothing is overwritten silently. The app asks which version to keep;
// GitHub keeps every previous version in its history either way.
// The token stays on this phone (kv "sync"): never exported, never in a backup file, kept across a restore.
import { kvGet, kvSet, kvDel } from '../db/idb';
import { buildBackup, validateBackup, restoreBackup, type Backup } from './backup';
import { importPack } from '../core/packs';
import { get } from '../db/idb';
import type { PackRecord } from '../core/types';

const API = 'https://api.github.com';
export const SYNC_FILE = 'data/english-quest.json';
/** Question packs Johan adds to the private repo. Each .json file is imported on sync. */
export const PACKS_DIR = 'packs';
/** keepalive requests (sent while the app goes to the background) are limited to 64 KB. */
const KEEPALIVE_MAX = 60000;

type FetchFn = typeof fetch;

export interface SyncConfig {
  owner: string;
  repo: string;
  token: string;
  sha: string | null;
  lastHash: string | null;
  lastSync: number | null;
  lastError: string | null;
  lastErrorAt?: number;
  /** Set when GitHub and this phone both changed since the last sync. Cleared by resolveConflict(). */
  conflict?: boolean;
}

export type SyncResult = 'off' | 'offline' | 'synced' | 'pulled' | 'pushed' | 'conflict';

export class GitHubError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

/** "user/repo" or the full repository address. */
export function parseRepo(input: string): { owner: string; repo: string } {
  const s = String(input || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const m = s.match(/^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/);
  if (!m) throw new GitHubError('Enter the repository as user/repository-name.');
  return { owner: m[1], repo: m[2] };
}

export function utf8ToB64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function b64ToUtf8(b64: string): string {
  const bin = atob(String(b64).replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Fingerprint of the content without the export date: unchanged data is not pushed again. */
export function contentHash(data: Backup): string {
  const { exportedAt: _ignored, ...rest } = data;
  const s = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `${(h >>> 0).toString(16)}:${s.length}`;
}

function messageFor(status: number, detail: string): string {
  if (status === 401) return 'Token refused: it is invalid or has expired. Create a new one on GitHub.';
  if (status === 403) return 'GitHub refused access: check that the token has "Contents: Read and write" on this repository.';
  if (status === 404) return 'Repository not found: check its name and that the token can access it.';
  if (status === 409 || status === 422) return 'Version conflict with GitHub.';
  return `GitHub error ${status}${detail ? `: ${detail}` : ''}.`;
}

export function client(cfg: { owner: string; repo: string; token: string }, fetchFn: FetchFn = (...a) => fetch(...a)) {
  const base = `${API}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  async function call<T>(path: string, opts: { method?: string; body?: string; keepalive?: boolean; raw?: boolean } = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(base + path, {
        method: opts.method || 'GET',
        keepalive: !!opts.keepalive,
        cache: 'no-store',
        headers: {
          Accept: opts.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          Authorization: `Bearer ${cfg.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: opts.body,
      });
    } catch {
      throw new GitHubError('No network: sync will try again later.');
    }
    if (res.ok) return (opts.raw ? res.text() : res.json()) as Promise<T>;
    let detail = '';
    try { detail = ((await res.json()) as { message?: string }).message || ''; } catch { /* empty body */ }
    throw new GitHubError(messageFor(res.status, detail), res.status);
  }
  return {
    /** Checks access; refuses a public repository and a read-only token. */
    async checkRepo() {
      const r = await call<{ private: boolean; permissions?: { push?: boolean } }>('');
      if (!r.private) throw new GitHubError('This repository is public: your data would be visible to everyone. Choose a private repository.');
      if (r.permissions && !r.permissions.push) throw new GitHubError('The token cannot write to this repository ("Contents: Read and write" is missing).', 403);
      return r;
    },
    async read(): Promise<{ data: unknown; sha: string } | null> {
      let r: { encoding?: string; content?: string; sha: string };
      try { r = await call(`/contents/${SYNC_FILE}`); } catch (e) { if ((e as GitHubError).status === 404) return null; throw e; }
      if (r.encoding !== 'base64' || !r.content) throw new GitHubError('The GitHub backup is too large to read (over 1 MB).');
      try { return { data: JSON.parse(b64ToUtf8(r.content)), sha: r.sha }; } catch { throw new GitHubError('The GitHub backup is damaged (invalid JSON).'); }
    },
    /** Files in packs/ (empty when the folder does not exist). */
    async listPacks(): Promise<{ name: string; path: string; sha: string }[]> {
      let r: unknown;
      try { r = await call(`/contents/${PACKS_DIR}`); } catch (e) { if ((e as GitHubError).status === 404) return []; throw e; }
      if (!Array.isArray(r)) return [];
      return (r as { type: string; name: string; path: string; sha: string }[]).filter((f) => f.type === 'file' && /\.json$/i.test(f.name));
    },
    /** Raw text of a file (works up to 100 MB, unlike the base64 read). */
    readText: (path: string) => call<string>(`/contents/${path.split('/').map(encodeURIComponent).join('/')}`, { raw: true }),
    async write(text: string, sha: string | null, keepalive = false): Promise<string> {
      const body = JSON.stringify({ message: `English Quest backup ${new Date().toISOString()}`, content: utf8ToB64(text), ...(sha ? { sha } : {}) });
      const r = await call<{ content: { sha: string } }>(`/contents/${SYNC_FILE}`, { method: 'PUT', body, keepalive: keepalive && body.length < KEEPALIVE_MAX });
      return r.content.sha;
    },
  };
}

export const getSyncConfig = () => kvGet<SyncConfig>('sync');

/** Updates the config unless it was removed meanwhile (disconnect during a push). */
async function patchConfig(patch: Partial<SyncConfig>): Promise<void> {
  const cur = await kvGet<SyncConfig>('sync');
  if (cur?.token) await kvSet('sync', { ...cur, ...patch });
}

// One operation at a time: two pushes at once would fight over the sha.
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
}

/** Pushes if the data changed since the last push (always with force). */
export function pushNow(opts: { force?: boolean; keepalive?: boolean } = {}, fetchFn?: FetchFn): Promise<'off' | 'unchanged' | 'pushed' | 'conflict'> {
  return serial(async () => {
    const cfg = await kvGet<SyncConfig>('sync');
    if (!cfg?.token) return 'off';
    if (cfg.conflict) return 'conflict';
    const data = await buildBackup();
    const hash = contentHash(data);
    if (!opts.force && hash === cfg.lastHash) return 'unchanged';
    const gh = client(cfg, fetchFn);
    const text = JSON.stringify(data);
    try {
      let sha: string;
      try {
        sha = await gh.write(text, cfg.sha, opts.keepalive);
      } catch (e) {
        // GitHub changed elsewhere since our last sync: never overwrite it silently, ask instead.
        const st = (e as GitHubError).status;
        if (st !== 409 && st !== 422) throw e;
        await patchConfig({ conflict: true, lastError: 'GitHub has a newer version from another device.', lastErrorAt: Date.now() });
        return 'conflict';
      }
      await patchConfig({ sha, lastHash: hash, lastSync: Date.now(), lastError: null });
      return 'pushed';
    } catch (e) {
      await patchConfig({ lastError: (e as Error).message, lastErrorAt: Date.now() });
      throw e;
    }
  });
}

/** Checks repository and token, then saves the config. Returns the remote backup if there is one. Changes no data. */
export async function connect(repoInput: string, token: string, fetchFn?: FetchFn): Promise<{ data: Backup; sha: string } | null> {
  const { owner, repo } = parseRepo(repoInput);
  const tok = String(token || '').trim();
  if (!tok) throw new GitHubError('Paste the GitHub token.');
  const gh = client({ owner, repo, token: tok }, fetchFn);
  await gh.checkRepo();
  const remote = await gh.read();
  const valid = remote ? { data: validateBackup(remote.data), sha: remote.sha } : null;
  await kvSet<SyncConfig>('sync', { owner, repo, token: tok, sha: remote?.sha ?? null, lastHash: null, lastSync: null, lastError: null });
  return valid;
}

/** Replaces the phone's data with the GitHub backup. */
export function pullAndRestore(fetchFn?: FetchFn): Promise<Backup> {
  return serial(async () => {
    const cfg = await kvGet<SyncConfig>('sync');
    if (!cfg?.token) throw new GitHubError('GitHub sync is not set up.');
    const remote = await client(cfg, fetchFn).read();
    if (!remote) throw new GitHubError('No backup on GitHub yet.', 404);
    const data = validateBackup(remote.data);
    await restoreBackup(data);
    await patchConfig({ sha: remote.sha, lastHash: contentHash(await buildBackup()), lastSync: Date.now(), lastError: null });
    return data;
  });
}

/**
 * Brings this phone in line with GitHub (the source of truth). Called at launch and when the app returns to the front.
 * - only GitHub changed: its version replaces the local copy;
 * - only this phone changed (e.g. offline sessions): pushed to GitHub;
 * - both changed: 'conflict', nothing is overwritten until Johan chooses.
 */
export function reconcile(fetchFn?: FetchFn): Promise<SyncResult> {
  return serial(async () => {
    const cfg = await kvGet<SyncConfig>('sync');
    if (!cfg?.token) return 'off';
    if (cfg.conflict) return 'conflict';
    const gh = client(cfg, fetchFn);
    let remote: { data: unknown; sha: string } | null;
    try { remote = await gh.read(); } catch (e) {
      if ((e as GitHubError).status === 0) return 'offline';
      await patchConfig({ lastError: (e as Error).message, lastErrorAt: Date.now() });
      throw e;
    }
    const local = await buildBackup();
    const hash = contentHash(local);
    const localChanged = hash !== cfg.lastHash;
    const remoteChanged = !!remote && remote.sha !== cfg.sha;
    if (remote && remoteChanged && localChanged && cfg.lastHash !== null) {
      await patchConfig({ conflict: true, lastError: 'GitHub and this phone both changed.', lastErrorAt: Date.now() });
      return 'conflict';
    }
    if (remote && remoteChanged) {
      await restoreBackup(validateBackup(remote.data));
      await patchConfig({ sha: remote.sha, lastHash: contentHash(await buildBackup()), lastSync: Date.now(), lastError: null });
      return 'pulled';
    }
    if (!remote || localChanged) {
      const sha = await gh.write(JSON.stringify(local), remote?.sha ?? null);
      await patchConfig({ sha, lastHash: hash, lastSync: Date.now(), lastError: null });
      return 'pushed';
    }
    await patchConfig({ lastSync: Date.now(), lastError: null });
    return 'synced';
  });
}

/** Ends a conflict with Johan's choice. 'github' replaces the phone's data; 'phone' replaces the GitHub file (its old version stays in the history). */
export function resolveConflict(keep: 'github' | 'phone', fetchFn?: FetchFn): Promise<void> {
  return serial(async () => {
    const cfg = await kvGet<SyncConfig>('sync');
    if (!cfg?.token) return;
    const gh = client(cfg, fetchFn);
    const remote = await gh.read();
    if (keep === 'github' && remote) {
      await restoreBackup(validateBackup(remote.data));
      await patchConfig({ sha: remote.sha, lastHash: contentHash(await buildBackup()), lastSync: Date.now(), lastError: null, conflict: false });
      return;
    }
    const local = await buildBackup();
    const sha = await gh.write(JSON.stringify(local), remote?.sha ?? null);
    await patchConfig({ sha, lastHash: contentHash(local), lastSync: Date.now(), lastError: null, conflict: false });
  });
}

export interface PackSyncEntry { sha: string; id: string }
export interface PackPullResult { added: string[]; failed: string[] }

/**
 * Imports the question packs found in packs/ of the private repo. Only new or changed files are downloaded.
 * Additive and safe: a pack only replaces an earlier copy of itself; words Johan already has keep his version;
 * his own words, Studio packs and progress are never touched. A bad file is skipped, the others still import.
 */
export function pullPacks(fetchFn?: FetchFn): Promise<PackPullResult> {
  return serial(async () => {
    const res: PackPullResult = { added: [], failed: [] };
    const cfg = await kvGet<SyncConfig>('sync');
    if (!cfg?.token || cfg.conflict) return res;
    const gh = client(cfg, fetchFn);
    const files = await gh.listPacks();
    const seen = (await kvGet<Record<string, PackSyncEntry>>('packSync')) || {};
    for (const f of files) {
      const prev = seen[f.path];
      if (prev && prev.sha === f.sha && (await get<PackRecord>('packs', prev.id))) continue;
      try {
        const sum = await importPack(await gh.readText(f.path), { remote: true });
        seen[f.path] = { sha: f.sha, id: sum.packId };
        res.added.push(sum.title);
      } catch {
        res.failed.push(f.name);
      }
    }
    await kvSet('packSync', seen);
    return res;
  });
}

/** Removes the token from this phone. The GitHub backup is not touched. */
export const disconnect = () => kvDel('sync');
