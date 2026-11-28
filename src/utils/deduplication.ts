import type { PostLookupKeys, SavedPost } from '../types/post';

/** Lowercase, strip zero-width chars and "see more" artefacts, collapse whitespace. */
export function normalizeForFingerprint(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .normalize('NFKC')
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/(…|\.\.\.)\s*(see\s+)?more\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** cyrb53 — small, fast, well-distributed 53-bit string hash. */
export function hashString(input: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Fingerprints shorter than this many normalized characters are too weak to dedupe on. */
export const MIN_FINGERPRINT_TEXT = 24;

/**
 * Content fingerprint: author + first 400 normalized characters of text.
 * Returns '' when there is not enough text to make it meaningful.
 */
export function computeFingerprint(authorName: string | null | undefined, text: string | null | undefined): string {
  const body = normalizeForFingerprint(text).slice(0, 400);
  if (body.length < MIN_FINGERPRINT_TEXT) return '';
  return `fp_${hashString(`${normalizeForFingerprint(authorName)}|${body}`)}`;
}

export type MatchReason = 'externalId' | 'postUrl' | 'domKey' | 'fingerprint';

/**
 * Decide whether a saved post matches lookup keys, strongest key first.
 * A conflicting strong key (different URN) vetoes weaker matches.
 */
export function matchPost(post: SavedPost, keys: PostLookupKeys): MatchReason | null {
  const m = post.metadata;
  if (keys.externalId && m.externalId) return keys.externalId === m.externalId ? 'externalId' : null;
  if (keys.postUrl && m.postUrl && keys.postUrl === m.postUrl) return 'postUrl';
  if (keys.domKey && m.domKey && keys.domKey === m.domKey) return 'domKey';
  if (keys.fingerprint && m.fingerprint && keys.fingerprint === m.fingerprint) return 'fingerprint';
  return null;
}

export function findDuplicate(posts: readonly SavedPost[], keys: PostLookupKeys): SavedPost | null {
  const order: MatchReason[] = ['externalId', 'postUrl', 'domKey', 'fingerprint'];
  let best: { post: SavedPost; rank: number } | null = null;
  for (const post of posts) {
    const reason = matchPost(post, keys);
    if (!reason) continue;
    const rank = order.indexOf(reason);
    if (!best || rank < best.rank) best = { post, rank };
    if (rank === 0) break;
  }
  return best?.post ?? null;
}
