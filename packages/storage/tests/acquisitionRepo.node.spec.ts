import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    gardenDestination,
    gardenTouch,
    initialAcquisition,
    parseAcquisition,
} from '@gredice/js/acquisition';
import {
    accounts,
    accountUsers,
    events,
    knownEventTypes,
    recordAcquisitionOnce,
    shoppingCartItems,
    shoppingCarts,
    users,
    weeklyAcquisitionQuery,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('verification, checkout replay and repeat orders yield one conversion for a guest who registered', async () => {
    const db = createTestDb();
    const userId = randomUUID(),
        accountId = randomUUID();
    await db.insert(users).values({
        id: userId,
        userName: userId,
        role: 'user',
        isTemporary: true,
    });
    await db.insert(accounts).values({ id: accountId });
    await db.insert(accountUsers).values({ accountId, userId });
    const entry = initialAcquisition(
        new URL('https://www.gredice.com/biljke/rajcica?private'),
        'https://www.google.hr/',
    );
    const destination = gardenDestination(
        'https://vrt.gredice.com/?sijanje=4',
        'https://vrt.gredice.com',
        entry,
    );
    assert.ok(destination);
    await recordAcquisitionOnce(
        userId,
        'entry',
        parseAcquisition(gardenTouch(new URL(destination).hash)),
    );
    await recordAcquisitionOnce(
        userId,
        'entry',
        parseAcquisition('pricing.direct'),
    );
    const report = async (start = new Date(Date.now() - 60000)) =>
        (
            await db.execute(
                weeklyAcquisitionQuery(start, new Date(Date.now() + 60000)),
            )
        ).rows.filter(
            (r) => r.page_group === 'plants' && r.channel === 'organic',
        );
    assert.equal((await report()).length, 0);
    await db
        .update(users)
        .set({ isTemporary: false })
        .where(eq(users.id, userId));
    await Promise.all([
        recordAcquisitionOnce(userId, 'registered'),
        recordAcquisitionOnce(userId, 'registered'),
    ]);
    const fields = knownEventTypes.raisedBedFields;
    const selected = knownEventTypes.raisedBedPlantings;
    async function planting(
        kind: string,
        price: number,
        status: string,
        aggregateId: string,
        modern = false,
        createdAt?: Date,
    ) {
        const [cart] = await db
            .insert(shoppingCarts)
            .values({ accountId, status })
            .returning();
        const [item] = await db
            .insert(shoppingCartItems)
            .values({
                cartId: cart.id,
                entityId: '7',
                entityTypeName: kind,
                amount: 1,
                status,
            })
            .returning();
        const data = {
            plantSortId: 7,
            purchase: {
                cartItemId: item.id,
                currency: 'eur',
                euroAmountCents: price,
            },
        };
        const event = {
            type: modern ? selected.lifecycleStarted : fields.plantPlace,
            version: 1,
            aggregateId,
            data,
            createdAt,
        };
        await db.insert(events).values(event);
        return event;
    }
    await planting('sunflowerPackage', 999, 'paid', randomUUID());
    await planting('plantSort', 0, 'paid', randomUUID());
    await planting('plantSort', 150, 'new', randomUUID());
    assert.equal((await report())[0].first_paid, 0);
    const first = await planting('plantSort', 150, 'paid', randomUUID(), true);
    const update = {
        type: selected.taskVerified,
        version: 1,
        aggregateId: first.aggregateId,
        data: { status: 'sowed' },
    };
    await db.insert(events).values([update, update, first]);
    const cutoff = new Date(Date.now() + 10000);
    await planting('plantSort', 200, 'paid', randomUUID(), false, cutoff);
    const rows = await report();
    assert.equal(rows.length, 1);
    assert.deepEqual(
        [
            rows[0].registrations,
            rows[0].first_paid,
            rows[0].fulfilled,
            rows[0].converted_28d,
        ],
        [1, 1, 1, 1],
    );
    assert.equal((await report(cutoff)).length, 0);
    const [tracked] = await db
        .select()
        .from(events)
        .where(eq(events.type, knownEventTypes.acquisition.entry));
    assert.match(tracked.aggregateId, /^[0-9a-f]{64}$/);
    assert.deepEqual(tracked.data, {
        content_id: 'tomato',
        page_group: 'plants',
        channel: 'organic',
    });
    assert.doesNotMatch(JSON.stringify(tracked), new RegExp(userId));
});

test('a later sowing on a reused legacy field never fulfills the original paid planting', async () => {
    const db = createTestDb();
    const accountId = randomUUID();
    await db.insert(accounts).values({ id: accountId });
    const [cart] = await db
        .insert(shoppingCarts)
        .values({ accountId, status: 'paid' })
        .returning();
    const [item] = await db
        .insert(shoppingCartItems)
        .values({
            cartId: cart.id,
            entityId: '7',
            entityTypeName: 'plantSort',
            amount: 1,
            status: 'paid',
        })
        .returning();
    const fields = knownEventTypes.raisedBedFields;
    const event = {
        version: 1,
        aggregateId: randomUUID(),
        createdAt: new Date('2041-03-31T22:30:00Z'),
    };
    await db.insert(events).values([
        {
            ...event,
            type: fields.plantPlace,
            data: {
                plantSortId: 7,
                purchase: {
                    cartItemId: item.id,
                    currency: 'eur',
                    euroAmountCents: 150,
                },
            },
        },
        {
            ...event,
            type: fields.plantPlace,
            data: { status: 'sowed', plantSortId: 9 },
        },
        { ...event, type: fields.plantUpdate, data: { status: 'sowed' } },
    ]);
    const result = await db.execute(
        weeklyAcquisitionQuery(
            new Date('2041-03-31T22:00:00Z'),
            new Date('2041-04-07T22:00:00Z'),
        ),
    );
    assert.deepEqual(result.rows, [
        {
            week: '2041-04-01',
            channel: 'unknown',
            page_group: 'unknown',
            registrations: 0,
            converted_28d: 0,
            first_paid: 1,
            fulfilled: 0,
        },
    ]);
});
