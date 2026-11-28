import { describe, expect, it } from 'vitest';
import { filterPosts, isSortAvailable, sortPosts, tokenize } from '../src/services/search-service';
import { buildSavedPost } from '../src/services/save-service';
import { normalizeDraft } from '../src/services/normalization-service';
import type { Collection } from '../src/types/collection';
import type { SavedPost } from '../src/types/post';

const col: Collection = { id: 'c1', name: 'AI & Engineering', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

function post(over: { text: string; author?: string; notes?: string; reactions?: number | null; comments?: number | null; savedAt: string; status?: SavedPost['organization']['status']; collectionId?: string | null; title?: string }): SavedPost {
  const p = buildSavedPost(normalizeDraft({ text: over.text, authorName: over.author ?? null, reactions: over.reactions ?? null, comments: over.comments ?? null }), over.savedAt);
  p.organization.notes = over.notes ?? '';
  p.organization.status = over.status ?? 'unread';
  p.organization.collectionId = over.collectionId ?? null;
  if (over.title) p.content.title = over.title;
  return p;
}

const posts = [
  post({ text: 'Retrieval augmented generation in production.', author: 'Jane Doe', reactions: 500, comments: 40, savedAt: '2026-11-01T00:00:00Z', collectionId: 'c1' }),
  post({ text: 'How I negotiated my first engineering salary.', author: 'Ola Nordmann', notes: 'useful for career', reactions: 50, savedAt: '2026-11-03T00:00:00Z', status: 'read' }),
  post({ text: 'Café culture and remote work.', author: 'Zoë Müller', savedAt: '2026-11-02T00:00:00Z', status: 'reading' }),
];

describe('search', () => {
  const all = { query: '', status: 'all' as const, collectionId: 'all' as const };
  it('tokenizes and folds accents', () => {
    expect(tokenize('  Café   ZOË ')).toEqual(['cafe', 'zoe']);
  });
  it('searches title, text, author, notes and collection name', () => {
    const q = (query: string) => filterPosts(posts, [col], { ...all, query }, 'recent').map((p) => p.author.name);
    expect(q('retrieval')).toEqual(['Jane Doe']);
    expect(q('nordmann')).toEqual(['Ola Nordmann']);
    expect(q('career')).toEqual(['Ola Nordmann']); // note
    expect(q('engineering')).toEqual(['Ola Nordmann', 'Jane Doe']); // text + collection name; title hit ranks first
    expect(q('cafe muller')).toEqual(['Zoë Müller']); // accent-insensitive, all tokens required
    expect(q('cafe jane')).toEqual([]);
  });
  it('filters by status and collection', () => {
    expect(filterPosts(posts, [col], { ...all, status: 'read' }, 'recent')).toHaveLength(1);
    expect(filterPosts(posts, [col], { ...all, collectionId: 'c1' }, 'recent')).toHaveLength(1);
    expect(filterPosts(posts, [col], { ...all, collectionId: 'none' }, 'recent')).toHaveLength(2);
  });
});

describe('sorting', () => {
  const names = (ps: SavedPost[]) => ps.map((p) => p.author.name);
  it('sorts by saved date both ways', () => {
    expect(names(sortPosts(posts, 'recent'))).toEqual(['Ola Nordmann', 'Zoë Müller', 'Jane Doe']);
    expect(names(sortPosts(posts, 'oldest'))).toEqual(['Jane Doe', 'Zoë Müller', 'Ola Nordmann']);
  });
  it('puts posts without the metric last instead of treating them as 0', () => {
    expect(names(sortPosts(posts, 'reactions'))).toEqual(['Jane Doe', 'Ola Nordmann', 'Zoë Müller']);
    expect(names(sortPosts(posts, 'comments'))).toEqual(['Jane Doe', 'Ola Nordmann', 'Zoë Müller']);
  });
  it('sorts by title', () => {
    expect(sortPosts(posts, 'title').map((p) => p.content.title[0])).toEqual(['C', 'H', 'R']);
  });
  it('reports when engagement sorting has no data', () => {
    const none = [post({ text: 'No metrics here at all', savedAt: '2026-01-01T00:00:00Z' })];
    expect(isSortAvailable(none, 'reactions')).toBe(false);
    expect(isSortAvailable(none, 'recent')).toBe(true);
    expect(isSortAvailable(posts, 'comments')).toBe(true);
  });
});

import { previewText } from '../src/components/PostCard';
describe('card preview', () => {
  it('drops the leading sentence already shown as the title', () => {
    expect(previewText('Design systems are products. Treat them that way.', 'Design systems are products')).toBe('Treat them that way.');
    expect(previewText('Short text', 'Different title')).toBe('Short text');
  });
});
