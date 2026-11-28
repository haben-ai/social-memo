/**
 * Watches LinkedIn's single-page app for new or re-rendered posts.
 *
 * One MutationObserver on <body>; mutation records are not inspected (LinkedIn
 * produces thousands) — they only schedule a throttled scan. Scans are cheap
 * (a handful of querySelectorAll calls) and only touch unprocessed cards.
 */
export interface ObserverOptions {
  onScan: (reason: ScanReason) => void;
  /** Delay after the last mutation burst before scanning. */
  debounceMs?: number;
  /** Upper bound so continuous mutation (videos, timers) can't starve scanning. */
  maxWaitMs?: number;
}

export type ScanReason = 'initial' | 'mutation' | 'navigation' | 'visible';

export class LinkedInObserver {
  private observer: MutationObserver | null = null;
  private timer: number | undefined;
  private firstPending = 0;
  private lastUrl = location.href;
  private readonly debounceMs: number;
  private readonly maxWaitMs: number;

  constructor(private readonly opts: ObserverOptions) {
    this.debounceMs = opts.debounceMs ?? 180;
    this.maxWaitMs = opts.maxWaitMs ?? 600;
  }

  start(): void {
    if (this.observer) return; // never two observers
    this.observer = new MutationObserver(this.onMutations);
    this.observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', this.onNavigation);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.opts.onScan('initial');
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    window.clearTimeout(this.timer);
    this.timer = undefined;
    window.removeEventListener('popstate', this.onNavigation);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onMutations = (): void => {
    // pushState navigations don't fire events in the isolated world; detect URL changes here.
    if (location.href !== this.lastUrl) {
      this.lastUrl = location.href;
      this.schedule('navigation', 50);
      return;
    }
    if (document.hidden) return; // scanned on visibilitychange instead
    this.schedule('mutation');
  };

  private onNavigation = (): void => {
    this.lastUrl = location.href;
    this.schedule('navigation', 50);
  };

  private onVisibility = (): void => {
    if (!document.hidden) this.schedule('visible', 50);
  };

  private schedule(reason: ScanReason, delay = this.debounceMs): void {
    const now = performance.now();
    if (this.timer === undefined) this.firstPending = now;
    window.clearTimeout(this.timer);
    const waited = now - this.firstPending;
    const wait = Math.max(0, Math.min(delay, this.maxWaitMs - waited));
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.opts.onScan(reason);
    }, wait);
  }
}
