import { describe, expect, it } from 'vitest';
import { CollectionError, CollectionRepository } from '../src/database/collection-repository';
import { PostRepository } from '../src/database/post-repository';
import { SaveService } from '../src/services/save-service';
import { LONG_TEXT, freshDb } from './helpers';

describe('CollectionRepository', () => {
  it('creates, lists sorted, renames and rejects duplicates case-insensitively', async () => {
    const db = await freshDb();
    const repo = new CollectionRepository(db);
    const c = await repo.create('  Thesis   reading ');
    expect(c.name).toBe('Thesis reading');
    await expect(repo.create('thesis READING')).rejects.toBeInstanceOf(CollectionError);
    await expect(repo.create('   ')).rejects.toThrow('cannot be empty');
    await expect(repo.create('x'.repeat(61))).rejects.toThrow();

    const all = await repo.getAll();
    expect(all.map((x) => x.name)).toEqual([...all.map((x) => x.name)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));

    const renamed = await repo.rename(c.id, 'Master thesis');
    expect(renamed.name).toBe('Master thesis');
    await expect(repo.rename(c.id, 'research')).rejects.toThrow('already exists'); // seeded "Research"
    await expect(repo.rename(c.id, 'MASTER THESIS')).resolves.toMatchObject({ name: 'MASTER THESIS' }); // own name, new case ok
  });

  it('deleting a collection keeps its posts, unassigned', async () => {
    const db = await freshDb();
    const repo = new CollectionRepository(db);
    const posts = new PostRepository(db);
    const c = await repo.create('Temporary');
    const { post } = await new SaveService(db).save({ text: LONG_TEXT, externalId: 'urn:li:activity:7266000000000000000' });
    await posts.setCollection(post.id, c.id);
    expect(await repo.delete(c.id)).toBe(1);
    expect((await posts.get(post.id))?.organization.collectionId).toBeNull();
    expect((await repo.getAll()).some((x) => x.id === c.id)).toBe(false);
  });
});
