import { asc } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { units } from '../../db/schema/index.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { loadCurriculum } from './loader.js';
import { syncCurriculum } from './sync.js';

const testDb = useTestDb();

const unitA = unitFixture();
const unitB = unitFixture({ id: 'past', order: 2, title: 'The past' });

async function rows() {
  const all = await testDb.client.db.select().from(units).orderBy(asc(units.order));
  return all.map(({ updatedAt: _u, createdAt: _c, ...rest }) => rest);
}

describe('syncCurriculum', () => {
  it('syncs the repository curriculum', async () => {
    const result = await syncCurriculum(testDb.client.db, await loadCurriculum());
    expect(result).toEqual({ units: 20, softDeletedUnits: 0 });
  });

  it('is idempotent and updates changed units', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA, unitB]);
    const first = await rows();
    await syncCurriculum(db, [unitA, unitB]);
    expect(await rows()).toEqual(first);

    await syncCurriculum(db, [unitA, { ...unitB, title: 'Yesterday' }]);
    expect((await rows())[1]?.title).toBe('Yesterday');
  });

  it('soft-deletes units missing from the files and restores them', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA, unitB]);
    expect(await syncCurriculum(db, [unitA])).toEqual({ units: 1, softDeletedUnits: 1 });
    expect((await rows())[1]?.deletedAt).not.toBeNull();
    await syncCurriculum(db, [unitA, unitB]);
    expect((await rows())[1]?.deletedAt).toBeNull();
  });
});
