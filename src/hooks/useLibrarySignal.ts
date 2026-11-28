import { useEffect, useState } from 'react';
import { LIBRARY_SIGNAL_KEY } from '../types/messages';

/**
 * Changes whenever any context (service worker, other pages) mutates the library.
 * Used as a dependency for live queries — a safety net on top of Dexie's own
 * cross-context change propagation.
 */
export function useLibrarySignal(): string {
  const [signal, setSignal] = useState('');
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[LIBRARY_SIGNAL_KEY]) setSignal(String(changes[LIBRARY_SIGNAL_KEY].newValue ?? ''));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);
  return signal;
}
