import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    createStaticOpaqueSceneCacheBenefitState,
    estimateStaticOpaqueSceneCacheFrameWorkSavings,
    invalidateStaticOpaqueSceneCacheBenefitGpuSamples,
    isStaticOpaqueSceneCacheBenefitAllowed,
    isStaticOpaqueSceneCacheHitSampleDue,
    recordStaticOpaqueSceneCacheBenefitFrame,
    recordStaticOpaqueSceneCacheBenefitGpuSample,
    recordStaticOpaqueSceneCacheLiveProbe,
    resumeStaticOpaqueSceneCacheBenefit,
    type StaticOpaqueSceneCacheBenefitFrame,
    type StaticOpaqueSceneCacheBenefitSampleKind,
    type StaticOpaqueSceneCacheBenefitState,
    shouldProbeStaticOpaqueSceneCacheLive,
    staticOpaqueSceneCacheBenefitCooldownMs,
    staticOpaqueSceneCacheBenefitEnabledWindowFrames,
    staticOpaqueSceneCacheBenefitMaximumCooldownMs,
    staticOpaqueSceneCacheBenefitWindowCaptures,
    staticOpaqueSceneCacheBenefitWindowFrames,
} from './staticOpaqueSceneCacheBenefit';

const capture = {
    action: 'capture',
    capturePasses: 2,
    staticSubmissions: 40,
    staticTriangles: 80_000,
} satisfies StaticOpaqueSceneCacheBenefitFrame;
const hit = {
    action: 'hit',
    staticSubmissions: 40,
    staticTriangles: 80_000,
} satisfies StaticOpaqueSceneCacheBenefitFrame;

function record(
    state: StaticOpaqueSceneCacheBenefitState,
    frames: readonly StaticOpaqueSceneCacheBenefitFrame[],
    nowMs = 0,
) {
    let next = state;
    for (const frame of frames) {
        next = recordStaticOpaqueSceneCacheBenefitFrame(next, frame, nowMs);
    }
    return next;
}

function repeat<T>(value: T, count: number) {
    return Array.from({ length: count }, () => value);
}

function withGpuSamples(
    state: StaticOpaqueSceneCacheBenefitState,
    samples: { capture?: number; hit: number; live: number },
) {
    let next = state;
    for (let index = 0; index < 3; index += 1) {
        next = recordStaticOpaqueSceneCacheBenefitGpuSample(
            next,
            'hit',
            samples.hit,
        );
        next = recordStaticOpaqueSceneCacheBenefitGpuSample(
            next,
            'live',
            samples.live,
        );
    }
    if (samples.capture !== undefined) {
        next = recordStaticOpaqueSceneCacheBenefitGpuSample(
            next,
            'capture',
            samples.capture,
        );
    }
    return next;
}

/**
 * Plays frames of a camera that rests for `hitsPerStop` cached frames between
 * moves. Every result arrives three frames after its frame, as from a GPU. With
 * `dueOnly` another owner times the rest, so only due hits are sampled. With
 * `risingClock` a moving camera, a capture and a probe each raise the clock of
 * the GPU threefold for the next four frames.
 */
function play({
    dueOnly = false,
    frames,
    gpuMs = { capture: 6, hit: 2, live: 4 },
    hitsPerStop = Number.POSITIVE_INFINITY,
    onFrame,
    risingClock = false,
    state = createStaticOpaqueSceneCacheBenefitState(),
}: {
    dueOnly?: boolean;
    frames: number;
    gpuMs?: Record<StaticOpaqueSceneCacheBenefitSampleKind, number>;
    hitsPerStop?: number;
    onFrame?: (
        state: StaticOpaqueSceneCacheBenefitState,
        frame: { admitted: boolean; index: number; timed: boolean },
    ) => void;
    risingClock?: boolean;
    state?: StaticOpaqueSceneCacheBenefitState;
}) {
    const late: [
        kind: StaticOpaqueSceneCacheBenefitSampleKind,
        elapsedMs: number,
        windowId: number,
    ][][] = [[], [], []];
    let next = state;
    let hitsLeft = 0;
    let raisedFrames = 0;
    for (let index = 0; index < frames; index += 1) {
        for (const [kind, elapsedMs, windowId] of late.shift() ?? []) {
            next = recordStaticOpaqueSceneCacheBenefitGpuSample(
                next,
                kind,
                elapsedMs,
                windowId,
            );
        }
        const admitted = next.status === 'enabled';
        const kind =
            hitsLeft === 0
                ? 'capture'
                : shouldProbeStaticOpaqueSceneCacheLive(next, true)
                  ? 'live'
                  : 'hit';
        const timed =
            kind !== 'hit' ||
            !dueOnly ||
            isStaticOpaqueSceneCacheHitSampleDue(next);
        const clock =
            risingClock && (kind === 'capture' || raisedFrames > 0) ? 3 : 1;
        raisedFrames = kind === 'hit' ? raisedFrames - 1 : 4;
        late.push(timed ? [[kind, gpuMs[kind] / clock, next.windowId]] : []);
        hitsLeft = kind === 'capture' ? hitsPerStop : hitsLeft - 1;
        next =
            kind === 'live'
                ? recordStaticOpaqueSceneCacheLiveProbe(next)
                : recordStaticOpaqueSceneCacheBenefitFrame(
                      next,
                      kind === 'capture' ? capture : hit,
                      index,
                  );
        onFrame?.(next, { admitted, index, timed });
        if (next.status === 'disabled') break;
    }
    return next;
}

