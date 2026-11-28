import type { PostLookupKeys, ReadingStatus, SavedPost } from '../types/post';
import { READING_STATUSES } from '../types/post';
import { findDuplicate } from '../utils/deduplication';
import { nowIso } from '../utils/ids';
import { generateTitle, sanitizeUserTitle } from '../services/title-generator';
import { db as defaultDb, type KeepDatabase } from './db';
import { notifyLibraryChanged } from './library-signal';

export const MAX_NOTES_LENGTH = 10_000;

export class PostRepository {
  constructor(private readonly db: KeepDatabase = defaultDb) {}

  getAll(): Promise<SavedPost[]> {
    return this.db.posts.toArray();
  }

  get(id: string): Promise<SavedPost | undefined> {
    return this.db.posts.get(id);
  }

  count(): Promise<number> {
    return this.db.posts.count();
  }

  /**
   * Find a saved post matching any identity key, using indexes only (no full scan).
   * Must be called inside a transaction when used to guard an insert.
   */
  async findByKeys(keys: PostLookupKeys): Promise<SavedPost | null> {
    const candidates = new Map<string, SavedPost>();
    const add = (rows: SavedPost[]) => rows.forEach((r) => candidates.set(r.id, r));
    if (keys.externalId) add(await this.db.posts.where('metadata.externalId').equals(keys.externalId).toArray());
    if (keys.postUrl) add(await this.db.posts.where('metadata.postUrl').equals(keys.postUrl).toArray());
    if (keys.domKey) add(await this.db.posts.where('metadata.domKey').equals(keys.domKey).toArray());
    if (keys.fingerprint) add(await this.db.posts.where('metadata.fingerprint').equals(keys.fingerprint).toArray());
    return findDuplicate([...candidates.values()], keys);
  }

  async lookupMany(items: PostLookupKeys[]): Promise<(string | null)[]> {
    return this.db.transaction('r', this.db.posts, async () => {
      const out: (string | null)[] = [];
      for (const keys of items) out.push((await this.findByKeys(keys))?.id ?? null);
      return out;
    });
  }

  private async patch(id: string, mutate: (p: SavedPost) => void): Promise<SavedPost> {
    const updated = await this.db.transaction('rw', this.db.posts, async () => {
      const post = await this.db.posts.get(id);
      if (!post) throw new Error('Post not found');
      mutate(post);
      post.updatedAt = nowIso();
      await this.db.posts.put(post);
      return post;
    });
    notifyLibraryChanged();
    return updated;
  }

  setStatus(id: string, status: ReadingStatus): Promise<SavedPost> {
    if (!READING_STATUSES.includes(status)) return Promise.reject(new Error('Invalid status'));
    return this.patch(id, (p) => {
      p.organization.status = status;
    });
  }

  setNotes(id: string, notes: string): Promise<SavedPost> {
    return this.patch(id, (p) => {
      p.organization.notes = notes.slice(0, MAX_NOTES_LENGTH);
    });
  }

  /** Empty title resets to the generated one. */
  setTitle(id: string, title: string): Promise<SavedPost> {
    return this.patch(id, (p) => {
      const clean = sanitizeUserTitle(title);
      if (clean) {
        p.content.title = clean;
        p.content.titleEdited = true;
      } else {
        p.content.title = generateTitle(p.content.originalText, p.author.name);
        p.content.titleEdited = false;
      }
    });
  }

  async setCollection(id: string, collectionId: string | null): Promise<SavedPost> {
    if (collectionId !== null) {
      const exists = await this.db.collections.get(collectionId);
      if (!exists) throw new Error('Collection not found');
    }
    return this.patch(id, (p) => {
      p.organization.collectionId = collectionId;
    });
  }

  async remove(id: string): Promise<void> {
    await this.db.posts.delete(id);
    notifyLibraryChanged();
  }

  async clearAll(): Promise<number> {
    const n = await this.db.posts.count();
    await this.db.posts.clear();
    notifyLibraryChanged();
    return n;
  }
}

export const postRepository = new PostRepository();
