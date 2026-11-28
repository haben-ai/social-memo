export type ReadingStatus = 'unread' | 'reading' | 'read';
export const READING_STATUSES: readonly ReadingStatus[] = ['unread', 'reading', 'read'];

export type MediaKind = 'none' | 'image' | 'video' | 'document' | 'link';

/** How `publishedAt` was obtained. Never guessed from relative labels like "3d". */
export type PublishedAtSource = 'urn' | 'datetime' | null;

export interface PostMedia {
  kind: MediaKind;
  /** Number of visible media items of that kind (e.g. images in a gallery). */
  count: number;
}

export interface SavedPost {
  /** Stable random UUID. Never derived from position or array index. */
  id: string;
  platform: 'linkedin';
  schemaVersion: 1;

  author: {
    name: string | null;
    profileUrl: string | null;
  };

  content: {
    originalText: string;
    title: string;
    /** True once the user has edited the title; refreshes never overwrite it. */
    titleEdited: boolean;
    summary: string | null;
  };

  metadata: {
    /** Canonical permalink. Null when LinkedIn did not expose one. */
    postUrl: string | null;
    /** Normalized URN, e.g. `urn:li:ugcPost:123`. */
    externalId: string | null;
    /** LinkedIn's per-post component key; stable across reloads, used to show "Kept" state passively. */
    domKey: string | null;
    /** Content hash of author + text; last-resort deduplication key. */
    fingerprint: string;
    reactions: number | null;
    comments: number | null;
    reposts: number | null;
    publishedAt: string | null;
    publishedAtSource: PublishedAtSource;
    /** When engagement numbers were read from the page. */
    metricsCapturedAt: string | null;
    media: PostMedia;
  };

  organization: {
    collectionId: string | null;
    status: ReadingStatus;
    notes: string;
  };

  savedAt: string;
  updatedAt: string;
}

/**
 * Raw data captured by the content script before normalization.
 * Everything is optional: LinkedIn may expose none of it.
 */
export interface PostDraft {
  authorName?: string | null;
  authorProfileUrl?: string | null;
  text?: string | null;
  postUrl?: string | null;
  externalId?: string | null;
  domKey?: string | null;
  reactions?: number | null;
  comments?: number | null;
  reposts?: number | null;
  publishedAt?: string | null;
  media?: PostMedia | null;
}

/** Passive identifiers the content script can compute for every visible post without interaction. */
export interface PostLookupKeys {
  externalId?: string | null;
  postUrl?: string | null;
  domKey?: string | null;
  fingerprint?: string | null;
}

export type SortOrder = 'recent' | 'oldest' | 'reactions' | 'comments' | 'title';
