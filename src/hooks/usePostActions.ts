import { useCallback, useMemo } from 'react';
import { db } from '../database/db';
import { postRepository } from '../database/post-repository';
import { notifyLibraryChanged } from '../database/library-signal';
import { useToast } from '../components/Toast';
import type { ReadingStatus, SavedPost } from '../types/post';

export interface PostActions {
  setStatus: (post: SavedPost, status: ReadingStatus) => void;
  setCollection: (post: SavedPost, collectionId: string | null, collectionName?: string) => void;
  setTitle: (post: SavedPost, title: string) => Promise<boolean>;
  setNotes: (post: SavedPost, notes: string) => Promise<boolean>;
  remove: (post: SavedPost) => void;
  openOriginal: (post: SavedPost) => void;
}

export function usePostActions(): PostActions {
  const toast = useToast();
  const fail = useCallback(() => toast.show('That change couldn’t be saved. Please try again.', { tone: 'error' }), [toast]);

  const setStatus = useCallback<PostActions['setStatus']>(
    (post, status) => void postRepository.setStatus(post.id, status).catch(fail),
    [fail],
  );

  const setCollection = useCallback<PostActions['setCollection']>(
    (post, collectionId, name) =>
      void postRepository
        .setCollection(post.id, collectionId)
        .then(() => toast.show(collectionId ? `Moved to ${name ?? 'collection'}` : 'Removed from collection'))
        .catch(fail),
    [fail, toast],
  );

  const setTitle = useCallback<PostActions['setTitle']>(
    (post, title) =>
      postRepository.setTitle(post.id, title).then(
        () => true,
        () => (fail(), false),
      ),
    [fail],
  );

  const setNotes = useCallback<PostActions['setNotes']>(
    (post, notes) =>
      postRepository.setNotes(post.id, notes).then(
        () => true,
        () => (fail(), false),
      ),
    [fail],
  );

  const remove = useCallback<PostActions['remove']>(
    (post) => {
      postRepository
        .remove(post.id)
        .then(() =>
          toast.show('Removed from library', {
            durationMs: 6000,
            action: {
              label: 'Undo',
              onClick: () => {
                db.transaction('rw', db.posts, db.collections, async () => {
                  const restored = structuredClone(post);
                  const cid = restored.organization.collectionId;
                  if (cid && !(await db.collections.get(cid))) restored.organization.collectionId = null;
                  await db.posts.put(restored);
                })
                  .then(notifyLibraryChanged)
                  .catch(fail);
              },
            },
          }),
        )
        .catch(fail);
    },
    [fail, toast],
  );

  const openOriginal = useCallback<PostActions['openOriginal']>(
    (post) => {
      const url = post.metadata.postUrl ?? post.author.profileUrl;
      if (!url) {
        toast.show('LinkedIn didn’t expose a link for this post when it was saved.', { tone: 'error' });
        return;
      }
      if (!post.metadata.postUrl) toast.show('No post link was captured — opening the author’s profile instead.');
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    [toast],
  );

  return useMemo(
    () => ({ setStatus, setCollection, setTitle, setNotes, remove, openOriginal }),
    [setStatus, setCollection, setTitle, setNotes, remove, openOriginal],
  );
}
