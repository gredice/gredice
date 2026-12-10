import assert from 'node:assert/strict';
import test from 'node:test';
import { needsRaisedBedPlantSorts } from './needsRaisedBedPlantSorts';

test('catalog follows occupied fields and advanced sowings', () => {
    const garden = {
        id: 8,
        raisedBeds: [{ fields: [{ active: false, plantSortId: 1 }] }],
    };
    assert.equal(needsRaisedBedPlantSorts(null, null), false);
    assert.equal(needsRaisedBedPlantSorts(garden, null), false);
    assert.equal(
        needsRaisedBedPlantSorts(
            {
                ...garden,
                raisedBeds: [{ fields: [{ active: true, plantSortId: 1 }] }],
            },
            null,
        ),
        true,
    );
    assert.equal(
        needsRaisedBedPlantSorts(
            {
                ...garden,
                raisedBeds: [{ fields: [], plantings: [{ plantSortId: 1 }] }],
            },
            null,
        ),
        true,
    );
});

test('cart plants must target a field in the current garden', () => {
    const garden = { id: 8, raisedBeds: [{ fields: [] }] };
    const item = {
        entityTypeName: 'plantSort',
        gardenId: 8,
        raisedBedId: 23,
        positionIndex: 0,
    };
    assert.equal(needsRaisedBedPlantSorts(garden, { items: [item] }), true);
    for (const change of [
        { gardenId: 19 },
        { entityTypeName: 'block' },
        { positionIndex: null },
        { raisedBedId: null },
    ]) {
        assert.equal(
            needsRaisedBedPlantSorts(garden, {
                items: [{ ...item, ...change }],
            }),
            false,
        );
    }
});
