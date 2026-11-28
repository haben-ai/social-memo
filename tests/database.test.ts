import { describe, expect, it } from 'vitest';
import { PostRepository } from '../src/database/post-repository';
import { CURRENT_SCHEMA_VERSION } from '../src/database/migrations';
import { SaveService, UnsaveablePostError, mergeRefresh } from '../src/services/save-service';
import { normalizeDraft } from '../src/services/normalization-service';
import { DEFAULT_COLLECTION_NAMES } from '../src/types/collection';
import { LIBRARY_SIGNAL_KEY } from '../src/types/messages';
import { LONG_TEXT, freshDb } from './helpers';

const URN = 'urn:li:ugcPost:7399000000000000000';

describe('database initialisation', () => {
  it('creates the current schema and seeds starter collections once', async () => {
    const db = await freshDb();
    expect(db.verno).toBe(CURRENT_SCHEMA_VERSION);
    const names = (await db.collections.toArray()).map((c) => c.name).sort();
    expect(names).toEqual([...DEFAULT_COLLECTION_NAMES].sort());
    db.close();
    await db.open(); // reopening must not seed again
    expect(await db.collections.count()).toBe(DEFAULT_COLLECTION_NAMES.length);
  });
});

describe('SaveService', () => {
  it('saves a new post with defaults and a generated title', async () => {
    const db = await freshDb();
    const { status, post } = await new SaveService(db).save({
      authorName: 'Jane Doe',
      authorProfileUrl: 'https://www.linkedin.com/in/jane-doe/?trk=x',
      text: LONG_TEXT,
      externalId: URN,
      reactions: 1204,
      comments: null,
    });
    expect(status).toBe('saved');
    expect(post.id).toMatch(/[0-9a-f-]{36}/);
    expect(post.organization).toEqual({ collectionId: null, status: 'unread', notes: '' });
    expect(post.content.title).toBe('Shipping a vector database to production taught our team three lessons about indexing…');
    expect(post.metadata.postUrl).toBe(`https://www.linkedin.com/feed/update/${URN}/`);
    expect(post.metadata.reactions).toBe(1204);
    expect(post.metadata.comments).toBeNull();
    expect(post.metadata.metricsCapturedAt).not.toBeNull();
    expect(await db.posts.count()).toBe(1);
  });

  it('persists across database reopen (survives refresh / restart)', async () => {
    const db = await freshDb();
    const { post } = await new SaveService(db).save({ text: LONG_TEXT, externalId: URN });
    db.close();
    await db.open();
    expect((await db.posts.get(post.id))?.content.originalText).toBe(post.content.originalText);
  });

  it('never duplicates: same URN, same URL, or same content', async () => {
    const db = await freshDb();
    const s = new SaveService(db);
    const first = await s.save({ text: LONG_TEXT, authorName: 'Jane', externalId: URN });
    const again = await s.save({ text: LONG_TEXT, authorName: 'Jane', postUrl: `https://www.linkedin.com/feed/update/${URN}?utm=1` });
    const byContent = await s.save({ text: `${LONG_TEXT} …more`, authorName: 'Jane' });
    expect(again.status).toBe('exists');
    expect(byContent.status).toBe('exists');
    expect(again.post.id).toBe(first.post.id);
    expect(await db.posts.count()).toBe(1);
  });

  it('handles rapid parallel saves of the same and different posts', async () => {
    const db = await freshDb();
    const s = new SaveService(db);
    const same = Array.from({ length: 8 }, () => s.save({ text: LONG_TEXT, externalId: URN }));
    const different = Array.from({ length: 5 }, (_, i) => s.save({ text: `Distinct post number ${i} with plenty of words inside`, domKey: `domkey${i}xyz` }));
    const results = await Promise.all([...same, ...different]);
    expect(results.filter((r) => r.status === 'saved')).toHaveLength(6);
    expect(await db.posts.count()).toBe(6);
  });

  it('refreshing an existing post keeps user edits and known metrics', async () => {
    const db = await freshDb();
    const s = new SaveService(db);
    const repo = new PostRepository(db);
    const { post } = await s.save({ text: LONG_TEXT, externalId: URN, reactions: 10, comments: 2 });
    await repo.setTitle(post.id, 'My own title');
    await repo.setNotes(post.id, 'For my thesis');
    await repo.setStatus(post.id, 'reading');
    const { post: refreshed } = await s.save({ text: LONG_TEXT, externalId: URN, reactions: 25, comments: null, authorName: 'Jane' });
    expect(refreshed.content.title).toBe('My own title');
    expect(refreshed.organization.notes).toBe('For my thesis');
    expect(refreshed.organization.status).toBe('reading');
    expect(refreshed.metadata.reactions).toBe(25);
    expect(refreshed.metadata.comments).toBe(2); // unknown never overwrites known
    expect(refreshed.author.name).toBe('Jane'); // missing data filled in
  });

  it('mergeRefresh keeps the fuller text and regenerates unedited titles', () => {
    const base = normalizeDraft({ text: 'Short start of a post that was cut', externalId: URN });
    const fuller = normalizeDraft({ text: 'A completely fuller capture of the post. With more.', externalId: URN });
    const existing = { ...buildFromDraft(base) };
    const merged = mergeRefresh(existing, fuller);
    expect(merged.content.originalText).toBe(fuller.text);
    expect(merged.content.title).toBe('A completely fuller capture of the post');
  });

  it('rejects drafts with nothing identifiable', async () => {
    const db = await freshDb();
    await expect(new SaveService(db).save({ authorName: 'Jane' })).rejects.toBeInstanceOf(UnsaveablePostError);
    expect(await db.posts.count()).toBe(0);
  });

  it('emits a library change signal for other contexts', async () => {
    const db = await freshDb();
    await chrome.storage.local.remove(LIBRARY_SIGNAL_KEY);
    await new SaveService(db).save({ text: LONG_TEXT, externalId: URN });
    const v = await chrome.storage.local.get(LIBRARY_SIGNAL_KEY);
    expect(v[LIBRARY_SIGNAL_KEY]).toBeTruthy();
  });
});

