import { iconOpen, iconTrash } from './icons';

/**
 * A single fixed-position overlay (shadow DOM) for toasts and the "Kept" menu.
 * Lives outside LinkedIn's layout so it is never clipped by card overflow.
 */

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000;
  font: 14px/1.4 -apple-system, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
.toast { position: fixed; left: 20px; bottom: 20px; max-width: min(380px, calc(100vw - 40px));
  display: flex; align-items: center; gap: 14px; padding: 10px 12px 10px 14px;
  background: #1f1f1d; color: #f6f5f2; border-radius: 8px;
  box-shadow: 0 6px 24px rgba(0,0,0,.18), 0 1px 3px rgba(0,0,0,.2);
  pointer-events: auto; opacity: 0; transform: translateY(6px);
  transition: opacity .16s ease, transform .16s ease; }
.toast.show { opacity: 1; transform: none; }
.toast.error { background: #3a1f1c; }
.toast .msg { flex: 1; }
.toast button { all: unset; cursor: pointer; font-weight: 600; color: #e3c497; padding: 2px 4px; border-radius: 4px; }
.toast button:focus-visible { outline: 2px solid #e3c497; outline-offset: 2px; }
.menu { position: fixed; min-width: 196px; padding: 4px; border-radius: 8px; pointer-events: auto;
  background: var(--bg); color: var(--fg); border: 1px solid var(--line);
  box-shadow: 0 8px 28px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08); }
.menu[data-theme="light"] { --bg: #ffffff; --fg: #1f1f1d; --line: #e7e5e0; --hover: #f3f2ee; --danger: #a63a2f; }
.menu[data-theme="dark"] { --bg: #232321; --fg: #f1efe9; --line: #3a3936; --hover: #2f2e2b; --danger: #f08a7d; }
.menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%;
  padding: 8px 10px; border-radius: 5px; cursor: pointer; font-size: 14px; }
.menu button:hover, .menu button:focus-visible { background: var(--hover); }
.menu button.danger { color: var(--danger); }
.menu svg { opacity: .8; flex: none; }
@media (prefers-reduced-motion: reduce) { .toast { transition: none; } }
`;

let host: HTMLElement | null = null;
let root: ShadowRoot | null = null;
let wrap: HTMLDivElement | null = null;
let toastTimer: number | undefined;
let menuCleanup: (() => void) | null = null;

function ensureOverlay(): HTMLDivElement {
  if (wrap && host?.isConnected) return wrap;
  host = document.createElement('keep-overlay');
  host.setAttribute('data-keep-overlay', '');
  root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  wrap = document.createElement('div');
  wrap.className = 'wrap';
  root.append(style, wrap);
  document.documentElement.append(host);
  return wrap;
}

export interface ToastOptions {
  tone?: 'default' | 'error';
  action?: { label: string; onClick: () => void };
  durationMs?: number;
}

export function showToast(message: string, opts: ToastOptions = {}): void {
  const w = ensureOverlay();
  w.querySelector('.toast')?.remove();
  window.clearTimeout(toastTimer);
  const toast = document.createElement('div');
  toast.className = `toast${opts.tone === 'error' ? ' error' : ''}`;
  toast.setAttribute('role', opts.tone === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', 'polite');
  const msg = document.createElement('span');
  msg.className = 'msg';
  msg.textContent = message;
  toast.append(msg);
  if (opts.action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opts.action.label;
    const act = opts.action.onClick;
    btn.addEventListener('click', () => {
      toast.remove();
      act();
    });
    toast.append(btn);
  }
  w.append(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('show');
    window.setTimeout(() => toast.remove(), 200);
  }, opts.durationMs ?? 3200);
}

export interface KeptMenuHandlers {
  onOpen: () => void;
  onRemove: () => void;
}

export function closeKeptMenu(): void {
  menuCleanup?.();
  menuCleanup = null;
}

/** Small menu anchored under the Kept button: open in library / remove. */
export function openKeptMenu(anchor: HTMLElement, theme: 'light' | 'dark', handlers: KeptMenuHandlers): void {
  closeKeptMenu();
  const w = ensureOverlay();
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.dataset.theme = theme;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'KEEP');

  const item = (icon: SVGSVGElement, text: string, onClick: () => void, danger = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    if (danger) b.className = 'danger';
    b.append(icon, document.createTextNode(text));
    b.addEventListener('click', () => {
      closeKeptMenu();
      onClick();
    });
    return b;
  };
  const open = item(iconOpen(), 'Open in KEEP', handlers.onOpen);
  const remove = item(iconTrash(), 'Remove from KEEP', handlers.onRemove, true);
  menu.append(open, remove);
  w.append(menu);

  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth || 200;
  const mh = menu.offsetHeight || 84;
  const left = Math.min(Math.max(8, r.left), window.innerWidth - mw - 8);
  const below = r.bottom + 6 + mh < window.innerHeight;
  menu.style.left = `${left}px`;
  menu.style.top = `${below ? r.bottom + 6 : r.top - mh - 6}px`;
  open.focus();

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeKeptMenu();
      anchor.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      (root?.activeElement === open ? remove : open).focus();
    }
  };
  const onPointer = (e: Event) => {
    if (!e.composedPath().includes(menu) && !e.composedPath().includes(anchor)) closeKeptMenu();
  };
  const onScroll = () => closeKeptMenu();
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('resize', onScroll);
  menuCleanup = () => {
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onPointer, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
    menu.remove();
  };
}

export function destroyOverlay(): void {
  closeKeptMenu();
  window.clearTimeout(toastTimer);
  host?.remove();
  host = root = wrap = null;
}
