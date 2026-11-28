import type { PostDraft, SavedPost } from '../types/post';
import { db as defaultDb, ensureDbOpen, type KeepDatabase } from '../database/db';
import { PostRepository } from '../database/post-repository';
import { notifyLibraryChanged } from '../database/library-signal';
import { newId, nowIso } from '../utils/ids';
import { isSaveable, normalizeDraft, type NormalizedDraft } from './normalization-service';
import { generateTitle } from './title-generator';

export class UnsaveablePostError extends Error {
  constructor() {
    super('This post does not expose enough information to save.');
    this.name = 'UnsaveablePostError';
  }
}

export interface SaveOutcome {
  status: 'saved' | 'exists';
  post: SavedPost;
}

export function buildSavedPost(n: NormalizedDraft, now: string = nowIso()): SavedPost {
  const hasMetrics = n.reactions !== null || n.comments !== null || n.reposts !== null;
  return {
    id: newId(),
    platform: 'linkedin',
    schemaVersion: 1,
    author: { name: n.authorName, profileUrl: n.authorProfileUrl },
    content: {
      originalText: n.text,
      title: generateTitle(n.text, n.authorName),
      titleEdited: false,
      summary: null,
    },
    metadata: {
      postUrl: n.postUrl,
      externalId: n.externalId,
      domKey: n.domKey,
      fingerprint: n.fingerprint,
      reactions: n.reactions,
      comments: n.comments,
      reposts: n.reposts,
      publishedAt: n.publishedAt,
      publishedAtSource: n.publishedAtSource,
      metricsCapturedAt: hasMetrics ? now : null,
      media: n.media,
    },
    organization: { collectionId: null, status: 'unread', notes: '' },
    savedAt: now,
    updatedAt: now,
  };
}

/**
 * Refresh captured metadata on an existing post. User-owned fields
 * (title if edited, notes, status, collection) are never touched, and
 * known values are never replaced by unknown ones.
 */
export function mergeRefresh(existing: SavedPost, n: NormalizedDraft, now: string = nowIso()): SavedPost {
  const next: SavedPost = structuredClone(existing);
  const m = next.metadata;
  m.externalId ??= n.externalId;
  m.postUrl ??= n.postUrl;
  m.domKey ??= n.domKey;
  if (!m.fingerprint && n.fingerprint) m.fingerprint = n.fingerprint;
  if (!m.publishedAt && n.publishedAt) {
    m.publishedAt = n.publishedAt;
    m.publishedAtSource = n.publishedAtSource;
  }
  const gotMetrics = n.reactions !== null || n.comments !== null || n.reposts !== null;
  if (gotMetrics) {
    m.reactions = n.reactions ?? m.reactions;
    m.comments = n.comments ?? m.comments;
    m.reposts = n.reposts ?? m.reposts;
    m.metricsCapturedAt = now;
  }
  if (m.media.kind === 'none' && n.media.kind !== 'none') m.media = n.media;

  next.author.name ??= n.authorName;
  next.author.profileUrl ??= n.authorProfileUrl;
  if (n.text.length > next.content.originalText.length) {
    // The earlier capture may have been truncated; keep the fuller text.
    next.content.originalText = n.text;
    if (!next.content.titleEdited) next.content.title = generateTitle(n.text, next.author.name);
  }
  next.updatedAt = now;
  return next;
}

export class SaveService {
  private readonly posts: PostRepository;
  constructor(private readonly db: KeepDatabase = defaultDb) {
    this.posts = new PostRepository(db);
  }

  /**
   * Save a captured post. Deduplication and insert happen in one read-write
   * transaction, so rapid double clicks or parallel saves cannot create duplicates.
   */
  async save(draft: PostDraft): Promise<SaveOutcome> {
    await ensureDbOpen(this.db);
    const n = normalizeDraft(draft);
    if (!isSaveable(n)) throw new UnsaveablePostError();

    const outcome = await this.db.transaction('rw', this.db.posts, async (): Promise<SaveOutcome> => {
      const existing = await this.posts.findByKeys({
        externalId: n.externalId,
        postUrl: n.postUrl,
        domKey: n.domKey,
        fingerprint: n.fingerprint,
      });
      if (existing) {
        const refreshed = mergeRefresh(existing, n);
        await this.db.posts.put(refreshed);
        return { status: 'exists', post: refreshed };
      }
      const post = buildSavedPost(n);
      await this.db.posts.add(post);
      return { status: 'saved', post };
    });
    notifyLibraryChanged();
    return outcome;
  }
}
