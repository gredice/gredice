import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import {
    activityPixelRoles,
    compareActivityPixels,
    verifyActivityRestored,
} from './activity-pixels.mjs';
import { installActivityWitness } from './activity-witness.mjs';
import { installSceneProbe } from './garden-fixture.mjs';
import {
    installOpaqueGpuProbe,
    prepareOpaqueBenchmark,
} from './opaque-browser-probe.mjs';

const [origin, outputPath, ...flags] = process.argv.slice(2);
assert(
    origin && outputPath,
    'Usage: node opaque-benchmark.mjs <Garden URL> <output> [--smoke|--visual-only]',
);
const output = resolve(outputPath);
const smoke = flags.includes('--smoke');
const activity = flags.includes('--activity');
const visualOnly = flags.includes('--visual-only');
assert(!(smoke && visualOnly), 'Choose smoke or visual-only');
const require = createRequire(
    new URL('../../../../apps/garden/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');
const sharp = require('sharp');

const fixture = new URL(
    '/debug/profile/game?mode=details&profile=dense&quality=medium&controls=1&cameraProfile=1&fixedTimeSeconds=0&staticSceneCache=legacy',
    origin,
);
if (activity) {
    fixture.searchParams.set('activity', 'fauna-effects');
    fixture.searchParams.set('activityClock', 'stepped');
}
const canvasSelector = 'canvas[data-garden-opaque-preview]';
const backends = ['webgl', 'webgpu'];
const launch = [
    '--use-gl=angle',
    '--use-angle=metal',
    '--enable-unsafe-webgpu',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
];
const viewport = { width: 1280, height: 720 };
const browser = await chromium.launch({ args: launch });

const stats = (samples) => {
    const values = [...samples].sort((a, b) => a - b);
    const quantile = (q) =>
        values[Math.max(0, Math.ceil(values.length * q) - 1)] ?? null;
    return { n: values.length, p50: quantile(0.5), p95: quantile(0.95) };
};
const intervals = (values) =>
    values.slice(1).map((value, index) => value - values[index]);
const metrics = (result) =>
    Object.fromEntries(result.metrics.map(({ name, value }) => [name, value]));
const write = async (name, data) =>
    writeFile(join(output, name), `${JSON.stringify(data, null, 2)}\n`);

function gpuTimes(window) {
    const passTimes = {};
    const byFrame = new Map();
    const webgl = window.webgl.disjoint ? [] : window.webgl.samples;
    for (const sample of window.webgpu.samples) {
        if (sample.ns < 0 || BigInt(sample.beginNs) === 0n) continue;
        passTimes[sample.scope] ??= [];
        passTimes[sample.scope].push(sample.ns / 1e6);
        if (!byFrame.has(sample.frame)) byFrame.set(sample.frame, []);
        byFrame.get(sample.frame).push(sample);
    }
    const sums = [];
    const spans = [];
    for (const [index, samples] of byFrame) {
        // Only summarize full measured frames that reached the output canvas.
        const frame = window.frames[index];
        if (frame.gpuPasses !== samples.length || frame.gpuSubmittedAt === null)
            continue;
        sums.push(samples.reduce((sum, item) => sum + item.ns, 0) / 1e6);
        const first = samples.reduce(
            (best, item) =>
                BigInt(item.beginNs) < best ? BigInt(item.beginNs) : best,
            BigInt(samples[0].beginNs),
        );
        const last = samples.reduce(
            (best, item) =>
                BigInt(item.endNs) > best ? BigInt(item.endNs) : best,
            0n,
        );
        spans.push(Number(last - first) / 1e6);
    }
    return {
        glRenderElapsedMs: stats(webgl.map(({ ns }) => ns / 1e6)),
        gpuPassMs: Object.fromEntries(
            Object.entries(passTimes).map(([scope, elapsed]) => [
                scope,
                stats(elapsed),
            ]),
        ),
        gpuPassSumMs: stats(sums),
        gpuTimestampSpanMs: stats(spans),
        webglAvailable: window.webgl.available,
        webglDisjoint: window.webgl.disjoint,
        webglPending: window.webgl.pending,
        webgpuAvailable: window.webgpu.available,
        webgpuUntrackedPasses: window.webgpu.untracked,
    };
}
function summarize(backend, window, cpu, before, after) {
    const { frames, commands } = window;
    const submits = frames
        .map(({ glSubmittedAt, gpuSubmittedAt }) =>
            backend === 'webgpu' ? gpuSubmittedAt : glSubmittedAt,
        )
        .filter((value) => value !== null);
    assert(submits.length > 10, `${backend} recorded too few rendered frames`);
    const windowMs = commands.at(-1).timestamp - commands[0].timestamp;
    const missedReceipts =
        after.runtime?.missedFrameReceiptCount -
        before.runtime?.missedFrameReceiptCount;
    return {
        windowMs,
        submittedFps: (submits.length * 1000) / windowMs,
        submissionIntervalMs: stats(intervals(submits)),
        inputRafIntervalMs: stats(
            intervals(commands.map(({ timestamp }) => timestamp)),
        ),
        mainThreadTaskCpuMs:
            (cpu.after.TaskDuration - cpu.before.TaskDuration) * 1000,
        mainThreadTaskCpuMsPerFrame:
            ((cpu.after.TaskDuration - cpu.before.TaskDuration) * 1000) /
            submits.length,
        sceneCallbackWallMs: stats(
            frames.map(({ beganAt, endedAt }) => endedAt - beganAt),
        ),
        webglRenderWallMs: stats(
            frames
                .filter((frame) => frame.glRenders)
                .map((frame) => frame.glRenderMs),
        ),
        webgpuCanvasAcquireToSubmitWallMs: stats(
            frames
                .filter(
                    (frame) =>
                        frame.gpuSubmittedAt !== null &&
                        frame.gpuEncodeStart !== null,
                )
                .map((frame) => frame.gpuSubmittedAt - frame.gpuEncodeStart),
        ),
        glRenderCalls: frames.reduce((sum, frame) => sum + frame.glRenders, 0),
        allWebglCalls: window.webglCalls,
        sourceWebglCalls: window.sourceWebglCalls,
        gpuQueueSubmissions: frames.reduce(
            (sum, frame) => sum + frame.gpuQueueSubmissions,
            0,
        ),
        sceneCallbacks: frames.length,
        frameSubmissions: submits.length,
        missedReceipts: Number.isFinite(missedReceipts) ? missedReceipts : null,
        gpu: gpuTimes(window),
    };
}

async function newFixture(
    backend,
    { timing, disableWebGpu = false, live = false } = {},
) {
    const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const errors = [];
    const warnings = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'warning' || message.type() === 'error')
            warnings.push(message.text());
    });
    try {
        await page.addInitScript(installSceneProbe);
        await page.addInitScript(installOpaqueGpuProbe, {
            timing,
            disableWebGpu,
        });
        const target = new URL(fixture);
        if (live) target.searchParams.delete('activityClock');
        if (backend) target.searchParams.set('renderer', `${backend}-opaque`);
        assert(
            (
                await page.goto(target.href, { waitUntil: 'domcontentloaded' })
            )?.ok(),
            'Profile route failed',
        );
        await page.waitForFunction(
            (mode) => {
                const profile = globalThis.__grediceGameProfile;
                const root = globalThis.gardenRoot?.();
                const status = root?.gl.domElement.dataset.gardenOpaqueRenderer;
                return (
                    profile?.profileGardenStackCount === 625 &&
                    profile.profileGardenBlockCount === 661 &&
                    profile.gameCameraSnapshot &&
                    root &&
                    (!mode || status === mode || status === 'webgl-fallback')
                );
            },
            backend,
            { timeout: 45_000 },
        );
        return { context, page, errors, warnings };
    } catch (error) {
        await context.close();
        throw error;
    }
}

