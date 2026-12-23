/**
 * Fenced frame cost (#5925): the real cost of a frame, CPU and GPU, timed as
 * back-to-back frames that each wait for the GPU before the next starts.
 *
 * Neither the sample window's frame intervals nor its GPU timer
 * (EXT_disjoint_timer_query) show what a frame costs the GPU: on a tiled GPU
 * behind ANGLE's Metal backend the timer brackets more than the frame and
 * moves with other GPU work, and `gl.finish()` returns before the GPU is done
 * (measured 2026-12-02: the same frame took 2.0 ms with `finish` at 1x and
 * 2.3 ms at 2x, against 10.3 ms and 16.7 ms when waiting for its pixels). A
 * 1x1 `readPixels` cannot return before the frame is drawn, so it is the
 * fence: it catches the fragment shading of thin terrain edges, whose
 * triangles leave most 2x2 pixel quads partly covered. The probe drives the
 * scene's own react-three-fiber root (`advance`), so the frame is the one
 * the game draws, including its render passes.
 *
 * The edge probe then draws the scene through Three's plain render path three
 * ways (all, terrain edges only, nothing) with the same fence, so the per-pixel
 * cost of the rim lips and grass verges shows on its own. Edge pieces are the
 * meshes whose material name carries `terrainEdgeMaterialTag`; the edge
 * material keeps a shader hook signature of its own, so static packets never
 * give the tag to a block top. The scene keeps changing while the probe runs
 * (animals arrive, the game's own loop runs between batches), so every probe
 * frame walks it afresh, hides what its condition leaves out just before it
 * draws and shows it again right after, outside the timing.
 */
// v2: the edge probe hides objects added after the fenced frames and
// subtracts what an empty frame draws from the edge counts.
// v3: the fenced frames step R3F 9's manual clock in seconds (v2 passed
// milliseconds, so every frame's `useFrame` delta was about 16.7 s).
// v4: R3F 10 has no clock. A root steps on its scheduler's timeline, in
// milliseconds, and each frame still moves it on by 1/60 s.
export const fencedFrameMeasurementMode = 'r3f-advance-readpixels-fence-v4';
/** Where R3F's scheduler keeps its one instance (`Symbol.for` of this). */
export const fiberSchedulerInstanceKey = '@pmndrs/scheduler';
export const terrainEdgeMaterialTag = ':TerrainEdge';
export const defaultFencedFrameCount = 150;
export const defaultFencedFrameWarmupCount = 30;
export const defaultEdgeProbeFrameCount = 60;

const fencedFramePath =
    '/debug/profile/game?mode=details&profile=high-target&controls=0&details=1&hud=0&debugHud=0&staticSceneCache=legacy';

/**
 * The high-target garden with the static terrain cache off, so every frame
 * draws the terrain as a camera move or a cache capture does.
 */
export const fencedFrameScenarios = [
    {
        name: 'game-high-target-low-fenced-desktop',
        path: `${fencedFramePath}&quality=low`,
        viewport: { width: 1280, height: 720 },
        dpr: 1,
        isMobile: false,
        budget: 'gameHighTarget',
        expectedQualityTier: 'low',
        fencedFrames: {},
        repeat: 3,
    },
    {
        name: 'game-high-target-high-fenced-desktop',
        path: `${fencedFramePath}&quality=high`,
        viewport: { width: 1280, height: 720 },
        dpr: 2,
        isMobile: false,
        budget: 'gameHighTarget',
        expectedQualityTier: 'high',
        fencedFrames: {},
        repeat: 3,
    },
    {
        // An emulated constrained phone, not a measured one: the low tier on
        // a 390 x 844 view with the CPU slowed 4x. The GPU is the host's.
        name: 'game-high-target-low-fenced-phone',
        path: `${fencedFramePath}&quality=low`,
        viewport: { width: 390, height: 844 },
        dpr: 1,
        isMobile: true,
        budget: 'gameHighTarget',
        expectedQualityTier: 'low',
        fencedFrames: { cpuThrottlingRate: 4 },
        highTargetFixtureVisibility: 'loaded',
        repeat: 3,
    },
];

