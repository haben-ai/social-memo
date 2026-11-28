import type { PostLookupKeys, SavedPost } from '../types/post';
import type { LookupResult, OpenResult, RemoveResult, SaveResult } from '../types/messages';
import { LIBRARY_SIGNAL_KEY, SETTINGS_KEY } from '../types/messages';
import { DEFAULT_SETTINGS, type Settings } from '../types/settings';
import { findPostCards } from './post-detector';
import { extractDraft, extractLookupKeys, probeUrnViaMenu, PROBE_STYLE } from './post-extractor';
import { createKeepButton, type KeepButton } from './keep-button';
import { LinkedInObserver } from './linkedin-observer';
import { detectPageTheme, placeButton } from './placement';
import { closeKeptMenu, destroyOverlay, openKeptMenu, showToast } from './overlay';
import { ContextInvalidatedError, isContextValid, sendToBackground } from './messaging';

const TAG = '[KEEP]';

interface CardRecord {
  card: HTMLElement;
  button: KeepButton;
  componentKey: string | null;
  keys: PostLookupKeys;
  keptId: string | null;
}

const records = new Map<HTMLElement, CardRecord>();
let settings: Settings = { ...DEFAULT_SETTINGS };
let observer: LinkedInObserver | null = null;
let theme: 'light' | 'dark' = 'light';
let styleEl: HTMLStyleElement | null = null;
const instanceId = Math.random().toString(36).slice(2);

// ------------------------------------------------------------------ lifecycle

function init(): void {
  const html = document.documentElement;
  // An orphaned copy from before an extension reload may still be running; the newest wins.
  html.dataset.keepInstance = instanceId;

  styleEl = document.createElement('style');
  styleEl.dataset.keep = '';
  styleEl.textContent = PROBE_STYLE;
  (document.head ?? html).append(styleEl);

  void loadSettings();
  chrome.storage.onChanged.addListener(onStorageChanged);

  observer = new LinkedInObserver({ onScan: scan });
  observer.start();
}

function teardown(): void {
  observer?.stop();
  observer = null;
  for (const rec of records.values()) rec.button.destroy();
  records.clear();
  destroyOverlay();
  styleEl?.remove();
  try {
    chrome.storage.onChanged.removeListener(onStorageChanged);
  } catch {
    /* context already gone */
  }
}

function isActiveInstance(): boolean {
  return document.documentElement.dataset.keepInstance === instanceId;
}

async function loadSettings(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    settings = { ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] as Partial<Settings> | undefined) };
  } catch {
    /* defaults */
  }
}

let refreshTimer: number | undefined;
function onStorageChanged(changes: Record<string, chrome.storage.StorageChange>, area: string): void {
  if (area !== 'local') return;
  if (changes[SETTINGS_KEY]) settings = { ...DEFAULT_SETTINGS, ...(changes[SETTINGS_KEY].newValue as Partial<Settings>) };
  if (changes[LIBRARY_SIGNAL_KEY]) {
    // Library changed elsewhere (side panel, dashboard, another tab): re-check visible posts.
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => void lookup([...records.values()]), 120);
  }
}

// ------------------------------------------------------------------ scanning

function scan(): void {
  if (!isContextValid() || !isActiveInstance()) {
    teardown();
    return;
  }
  theme = detectPageTheme();

  const fresh: CardRecord[] = [];
  for (const card of findPostCards(document)) {
    let rec: CardRecord | null | undefined = records.get(card);
    const ck = card.getAttribute('componentkey');
    if (rec && rec.componentKey !== ck) {
      // LinkedIn reused this element for a different post.
      rec.button.destroy();
      records.delete(card);
      rec = undefined;
    }
    if (!rec) {
      rec = attach(card);
      if (rec) fresh.push(rec);
      continue;
    }
    if (!rec.button.host.isConnected || !card.contains(rec.button.host)) placeButton(card, rec.button.host);
    rec.button.setTheme(theme);
    if (!rec.keptId && !rec.keys.fingerprint && !rec.keys.externalId) {
      // Text may render after the card shell; retry identification.
      rec.keys = extractLookupKeys(card);
      if (rec.keys.fingerprint || rec.keys.externalId) fresh.push(rec);
    }
  }

  for (const [card, rec] of records) {
    if (!card.isConnected) {
      rec.button.destroy();
      records.delete(card);
    }
  }

  if (fresh.length) void lookup(fresh);
}

function attach(card: HTMLElement): CardRecord | null {
  // Guard against a stray host left by an orphaned instance.
  card.querySelectorAll('[data-keep-host]').forEach((h) => h.remove());
  const button = createKeepButton((btn) => void onKeepClick(card, btn));
  button.setTheme(theme);
  try {
    placeButton(card, button.host);
  } catch (err) {
    console.warn(TAG, 'could not place button', (err as Error).name);
    return null;
  }
  const rec: CardRecord = {
    card,
    button,
    componentKey: card.getAttribute('componentkey'),
    keys: extractLookupKeys(card),
    keptId: null,
  };
  records.set(card, rec);
  return rec;
}

