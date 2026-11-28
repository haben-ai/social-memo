import { ACTION_LABELS, CONTROL_MENU_UNION, LEGACY_ACTION_BAR_SELECTORS } from './selectors';

export type Placement = 'action-bar' | 'legacy-bar' | 'header' | 'top';

const label = (el: Element) => (el.getAttribute('aria-label') ?? '').trim();

function findAction(card: HTMLElement, re: RegExp): HTMLElement | null {
  for (const el of card.querySelectorAll<HTMLElement>('button, a[aria-label], a[role="button"]')) {
    if (el.closest('[data-keep-host]')) continue;
    const l = label(el);
    if (re.test(l) || (!l && re.test((el.textContent ?? '').trim()))) return el;
  }
  return null;
}

function lowestCommonAncestor(a: Element, b: Element): Element | null {
  let n: Element | null = a;
  while (n && !n.contains(b)) n = n.parentElement;
  return n;
}

function childOf(ancestor: Element, descendant: Element): Element | null {
  let n: Element | null = descendant;
  while (n && n.parentElement !== ancestor) n = n.parentElement;
  return n;
}

/**
 * Insert the Keep control:
 *  1. in the post header, just left of LinkedIn's "…" menu (opposite the author),
 *  2. after Send in the action bar (Like · Comment · Repost · Send · Keep),
 *  3. legacy action bar,
 *  4. as a small row at the top of the card.
 */
export function placeButton(card: HTMLElement, host: HTMLElement): Placement {
  // Top-right of the post header, opposite the author: [avatar · name … Follow] [Keep] […] [✕]
  const trigger = card.querySelector(CONTROL_MENU_UNION);
  const triggerParent = trigger?.parentElement;
  if (trigger && triggerParent && triggerParent !== card) {
    triggerParent.insertBefore(host, trigger);
    host.style.cssText = 'flex:none;align-self:center;display:inline-flex;';
    return 'header';
  }

  const comment = findAction(card, ACTION_LABELS.comment);
  const repost = findAction(card, ACTION_LABELS.repost);
  if (comment && repost) {
    const row = lowestCommonAncestor(comment, repost);
    if (row && row !== card && card.contains(row)) {
      let anchor = childOf(row, repost);
      const next = anchor?.nextElementSibling;
      if (next && (ACTION_LABELS.send.test(label(next)) || ACTION_LABELS.send.test((next.textContent ?? '').trim())))
        anchor = next;
      if (anchor) {
        row.insertBefore(host, anchor.nextSibling);
        return 'action-bar';
      }
    }
  }

  for (const sel of LEGACY_ACTION_BAR_SELECTORS) {
    const bar = card.querySelector(sel);
    if (bar) {
      bar.append(host);
      return 'legacy-bar';
    }
  }

  const row = document.createElement('div');
  row.setAttribute('data-keep-row', '');
  row.style.cssText = 'display:flex;justify-content:flex-end;padding:4px 8px 0;';
  row.append(host);
  card.prepend(row);
  return 'top';
}

/** LinkedIn has its own dark mode independent of the OS — read it from the page. */
export function detectPageTheme(): 'light' | 'dark' {
  const html = document.documentElement;
  if (html.classList.contains('theme--dark')) return 'dark';
  if (html.classList.contains('theme--light')) return 'light';
  const bg = getComputedStyle(document.body).backgroundColor;
  const m = bg.match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3) return 'light';
  const [r, g, b] = m.slice(0, 3).map(Number) as [number, number, number];
  const alpha = m[3] !== undefined ? Number(m[3]) : 1;
  if (alpha === 0) return 'light';
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110 ? 'dark' : 'light';
}
