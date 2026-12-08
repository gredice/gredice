import assert from 'node:assert/strict';
import test from 'node:test';
import {
    type GardenAvatarFirstRouteAttempt,
    getGardenAvatarFirstRouteProperties,
} from './gardenAvatarFirstRouteAnalytics';

const attempt = {
    readyWallSeconds: 2.71,
    requestedWallSeconds: 4.23,
    requestedSimulationSeconds: 1.48,
    qualityTier: 'auto-constrained',
} satisfies GardenAvatarFirstRouteAttempt;

const origin = { x: 10, y: 1, z: 2 };
const destination = { x: 11, y: 1, z: 3 };

test('reports wall time and simulation time separately without exporting route points or raw hardware values', () => {
    assert.deepEqual(
        getGardenAvatarFirstRouteProperties({
            attempt,
            device: { coreCount: 4, memoryGb: 8 },
            result: { status: 'completed', output: [origin, destination] },
            settledWallSeconds: 4.317,
        }),
        {
            outcome: 'route_found',
            scene_wall_ms_at_request: 4230,
            scene_simulation_ms_at_request: 1480,
            ready_to_request_ms: 1520,
            request_to_result_ms: 87,
            quality_tier: 'auto-constrained',
            reported_cores_at_most_four: true,
            reported_memory_at_most_four_gib: false,
        },
    );
});

test('preserves non-route outcomes and unknown browser capacity', () => {
    const measure = (
        result: Parameters<
            typeof getGardenAvatarFirstRouteProperties
        >[0]['result'],
    ) =>
        getGardenAvatarFirstRouteProperties({
            attempt,
            device: { memoryGb: 4 },
            result,
            settledWallSeconds: 4.4,
        });

    assert.equal(
        measure({ status: 'completed', output: [origin] }).outcome,
        'no_route',
    );
    assert.equal(measure({ status: 'canceled' }).outcome, 'canceled');
    const unavailable = measure({ status: 'unavailable', retryInMs: 5000 });
    assert.equal(unavailable.outcome, 'unavailable');
    assert.equal(unavailable.reported_cores_at_most_four, null);
    assert.equal(unavailable.reported_memory_at_most_four_gib, true);
});
