import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accounts,
    assignUserToFarm,
    createEvent,
    createFarm,
    createRaisedBedPlanting,
    entities,
    farms,
    gardens,
    getFarmLayout,
    knownEvents,
    raisedBedFields,
    raisedBeds,
    saveFarmLayout,
    upsertEntityType,
    users,
} from '@gredice/storage';
import {
    farmBounds,
    farmCellKey,
    farmLayoutSchema,
    farmPieceCells,
    isFarmPlacementValid,
    resolveFarmLayout,
} from '@gredice/storage/farmLayout';
import { eq } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('physical slots go left then up, fill missing rows, and preserve nonnumeric labels', () => {
    const scene = resolveFarmLayout(
        [' 01 ', '1', '8', 'A3', ''].map((physicalId) => ({
            physicalId,
            status: 'active',
        })),
    );
    assert.ok(scene);
    assert.deepEqual(scene.activeIds, ['1', '8', 'A3']);
    assert.deepEqual(
        scene.layout.beds.map(({ physicalId, x, y }) => [physicalId, x, y]),
        [
            ['1', 2, 0],
            ['2', 0, 0],
            ['3', -2, 0],
            ['4', 2, -3],
            ['5', 0, -3],
            ['6', -2, -3],
            ['7', 2, -6],
            ['8', 0, -6],
            ['A3', -2, -6],
        ],
    );
    assert.ok(isFarmPlacementValid(scene.layout, scene.layout));
    assert.deepEqual(resolveFarmLayout([])?.layout.beds, []);
    assert.equal(
        resolveFarmLayout([{ physicalId: '900000000', status: 'active' }]),
        null,
    );
});

test('default dirt, coconut cover and fences follow all 24 positions, including gaps', () => {
    const records = [{ physicalId: '24', status: 'active' }];
    const scene = resolveFarmLayout(records);
    assert.ok(scene);
    const { layout } = scene;
    const tiles = new Map(layout.terrain?.map((t) => [farmCellKey(t), t]));
    const cells = layout.beds.flatMap(farmPieceCells).map(farmCellKey);
    assert.equal(tiles.size, 7 * 25);
    for (let y = -22; y <= 2; y++) {
        for (let x = -3; x <= 3; x++) {
            const key = farmCellKey({ x, y });
            const tile = tiles.get(key);
            assert.ok(tile);
            if (cells.includes(key))
                assert.deepEqual(tile, { x, y, name: 'Block_Ground' });
            else {
                assert.equal(tile.name, 'MulchCoconut');
                assert.deepEqual(tile.under, [{ name: 'Block_Ground' }]);
            }
        }
    }
    const fences = new Set(
        layout.surroundings.filter((p) => p.name === 'Fence').map(farmCellKey),
    );
    const { minY } = farmBounds(layout);
    for (let x = -5; x <= 5; x++)
        assert.ok(fences.delete(farmCellKey({ x, y: 4 })));
    for (let y = minY; y < 4; y++)
        assert.ok(fences.delete(farmCellKey({ x: -5, y })));
    assert.equal(fences.size, 0);
    assert.ok(isFarmPlacementValid(layout, layout));
    assert.deepEqual(
        resolveFarmLayout(records, farmLayoutSchema.parse(layout))?.layout,
        layout,
    );
});