describe('PostRepository', () => {
  it('updates reading status, notes and title', async () => {
    const db = await freshDb();
    const repo = new PostRepository(db);
    const { post } = await new SaveService(db).save({ text: LONG_TEXT, externalId: URN, authorName: 'Jane' });

    for (const s of ['reading', 'read', 'unread'] as const) {
      expect((await repo.setStatus(post.id, s)).organization.status).toBe(s);
    }
    await expect(repo.setStatus(post.id, 'archived' as never)).rejects.toThrow();

    expect((await repo.setNotes(post.id, 'Explore for thesis')).organization.notes).toBe('Explore for thesis');
    expect((await repo.setNotes(post.id, 'x'.repeat(20_000))).organization.notes).toHaveLength(10_000);

    const edited = await repo.setTitle(post.id, '  Vector DB lessons  ');
    expect(edited.content).toMatchObject({ title: 'Vector DB lessons', titleEdited: true });
    const reset = await repo.setTitle(post.id, '   ');
    expect(reset.content.titleEdited).toBe(false);
    expect(reset.content.title).toMatch(/^Shipping a vector database/);
    expect(reset.updatedAt >= post.updatedAt).toBe(true);
  });

  it('moves posts between collections and validates the target', async () => {
    const db = await freshDb();
    const repo = new PostRepository(db);
    const [a, b] = await db.collections.toArray();
    const { post } = await new SaveService(db).save({ text: LONG_TEXT, externalId: URN });
    expect((await repo.setCollection(post.id, a!.id)).organization.collectionId).toBe(a!.id);
    expect((await repo.setCollection(post.id, b!.id)).organization.collectionId).toBe(b!.id);
    expect((await repo.setCollection(post.id, null)).organization.collectionId).toBeNull();
    await expect(repo.setCollection(post.id, 'missing')).rejects.toThrow('Collection not found');
  });

  it('looks up many posts by passive keys', async () => {
    const db = await freshDb();
    const repo = new PostRepository(db);
    const s = new SaveService(db);
    const a = await s.save({ text: LONG_TEXT, authorName: 'Jane', domKey: 'IcpG4l_J4MeJ' });
    const ids = await repo.lookupMany([{ domKey: 'IcpG4l_J4MeJ' }, { domKey: 'other12345' }, { fingerprint: a.post.metadata.fingerprint }]);
    expect(ids).toEqual([a.post.id, null, a.post.id]);
  });

  it('removes one post and clears all', async () => {
    const db = await freshDb();
    const repo = new PostRepository(db);
    const s = new SaveService(db);
    const a = await s.save({ text: LONG_TEXT, externalId: URN });
    await s.save({ text: 'Another distinct saved post with enough text', domKey: 'zzzzzz1' });
    await repo.remove(a.post.id);
    expect(await repo.get(a.post.id)).toBeUndefined();
    expect(await repo.clearAll()).toBe(1);
    expect(await repo.count()).toBe(0);
    expect(await db.collections.count()).toBeGreaterThan(0); // collections kept
  });
});

import { buildSavedPost } from '../src/services/save-service';
function buildFromDraft(n: ReturnType<typeof normalizeDraft>) {
  return buildSavedPost(n);
}
