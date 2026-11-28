import { CONTROL_MENU_UNION, HEURISTIC_CONTAINER, POST_CONTAINER_UNION, TEXT_SELECTORS } from './selectors';

/**
 * Finds post containers using several strategies:
 *  1. Known container selectors (SDUI + legacy).
 *  2. Heuristic: every post has a "…" control menu; climb to the nearest list item / article.
 * Nested matches are collapsed to the outermost container so a post is processed once.
 */
export function findPostCards(root: ParentNode = document): HTMLElement[] {
  const found = new Set<HTMLElement>();
  root.querySelectorAll<HTMLElement>(POST_CONTAINER_UNION).forEach((el) => found.add(el));

  root.querySelectorAll<HTMLElement>(CONTROL_MENU_UNION).forEach((btn) => {
    if (btn.closest(POST_CONTAINER_UNION)) return;
    const container = btn.closest<HTMLElement>(HEURISTIC_CONTAINER);
    if (container && container !== document.body) found.add(container);
  });

  const cards: HTMLElement[] = [];
  for (const el of found) {
    const parent = el.parentElement;
    const outer = parent?.closest(POST_CONTAINER_UNION);
    if (outer && found.has(outer as HTMLElement)) continue;
    if (isEligiblePost(el)) cards.push(el);
  }
  return cards;
}

/** A container is a post if it has a post menu or post text — filters out ads modules, suggestions, skeletons. */
export function isEligiblePost(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.querySelector(CONTROL_MENU_UNION)) return true;
  return TEXT_SELECTORS.some((s) => el.querySelector(s));
}
