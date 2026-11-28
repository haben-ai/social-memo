import { useCallback, useEffect, useState } from 'react';
import { SETTINGS_KEY } from '../types/messages';
import { DEFAULT_SETTINGS, type Settings } from '../types/settings';

/** Preferences live in chrome.storage.local (small, synchronous-feeling, shared with the content script). */
export function useSettings(): [Settings, (patch: Partial<Settings>) => void, boolean] {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    chrome.storage.local
      .get(SETTINGS_KEY)
      .then((s) => {
        if (alive) setSettings({ ...DEFAULT_SETTINGS, ...(s[SETTINGS_KEY] as Partial<Settings> | undefined) });
      })
      .catch(() => undefined)
      .finally(() => alive && setLoaded(true));
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[SETTINGS_KEY])
        setSettings({ ...DEFAULT_SETTINGS, ...(changes[SETTINGS_KEY].newValue as Partial<Settings>) });
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void chrome.storage.local.set({ [SETTINGS_KEY]: next });
      return next;
    });
  }, []);

  return [settings, update, loaded];
}
