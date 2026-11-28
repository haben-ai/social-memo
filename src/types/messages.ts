import type { PostDraft, PostLookupKeys, SavedPost } from './post';

/** Messages sent from the content script to the background service worker. */
export type KeepRequest =
  | { type: 'keep:save'; draft: PostDraft }
  | { type: 'keep:remove'; id: string }
  | { type: 'keep:restore'; post: SavedPost }
  | { type: 'keep:lookup'; items: PostLookupKeys[] }
  | { type: 'keep:open'; id: string | null }
  | { type: 'keep:ping' };

export type SaveResult =
  | { ok: true; status: 'saved' | 'exists'; post: Pick<SavedPost, 'id' | 'content'> }
  | { ok: false; error: string };

/** On success the removed post is returned so the content script can offer Undo. */
export type RemoveResult = { ok: true; removed: SavedPost | null } | { ok: false; error: string };

/** For each lookup item, the id of the matching saved post or null. */
export type LookupResult = { ok: true; ids: (string | null)[] } | { ok: false; error: string };

export type OpenResult = { ok: true; target: 'sidepanel' | 'dashboard' } | { ok: false; error: string };

/** chrome.storage.local key bumped after every library mutation. */
export const LIBRARY_SIGNAL_KEY = 'keep:signal';
/** chrome.storage.local key carrying the post the side panel / dashboard should focus. */
export const FOCUS_KEY = 'keep:focus';
export const SETTINGS_KEY = 'keep:settings';
