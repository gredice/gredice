import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGameState } from '../../useGameState';
import { startNewYearNight } from './newYearNight';

const readSky = (store: ReturnType<typeof createGameState>) => {
    const {
        backgroundPaletteKey,
        dayNightCycleDisabled,
        freezeTime,
        timeOfDay,
        weather,
    } = store.getState();
    return {
        backgroundPaletteKey,
        dayNightCycleDisabled,
        freezeTime,
        timeOfDay,
        weather,
    };
};

test('makes a clear night of the same day and gives the sky back', (t) => {
    for (const freezeTime of [new Date('2026-12-31T11:00:00Z'), null]) {
        const store = createGameState({
            appBaseUrl: '',
            dayNightCycleDisabled: true,
            freezeTime,
            isMock: true,
        });
        t.after(() => store.getState().audio.dispose());
        store.getState().setWeather({
            cloudy: 1,
            foggy: 0,
            rainy: 1,
            snowy: 0,
            thundery: 0,
        });
        const before = readSky(store);

        const end = startNewYearNight(store);
        const night = readSky(store);
        assert.equal(night.dayNightCycleDisabled, false);
        assert.equal(night.weather?.rainy, 0);
        assert.ok(night.timeOfDay > 0.85);
        if (freezeTime) {
            assert.equal(night.freezeTime?.getDate(), freezeTime.getDate());
        }

        end();
        const after = readSky(store);
        assert.equal(after.dayNightCycleDisabled, true);
        assert.equal(after.weather, before.weather);
        assert.equal(after.backgroundPaletteKey, before.backgroundPaletteKey);
        assert.equal(
            after.freezeTime?.getTime() ?? null,
            freezeTime?.getTime() ?? null,
        );
        assert.ok(Math.abs(after.timeOfDay - before.timeOfDay) < 0.01);

        // A second way out, such as the unmount after an exit, does nothing.
        store.getState().setFreezeTime(new Date('2026-07-01T10:00:00Z'));
        end();
        assert.equal(store.getState().freezeTime?.getMonth(), 6);
    }
});

test('leaves what somebody else changed during the show', (t) => {
    const store = createGameState({
        appBaseUrl: '',
        freezeTime: null,
        isMock: true,
    });
    t.after(() => store.getState().audio.dispose());
    const end = startNewYearNight(store);
    const chosen = new Date('2026-12-31T09:00:00Z');
    store.getState().setFreezeTime(chosen);
    end();
    assert.equal(store.getState().freezeTime, chosen);
});

test('is dark whatever time zone the device is set to', (t) => {
    const timeZone = process.env.TZ;
    t.after(() => {
        if (timeZone === undefined) delete process.env.TZ;
        else process.env.TZ = timeZone;
    });
    for (const name of [
        'Europe/Zagreb',
        'America/New_York',
        'America/Los_Angeles',
        'Pacific/Honolulu',
        'Asia/Tokyo',
        'Australia/Brisbane',
        'Pacific/Auckland',
    ]) {
        process.env.TZ = name;
        const store = createGameState({
            appBaseUrl: '',
            freezeTime: new Date('2026-12-31T19:30:00Z'),
            isMock: true,
        });
        t.after(() => store.getState().audio.dispose());
        const end = startNewYearNight(store);
        const { timeOfDay } = store.getState();
        assert.ok(
            timeOfDay > 0.88 || timeOfDay < 0.12,
            `${name}: ${timeOfDay}`,
        );
        end();
    }
});

test('keeps a sky the garden got during the show', (t) => {
    const store = createGameState({
        appBaseUrl: '',
        freezeTime: null,
        isMock: true,
    });
    t.after(() => store.getState().audio.dispose());
    const { backgroundPaletteKey } = store.getState();
    startNewYearNight(store, { readGardenPalette: () => null })();
    assert.equal(store.getState().backgroundPaletteKey, backgroundPaletteKey);
    startNewYearNight(store, { readGardenPalette: () => 'light-blue' })();
    assert.equal(store.getState().backgroundPaletteKey, 'light-blue');
});