function assertActive(state, backend) {
    assert.equal(
        state.backend,
        backend,
        state.fallback ?? 'Unexpected opaque renderer',
    );
    assert(state.meshes > 0, 'No meshes in opaque projection');
    assert(
        state.census?.texturedMeshes > 0,
        'No textured meshes in projection',
    );
    assert(state.census?.terrainMeshes > 0, 'No terrain meshes in projection');
    assert(state.shadowLightCount > 0, 'No shadow lights in projection');
    assert(state.outputVisible, 'Opaque output canvas not visible');
    assert.deepEqual(state.population, [625, 661]);
    if (process.env.GARDEN_BENCH_REVISION) {
        assert.equal(
            state.route.gameProfileSourceCommit,
            process.env.GARDEN_BENCH_REVISION,
        );
        assert.equal(state.route.gameProfileSourceDirty, 'false');
    }
    assert.deepEqual(state.viewport, [viewport.width, viewport.height]);
    assert.deepEqual(state.backing, [viewport.width, viewport.height]);
    assert.equal(state.dpr, 1);
    assert.match(state.glRenderer, /ANGLE Metal Renderer: Apple M/);
    if (backend === 'webgpu') {
        assert.equal(state.adapter?.vendor, 'apple');
        assert.notEqual(state.adapter?.isFallbackAdapter, true);
    }
}

