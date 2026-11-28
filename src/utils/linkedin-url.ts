/**
 * LinkedIn URL helpers. Pure functions — safe in content script, service worker and tests.
 */

const LINKEDIN_ORIGIN = 'https://www.linkedin.com';
const URN_TYPES = ['activity', 'ugcPost', 'share'] as const;
export type PostUrnType = (typeof URN_TYPES)[number];

const URN_RE = /urn:li:(activity|ugcPost|share):(\d{6,25})/i;
// Slugs like /posts/jane-doe_some-title-activity-7123456789012345678-AbCd
const SLUG_RE = /-(activity|ugcPost|share)-(\d{6,25})(?:-|$|\/)/i;

function canonicalType(raw: string): PostUrnType | null {
  const lower = raw.toLowerCase();
  if (lower === 'activity') return 'activity';
  if (lower === 'ugcpost') return 'ugcPost';
  if (lower === 'share') return 'share';
  return null;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Extract a normalized post URN (`urn:li:<type>:<id>`) from a URN, URL or encoded URL. */
export function extractPostUrn(input: string | null | undefined): string | null {
  if (!input) return null;
  const decoded = safeDecode(safeDecode(input));
  const m = decoded.match(URN_RE) ?? decoded.match(SLUG_RE);
  if (!m || !m[1] || !m[2]) return null;
  const type = canonicalType(m[1]);
  return type ? `urn:li:${type}:${m[2]}` : null;
}

/** Canonical permalink for a post URN. */
export function postUrlFromUrn(urn: string): string {
  return `${LINKEDIN_ORIGIN}/feed/update/${urn}/`;
}

function isLinkedInHost(hostname: string): boolean {
  return hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com');
}

function parseUrl(input: string): URL | null {
  try {
    return new URL(input.trim(), LINKEDIN_ORIGIN);
  } catch {
    return null;
  }
}

/**
 * Normalize a LinkedIn post URL so equivalent links compare equal.
 * URN-bearing links become `/feed/update/<urn>/`; other LinkedIn links lose
 * query string, hash and locale subdomain. Non-LinkedIn URLs return null.
 */
export function normalizePostUrl(input: string | null | undefined): string | null {
  if (!input || !input.trim()) return null;
  const urn = extractPostUrn(input);
  if (urn) return postUrlFromUrn(urn);
  const url = parseUrl(input);
  if (!url || !isLinkedInHost(url.hostname) || url.protocol !== 'https:') return null;
  const path = url.pathname.replace(/\/+$/, '');
  if (!/^\/(posts|feed\/update|pulse)\//.test(path + '/')) return null;
  return `${LINKEDIN_ORIGIN}${path}/`;
}

/** Normalize an author profile / company / school / showcase page URL. */
export function normalizeProfileUrl(input: string | null | undefined): string | null {
  if (!input || !input.trim()) return null;
  const url = parseUrl(input);
  if (!url || !isLinkedInHost(url.hostname)) return null;
  const m = url.pathname.match(/^\/(in|company|school|showcase)\/([^/?#]+)/);
  if (!m || !m[1] || !m[2]) return null;
  return `${LINKEDIN_ORIGIN}/${m[1]}/${safeDecode(m[2])}/`;
}

/**
 * LinkedIn post IDs embed their creation time: the first 41 bits are a
 * Unix timestamp in milliseconds. Returns null if the result is implausible.
 */
export function timestampFromUrn(urn: string | null | undefined, now: number = Date.now()): string | null {
  if (!urn) return null;
  const m = urn.match(/:(\d{6,25})$/);
  if (!m || !m[1]) return null;
  try {
    const ms = Number(BigInt(m[1]) >> 22n);
    const earliest = Date.UTC(2010, 0, 1);
    if (!Number.isFinite(ms) || ms < earliest || ms > now + 86_400_000) return null;
    return new Date(ms).toISOString();
  } catch {
    return null;
  }
}

export function isLinkedInUrl(input: string | null | undefined): boolean {
  if (!input) return false;
  const url = parseUrl(input);
  return !!url && isLinkedInHost(url.hostname);
}
