import type { Collection } from '../types/collection';
import type { MediaKind, ReadingStatus, SavedPost } from '../types/post';
import { READING_STATUSES } from '../types/post';
import { db as defaultDb, type KeepDatabase } from '../database/db';
import { PostRepository } from '../database/post-repository';
import { notifyLibraryChanged } from '../database/library-signal';
import { extractPostUrn, normalizePostUrl, normalizeProfileUrl, postUrlFromUrn } from '../utils/linkedin-url';
import { computeFingerprint } from '../utils/deduplication';
import { newId, nowIso } from '../utils/ids';
import { normalizeText } from './normalization-service';
import { generateTitle } from './title-generator';
import { CURRENT_SCHEMA_VERSION } from '../database/migrations';

export const BACKUP_FORMAT = 'keep-backup';
export const BACKUP_VERSION = 1;
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
export const MAX_IMPORT_POSTS = 50_000;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: string;
  posts: SavedPost[];
  collections: Collection[];
}

export interface ValidationResult {
  ok: boolean;
  backup: Backup | null;
  /** Human-readable problems that prevented import. */
  errors: string[];
  /** Entries skipped because they were malformed (import can still proceed). */
  invalidPosts: number;
  invalidCollections: number;
}

export interface ImportReport {
  added: number;
  skippedDuplicates: number;
  collectionsCreated: number;
  collectionsMatched: number;
  invalidPosts: number;
}

export async function exportLibrary(database: KeepDatabase = defaultDb): Promise<Backup> {
  const [posts, collections] = await Promise.all([database.posts.toArray(), database.collections.toArray()]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: nowIso(),
    posts,
    collections,
  };
}

export function backupFileName(date: Date = new Date()): string {
  return `keep-library-${date.toISOString().slice(0, 10)}.json`;
}

// ---------- validation ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const strOr = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
const iso = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const MEDIA: readonly MediaKind[] = ['none', 'image', 'video', 'document', 'link'];

function validateCollection(raw: unknown): Collection | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id);
  const name = str(raw.name)?.replace(/\s+/g, ' ').trim();
  if (!id || !name || name.length > 60) return null;
  const created = iso(raw.createdAt) ?? nowIso();
  return { id, name, createdAt: created, updatedAt: iso(raw.updatedAt) ?? created };
}

/** Rebuilds a post from untrusted JSON, keeping only known, well-typed fields. */
export function validatePost(raw: unknown): SavedPost | null {
  if (!isObj(raw)) return null;
  const author = isObj(raw.author) ? raw.author : {};
  const content = isObj(raw.content) ? raw.content : {};
  const meta = isObj(raw.metadata) ? raw.metadata : {};
  const org = isObj(raw.organization) ? raw.organization : {};
  const media = isObj(meta.media) ? meta.media : {};

  const text = normalizeText(str(content.originalText));
  const externalId = extractPostUrn(str(meta.externalId)) ?? extractPostUrn(str(meta.postUrl));
  const postUrl = externalId ? postUrlFromUrn(externalId) : normalizePostUrl(str(meta.postUrl));
  const authorName = str(author.name)?.trim() || null;
  if (!text && !externalId && !postUrl) return null;

  const savedAt = iso(raw.savedAt);
  if (!savedAt) return null;
  const status = str(org.status) as ReadingStatus | null;
  const titleRaw = str(content.title)?.replace(/\s+/g, ' ').trim().slice(0, 200);
  const mediaKind = str(media.kind) as MediaKind | null;

  return {
    id: str(raw.id) && /^[\w-]{8,64}$/.test(raw.id as string) ? (raw.id as string) : newId(),
    platform: 'linkedin',
    schemaVersion: 1,
    author: { name: authorName, profileUrl: normalizeProfileUrl(str(author.profileUrl)) },
    content: {
      originalText: text,
      title: titleRaw || generateTitle(text, authorName),
      titleEdited: content.titleEdited === true && !!titleRaw,
      summary: str(content.summary),
    },
    metadata: {
      postUrl,
      externalId,
      domKey: str(meta.domKey),
      fingerprint: str(meta.fingerprint) || computeFingerprint(authorName, text),
      reactions: num(meta.reactions),
      comments: num(meta.comments),
      reposts: num(meta.reposts),
      publishedAt: iso(meta.publishedAt),
      publishedAtSource: meta.publishedAtSource === 'urn' || meta.publishedAtSource === 'datetime' ? meta.publishedAtSource : null,
      metricsCapturedAt: iso(meta.metricsCapturedAt),
      media: mediaKind && MEDIA.includes(mediaKind) ? { kind: mediaKind, count: num(media.count) ?? 0 } : { kind: 'none', count: 0 },
    },
    organization: {
      collectionId: str(org.collectionId),
      status: status && READING_STATUSES.includes(status) ? status : 'unread',
      notes: strOr(org.notes, '').slice(0, 10_000),
    },
    savedAt,
    updatedAt: iso(raw.updatedAt) ?? savedAt,
  };
}

