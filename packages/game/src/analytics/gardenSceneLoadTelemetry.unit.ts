import assert from 'node:assert/strict';
import test from 'node:test';
import type { GardenSceneLifecycleSnapshot } from '../scene/resources/gardenSceneLifecycle';
import type { GameAnalyticsProperties } from './GameAnalyticsContext';
import { GardenSceneLoadTelemetry } from './gardenSceneLoadTelemetry';

function fixture() {
    let now = 100;
    const captured: [string, GameAnalyticsProperties][] = [];
    const telemetry = new GardenSceneLoadTelemetry(
        now,
        true,
        (event, properties) => captured.push([event, properties]),
        () => now,
        () => 'attempt-1',
    );
    return {
        captured,
        telemetry,
        advanceTo: (at: number) => {
            now = at;
        },
    };
}

const rendered: GardenSceneLifecycleSnapshot = {
    gardenId: 137,
    state: 'interaction-ready',
    startedAtMs: 380,
    firstNonblankFrameMs: 70,
    interactionReadyMs: 90,
    switches: 0,
    contextLosses: 0,
    contextRestorations: 0,
};

test('startup stages share the entry clock and emit one paired result', () => {
    const { captured, telemetry, advanceTo } = fixture();
    telemetry.start();
    telemetry.start();
    advanceTo(350);
    telemetry.markDataReady(625, 'auto-constrained');
    advanceTo(450);
    telemetry.observeLifecycle({
        ...rendered,
        state: 'first-nonblank-frame',
        interactionReadyMs: null,
    });
    advanceTo(470);
    telemetry.observeLifecycle(rendered);
    telemetry.observeLifecycle({ ...rendered, gardenId: 142 });
    telemetry.finish('timeout');

    assert.deepEqual(captured, [
        [
            'game_scene_load_started',
            {
                load_attempt_id: 'attempt-1',
                renderer: 'webgl',
                avatar_enabled: true,
            },
        ],
        [
            'game_scene_load_finished',
            {
                load_attempt_id: 'attempt-1',
                renderer: 'webgl',
                avatar_enabled: true,
                outcome: 'ready',
                duration_ms: 370,
                data_ready_ms: 250,
                first_nonblank_frame_ms: 350,
                interaction_ready_ms: 370,
                quality_tier: 'auto-constrained',
                garden_size_bucket: '257_1024',
                was_hidden: false,
            },
        ],
    ]);
});

test('finishes interrupted entries without promoting an empty scene', () => {
    const { captured, telemetry, advanceTo } = fixture();
    telemetry.observeLifecycle({ ...rendered, gardenId: null });
    telemetry.markHidden();
    advanceTo(160);
    telemetry.finish('left_before_ready');
    telemetry.finish('data_error');
    telemetry.observeLifecycle(rendered);

    assert.equal(captured.length, 2);
    assert.equal(captured[1]?.[1].outcome, 'left_before_ready');
    assert.equal(captured[1]?.[1].duration_ms, 60);
    assert.equal(captured[1]?.[1].was_hidden, true);
    assert.equal(captured[1]?.[1].interaction_ready_ms, undefined);
});
