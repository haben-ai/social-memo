import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, exportLibrary, importBackup, parseBackupText, validateBackup, validatePost } from '../src/services/backup-service';
import { CollectionRepository } from '../src/database/collection-repository';
import { PostRepository } from '../src/database/post-repository';
import { SaveService } from '../src/services/save-service';
import { LONG_TEXT, freshDb } from './helpers';

const URN = 'urn:li:activity:7266000000000000000';

describe('backup validation', () => {
  it('rejects non-JSON, wrong format and newer versions with friendly messages', () => {
    expect(parseBackupText('{not json').errors[0]).toMatch(/not valid JSON/);
    expect(validateBackup([]).errors[0]).toMatch(/not a KEEP backup/);
    expect(validateBackup({ format: 'other', posts: [] }).errors[0]).toMatch(/not a KEEP backup/);
    expect(validateBackup({ format: BACKUP_FORMAT, version: 99, posts: [] }).errors[0]).toMatch(/newer version/);
    expect(validateBackup({ format: BACKUP_FORMAT, version: 1 }).errors[0]).toMatch(/no post list/);
    expect(validateBackup({ format: BACKUP_FORMAT, version: 1, posts: [{}], collections: [] }).ok).toBe(false);
  });

  it('keeps valid posts, counts invalid ones, and sanitises fields', () => {
    const v = validateBackup({
      format: BACKUP_FORMAT,
      version: 1,
      posts: [
        {
          id: 'abc-123-def-456',
          savedAt: '2026-11-01T00:00:00Z',
          content: { originalText: 'Hello world, this is a backed up post', title: '  Hi  ', titleEdited: true },
          metadata: { postUrl: 'javascript:alert(1)', reactions: -5, comments: 'many', media: { kind: 'hologram' } },
          organization: { status: 'archived', notes: 42 },
          author: { name: 'Jane', profileUrl: 'https://evil.example/in/x' },
          injected: '<script>',
        },
        { savedAt: 'not a date', content: { originalText: 'x' } },
        'garbage',
      ],
      collections: [{ id: 'c1', name: 'Imported' }, { id: 'c2' }],
    });
    expect(v.ok).toBe(true);
    expect(v.invalidPosts).toBe(2);
    expect(v.invalidCollections).toBe(1);
    const p = v.backup!.posts[0]!;
    expect(p.metadata.postUrl).toBeNull();
    expect(p.metadata.reactions).toBeNull();
    expect(p.metadata.comments).toBeNull();
    expect(p.metadata.media).toEqual({ kind: 'none', count: 0 });
    expect(p.organization).toEqual({ status: 'unread', notes: '', collectionId: null });
    expect(p.author.profileUrl).toBeNull();
    expect(p.content.title).toBe('Hi');
    expect('injected' in p).toBe(false);
  });

  it('validatePost requires a saved date and some content or link', () => {
    expect(validatePost({ savedAt: '2026-01-01T00:00:00Z' })).toBeNull();
    expect(validatePost({ savedAt: '2026-01-01T00:00:00Z', metadata: { externalId: URN } })?.metadata.postUrl).toBe(
      `https://www.linkedin.com/feed/update/${URN}/`,
    );
  });
});

describe('export → import round trip', () => {
  it('restores posts, notes, statuses and collections into an empty library', async () => {
    const src = await freshDb();
    const saver = new SaveService(src);
    const posts = new PostRepository(src);
    const cols = new CollectionRepository(src);
    const thesis = await cols.create('Thesis');
    const { post } = await saver.save({ text: LONG_TEXT, externalId: URN, authorName: 'Jane', reactions: 5 });
    await posts.setNotes(post.id, 'Explore this architecture');
    await posts.setStatus(post.id, 'reading');
    await posts.setCollection(post.id, thesis.id);
    await posts.setTitle(post.id, 'Vector DB lessons');

    const backup = JSON.parse(JSON.stringify(await exportLibrary(src)));
    const dst = await freshDb();
    const report = await importBackup(validateBackup(backup), dst);
    expect(report).toMatchObject({ added: 1, skippedDuplicates: 0, collectionsCreated: 1 });

    const [restored] = await dst.posts.toArray();
    const target = (await dst.collections.toArray()).find((c) => c.name === 'Thesis');
    expect(restored!.organization).toEqual({ status: 'reading', notes: 'Explore this architecture', collectionId: target!.id });
    expect(restored!.content).toMatchObject({ title: 'Vector DB lessons', titleEdited: true });
    expect(restored!.metadata.reactions).toBe(5);
  });

  it('never overwrites existing data: duplicates are skipped and collections matched by name', async () => {
    const db = await freshDb();
    const saver = new SaveService(db);
    const posts = new PostRepository(db);
    const { post } = await saver.save({ text: LONG_TEXT, externalId: URN });
    await posts.setNotes(post.id, 'my local note');
    const backup = JSON.parse(JSON.stringify(await exportLibrary(db)));
    backup.posts[0].organization.notes = 'note from backup';
    backup.posts.push({ ...backup.posts[0], id: 'other-id-1234', metadata: { ...backup.posts[0].metadata, externalId: 'urn:li:activity:7266000000000000001', postUrl: null, fingerprint: '', domKey: null }, content: { originalText: 'A genuinely new post from the backup file' } });

    const report = await importBackup(validateBackup(backup), db);
    expect(report.added).toBe(1);
    expect(report.skippedDuplicates).toBe(1);
    expect(report.collectionsCreated).toBe(0);
    expect(report.collectionsMatched).toBeGreaterThan(0);
    expect((await posts.get(post.id))?.organization.notes).toBe('my local note');
    expect(await db.posts.count()).toBe(2);
  });

  it('refuses to import an invalid validation result', async () => {
    const db = await freshDb();
    await expect(importBackup(parseBackupText('nope'), db)).rejects.toThrow();
  });
});