async function capture(backend, mode, round) {
    const timing = mode === 'gpu' || mode === 'shadow-gpu';
    const { context, page, errors, warnings } = await newFixture(backend, {
        timing,
    });
    let result;
    try {
        // Wait for terrain packet compilation after the profile's initial receipt.
        await page.waitForTimeout(smoke ? 1600 : 3500);
        await page.evaluate(prepareOpaqueBenchmark, { timing, activity });
        const initial = await page.evaluate(() =>
            gardenOpaqueBenchmark.waitForStableProjection(),
        );
        assertActive(initial, backend);
        const seek = async (step) => {
            await page.evaluate(
                (step) =>
                    window.dispatchEvent(
                        new CustomEvent('gredice:profile-activity-advance', {
                            detail: step,
                        }),
                    ),
                step,
            );
            await page.waitForFunction(
                (wanted) =>
                    Number(
                        gardenRoot().gl.domElement.dataset.gardenActivityStep,
                    ) === wanted,
                step,
            );
        };
        if (activity) {
            await page.waitForFunction(
                () =>
                    gardenRoot().gl.domElement.dataset.gardenActivityReady ===
                    'true',
            );
            await seek(72);
        }
        result = {
            backend,
            mode,
            round,
            initial,
            before: initial,
            errors,
            warnings,
        };
        if (mode === 'visual') {
            if (activity) await page.evaluate(installActivityWitness);
            result.views = {};
            for (const [name, pose] of Object.entries({
                settled: { phase: null },
                moved: { phase: 0.21 },
                refreshed: { phase: 0.21, lightStep: 1 },
            })) {
                if (activity && name === 'moved') await seek(96);
                await page.evaluate(
                    (pose) => gardenOpaqueBenchmark.place(pose),
                    pose,
                );
                const state = await page.evaluate(() =>
                    gardenOpaqueBenchmark.waitForStableProjection(),
                );
                assertActive(state, backend);
                result.views[name] = state;
                await page.locator(canvasSelector).screenshot({
                    path: join(output, `${backend}-${name}.png`),
                    style: '[role="status"] { visibility: hidden !important; }',
                });
                if (activity && name === 'settled') {
                    const birds = [
                        ...new Set(
                            state.activity
                                .map((o) => o.role)
                                .filter((role) => role.startsWith('Bird/')),
                        ),
                    ].sort();
                    assert.equal(birds.length, 2);
                    for (const label of activityPixelRoles) {
                        const role = label.startsWith('Bird-')
                            ? birds[Number(label.slice(-1)) - 1]
                            : ['leaf', 'water'].includes(label)
                              ? `Particles:${label}`
                              : label;
                        await page.evaluate(
                            (role) => gardenActivityWitness.hide(role),
                            role,
                        );
                        await page.evaluate(
                            (pose) => gardenOpaqueBenchmark.place(pose),
                            pose,
                        );
                        await page.locator(canvasSelector).screenshot({
                            path: join(
                                output,
                                `${backend}-without-${label}.png`,
                            ),
                            style: '[role="status"] { visibility: hidden !important; }',
                        });
                    }
                    await page.evaluate(() => gardenActivityWitness.hide(null));
                    await page.evaluate(
                        (pose) => gardenOpaqueBenchmark.place(pose),
                        pose,
                    );
                    await page.locator(canvasSelector).screenshot({
                        path: join(output, `${backend}-settled-restored.png`),
                        style: '[role="status"] { visibility: hidden !important; }',
                    });
                    result.restored = await verifyActivityRestored(
                        sharp,
                        output,
                        backend,
                    );
                }
            }
        } else {
            const session = await context.newCDPSession(page);
            await session.send('Performance.enable', {
                timeDomain: 'threadTicks',
            });
            await page.evaluate(
                (ms) => gardenOpaqueBenchmark.animate(ms),
                smoke ? 900 : 2500,
            );
            // Warm-up may change model LOD or finish worker results. Anchor the
            // scored interval at the original pose after that state settles.
            await page.evaluate(() =>
                gardenOpaqueBenchmark.place({ phase: null }),
            );
            if (activity) {
                await page.evaluate(installActivityWitness);
                await page.evaluate(() =>
                    gardenOpaqueBenchmark.place({ phase: null }),
                );
            }
            const before = await page.evaluate(() =>
                gardenOpaqueBenchmark.waitForStableProjection(),
            );
            assertActive(before, backend);
            result.before = before;
            const cpuBefore = metrics(
                await session.send('Performance.getMetrics'),
            );
            result.window = await page.evaluate(
                ({ ms, refresh }) =>
                    gardenOpaqueBenchmark.animate(ms, {
                        record: true,
                        refresh,
                    }),
                {
                    ms: smoke ? 1000 : timing ? 3000 : 6000,
                    refresh: mode === 'shadow-gpu',
                },
            );
            const cpuAfter = metrics(
                await session.send('Performance.getMetrics'),
            );
            result.cpu = { before: cpuBefore, after: cpuAfter };
            result.after = await page.evaluate(() =>
                gardenOpaqueBenchmark.inspect(),
            );
            assertActive(result.after, backend);
            assert.equal(
                result.after.meshes,
                before.meshes,
                'Projected mesh count changed during capture',
            );
            assert.deepEqual(
                result.after.census,
                before.census,
                'Projected census changed during capture',
            );
            assert.equal(
                result.after.revision,
                before.revision,
                'Opaque projection rebuilt during capture',
            );
            assert.deepEqual(
                result.after.packets,
                before.packets,
                'Mounted packet membership changed during capture',
            );
            result.summary = summarize(
                backend,
                result.window,
                result.cpu,
                before,
                result.after,
            );
            if (timing) {
                const { gpu, frameSubmissions } = result.summary;
                const timer =
                    backend === 'webgpu'
                        ? gpu.gpuTimestampSpanMs
                        : gpu.glRenderElapsedMs;
                assert(
                    timer.n >= frameSubmissions * 0.95 && timer.p50 > 0,
                    'Missing GPU timer samples',
                );
                assert.equal(gpu.webgpuUntrackedPasses, 0);
                assert.equal(gpu.webglDisjoint, false);
                assert.equal(gpu.webglPending, 0);
            }
            assert.equal(
                result.summary.sourceWebglCalls,
                0,
                'Source Garden also rendered',
            );
            if (backend === 'webgpu') {
                assert.equal(result.summary.allWebglCalls, 0);
                assert.equal(
                    result.summary.glRenderCalls,
                    0,
                    'Underlying WebGL drew during WebGPU capture',
                );
            }
        }
        await write(`${mode}-${round}-${backend}.json`, result);
        assert.deepEqual(errors, [], `Browser page errors in ${backend}`);
        const gpuErrors = warnings.filter((line) =>
            /validation error|invalid gpu|webgl.*invalid|shader error|node build failed/i.test(
                line,
            ),
        );
        assert.deepEqual(gpuErrors, [], `GPU or shader errors in ${backend}`);
        console.log(
            JSON.stringify({
                backend,
                mode,
                round,
                meshes: result.before.meshes,
                ...result.summary,
            }),
        );
        return result;
    } catch (error) {
        const diagnostic = {
            backend,
            mode,
            round,
            ...result,
            failure: String(error),
        };
        await write([mode, round, backend, 'failure.json'].join('-'), {
            ...diagnostic,
            errors,
            warnings,
            state: await page
                .evaluate(() => globalThis.gardenOpaqueBenchmark?.inspect())
                .catch(() => undefined),
        });
        await page
            .screenshot({
                path: join(
                    output,
                    [mode, round, backend, 'failure.png'].join('-'),
                ),
            })
            .catch(() => undefined);
        throw error;
    } finally {
        await context.close();
    }
}

