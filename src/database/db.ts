import { Dexie, type EntityTable } from 'dexie';
import type { SavedPost } from '../types/post';
import type { Collection } from '../types/collection';
import { applyMigrations, defaultCollections } from './migrations';

export const DB_NAME = 'keep-library';

export class KeepDatabase extends Dexie {
  posts!: EntityTable<SavedPost, 'id'>;
  collections!: EntityTable<Collection, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);
    applyMigrations(this);
    this.on('populate', (tx) => {
      void tx.table('collections').bulkAdd(defaultCollections());
    });
  }
}

/** Single shared instance per JS context (service worker, side panel, dashboard). */
export const db = new KeepDatabase();

export class DatabaseUnavailableError extends Error {
  constructor(cause: unknown) {
    super('The KEEP library could not be opened.');
    this.name = 'DatabaseUnavailableError';
    this.cause = cause;
  }
}

/** Open the database, mapping low-level failures to one user-presentable error. */
export async function ensureDbOpen(database: KeepDatabase = db): Promise<KeepDatabase> {
  if (database.isOpen()) return database;
  try {
    await database.open();
    return database;
  } catch (err) {
    throw new DatabaseUnavailableError(err);
  }
}