async function lookup(recs: CardRecord[]): Promise<void> {
  const targets = recs.filter((r) => r.card.isConnected);
  if (!targets.length) return;
  try {
    const res = await sendToBackground<LookupResult>({ type: 'keep:lookup', items: targets.map((r) => r.keys) });
    if (!res.ok) return;
    targets.forEach((rec, i) => {
      const id = res.ids[i] ?? null;
      rec.keptId = id;
      const state = rec.button.getState();
      if (state === 'saving') return;
      if (id && state !== 'saved') rec.button.setState('saved');
      if (!id && state === 'saved') rec.button.setState('idle');
    });
  } catch (err) {
    if (err instanceof ContextInvalidatedError) teardown();
  }
}

// ------------------------------------------------------------------ actions

function recordFor(card: HTMLElement): CardRecord | undefined {
  return records.get(card);
}

async function onKeepClick(card: HTMLElement, btn: KeepButton): Promise<void> {
  const rec = recordFor(card);
  if (!rec) return;
  if (btn.getState() === 'saved' && rec.keptId) {
    const id = rec.keptId;
    openKeptMenu(btn.button, theme, {
      onOpen: () => void openInLibrary(id),
      onRemove: () => void removePost(rec, id),
    });
    return;
  }
  await savePost(rec);
}

async function savePost(rec: CardRecord): Promise<void> {
  const { button, card } = rec;
  closeKeptMenu();
  button.setState('saving');
  try {
    const { draft } = extractDraft(card);
    if (!draft.externalId && settings.captureLinkViaMenu) {
      draft.externalId = await probeUrnViaMenu(card).catch(() => null);
    }
    const res = await sendToBackground<SaveResult>({ type: 'keep:save', draft });
    if (!res.ok) throw new Error(res.error);
    rec.keptId = res.post.id;
    if (draft.externalId) rec.keys = { ...rec.keys, externalId: draft.externalId };
    button.setState('saved');
    if (settings.showToasts) {
      const id = res.post.id;
      showToast(res.status === 'saved' ? 'Saved to KEEP' : 'Already in your KEEP library', {
        action: { label: 'Open', onClick: () => void openInLibrary(id) },
      });
    }
  } catch (err) {
    const message =
      err instanceof ContextInvalidatedError
        ? err.message
        : err instanceof Error && err.message && !/^(TypeError|Error:)/.test(err.message)
          ? err.message
          : 'Couldn’t save this post. Please try again.';
    button.setState('error');
    showToast(message, { tone: 'error', durationMs: 5000 });
    window.setTimeout(() => {
      if (button.getState() === 'error') button.setState(rec.keptId ? 'saved' : 'idle');
    }, 4000);
    if (err instanceof ContextInvalidatedError) window.setTimeout(teardown, 5000);
  }
}

async function removePost(rec: CardRecord, id: string): Promise<void> {
  rec.button.setState('saving');
  try {
    const res = await sendToBackground<RemoveResult>({ type: 'keep:remove', id });
    if (!res.ok) throw new Error(res.error);
    rec.keptId = null;
    rec.button.setState('idle');
    const removed: SavedPost | null = res.removed;
    showToast('Removed from KEEP', {
      action: removed ? { label: 'Undo', onClick: () => void restorePost(rec, removed) } : undefined,
      durationMs: 6000,
    });
  } catch (err) {
    rec.button.setState('saved');
    showToast(err instanceof ContextInvalidatedError ? err.message : 'Couldn’t remove this post.', { tone: 'error' });
  }
}

async function restorePost(rec: CardRecord, post: SavedPost): Promise<void> {
  try {
    const res = await sendToBackground<SaveResult>({ type: 'keep:restore', post });
    if (!res.ok) throw new Error(res.error);
    rec.keptId = res.post.id;
    rec.button.setState('saved');
    showToast('Restored');
  } catch {
    showToast('Couldn’t restore this post.', { tone: 'error' });
  }
}

async function openInLibrary(id: string): Promise<void> {
  try {
    const res = await sendToBackground<OpenResult>({ type: 'keep:open', id });
    if (!res.ok) throw new Error(res.error);
  } catch (err) {
    showToast(err instanceof ContextInvalidatedError ? err.message : 'Couldn’t open the KEEP library.', { tone: 'error' });
  }
}

// ------------------------------------------------------------------ boot

if (document.body) init();
else document.addEventListener('DOMContentLoaded', init, { once: true });
