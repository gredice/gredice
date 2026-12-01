import assert from 'node:assert/strict';
import test from 'node:test';
import { getTimes } from 'suncalc';
import { defaultGameLocation, getGardenClockTheme } from './gardenClockTheme';

test('the clock theme switches within one second of SunCalc throughout the year', () => {
    const { lat, lon } = defaultGameLocation;
    const dayMs = 86_400_000;
    const toleranceMs = 1_000;

    for (
        let noon = Date.UTC(2026, 0, 1, 12);
        noon < Date.UTC(2027, 0, 1);
        noon += dayMs
    ) {
        const date = new Date(noon);
        const { sunrise, sunset } = getTimes(date, lat, lon);
        assert.ok(sunrise && sunset, date.toISOString());

        for (const [boundary, before, after] of [
            [sunrise, 'dark', 'light'],
            [sunset, 'light', 'dark'],
        ] satisfies [Date, string, string][]) {
            const time = boundary.getTime();
            assert.equal(
                getGardenClockTheme(
                    time - toleranceMs,
                    defaultGameLocation,
                    false,
                ),
                before,
                `before ${boundary.toISOString()}`,
            );
            assert.equal(
                getGardenClockTheme(
                    time + toleranceMs,
                    defaultGameLocation,
                    false,
                ),
                after,
                `after ${boundary.toISOString()}`,
            );
        }
    }
});

test('always day overrides the real clock theme at night', () => {
    const now = Date.UTC(2026, 10, 30, 21, 30);

    assert.equal(getGardenClockTheme(now, defaultGameLocation, false), 'dark');
    assert.equal(getGardenClockTheme(now, defaultGameLocation, true), 'light');
});
