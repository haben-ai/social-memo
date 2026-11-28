/**
 * KEEP background service worker (MV3).
 *
 * Owns writes that originate from LinkedIn tabs: content scripts run in
 * linkedin.com's origin and cannot open the extension's IndexedDB, so they
 * message this worker. The worker holds no in-memory state that matters —
 * it can be suspended and restarted at any time; everything lives in IndexedDB.
 */
import type { KeepRequest, LookupResult, OpenResult, RemoveResult, SaveResult } from '../types/messages';
import { FOCUS_KEY } from '../types/messages';
import { db, ensureDbOpen, DatabaseUnavailableError } from '../database/db';
import { PostRepository } from '../database/post-repository';
import { notifyLibraryChanged } from '../database/library-signal';
import { SaveService, UnsaveablePostError } from '../services/save-service';
import { validatePost } from '../services/backup-service';

const posts = new PostRepository(db);
const saver = new SaveService(db);
const MENU_OPEN_LIBRARY = 'keep-open-library';
const MENU_OPEN_PANEL = 'keep-open-panel';
const DASHBOARD_PATH = 'dashboard.html';

// ------------------------------------------------------------------ setup

async function configure(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (err) {
    console.warn('[KEEP] side panel behavior', err);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void configure();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_OPEN_LIBRARY, title: 'Open KEEP library', contexts: ['action'] });
    chrome.contextMenus.create({ id: MENU_OPEN_PANEL, title: 'Open KEEP side panel', contexts: ['action'] });
  });
  // Create/upgrade the database eagerly so failures surface early.
  ensureDbOpen().catch((err) => console.error('[KEEP] database init failed', err));
});

chrome.runtime.onStartup.addListener(() => void configure());

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_OPEN_LIBRARY) void openDashboard(null);
  if (info.menuItemId === MENU_OPEN_PANEL && tab?.windowId !== undefined) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => void openDashboard(null));
  }
});

// ------------------------------------------------------------------ navigation helpers

async function setFocus(id: string | null): Promise<void> {
  await chrome.storage.local.set({ [FOCUS_KEY]: { id, at: Date.now() } });
}

/** Focus an existing dashboard tab if one is open; otherwise open a new one. */
async function openDashboard(id: string | null): Promise<void> {
  const base = chrome.runtime.getURL(DASHBOARD_PATH);
  const url = id ? `${base}#post=${encodeURIComponent(id)}` : base;
  try {
    const contexts = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.TAB] });
    const existing = contexts.find((c) => c.documentUrl?.startsWith(base) && c.tabId >= 0);
    if (existing) {
      if (id) await setFocus(id);
      await chrome.tabs.update(existing.tabId, { active: true });
      if (existing.windowId >= 0) await chrome.windows.update(existing.windowId, { focused: true });
      return;
    }
  } catch {
    /* getContexts unavailable — fall through */
  }
  await chrome.tabs.create({ url });
}

// ------------------------------------------------------------------ messaging

function friendlyError(err: unknown): string {
  if (err instanceof UnsaveablePostError) return 'Couldn’t read this post. Try again once it has fully loaded.';
  if (err instanceof DatabaseUnavailableError) return 'Your KEEP library couldn’t be opened. Try restarting Chrome.';
  if (err instanceof Error && err.name === 'QuotaExceededError') return 'Your browser storage is full.';
  return 'Something went wrong. Please try again.';
}

function logError(scope: string, err: unknown): void {
  // Structural info only — never log post content.
  const e = err as { name?: string; message?: string };
  console.error(`[KEEP] ${scope} failed:`, e?.name ?? 'Error', e?.message ?? '');
}

async function handle(msg: KeepRequest, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (msg.type) {
    case 'keep:ping':
      return { ok: true };

    case 'keep:save': {
      try {
        const { status, post } = await saver.save(msg.draft);
        return { ok: true, status, post: { id: post.id, content: post.content } } satisfies SaveResult;
      } catch (err) {
        logError('save', err);
        return { ok: false, error: friendlyError(err) } satisfies SaveResult;
      }
    }

    case 'keep:restore': {
      try {
        const post = validatePost(msg.post);
        if (!post) throw new UnsaveablePostError();
        await ensureDbOpen();
        await db.transaction('rw', db.posts, db.collections, async () => {
          const cid = post.organization.collectionId;
          if (cid && !(await db.collections.get(cid))) post.organization.collectionId = null;
          await db.posts.put(post);
        });
        notifyLibraryChanged();
        return { ok: true, status: 'saved', post: { id: post.id, content: post.content } } satisfies SaveResult;
      } catch (err) {
        logError('restore', err);
        return { ok: false, error: friendlyError(err) } satisfies SaveResult;
      }
    }

    case 'keep:remove': {
      try {
        await ensureDbOpen();
        const removed = (await posts.get(msg.id)) ?? null;
        await posts.remove(msg.id);
        return { ok: true, removed } satisfies RemoveResult;
      } catch (err) {
        logError('remove', err);
        return { ok: false, error: friendlyError(err) } satisfies RemoveResult;
      }
    }

    case 'keep:lookup': {
      try {
        await ensureDbOpen();
        const ids = await posts.lookupMany(msg.items.slice(0, 200));
        return { ok: true, ids } satisfies LookupResult;
      } catch (err) {
        logError('lookup', err);
        return { ok: false, error: friendlyError(err) } satisfies LookupResult;
      }
    }

    case 'keep:open': {
      // sidePanel.open() was already attempted synchronously in the listener (user gesture).
      return { ok: false, error: 'unreachable' } satisfies OpenResult;
    }

    default:
      void sender;
      return { ok: false, error: 'Unknown request' };
  }
}

chrome.runtime.onMessage.addListener((msg: KeepRequest, sender, sendResponse) => {
  // Only accept messages from our own content scripts / pages.
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== 'string') return false;

  if (msg.type === 'keep:open') {
    // Must call sidePanel.open() synchronously, before any await, to keep the user gesture.
    const tabId = sender.tab?.id;
    const id = msg.id;
    const focus = setFocus(id);
    if (tabId !== undefined) {
      chrome.sidePanel
        .open({ tabId })
        .then(() => sendResponse({ ok: true, target: 'sidepanel' } satisfies OpenResult))
        .catch(async () => {
          await focus;
          await openDashboard(id);
          sendResponse({ ok: true, target: 'dashboard' } satisfies OpenResult);
        });
    } else {
      void openDashboard(id).then(() => sendResponse({ ok: true, target: 'dashboard' } satisfies OpenResult));
    }
    return true;
  }

  handle(msg, sender).then(sendResponse, (err) => {
    logError('message', err);
    sendResponse({ ok: false, error: friendlyError(err) });
  });
  return true; // async response
});
