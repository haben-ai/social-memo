import { describe, expect, it } from 'vitest';
import { computeFingerprint, findDuplicate, hashString, matchPost } from '../src/utils/deduplication';
import { buildSavedPost } from '../src/services/save-service';
import { normalizeDraft } from '../src/services/normalization-service';
import { LONG_TEXT } from './helpers';

const make = (d: Parameters<typeof normalizeDraft>[0]) => buildSavedPost(normalizeDraft(d));

describe('fingerprint', () => {
  it('is stable across whitespace, case and "…more" differences', () => {
    const a = computeFingerprint('Jane Doe', LONG_TEXT);
    const b = computeFingerprint(' jane  doe ', `${LONG_TEXT.toUpperCase().replace(/\n/g, '  ')} …more`);
    expect(a).toBe(b);
    expect(a).toMatch(/^fp_/);
  });
  it('differs for different authors', () => {
    expect(computeFingerprint('A', LONG_TEXT)).not.toBe(computeFingerprint('B', LONG_TEXT));
  });
  it('is empty when there is too little text to be meaningful', () => {
    expect(computeFingerprint('Jane', 'Congrats!')).toBe('');
  });
  it('hashString is deterministic', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
});

describe('matchPost / findDuplicate', () => {
  const withUrn = make({ externalId: 'urn:li:activity:7266000000000000000', text: LONG_TEXT, authorName: 'Jane' });
  const withDomKey = make({ domKey: 'AbCdEf123456', text: 'Another post with enough text to fingerprint', authorName: 'Ann' });

  it('matches by URN first', () => {
    expect(matchPost(withUrn, { externalId: 'urn:li:activity:7266000000000000000' })).toBe('externalId');
  });
  it('a different URN vetoes weaker matches', () => {
    expect(matchPost(withUrn, { externalId: 'urn:li:activity:7000000000000000000', fingerprint: withUrn.metadata.fingerprint })).toBeNull();
  });
  it('falls back to dom key and fingerprint', () => {
    expect(matchPost(withDomKey, { domKey: 'AbCdEf123456' })).toBe('domKey');
    expect(matchPost(withUrn, { fingerprint: withUrn.metadata.fingerprint })).toBe('fingerprint');
  });
  it('findDuplicate prefers the strongest match', () => {
    const fpTwin = make({ text: LONG_TEXT, authorName: 'Jane' });
    expect(findDuplicate([fpTwin, withUrn], { externalId: withUrn.metadata.externalId, fingerprint: fpTwin.metadata.fingerprint })?.id).toBe(withUrn.id);
    expect(findDuplicate([withDomKey], { domKey: 'nope12345' })).toBeNull();
  });
});
