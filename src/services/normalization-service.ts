import type { MediaKind, PostDraft, PostMedia, PublishedAtSource } from '../types/post';
import { extractPostUrn, normalizePostUrl, normalizeProfileUrl, postUrlFromUrn, timestampFromUrn } from '../utils/linkedin-url';
import { computeFingerprint } from '../utils/deduplication';

export const MAX_TEXT_LENGTH = 20_000;
const MAX_NAME_LENGTH = 200;
const MEDIA_KINDS: readonly MediaKind[] = ['none', 'image', 'video', 'document', 'link'];

/**
 * Parse an engagement count as LinkedIn renders it: "66", "1,234", "1 234", "1.2K", "3M",
 * "66 reactions". Returns null if there is no number — never 0 by assumption.
 */
export function parseCount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const text = raw.replace(/[​-‍⁠﻿  ]/g, ' ').trim();
  const m = text.match(/(\d{1,3}(?:[,\s]\d{3})+|\d+(?:[.,]\d+)?)\s*([KkMm])?\b/);
  if (!m || !m[1]) return null;
  let numStr = m[1];
  const suffix = m[2]?.toUpperCase();
  if (/^\d{1,3}([,\s]\d{3})+$/.test(numStr)) numStr = numStr.replace(/[,\s]/g, '');
  else numStr = numStr.replace(',', '.');
  const value = Number(numStr);
  if (!Number.isFinite(value) || value < 0) return null;
  const mult = suffix === 'K' ? 1_000 : suffix === 'M' ? 1_000_000 : 1;
  return Math.round(value * mult);
}

function cleanCount(n: unknown): number | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

/** Normalize post text: unify newlines, strip zero-width chars and trailing "…more". */
export function normalizeText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\s*(…|\.\.\.)\s*(see\s+)?more\s*$/i, '')
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

export function normalizeName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  return name.length > 0 ? name : null;
}

function normalizeIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function normalizeMedia(media: PostMedia | null | undefined): PostMedia {
  if (!media || !MEDIA_KINDS.includes(media.kind)) return { kind: 'none', count: 0 };
  const count = cleanCount(media.count) ?? 0;
  return media.kind === 'none' ? { kind: 'none', count: 0 } : { kind: media.kind, count: Math.max(1, count) };
}

export interface NormalizedDraft {
  authorName: string | null;
  authorProfileUrl: string | null;
  text: string;
  postUrl: string | null;
  externalId: string | null;
  domKey: string | null;
  fingerprint: string;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  publishedAt: string | null;
  publishedAtSource: PublishedAtSource;
  media: PostMedia;
}

/** Turn whatever the content script managed to capture into clean, validated fields. */
export function normalizeDraft(draft: PostDraft): NormalizedDraft {
  const authorName = normalizeName(draft.authorName);
  const text = normalizeText(draft.text);
  const externalId = extractPostUrn(draft.externalId) ?? extractPostUrn(draft.postUrl);
  const postUrl = externalId ? postUrlFromUrn(externalId) : normalizePostUrl(draft.postUrl);

  let publishedAt: string | null = null;
  let publishedAtSource: PublishedAtSource = null;
  const fromUrn = timestampFromUrn(externalId);
  if (fromUrn) {
    publishedAt = fromUrn;
    publishedAtSource = 'urn';
  } else {
    const fromDom = normalizeIso(draft.publishedAt);
    if (fromDom) {
      publishedAt = fromDom;
      publishedAtSource = 'datetime';
    }
  }

  const domKey = typeof draft.domKey === 'string' && /^[\w-]{6,120}$/.test(draft.domKey) ? draft.domKey : null;

  return {
    authorName,
    authorProfileUrl: normalizeProfileUrl(draft.authorProfileUrl),
    text,
    postUrl,
    externalId,
    domKey,
    fingerprint: computeFingerprint(authorName, text),
    reactions: cleanCount(draft.reactions),
    comments: cleanCount(draft.comments),
    reposts: cleanCount(draft.reposts),
    publishedAt,
    publishedAtSource,
    media: normalizeMedia(draft.media),
  };
}

/** A draft is worth saving only if we can identify and show *something*. */
export function isSaveable(n: NormalizedDraft): boolean {
  return !!(n.externalId || n.postUrl || n.text || (n.authorName && n.domKey));
}
