import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
    accountAchievements,
    accountUsers,
    createAccount,
    createFarm,
    events,
    gardenLikes,
    gardenPreviews,
    gardens,
    raisedBedFields,
    raisedBeds,
    storage,
    users,
} from '@gredice/storage';
import { sql } from 'drizzle-orm';
import { fieldHistory } from '../garden-raised-bed-reads/fixtures.mts';

const start = Date.UTC(2025, 2, 1);
export const privateName = 'hidden-member@example.test';
export const temporaryName = 'hidden-temporary-fixture-name';

export async function seedDirectory() {
    const accounts = await Promise.all(
        Array.from({ length: 18 }, () => createAccount()),
    );
    const farmId = await createFarm({
        name: 'Directory test farm',
        latitude: 45.9,
        longitude: 16.8,
    });
    const db = storage();
    const gardensSeeded = await db
        .insert(gardens)
        .values(
            Array.from({ length: 218 }, (_, index) => {
                const accountId = accounts[index % accounts.length];
                assert(accountId);
                return {
                    name: `Fixture garden ${index}`,
                    accountId,
                    farmId,
                    isPublic: index !== 216,
                    isDeleted: index === 217,
                    isSandbox: index % 29 === 0,
                    updatedAt: new Date(start + index * 1000),
                };
            }),
        )
        .returning({
            id: gardens.id,
            accountId: gardens.accountId,
            name: gardens.name,
        });

    const first = gardensSeeded[0];
    const second = gardensSeeded[1];
    assert(first && second);
    const publicMemberId = randomUUID();
    const temporaryMemberId = randomUUID();
    await db.insert(users).values([
        {
            id: publicMemberId,
            role: 'user',
            userName: privateName,
            displayName: privateName,
        },
        {
            id: temporaryMemberId,
            role: 'user',
            userName: 'temporary-fixture-user',
            displayName: temporaryName,
            isTemporary: true,
        },
    ]);
    await db.insert(accountUsers).values([
        {
            userId: publicMemberId,
            accountId: second.accountId,
            createdAt: new Date(start - 1000),
        },
        {
            userId: temporaryMemberId,
            accountId: first.accountId,
            createdAt: new Date(start),
        },
        {
            userId: publicMemberId,
            accountId: first.accountId,
            createdAt: new Date(start + 1000),
        },
        {
            userId: publicMemberId,
            accountId: first.accountId,
            createdAt: new Date(start + 2000),
        },
    ]);
    await db.insert(accountAchievements).values([
        {
            accountId: second.accountId,
            achievementKey: 'planting_1',
            status: 'approved',
        },
        {
            accountId: second.accountId,
            achievementKey: 'unreleased_test_achievement',
            status: 'approved',
        },
        {
            accountId: second.accountId,
            achievementKey: 'harvest_1',
            status: 'pending',
        },
    ]);
    await db
        .insert(gardenLikes)
        .values({ gardenId: first.id, userId: publicMemberId });
    await db.insert(gardenPreviews).values(
        (['day', 'night'] as const).map((phase) => ({
            gardenId: first.id,
            phase,
            captureRequestId: `directory-${phase}`,
            imageUrl: `https://example.test/preview-${phase}.webp`,
            pathname: `test/preview-${phase}.webp`,
            contentType: 'image/webp',
            byteSize: 1024,
            width: 1200,
            height: 630,
            sourceRevision: 'hidden-preview-revision',
            rendererVersion: 'test',
            captureRequestedAt: new Date(start),
            capturedAt: new Date(start + 1000),
        })),
    );
    return gardensSeeded;
}

export async function seedFieldHistory(
    gardenRows: Awaited<ReturnType<typeof seedDirectory>>,
    fieldsPerBed: number,
    cycles: number,
) {
    const db = storage();
    const beds = await db
        .insert(raisedBeds)
        .values(
            gardenRows.map(({ id, accountId }) => ({
                accountId,
                gardenId: id,
                name: 'Benchmark raised-bed',
                isDeleted: id % 19 === 0,
            })),
        )
        .returning({ id: raisedBeds.id, isDeleted: raisedBeds.isDeleted });
    const fields = await db
        .insert(raisedBedFields)
        .values(
            beds.flatMap(({ id }) =>
                Array.from({ length: fieldsPerBed }, (_, positionIndex) => ({
                    raisedBedId: id,
                    positionIndex,
                    isDeleted: positionIndex % 17 === 16,
                })),
            ),
        )
        .returning();
    const history = fields.flatMap((field, index) =>
        fieldHistory(
            `${field.raisedBedId}|${field.positionIndex}`,
            index,
            cycles,
            index % 13 === 2,
        ),
    );
    for (let offset = 0; offset < history.length; offset += 1000) {
        await db.insert(events).values(history.slice(offset, offset + 1000));
    }
    await db.execute(
        sql`ANALYZE gardens, raised_beds, raised_bed_fields, events, account_users, account_achievements, garden_likes, garden_previews`,
    );
    return { fields: fields.length, events: history.length };
}