test('growing the plot extends the fence and preserves removed items and painted terrain', () => {
    const initial = resolveFarmLayout([{ physicalId: '5', status: 'active' }]);
    assert.ok(initial?.layout.terrain);
    const { layout } = initial;
    layout.surroundings = layout.surroundings.filter(
        (p) => p.x !== 0 || p.y !== 4,
    );
    // A manually placed fence by the well should stay put without growing.
    const { maxX, minY, maxY } = farmBounds(layout);
    layout.surroundings.push({ name: 'Fence', x: maxX, y: minY, rotation: 0 });
    layout.terrain = layout.terrain?.filter((t) => t.x !== 1 || t.y !== 0);
    layout.terrain?.push({ x: -2, y: -4, name: 'Block_Gravel' });
    const scene = resolveFarmLayout(
        [{ physicalId: '9', status: 'active' }],
        layout,
    );
    assert.ok(scene?.layout.terrain);
    const next = scene.layout;
    assert.ok(isFarmPlacementValid(next, next));
    assert.ok(!next.surroundings.some((p) => p.x === 0 && p.y === 4));
    assert.deepEqual(
        next.surroundings
            .filter((p) => p.name === 'Fence' && p.x === maxX && p.y < maxY)
            .map((p) => p.y),
        [minY],
    );
    assert.ok(
        next.surroundings.some(
            (p) => p.x === -5 && p.y === -8 && p.name === 'Fence',
        ),
    );
    assert.ok(!next.terrain?.some((t) => t.x === 1 && t.y === 0));
    assert.equal(
        next.terrain?.find((t) => t.x === -2 && t.y === -4)?.name,
        'Block_Gravel',
    );
    assert.equal(
        next.terrain?.find((t) => t.x === -2 && t.y === -6)?.name,
        'Block_Ground',
    );
});

test('the maximum physical number still yields a valid and saveable layout', () => {
    const scene = resolveFarmLayout([{ physicalId: '1000', status: 'active' }]);
    assert.ok(scene);
    assert.ok(farmLayoutSchema.safeParse(scene.layout).success);
    assert.ok(isFarmPlacementValid(scene.layout, scene.layout));
});

test('new physical beds avoid existing water even under the second tile', () => {
    const scene = resolveFarmLayout([]);
    assert.ok(scene);
    scene.layout.terrain = [{ name: 'Block_Water', x: 2, y: 1 }];
    const next = resolveFarmLayout(
        [{ physicalId: '2', status: 'active' }],
        scene.layout,
    );
    assert.ok(next);
    assert.ok(
        next.layout.terrain?.some(
            (t) => t.name === 'Block_Water' && t.x === 2 && t.y === 1,
        ),
    );
    assert.deepEqual(next.layout.beds.map((bed) => bed.physicalId).sort(), [
        '1',
        '2',
    ]);
    assert.ok(isFarmPlacementValid(next.layout, next.layout));
});

test('a full plot grows when a new physical identifier arrives', () => {
    const scene = resolveFarmLayout([]);
    assert.ok(scene);
    const { layout } = scene;
    layout.surroundings = [];
    for (let x = -5; x <= 5; x++) {
        for (let y = -5; y <= 4; y++)
            layout.surroundings.push({
                name: 'StoneWalkway',
                x,
                y,
                rotation: 0,
            });
    }
    const expanded = resolveFarmLayout(
        [{ physicalId: '2', status: 'new' }],
        layout,
    );
    assert.ok(expanded);
    assert.equal(expanded.layout.beds.length, 2);
    assert.deepEqual(expanded.activeIds, []);
    assert.ok(isFarmPlacementValid(expanded.layout, expanded.layout));
    assert.deepEqual(expanded.layout.surroundings, layout.surroundings);
});

