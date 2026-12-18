import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { apiTestApp } from '../http/apiRouteTestUtils';

const warningXml = `<alert>
  <identifier>test-warning</identifier>
  <info>
    <language>hr</language><severity>Moderate</severity>
    <onset>2026-12-01T09:00:00Z</onset><expires>2026-12-01T10:01:00Z</expires>
    <area>
      <areaDesc>Zagrebačka regija</areaDesc>
      <geocode><valueName>EMMA_ID</valueName><value>HR002</value></geocode>
    </area>
  </info>
</alert>`;

test('weather routes serve no-store during an alert outage and revalidate before a recovered warning expires', async (t) => {
    const previousRegion = process.env.GREDICE_WEATHER_ALERT_REGION_CODE;
    delete process.env.GREDICE_WEATHER_ALERT_REGION_CODE;
    t.after(() => {
        if (previousRegion === undefined)
            delete process.env.GREDICE_WEATHER_ALERT_REGION_CODE;
        else process.env.GREDICE_WEATHER_ALERT_REGION_CODE = previousRegion;
    });
    let farmReads = 0;
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getWeatherForecastFarm: async () => {
                farmReads++;
                return {
                    latitude: 45.9,
                    longitude: 16.84,
                    snowAccumulation: 1.5,
                };
            },
            grediceCached: async (key: string, load: () => Promise<unknown>) =>
                key.startsWith(
                    `${storage.grediceCacheKeys.forecastBjelovar}:snapshot:`,
                )
                    ? {
                          validUntilMs: Date.parse('2026-12-01T10:20:00Z'),
                          forecast: [
                              {
                                  date: '2026-12-01',
                                  entries: [
                                      {
                                          time: 11,
                                          temperature: -2,
                                          symbol: 1,
                                          windDirection: null,
                                          windStrength: 0,
                                          rain: 0,
                                      },
                                  ],
                              },
                          ],
                      }
                    : load(),
        },
    });
    t.mock.method(console, 'warn', () => {});
    t.mock.timers.enable({
        apis: ['Date'],
        now: new Date('2026-12-01T10:00:00Z'),
    });

    let outage = true;
    t.mock.method(globalThis, 'fetch', async (input: string) => {
        if (outage) throw new TypeError('fetch failed');
        return new Response(
            input.endsWith('/cap_hr_today.xml') ? warningXml : '<alert />',
        );
    });

    const { default: routeDefinitions } = await import(
        '../../app/api/_handlers/data/weatherRoutes'
    );
    const weatherRoutes = apiTestApp(routeDefinitions);
    for (const [path, field] of [
        ['/alerts', 'items'],
        ['/now', 'alerts'],
    ]) {
        const response = await weatherRoutes.request(path);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        assert.deepEqual((await response.json())[field], []);
    }

    const provider = await weatherRoutes.request('/');
    assert.equal(
        provider.headers.get('Cache-Control'),
        'public, max-age=1200, s-maxage=1200, must-revalidate',
    );
    const previousFarmReads = farmReads;
    t.mock.timers.setTime(Date.parse('2026-12-01T10:00:01Z'));
    const sky = await weatherRoutes.request('/sky');
    assert.equal(sky.status, 200);
    assert.equal((await sky.json()).validUntil, '2026-12-01T10:20:00.000Z');
    assert.equal(
        sky.headers.get('Cache-Control'),
        'public, max-age=1199, s-maxage=1199, must-revalidate',
    );
    assert.equal(farmReads, previousFarmReads);
    outage = false;
    for (const [path, field] of [
        ['/alerts', 'items'],
        ['/now', 'alerts'],
    ]) {
        const recovered = await weatherRoutes.request(path);
        const body = await recovered.json();
        assert.equal(body[field].length, 1);
        for (const key of ['farm', 'farmId', 'latitude', 'longitude']) {
            assert.ok(!(key in body));
        }
        assert.equal(body.snowAccumulation, path === '/now' ? 1.5 : undefined);
        assert.equal(
            recovered.headers.get('Cache-Control'),
            'public, max-age=0, s-maxage=0, must-revalidate',
        );
    }

    const readsBeforeOverride = farmReads;
    process.env.GREDICE_WEATHER_ALERT_REGION_CODE = 'hr002';
    const regional = await (
        await weatherRoutes.request('/alerts?farmId=3')
    ).json();
    assert.equal(regional.regionCode, 'HR002');
    assert.equal(regional.items.length, 1);
    assert.equal(farmReads, readsBeforeOverride);
    await weatherRoutes.request('/now?farmId=3');
    assert.equal(
        farmReads,
        readsBeforeOverride + 1,
        'snow still needs the farm',
    );

    t.mock.timers.setTime(Date.parse('2026-12-01T10:01:00Z'));
    const expired = await weatherRoutes.request('/alerts');
    const expiredPage = await expired.json();
    assert.deepEqual(expiredPage.items, []);
    assert.equal(expiredPage.nextCursor, null);
});
