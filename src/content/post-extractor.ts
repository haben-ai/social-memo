import type { MediaKind, PostDraft, PostLookupKeys, PostMedia } from '../types/post';
import { extractPostUrn, normalizePostUrl, normalizeProfileUrl } from '../utils/linkedin-url';
import { computeFingerprint } from '../utils/deduplication';
import { normalizeText, parseCount } from '../services/normalization-service';
import {
  ACTION_LABELS,
  AUTHOR_LABEL_PATTERNS,
  CONTROL_MENU_UNION,
  COUNT_TEXT_PATTERNS,
  LEGACY_AUTHOR_LINK_SELECTORS,
  LEGACY_AUTHOR_NAME_SELECTORS,
  LEGACY_COUNT_SELECTORS,
  MENU_CONTAINER_SELECTORS,
  MENU_URN_LINK_SELECTORS,
  POST_LINK_SELECTORS,
  PROFILE_LINK_SELECTOR,
  REACTION_BUTTON_SELECTORS,
  TEXT_NOISE_SELECTORS,
  TEXT_SELECTORS,
  URN_ATTRIBUTE_SELECTORS,
  domKeyFromComponentKey,
} from './selectors';

/** Which strategy produced each field — logged (without content) to diagnose DOM changes. */
export type ExtractionTrace = Partial<Record<keyof PostDraft, string>>;

const first = <T>(fns: Array<() => T | null | undefined>): T | null => {
  for (const fn of fns) {
    try {
      const v = fn();
      if (v !== null && v !== undefined && v !== '') return v;
    } catch {
      /* a broken strategy must not break the others */
    }
  }
  return null;
};

function label(el: Element): string {
  return (el.getAttribute('aria-label') ?? '').trim();
}

// ---------------------------------------------------------------- author

export function extractAuthorName(card: HTMLElement): string | null {
  return first<string>([
    () => {
      for (const el of card.querySelectorAll('button[aria-label]')) {
        for (const re of AUTHOR_LABEL_PATTERNS) {
          const m = label(el).match(re);
          if (m?.[1]) return m[1].trim();
        }
      }
      return null;
    },
    () => {
      for (const sel of LEGACY_AUTHOR_NAME_SELECTORS) {
        const t = card.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
        if (t) return t;
      }
      return null;
    },
  ]);
}

/** Region of the card above the post body — where the actor (author) lives. */
function isInHeader(el: Element, body: Element | null): boolean {
  if (!body) return true;
  if (body.contains(el)) return false;
  return !!(el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING);
}

export function extractAuthorProfileUrl(card: HTMLElement, authorName: string | null): string | null {
  const body = findTextElements(card)[0] ?? null;
  return first<string>([
    () => {
      for (const sel of LEGACY_AUTHOR_LINK_SELECTORS) {
        const href = card.querySelector<HTMLAnchorElement>(sel)?.getAttribute('href');
        const url = normalizeProfileUrl(href);
        if (url) return url;
      }
      return null;
    },
    () => {
      if (!authorName) return null;
      const links = [...card.querySelectorAll<HTMLAnchorElement>(PROFILE_LINK_SELECTOR)].filter((a) => isInHeader(a, body));
      const match = links.find((a) => (a.textContent ?? '').includes(authorName) || label(a).includes(authorName));
      return normalizeProfileUrl(match?.getAttribute('href'));
    },
    () => {
      // The actor is usually linked 2–3 times (avatar, name, follow); social-context people once.
      const counts = new Map<string, number>();
      let last: string | null = null;
      for (const a of card.querySelectorAll<HTMLAnchorElement>(PROFILE_LINK_SELECTOR)) {
        if (!isInHeader(a, body)) continue;
        const url = normalizeProfileUrl(a.getAttribute('href'));
        if (!url) continue;
        counts.set(url, (counts.get(url) ?? 0) + 1);
        last = url;
      }
      let best: string | null = null;
      let bestN = 0;
      for (const [url, n] of counts) if (n > bestN || (n === bestN && url === last)) [best, bestN] = [url, n];
      return best;
    },
  ]);
}

