import { describe, expect, it } from 'vitest';
import { TITLE_MAX_LENGTH, generateTitle, sanitizeUserTitle, truncateTitle } from '../src/services/title-generator';

describe('generateTitle', () => {
  it('uses the first sentence', () => {
    expect(generateTitle('We open-sourced our RAG evaluation harness. It took two years. Details below.')).toBe(
      'We open-sourced our RAG evaluation harness',
    );
  });
  it('skips emoji, bullets and leading symbols', () => {
    expect(generateTitle('🚀🚀 — Big launch today: KEEP 1.0 is live!\nMore text')).toBe('Big launch today: KEEP 1.0 is live!');
  });
  it('joins a short hook with the next line', () => {
    expect(generateTitle('Big news!\nWe are hiring three platform engineers in Helsinki.')).toBe(
      'Big news! We are hiring three platform engineers in Helsinki',
    );
  });
  it('ignores URL-only and hashtag-only lines', () => {
    expect(generateTitle('https://lnkd.in/abc123\n#ai #ml\nTransformers explained for product managers.')).toBe(
      'Transformers explained for product managers',
    );
  });
  it('truncates long text on a word boundary', () => {
    const t = generateTitle('word '.repeat(80));
    expect(t.length).toBeLessThanOrEqual(TITLE_MAX_LENGTH);
    expect(t.endsWith('…')).toBe(true);
    expect(t).not.toMatch(/\s…$/);
  });
  it('falls back to author or a neutral label when there is no text', () => {
    expect(generateTitle('', 'Jane Doe')).toBe('Post by Jane Doe');
    expect(generateTitle('   \n  ', null)).toBe('Untitled post');
    expect(generateTitle(null)).toBe('Untitled post');
    expect(generateTitle('🔥🔥🔥', 'Ann')).toBe('Post by Ann');
  });
  it('is deterministic', () => {
    const text = 'Same input. Same output.';
    expect(generateTitle(text)).toBe(generateTitle(text));
  });
});

describe('truncateTitle / sanitizeUserTitle', () => {
  it('does not cut short strings', () => {
    expect(truncateTitle('short')).toBe('short');
  });
  it('cleans user titles', () => {
    expect(sanitizeUserTitle('  My   title \n')).toBe('My title');
    expect(sanitizeUserTitle('   ')).toBeNull();
    expect(sanitizeUserTitle('x'.repeat(500))?.length).toBe(200);
  });
});
