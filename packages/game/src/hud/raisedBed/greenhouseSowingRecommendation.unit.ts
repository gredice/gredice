import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PlantCalendarRange } from '@gredice/js/plants';
import { isGreenhouseSowingRecommended } from './greenhouseSowingRecommendation';

function plantWithGreenhouseCalendar(propagating: PlantCalendarRange[]) {
    return { calendar: { propagating } };
}

describe('greenhouse sowing recommendation', () => {
    it('reads the tomato and lettuce windows stored as numeric text', () => {
        const tomato = plantWithGreenhouseCalendar([{ start: '3', end: '6' }]);
        const lettuce = plantWithGreenhouseCalendar([
            { start: '2', end: '7' },
            { start: '8', end: '10' },
        ]);

        assert.ok(isGreenhouseSowingRecommended(tomato, new Date(2026, 2, 1)));
        assert.ok(isGreenhouseSowingRecommended(tomato, new Date(2026, 5, 30)));
        assert.ok(!isGreenhouseSowingRecommended(tomato, new Date(2026, 6, 1)));
        assert.ok(
            isGreenhouseSowingRecommended(lettuce, new Date(2026, 1, 23)),
        );
        assert.ok(
            isGreenhouseSowingRecommended(lettuce, new Date(2026, 9, 31)),
        );
    });

    it('preserves fractional starts and ends in text ranges', () => {
        const plant = plantWithGreenhouseCalendar([
            { start: '2.5', end: '4.5' },
        ]);
        assert.ok(!isGreenhouseSowingRecommended(plant, new Date(2026, 1, 14)));
        assert.ok(isGreenhouseSowingRecommended(plant, new Date(2026, 1, 15)));
        assert.ok(isGreenhouseSowingRecommended(plant, new Date(2026, 3, 16)));
        assert.ok(!isGreenhouseSowingRecommended(plant, new Date(2026, 3, 17)));
    });

    it('rejects invalid boundaries instead of partially parsing them', () => {
        const date = new Date(2026, 2, 15);
        for (const invalid of ['', '2abc', '0', '13', 'NaN', 'Infinity', NaN]) {
            const plant = plantWithGreenhouseCalendar([
                { start: invalid, end: 4 },
                { start: 2, end: invalid },
            ]);
            assert.equal(isGreenhouseSowingRecommended(plant, date), false);
        }
    });

    it('matches the selected date against the indoor sowing calendar', () => {
        const plant = plantWithGreenhouseCalendar([{ start: 2.5, end: 4 }]);

        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date(2026, 1, 10)),
            false,
        );
        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date(2026, 1, 20)),
            true,
        );
        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date(2026, 3, 30)),
            true,
        );
        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date(2026, 4, 1)),
            false,
        );
    });

    it('supports indoor sowing windows that cross the year boundary', () => {
        const plant = plantWithGreenhouseCalendar([{ start: 11, end: 2 }]);

        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date(2026, 0, 15)),
            true,
        );
        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date(2026, 6, 15)),
            false,
        );
        assert.equal(
            isGreenhouseSowingRecommended(plant, new Date('invalid')),
            false,
        );
    });
});
