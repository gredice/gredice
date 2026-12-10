import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { installSceneProbe } from './garden-fixture.mjs';

const [origin, output] = process.argv.slice(2);
if (!origin || !output)
    throw new Error(
        'Usage: node preview-smoke.mjs <Garden URL> <output directory>',
    );

const require = createRequire(
    new URL('../../../../apps/garden/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-unsafe-webgpu'],
});
const results = {};
const url = new URL(
    '/debug/profile/game?mode=details&profile=dense&quality=medium&controls=1&cameraProfile=1&staticSceneCache=legacy&fixedTimeSeconds=0',
    origin,
);

function inspectGarden() {
    const { gl, camera, scene, raycaster } = globalThis.gardenRoot();
    const packets = [];
    scene.traverseVisible((object) => {
        if (object.isMesh && object.name.startsWith('StaticRenderPacket:'))
            packets.push(object);
    });
    const picker = new raycaster.constructor();
    const picks = [
        [0, 0],
        [-0.4, 0.2],
        [0.35, -0.2],
        [0.6, 0.35],
        [0.15, 0.55],
    ].map(([x, y]) => {
        picker.setFromCamera({ x, y }, camera);
        const hits = picker.intersectObjects(packets, false);
        const first = hits[0];
        if (!first) return null;
        // A terrain cap and its rim can share the closest point. Traversal
        // order for coplanar faces can differ between two mounted scenes.
        const tied = hits.filter(
            ({ distance }) => Math.abs(distance - first.distance) < 0.00001,
        );
        const surfaces = new Set(
            tied.map(({ object, instanceId }) =>
                JSON.stringify([object.name, instanceId ?? null]),
            ),
        );
        return {
            point: first.point.toArray().map((part) => Number(part.toFixed(5))),
            surfaces: [...surfaces].sort(),
        };
    });
    return {
        ...gl.domElement.dataset,
        webGl2: gl.getContext() instanceof WebGL2RenderingContext,
        picks,
        draws: gl.info.render.calls,
        webGlFrame: gl.info.render.frame,
        frameReceipts:
            globalThis.__grediceGameProfile?.runtimeFrameLoop
                ?.r3fFrameCallbackCount,
        gpuPasses: globalThis.gpuPasses,
    };
}

