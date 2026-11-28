/**
 * Dev-only harness: bundles the real detector/extractor/button modules so they can be
 * run against a live LinkedIn page from DevTools (or browser automation) without
 * loading the extension. Never shipped in dist/. Build: `npm run build:probe`.
 */
import { findPostCards } from '../src/content/post-detector';
import { extractDraft, extractLookupKeys, probeUrnViaMenu, PROBE_STYLE } from '../src/content/post-extractor';
import { placeButton, detectPageTheme } from '../src/content/placement';
import { createKeepButton } from '../src/content/keep-button';
import { normalizeDraft } from '../src/services/normalization-service';
import { generateTitle } from '../src/services/title-generator';

(window as unknown as Record<string, unknown>).__keepProbe = {
  findPostCards,
  extractDraft,
  extractLookupKeys,
  probeUrnViaMenu,
  placeButton,
  detectPageTheme,
  createKeepButton,
  normalizeDraft,
  generateTitle,
  PROBE_STYLE,
};
