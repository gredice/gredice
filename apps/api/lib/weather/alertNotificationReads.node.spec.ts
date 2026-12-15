import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import * as alerts from './alerts';

test('skip garden scans for minor alerts and recipient lookups for unmatched warnings', async (t) => {
    const previous = process.env.GREDICE_WEATHER_ALERT_REGION_CODE;
    process.env.GREDICE_WEATHER_ALERT_REGION_CODE = 'HR001';
    t.after(() => {
        if (previous === undefined)
            delete process.env.GREDICE_WEATHER_ALERT_REGION_CODE;
        else process.env.GREDICE_WEATHER_ALERT_REGION_CODE = previous;
    });
    let severity = 'Minor';
    t.mock.module(new URL('./alerts.ts', import.meta.url), {
        exports: {
            ...alerts,
            getDhmzWeatherAlerts: async () => ({
                alerts: [
                    {
                        severity,
                        area: { regionCode: 'HR002' },
                        onset: '2026-06-04T00:00:00Z',
                        expires: '2026-06-05T00:00:00Z',
                    },
                ],
                complete: true,
            }),
        },
    });
    const findMany = t.mock.fn(async () => [
        { id: 1, accountId: 'test', farm: null },
    ]);
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            storage: () => ({
                query: { gardens: { findMany } },
                select: () => assert.fail('Unnecessary opt-in lookup'),
            }),
        },
    });
    const { notifyWeatherRiskAlerts } = await import('./alertNotifications');
    const now = new Date('2026-06-04T12:00Z');
    assert.equal((await notifyWeatherRiskAlerts({ now })).gardensScanned, 0);
    assert.equal(findMany.mock.callCount(), 0);
    severity = 'Moderate';
    assert.equal((await notifyWeatherRiskAlerts({ now })).gardensScanned, 1);
    assert.equal(findMany.mock.callCount(), 1);
});
