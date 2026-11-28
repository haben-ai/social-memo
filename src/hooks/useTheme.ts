import { useEffect } from 'react';
import type { ThemePreference } from '../types/settings';

/** Applies the theme preference to <html data-theme>, following the OS when set to "system". */
export function useTheme(pref: ThemePreference): void {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [pref]);
}
