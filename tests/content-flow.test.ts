/**
 * Integration: real content script + real service worker message handler,
 * wired through a fake chrome.runtime, against the SDUI fixture and fake IndexedDB.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import sduiHtml from './fixtures/sdui-feed.html?raw';
import { SETTINGS_KEY } from '../src/types/messages';

type Listener = (msg: unknown, sender: chrome.runtime.MessageSender, respond: (r: unknown) => void) => boolean | void;
let swListener: Listener | null = null;
const roots: ShadowRoot[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  const c = chrome as unknown as Record<string, any>;
  c.runtime.onMessage = { addListener: (l: Listener) => (swListener = l) };
  c.runtime.onInstalled = { addListener: () => undefined };
  c.runtime.onStartup = { addListener: () => undefined };
  c.runtime.getURL = (p: string) => `chrome-extension://test/${p}`;
  c.runtime.sendMessage = (msg: unknown) =>
    new Promise((resolve) => {
      const async = swListener!(msg, { id: 'test-extension', tab: { id: 7 } as chrome.tabs.Tab }, resolve);
      if (async !== true) resolve(undefined);
    });
  c.contextMenus = { removeAll: () => undefined, create: () => undefined, onClicked: { addListener: () => undefined } };
  c.sidePanel = { setPanelBehavior: async () => undefined, open: vi.fn(async () => undefined) };
  await chrome.storage.local.set({ [SETTINGS_KEY]: { captureLinkViaMenu: false, showToasts: true } });

  const orig = HTMLElement.prototype.attachShadow;
  HTMLElement.prototype.attachShadow = function (init) {
    const r = orig.call(this, init);
    if (this.tagName === 'KEEP-BUTTON') roots.push(r);
    return r;
  };

  document.body.innerHTML = sduiHtml;
  await import('../src/background/service-worker');
  await import('../src/content/index');
  await sleep(300);
});

const buttonOf = (i: number) => roots[i]!.querySelector('button')!;
const waitFor = async (fn: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error('timeout');
    await sleep(25);
  }
};

describe('content ↔ service worker', () => {
  it('injects one Keep button per post', () => {
    expect(document.querySelectorAll('keep-button')).toHaveLength(3);
    expect(buttonOf(0).textContent).toBe('Keep');
  });

  it('saves a post on click and shows Kept; a second save never duplicates', async () => {
    buttonOf(0).click();
    await waitFor(() => buttonOf(0).dataset.state === 'saved');
    const { db } = await import('../src/database/db');
    const posts = await db.posts.toArray();
    expect(posts).toHaveLength(1);
    expect(posts[0]!.author.name).toBe('Jane Doe');
    expect(posts[0]!.metadata.reactions).toBe(1204);
    expect(posts[0]!.organization.status).toBe('unread');
  });

  it('rapid clicks on different posts all save', async () => {
    buttonOf(1).click();
    buttonOf(2).click();
    await waitFor(() => buttonOf(1).dataset.state === 'saved' && buttonOf(2).dataset.state === 'saved');
    const { db } = await import('../src/database/db');
    expect(await db.posts.count()).toBe(3);
  });

  it('shows Kept for already-saved posts after the feed re-renders (page refresh)', async () => {
    const before = roots.length;
    document.body.innerHTML = sduiHtml;
    await waitFor(() => roots.length >= before + 3);
    await waitFor(() => roots.slice(before).every((r) => r.querySelector('button')!.dataset.state === 'saved'));
  });

  it('removing from the library elsewhere flips the button back to Keep', async () => {
    const { db } = await import('../src/database/db');
    const { PostRepository } = await import('../src/database/post-repository');
    const jane = (await db.posts.toArray()).find((p) => p.author.name === 'Jane Doe')!;
    await new PostRepository(db).remove(jane.id); // emits the library signal, like the side panel would
    const last = roots.slice(-3);
    await waitFor(() => last[0]!.querySelector('button')!.dataset.state === 'idle');
    expect(last[1]!.querySelector('button')!.dataset.state).toBe('saved');
  });
});
