import { LIBRARY_SIGNAL_KEY } from '../types/messages';

/**
 * Tell every extension context (side panel, dashboard, LinkedIn tabs) that the
 * library changed. Pages also get Dexie's own cross-context notifications;
 * content scripts can't read the extension's IndexedDB, so they rely on this.
 */
export function notifyLibraryChanged(): void {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    void chrome.storage.local.set({ [LIBRARY_SIGNAL_KEY]: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` });
  } catch {
    /* non-extension context (tests) */
  }
}
