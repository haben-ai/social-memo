import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, ensureDbOpen } from '../database/db';
import type { SavedPost } from '../types/post';
import { useLibrarySignal } from './useLibrarySignal';

export interface LibraryState {
  posts: SavedPost[];
  loading: boolean;
  error: string | null;
}

/** All saved posts, live. A personal library is small enough to filter in memory. */
export function useSavedPosts(): LibraryState {
  const signal = useLibrarySignal();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ensureDbOpen().catch(() => setError('Your KEEP library couldn’t be opened. Try reloading, or restarting Chrome.'));
  }, []);

  const posts = useLiveQuery(() => db.posts.toArray(), [signal]);
  return { posts: posts ?? [], loading: posts === undefined && !error, error };
}