async function smokeFallback() {
    async function checkInput(page, fallback) {
        const start = await page.evaluate(() => {
            const { gl, scene, camera } = gardenRoot();
            const check = { wheels: 0, sourceRenders: 0 };
            globalThis.gardenInputCheck = check;
            gl.domElement.addEventListener('wheel', () => check.wheels++, {
                passive: true,
                once: true,
            });
            const after = scene.onAfterRender;
            scene.onAfterRender = function (...args) {
                check.sourceRenders++;
                after.apply(this, args);
            };
            return camera.zoom;
        });
        await page.mouse.move(640, 360);
        await page.mouse.wheel(0, -180);
        await page.waitForFunction(
            ({ start, fallback }) =>
                gardenInputCheck.wheels > 0 &&
                Math.abs(gardenRoot().camera.zoom - start) > 0.001 &&
                (!fallback || gardenInputCheck.sourceRenders > 0),
            { start, fallback },
            { timeout: 6000 },
        );
        return page.evaluate(() => ({
            ...gardenInputCheck,
            zoom: gardenRoot().camera.zoom,
        }));
    }
    if (activity) {
        const { page, context, errors } = await newFixture('webgpu', {
            live: true,
        });
        try {
            await page.waitForFunction(
                () =>
                    Number(
                        gardenRoot().gl.domElement.dataset.gardenActivityStep,
                    ) >= 72,
            );
            const start = await page.evaluate(() =>
                Number(gardenRoot().gl.domElement.dataset.gardenActivityStep),
            );
            await page.waitForFunction(
                (start) =>
                    Number(
                        gardenRoot().gl.domElement.dataset.gardenActivityStep,
                    ) >=
                    start + 30,
                start,
            );
            await write(
                'live-preview.json',
                await page.evaluate(
                    (start) => ({
                        start,
                        end: Number(
                            gardenRoot().gl.domElement.dataset
                                .gardenActivityStep,
                        ),
                        backend:
                            gardenRoot().gl.domElement.dataset
                                .gardenOpaqueRenderer,
                        nativeSubmissions: gardenOpaqueGpuProbe.presented,
                    }),
                    start,
                ),
            );
            assert.deepEqual(errors, []);
        } finally {
            await context.close();
        }
    }
    const standard = await newFixture(undefined);
    try {
        const state = await standard.page.evaluate(() => {
            const gl = globalThis.gardenRoot().gl;
            return {
                opaqueStatus:
                    gl.domElement.dataset.gardenOpaqueRenderer ?? null,
                nativeWebGL: gl.getContext() instanceof WebGL2RenderingContext,
            };
        });
        assert.equal(state.opaqueStatus, null);
        assert(state.nativeWebGL);
        assert.deepEqual(standard.errors, []);
        await write('standard-webgl.json', state);
    } finally {
        await standard.context.close();
    }
    // Check both adapter absence and loss following a real first WebGPU draw.
    for (const disableWebGpu of [true, false]) {
        const { context, page, errors } = await newFixture('webgpu', {
            disableWebGpu,
        });
        try {
            let nativeInput;
            if (!disableWebGpu) {
                await page.waitForFunction(
                    () =>
                        gardenRoot().gl.domElement.dataset
                            .gardenOpaqueRenderer === 'webgpu' &&
                        gardenOpaqueGpuProbe.presented > 0,
                );
                nativeInput = await checkInput(page, false);
                await page.evaluate(() => {
                    const { device } = globalThis.gardenOpaqueGpuProbe;
                    if (!device)
                        throw new Error(
                            'No running device to exercise device loss',
                        );
                    device.destroy();
                });
            }
            await page.waitForFunction(
                () =>
                    globalThis.gardenRoot().gl.domElement.dataset
                        .gardenOpaqueRenderer === 'webgl-fallback',
            );
            const state = await page.evaluate(() => {
                const gl = globalThis.gardenRoot().gl;
                return {
                    ...gl.domElement.dataset,
                    nativeWebGL:
                        gl.getContext() instanceof WebGL2RenderingContext,
                };
            });
            state.nativeInput = nativeInput;
            state.fallbackInput = await checkInput(page, true);
            assert(state.nativeWebGL);
            assert.equal(
                state.gardenOpaqueFallback,
                disableWebGpu ? 'unavailable' : 'device-lost',
            );
            assert.deepEqual(errors, []);
            await write(
                disableWebGpu
                    ? 'fallback-no-adapter.json'
                    : 'fallback-device-loss.json',
                state,
            );
        } finally {
            await context.close();
        }
    }
}

