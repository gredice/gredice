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
    restartStaticOpaqueSceneCacheBenefit,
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
    staticOpaqueSceneCacheWaitCadence,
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
    probes = 3,
) {
    let next = state;
    for (let index = 0; index < probes; index += 1) {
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

/** Plays the same window twice, because a single loss only raises a doubt. */
function judge(
    state: StaticOpaqueSceneCacheBenefitState,
    frames: readonly StaticOpaqueSceneCacheBenefitFrame[],
    samples: Parameters<typeof withGpuSamples>[1],
) {
    const doubted = record(withGpuSamples(state, samples), frames);
    return record(withGpuSamples(doubted, samples), frames);
}

/**
 * Plays frames of a camera that rests for `hitsPerStop` cached frames between
 * moves. Every result arrives three frames after its frame, as from a GPU. With
 * `dueOnly` another owner times the rest, so only due hits are sampled. With
 * `risingClock` a moving camera, a capture and a probe each raise the clock of
 * the GPU threefold for the next four frames. With `waits` the browser has no
 * timer queries: the page waits for probes and due hits, never for a capture,
 * and its clock counts whole milliseconds.
 */
function play({
    dueOnly = false,
    frames,
    gpuMs = { capture: 6, hit: 2, live: 4 },
    hitsPerStop = Number.POSITIVE_INFINITY,
    onFrame,
    risingClock = false,
    waits = false,
    state = createStaticOpaqueSceneCacheBenefitState(
        waits ? staticOpaqueSceneCacheWaitCadence : undefined,
    ),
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
    waits?: boolean;
    state?: StaticOpaqueSceneCacheBenefitState;
}) {
    const late: [
        kind: StaticOpaqueSceneCacheBenefitSampleKind,
        elapsedMs: number,
        windowId: number,
    ][][] = waits ? [] : [[], [], []];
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
            kind === 'hit'
                ? !(dueOnly || waits) ||
                  isStaticOpaqueSceneCacheHitSampleDue(next)
                : kind === 'live' || !waits;
        const clock =
            risingClock && (kind === 'capture' || raisedFrames > 0) ? 3 : 1;
        raisedFrames = kind === 'hit' ? raisedFrames - 1 : 4;
        // Frames start at any point between two ticks of the clock.
        const elapsedMs = gpuMs[kind] / clock;
        const readMs = waits
            ? Math.floor(((index * 0.618) % 1) + elapsedMs)
            : elapsedMs;
        late.push(timed ? [[kind, readMs, next.windowId]] : []);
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
        const frames = [
            capture,
            ...repeat(hit, staticOpaqueSceneCacheBenefitWindowFrames - 1),
        ];
        const state = record(
            createStaticOpaqueSceneCacheBenefitState(),
            frames,
        );
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'gpu-unavailable');
        assert.equal(state.evaluations, 1);
        assert.ok((state.lastNetWorkPerFrame ?? 0) > 0);
        assert.equal(state.lastNetGpuMsPerFrame, null);
        // A single result shows that nobody else holds the timer.
        for (const kind of ['capture', 'hit', 'live'] as const) {
            const doubted = record(
                recordStaticOpaqueSceneCacheBenefitGpuSample(
                    createStaticOpaqueSceneCacheBenefitState(),
                    kind,
                    3,
                ),
                frames,
            );
            assert.equal(doubted.status, 'probing');
            assert.equal(doubted.doubted, true);
        }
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

        const losing = judge(
            createStaticOpaqueSceneCacheBenefitState(),
            frames,
            { capture: 6, hit: 4.5, live: 4 },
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
            const judgeClocks = (clocks: readonly number[]) => {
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
                for (let window = 0; window < 2; window += 1) {
                    sample('capture', 12);
                    for (const clock of clocks) {
                        sample('hit', 9 / clock);
                        sample('hit', 9 / clock);
                        sample('live', (9 * ratio) / clock);
                        sample('hit', 3);
                    }
                    for (let index = 0; index < 40; index += 1)
                        sample('hit', 9);
                    state = record(state, [capture, ...repeat(hit, 59)]);
                }
                return state.status;
            };
            assert.equal(judgeClocks([1, 1, 1, 1]), status);
            assert.equal(judgeClocks([1, 3, 3, 3]), status);
            assert.equal(judgeClocks([3, 3, 3, 3]), status);
        });
    }

    it('is not swayed by one slow frame beside a probe', () => {
        // Samples of a snowy garden at Medium: a hit before the third probe
        // took three times as long as the others.
        const judgeProbes = (
            probes: readonly (readonly [number, number])[],
        ) => {
            let state = createStaticOpaqueSceneCacheBenefitState();
            for (const [hitMs, liveMs] of probes) {
                for (const [kind, elapsedMs] of [
                    ['hit', hitMs],
                    ['hit', hitMs],
                    ['live', liveMs],
                ] as const) {
                    state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                        state,
                        kind,
                        elapsedMs,
                    );
                }
            }
            state = recordStaticOpaqueSceneCacheBenefitGpuSample(
                state,
                'capture',
                15,
            );
            return record(state, [capture, ...repeat(hit, 59)]);
        };
        const saving = [3.4, 4.3] as const;
        const costing = [4.6, 4.3] as const;
        assert.equal(
            judgeProbes([saving, saving, [9.7, 4.3], saving]).status,
            'enabled',
        );
        assert.equal(
            judgeProbes([saving, [9.7, 4.3], saving]).status,
            'enabled',
        );
        // Nor does one slow probe save a cache that costs.
        assert.equal(
            judgeProbes([costing, costing, [4.6, 12], costing]).doubted,
            true,
        );
    });

    it('takes the middle of an even number of probes', () => {
        let state = createStaticOpaqueSceneCacheBenefitState();
        // They save 2, 10, 4 and 3 ms.
        for (const liveMs of [4, 12, 6, 5]) {
            state = withGpuSamples(state, { hit: 2, live: liveMs }, 1);
        }
        assert.equal(record(state, repeat(hit, 60)).lastNetGpuMsPerFrame, 3.5);
    });

    it('forgives one losing window, but not two in a row', () => {
        const window = [capture, ...repeat(hit, 119)];
        const savings = { capture: 6, hit: 2, live: 4 };
        // The clock of the GPU fell right before a probe and rose with it.
        const hiccup = { capture: 6, hit: 12, live: 3 };
        const next = (
            state: StaticOpaqueSceneCacheBenefitState,
            samples: typeof savings,
        ) => record(withGpuSamples(state, samples), window);
        // A break of the GPU timer takes the results of the window with it.
        const interrupted = (state: StaticOpaqueSceneCacheBenefitState) =>
            record(
                invalidateStaticOpaqueSceneCacheBenefitGpuSamples(
                    record(withGpuSamples(state, savings), window.slice(0, 50)),
                ),
                window.slice(50, 60),
            );

        let state = record(
            withGpuSamples(createStaticOpaqueSceneCacheBenefitState(), hiccup),
            window.slice(0, staticOpaqueSceneCacheBenefitWindowFrames),
        );
        assert.equal(state.status, 'probing');
        assert.equal(state.evaluations, 1);
        state = record(
            withGpuSamples(state, savings),
            window.slice(0, staticOpaqueSceneCacheBenefitWindowFrames),
        );
        assert.equal(state.status, 'enabled');

        state = next(state, hiccup);
        assert.equal(state.status, 'enabled');
        assert.equal(state.reason, 'gpu-savings');
        state = next(state, savings);
        assert.equal(state.status, 'enabled');

        state = interrupted(state);
        assert.equal(state.status, 'probing');
        assert.equal(state.doubted, true);
        state = next(state, savings);
        assert.equal(state.status, 'enabled');

        state = next(next(state, hiccup), hiccup);
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'gpu-cost');
        assert.equal(
            state.disabledUntilMs,
            staticOpaqueSceneCacheBenefitCooldownMs,
        );
        // The next trial gets its second chance as well.
        state = resumeStaticOpaqueSceneCacheBenefit(
            state,
            state.disabledUntilMs,
        );
        state = record(
            withGpuSamples(state, hiccup),
            window.slice(0, staticOpaqueSceneCacheBenefitWindowFrames),
        );
        assert.equal(state.status, 'probing');
    });

    it('rejects incomplete GPU evidence even with positive modeled savings', () => {
        let state = createStaticOpaqueSceneCacheBenefitState();
        for (let window = 0; window < 2; window += 1) {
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
        }
        assert.equal(state.reason, 'gpu-unavailable');
        assert.equal(state.status, 'disabled');
    });

    it('assumes the most for a capture whose sample is still missing', () => {
        const judgeHits = (hitMs: number) =>
            judge(
                createStaticOpaqueSceneCacheBenefitState(),
                [...repeat(capture, 6), ...repeat(hit, 54)],
                { hit: hitMs, live: 4 },
            );
        // 54 hits save 108 ms, 6 captures cost at most 48 ms.
        assert.equal(judgeHits(2).status, 'enabled');
        assert.equal(judgeHits(2).lastNetGpuMsPerFrame, 1);
        assert.equal(judgeHits(3).status, 'disabled');
        assert.equal(judgeHits(3).reason, 'gpu-cost');
    });

    it('never counts a capture as a saving', () => {
        // The clock of the GPU was up from the moving camera.
        const state = judge(
            createStaticOpaqueSceneCacheBenefitState(),
            [...repeat(capture, 7), ...repeat(hit, 53)],
            { capture: 4, hit: 9, live: 9 },
        );
        assert.equal(state.status, 'disabled');
        assert.equal(state.lastNetGpuMsPerFrame, 0);
    });

    it('rejects marginal positive GPU savings before retaining large targets', () => {
        for (const samples of [
            { capture: 0.5, hit: 0.48, live: 0.5 },
            { capture: 10, hit: 9.6, live: 10 },
        ]) {
            const state = judge(
                createStaticOpaqueSceneCacheBenefitState(),
                [capture, ...repeat(hit, 59)],
                samples,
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
        const judged = record(state, [hit]);
        assert.equal(judged.evaluations, 1);
        assert.equal(judged.doubted, true);
        assert.equal(judged.lastNetGpuMsPerFrame, null);
        // A timer that keeps breaking must not keep clearing the doubt.
        assert.equal(
            invalidateStaticOpaqueSceneCacheBenefitGpuSamples(judged).doubted,
            true,
        );
    });

    it('does not amortize a capture against hits from before a disjoint result', () => {
        let state = record(createStaticOpaqueSceneCacheBenefitState(), [
            capture,
            ...repeat(hit, 58),
        ]);
        state = invalidateStaticOpaqueSceneCacheBenefitGpuSamples(state);
        state = withGpuSamples(state, { capture: 10, hit: 2, live: 4 });
        state = record(state, [capture]);
        assert.equal(state.doubted, true);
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
            frames: 400,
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
        assert.equal(churn.evaluations, admitted.evaluations);
        const ended = record(
            churn,
            repeat(
                capture,
                2 * staticOpaqueSceneCacheBenefitEnabledWindowFrames,
            ),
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

describe('static opaque scene cache benefit gate without timer queries', () => {
    it('decides by a clock that counts whole milliseconds', () => {
        for (const live of [4.4, 9.7]) {
            for (const [saved, status] of [
                [1, 'enabled'],
                [2.5, 'enabled'],
                [-1, 'disabled'],
            ] as const) {
                const state = play({
                    frames: 2_000,
                    gpuMs: { capture: 3 * live, hit: live - saved, live },
                    waits: true,
                });
                assert.equal(
                    state.status,
                    status,
                    `${saved} ms of ${live} ms: ${state.reason}`,
                );
            }
        }
    });

    it('lets the page stand still for few frames', () => {
        let admittedFrames = 0;
        let waits = 0;
        const state = play({
            frames: 3_000,
            onFrame: (_, { admitted, timed }) => {
                admittedFrames += admitted ? 1 : 0;
                waits += timed ? 1 : 0;
            },
            waits: true,
        });
        assert.equal(state.status, 'enabled');
        // It decides within three seconds at 30 FPS, and then keeps checking.
        assert.ok(admittedFrames > 2_900);
        assert.ok(state.evaluations >= 4);
        // Two hits and a probe, seven times at first and then every 120 frames.
        assert.ok(waits <= 3 * (7 + 3_000 / 120));
    });

    it('is admitted and stays on however long the camera stops', () => {
        // A full garden at Medium, on a GPU that takes half as long again.
        const gpuMs = { capture: 14, hit: 3, live: 8 };
        for (let hitsPerStop = 3; hitsPerStop <= 500; hitsPerStop += 1) {
            const { evaluations, reason, status } = play({
                frames: 1_000,
                gpuMs,
                hitsPerStop,
                waits: true,
            });
            assert.equal(
                status,
                'enabled',
                `${reason} with ${hitsPerStop} hits per stop`,
            );
            assert.equal(evaluations, 2);
        }
    });

    it('turns off when captures it cannot time cost more than the hits save', () => {
        // Four hits save 8 ms, a capture counts as 12 ms on top of a draw.
        const state = play({
            frames: 1_000,
            gpuMs: { capture: 20, hit: 6, live: 8 },
            hitsPerStop: 4,
            waits: true,
        });
        assert.equal(state.status, 'disabled');
        assert.equal(state.reason, 'gpu-cost');
    });

    it('keeps its rhythm when a trial starts again', () => {
        const lost = play({
            frames: 2_000,
            gpuMs: { capture: 12, hit: 5, live: 4 },
            waits: true,
        });
        assert.equal(lost.status, 'disabled');
        for (const state of [
            restartStaticOpaqueSceneCacheBenefit(lost),
            resumeStaticOpaqueSceneCacheBenefit(lost, lost.disabledUntilMs),
        ]) {
            assert.equal(state.status, 'probing');
            assert.equal(state.cadence, staticOpaqueSceneCacheWaitCadence);
        }
    });
});