test('only assigned farmers and admins share a farm layout, independently of garden and economy data', async () => {
    const db = createTestDb();
    const [farmer, admin, other, customer] = await db
        .insert(users)
        .values(
            ['farmer', 'admin', 'farmer', 'user'].map((role) => ({
                id: randomUUID(),
                userName: randomUUID(),
                role,
            })),
        )
        .returning();
    const farmId = await createFarm({
        name: 'Layout',
        latitude: 0,
        longitude: 0,
    });
    const second = await createFarm({
        name: 'Other',
        latitude: 0,
        longitude: 0,
    });
    await assignUserToFarm(farmId, farmer.id);
    await assignUserToFarm(farmId, customer.id);
    await assignUserToFarm(second, other.id);
    const accountId = randomUUID();
    await db.insert(accounts).values({ id: accountId });
    const [garden, sandbox, deleted, elsewhere] = await db
        .insert(gardens)
        .values([
            { farmId, name: 'Garden', accountId },
            { farmId, name: 'Sandbox', accountId, isSandbox: true },
            { farmId, name: 'Deleted', accountId, isDeleted: true },
            { farmId: second, name: 'Other', accountId },
        ])
        .returning();
    function bed(physicalId: string, gardenId = garden.id) {
        return {
            name: 'Test',
            physicalId,
            gardenId,
            status: 'active',
            accountId,
        };
    }
    await db
        .insert(raisedBeds)
        .values([
            bed('1'),
            bed('1'),
            bed('3'),
            { ...bed('4'), status: 'abandoned' },
            { ...bed('5'), isDeleted: true },
            bed('6', sandbox.id),
            bed('7', deleted.id),
            bed('8', elsewhere.id),
        ]);
    const initial = await getFarmLayout(farmer.id, farmId);
    assert.ok(initial?.scene);
    assert.equal(initial.available.length, 1);
    assert.deepEqual(initial.scene.activeIds.sort(), ['1', '3']);
    const { layout } = initial.scene;
    assert.equal(layout.beds.length, 4);
    for (const user of [other, customer]) {
        assert.equal(await getFarmLayout(user.id, farmId), null);
        assert.equal(
            await saveFarmLayout(user.id, farmId, layout),
            'forbidden',
        );
    }
    assert.equal(
        await saveFarmLayout(farmer.id, farmId, { ...layout, beds: [] }),
        'conflict',
    );
    assert.equal(
        await saveFarmLayout(farmer.id, farmId, {
            ...layout,
            surroundings: [{ x: 0, y: 0, name: 'other', rotation: 0 }],
        }),
        'invalid',
    );
    assert.equal(
        await saveFarmLayout(farmer.id, farmId, {
            ...layout,
            surroundings: [{ x: 0, y: 1, name: 'Tree', rotation: 0 }],
        }),
        'invalid',
    );
    assert.equal(
        await saveFarmLayout(farmer.id, farmId, {
            ...layout,
            surroundings: [{ x: 0, y: -100000, name: 'Tree', rotation: 0 }],
        }),
        'invalid',
    );
    const tile = { x: 0, y: -2, name: 'Block_Gravel' };
    for (const terrain of [
        [tile, tile],
        [{ ...tile, y: -100000 }],
        [{ ...tile, name: 'Tree' }],
        [{ ...tile, y: 1, name: 'Block_Water' }],
        [{ ...tile, id: 'ground-0,1' }],
        [{ ...tile, id: 'bed-1', under: [{ name: 'Block_Grass' }] }],
        [{ ...tile, id: 'slab', y: 1, under: [{ name: 'Block_Grass' }] }],
    ]) {
        assert.equal(
            await saveFarmLayout(farmer.id, farmId, { ...layout, terrain }),
            'invalid',
        );
    }
    layout.terrain = [
        {
            x: 0,
            y: -2,
            name: 'Block_Gravel',
            id: 'slab',
            under: [{ name: 'Block_Grass' }],
        },
    ];
    layout.beds[1] = { physicalId: '2', x: -2, y: -3, rotation: 1 };
    layout.backgroundPalette = 'mint';
    layout.surroundings = [
        { x: 0, y: -2, rotation: 1, name: 'StoneWalkway', id: 'path' },
        {
            x: 2,
            y: -5,
            rotation: 1,
            name: 'HorseStable',
            id: 'stable',
            variant: 1,
        },
    ];
    for (const extra of [
        { x: 3, y: -4, name: 'Tree', rotation: 0 },
        { x: -4, y: 3, name: 'Tree', rotation: 0, id: 'slab' },
    ]) {
        assert.equal(
            await saveFarmLayout(admin.id, farmId, {
                ...layout,
                surroundings: [...layout.surroundings, extra],
            }),
            'invalid',
        );
    }
    assert.equal(await saveFarmLayout(farmer.id, farmId, layout), 'saved');
    assert.equal(await saveFarmLayout(admin.id, farmId, layout), 'conflict');
    const saved = await getFarmLayout(admin.id, farmId);
    assert.ok(saved?.scene);
    assert.deepEqual(saved.scene.layout, { ...layout, revision: 1 });
    await db.insert(raisedBeds).values([bed('2'), bed('6')]);
    assert.equal(
        await saveFarmLayout(admin.id, farmId, saved.scene.layout),
        'conflict',
    );
    const reopened = await getFarmLayout(admin.id, farmId);
    assert.ok(reopened?.scene);
    const next = reopened.scene.layout;
    assert.equal(next.beds.length, 6);
    assert.ok(reopened.scene.activeIds.includes('2'));
    assert.deepEqual(next.beds[1], layout.beds[1]);
    assert.deepEqual(next.surroundings, layout.surroundings);
    assert.equal(next.backgroundPalette, 'mint');
    assert.deepEqual(
        next.terrain?.find((t) => t.id === 'slab'),
        layout.terrain[0],
    );
    assert.ok(isFarmPlacementValid(next, next));
    assert.deepEqual(
        (
            await Promise.all([
                saveFarmLayout(admin.id, farmId, next),
                saveFarmLayout(farmer.id, farmId, next),
            ])
        ).sort(),
        ['conflict', 'saved'],
    );
    assert.equal(
        (await getFarmLayout(other.id, second))?.scene?.layout.revision,
        0,
    );
    await db.update(farms).set({ isDeleted: true }).where(eq(farms.id, farmId));
    assert.equal(await getFarmLayout(admin.id, farmId), null);
});

