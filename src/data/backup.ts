// Full JSON backup: learning progress, personal words, settings, rewards and home data.
// Restore replaces everything in one transaction; the previous data is kept on the phone for one undo.
import { STORES, all, replaceStores, kvGet, kvSet, DB_VERSION, type StoreName } from '../db/idb';

export const BACKUP_FORMAT = 'english-quest-backup';
export const BACKUP_FILE = 'english-quest-backup.json';
/** kv keys that never leave the phone and survive a restore. */
export const LOCAL_ONLY_KV = ['sync', 'undoRestore', 'packSync'];

export interface Backup {
  format: typeof BACKUP_FORMAT;
  schema: number;
  app: string;
  exportedAt: string;
  stores: Record<StoreName, { id: string }[]>;
}

export class BackupError extends Error {}

export async function buildBackup(appVersion = __APP_VERSION__): Promise<Backup> {
  const stores = {} as Backup['stores'];
  for (const s of STORES) {
    const rows = await all<{ id: string }>(s);
    // Packs pulled from GitHub's packs/ folder stay out: they are already on GitHub and would make the backup too large.
    stores[s] = s === 'kv' ? rows.filter((r) => !LOCAL_ONLY_KV.includes(r.id))
      : s === 'packs' ? rows.filter((r) => !(r as { remote?: boolean }).remote) : rows;
  }
  return { format: BACKUP_FORMAT, schema: DB_VERSION, app: appVersion, exportedAt: new Date().toISOString(), stores };
}

/** Checks a parsed file before anything is touched. Throws a readable BackupError. */
export function validateBackup(data: unknown): Backup {
  const b = data as Partial<Backup>;
  if (!b || typeof b !== 'object' || b.format !== BACKUP_FORMAT) throw new BackupError('This file is not an English Quest backup.');
  if (typeof b.schema !== 'number' || b.schema > DB_VERSION) throw new BackupError('This backup comes from a newer version of the app. Update the app first.');
  if (!b.stores || typeof b.stores !== 'object') throw new BackupError('The backup is damaged (no data found).');
  for (const s of STORES) {
    const rows = (b.stores as Record<string, unknown>)[s];
    if (rows === undefined) continue; // older backups may miss a store: it is restored empty
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof (r as { id?: unknown }).id !== 'string')) {
      throw new BackupError(`The backup is damaged (store "${s}").`);
    }
  }
  return b as Backup;
}

export function parseBackupText(text: string): Backup {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new BackupError('The file is not valid JSON.'); }
  return validateBackup(data);
}

/** Short summary shown before restoring, so the user sees what they are about to load. */
export function summarize(b: Backup): { words: number; xp: number; days: number; exportedAt: string } {
  const profile = (b.stores.kv || []).find((r) => r.id === 'profile') as { value?: { xp?: number; daysDone?: string[] } } | undefined;
  return {
    words: (b.stores.words || []).length,
    xp: profile?.value?.xp ?? 0,
    days: profile?.value?.daysDone?.length ?? 0,
    exportedAt: b.exportedAt,
  };
}

/** Replaces all user data with the backup. Keeps the sync token and one undo copy. */
export async function restoreBackup(b: Backup): Promise<void> {
  const before = await buildBackup();
  const data = {} as Record<StoreName, { id: string }[]>;
  for (const s of STORES) data[s] = b.stores[s] || [];
  // Packs pulled from GitHub are not in backups: keep them instead of downloading them again.
  const ids = new Set(data.packs.map((r) => r.id));
  const pulled = (await all<{ id: string; remote?: boolean }>('packs')).filter((r) => r.remote && !ids.has(r.id));
  data.packs = [...data.packs, ...pulled];
  await replaceStores(data, LOCAL_ONLY_KV);
  await kvSet('undoRestore', before);
}

/** Puts back the data that was there before the last restore. */
export async function undoRestore(): Promise<boolean> {
  const prev = await kvGet<Backup>('undoRestore');
  if (!prev) return false;
  const data = {} as Record<StoreName, { id: string }[]>;
  for (const s of STORES) data[s] = prev.stores[s] || [];
  await replaceStores(data, LOCAL_ONLY_KV);
  await kvSet('undoRestore', null);
  return true;
}

/** Saves the backup as a file: share sheet on iPhone (Save to Files / iCloud Drive), download elsewhere. */
export async function exportToFile(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const b = await buildBackup();
  const text = JSON.stringify(b);
  const file = new File([text], BACKUP_FILE, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'English Quest backup' });
      await kvSet('lastBackup', Date.now());
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: BACKUP_FILE });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  await kvSet('lastBackup', Date.now());
  return 'downloaded';
}
