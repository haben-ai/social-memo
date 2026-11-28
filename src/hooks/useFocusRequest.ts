import { useEffect } from 'react';
import { FOCUS_KEY } from '../types/messages';

const MAX_AGE_MS = 15_000;

/**
 * Listens for "open this post" requests from LinkedIn tabs (written by the
 * service worker) and from the URL hash (#post=<id>).
 */
export function useFocusRequest(onFocus: (id: string) => void): void {
  useEffect(() => {
    const consume = (value: unknown) => {
      const v = value as { id?: string | null; at?: number } | undefined;
      if (v?.id && typeof v.at === 'number' && Date.now() - v.at < MAX_AGE_MS) {
        onFocus(v.id);
        void chrome.storage.local.remove(FOCUS_KEY);
      }
    };
    const fromHash = () => {
      const m = location.hash.match(/post=([^&]+)/);
      if (m?.[1]) onFocus(decodeURIComponent(m[1]));
    };
    fromHash();
    chrome.storage.local.get(FOCUS_KEY).then((s) => consume(s[FOCUS_KEY])).catch(() => undefined);
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[FOCUS_KEY]) consume(changes[FOCUS_KEY].newValue);
    };
    chrome.storage.onChanged.addListener(listener);
    window.addEventListener('hashchange', fromHash);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
      window.removeEventListener('hashchange', fromHash);
    };
  }, [onFocus]);
}
