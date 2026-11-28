import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { collectionRepository } from '../database/collection-repository';
import type { Collection } from '../types/collection';
import type { SavedPost } from '../types/post';
import { useLibrarySignal } from './useLibrarySignal';

export function useCollections(): Collection[] {
  const signal = useLibrarySignal();
  return useLiveQuery(() => collectionRepository.getAll(), [signal]) ?? [];
}

export interface LibraryCounts {
  all: number;
  unread: number;
  reading: number;
  read: number;
  unassigned: number;
  byCollection: Map<string, number>;
}

export function useLibraryCounts(posts: readonly SavedPost[]): LibraryCounts {
  return useMemo(() => {
    const counts: LibraryCounts = { all: posts.length, unread: 0, reading: 0, read: 0, unassigned: 0, byCollection: new Map() };
    for (const p of posts) {
      counts[p.organization.status]++;
      const cid = p.organization.collectionId;
      if (cid) counts.byCollection.set(cid, (counts.byCollection.get(cid) ?? 0) + 1);
      else counts.unassigned++;
    }
    return counts;
  }, [posts]);
}
