import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import type { MiddlewareHandler } from '../http/apiRoute';
import type { AuthVariables } from '../http/authValidator';

test('garden diary scopes reads and preserves position, upcoming, and historical target behavior', async (t) => {
    let accountId: string | undefined;
    const authorize: MiddlewareHandler<{ Variables: AuthVariables }> = async (
        context,
        next,
    ) => {
        if (!accountId) return context.text('Unauthorized', 401);
        context.set('authContext', {
            accountId,
            userId: 'diary-user',
            user: {
                id: 'diary-user',
                accountIds: [accountId],
                isTemporary: false,
                role: 'user',
            },
        });
        await next();
    };
    t.mock.module(new URL('../http/authValidator.ts', import.meta.url), {
        exports: { authValidator: () => authorize },
    });

    const getTargets = t.mock.fn(
        async (
            input: Parameters<typeof storage.getOwnedGardenOperationTargets>[0],
        ) =>
            input.accountId === 'owner' && input.gardenId === 21
                ? {
                      id: 21,
                      raisedBeds: [
                          {
                              id: 31,
                              name: 'Sjetva',
                              status: 'active',
                              blockId: 'placed-block',
                              fields: [{ id: 41, positionIndex: 4 }],
                          },
                          {
                              id: 32,
                              name: 'Unplaced',
                              status: 'active',
                              blockId: null,
                              fields: [],
                          },
                          {
                              id: 33,
                              name: 'Abandoned',
                              status: 'abandoned',
                              blockId: 'old-block',
                              fields: [],
                          },
                      ],
                  }
                : undefined,
    );
    const getPage = t.mock.fn(
        async (input: Parameters<typeof storage.getOperationsPage>[0]) => ({
            items: [
                {
                    id: 51,
                    entityId: 61,
                    raisedBedId: 31,
                    raisedBedFieldId: input.upcoming ? 41 : 49,
                    status: input.upcoming ? 'planned' : 'completed',
                    blockNote: 'Owner only',
                    imageUrls: ['verified.webp'],
                    completionNotes: 'Verified notes',
                    createdAt: new Date('2026-03-20T12:00:00Z'),
                },
            ],
            nextCursor: { id: 51, sortAt: '2026-03-30T12:00:00.123456Z' },
            total: 8,
        }),
    );
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getGarden: async () =>
                assert.fail('Full garden hydration was accessed'),
            getOwnedGardenOperationTargets: getTargets,
            getOperationsPage: getPage,
        },
    });

    const { GET } = await import(
        '../../app/api/gardens/[gardenId]/operations/route'
    );
    const request = (query = '') =>
        GET(
            new Request(
                `https://api.gredice.test/api/gardens/21/operations${query}`,
            ),
            {
                params: Promise.resolve({ gardenId: '21' }),
            },
        );

    assert.equal((await request()).status, 401);
    assert.equal(getTargets.mock.callCount(), 0);

    accountId = 'other';
    const foreign = await request();
    assert.equal(foreign.status, 404);
    assert.deepEqual(await foreign.json(), { error: 'Garden not found' });
    assert.deepEqual(getTargets.mock.calls[0]?.arguments, [
        { accountId: 'other', gardenId: 21 },
    ]);

    accountId = 'owner';
    const missingBed = await request('?raisedBedId=99');
    assert.equal(missingBed.status, 404);
    assert.deepEqual(await missingBed.json(), {
        error: 'Raised bed not found',
    });
    const missingPosition = await request('?raisedBedId=31&positionIndex=7');
    assert.equal(missingPosition.status, 200);
    assert.deepEqual(await missingPosition.json(), {
        items: [],
        nextCursor: null,
        total: 0,
    });
    assert.equal(getPage.mock.callCount(), 0);

    const upcomingQuery =
        '?raisedBedId=31&positionIndex=4&upcomingFrom=2026-03-30&limit=2&plantingId=4';
    const upcoming = await request(upcomingQuery);
    assert.equal(upcoming.status, 200);
    assert.deepEqual(getPage.mock.calls[0]?.arguments, [
        {
            accountId: 'owner',
            gardenId: 21,
            raisedBedId: 31,
            raisedBedFieldIds: [41],
            plantingId: 4,
            cursor: undefined,
            limit: 2,
            includeCompleted: undefined,
            upcoming: {
                from: new Date('2026-03-29T22:00:00Z'),
                raisedBedIds: [31],
            },
        },
    ]);
    const upcomingPage = await upcoming.json();
    assert.equal(upcomingPage.items[0]?.targetLabel, 'Polje 5 • Sjetva');
    assert.match(upcomingPage.nextCursor, /^[\w-]+$/);
    assert.equal(upcomingPage.total, 8);
    const continued = await request(
        `${upcomingQuery}&cursor=${upcomingPage.nextCursor}`,
    );
    assert.equal(continued.status, 200);
    assert.deepEqual(getPage.mock.calls[1]?.arguments[0].cursor, {
        id: 51,
        sortAt: '2026-03-30T12:00:00.123456Z',
    });
    const wrongFilter = await request(
        `?raisedBedId=31&cursor=${upcomingPage.nextCursor}`,
    );
    assert.equal(wrongFilter.status, 400);
    assert.equal((await request('?cursor=5')).status, 400);
    assert.equal(getPage.mock.callCount(), 2);

    const historical = await request(
        '?raisedBedId=31&raisedBedFieldId=49&positionIndex=7&includeCompleted=true',
    );
    assert.equal(historical.status, 200);
    assert.deepEqual(
        getPage.mock.calls[2]?.arguments[0].raisedBedFieldIds,
        [49],
    );
    assert.equal(getPage.mock.calls[2]?.arguments[0].includeCompleted, true);
    const [item] = (await historical.json()).items;
    assert.equal(item.targetLabel, 'Gredica: Sjetva');
    assert.equal(item.blockNote, 'Owner only');
    assert.deepEqual(item.imageUrls, ['verified.webp']);
    assert.equal(item.completionNotes, 'Verified notes');
});