/** Frames to fence for a scenario: its own request, else the CLI option. */
export function resolveFencedFrameRequest(scenario, optionFrameCount = 0) {
    const frames =
        scenario.fencedFrames?.frames ??
        (scenario.fencedFrames ? defaultFencedFrameCount : optionFrameCount);
    if (!Number.isInteger(frames) || frames <= 0) {
        return null;
    }
    const cpuThrottlingRate = scenario.fencedFrames?.cpuThrottlingRate ?? 1;
    return {
        cpuThrottlingRate,
        edgeProbeFrames:
            scenario.fencedFrames?.edgeProbeFrames ??
            defaultEdgeProbeFrameCount,
        frames,
        warmupFrames:
            scenario.fencedFrames?.warmupFrames ??
            defaultFencedFrameWarmupCount,
    };
}

/**
 * Init script: keeps every Three scene the page creates, through Three's
 * devtools hook, so the probe can find the react-three-fiber root.
 */
export function installFencedFrameRootTracker() {
    if (globalThis.__gameProfileFencedFrameScenes) {
        return;
    }
    const scenes = [];
    globalThis.__gameProfileFencedFrameScenes = scenes;
    const previous = globalThis.__THREE_DEVTOOLS__;
    const devtools = new EventTarget();
    devtools.addEventListener('observe', (event) => {
        if (event.detail?.isScene) {
            scenes.push(new WeakRef(event.detail));
        }
        previous?.dispatchEvent?.(
            new CustomEvent('observe', { detail: event.detail }),
        );
    });
    globalThis.__THREE_DEVTOOLS__ = devtools;
}

