import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { NextRequest } from 'next/server';

const forecastXml = `<sedamdana>
  <izmjena>Zadnja izmjena 01.12.2026. u 07:10.</izmjena>
  <grad ime="BJELOVAR" code="BJELOVAR">
    <dan datum="01.12.2026." sat="10">
      <t_2m>-3</t_2m><simbol>1</simbol><vjetar>C0</vjetar><oborina>0.0</oborina>
    </dan>
    <dan datum="01.12.2026." sat="11">
      <t_2m>-2</t_2m><simbol>2</simbol><vjetar>C0</vjetar><oborina>0.0</oborina>
    </dan>
    <dan datum="01.12.2026." sat="12">
      <t_2m>-1</t_2m><simbol>2</simbol><vjetar>C0</vjetar><oborina>0.0</oborina>
    </dan>
  </grad>
</sedamdana>`;

test('farm weather uses the prior verified forecast for the missed hour and fails safely after the backup ages out', async (t) => {
    let backup: unknown;
    let snowing = false;
    const farmReads = t.mock.fn(async (_options?: { warmOnly?: boolean }) => [
        { id: 1, snowAccumulation: 0 },
    ]);
    const applyFarmSnow = t.mock.fn(
        async (
            _now: Date,
            changes: {
                farmId: number;
                previousSnow: number;
                newSnow: number;
            }[],
        ) => {
            if (!snowing) assert.deepEqual(changes, []);
            return changes;
        },
    );
    const insertWeatherHistory = t.mock.fn(
        async (_data: storage.InsertWeatherHistory) => null,
    );
    const saveBackup = t.mock.fn(async (_key: string, value: unknown) => {
        backup = value;
    });
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            getWeatherForecastFarms: farmReads,
            insertWeatherHistory,
            applyFarmSnow,
            redisFailFastClient: () => ({
                get: async () => backup,
                set: saveBackup,
            }),
        },
    });
    const notifyWeatherRiskAlerts = t.mock.fn(async () => null);
    t.mock.module(new URL('./alertNotifications.ts', import.meta.url), {
        exports: { notifyWeatherRiskAlerts },
    });
    t.mock.method(console, 'info', () => {});
    t.mock.method(console, 'warn', () => {});
    t.mock.method(console, 'error', () => {});
    t.mock.timers.enable({ apis: ['Date'] });

    let outage = false;
    t.mock.method(globalThis, 'fetch', async (url: string) => {
        assert.equal(url, 'https://meteo.hr/7d_graf_i_simboli.xml');
        if (outage) {
            throw new TypeError('fetch failed', {
                cause: Object.assign(new Error('certificate has expired'), {
                    code: 'CERT_HAS_EXPIRED',
                }),
            });
        }
        return new Response(
            snowing
                ? forecastXml.replaceAll('<simbol>2', '<simbol>22')
                : forecastXml,
        );
    });

    const { GET } = await import(
        '../../app/api/internal/cron/update-farm-weather/route'
    );
    const secret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'farm-weather-test-secret';
    t.after(() => {
        if (secret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = secret;
    });
    const path =
        'https://api.example.test/api/internal/cron/update-farm-weather';
    const run = (now: string) => {
        t.mock.timers.setTime(Date.parse(now));
        return GET(
            new NextRequest(path, {
                headers: { authorization: 'Bearer farm-weather-test-secret' },
            }),
        );
    };

    assert.equal((await GET(new NextRequest(path))).status, 401);
    const first = await run('2026-12-01T09:00:40Z');
    assert.equal(first.status, 200);
    assert.equal((await first.json()).forecastSource, 'dhmz');
    assert.equal(
        insertWeatherHistory.mock.calls[0]?.arguments[0].temperature,
        -3,
    );

    outage = true;
    const recovered = await run('2026-12-01T10:00:43Z');
    assert.equal(recovered.status, 200);
    assert.equal((await recovered.json()).forecastSource, 'backup');
    assert.equal(
        insertWeatherHistory.mock.calls[1]?.arguments[0].temperature,
        -2,
    );
    assert.equal(saveBackup.mock.callCount(), 1);

    const failed = await run('2026-12-01T11:00:44Z');
    assert.equal(failed.status, 500);
    assert.equal(insertWeatherHistory.mock.callCount(), 2);
    assert.equal(notifyWeatherRiskAlerts.mock.callCount(), 3);
    assert.equal(farmReads.mock.callCount(), 2);

    snowing = true;
    outage = false;
    insertWeatherHistory.mock.mockImplementation(async () => {
        throw new Error('history unavailable');
    });
    const historyFailure = await run('2026-12-01T11:01:00Z');
    assert.equal(historyFailure.status, 500);
    assert.equal(notifyWeatherRiskAlerts.mock.callCount(), 4);
    assert.deepEqual(applyFarmSnow.mock.calls.at(-1)?.arguments[1], [
        { farmId: 1, previousSnow: 0, newSnow: 0.7 },
    ]);
    assert.deepEqual(farmReads.mock.calls.at(-1)?.arguments[0], {
        warmOnly: true,
    });
});
