import assert from 'node:assert/strict';
import test from 'node:test';
import {
    applyFarmSnow,
    createFarm,
    deleteSetting,
    farms,
    getWeatherForecastFarm,
    getWeatherForecastFarms,
    SettingsKeys,
    updateFarm,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { preparePublicCache } from './helpers/publicCache';

test('only the exact weather farm key and farms dependency share across builds', () => {
    const key = 'weather:farms:v1';
    const deps = publicReadDependencies(['farms']);
    assert.ok(isSharedPublicProjection(key, deps));
    for (const other of [
        'weather:farms:v2',
        'weather:farms:v1:1',
        'weather-history-bounds:v1',
        'forecastBjelovar',
        'weatherAlertsCroatia',
        'farms:v1',
    ]) {
        assert.equal(isSharedPublicProjection(other, deps), false, other);
    }
    for (const tables of [[], ['weather_history'], ['farms', 'farm_users']]) {
        assert.equal(
            isSharedPublicProjection(key, publicReadDependencies(tables)),
            false,
        );
    }
});

test('weather routes and cron reuse farm reads across production builds until a farm changes', async (t) => {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'weather-a',
    };
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    const location = { latitude: 46, longitude: 17 };
    const id = await createFarm({
        ...location,
        name: 'Weather fixture',
        slackChannelId: 'private',
    });
    t.after(async () => {
        await deleteSetting(SettingsKeys.FarmSnowHour);
        await db.delete(farms).where(eq(farms.id, id));
    });
    const lookup = () => getWeatherForecastFarm(String(id));
    const initial = { ...location, snowAccumulation: 0 };
    const queries = t.mock.method(db._.session, 'prepareQuery');
    assert.deepEqual(await lookup(), initial);
    assert.equal(queries.mock.callCount(), 1);

    process.env.VERCEL_DEPLOYMENT_ID = 'weather-b';
    queries.mock.resetCalls();
    const cron = await getWeatherForecastFarms();
    assert.deepEqual(cron[0], { id, ...initial });
    assert.deepEqual(await lookup(), initial);
    assert.deepEqual(await getWeatherForecastFarm('unknown'), initial);
    assert.deepEqual(await getWeatherForecastFarm(undefined), initial);
    assert.equal(queries.mock.callCount(), 0, 'warm cron, now and alerts');

    await applyFarmSnow(new Date('2026-12-18T08:00Z'), [
        { farmId: id, previousSnow: 0, newSnow: 1 },
    ]);
    queries.mock.resetCalls();
    await getWeatherForecastFarms({ warmOnly: true });
    assert.equal(queries.mock.callCount(), 1, 'cron refills after snow');
    process.env.VERCEL_DEPLOYMENT_ID = 'weather-a';
    assert.deepEqual(await lookup(), { ...location, snowAccumulation: 1 });
    assert.equal(
        queries.mock.callCount(),
        1,
        'another build reuses the refill',
    );

    // The primary still has a matching payload. Only the second witness
    // records the location edit and can reject the old coordinates.
    main.unavailable = true;
    await updateFarm({ id, latitude: 45, longitude: 16 });
    main.unavailable = false;
    queries.mock.resetCalls();
    const moved = { latitude: 45, longitude: 16, snowAccumulation: 1 };
    assert.deepEqual(await lookup(), moved);
    process.env.VERCEL_DEPLOYMENT_ID = 'weather-b';
    assert.deepEqual(await lookup(), moved);
    assert.equal(queries.mock.callCount(), 1, 'one reload on witness mismatch');

    for (const store of [main, witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.deepEqual(await lookup(), moved);
        assert.equal(
            queries.mock.callCount(),
            1,
            'live without either witness',
        );
        store.unavailable = false;
    }
    process.env.VERCEL_ENV = 'preview';
    queries.mock.resetCalls();
    assert.deepEqual(await lookup(), moved);
    assert.equal(queries.mock.callCount(), 1, 'preview is isolated');
    process.env.VERCEL_DEPLOYMENT_ID = 'weather-a';
    assert.deepEqual(await lookup(), moved);
    assert.equal(queries.mock.callCount(), 2, 'preview builds stay separate');

    process.env.VERCEL_ENV = 'production';
    main.paused = true;
    witness.paused = true;
    queries.mock.resetCalls();
    assert.deepEqual(await getWeatherForecastFarms({ warmOnly: true }), []);
    assert.equal(queries.mock.callCount(), 0, 'paused cron skips refill');
    assert.deepEqual(await lookup(), moved);
    assert.equal(queries.mock.callCount(), 1, 'paused requests read live');
});