/** Page function: times fenced frames and the edge probe. Self-contained. */
export async function measureFencedFramesInPage({
    edgeMaterialTag,
    edgeProbeFrames,
    frames,
    schedulerInstanceKey,
    warmupFrames,
}) {
    // The garden's root is the one with the largest drawing buffer.
    let store = null;
    let largestArea = 0;
    for (const reference of globalThis.__gameProfileFencedFrameScenes ?? []) {
        const root = reference.deref()?.__r3f?.root;
        const rootState = root?.getState?.();
        const rootContext = rootState?.gl?.getContext?.();
        if (typeof rootState?.advance !== 'function' || !rootContext) continue;
        const area =
            rootContext.drawingBufferWidth * rootContext.drawingBufferHeight;
        if (area > largestArea) {
            largestArea = area;
            store = root;
        }
    }
    if (!store) {
        return { error: 'No react-three-fiber root was observed.' };
    }
    const state = store.getState();
    const timeline = globalThis[Symbol.for(schedulerInstanceKey)]?.roots?.get(
        state.internal?.rootId,
    );
    if (!Number.isFinite(timeline?.lastTickTime)) {
        return {
            error: 'The react-three-fiber root has no scheduler timeline to step.',
        };
    }
    const gl = state.gl;
    const context = gl.getContext();
    const counters = { draws: 0, triangles: 0 };
    const restore = [];
    const trianglesOf = (mode, count, instances = 1) =>
        mode === context.TRIANGLES
            ? Math.floor(count / 3) * instances
            : mode === context.TRIANGLE_STRIP || mode === context.TRIANGLE_FAN
              ? Math.max(0, count - 2) * instances
              : 0;
    const sum = (list, offset, count) => {
        let total = 0;
        for (let index = 0; index < count; index++) {
            total += list[offset + index] ?? 0;
        }
        return total;
    };
    const wrap = (target, name, triangles) => {
        const original = target?.[name];
        if (typeof original !== 'function') return;
        target[name] = function fencedFrameDraw(...args) {
            counters.draws += 1;
            counters.triangles += triangles(args);
            return original.apply(this, args);
        };
        restore.push(() => {
            target[name] = original;
        });
    };
    const prototype = Object.getPrototypeOf(context);
    wrap(prototype, 'drawArrays', ([mode, , count]) =>
        trianglesOf(mode, count),
    );
    wrap(prototype, 'drawElements', ([mode, count]) =>
        trianglesOf(mode, count),
    );
    wrap(prototype, 'drawRangeElements', ([mode, , , count]) =>
        trianglesOf(mode, count),
    );
    wrap(prototype, 'drawArraysInstanced', ([mode, , count, instances]) =>
        trianglesOf(mode, count, instances),
    );
    wrap(prototype, 'drawElementsInstanced', ([mode, count, , , instances]) =>
        trianglesOf(mode, count, instances),
    );
    const multiDraw = context.getExtension('WEBGL_multi_draw');
    wrap(
        multiDraw,
        'multiDrawArraysWEBGL',
        ([mode, , , counts, countsOffset, drawCount]) =>
            trianglesOf(mode, sum(counts, countsOffset, drawCount)),
    );
    wrap(
        multiDraw,
        'multiDrawElementsWEBGL',
        ([mode, counts, countsOffset, , , , drawCount]) =>
            trianglesOf(mode, sum(counts, countsOffset, drawCount)),
    );

    const yieldTask = () => new Promise((resolve) => setTimeout(resolve, 0));
    const pixel = new Uint8Array(4);
    // Waits for every command so far: the pixel exists only once drawn.
    const fence = () =>
        context.readPixels(
            0,
            0,
            1,
            1,
            context.RGBA,
            context.UNSIGNED_BYTE,
            pixel,
        );
    const isRenderable = (object) =>
        object.isMesh || object.isLine || object.isPoints || object.isSprite;
    const isEdge = (object) =>
        (Array.isArray(object.material)
            ? object.material
            : [object.material]
        ).some((material) => material?.name?.includes(edgeMaterialTag));
    // Objects a probe frame hid, shown again once it is drawn.
    const hidden = [];
    const showHidden = () => {
        for (const object of hidden) object.visible = true;
        hidden.length = 0;
    };
    // Walks the scene as it is now, so objects added since the last frame
    // are hidden too.
    const hideAllBut = (keep) => () => {
        state.scene.traverse((object) => {
            if (isRenderable(object) && object.visible && !keep(object)) {
                object.visible = false;
                hidden.push(object);
            }
        });
    };
    // Ten frames per task keeps every task short; frames inside a task run
    // back to back, so nothing else reaches the GPU between them. `prepare`
    // and `finish` run outside the timing.
    const timeFrames = async (
        count,
        warmup,
        renderFrame,
        { finish, prepare } = {},
    ) => {
        const times = [];
        const draws = [];
        const triangles = [];
        for (let index = 0; index < warmup + count; ) {
            for (
                let batch = 0;
                batch < 10 && index < warmup + count;
                batch++, index++
            ) {
                prepare?.();
                counters.draws = 0;
                counters.triangles = 0;
                const startedAt = performance.now();
                renderFrame();
                fence();
                const endedAt = performance.now();
                finish?.();
                if (index >= warmup) {
                    times.push(endedAt - startedAt);
                    draws.push(counters.draws);
                    triangles.push(counters.triangles);
                }
            }
            await yieldTask();
        }
        return { draws, times, triangles };
    };

    const renderPlain = () => {
        gl.setRenderTarget(null);
        gl.render(state.scene, state.camera);
    };
    try {
        // The garden's canvas is stepped by hand (frameloop "never"), in
        // milliseconds on the root's own timeline, as the game's loop does
        // (`scene/sceneRootRuntime.ts`). That loop also draws between batches
        // and sets the timeline back to its own time, so every frame steps
        // 1/60 s from wherever the root stands: a time kept here instead
        // would hand the first frame of a batch everything stepped so far.
        const frame = await timeFrames(frames, warmupFrames, () => {
            state.advance(timeline.lastTickTime + 1000 / 60);
        });
        let edgeProbe = null;
        if (edgeProbeFrames > 0) {
            let edgeMeshCount = 0;
            state.scene.traverse((object) => {
                if (isRenderable(object) && object.visible && isEdge(object))
                    edgeMeshCount += 1;
            });
            const all = await timeFrames(edgeProbeFrames, 10, renderPlain);
            const edgesOnly = await timeFrames(
                edgeProbeFrames,
                10,
                renderPlain,
                { finish: showHidden, prepare: hideAllBut(isEdge) },
            );
            const empty = await timeFrames(edgeProbeFrames, 10, renderPlain, {
                finish: showHidden,
                prepare: hideAllBut(() => false),
            });
            edgeProbe = { all, edgeMeshCount, edgesOnly, empty };
        }
        return {
            canvas: {
                height: context.drawingBufferHeight,
                width: context.drawingBufferWidth,
            },
            edgeProbe,
            frame,
        };
    } finally {
        showHidden();
        for (const undo of restore) undo();
        // Leave the scene as the game drew it.
        state.invalidate?.();
    }
}

function quantile(sorted, q) {
    if (sorted.length === 0) return null;
    return sorted[
        Math.min(
            sorted.length - 1,
            Math.max(0, Math.ceil(sorted.length * q) - 1),
        )
    ];
}

