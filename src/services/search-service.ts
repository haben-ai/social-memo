import type { Collection } from '../types/collection';
import type { ReadingStatus, SavedPost, SortOrder } from '../types/post';

export interface LibraryFilter {
  query: string;
  status: ReadingStatus | 'all';
  /** 'all', 'none' (unassigned) or a collection id. */
  collectionId: string | 'all' | 'none';
}

export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function fold(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/** Builds the searchable haystack for a post: title, text, author, notes, collection name. */
export function searchableText(post: SavedPost, collectionName: string | null): string {
  return fold(
    [post.content.title, post.content.originalText, post.author.name ?? '', post.organization.notes, collectionName ?? ''].join('\n'),
  );
}

export function matchesQuery(haystack: string, tokens: readonly string[]): boolean {
  return tokens.every((t) => haystack.includes(t));
}

/** Rank: title hits > author hits > everything else; ties keep the chosen sort order. */
function relevance(post: SavedPost, tokens: readonly string[]): number {
  const title = fold(post.content.title);
  const author = fold(post.author.name ?? '');
  let score = 0;
  for (const t of tokens) {
    if (title.includes(t)) score += 3;
    if (author.includes(t)) score += 2;
  }
  return score;
}

const byString = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/**
 * Engagement sorts put posts without the metric last, instead of pretending they have 0.
 */
export function sortPosts(posts: SavedPost[], order: SortOrder): SavedPost[] {
  const metric = (p: SavedPost) => (order === 'reactions' ? p.metadata.reactions : p.metadata.comments);
  return [...posts].sort((a, b) => {
    switch (order) {
      case 'oldest':
        return a.savedAt.localeCompare(b.savedAt);
      case 'title':
        return byString(a.content.title, b.content.title);
      case 'reactions':
      case 'comments': {
        const ma = metric(a);
        const mb = metric(b);
        if (ma === null && mb === null) return b.savedAt.localeCompare(a.savedAt);
        if (ma === null) return 1;
        if (mb === null) return -1;
        return mb - ma || b.savedAt.localeCompare(a.savedAt);
      }
      case 'recent':
      default:
        return b.savedAt.localeCompare(a.savedAt);
    }
  });
}

/** True if at least one post has the metric, i.e. the sort is meaningful. */
export function isSortAvailable(posts: readonly SavedPost[], order: SortOrder): boolean {
  if (order === 'reactions') return posts.some((p) => p.metadata.reactions !== null);
  if (order === 'comments') return posts.some((p) => p.metadata.comments !== null);
  return true;
}

export function filterPosts(
  posts: readonly SavedPost[],
  collections: readonly Collection[],
  filter: LibraryFilter,
  order: SortOrder,
): SavedPost[] {
  const names = new Map(collections.map((c) => [c.id, c.name]));
  const tokens = tokenize(filter.query);
  const result = posts.filter((p) => {
    if (filter.status !== 'all' && p.organization.status !== filter.status) return false;
    if (filter.collectionId === 'none' && p.organization.collectionId !== null) return false;
    if (filter.collectionId !== 'all' && filter.collectionId !== 'none' && p.organization.collectionId !== filter.collectionId)
      return false;
    if (tokens.length === 0) return true;
    const cname = p.organization.collectionId ? names.get(p.organization.collectionId) ?? null : null;
    return matchesQuery(searchableText(p, cname), tokens);
  });
  const sorted = sortPosts(result, order);
  if (tokens.length === 0) return sorted;
  // Stable re-rank by relevance on top of the chosen order.
  return sorted
    .map((p, i) => ({ p, i, r: relevance(p, tokens) }))
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .map((x) => x.p);
}
