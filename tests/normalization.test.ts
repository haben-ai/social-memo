import { describe, expect, it } from 'vitest';
import { isSaveable, normalizeDraft, normalizeText, parseCount } from '../src/services/normalization-service';

describe('parseCount', () => {
  it.each([
    ['66', 66],
    ['1,204', 1204],
    ['1 204', 1204],
    ['1.2K', 1200],
    ['12K', 12000],
    ['3M', 3_000_000],
    ['2,5K', 2500],
    ['66 reactions', 66],
    ['  87 ', 87],
  ])('%s → %s', (raw, expected) => {
    expect(parseCount(raw)).toBe(expected);
  });
  it.each([[''], ['​'], ['Comment'], [null], [undefined]])('%s → null (never assumed 0)', (raw) => {
    expect(parseCount(raw as string)).toBeNull();
  });
});

describe('normalizeText', () => {
  it('normalises whitespace and strips "…more"', () => {
    expect(normalizeText('Hello​  world\r\n\r\n\r\n\r\nNext …more')).toBe('Hello world\n\nNext');
    expect(normalizeText('Line ... see more')).toBe('Line');
  });
});

describe('normalizeDraft', () => {
  it('derives URL and published date from the URN', () => {
    const ms = Date.parse('2026-11-20T10:00:00.000Z');
    const urn = `urn:li:ugcPost:${(BigInt(ms) << 22n).toString()}`;
    const n = normalizeDraft({ externalId: urn, text: 'x'.repeat(40), authorName: '  Jane   Doe ' });
    expect(n.postUrl).toBe(`https://www.linkedin.com/feed/update/${urn}/`);
    expect(n.publishedAt).toBe('2026-11-20T10:00:00.000Z');
    expect(n.publishedAtSource).toBe('urn');
    expect(n.authorName).toBe('Jane Doe');
  });
  it('uses <time datetime> only when there is no URN', () => {
    const n = normalizeDraft({ text: 'hello', publishedAt: '2025-01-02T03:04:05Z' });
    expect(n.publishedAt).toBe('2025-01-02T03:04:05.000Z');
    expect(n.publishedAtSource).toBe('datetime');
  });
  it('keeps missing data missing', () => {
    const n = normalizeDraft({ text: 'Some text' });
    expect(n.authorName).toBeNull();
    expect(n.authorProfileUrl).toBeNull();
    expect(n.reactions).toBeNull();
    expect(n.comments).toBeNull();
    expect(n.reposts).toBeNull();
    expect(n.publishedAt).toBeNull();
    expect(n.media).toEqual({ kind: 'none', count: 0 });
  });
  it('rejects invalid numbers and dom keys', () => {
    const n = normalizeDraft({ text: 't', reactions: -3, comments: Number.NaN, reposts: 2.6, domKey: '<script>' });
    expect(n.reactions).toBeNull();
    expect(n.comments).toBeNull();
    expect(n.reposts).toBe(3);
    expect(n.domKey).toBeNull();
  });
  it('isSaveable requires some identity or content', () => {
    expect(isSaveable(normalizeDraft({}))).toBe(false);
    expect(isSaveable(normalizeDraft({ authorName: 'Jane' }))).toBe(false);
    expect(isSaveable(normalizeDraft({ authorName: 'Jane', domKey: 'abcdef123' }))).toBe(true);
    expect(isSaveable(normalizeDraft({ externalId: 'urn:li:activity:1234567' }))).toBe(true);
  });
});