function round(value, digits = 3) {
    if (value === null || !Number.isFinite(value)) return null;
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
}

/** Median, p90 and spread of one list of fenced frame times. */
export function summarizeFrameTimes(times) {
    const sorted = [...times].sort((a, b) => a - b);
    const total = sorted.reduce((sum, value) => sum + value, 0);
    return {
        count: sorted.length,
        maxMs: round(sorted.at(-1) ?? null),
        meanMs: round(sorted.length ? total / sorted.length : null),
        medianMs: round(quantile(sorted, 0.5)),
        minMs: round(sorted[0] ?? null),
        p25Ms: round(quantile(sorted, 0.25)),
        p90Ms: round(quantile(sorted, 0.9)),
    };
}

function medianOf(values) {
    return quantile(
        [...values].sort((a, b) => a - b),
        0.5,
    );
}

/** The report entry for one scenario's raw probe result. */
export function summarizeFencedFrames(raw, request) {
    if (raw?.error) {
        return {
            error: raw.error,
            measurementMode: fencedFrameMeasurementMode,
            request,
        };
    }
    const summary = {
        canvas: raw.canvas,
        drawsPerFrame: medianOf(raw.frame.draws),
        frame: summarizeFrameTimes(raw.frame.times),
        measurementMode: fencedFrameMeasurementMode,
        request,
        trianglesPerFrame: medianOf(raw.frame.triangles),
        edgeProbe: null,
    };
    if (raw.edgeProbe) {
        const all = summarizeFrameTimes(raw.edgeProbe.all.times);
        const edgesOnly = summarizeFrameTimes(raw.edgeProbe.edgesOnly.times);
        const empty = summarizeFrameTimes(raw.edgeProbe.empty.times);
        // Whatever an empty frame still draws is not the edges'.
        const emptyDrawsPerFrame = medianOf(raw.edgeProbe.empty.draws) ?? 0;
        const emptyTrianglesPerFrame =
            medianOf(raw.edgeProbe.empty.triangles) ?? 0;
        const minusEmpty = (value, emptyValue) =>
            value === null ? null : Math.max(0, value - emptyValue);
        summary.edgeProbe = {
            all,
            edgeDrawsPerFrame: minusEmpty(
                medianOf(raw.edgeProbe.edgesOnly.draws),
                emptyDrawsPerFrame,
            ),
            edgeMeshCount: raw.edgeProbe.edgeMeshCount,
            edgeTrianglesPerFrame: minusEmpty(
                medianOf(raw.edgeProbe.edgesOnly.triangles),
                emptyTrianglesPerFrame,
            ),
            edgesOnly,
            empty,
            emptyDrawsPerFrame,
            emptyTrianglesPerFrame,
            // The edges' own cost: drawing them alone, over an empty frame.
            edgeCostMs:
                raw.edgeProbe.edgeMeshCount > 0 &&
                edgesOnly.medianMs !== null &&
                empty.medianMs !== null
                    ? round(edgesOnly.medianMs - empty.medianMs)
                    : null,
        };
    }
    return summary;
}

/** Runs the probe on a settled page, under the request's CPU throttling. */
export async function measureFencedFrames(page, cdp, request) {
    if (request.cpuThrottlingRate !== 1) {
        await cdp.send('Emulation.setCPUThrottlingRate', {
            rate: request.cpuThrottlingRate,
        });
    }
    try {
        const raw = await page.evaluate(measureFencedFramesInPage, {
            edgeMaterialTag: terrainEdgeMaterialTag,
            edgeProbeFrames: request.edgeProbeFrames,
            frames: request.frames,
            schedulerInstanceKey: fiberSchedulerInstanceKey,
            warmupFrames: request.warmupFrames,
        });
        return summarizeFencedFrames(raw, request);
    } finally {
        if (request.cpuThrottlingRate !== 1) {
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        }
    }
}

/**
 * Acceptance of a fenced frame scenario: the requested tier drew the loaded
 * high-target garden and the probe timed every frame. It replaces the
 * high-target checks, which pin the high tier at 2560 x 1440.
 */