describe('static opaque scene cache work model', () => {
    it('credits hits and charges captures against live rendering', () => {
        // 40 submissions + 8 triangle units + 2 full-screen units.
        assert.equal(estimateStaticOpaqueSceneCacheFrameWorkSavings(hit), 48);
        assert.equal(
            estimateStaticOpaqueSceneCacheFrameWorkSavings(capture),
            -52,
        );
        assert.equal(
            estimateStaticOpaqueSceneCacheFrameWorkSavings({
                ...capture,
                capturePasses: 1,
            }),
            -2,
        );
        assert.equal(
            estimateStaticOpaqueSceneCacheFrameWorkSavings({
                action: 'hit',
                staticSubmissions: 0,
                staticTriangles: 0,
            }),
            0,
        );
    });
});

describe('static opaque scene cache benefit gate', () => {
    it('keeps probing until a full window is observed', () => {
        const state = record(createStaticOpaqueSceneCacheBenefitState(), [
            capture,
            ...repeat(hit, 10),
        ]);
        assert.equal(state.status, 'probing');
        assert.equal(state.reason, 'warming-up');
        assert.equal(state.evaluations, 0);
    });

    it('ends the bounded probe without measured GPU clearance', () => {
        const state = record(createStaticOpaqueSceneCacheBenefitState(), [
            capture,
            ...repeat(hit, staticOpaqueSceneCacheBenefitWindowFrames - 1),
        ]);
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'gpu-unavailable');
        assert.equal(state.evaluations, 1);
        assert.ok((state.lastNetWorkPerFrame ?? 0) > 0);
        assert.equal(state.lastNetGpuMsPerFrame, null);
    });

    it('disables capture churn early and releases it after a cooldown', () => {
        const state = record(
            createStaticOpaqueSceneCacheBenefitState(),
            repeat(capture, staticOpaqueSceneCacheBenefitWindowCaptures),
            1_000,
        );
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'work-cost');
        assert.equal(
            state.disabledUntilMs,
            1_000 + staticOpaqueSceneCacheBenefitCooldownMs,
        );
        assert.equal(
            isStaticOpaqueSceneCacheBenefitAllowed(state, 1_000),
            false,
        );
        assert.equal(resumeStaticOpaqueSceneCacheBenefit(state, 2_000), state);
        assert.equal(
            record(state, [hit], 2_000),
            state,
            'disabled gates ignore frames',
        );

        const resumed = resumeStaticOpaqueSceneCacheBenefit(
            state,
            state.disabledUntilMs,
        );
        assert.equal(resumed.status, 'probing');
        assert.equal(resumed.consecutiveLosses, 1);
        assert.equal(
            isStaticOpaqueSceneCacheBenefitAllowed(
                resumed,
                state.disabledUntilMs,
            ),
            true,
        );
    });

    it('doubles the cooldown for consecutive losses up to a cap', () => {
        let state = createStaticOpaqueSceneCacheBenefitState();
        const cooldowns: number[] = [];
        let nowMs = 0;
        for (let loss = 0; loss < 6; loss += 1) {
            state = record(
                state,
                repeat(capture, staticOpaqueSceneCacheBenefitWindowCaptures),
                nowMs,
            );
            cooldowns.push(state.disabledUntilMs - nowMs);
            nowMs = state.disabledUntilMs;
            state = resumeStaticOpaqueSceneCacheBenefit(state, nowMs);
        }
        assert.deepEqual(cooldowns, [
            30_000,
            60_000,
            120_000,
            240_000,
            staticOpaqueSceneCacheBenefitMaximumCooldownMs,
            staticOpaqueSceneCacheBenefitMaximumCooldownMs,
        ]);

        const recovered = record(
            withGpuSamples(state, { capture: 6, hit: 2, live: 4 }),
            [
                capture,
                ...repeat(hit, staticOpaqueSceneCacheBenefitWindowFrames - 1),
            ],
        );
        assert.equal(recovered.status, 'enabled');
        assert.equal(recovered.consecutiveLosses, 0);
    });

    it('prefers measured GPU time over the work model', () => {
        const frames = [
            capture,
            ...repeat(hit, staticOpaqueSceneCacheBenefitWindowFrames - 1),
        ];
        const saving = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 6,
                hit: 2,
                live: 4,
            }),
            frames,
        );
        assert.equal(saving.status, 'enabled');
        assert.equal(saving.reason, 'gpu-savings');
        // (59 hits * 2 ms - 1 capture * 2 ms) / 60 frames.
        assert.ok(
            Math.abs((saving.lastNetGpuMsPerFrame ?? 0) - 116 / 60) < 1e-9,
        );

        const losing = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 6,
                hit: 4.5,
                live: 4,
            }),
            frames,
        );
        assert.equal(losing.status, 'disabled');
        assert.equal(losing.reason, 'gpu-cost');
        assert.ok((losing.lastNetWorkPerFrame ?? 0) > 0);
    });

    for (const { name, status, ratio } of [
        { name: 'keeps a cache that saves', ratio: 1.5, status: 'enabled' },
        { name: 'drops one that costs', ratio: 0.9, status: 'disabled' },
    ]) {
        it(`${name} whatever the clock of the GPU does`, () => {
            // Every live frame raises the clock threefold for some frames. The
            // rest of the hits run at the resting clock.
            const judge = (clocks: readonly number[]) => {
                let state = createStaticOpaqueSceneCacheBenefitState();
                const sample = (
                    kind: StaticOpaqueSceneCacheBenefitSampleKind,
                    elapsedMs: number,
                ) => {
                    state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                        state,
                        kind,
                        elapsedMs,
                    );
                };
                sample('capture', 12);
                for (const clock of clocks) {
                    sample('hit', 9 / clock);
                    sample('hit', 9 / clock);
                    sample('live', (9 * ratio) / clock);
                    sample('hit', 3);
                }
                for (let index = 0; index < 40; index += 1) sample('hit', 9);
                return record(state, [capture, ...repeat(hit, 59)]).status;
            };
            assert.equal(judge([1, 1, 1, 1]), status);
            assert.equal(judge([1, 3, 3, 3]), status);
            assert.equal(judge([3, 3, 3, 3]), status);
        });
    }

    it('rejects incomplete GPU evidence even with positive modeled savings', () => {
        let state = createStaticOpaqueSceneCacheBenefitState();
        // Three probes, but the first one has no hit since the capture to
        // compare it with.
        for (const [kind, elapsedMs] of [
            ['hit', 2],
            ['capture', 6],
            ['live', 4],
            ['hit', 2],
            ['live', 4],
            ['hit', 2],
            ['live', 4],
        ] as const) {
            state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                state,
                kind,
                elapsedMs,
            );
        }
        state = record(state, [
            capture,
            ...repeat(hit, staticOpaqueSceneCacheBenefitWindowFrames - 1),
        ]);
        assert.equal(state.reason, 'gpu-unavailable');
        assert.equal(state.status, 'disabled');
    });

    it('assumes the most for a capture whose sample is still missing', () => {
        const judge = (hitMs: number) =>
            record(
                withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                    hit: hitMs,
                    live: 4,
                }),
                [...repeat(capture, 6), ...repeat(hit, 54)],
            );
        // 54 hits save 108 ms, 6 captures cost at most 48 ms.
        assert.equal(judge(2).status, 'enabled');
        assert.equal(judge(2).lastNetGpuMsPerFrame, 1);
        assert.equal(judge(3).status, 'disabled');
        assert.equal(judge(3).reason, 'gpu-cost');
    });

    it('never counts a capture as a saving', () => {
        // The clock of the GPU was up from the moving camera.
        const state = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 4,
                hit: 9,
                live: 9,
            }),
            [...repeat(capture, 7), ...repeat(hit, 53)],
        );
        assert.equal(state.status, 'disabled');
        assert.equal(state.lastNetGpuMsPerFrame, 0);
    });

    it('rejects marginal positive GPU savings before retaining large targets', () => {
        for (const samples of [
            { capture: 0.5, hit: 0.48, live: 0.5 },
            { capture: 10, hit: 9.6, live: 10 },
        ]) {
            const state = record(
                withGpuSamples(
                    createStaticOpaqueSceneCacheBenefitState(),
                    samples,
                ),
                [capture, ...repeat(hit, 59)],
            );
            assert.ok((state.lastNetGpuMsPerFrame ?? 0) > 0);
            assert.equal(state.status, 'disabled');
            assert.equal(state.reason, 'gpu-cost');
        }
    });

    it('ignores late samples from an earlier evaluation window', () => {
        const state = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 6,
                hit: 2,
                live: 4,
            }),
            [
                capture,
                ...repeat(hit, staticOpaqueSceneCacheBenefitWindowFrames - 1),
            ],
        );
        assert.equal(state.windowId, 1);
        assert.equal(
            recordStaticOpaqueSceneCacheBenefitGpuSample(
                state,
                'capture',
                1,
                0,
            ),
            state,
        );
        assert.equal(
            recordStaticOpaqueSceneCacheBenefitGpuSample(state, 'hit', 1, 1)
                .window.hitGpuMs.length,
            1,
        );
    });

    it('disjoint invalidation drops measured evidence without extending the probe', () => {
        const before = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 6,
                hit: 2,
                live: 4,
            }),
            [capture, ...repeat(hit, 58)],
        );
        const state = invalidateStaticOpaqueSceneCacheBenefitGpuSamples(before);
        assert.equal(state.window.hits, 58);
        assert.equal(state.window.liveGpuMs.length, 0);
        assert.equal(state.window.gpuHits, 0);
        assert.equal(state.windowId, before.windowId + 1);
        assert.equal(record(state, [hit]).reason, 'gpu-unavailable');
    });

    it('does not amortize a capture against hits from before a disjoint result', () => {
        let state = record(createStaticOpaqueSceneCacheBenefitState(), [
            capture,
            ...repeat(hit, 58),
        ]);
        state = invalidateStaticOpaqueSceneCacheBenefitGpuSamples(state);
        state = withGpuSamples(state, { capture: 10, hit: 2, live: 4 });
        state = record(state, [capture]);
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'gpu-cost');
        assert.equal(state.lastNetGpuMsPerFrame, -6);
    });

    it('bounds samples even while a render cannot record a cache frame', () => {
        let state = createStaticOpaqueSceneCacheBenefitState();
        for (let index = 0; index < 1_000; index += 1) {
            state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                state,
                'live',
                1,
            );
        }
        assert.equal(
            state.window.liveGpuMs.length,
            staticOpaqueSceneCacheBenefitWindowFrames,
        );
    });

    it('ignores invalid GPU samples', () => {
        const state = createStaticOpaqueSceneCacheBenefitState();
        assert.equal(
            recordStaticOpaqueSceneCacheBenefitGpuSample(state, 'hit', -1),
            state,
        );
        assert.equal(
            recordStaticOpaqueSceneCacheBenefitGpuSample(
                state,
                'hit',
                Number.NaN,
            ),
            state,
        );
    });

    it('schedules live probes only with GPU timing', () => {
        let state = record(createStaticOpaqueSceneCacheBenefitState(), [
            capture,
            ...repeat(hit, 4),
        ]);
        assert.equal(
            shouldProbeStaticOpaqueSceneCacheLive(state, false),
            false,
        );
        assert.equal(shouldProbeStaticOpaqueSceneCacheLive(state, true), true);

        state = recordStaticOpaqueSceneCacheLiveProbe(state);
        assert.equal(shouldProbeStaticOpaqueSceneCacheLive(state, true), false);

        state = withGpuSamples(state, { hit: 2, live: 4 });
        state = record(state, repeat(hit, 4));
        assert.equal(
            shouldProbeStaticOpaqueSceneCacheLive(state, true),
            false,
            'enough live samples switch to the slower probe interval',
        );
        state = record(state, repeat(hit, 26));
        assert.equal(shouldProbeStaticOpaqueSceneCacheLive(state, true), true);

        state = record(state, [capture, hit]);
        assert.equal(shouldProbeStaticOpaqueSceneCacheLive(state, true), false);
        state = record(state, [hit]);
        assert.equal(
            shouldProbeStaticOpaqueSceneCacheLive(state, true),
            true,
            'a capture puts off the next probe by two hits',
        );
    });

    it('keeps admitted probes spaced across windows without a repeated bootstrap burst', () => {
        let state = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 6,
                hit: 2,
                live: 4,
            }),
            [capture, ...repeat(hit, 59)],
        );
        const actions: string[] = [];
        for (let frame = 0; frame < 360; frame += 1) {
            if (shouldProbeStaticOpaqueSceneCacheLive(state, true)) {
                actions.push('live');
                state = recordStaticOpaqueSceneCacheLiveProbe(state);
                state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                    state,
                    'live',
                    4,
                );
            } else {
                actions.push('hit');
                state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                    state,
                    'hit',
                    2,
                );
                state = recordStaticOpaqueSceneCacheBenefitFrame(
                    state,
                    hit,
                    frame,
                );
            }
            assert.equal(state.status, 'enabled');
        }
        assert.ok(state.evaluations >= 3);
        for (let start = 0; start + 150 <= actions.length; start += 1) {
            assert.ok(
                actions
                    .slice(start, start + 150)
                    .filter((action) => action === 'live').length <= 5,
            );
        }
    });

    it('is admitted and kept on the few samples it may take from another timer', () => {
        // Another owner times every frame. The cache times captures, probes and
        // the hits that are due.
        let interrupted = 0;
        let admittedFrames = 0;
        const state = play({
            dueOnly: true,
            frames: 700,
            onFrame: (_, { admitted, timed }) => {
                if (!admitted) return;
                admittedFrames += 1;
                interrupted += timed ? 1 : 0;
            },
        });
        assert.equal(state.status, 'enabled');
        assert.ok(state.evaluations >= 5);
        assert.ok(admittedFrames > 600);
        assert.ok(interrupted / admittedFrames < 0.11);
    });

    for (const dueOnly of [false, true]) {
        for (const hitsPerStop of [3, 8, 20, 100]) {
            it(`stays on while the camera stops for ${hitsPerStop} hits at a time${dueOnly ? ' beside another timer' : ''}`, () => {
                const state = play({ dueOnly, frames: 1_500, hitsPerStop });
                assert.equal(state.status, 'enabled', state.reason);
                assert.ok(state.evaluations >= 10);
                assert.ok((state.lastNetGpuMsPerFrame ?? 0) > 0);
            });
        }
    }

    it('stays on wherever a capture falls between two probes', () => {
        for (let hitsPerStop = 3; hitsPerStop <= 200; hitsPerStop += 1) {
            for (const dueOnly of [false, true]) {
                const { reason, status } = play({
                    dueOnly,
                    frames: 1_500,
                    gpuMs: { capture: 12, hit: 6, live: 9 },
                    hitsPerStop,
                    risingClock: true,
                });
                assert.equal(
                    status,
                    'enabled',
                    `${reason} with ${hitsPerStop} hits per stop`,
                );
            }
        }
    });

    it('turns off when the captures of a moving camera cost more than its hits save', () => {
        const gpuMs = { capture: 9, hit: 3, live: 4 };
        const still = play({ frames: 60, gpuMs });
        assert.equal(still.status, 'probing');
        const admitted = play({ frames: 70, gpuMs });
        assert.equal(admitted.status, 'enabled');

        // Four hits save 4 ms between captures that cost 5 ms more than a draw.
        const moving = play({
            frames: 200,
            gpuMs,
            hitsPerStop: 4,
            state: admitted,
        });
        assert.equal(moving.status, 'disabled');
        assert.equal(moving.reason, 'gpu-cost');
    });

    it('ends the trial of a camera that never rests', () => {
        let captures = 0;
        const state = play({
            frames: 200,
            hitsPerStop: 1,
            onFrame: (next) => {
                captures = Math.max(captures, next.window.captures);
            },
        });
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'work-cost');
        assert.equal(captures, staticOpaqueSceneCacheBenefitWindowCaptures - 1);
    });

    it('waits for the samples of an admitted window, but no longer than the window', () => {
        const admitted = play({ frames: 70 });
        assert.equal(admitted.status, 'enabled');
        const churn = record(
            admitted,
            repeat(capture, staticOpaqueSceneCacheBenefitWindowCaptures),
        );
        assert.equal(churn.status, 'enabled');
        const ended = record(
            churn,
            repeat(capture, staticOpaqueSceneCacheBenefitEnabledWindowFrames),
        );
        assert.equal(ended.status, 'disabled');
        assert.equal(ended.reason, 'work-cost');
    });

    it('bounds admitted evidence and judges it after enough spaced live probes', () => {
        let state = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), {
                capture: 6,
                hit: 2,
                live: 4,
            }),
            [capture, ...repeat(hit, 59)],
        );
        for (let index = 0; index < 1_000; index += 1)
            state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                state,
                'hit',
                2,
            );
        assert.equal(state.window.hitGpuMs.length, 2);
        state = withGpuSamples(state, { hit: 2, live: 4 });
        state = record(
            state,
            repeat(hit, staticOpaqueSceneCacheBenefitEnabledWindowFrames - 1),
        );
        assert.equal(state.evaluations, 1);
        state = record(state, [hit]);
        assert.equal(state.evaluations, 2);
        assert.equal(state.status, 'enabled');
    });
});