test('farm crops use current fields, logical block offsets and selected planting footprints, independently of saved positions', async () => {
    const db = createTestDb();
    await upsertEntityType({ name: 'plantSort', label: 'Sorta' });
    const [sort] = await db
        .insert(entities)
        .values({ entityTypeName: 'plantSort', state: 'published' })
        .returning();
    const [farmer] = await db
        .insert(users)
        .values({ id: randomUUID(), userName: randomUUID(), role: 'farmer' })
        .returning();
    const farmId = await createFarm({
        name: 'Crops',
        latitude: 0,
        longitude: 0,
    });
    await assignUserToFarm(farmId, farmer.id);
    const accountId = randomUUID();
    await db.insert(accounts).values({ id: accountId });
    const [garden, other] = await db
        .insert(gardens)
        .values(
            ['Current', 'Previous'].map((name) => ({
                accountId,
                farmId,
                name,
            })),
        )
        .returning();
    const bed = {
        accountId,
        gardenId: garden.id,
        name: 'Private name',
        physicalId: '3',
        status: 'active',
    };
    const [previous, first, second, abandoned] = await db
        .insert(raisedBeds)
        .values([
            { ...bed, gardenId: other.id },
            bed,
            { ...bed, physicalId: '03' },
            { ...bed, physicalId: '2', status: 'abandoned' },
        ])
        .returning();
    const sowDate = new Date('2026-06-02T10:00:00Z');
    for (const { id } of [previous, first, second, abandoned]) {
        await db
            .insert(raisedBedFields)
            .values({ raisedBedId: id, positionIndex: 2 });
        const key = `${id}|2`;
        await createEvent({
            ...knownEvents.raisedBedFields.plantPlaceV1(key, {
                plantSortId: String(sort.id),
                scheduledDate: null,
            }),
            createdAt: new Date('2026-06-01T10:00:00Z'),
        });
        await createEvent({
            ...knownEvents.raisedBedFields.plantUpdateV1(key, {
                status: 'sowed',
            }),
            createdAt: sowDate,
        });
        await createEvent({
            ...knownEvents.raisedBedFields.plantUpdateV1(key, {
                status: 'sprouted',
            }),
            createdAt: new Date('2026-06-08T10:00:00Z'),
        });
    }
    await createEvent({
        ...knownEvents.raisedBedFields.plantUpdateV1(`${second.id}|2`, {
            status: 'firstFlowers',
        }),
        createdAt: new Date('2026-06-15T10:00:00Z'),
    });
    const deadDate = new Date('2026-06-20T10:00:00Z');
    await createEvent({
        ...knownEvents.raisedBedFields.plantUpdateV1(`${second.id}|2`, {
            status: 'died',
        }),
        createdAt: deadDate,
    });
    const [field] = await db
        .insert(raisedBedFields)
        .values({ raisedBedId: second.id, positionIndex: 0 })
        .returning();
    await createRaisedBedPlanting({
        raisedBedId: second.id,
        plantSortId: sort.id,
        eventAggregateId: `raised-bed-planting:selected:${randomUUID()}`,
        anchorPositionIndex: 0,
        minSeedingDistanceCm: 15,
        optimalSeedingDistanceCm: 30,
        maxSeedingDistanceCm: 60,
        selectedSeedingDistanceCm: 15,
        plantsPerAxis: 2,
        plantCount: 4,
        layoutKey: 'v1:fields:1x1:plants:2x2',
        spanRows: 1,
        spanColumns: 1,
        layoutVersion: 1,
        configurationSource: 'selected',
        lifecycleStarted: {
            commandId: randomUUID(),
            scheduledDate: '2026-08-10T08:00:00.000Z',
            sowingLocation: 'direct',
            startedBy: 'test-suite',
        },
        memberships: [
            {
                raisedBedFieldId: field.id,
                relativeRow: 0,
                relativeColumn: 0,
                isAnchor: true,
            },
        ],
    });
    const data = await getFarmLayout(farmer.id, farmId);
    assert.ok(data?.scene);
    const { layout, crops } = data.scene;
    assert.equal(crops.beds.length, 1);
    const [live] = crops.beds;
    assert.equal(live.physicalId, '3');
    assert.deepEqual(
        live.fields.map((f) => f.positionIndex).sort((a, b) => a - b),
        [2, 11],
    );
    const growing = live.fields.find((f) => f.plantStatus === 'sprouted');
    assert.equal(growing?.plantSowDate, sowDate.toISOString());
    assert.equal(growing?.plantDeadDate, undefined);
    assert.equal(growing?.plantLastLivingStatus, undefined);
    // A crop that failed is drawn as it was the day it died, at the last
    // stage it had alive.
    const failed = live.fields.find((f) => f.plantStatus === 'died');
    assert.equal(failed?.plantSowDate, sowDate.toISOString());
    assert.equal(failed?.plantDeadDate, deadDate.toISOString());
    assert.equal(failed?.plantReadyDate, undefined);
    assert.equal(failed?.plantLastLivingStatus, 'firstFlowers');
    assert.equal(failed && 'plantCycles' in failed, false);
    assert.equal(live.plantings[0].anchorPositionIndex, 9);
    assert.equal(live.plantings[0].plantCount, 4);
    assert.deepEqual(live.plantings[0].memberships, [
        { isAnchor: true, positionIndex: 9, relativeRow: 0, relativeColumn: 0 },
    ]);
    assert.deepEqual(
        crops.visuals.map((v) => v.id),
        [sort.id],
    );
    assert.doesNotMatch(
        JSON.stringify(crops),
        /Private name|accountId|assignedUser|selectedTask|gardenId/,
    );
    layout.beds[2].x = -3;
    assert.equal(await saveFarmLayout(farmer.id, farmId, layout), 'saved');
    await createEvent({
        ...knownEvents.raisedBedFields.plantUpdateV1(`${second.id}|2`, {
            status: 'removed',
        }),
        createdAt: new Date('2026-08-10T10:00:00Z'),
    });
    const refreshed = await getFarmLayout(farmer.id, farmId);
    assert.deepEqual(
        refreshed?.scene?.crops.beds[0].fields.map((f) => f.positionIndex),
        [2],
    );
    assert.equal(refreshed?.scene?.layout.beds[2].x, -3);
});
