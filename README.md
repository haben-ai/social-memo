# KEEP — LinkedIn Post Library

Save LinkedIn posts in one click and keep them in a private, searchable library on your own device.

- A small **Keep** button appears at the top-right of every post in your LinkedIn feed, opposite the author (just left of LinkedIn's "…" menu).
- Saved posts open in a **Chrome side panel** next to LinkedIn, or in a full-page **library dashboard**.
- Search, collections, reading status (Unread / Reading / Read), personal notes, editable titles, sorting, JSON export/import.
- **Local-first.** Everything is stored in IndexedDB in your Chrome profile. No account, no backend, no API keys, no analytics.

---

## Install (Chrome, unpacked)

Requirements: Node.js 20+ (built and tested with Node 26) and Chrome 116+.

```bash
npm install
npm run build        # typecheck + production build → dist/
```

Then:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the **`dist/`** folder (not the project root).
4. Optional: pin KEEP from the puzzle-piece menu.
5. Open (or reload) <https://www.linkedin.com/feed/>. Tabs that were already open need a reload before the button appears.

After rebuilding, click the ↻ reload icon on KEEP's card in `chrome://extensions` and reload any open LinkedIn tabs.

## Use

| Where | What |
| --- | --- |
| LinkedIn feed | Click **Keep** under a post → it saves instantly and the button turns into **Kept**. Click **Kept** to *Open in KEEP* or *Remove from KEEP* (with Undo). |
| Toolbar icon | Opens the side panel. Right-click the icon for **Open KEEP library** (full page). |
| Side panel | Search, status tabs, collection filter, compact cards. Click a card for details, notes and status. **Open library** opens the dashboard. |
| Dashboard | Sidebar with All / Unread / Reading / Read, collections with counts (create, rename, delete), and Settings. Header with search, sort, and list/grid view. Card **⋯** menu: open original, edit title, add a note, set status, move to a collection, remove. |
| Settings | Theme (system/light/dark), default sort, toasts, link capture, **Export JSON**, **Import backup**, **Delete all posts**. |

Keyboard: `/` or `⌘K` / `Ctrl+K` focuses search, `Esc` clears it. Menus support the arrow keys and `Esc`.

## How it works

```
LinkedIn tab (content script, isolated world)          Extension origin
┌──────────────────────────────────────────┐   runtime   ┌──────────────────────────┐
│ LinkedInObserver (1 MutationObserver,     │  messages   │ service-worker.ts        │
│   throttled scans, SPA URL changes)       │ ──────────► │  save / lookup / remove  │
│ post-detector → post-extractor            │             │  SaveService (dedupe in  │
│ keep-button (shadow DOM) + overlay        │ ◄────────── │  one rw transaction)     │
└──────────────────────────────────────────┘             │         │ Dexie          │
          ▲ chrome.storage "keep:signal"                  │         ▼                │
          └──────────────────────────────────────────────│  IndexedDB keep-library  │
                                                          │         ▲                │
                     side panel / dashboard (React) ─────│─────────┘ live queries   │
                                                          └──────────────────────────┘
```

- Content scripts run in linkedin.com's origin and **cannot** open the extension's IndexedDB, so they message the service worker. Extension pages read and write Dexie directly.
- Every mutation bumps `keep:signal` in `chrome.storage.local`. LinkedIn tabs re-check which visible posts are kept, and pages re-run their live queries. This sits on top of Dexie's own cross-context notifications as a safety net.
- The service worker keeps no important in-memory state, so suspension and restart are harmless. If a reply is lost mid-restart, the content script retries once.
- Preferences live in `chrome.storage.local`. Posts, collections, notes and statuses live in IndexedDB.

### LinkedIn extraction (and why it looks the way it does)

As of November 2026, LinkedIn's feed is **server-driven UI**: hashed class names, no `data-urn`, no `feed-shared-update-v2`. I inspected the live DOM before writing the extractor. All selectors are in [`src/content/selectors.ts`](src/content/selectors.ts), and each field has several strategies covering both the current markup and the older one.

| Field | Strategies, in order |
| --- | --- |
| Post container | `div[role=listitem][componentkey*=FeedType]` → legacy `data-urn` / `data-id` / `.feed-shared-update-v2` → heuristic: climb from the post's "…" menu button |
| Author name | `aria-label="Open control menu for post by {name}"` / `"Hide post by {name}"` → legacy actor title |
| Author profile | legacy actor link → header link whose text matches the name → the most-repeated header profile link (social-context people like "X likes this" are ignored) |
| Text | `[data-testid=expandable-text-box]` (the full text is in the DOM, only CSS-clamped) → legacy text containers → longest `dir=ltr` block. Line breaks are kept, and "…more" / "hashtag" artefacts are removed. |
| Counts | "N reactions/comments/reposts" text or labels → digits inside the Reaction / Comment / Repost buttons → legacy counters. Missing stays `null`, never `0`. |
| Post URN / link | passive: `data-urn`, `data-sdui-anchor-id`, `/feed/update/` and `/posts/` links. **On click only:** the post's own "…" menu contains *Embed this post* with `targetUrn=urn:li:…`. KEEP opens that menu invisibly (≈1 s), reads the link, and closes it. You can turn this off in Settings. |
| Published date | decoded from the URN (the post ID embeds its creation time), else `<time datetime>`. Relative labels like "17h" are never converted. |
| "Kept" state | passive keys only (URN if present, LinkedIn's per-post `componentkey`, which is stable across reloads, and a content fingerprint), so nothing is clicked for posts you merely scroll past |

Deduplication uses the URN first, then the normalized URL, then the DOM key, then the content fingerprint. A conflicting URN vetoes weaker matches.

### Data model

See [`src/types/post.ts`](src/types/post.ts). This is the requested model with these adaptations:

- `metadata.postUrl` is nullable (LinkedIn doesn't always expose one).
- `metadata.domKey`, `metadata.fingerprint`, `metadata.publishedAtSource` and `metadata.media {kind,count}` were added.
- `content.titleEdited` was added, so refreshes never overwrite your title.

Schema versions live in [`src/database/migrations.ts`](src/database/migrations.ts). Append new versions with an `upgrade`; never edit a shipped one.

Re-saving an existing post only refreshes captured metadata, such as newer counts or a missing URN. Notes, status, collection and edited titles are never touched, and a known value is never replaced with an unknown one.

## Project structure

```
public/manifest.json, public/icons/     MV3 manifest, generated icons (npm run icons)
sidepanel.html, dashboard.html          page entry points
src/background/service-worker.ts        messaging, side panel, context menu
src/content/                            index (controller), linkedin-observer, post-detector,
                                        post-extractor, selectors, placement, keep-button,
                                        overlay (toast + Kept menu), icons, messaging
src/database/                           db (Dexie), migrations, post/collection repositories, library-signal
src/services/                           save, search, normalization, title-generator, backup (import/export)
src/components/                         PostCard, PostDetail, ContextMenu, CollectionSidebar, SearchBar,
                                        StatusFilter, SortSelect, Dialog (confirm/prompt), Toast, EmptyState, SettingsView
src/hooks/                              useSavedPosts, useCollections, useSearch, useSettings, useTheme, …
src/sidepanel/, src/dashboard/          the two React apps
src/styles/                             design tokens (light/dark) + Tailwind v4
tests/                                  Vitest suites + LinkedIn DOM fixtures
scripts/                                icon generator, dist verifier, dev preview server, live DOM probe
```

Stack: Manifest V3, TypeScript 7, React 19, Vite 8 (rolldown), Tailwind CSS 4, Dexie 4, Vitest 5.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run build` | typecheck + production build to `dist/` |
| `npm run dev` | rebuild the pages and worker on change (development mode). Run `npm run build:fast` once first so `content.js` exists. |
| `npm test` | all automated tests |
| `npm run typecheck` | `tsc` for app, tests and build configs |
| `npm run verify` | typecheck + tests + build + `scripts/verify-dist.mjs` (manifest, file references, permissions, no remote code or eval) |
| `npm run preview` | serve `dist/` on <http://localhost:4178> with a small `chrome.*` shim, to work on the dashboard and side panel UI in a normal tab |
| `npm run build:probe` | dev only: bundle the detector/extractor to `.probe/keep-probe.js` for running against a live LinkedIn page from DevTools |

## Testing

`npm test` runs **106 tests in 12 files**:

- **Pure logic:** URL and URN normalization, URN timestamp decoding, deduplication and fingerprints, title generation, text and count normalization, search, sorting, card preview.
- **Database (fake IndexedDB):** schema and seeding, save, persistence across reopen, deduplication by URN / URL / content, **parallel rapid saves**, metadata refresh that preserves user edits, status, notes, titles, collections (create / rename / delete keeps posts), clear all.
- **Import/export:** malformed JSON, wrong format, newer version, field sanitization (e.g. `javascript:` URLs dropped), a full round trip, merge that never overwrites, duplicate skipping, collection matching.
- **LinkedIn DOM:** fixtures in `tests/fixtures/` replicate the observed SDUI structure (anonymized, invented content) plus legacy markup. They test detection, ignoring non-post modules, extraction of every field, missing data, the menu-based URN probe (including cleanup on timeout), button placement fallbacks (header → action bar → top), and posts added by infinite scroll.
- **Observer:** batching, max-wait under continuous mutation, idempotent start/stop.
- **Integration:** the real content script and the real service-worker handler wired together through a fake `chrome.runtime`. Covers injection, click to save to Kept, rapid saves, Kept state after a re-render, and flipping back after removal elsewhere.
- A guard test that the content script never uses `innerHTML`. LinkedIn installs a Trusted Types default policy that silently strips SVG from HTML strings; this was found and fixed during live testing.

### What was verified against real LinkedIn (logged-in feed, Chrome, Nov 2026)

These checks ran the extension's own modules, bundled and injected into a live feed tab:

- 16 / 16 visible posts were detected. On every post, author, profile link, full text, reaction / comment / repost counts (where shown), media type, DOM key and fingerprint were extracted.
- Author and profile link were consistent on 7 / 7 posts, including ones with a "Followed by / likes this" header.
- The Keep button was originally placed after *Send* on 7 / 7 posts; it now sits in the post header before "…" (the same header row was confirmed on 7 / 7 live posts with a stand-in element, not the packed extension).
- The menu probe returned real post URNs in about 0.9–1.3 s, with no menu left open. The URN-decoded dates matched LinkedIn's "17h" / "5h" labels.
- The dashboard and side panel were exercised from the real build in Chrome (localhost preview with a `chrome.*` shim): status changes, note search, moving between collections, the context menu, light/dark themes, grid view, and the narrow side panel.

**Not verified by me:** I could not load the unpacked extension through browser automation (`chrome://extensions` and the folder picker aren't scriptable), so the packaged end-to-end path — the real `chrome.runtime` messaging, `chrome.sidePanel.open()`, and persistence across a browser restart — still needs the manual run below.

### Manual test checklist (needs a logged-in LinkedIn account)

1. Load `dist/` unpacked. Confirm there are no errors on the extension card, and that "Inspect views: service worker" shows no red errors.
2. Open the feed. **Keep** appears after *Send* on each post, including ones loaded by scrolling and after navigating to *My Network* and back to *Home*.
3. Click Keep. It shows a spinner, then **Kept**, and a "Saved to KEEP · Open" toast. No LinkedIn menu stays visible.
4. Click Kept → **Open in KEEP**. The side panel opens on that post. If Chrome refuses, the dashboard tab opens instead.
5. Click Keep on the same post again from another tab, and with rapid double clicks. There is still only one entry.
6. Reload the page and restart Chrome. Saved posts still show **Kept** and are still in the library.
7. In the side panel: search by author, by a word from a note, and by a collection name. Change the status and collection. Edit the title. Write a note, close, and reopen.
8. **Open original** opens `linkedin.com/feed/update/urn:li:…`. A post saved with link capture turned off opens the author's profile and says so.
9. Remove from the side panel. The LinkedIn button flips back to **Keep** within about a second.
10. Export JSON → Delete all → Import the file. Everything comes back. Importing again reports "already in your library".
11. Image-only, video, document, reshared and promoted posts save without errors. Missing counts show nothing rather than 0.
12. Switch LinkedIn to dark mode. The Keep button stays legible.

## Known limitations

- **LinkedIn markup changes.** Selectors are centralized and layered, but a large redesign can still break detection. Fixes belong in `src/content/selectors.ts`. Re-check with `npm run build:probe` against the live feed.
- **Post link capture opens the post's "…" menu.** In the current feed this is the only place the permalink exists. It happens only when you click Keep. The menu is hidden while open and closed immediately, and it causes LinkedIn's own normal menu request. If it fails or is disabled, the post is saved without a link, and *Open original* falls back to the author's profile.
- **English UI.** Author names come from English ARIA labels ("Open control menu for post by …") and counts from English words. On other languages, the author and some counts may come back empty; the save still works.
- **Engagement numbers are a snapshot** taken when you saved, and are labelled with that time.
- **Media is not stored.** Only the kind and count are kept. LinkedIn's CDN image URLs are signed and expire, and copying media isn't appropriate.
- **Reposts with commentary** store both texts, separated by a divider, under the resharer's name.
- **Deleted originals.** KEEP can't detect that a post was deleted without fetching LinkedIn. *Open original* shows LinkedIn's "unavailable" page, while your saved copy remains.
- **Side panel from the page.** `chrome.sidePanel.open()` needs a user gesture. If Chrome rejects the gesture forwarded from the content script, KEEP opens the dashboard instead.
- The library is filtered in memory. That is fine for thousands of posts. Very large libraries (tens of thousands) would warrant indexed or paginated queries.

## Privacy & policy notes

- **Permissions:** `storage`, `sidePanel` and `contextMenus` only, plus a content script limited to `https://www.linkedin.com/*`. There are no host permissions, no `tabs` permission and no remote code. The CSP is `script-src 'self'`.
- KEEP reads only what is already rendered for the signed-in user, and only acts on an explicit click. It does not call LinkedIn APIs (private or public), automate browsing, scrape profiles, or run in the background.
- No data leaves the browser. Logs contain structural information only (error names, counts), never post text or notes.
- LinkedIn's User Agreement restricts scraping and automated access. KEEP is designed as a personal bookmarking tool for content you are viewing, with no bulk collection and no automation. Publishing on the Chrome Web Store would also need a privacy disclosure ("stores data locally; no collection"). Review the current LinkedIn terms and Chrome Web Store policies before distributing.

## Future development

- If LinkedIn changes the DOM: update `selectors.ts`, add a fixture copied from the new markup (anonymized) to `tests/fixtures/`, and extend `tests/extractor.test.ts`.
- Optional AI summaries: `content.summary` already exists. Add an opt-in, user-keyed provider in a separate service, and never make it required.
- Ideas: bulk select and act, tags, keyboard navigation through the list, Markdown export, `chrome.storage.sync` for settings, and a periodic metric refresh when a saved post is seen again in the feed (`mergeRefresh` already supports this).
