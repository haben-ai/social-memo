import type { Dexie, Transaction } from 'dexie';
import { DEFAULT_COLLECTION_NAMES, type Collection } from '../types/collection';
import { newId, nowIso } from '../utils/ids';

/**
 * Schema history. Never edit a shipped version — append a new one with an
 * `upgrade` that transforms existing rows so user data survives updates.
 *
 * Index notes: nested key paths index the typed SavedPost directly. Rows whose
 * indexed value is null are simply left out of that index (IndexedDB semantics).
 */
export interface SchemaVersion {
  version: number;
  stores: Record<string, string>;
  upgrade?: (tx: Transaction) => Promise<void>;
}

export const SCHEMA_VERSIONS: SchemaVersion[] = [
  {
    version: 1,
    stores: {
      posts:
        'id, savedAt, updatedAt, metadata.externalId, metadata.postUrl, metadata.domKey, metadata.fingerprint, organization.status, organization.collectionId',
      collections: 'id, name, createdAt',
    },
  },
  // Example for the future:
  // { version: 2, stores: { posts: '..., content.title' }, upgrade: async (tx) => {
  //     await tx.table('posts').toCollection().modify((p) => { p.newField ??= null; }); } },
];

export const CURRENT_SCHEMA_VERSION = SCHEMA_VERSIONS[SCHEMA_VERSIONS.length - 1]!.version;

export function applyMigrations(db: Dexie): void {
  for (const v of SCHEMA_VERSIONS) {
    const stage = db.version(v.version).stores(v.stores);
    if (v.upgrade) stage.upgrade(v.upgrade);
  }
}

/** Starter collections, created once when the database is first created. */
export function defaultCollections(): Collection[] {
  const now = nowIso();
  return DEFAULT_COLLECTION_NAMES.map((name) => ({ id: newId(), name, createdAt: now, updatedAt: now }));
}
