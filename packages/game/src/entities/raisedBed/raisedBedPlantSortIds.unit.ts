import assert from 'node:assert/strict';
import test from 'node:test';
import { raisedBedPlantSortIds } from './raisedBedPlantSortIds';

test('catalog follows occupied fields and advanced sowings', () => {
    const garden = {
        id: 8,
        raisedBeds: [{ id: 23, fields: [{ active: false, plantSortId: 1 }] }],
    };
    assert.deepEqual(raisedBedPlantSortIds(null, null), []);
    assert.deepEqual(raisedBedPlantSortIds(garden, null), []);
    assert.deepEqual(
        raisedBedPlantSortIds(
            {
                ...garden,
                raisedBeds: [
                    { id: 23, fields: [{ active: true, plantSortId: 1 }] },
                ],
            },
            null,
        ),
        [1],
    );
    assert.deepEqual(
        raisedBedPlantSortIds(
            {
                ...garden,
                raisedBeds: [
                    {
                        id: 23,
                        fields: [],
                        plantings: [
                            {
                                plantSortId: 1,
                                isActive: true,
                                configurationSource: 'selected',
                            },
                            {
                                plantSortId: 2,
                                isActive: false,
                                configurationSource: 'selected',
                            },
                        ],
                    },
                ],
            },
            null,
        ),
        [1],
    );
});

test('cart plants must target a field in the current garden', () => {
    const garden = { id: 8, raisedBeds: [{ id: 23, fields: [] }] };
    const item = {
        entityId: '3',
        entityTypeName: 'plantSort',
        gardenId: 8,
        raisedBedId: 23,
        positionIndex: 0,
    };
    assert.deepEqual(raisedBedPlantSortIds(garden, { items: [item] }), [3]);
    for (const change of [
        { gardenId: 19 },
        { entityTypeName: 'block' },
        { positionIndex: null },
        { raisedBedId: null },
    ]) {
        assert.deepEqual(
            raisedBedPlantSortIds(garden, {
                items: [{ ...item, ...change }],
            }),
            [],
        );
    }
});
