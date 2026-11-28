import { useEffect, useMemo, useState } from 'react';
import { filterPosts, type LibraryFilter } from '../services/search-service';
import type { Collection } from '../types/collection';
import type { SavedPost, SortOrder } from '../types/post';

export function useDebouncedValue<T>(value: T, delayMs = 160): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

/** Debounced local search + filter + sort. */
export function useSearch(
  posts: readonly SavedPost[],
  collections: readonly Collection[],
  filter: LibraryFilter,
  sort: SortOrder,
): SavedPost[] {
  const query = useDebouncedValue(filter.query);
  return useMemo(
    () => filterPosts(posts, collections, { ...filter, query }, sort),
    [posts, collections, query, filter.status, filter.collectionId, sort],
  );
}
