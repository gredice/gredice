import assert from 'node:assert/strict';
import test from 'node:test';
import { createCameraInteractionFrameSample } from './cameraInteractionPerformance';

test('reports wall time between rendered frames and excludes time after the interaction', () => {
    const sample = createCameraInteractionFrameSample(1_000);

    for (const timestamp of [990, 1_040, 1_056, 1_090, 1_140, 1_250]) {
        sample.recordFrame(timestamp);
    }

    assert.deepEqual(sample.summarize(1_300), {
        outcome: 'measured',
        duration_ms: 300,
        first_frame_delay_ms: 40,
        rendered_frame_count: 5,
        frame_interval_p95_ms: 110,
        slow_frame_share: 0.25,
        slow_frame_threshold_ms: 50,
    });
});

test('caps the measurement window and ignores stale or duplicate receipts', () => {
    const sample = createCameraInteractionFrameSample(1_000);

    for (const timestamp of [1_005, 1_010, 1_010, 1_009, 1_030, 3_005]) {
        sample.recordFrame(timestamp);
    }

    const result = sample.summarize(4_000);
    assert.equal(result?.duration_ms, 2_000);
    assert.equal(result?.rendered_frame_count, 3);
    assert.equal(result?.first_frame_delay_ms, 5);
    assert.equal(result?.outcome, 'insufficient_frames');
    assert.equal(result?.frame_interval_p95_ms, null);
    assert.equal(result?.slow_frame_share, null);
});

test('skips short gestures and keeps a sustained gesture that drew no frames', () => {
    const sample = createCameraInteractionFrameSample(1_000);

    assert.equal(sample.summarize(1_200), null);
    assert.deepEqual(sample.summarize(1_500), {
        outcome: 'insufficient_frames',
        duration_ms: 500,
        first_frame_delay_ms: null,
        rendered_frame_count: 0,
        frame_interval_p95_ms: null,
        slow_frame_share: null,
        slow_frame_threshold_ms: 50,
    });
});
