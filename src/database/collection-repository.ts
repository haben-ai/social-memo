import type { Collection } from '../types/collection';
import { newId, nowIso } from '../utils/ids';
import { db as defaultDb, type KeepDatabase } from './db';
import { notifyLibraryChanged } from './library-signal';

export const MAX_COLLECTION_NAME = 60;

export class CollectionError extends Error {}

export function cleanCollectionName(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!clean) throw new CollectionError('Collection name cannot be empty.');
  if (clean.length > MAX_COLLECTION_NAME) throw new CollectionError(`Keep names under ${MAX_COLLECTION_NAME} characters.`);
  return clean;
}

export class CollectionRepository {
  constructor(private readonly db: KeepDatabase = defaultDb) {}

  async getAll(): Promise<Collection[]> {
    const all = await this.db.collections.toArray();
    return all.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  private async assertUnique(name: string, exceptId?: string): Promise<void> {
    const lower = name.toLowerCase();
    const clash = await this.db.collections.filter((c) => c.id !== exceptId && c.name.toLowerCase() === lower).first();
    if (clash) throw new CollectionError(`A collection named “${clash.name}” already exists.`);
  }

  async create(name: string): Promise<Collection> {
    const clean = cleanCollectionName(name);
    const collection = await this.db.transaction('rw', this.db.collections, async () => {
      await this.assertUnique(clean);
      const now = nowIso();
      const c: Collection = { id: newId(), name: clean, createdAt: now, updatedAt: now };
      await this.db.collections.add(c);
      return c;
    });
    notifyLibraryChanged();
    return collection;
  }

  async rename(id: string, name: string): Promise<Collection> {
    const clean = cleanCollectionName(name);
    const updated = await this.db.transaction('rw', this.db.collections, async () => {
      const c = await this.db.collections.get(id);
      if (!c) throw new CollectionError('Collection not found.');
      await this.assertUnique(clean, id);
      const next = { ...c, name: clean, updatedAt: nowIso() };
      await this.db.collections.put(next);
      return next;
    });
    notifyLibraryChanged();
    return updated;
  }

  /** Deleting a collection keeps its posts; they just become unassigned. Returns how many were unassigned. */
  async delete(id: string): Promise<number> {
    const moved = await this.db.transaction('rw', this.db.collections, this.db.posts, async () => {
      const n = await this.db.posts
        .where('organization.collectionId')
        .equals(id)
        .modify((p) => {
          p.organization.collectionId = null;
          p.updatedAt = nowIso();
        });
      await this.db.collections.delete(id);
      return n;
    });
    notifyLibraryChanged();
    return moved;
  }
}

export const collectionRepository = new CollectionRepository();
