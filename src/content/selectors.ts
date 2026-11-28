/**
 * Every LinkedIn-specific selector and label pattern lives here, so a DOM change
 * is fixed in one place. Each concept has several strategies, ordered by
 * reliability. Two generations of markup are covered:
 *
 *  - SDUI (server-driven UI, observed Nov 2026): hashed class names, posts are
 *    `div[role=listitem][componentkey*=FeedType]`, no URN in the card.
 *  - Legacy Ember/React feed: `data-urn`, `.feed-shared-update-v2`, `.update-components-*`.
 *
 * Class names are only used for the legacy markup; SDUI strategies rely on
 * roles, ARIA labels, data-testid and componentkey attributes.
 */

export const POST_CONTAINER_SELECTORS: readonly string[] = [
  'div[role="listitem"][componentkey*="FeedType"]',
  'div[data-urn^="urn:li:activity:"]',
  'div[data-id^="urn:li:activity:"]',
  'div.feed-shared-update-v2',
  'article.feed-shared-update-v2',
];
export const POST_CONTAINER_UNION = POST_CONTAINER_SELECTORS.join(',');

/** "…" button on each post. Used to find cards heuristically and to read the author name. */
export const CONTROL_MENU_SELECTORS: readonly string[] = [
  'button[aria-label^="Open control menu for post"]',
  'button.feed-shared-control-menu__trigger',
  'button[aria-label^="Open control menu"]',
];
export const CONTROL_MENU_UNION = CONTROL_MENU_SELECTORS.join(',');

/** Ancestors that can act as a post container when found from the control menu. */
export const HEURISTIC_CONTAINER = '[role="listitem"], article, [data-urn], [data-id]';

export const AUTHOR_LABEL_PATTERNS: readonly RegExp[] = [
  /^Open control menu for post by\s+(.+)$/i,
  /^Hide post by\s+(.+)$/i,
];

export const LEGACY_AUTHOR_NAME_SELECTORS: readonly string[] = [
  '.update-components-actor__title span[aria-hidden="true"]',
  '.update-components-actor__name span[aria-hidden="true"]',
  '.update-components-actor__name',
  '.feed-shared-actor__name',
];

export const LEGACY_AUTHOR_LINK_SELECTORS: readonly string[] = [
  'a.update-components-actor__meta-link',
  'a.update-components-actor__image',
  'a.feed-shared-actor__container-link',
];

export const PROFILE_LINK_SELECTOR =
  'a[href*="/in/"], a[href*="/company/"], a[href*="/school/"], a[href*="/showcase/"]';

export const TEXT_SELECTORS: readonly string[] = [
  '[data-testid="expandable-text-box"]',
  '.update-components-text',
  '.feed-shared-update-v2__description',
  '.feed-shared-inline-show-more-text',
  '.feed-shared-text',
];

/** Elements stripped from captured text ("…more" toggles, hidden helper text). */
export const TEXT_NOISE_SELECTORS =
  'button, [data-testid="expandable-text-button"], .visually-hidden, .a11y-text, [aria-hidden="true"].see-more';

export const URN_ATTRIBUTE_SELECTORS: readonly string[] = ['[data-urn]', '[data-id]', '[data-sdui-anchor-id*="urn:li:"]'];

export const POST_LINK_SELECTORS: readonly string[] = [
  'a[href*="/feed/update/urn:li:"]',
  'a[href*="/feed/update/urn%3Ali%3A"]',
  'a[href*="/posts/"]',
];

/** Inside the opened control menu: "Embed this post" carries `targetUrn=urn:li:…`. */
export const MENU_URN_LINK_SELECTORS: readonly string[] = [
  'a[href*="targetUrn="]',
  'a[href*="/embed/feed/update/"]',
  'a[href*="urn%3Ali%3A"]',
];
export const MENU_CONTAINER_SELECTORS = '[popover], [data-floating-ui-portal], [role="menu"], .artdeco-dropdown__content';

export const REACTION_BUTTON_SELECTORS: readonly string[] = [
  'button[aria-label^="Reaction button state"]',
];
export const LEGACY_COUNT_SELECTORS = {
  reactions: ['.social-details-social-counts__reactions-count', 'button[aria-label*="reaction" i] span[aria-hidden="true"]'],
  comments: ['button[aria-label*="comment" i][aria-label*=" "]', '.social-details-social-counts__comments'],
  reposts: ['button[aria-label*="repost" i][aria-label*=" "]', '.social-details-social-counts__item--right-aligned'],
} as const;

/** "66 reactions", "1,204 comments", "12 reposts" in visible text or aria-labels. */
export const COUNT_TEXT_PATTERNS = {
  reactions: /^([\d.,\s]+[KkMm]?)\s+(reactions?|likes?)\b/i,
  comments: /^([\d.,\s]+[KkMm]?)\s+comments?\b/i,
  reposts: /^([\d.,\s]+[KkMm]?)\s+(reposts?|shares?)\b/i,
} as const;

export const ACTION_LABELS = {
  comment: /^Comment\b/i,
  repost: /^Repost\b/i,
  send: /^Send\b/i,
} as const;

export const LEGACY_ACTION_BAR_SELECTORS: readonly string[] = [
  '.feed-shared-social-action-bar',
  '.social-actions-bar',
  '.feed-shared-social-actions',
];

/** componentkey "update-card-focus<HASH>FeedType_MAIN_FEED…" → "<HASH>". */
export function domKeyFromComponentKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = value.match(/^(?:update-card-(?:focus)?|expanded)?([\w-]{6,120}?)FeedType/);
  return m?.[1] ?? null;
}
