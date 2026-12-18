import assert from 'node:assert/strict';
import test from 'node:test';

test('a scene hit still checks the current public card and never replays private or revoked data', async (t) => {
    let visible = false;
    let publishedAtFill = true;
    const card = {
        id: 72,
        name: 'Vrt',
        members: [{ displayName: 'Ana' }],
        owner: { displayName: 'Ana' },
        likeCount: 1,
        previewImage: { url: 'day.webp' },
    };
    const getCard = t.mock.fn(async () => (visible ? card : null));
    const getSource = t.mock.fn(async () =>
        publishedAtFill
            ? {
                  id: 72,
                  accountId: 'private',
                  isPublic: true,
                  farmId: 1,
                  farm: { latitude: 45, longitude: 16 },
                  stacks: [{ positionX: 0, positionY: 1, blocks: ['plant'] }],
              }
            : undefined,
    );
    const getBeds = t.mock.fn(async () => [
        {
            id: 1,
            status: 'new',
            weedState: { level: 'light', notes: 'private' },
            fields: [
                {
                    active: true,
                    assignedUserIds: ['private'],
                    blockedBy: 'private',
                    blockNote: 'private',
                    blockImageUrls: ['private'],
                    weedState: { level: 'heavy', notes: 'private' },
                    plantCycles: [
                        {
                            assignedBy: 'private',
                            purchase: { cartItemId: 123, euroAmountCents: 500 },
                            cancellationReason: 'private',
                            blockedBy: 'private',
                            blockNote: 'private',
                            blockImageUrls: ['private'],
                        },
                    ],
                },
            ],
        },
    ]);
    const getBlocks = t.mock.fn(async () => [
        { id: 'plant', name: 'Raised_Bed', paidSunflowers: 999 },
    ]);
    const operations = t.mock.fn(async () => []);
    const tasks = t.mock.fn(async () => [{ id: 9, status: 'planned' }]);
    const cache = new Map<string, unknown>();
    let dependencies: string[] = [];
    const readCached = t.mock.fn(
        async (key: string, read: () => Promise<unknown>, tables: string[]) => {
            dependencies = tables;
            if (cache.has(key)) return cache.get(key);
            const result = await read();
            if (result) cache.set(key, result);
            return result;
        },
    );
    t.mock.module('@gredice/storage', {
        exports: {
            getPublicGardenCard: getCard,
            getPublicGardenSceneSource: getSource,
            getPublicGardenRaisedBeds: getBeds,
            getGardenBlocks: getBlocks,
            getCompactRaisedBedOperationSummariesForGarden: operations,
            getAppliedRaisedBedOperationSummariesForGarden: operations,
            publicReadCached: readCached,
            getAllEvents: async () => [],
            knownEventTypes: {},
            getGarden: undefined,
            updateRaisedBed: undefined,
        },
    });
    const { publicGardenSceneRoute } = await import('./publicGardenSceneRoute');
    const app = publicGardenSceneRoute(tasks);
    const request = () => app.request('/72/public');
    for (const id of ['0', '-1', '1x', '2147483648']) {
        assert.equal((await app.request(`/${id}/public`)).status, 400);
    }
    assert.equal(getCard.mock.callCount(), 0);
    const missing = await request();
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('cache-control'), 'no-store');
    assert.equal(readCached.mock.callCount(), 0);
    assert.equal(getSource.mock.callCount(), 0);

    visible = true;
    publishedAtFill = false;
    assert.equal((await request()).status, 404);
    for (const fn of [getBeds, getBlocks, operations, tasks])
        assert.equal(fn.mock.callCount(), 0);
    publishedAtFill = true;
    const cold = await request();
    assert.equal(cold.status, 200);
    assert.match(
        cold.headers.get('server-timing') ?? '',
        /public-cache;desc="origin"/,
    );
    const details = await cold.json();
    assert.equal(details.stacks[0][1][0].name, 'Raised_Bed');
    assert.equal(details.raisedBeds[0].weedState.level, 'light');
    assert.equal(details.raisedBeds[0].fields[0].weedState.level, 'heavy');
    assert.deepEqual(details.queuedTasks, [{ id: 9, status: 'planned' }]);
    assert.doesNotMatch(
        JSON.stringify(details),
        /private|assignedBy|assignedUser|paidSunflowers|accountId|purchase|cartItemId|"owner"/,
    );
    assert.doesNotMatch(
        JSON.stringify([...cache.values()]),
        /members|previewImage|likeCount|private/,
    );
    for (const table of [
        'gardens',
        'farms',
        'garden_stacks',
        'garden_blocks',
        'raised_beds',
        'raised_bed_fields',
        'events:garden',
        'operations',
    ]) {
        assert.ok(dependencies.includes(table), table);
    }
    for (const table of [
        'garden_previews',
        'garden_likes',
        'users',
        'raised_bed_sensors',
        'community_edit_requests',
    ]) {
        assert.ok(!dependencies.includes(table), table);
    }

    card.members = [];
    card.previewImage = { url: 'new.webp' };
    card.likeCount = 3;
    const warm = await request();
    assert.equal(warm.headers.get('cache-control'), 'no-store');
    assert.match(
        warm.headers.get('server-timing') ?? '',
        /public-cache;desc="hit"/,
    );
    assert.deepEqual(await warm.json(), {
        ...details,
        members: [],
        previewImage: card.previewImage,
        likeCount: 3,
    });
    visible = false;
    assert.equal((await request()).status, 404);
    for (const fn of [getBeds, getBlocks, operations, tasks])
        assert.equal(fn.mock.callCount(), 1);
});
