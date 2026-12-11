import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeRecentActivity } from './getLiveActivitySnapshot';
import type { LiveActivityEvent, LiveActivitySnapshot } from './types';

test('buffered snapshots fold checkpoint and Redis copies together, cap rows and age domain events out', () => {
    const now = Date.now();
    const event: LiveActivityEvent = {
        id: 'bucket',
        source: 'vercel',
        category: 'platform',
        label: 'pulse',
        title: 'pulse',
        detail: 'pulse',
        occurredAt: new Date(now - 60_000).toISOString(),
        lane: 1,
        intensity: 1,
    };
    const old = {
        ...event,
        id: 'old',
        source: 'gredice',
        category: 'garden',
        occurredAt: new Date(now - 3 * 3_600_000 - 1).toISOString(),
    } satisfies LiveActivityEvent;
    const checkpoint: LiveActivitySnapshot = {
        events: [old, event],
        capturedAt: new Date(now).toISOString(),
        windowStart: old.occurredAt,
        windowEnd: event.occurredAt,
        source: 'domain-events',
        categoryTotals: {
            garden: 1,
            care: 0,
            journey: 0,
            community: 0,
            exchange: 0,
            platform: 1,
            code: 0,
        },
        sourceTotals: { gredice: 1, vercel: 1, github: 0 },
        connectedSources: ['gredice', 'vercel'],
    };
    const result = mergeRecentActivity(
        checkpoint,
        [{ ...event, intensity: 3 }],
        ['github', 'vercel'],
        now,
    );
    assert.equal(result.source, 'combined-events');
    assert.equal(result.sourceTotals.vercel, 1);
    assert.equal(result.sourceTotals.gredice, 0);
    assert.deepEqual(result.events, [{ ...event, intensity: 3 }]);
    const many = Array.from({ length: 400 }, (_, index) => ({
        ...event,
        id: `event-${index}`,
        occurredAt: new Date(now - index * 1000).toISOString(),
    }));
    const capped = mergeRecentActivity(checkpoint, many, ['vercel'], now);
    assert.equal(capped.events.length, 384);
    assert.equal(capped.events.at(-1)?.id, 'event-0');
});