function verifyMatched(left, right) {
    assert.equal(left.meshes, right.meshes, 'Projected mesh count differs');
    assert.deepEqual(
        left.census,
        right.census,
        'Projected mesh census differs',
    );
    assert.equal(left.lightCount, right.lightCount, 'Light count differs');
    assert.equal(
        left.shadowLightCount,
        right.shadowLightCount,
        'Shadow light count differs',
    );
    assert.deepEqual(
        left.packets,
        right.packets,
        'Mounted authored packet membership differs',
    );
    const close = (a, b) =>
        a.length === b.length &&
        a.every((value, i) => Math.abs(value - b[i]) < 1e-6);
    assert(
        close(left.camera.world, right.camera.world),
        'Camera world matrices differ',
    );
    assert(
        close(left.camera.projection, right.camera.projection),
        'Camera projections differ',
    );
    assert(
        close(left.light.world, right.light.world),
        'Light transforms differ',
    );
    assert(
        close(left.light.target, right.light.target),
        'Light targets differ',
    );
    if (activity) {
        assert.equal(left.activityStep, right.activityStep);
        assert.deepEqual(
            left.activity,
            right.activity,
            'Submitted actor or effect poses differ',
        );
    }
}

async function compareImages(view) {
    const files = backends.map((backend) =>
        join(output, `${backend}-${view}.png`),
    );
    const buffers = await Promise.all(
        files.map((file) =>
            sharp(file)
                .toColourspace('srgb')
                .removeAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true }),
        ),
    );
    const [left, right] = buffers;
    assert.deepEqual(
        [left.info.width, left.info.height, left.info.channels],
        [right.info.width, right.info.height, right.info.channels],
    );
    assert.equal(left.info.channels, 3);
    const { width, height } = left.info;
    const diff = Buffer.alloc(left.data.length);
    let absolute = 0;
    let above16 = 0;
    let above32 = 0;
    for (let i = 0; i < diff.length; i += 3) {
        let delta = 0;
        for (let channel = 0; channel < 3; channel++) {
            const distance = Math.abs(
                left.data[i + channel] - right.data[i + channel],
            );
            absolute += distance;
            delta = Math.max(delta, distance);
        }
        if (delta > 16) above16++;
        if (delta > 32) above32++;
        diff[i] = Math.min(255, delta * 3);
    }
    const heatmap = await sharp(diff, { raw: { width, height, channels: 3 } })
        .png()
        .toBuffer();
    await writeFile(join(output, `difference-${view}.png`), heatmap);
    await sharp({
        create: { width: width * 3, height, channels: 3, background: '#000' },
    })
        .composite([
            { input: files[0], left: 0, top: 0 },
            { input: files[1], left: width, top: 0 },
            { input: heatmap, left: width * 2, top: 0 },
        ])
        .png()
        .toFile(join(output, `comparison-${view}.png`));
    return {
        pixels: width * height,
        rgbMeanAbsoluteError: absolute / diff.length,
        pixelsAbove16: above16,
        pixelsAbove32: above32,
    };
}

