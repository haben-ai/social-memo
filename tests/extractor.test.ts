import { beforeEach, describe, expect, it } from 'vitest';
import sduiHtml from './fixtures/sdui-feed.html?raw';
import legacyHtml from './fixtures/legacy-feed.html?raw';
import { findPostCards } from '../src/content/post-detector';
import { extractDraft, extractLookupKeys, probeUrnViaMenu } from '../src/content/post-extractor';
import { placeButton } from '../src/content/placement';
import { domKeyFromComponentKey } from '../src/content/selectors';
import { normalizeDraft } from '../src/services/normalization-service';

function load(html: string) {
  document.body.innerHTML = html;
}

describe('SDUI feed (current LinkedIn markup)', () => {
  beforeEach(() => load(sduiHtml));

  it('detects exactly the three posts and ignores non-post modules', () => {
    const cards = findPostCards(document);
    expect(cards).toHaveLength(3);
    expect(cards.every((c) => c.getAttribute('componentkey')?.startsWith('update-card'))).toBe(true);
  });

  it('extracts author, profile, text and engagement from a full post', () => {
    const [card] = findPostCards(document);
    const { draft } = extractDraft(card!);
    expect(draft.authorName).toBe('Jane Doe');
    // social-context person ("Sam Context likes this") must not be taken as the author
    expect(draft.authorProfileUrl).toMatch(/jane-doe-123/);
    expect(draft.text).toContain('Shipping a vector database to production taught us three lessons.');
    expect(draft.text).toContain('1. Indexes are not free\n2. Measure recall');
    expect(draft.text).toContain('#AI');
    expect(draft.text).not.toContain('hashtag#');
    expect(draft.text).not.toContain('… more');
    expect(draft).toMatchObject({ reactions: 1204, comments: 87, reposts: 12, externalId: null, domKey: 'IcpG4l_J4MeJ-JrbFKK' });
    expect(draft.media).toEqual({ kind: 'image', count: 1 });

    const n = normalizeDraft(draft);
    expect(n.authorProfileUrl).toBe('https://www.linkedin.com/in/jane-doe-123/');
    expect(n.fingerprint).toMatch(/^fp_/);
  });

  it('handles a post with no text and hidden counts without inventing data', () => {
    const [, card] = findPostCards(document);
    const { draft, trace } = extractDraft(card!);
    expect(draft.authorName).toBe('Acme Tools');
    expect(draft.authorProfileUrl).toMatch(/company\/acme-tools/);
    expect(draft.text).toBe('');
    expect(draft.reactions).toBe(133);
    expect(draft.comments).toBeNull();
    expect(draft.reposts).toBeNull();
    expect(draft.media).toEqual({ kind: 'video', count: 1 });
    expect(trace.text).toBe('missing');
    // still saveable: author + stable dom key
    expect(normalizeDraft(draft).domKey).toBe('FGFCVBXC9bY0i26ioRz');
  });

  it('reads a URN when the card exposes one and abbreviated counts', () => {
    const [, , card] = findPostCards(document);
    const { draft } = extractDraft(card!);
    expect(draft.externalId).toBe('urn:li:activity:7399123456789012345');
    expect(draft.reactions).toBe(2300);
    expect(normalizeDraft(draft).publishedAtSource).toBe('urn');
  });

  it('computes passive lookup keys for every card', () => {
    const keys = findPostCards(document).map(extractLookupKeys);
    expect(keys[0]).toMatchObject({ domKey: 'IcpG4l_J4MeJ-JrbFKK', externalId: null });
    expect(keys[0]!.fingerprint).toMatch(/^fp_/);
    expect(keys[1]!.fingerprint).toBeNull(); // no text → no weak key
    expect(keys[2]!.externalId).toBe('urn:li:activity:7399123456789012345');
  });

  it('places the Keep button in the header, just before the "…" menu (opposite the author)', () => {
    const [card] = findPostCards(document);
    const host = document.createElement('keep-button');
    host.setAttribute('data-keep-host', '');
    expect(placeButton(card!, host)).toBe('header');
    expect(host.nextElementSibling?.getAttribute('aria-label')).toMatch(/^Open control menu for post by/);
    expect(host.hasAttribute('data-compact')).toBe(false);
  });

  it('falls back to right after Send when the card has no "…" menu', () => {
    const [card] = findPostCards(document);
    card!.querySelectorAll('[aria-label^="Open control menu"]').forEach((el) => el.remove());
    const host = document.createElement('keep-button');
    host.setAttribute('data-keep-host', '');
    expect(placeButton(card!, host)).toBe('action-bar');
    expect(host.previousElementSibling?.getAttribute('aria-label')).toBe('Send in a private message');
    expect(host.parentElement?.className).toBe('action-row');
  });

  it('detects posts inserted later (infinite scroll)', () => {
    const list = document.querySelector('main > div')!;
    const clone = findPostCards(document)[0]!.cloneNode(true) as HTMLElement;
    clone.setAttribute('componentkey', 'update-card-focusNEWKEY123456FeedType_MAIN_FEED');
    list.append(clone);
    expect(findPostCards(document)).toHaveLength(4);
  });
});

