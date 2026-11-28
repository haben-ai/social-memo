import { describe, expect, it } from 'vitest';
import { extractPostUrn, isLinkedInUrl, normalizePostUrl, normalizeProfileUrl, postUrlFromUrn, timestampFromUrn } from '../src/utils/linkedin-url';

describe('extractPostUrn', () => {
  it('reads plain and encoded URNs', () => {
    expect(extractPostUrn('urn:li:activity:7266000000000000000')).toBe('urn:li:activity:7266000000000000000');
    expect(extractPostUrn('urn%3Ali%3AugcPost%3A7399000000000000000')).toBe('urn:li:ugcPost:7399000000000000000');
    expect(extractPostUrn('https://www.linkedin.com/preload/embed-modal/?targetUrn=urn%3Ali%3AugcPost%3A123456789')).toBe('urn:li:ugcPost:123456789');
  });
  it('canonicalises type casing', () => {
    expect(extractPostUrn('urn:li:UGCPOST:1234567')).toBe('urn:li:ugcPost:1234567');
  });
  it('reads URNs from /feed/update and /posts slugs', () => {
    expect(extractPostUrn('https://www.linkedin.com/feed/update/urn:li:share:7100000000000000000/')).toBe('urn:li:share:7100000000000000000');
    expect(extractPostUrn('https://www.linkedin.com/posts/jane-doe_ai-rag-activity-7266000000000000000-AbCd?utm_source=share')).toBe(
      'urn:li:activity:7266000000000000000',
    );
  });
  it('returns null for unrelated input', () => {
    expect(extractPostUrn('https://www.linkedin.com/in/jane/')).toBeNull();
    expect(extractPostUrn('urn:li:member:12345678')).toBeNull();
    expect(extractPostUrn('')).toBeNull();
    expect(extractPostUrn(null)).toBeNull();
  });
});

describe('normalizePostUrl', () => {
  it('collapses equivalent links to one canonical permalink', () => {
    const canonical = 'https://www.linkedin.com/feed/update/urn:li:activity:7266000000000000000/';
    expect(normalizePostUrl('https://www.linkedin.com/feed/update/urn:li:activity:7266000000000000000?utm_source=x#c')).toBe(canonical);
    expect(normalizePostUrl('https://de.linkedin.com/feed/update/urn%3Ali%3Aactivity%3A7266000000000000000/')).toBe(canonical);
    expect(normalizePostUrl('https://www.linkedin.com/posts/jane_title-activity-7266000000000000000-x1Y2')).toBe(canonical);
    expect(normalizePostUrl('/feed/update/urn:li:activity:7266000000000000000')).toBe(canonical);
  });
  it('keeps URN-less pulse/posts paths without query', () => {
    expect(normalizePostUrl('https://www.linkedin.com/pulse/some-article-jane-doe/?trk=x')).toBe('https://www.linkedin.com/pulse/some-article-jane-doe/');
  });
  it('rejects non-LinkedIn and non-post URLs', () => {
    expect(normalizePostUrl('https://evil.example.com/feed/update/x')).toBeNull();
    expect(normalizePostUrl('https://www.linkedin.com/in/jane/')).toBeNull();
    expect(normalizePostUrl('javascript:alert(1)')).toBeNull();
    expect(normalizePostUrl('   ')).toBeNull();
  });
  it('round-trips with postUrlFromUrn', () => {
    expect(normalizePostUrl(postUrlFromUrn('urn:li:ugcPost:1234567'))).toBe(postUrlFromUrn('urn:li:ugcPost:1234567'));
  });
});

describe('normalizeProfileUrl', () => {
  it('strips tracking and locale', () => {
    expect(normalizeProfileUrl('https://fi.linkedin.com/in/jane-doe-123/?miniProfileUrn=abc&trk=feed')).toBe('https://www.linkedin.com/in/jane-doe-123/');
    expect(normalizeProfileUrl('/company/acme/posts/?feedView=all')).toBe('https://www.linkedin.com/company/acme/');
    expect(normalizeProfileUrl('https://www.linkedin.com/school/oxforduni/')).toBe('https://www.linkedin.com/school/oxforduni/');
  });
  it('decodes percent-encoded slugs', () => {
    expect(normalizeProfileUrl('https://www.linkedin.com/in/j%C3%B6rg-m/')).toBe('https://www.linkedin.com/in/jörg-m/');
  });
  it('rejects non-profile URLs', () => {
    expect(normalizeProfileUrl('https://www.linkedin.com/feed/')).toBeNull();
    expect(normalizeProfileUrl('https://example.com/in/jane')).toBeNull();
    expect(normalizeProfileUrl(undefined)).toBeNull();
  });
});

describe('timestampFromUrn', () => {
  it('decodes the creation time embedded in post ids', () => {
    // id = ms << 22  →  2026-11-27T01:30:09.830Z
    const ms = Date.parse('2026-11-27T01:30:09.830Z');
    const id = (BigInt(ms) << 22n) + 12345n;
    expect(timestampFromUrn(`urn:li:ugcPost:${id}`, Date.parse('2026-11-28T00:00:00Z'))).toBe('2026-11-27T01:30:09.830Z');
  });
  it('rejects implausible results', () => {
    expect(timestampFromUrn('urn:li:activity:1234567')).toBeNull(); // 1970
    const future = (BigInt(Date.parse('2030-01-01')) << 22n).toString();
    expect(timestampFromUrn(`urn:li:activity:${future}`, Date.parse('2026-01-01'))).toBeNull();
    expect(timestampFromUrn(null)).toBeNull();
  });
});

it('isLinkedInUrl', () => {
  expect(isLinkedInUrl('https://www.linkedin.com/feed/')).toBe(true);
  expect(isLinkedInUrl('https://linkedin.com.evil.io/')).toBe(false);
});