try {
    await mkdir(output, { recursive: true });
    for (const mode of ['default', 'native', 'fallback']) {
        const page = await browser.newPage({
            viewport: { width: 1280, height: 720 },
        });
        page.setDefaultTimeout(30_000);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript(installSceneProbe);
        if (mode === 'fallback') {
            await page.addInitScript(() =>
                Object.defineProperty(navigator, 'gpu', { value: undefined }),
            );
        } else {
            await page.addInitScript(() => {
                const passes = {
                    compute: 0,
                    shadow: 0,
                    color: 0,
                    bundleDraws: 0,
                };
                globalThis.gpuPasses = passes;
                if (!globalThis.GPUCommandEncoder) return;
                const requestDevice = GPUAdapter.prototype.requestDevice;
                GPUAdapter.prototype.requestDevice = async function (...args) {
                    const device = await requestDevice.apply(this, args);
                    globalThis.previewTestDevice = device;
                    return device;
                };
                const compute = GPUCommandEncoder.prototype.beginComputePass;
                GPUCommandEncoder.prototype.beginComputePass = function (
                    ...args
                ) {
                    passes.compute++;
                    return compute.apply(this, args);
                };
                const render = GPUCommandEncoder.prototype.beginRenderPass;
                GPUCommandEncoder.prototype.beginRenderPass = function (
                    descriptor,
                ) {
                    if (descriptor.colorAttachments.some(Boolean))
                        passes.color++;
                    else passes.shadow++;
                    return render.call(this, descriptor);
                };
                const draw = GPURenderBundleEncoder.prototype.drawIndirect;
                GPURenderBundleEncoder.prototype.drawIndirect = function (
                    ...args
                ) {
                    passes.bundleDraws++;
                    return draw.apply(this, args);
                };
            });
        }
        const target = new URL(url);
        if (mode !== 'default') target.searchParams.set('renderer', 'webgpu');
        if (mode === 'native') target.searchParams.set('gardenSwitch', '1');
        await page.goto(target.href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(
            () =>
                globalThis.gardenRoot?.() &&
                globalThis.__grediceGameProfile?.profileGardenBlockCount ===
                    661,
            null,
            { timeout: 30000 },
        );
        if (mode !== 'default') {
            await page.waitForFunction(
                () =>
                    ['webgpu', 'webgl'].includes(
                        globalThis.gardenRoot().gl.domElement.dataset
                            .gardenPreviewRenderer,
                    ),
                null,
                { timeout: 30000 },
            );
        }
        await page.waitForTimeout(3000);
        const result = await page.evaluate(inspectGarden);
        results[mode] = { ...result, errors };
        await page.screenshot({ path: join(output, `${mode}.png`) });
        if (mode === 'native' && result.gardenPreviewRenderer === 'webgpu') {
            const before = result.gpuPasses;
            await page.evaluate(() => {
                const { gl } = globalThis.gardenRoot();
                const original = gl.render;
                globalThis.previewWebGlRenders = 0;
                gl.render = function (...args) {
                    globalThis.previewWebGlRenders++;
                    return original.apply(this, args);
                };
                const pose = globalThis.__grediceGameProfile.gameCameraSnapshot;
                const shift = ([x, y, z]) => [x + 5, y, z + 4];
                window.dispatchEvent(
                    new CustomEvent(
                        'gredice:game-profile-camera-restore-command',
                        {
                            detail: {
                                ...pose,
                                position: shift(pose.position),
                                target: shift(pose.target),
                            },
                        },
                    ),
                );
            });
            await page.waitForFunction(
                (initial) => globalThis.gpuPasses.compute > initial,
                before.compute,
            );
            await page.screenshot({ path: join(output, 'native-moved.png') });
            results[mode].moved = await page.evaluate(inspectGarden);
            results[mode].webGlRendersDuringMotion = await page.evaluate(
                () => globalThis.previewWebGlRenders,
            );
            const moved = results[mode].moved;
            await page.evaluate(() => {
                const { scene } = globalThis.gardenRoot();
                const light = scene.getObjectByName(
                    'Environment:SunDirectionalLight',
                );
                light.position.x += 20;
                const pose = globalThis.__grediceGameProfile.gameCameraSnapshot;
                window.dispatchEvent(
                    new CustomEvent(
                        'gredice:game-profile-camera-restore-command',
                        { detail: pose },
                    ),
                );
            });
            await page.waitForFunction(
                (initial) => globalThis.gpuPasses.shadow > initial,
                moved.gpuPasses.shadow,
            );
            results[mode].lightMoved = await page.evaluate(inspectGarden);
            await page.screenshot({
                path: join(output, 'native-light-moved.png'),
            });
            await page.evaluate(() => {
                window.dispatchEvent(
                    new CustomEvent('gredice:game-profile-garden-switch', {
                        detail: { profile: 'high-target' },
                    }),
                );
            });
            await page.waitForFunction(
                ({ packets, bundleDraws }) => {
                    const state = globalThis.gardenRoot?.();
                    return (
                        state?.gl.domElement.dataset.gardenPreviewRenderer ===
                            'webgpu' &&
                        state.gl.domElement.dataset.gardenPreviewPackets !==
                            packets &&
                        globalThis.gpuPasses.bundleDraws > bundleDraws &&
                        globalThis.__grediceGameProfile
                            ?.profileGardenBlockCount !== 661
                    );
                },
                {
                    packets: result.gardenPreviewPackets,
                    bundleDraws: results[mode].lightMoved.gpuPasses.bundleDraws,
                },
            );
            results[mode].gardenSwitched = await page.evaluate(inspectGarden);
            await page.screenshot({
                path: join(output, 'native-garden-switched.png'),
            });
            await page.evaluate(() => {
                globalThis.previewWebGlRenders = 0;
                globalThis.previewTestDevice.destroy();
            });
            await page.waitForFunction(
                () =>
                    globalThis.gardenRoot().gl.domElement.dataset
                        .gardenPreviewFallback === 'device-lost' &&
                    globalThis.previewWebGlRenders > 0,
            );
            results[mode].deviceLost = await page.evaluate(inspectGarden);
        }
        await page.close();
    }

    assert.equal(results.default.gardenPreviewRenderer, undefined);
    assert.ok(results.default.webGl2 && results.default.draws > 0);
    assert.equal(results.default.gpuPasses.compute, 0);
    assert.equal(results.fallback.gardenPreviewRenderer, 'webgl');
    assert.equal(results.fallback.gardenPreviewFallback, 'unavailable');
    assert.ok(results.fallback.webGl2 && results.fallback.draws > 0);
    assert.equal(
        results.native.gardenPreviewRenderer,
        'webgpu',
        JSON.stringify(results.native),
    );
    assert.ok(Number(results.native.gardenPreviewMultiSource) > 0);
    assert.ok(results.native.gpuPasses.shadow > 0);
    assert.ok(
        results.native.gpuPasses.color > 0 &&
            results.native.gpuPasses.bundleDraws > 0,
    );
    assert.ok(
        results.native.moved.gpuPasses.color > results.native.gpuPasses.color,
    );
    assert.equal(results.native.webGlRendersDuringMotion, 0);
    assert.equal(results.native.moved.webGlFrame, results.native.webGlFrame);
    assert.ok(
        results.native.moved.frameReceipts > results.native.frameReceipts,
        'WebGPU submissions must acknowledge the shared scene scheduler',
    );
    assert.equal(
        results.native.moved.gpuPasses.shadow,
        results.native.gpuPasses.shadow,
    );
    assert.ok(
        results.native.lightMoved.gpuPasses.shadow >
            results.native.moved.gpuPasses.shadow,
    );
    assert.equal(results.native.deviceLost.gardenPreviewRenderer, 'webgl');
    assert.ok(results.native.deviceLost.draws > 0);
    assert.ok(results.default.picks.some(Boolean));
    assert.deepEqual(results.native.picks, results.default.picks);
    assert.deepEqual(results.fallback.picks, results.default.picks);
    for (const result of Object.values(results))
        assert.deepEqual(result.errors, []);
    console.log(
        'Default WebGL 2, native indirect color and shadow rendering, camera movement, picking, and fallback passed.',
    );
} finally {
    await browser.close();
    await writeFile(
        join(output, 'preview-smoke.json'),
        JSON.stringify(results, null, 2),
    );
}