describe('URN via the post’s own control menu', () => {
  beforeEach(() => load(sduiHtml));

  it('opens the menu, reads targetUrn from "Embed this post", and closes it again', async () => {
    const [card] = findPostCards(document);
    const trigger = card!.querySelector<HTMLButtonElement>('button[aria-label^="Open control menu"]')!;
    let open: HTMLElement | null = null;
    trigger.addEventListener('click', () => {
      if (open) {
        open.remove();
        open = null;
        return;
      }
      open = document.createElement('div');
      open.setAttribute('data-floating-ui-portal', '');
      open.innerHTML = '<div popover><div role="menu"><a href="https://www.linkedin.com/preload/embed-modal/?targetUrn=urn%3Ali%3AugcPost%3A7399000000000000000">Embed this post</a></div></div>';
      setTimeout(() => document.body.append(open!), 120); // menu content loads asynchronously
    });
    const urn = await probeUrnViaMenu(card!);
    expect(urn).toBe('urn:li:ugcPost:7399000000000000000');
    expect(document.querySelector('[data-floating-ui-portal]')).toBeNull();
    expect(document.documentElement.classList.contains('keep-probing')).toBe(false);
  });

  it('returns null (and cleans up) when the menu never shows a link', async () => {
    const [card] = findPostCards(document);
    const urn = await probeUrnViaMenu(card!);
    expect(urn).toBeNull();
    expect(document.documentElement.classList.contains('keep-probing')).toBe(false);
  }, 6000);
});

describe('legacy feed markup', () => {
  beforeEach(() => load(legacyHtml));

  it('collapses nested containers to one card', () => {
    expect(findPostCards(document)).toHaveLength(1);
  });

  it('extracts everything including URN, time and counts', () => {
    const [card] = findPostCards(document);
    const { draft } = extractDraft(card!);
    expect(draft).toMatchObject({
      authorName: 'John Legacy',
      externalId: 'urn:li:activity:7266000000000000000',
      reactions: 45,
      comments: 12,
      reposts: 3,
      publishedAt: '2024-11-20T09:15:00.000Z',
    });
    expect(draft.text).toBe('Design systems are products, not projects.\nTreat them that way.');
    expect(normalizeDraft(draft).authorProfileUrl).toBe('https://www.linkedin.com/in/john-legacy/');
  });

  it('places the button in the legacy header (or action bar without a menu)', () => {
    const [card] = findPostCards(document);
    const host = document.createElement('keep-button');
    const hasMenu = !!card!.querySelector('button.feed-shared-control-menu__trigger, [aria-label^="Open control menu"]');
    expect(placeButton(card!, host)).toBe(hasMenu ? 'header' : 'action-bar');
  });
});

describe('degraded DOM', () => {
  it('uses the header when there is no action bar, and the top when there is nothing', () => {
    load(`<div role="listitem" componentkey="update-card-focusXYZ123456FeedType_X"><div><button aria-label="Open control menu for post by Ann">…</button></div><div data-testid="expandable-text-box">Some text that is long enough to keep</div></div>`);
    const [card] = findPostCards(document);
    const host = document.createElement('keep-button');
    expect(placeButton(card!, host)).toBe('header');

    load(`<div data-urn="urn:li:activity:7266000000000000000"><div class="update-components-text">Only text here, nothing else at all</div></div>`);
    const [bare] = findPostCards(document);
    expect(placeButton(bare!, document.createElement('keep-button'))).toBe('top');
  });

  it('returns empty / null fields instead of throwing on an empty card', () => {
    load(`<div role="listitem" componentkey="update-card-focusEMPTY12345FeedType_X"><button aria-label="Open control menu for post">…</button></div>`);
    const [card] = findPostCards(document);
    const { draft } = extractDraft(card!);
    expect(draft).toMatchObject({ authorName: null, authorProfileUrl: null, text: '', reactions: null, comments: null, reposts: null });
  });
});

it('domKeyFromComponentKey', () => {
  expect(domKeyFromComponentKey('update-card-focusIcpG4l_J4MeJFeedType_MAIN_FEED_RELEVANCE')).toBe('IcpG4l_J4MeJ');
  expect(domKeyFromComponentKey('expandedIcpG4l_J4MeJFeedType_MAIN_FEED_')).toBe('IcpG4l_J4MeJ');
  expect(domKeyFromComponentKey('add-to-your-feed')).toBeNull();
  expect(domKeyFromComponentKey(null)).toBeNull();
});