export function evaluateFencedFrameAcceptance({
    consoleMessages = [],
    expectedQualityTier,
    fencedFrames,
    pageErrors = [],
    runtime,
}) {
    // A shader that fails to compile logs an error; a missing resource of
    // the signed-out profile page does not change what is drawn.
    const renderErrors = consoleMessages.filter(
        (message) =>
            message.type === 'error' &&
            !String(message.text).startsWith('Failed to load resource:'),
    );
    const check = (name, actual, limit, pass) => ({
        actual,
        comparison: 'equal',
        limit,
        name,
        pass,
    });
    const checks = [
        check(
            'fencedFrameQualityTier',
            runtime?.qualityTier ?? null,
            expectedQualityTier,
            runtime?.qualityTier === expectedQualityTier,
        ),
        check(
            'fencedFramePlantsLoaded',
            runtime?.generatedPlantInstanceCount ?? null,
            runtime?.generatedPlantExpectedInstanceCount ?? null,
            typeof runtime?.generatedPlantInstanceCount === 'number' &&
                runtime.generatedPlantInstanceCount > 0 &&
                runtime.generatedPlantInstanceCount ===
                    runtime.generatedPlantExpectedInstanceCount,
        ),
        check(
            'fencedFrameError',
            fencedFrames?.error ?? null,
            null,
            Boolean(fencedFrames) && !fencedFrames.error,
        ),
        check(
            'fencedFrameCount',
            fencedFrames?.frame?.count ?? null,
            fencedFrames?.request?.frames ?? null,
            fencedFrames?.frame?.count === fencedFrames?.request?.frames,
        ),
        check(
            'fencedFrameDraws',
            fencedFrames?.drawsPerFrame ?? null,
            'positive',
            (fencedFrames?.drawsPerFrame ?? 0) > 0,
        ),
        check(
            'fencedFramePageErrors',
            pageErrors.length,
            0,
            !pageErrors.length,
        ),
        check(
            'fencedFrameRenderErrors',
            renderErrors.length,
            0,
            renderErrors.length === 0,
        ),
    ];
    return { checks, pass: checks.every((entry) => entry.pass) };
}

function cell(value, digits = 2) {
    return value === null || value === undefined
        ? 'n/a'
        : typeof value === 'number'
          ? value.toFixed(digits)
          : String(value);
}

/** The "Fenced frame cost" section of the markdown report. */
export function buildFencedFrameMarkdown(scenarios) {
    const measured = scenarios.filter((scenario) => scenario.fencedFrames);
    if (measured.length === 0) {
        return [];
    }
    const lines = [
        '## Fenced frame cost',
        '',
        `Back-to-back frames of the scene's own render loop, each waiting for the GPU through a 1x1 \`readPixels\` (${fencedFrameMeasurementMode}). Unlike the GPU timer and \`gl.finish()\`, it includes all fragment work of the frame. The edge probe draws the plain scene, the terrain edge pieces alone and nothing; edge cost, draws and triangles are edges alone minus nothing.`,
        '',
        '| Scenario | Canvas | CPU throttle | Frames | Median ms | p90 ms | Min ms | Draws | Triangles | Edge meshes | Edge draws | Edge triangles | Plain all ms | Edges only ms | Empty ms | Edge cost ms |',
        '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ];
    for (const scenario of measured) {
        const fenced = scenario.fencedFrames;
        if (fenced.error) {
            lines.push(
                `| ${scenario.name} | n/a | ${cell(fenced.request?.cpuThrottlingRate, 0)} | 0 | ${fenced.error} |  |  |  |  |  |  |  |  |  |  |  |`,
            );
            continue;
        }
        const probe = fenced.edgeProbe;
        lines.push(
            `| ${scenario.name} | ${fenced.canvas.width}x${fenced.canvas.height} | ${cell(fenced.request.cpuThrottlingRate, 0)}x | ${fenced.frame.count} | ${cell(fenced.frame.medianMs)} | ${cell(fenced.frame.p90Ms)} | ${cell(fenced.frame.minMs)} | ${cell(fenced.drawsPerFrame, 0)} | ${cell(fenced.trianglesPerFrame, 0)} | ${cell(probe?.edgeMeshCount, 0)} | ${cell(probe?.edgeDrawsPerFrame, 0)} | ${cell(probe?.edgeTrianglesPerFrame, 0)} | ${cell(probe?.all.medianMs)} | ${cell(probe?.edgesOnly.medianMs)} | ${cell(probe?.empty.medianMs)} | ${cell(probe?.edgeCostMs)} |`,
        );
    }
    lines.push('');
    return lines;
}