export function validateBackup(input: unknown): ValidationResult {
  const fail = (msg: string): ValidationResult => ({ ok: false, backup: null, errors: [msg], invalidPosts: 0, invalidCollections: 0 });
  if (!isObj(input)) return fail('The file is not a KEEP backup.');
  if (input.format !== BACKUP_FORMAT) return fail('The file is not a KEEP backup (missing "keep-backup" format marker).');
  if (typeof input.version !== 'number' || input.version > BACKUP_VERSION)
    return fail('This backup was made by a newer version of KEEP. Please update the extension first.');
  if (!Array.isArray(input.posts)) return fail('The backup contains no post list.');
  if (input.posts.length > MAX_IMPORT_POSTS) return fail(`The backup has more than ${MAX_IMPORT_POSTS} posts.`);
  const rawCollections = Array.isArray(input.collections) ? input.collections : [];

  const posts: SavedPost[] = [];
  let invalidPosts = 0;
  for (const p of input.posts) {
    const v = validatePost(p);
    if (v) posts.push(v);
    else invalidPosts++;
  }
  const collections: Collection[] = [];
  let invalidCollections = 0;
  for (const c of rawCollections) {
    const v = validateCollection(c);
    if (v) collections.push(v);
    else invalidCollections++;
  }
  if (posts.length === 0 && collections.length === 0)
    return { ok: false, backup: null, errors: ['The backup does not contain any valid posts or collections.'], invalidPosts, invalidCollections };

  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: input.version,
      schemaVersion: typeof input.schemaVersion === 'number' ? input.schemaVersion : 1,
      exportedAt: iso(input.exportedAt) ?? nowIso(),
      posts,
      collections,
    },
    errors: [],
    invalidPosts,
    invalidCollections,
  };
}

export function parseBackupText(text: string): ValidationResult {
  if (text.length > MAX_IMPORT_BYTES)
    return { ok: false, backup: null, errors: ['The file is too large.'], invalidPosts: 0, invalidCollections: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, backup: null, errors: ['The file is not valid JSON.'], invalidPosts: 0, invalidCollections: 0 };
  }
  return validateBackup(parsed);
}

/**
 * Merge a validated backup into the library. Existing posts are never
 * overwritten: duplicates (same URN / URL / content) are skipped.
 * Collections are matched by name, case-insensitively.
 */
export async function importBackup(validation: ValidationResult, database: KeepDatabase = defaultDb): Promise<ImportReport> {
  if (!validation.ok || !validation.backup) throw new Error('Cannot import an invalid backup.');
  const backup = validation.backup;
  const repo = new PostRepository(database);

  const report = await database.transaction('rw', database.posts, database.collections, async () => {
    const r: ImportReport = { added: 0, skippedDuplicates: 0, collectionsCreated: 0, collectionsMatched: 0, invalidPosts: validation.invalidPosts };

    const existingCollections = await database.collections.toArray();
    const byName = new Map(existingCollections.map((c) => [c.name.toLowerCase(), c.id]));
    const idMap = new Map<string, string>();
    for (const c of backup.collections) {
      const match = byName.get(c.name.toLowerCase());
      if (match) {
        idMap.set(c.id, match);
        r.collectionsMatched++;
        continue;
      }
      const id = (await database.collections.get(c.id)) ? newId() : c.id;
      await database.collections.add({ ...c, id });
      byName.set(c.name.toLowerCase(), id);
      idMap.set(c.id, id);
      r.collectionsCreated++;
    }

    for (const post of backup.posts) {
      const dup = await repo.findByKeys({
        externalId: post.metadata.externalId,
        postUrl: post.metadata.postUrl,
        domKey: post.metadata.domKey,
        fingerprint: post.metadata.fingerprint,
      });
      if (dup) {
        r.skippedDuplicates++;
        continue;
      }
      const cid = post.organization.collectionId;
      const mapped = cid ? idMap.get(cid) ?? ((await database.collections.get(cid)) ? cid : null) : null;
      const id = (await database.posts.get(post.id)) ? newId() : post.id;
      await database.posts.add({ ...post, id, organization: { ...post.organization, collectionId: mapped } });
      r.added++;
    }
    return r;
  });
  notifyLibraryChanged();
  return report;
}
