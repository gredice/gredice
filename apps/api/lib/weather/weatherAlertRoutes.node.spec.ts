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
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getWeatherForecastFarm: async () => ({
                latitude: 45.9,
                longitude: 16.84,
                snowAccumulation: 0,
            }),
            grediceCached: async (key: string, load: () => Promise<unknown>) =>
                key === storage.grediceCacheKeys.forecastBjelovar
                    ? [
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
                      ]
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

    outage = false;
    for (const [path, field] of [
        ['/alerts', 'items'],
        ['/now', 'alerts'],
    ]) {
        const recovered = await weatherRoutes.request(path);
        assert.equal((await recovered.json())[field].length, 1);
        assert.equal(
            recovered.headers.get('Cache-Control'),
            'public, max-age=60, s-maxage=60, must-revalidate',
        );
    }

    t.mock.timers.setTime(Date.parse('2026-12-01T10:01:00Z'));
    const expired = await weatherRoutes.request('/alerts');
    const expiredPage = await expired.json();
    assert.deepEqual(expiredPage.items, []);
    assert.equal(expiredPage.nextCursor, null);
});
