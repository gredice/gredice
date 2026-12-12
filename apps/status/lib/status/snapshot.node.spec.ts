import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultServices } from './defaultServices';
import { freshnessMs, snapshot, unknownService } from './snapshot';
import type { ServiceStatusItem } from './types';

const now = Date.parse('2026-12-12T12:00:00Z');
const results: ServiceStatusItem[] = defaultServices.map((service) => ({
    ...unknownService(service),
    status: 'operational',
    updatedAt: new Date(now - freshnessMs).toISOString(),
}));

test('all six observations are required and fresh through 45 minutes', () => {
    const data = snapshot(results, { now });
    assert.equal(data.overallStatus, 'operational');
    assert.equal(data.updatedAt, results[0].updatedAt);
    const stale = snapshot(results, { now: now + 1 });
    assert.equal(stale.overallStatus, 'unknown');
    assert.ok(stale.services.every((item) => item.status === 'unknown'));
    assert.equal(stale.updatedAt, data.updatedAt);
    for (const updatedAt of [
        null,
        'invalid',
        new Date(now + 1).toISOString(),
    ]) {
        const missing = snapshot(
            [{ ...results[0], updatedAt }, ...results.slice(1)],
            { now },
        );
        assert.equal(missing.overallStatus, 'unknown');
        assert.equal(missing.services[0].status, 'unknown');
    }
    assert.equal(snapshot(results.slice(1), { now }).overallStatus, 'unknown');
    assert.equal(snapshot([]).services.length, 6);
    assert.equal(snapshot([]).updatedAt, '');
});

test('missing observations cannot hide a known outage or slowdown', () => {
    for (const status of ['down', 'degraded'] as const) {
        const data = snapshot([{ ...results[0], status }], { now });
        assert.equal(data.overallStatus, status);
        assert.ok(data.sourceError);
    }
});
