// Small IndexedDB wrapper. One database, one object store per kind of data.
// Schema changes go in MIGRATIONS (never edit an old step): each runs once, in order.

export const DB_NAME = 'english-quest';

/** Stores holding user data. All are in the backup (kv minus the sync token). */
export const STORES = ['kv', 'words', 'srs', 'mistakes', 'attempts', 'packs', 'inventory', 'ledger'] as const;
export type StoreName = (typeof STORES)[number];

const MIGRATIONS: ((db: IDBDatabase) => void)[] = [
  // v1: initial schema
  (db) => {
    for (const s of STORES) db.createObjectStore(s, { keyPath: 'id' });
  },
];
export const DB_VERSION = MIGRATIONS.length;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (let v = e.oldVersion; v < DB_VERSION; v++) MIGRATIONS[v](db);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Close the other English Quest tabs and reload.'));
  });
  return dbPromise;
}

/** For tests: forget the open connection. */
export function resetDbForTests(): void {
  dbPromise?.then((db) => db.close());
  dbPromise = null;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

function reqP<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function get<T>(store: StoreName, id: string): Promise<T | undefined> {
  const db = await openDb();
  return reqP(db.transaction(store).objectStore(store).get(id)) as Promise<T | undefined>;
}

export async function all<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return reqP(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}

export async function put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  return done(tx);
}

export async function putMany<T extends { id: string }>(store: StoreName, values: T[]): Promise<void> {
  if (!values.length) return;
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  return done(tx);
}

export async function del(store: StoreName, id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  return done(tx);
}

/** Replaces the content of several stores in ONE transaction: all or nothing (used by restore). */
export async function replaceStores(data: Partial<Record<StoreName, { id: string }[]>>, keepKv: string[] = []): Promise<void> {
  const db = await openDb();
  const names = Object.keys(data) as StoreName[];
  const tx = db.transaction(names, 'readwrite');
  for (const name of names) {
    const os = tx.objectStore(name);
    const rows = (data[name] || []).filter((v) => !(name === 'kv' && keepKv.includes(v.id)));
    if (name === 'kv' && keepKv.length) {
      // Clear kv except the kept keys (the sync token stays on the phone). Callbacks keep the transaction alive.
      const r = os.getAllKeys();
      r.onsuccess = () => {
        for (const k of r.result) if (!keepKv.includes(String(k))) os.delete(k);
        for (const v of rows) os.put(v);
      };
    } else {
      os.clear();
      for (const v of rows) os.put(v);
    }
  }
  return done(tx);
}

/* Key-value helpers (profile, settings, session, home, sync config). */
interface KvRow<T> { id: string; value: T }
export const kvGet = async <T>(key: string): Promise<T | undefined> => (await get<KvRow<T>>('kv', key))?.value;
export const kvSet = <T>(key: string, value: T): Promise<void> => put<KvRow<T>>('kv', { id: key, value });
export const kvDel = (key: string): Promise<void> => del('kv', key);