try {
    await mkdir(output, { recursive: true });
    const modes = visualOnly
        ? []
        : smoke
          ? [
                ['pace', 1],
                ['gpu', 1],
            ]
          : [
                ['pace', 5],
                ['gpu', 3],
                ['shadow-gpu', 3],
            ];
    const runs = [];
    for (const [mode, rounds] of modes) {
        for (let round = 1; round <= rounds; round++) {
            const order = round % 2 ? backends : [...backends].reverse();
            const pair = {};
            for (const backend of order)
                pair[backend] = await capture(backend, mode, round);
            verifyMatched(pair.webgl.before, pair.webgpu.before);
            if (activity) {
                for (const result of Object.values(pair)) {
                    for (const family of [
                        'Bird',
                        'Butterfly',
                        'grounding',
                        'Particles:leaf',
                        'Particles:water',
                    ]) {
                        assert(
                            result.window.frames.some((f) =>
                                Object.keys(f.activity).some(
                                    (role) => role.split('/')[0] === family,
                                ),
                            ),
                            `No scored draws from ${family}`,
                        );
                    }
                }
                const timeline = (result) => {
                    const first = Number(result.before.activityStep);
                    const last = Number(result.after.activityStep);
                    const byStep = new Map();
                    for (const frame of result.window.frames) {
                        if (
                            frame.activityStep <= first ||
                            (frame.gpuSubmittedAt === null &&
                                frame.glSubmittedAt === null)
                        )
                            continue;
                        if (byStep.has(frame.activityStep))
                            assert.deepEqual(
                                frame.activity,
                                byStep.get(frame.activityStep),
                            );
                        byStep.set(frame.activityStep, frame.activity);
                    }
                    assert.equal(byStep.size, last - first);
                    assert(last > first);
                    for (const role of new Set(
                        result.before.activity.map((o) => o.role),
                    )) {
                        const poses = (state) =>
                            state.activity.filter((o) => o.role === role);
                        assert.notDeepEqual(
                            poses(result.before),
                            poses(result.after),
                            `Frozen ${role} throughout scored window`,
                        );
                    }
                    return byStep;
                };
                assert.deepEqual(
                    timeline(pair.webgl),
                    timeline(pair.webgpu),
                    'Per-step submitted activity differs',
                );
                verifyMatched(pair.webgl.after, pair.webgpu.after);
            }
            runs.push({
                mode,
                round,
                order,
                webgl: pair.webgl.summary,
                webgpu: pair.webgpu.summary,
            });
        }
    }
    const visual = {};
    for (const backend of backends)
        visual[backend] = await capture(backend, 'visual', 1);
    const comparisons = {};
    const visualPairErrors = [];
    for (const name of Object.keys(visual.webgl.views)) {
        comparisons[name] = await compareImages(name);
        try {
            verifyMatched(visual.webgl.views[name], visual.webgpu.views[name]);
        } catch (error) {
            visualPairErrors.push({ name, error: String(error) });
        }
    }
    if (smoke) await smokeFallback();
    const activityPixels = {};
    if (activity) {
        for (const role of activityPixelRoles)
            activityPixels[role] = await compareActivityPixels(
                sharp,
                output,
                role,
            );
    }
    await write('summary.json', {
        revision: process.env.GARDEN_BENCH_REVISION ?? null,
        chromium: browser.version(),
        launch,
        viewport,
        fixture: fixture.href,
        projections: visual.webgl.before.meshes,
        smoke,
        visualOnly,
        runs,
        comparisons,
        activityPixels,
        visualPairErrors,
    });
    assert.deepEqual(visualPairErrors, [], 'Rendered image scopes differ');
} finally {
    await browser.close();
}
