import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { resetDbForTests } from '../src/db/idb';

/** Fresh, empty database for each test. */
export function freshDb(): void {
  resetDbForTests();
  globalThis.indexedDB = new IDBFactory();
}
