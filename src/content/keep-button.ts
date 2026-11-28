import { iconAlert, iconBookmark, iconBookmarkCheck } from './icons';

export type KeepButtonState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * The injected Keep control. Rendered in a shadow root so LinkedIn's CSS
 * can't restyle it and ours can't leak into LinkedIn. It inherits LinkedIn's
 * font and text colour from the action bar so it looks native in both themes.
 */
const STYLE = `
:host { display: inline-flex; align-items: center; flex: 0 0 auto; min-width: 0; }
button {
  all: unset; box-sizing: border-box; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 40px; padding: 0 10px; border-radius: 4px;
  font: inherit; font-size: 14px; font-weight: 600; line-height: 20px; white-space: nowrap;
  color: inherit; opacity: .78;
  transition: background-color .12s ease, opacity .12s ease;
}
button:hover { background: color-mix(in srgb, currentColor 8%, transparent); opacity: 1; }
button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; opacity: 1; }
button[aria-busy="true"] { cursor: progress; }
button[data-state="saved"] { opacity: 1; color: var(--keep-accent); }
button[data-state="error"] { opacity: 1; color: var(--keep-danger); }
svg { flex: none; }
.spin { width: 14px; height: 14px; border-radius: 50%;
  border: 1.6px solid color-mix(in srgb, currentColor 25%, transparent); border-top-color: currentColor;
  animation: r .7s linear infinite; }
@keyframes r { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 2s; } }
:host([data-theme="light"]) { --keep-accent: #7a5a32; --keep-danger: #a63a2f; }
:host([data-theme="dark"]) { --keep-accent: #e0bd8e; --keep-danger: #f08a7d; }
:host([data-compact]) .label { display: none; }
`;

export interface KeepButton {
  host: HTMLElement;
  button: HTMLButtonElement;
  setState(state: KeepButtonState, errorLabel?: string): void;
  getState(): KeepButtonState;
  setTheme(theme: 'light' | 'dark'): void;
  destroy(): void;
}

export function createKeepButton(onClick: (btn: KeepButton, ev: MouseEvent) => void): KeepButton {
  const host = document.createElement('keep-button');
  host.setAttribute('data-keep-host', '');
  host.dataset.theme = 'light';
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  const button = document.createElement('button');
  button.type = 'button';
  root.append(style, button);

  let state: KeepButtonState = 'idle';
  const label = (text: string) => {
    const span = document.createElement('span');
    span.className = 'label';
    span.textContent = text;
    return span;
  };
  const spinner = () => {
    const span = document.createElement('span');
    span.className = 'spin';
    span.setAttribute('aria-hidden', 'true');
    return span;
  };
  const render = (errorLabel?: string) => {
    button.dataset.state = state;
    button.setAttribute('aria-busy', String(state === 'saving'));
    switch (state) {
      case 'idle':
        button.replaceChildren(iconBookmark(), label('Keep'));
        button.setAttribute('aria-label', 'Keep this post in your KEEP library');
        button.title = 'Save to KEEP';
        button.removeAttribute('aria-haspopup');
        break;
      case 'saving':
        button.replaceChildren(spinner(), label('Keep'));
        button.setAttribute('aria-label', 'Saving to KEEP');
        break;
      case 'saved':
        button.replaceChildren(iconBookmarkCheck(), label('Kept'));
        button.setAttribute('aria-label', 'Kept in KEEP. Open options');
        button.setAttribute('aria-haspopup', 'menu');
        button.title = 'In your KEEP library';
        break;
      case 'error':
        button.replaceChildren(iconAlert(), label(errorLabel ?? 'Retry'));
        button.setAttribute('aria-label', 'Saving failed. Try again');
        button.title = 'Saving failed — click to try again';
        break;
    }
  };

  const api: KeepButton = {
    host,
    button,
    setState(next, errorLabel) {
      state = next;
      render(errorLabel);
    },
    getState: () => state,
    setTheme(theme) {
      if (host.dataset.theme !== theme) host.dataset.theme = theme;
    },
    destroy() {
      button.removeEventListener('click', handler);
      host.remove();
    },
  };
  const handler = (ev: MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation(); // don't let LinkedIn treat it as a click on the post
    if (state === 'saving') return;
    onClick(api, ev);
  };
  button.addEventListener('click', handler);
  render();
  return api;
}
