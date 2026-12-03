import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getPublicGardenRaisedBeds,
    getRaisedBeds,
    knownEventTypes,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { events, gardens, raisedBedFields, raisedBeds } from '../src/schema';
import {
    createTestAccount,
    createTestGarden,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

test('public raised-bed read matches legacy field replay and excludes hidden gardens', async () => {
    const db = createTestDb();
    const accountId = await createTestAccount();
    const farmId = await ensureFarmId();
    const gardenId = await createTestGarden({ accountId, farmId });
    const date = new Date('2026-03-04T11:12:13.230Z');
    const [bed] = await db
        .insert(raisedBeds)
        .values({ name: 'Public bed', accountId, gardenId, updatedAt: date })
        .returning();
    await db.insert(raisedBedFields).values([
        { raisedBedId: bed.id, positionIndex: 2, updatedAt: date },
        { raisedBedId: bed.id, positionIndex: 1, updatedAt: date },
        {
            raisedBedId: bed.id,
            positionIndex: 0,
            updatedAt: date,
            isDeleted: true,
        },
    ]);
    const fieldTypes = knownEventTypes.raisedBedFields;
    const changeAt = new Date('2026-04-04T11:12:13.231Z');
    const place = (type: string, data: object, createdAt = date) => ({
        aggregateId: `${bed.id}|2`,
        type,
        data,
        version: 1,
        createdAt,
    });
    const weed = (data: object) => ({
        aggregateId: String(bed.id),
        type: knownEventTypes.raisedBeds.weedStateSet,
        data,
        version: 1,
        createdAt: changeAt,
    });
    await db
        .insert(events)
        .values([
            place(fieldTypes.plantPlace, { plantSortId: 112 }),
            place(fieldTypes.plantUpdate, { status: 'removed' }, changeAt),
            place(fieldTypes.plantPlace, { plantSortId: '203' }, changeAt),
            place(
                fieldTypes.plantUpdate,
                { status: 'sowed', assignedUserIds: ['worker'] },
                changeAt,
            ),
            weed({ level: 'light', observedAt: 'bad-date', notes: 'test' }),
            weed({ level: 'invalid' }),
        ]);

    const [canonical] = await getRaisedBeds(gardenId);
    const [projected] = await getPublicGardenRaisedBeds(gardenId);
    assert.ok(canonical);
    assert.ok(projected);
    assert.deepEqual(
        projected.fields.map((field) => field.positionIndex),
        [2, 1],
    );
    assert.deepEqual(
        projected.fields[0]?.plantCycles.map(({ active, plantSortId }) => ({
            active,
            plantSortId,
        })),
        [
            { active: false, plantSortId: 112 },
            { active: true, plantSortId: 203 },
        ],
    );
    assert.equal(projected.weedState?.level, 'light');
    assert.deepEqual(projected.weedState?.observedAt, changeAt);
    assert.deepEqual(projected, {
        id: canonical.id,
        name: canonical.name,
        physicalId: canonical.physicalId,
        blockId: canonical.blockId,
        status: canonical.status,
        orientation: canonical.orientation,
        createdAt: canonical.createdAt,
        updatedAt: canonical.updatedAt,
        weedState: canonical.weedState,
        fields: canonical.fields,
    });

    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, gardenId));
    assert.deepEqual(await getPublicGardenRaisedBeds(gardenId), []);
});