// ---------------------------------------------------------------- text

export function findTextElements(card: HTMLElement): HTMLElement[] {
  for (const sel of TEXT_SELECTORS) {
    const els = [...card.querySelectorAll<HTMLElement>(sel)].filter((el) => !el.parentElement?.closest(sel));
    if (els.length) return els;
  }
  return [];
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'SECTION']);

/** textContent that keeps line breaks from <br> and block elements, minus UI noise. */
export function readableText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(TEXT_NOISE_SELECTORS).forEach((n) => n.remove());
  clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  clone.querySelectorAll('*').forEach((n) => {
    if (BLOCK_TAGS.has(n.tagName)) n.append('\n');
  });
  return (clone.textContent ?? '').replace(/\bhashtag(?=#)/gi, '');
}

export function extractText(card: HTMLElement): string {
  const els = findTextElements(card);
  if (els.length) {
    // Reshares: the sharer's commentary and the original post each have a text box.
    const parts = els.slice(0, 2).map((e) => normalizeText(readableText(e))).filter(Boolean);
    return [...new Set(parts)].join('\n\n— — —\n\n');
  }
  // Fallback: longest left-to-right text block that is not part of a control.
  let best = '';
  card.querySelectorAll<HTMLElement>('span[dir="ltr"], div[dir="ltr"], p').forEach((el) => {
    if (el.closest('button, a, [role="button"]')) return;
    const t = normalizeText(readableText(el));
    if (t.length > best.length) best = t;
  });
  return best.length >= 20 ? best : '';
}

// ---------------------------------------------------------------- identity

export function extractUrnPassive(card: HTMLElement): string | null {
  return first<string>([
    () => extractPostUrn(card.getAttribute('data-urn')) ?? extractPostUrn(card.getAttribute('data-id')),
    () => {
      for (const sel of URN_ATTRIBUTE_SELECTORS) {
        for (const el of card.querySelectorAll(sel)) {
          for (const attr of ['data-urn', 'data-id', 'data-sdui-anchor-id']) {
            const urn = extractPostUrn(el.getAttribute(attr));
            if (urn) return urn;
          }
        }
      }
      return null;
    },
    () => {
      const textEls = findTextElements(card);
      for (const sel of POST_LINK_SELECTORS) {
        for (const a of card.querySelectorAll<HTMLAnchorElement>(sel)) {
          if (textEls.some((t) => t.contains(a))) continue; // links *mentioned* in the post body
          const urn = extractPostUrn(a.getAttribute('href'));
          if (urn) return urn;
        }
      }
      return null;
    },
  ]);
}

export function extractPostUrlPassive(card: HTMLElement): string | null {
  const textEls = findTextElements(card);
  for (const sel of POST_LINK_SELECTORS) {
    for (const a of card.querySelectorAll<HTMLAnchorElement>(sel)) {
      if (textEls.some((t) => t.contains(a))) continue;
      const url = normalizePostUrl(a.getAttribute('href'));
      if (url) return url;
    }
  }
  return null;
}

export function extractDomKey(card: HTMLElement): string | null {
  return domKeyFromComponentKey(card.getAttribute('componentkey'));
}

// ---------------------------------------------------------------- engagement

type Metric = 'reactions' | 'comments' | 'reposts';

function countFromTexts(card: HTMLElement, metric: Metric): number | null {
  const re = COUNT_TEXT_PATTERNS[metric];
  for (const el of card.querySelectorAll<HTMLElement>('button, a, span')) {
    for (const candidate of [label(el), el.children.length === 0 ? (el.textContent ?? '').trim() : '']) {
      if (!candidate || candidate.length > 60) continue;
      const m = candidate.match(re);
      if (m?.[1]) {
        const n = parseCount(m[1]);
        if (n !== null) return n;
      }
    }
  }
  return null;
}

function findActionButton(card: HTMLElement, re: RegExp): HTMLElement | null {
  for (const b of card.querySelectorAll<HTMLElement>('button, a[role="button"], a[aria-label]')) {
    const l = label(b);
    if (re.test(l)) return b;
    if (!l && re.test((b.textContent ?? '').trim())) return b;
  }
  return null;
}

/** SDUI action bar shows the count as the button's text ("16" inside the Comment button). */
function countFromActionButton(card: HTMLElement, metric: Metric): number | null {
  let btn: HTMLElement | null = null;
  if (metric === 'reactions') btn = card.querySelector<HTMLElement>(REACTION_BUTTON_SELECTORS.join(','));
  else btn = findActionButton(card, metric === 'comments' ? ACTION_LABELS.comment : ACTION_LABELS.repost);
  if (!btn) return null;
  const text = (btn.textContent ?? '').replace(/^(Comment|Repost|Like|React)\w*/i, '').trim();
  return /^\d[\d.,\s]*[KkMm]?$/.test(text) ? parseCount(text) : null;
}

function countFromLegacy(card: HTMLElement, metric: Metric): number | null {
  for (const sel of LEGACY_COUNT_SELECTORS[metric]) {
    const el = card.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const n = parseCount(label(el) || el.textContent);
    if (n !== null) return n;
  }
  return null;
}

export function extractCount(card: HTMLElement, metric: Metric): number | null {
  return first<number>([
    () => countFromTexts(card, metric),
    () => countFromActionButton(card, metric),
    () => countFromLegacy(card, metric),
  ]);
}

// ---------------------------------------------------------------- dates & media

export function extractPublishedAt(card: HTMLElement): string | null {
  const dt = card.querySelector('time[datetime]')?.getAttribute('datetime');
  return dt && !Number.isNaN(Date.parse(dt)) ? dt : null;
}

function isContentImage(img: HTMLImageElement): boolean {
  if (img.closest(PROFILE_LINK_SELECTOR)) return false; // avatars and logos
  const w = img.getBoundingClientRect().width || Number(img.getAttribute('width')) || img.naturalWidth;
  return w >= 120;
}

export function extractMedia(card: HTMLElement): PostMedia {
  const videos = card.querySelectorAll('video').length;
  if (videos) return { kind: 'video', count: videos };
  if (card.querySelector('iframe[title*="document" i], [aria-label*="document" i][role="region"], .document-s-container'))
    return { kind: 'document', count: 1 };
  const images = [...card.querySelectorAll<HTMLImageElement>('img')].filter(isContentImage);
  if (images.length) {
    const kind: MediaKind = images.some((i) => {
      const href = i.closest('a')?.getAttribute('href') ?? '';
      return /^https?:/.test(href) && !/linkedin\.com/.test(new URL(href, location.href).hostname);
    })
      ? 'link'
      : 'image';
    return { kind, count: images.length };
  }
  return { kind: 'none', count: 0 };
}

// ---------------------------------------------------------------- public API

/** Cheap identifiers for every visible card — used to show "Kept" without any interaction. */
export function extractLookupKeys(card: HTMLElement): PostLookupKeys {
  const externalId = extractUrnPassive(card);
  return {
    externalId,
    postUrl: extractPostUrlPassive(card),
    domKey: extractDomKey(card),
    fingerprint: computeFingerprint(extractAuthorName(card), extractText(card)) || null,
  };
}

/** Everything that can be read from the card without interaction. */
export function extractDraft(card: HTMLElement): { draft: PostDraft; trace: ExtractionTrace } {
  const authorName = extractAuthorName(card);
  const externalId = extractUrnPassive(card);
  const draft: PostDraft = {
    authorName,
    authorProfileUrl: extractAuthorProfileUrl(card, authorName),
    text: extractText(card),
    externalId,
    postUrl: extractPostUrlPassive(card),
    domKey: extractDomKey(card),
    reactions: extractCount(card, 'reactions'),
    comments: extractCount(card, 'comments'),
    reposts: extractCount(card, 'reposts'),
    publishedAt: extractPublishedAt(card),
    media: extractMedia(card),
  };
  const trace: ExtractionTrace = {};
  for (const [k, v] of Object.entries(draft)) trace[k as keyof PostDraft] = v === null || v === '' ? 'missing' : 'ok';
  return { draft, trace };
}

// ---------------------------------------------------------------- URN via the post's own menu

let probeChain: Promise<unknown> = Promise.resolve();
const PROBE_TIMEOUT_MS = 3000;
const PROBE_CLASS = 'keep-probing';

function findMenuUrn(exclude: Set<Element>): string | null {
  for (const container of document.querySelectorAll(MENU_CONTAINER_SELECTORS)) {
    for (const sel of MENU_URN_LINK_SELECTORS) {
      for (const a of container.querySelectorAll<HTMLAnchorElement>(sel)) {
        if (exclude.has(a)) continue;
        const href = a.getAttribute('href') ?? '';
        let urn: string | null = null;
        try {
          urn = extractPostUrn(new URL(href, location.href).searchParams.get('targetUrn'));
        } catch {
          /* ignore */
        }
        urn ??= extractPostUrn(href);
        if (urn) return urn;
      }
    }
  }
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * SDUI cards don't contain their permalink. The post's own "…" menu does
 * ("Embed this post" → `targetUrn`). On an explicit Keep click we open that
 * menu invisibly, read the link and close it again. Serialized so only one
 * menu is ever open. Returns null if anything is off — saving still proceeds.
 */
export function probeUrnViaMenu(card: HTMLElement): Promise<string | null> {
  const run = async (): Promise<string | null> => {
    const trigger = card.querySelector<HTMLElement>(CONTROL_MENU_UNION);
    if (!trigger || !card.isConnected) return null;
    const openPopovers = () => {
      try {
        return new Set<Element>(document.querySelectorAll('[popover]:popover-open'));
      } catch {
        return new Set<Element>(); // engines without :popover-open
      }
    };
    const popoversBefore = openPopovers();
    const preexisting = new Set<Element>(document.querySelectorAll(MENU_URN_LINK_SELECTORS.join(',')));
    /** True while a menu we opened is still on screen. */
    const ourMenuOpen = () => !!findMenuUrn(preexisting) || [...openPopovers()].some((p) => !popoversBefore.has(p));
    const restoreFocus = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    root.classList.add(PROBE_CLASS);
    try {
      trigger.click();
      const deadline = performance.now() + PROBE_TIMEOUT_MS;
      let urn: string | null = null;
      while (!urn && performance.now() < deadline) {
        await sleep(80);
        urn = findMenuUrn(preexisting);
      }
      return urn;
    } finally {
      // The trigger toggles the menu; fall back to Escape if it is still open.
      if (ourMenuOpen() && trigger.isConnected) trigger.click();
      await sleep(150);
      if (ourMenuOpen()) {
        const esc = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true };
        (document.activeElement ?? document).dispatchEvent(new KeyboardEvent('keydown', esc));
        document.dispatchEvent(new KeyboardEvent('keydown', esc));
        await sleep(150);
      }
      root.classList.remove(PROBE_CLASS);
      restoreFocus?.focus?.({ preventScroll: true });
    }
  };
  const next = probeChain.then(run, run);
  probeChain = next.catch(() => null);
  return next;
}

export const PROBE_STYLE = `
html.${PROBE_CLASS} [data-floating-ui-portal],
html.${PROBE_CLASS} [popover]:popover-open,
html.${PROBE_CLASS} .artdeco-dropdown__content {
  opacity: 0 !important;
  pointer-events: none !important;
  transition: none !important;
}`;
