import type { SortOrder } from './post';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ViewMode = 'list' | 'grid';

export interface Settings {
  theme: ThemePreference;
  defaultSort: SortOrder;
  viewMode: ViewMode;
  /** Show the small confirmation toast on LinkedIn after saving. */
  showToasts: boolean;
  /**
   * When LinkedIn does not expose a post link in the card, briefly open the
   * post's own "…" menu (hidden from view) to read the "Embed this post" link.
   */
  captureLinkViaMenu: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  defaultSort: 'recent',
  viewMode: 'list',
  showToasts: true,
  captureLinkViaMenu: true,
};
