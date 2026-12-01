import assert from 'node:assert/strict';
import test from 'node:test';
import {
    resolveDayNightTheme,
    resolveGameDayNightTheme,
} from './dayNightTheme';

test('uses the light theme while the day-night cycle is disabled', () => {
    assert.equal(
        resolveDayNightTheme({
            dayNightCycleDisabled: true,
            isDaytime: false,
        }),
        'light',
    );
});

test('uses the dark theme at night while the day-night cycle is active', () => {
    assert.equal(
        resolveDayNightTheme({
            dayNightCycleDisabled: false,
            isDaytime: false,
        }),
        'dark',
    );
});

test('uses the light theme during the day while the day-night cycle is active', () => {
    assert.equal(
        resolveDayNightTheme({
            dayNightCycleDisabled: false,
            isDaytime: true,
        }),
        'light',
    );
});

test('switches the scene theme as its sky crosses half night visibility', () => {
    const themeAt = (timeOfDay: number) =>
        resolveGameDayNightTheme({ dayNightCycleDisabled: false, timeOfDay });

    assert.equal(themeAt(0.189), 'dark');
    assert.equal(themeAt(0.191), 'light');
    assert.equal(themeAt(0.849), 'light');
    assert.equal(themeAt(0.851), 'dark');
});

test('uses the scene daytime preference even with a night-time preview', () => {
    assert.equal(
        resolveGameDayNightTheme({
            dayNightCycleDisabled: true,
            timeOfDay: 0.95,
        }),
        'light',
    );
});
