import assert from 'node:assert/strict';
import test from 'node:test';
import { isPlantRecommended } from './isPlantRecommended';

test('mid-March direct sowing starts during March and includes all of May', () => {
    const plant = {
        calendar: {
            sowing: [
                { start: 3.5, end: 5 },
                { start: '8', end: '10' },
            ],
        },
    };
    assert.equal(isPlantRecommended(plant, new Date(2026, 2, 1)), false);
    assert.equal(isPlantRecommended(plant, new Date(2026, 2, 23)), true);
    assert.equal(isPlantRecommended(plant, new Date(2026, 4, 31)), true);
    assert.equal(isPlantRecommended(plant, new Date(2026, 5, 1)), false);
    assert.equal(isPlantRecommended(plant, new Date(2026, 9, 31)), true);
});

test('spinach remains eligible in early April, then waits for the next window', () => {
    const plant = {
        calendar: {
            sowing: [
                { start: '8', end: '10' },
                { start: 3, end: 4.3 },
            ],
            propagating: [
                { start: 1.5, end: 3 },
                { start: 7.5, end: 9 },
            ],
        },
    };
    assert.equal(isPlantRecommended(plant, new Date(2026, 3, 10)), true);
    assert.equal(isPlantRecommended(plant, new Date(2026, 3, 11)), false);
    assert.equal(isPlantRecommended(plant, new Date(2026, 6, 28)), true);
});

test('numeric text, winter intervals and incomplete entries use the same rules as the picker', () => {
    const january = new Date(2026, 0, 3);
    assert.equal(
        isPlantRecommended(
            { calendar: { propagating: [{ start: '11', end: '2' }] } },
            january,
        ),
        true,
    );
    assert.equal(
        isPlantRecommended(
            {
                calendar: {
                    sowing: [{ start: '0', end: 4 }, { start: 1 }, { end: 3 }],
                },
            },
            january,
        ),
        false,
    );
    assert.equal(isPlantRecommended({}, january), false);
    assert.equal(
        isPlantRecommended(
            { calendar: { sowing: [{ start: 1, end: 2 }] } },
            new Date('invalid'),
        ),
        false,
    );
});
