import assert from 'node:assert/strict';
import test from 'node:test';
import {
    filterGreenhouseBeds,
    greenhousePlantNames,
} from './greenhouseFilters.ts';

function sort(plant: string, variety: string) {
    return {
        information: { name: variety, plant: { information: { name: plant } } },
    };
}

const sorts = new Map([
    [1, sort('Rajčica', 'Saint Pierre')],
    [2, sort('Rajčica', 'Đurđica')],
    [3, sort('Grah', 'Borlotto')],
]);
const beds = [
    {
        id: 2,
        fields: [
            {
                plantSortId: 1,
                plantStatus: 'sprouted',
                positionNumbers: [2, 3],
            },
            { plantSortId: 2, plantStatus: 'sowed', positionNumbers: [7] },
        ],
    },
    {
        id: 4,
        fields: [
            { plantSortId: 3, plantStatus: 'sowed', positionNumbers: [1] },
        ],
    },
    {
        id: 12,
        fields: [
            { plantSortId: 1, plantStatus: 'sowed', positionNumbers: [8] },
        ],
    },
];

test('finds plant and variety terms across beds and counts a multi-field planting once', () => {
    const result = filterGreenhouseBeds(
        beds,
        sorts,
        ' Pierre    RAJCICA ',
        'all',
    );
    assert.equal(result.plantingCount, 2);
    assert.deepEqual(
        result.visibleBeds.map((bed) => bed.id),
        [2, 12],
    );
    assert.deepEqual(result.visibleBeds[0].fields, [beds[0].fields[0]]);
    assert.deepEqual(result.visibleBeds[1].fields, beds[2].fields);
});

test('combines stage and variety filters, hides empty groups and restores the original order', () => {
    const filtered = filterGreenhouseBeds(beds, sorts, 'rajčica', 'sowed');
    assert.deepEqual(
        filtered.visibleBeds.map((bed) => bed.fields),
        [[beds[0].fields[1]], beds[2].fields],
    );
    assert.equal(
        filterGreenhouseBeds(beds, sorts, 'durdica', 'sowed').plantingCount,
        1,
    );
    assert.deepEqual(filterGreenhouseBeds(beds, sorts, 'durdica', 'sprouted'), {
        visibleBeds: [],
        plantingCount: 0,
    });
    assert.deepEqual(filterGreenhouseBeds(beds, sorts, '', ''), {
        visibleBeds: beds,
        plantingCount: 4,
    });
    assert.equal(beds[0].fields.length, 2);
});

test('keeps plant and variety separate, without repeating a single available label', () => {
    assert.deepEqual(greenhousePlantNames(sorts.get(1), 1), {
        name: 'Rajčica',
        variety: 'Saint Pierre',
    });
    assert.deepEqual(
        greenhousePlantNames({ information: { name: 'Grah' } }, 2),
        { name: 'Grah', variety: null },
    );
    assert.deepEqual(greenhousePlantNames(undefined, 99), {
        name: 'Nepoznata sorta #99',
        variety: null,
    });
});
