import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import {
    buildFencedFrameMarkdown,
    defaultEdgeProbeFrameCount,
    defaultFencedFrameCount,
    defaultFencedFrameWarmupCount,
    evaluateFencedFrameAcceptance,
    fencedFrameMeasurementMode,
    fencedFrameScenarios,
    fiberSchedulerInstanceKey,
    measureFencedFramesInPage,
    resolveFencedFrameRequest,
    summarizeFencedFrames,
    summarizeFrameTimes,
    terrainEdgeMaterialTag,
} from './game-profile-fenced-frames.mjs';
import { resolveScenarios } from './profile-game-scene.mjs';

// The scheduler R3F itself loads, so an R3F upgrade that moves the timeline
// the fenced frames step fails here and not in a profiling run.
const requireFromFiber = createRequire(
    createRequire(import.meta.url).resolve('@react-three/fiber/legacy'),
);
const { Scheduler } = requireFromFiber('@pmndrs/scheduler');

test('fenced frame scenarios draw the high-target terrain live every frame', () => {
    assert.deepEqual(
        resolveScenarios('fenced-frames').map((scenario) => scenario.name),
        fencedFrameScenarios.map((scenario) => scenario.name),
    );
    for (const scenario of fencedFrameScenarios) {
        const url = new URL(scenario.path, 'http://localhost');
        assert.equal(url.searchParams.get('profile'), 'high-target');
        assert.equal(url.searchParams.get('staticSceneCache'), 'legacy');
        assert.equal(
            url.searchParams.get('quality'),
            scenario.expectedQualityTier,
        );
        assert.ok(scenario.fencedFrames);
    }
    const phone = fencedFrameScenarios.find((scenario) => scenario.isMobile);
    assert.deepEqual(phone?.viewport, { width: 390, height: 844 });
    assert.equal(phone?.dpr, 1);
    assert.equal(phone?.fencedFrames.cpuThrottlingRate, 4);
});

test('a fenced frame request comes from the scenario or the option', () => {
    assert.equal(resolveFencedFrameRequest({}, 0), null);
    assert.deepEqual(resolveFencedFrameRequest({}, 40), {
        cpuThrottlingRate: 1,
        edgeProbeFrames: defaultEdgeProbeFrameCount,
        frames: 40,
        warmupFrames: defaultFencedFrameWarmupCount,
    });
    assert.deepEqual(
        resolveFencedFrameRequest({ fencedFrames: { cpuThrottlingRate: 6 } }),
        {
            cpuThrottlingRate: 6,
            edgeProbeFrames: defaultEdgeProbeFrameCount,
            frames: defaultFencedFrameCount,
            warmupFrames: defaultFencedFrameWarmupCount,
        },
    );
    assert.equal(
        resolveFencedFrameRequest({ fencedFrames: { frames: 0 } }, 40),
        null,
    );
});

test('frame times summarise to median, p90 and spread', () => {
    const summary = summarizeFrameTimes([5, 1, 4, 2, 3, 10, 6, 7, 8, 9]);
    assert.deepEqual(summary, {
        count: 10,
        maxMs: 10,
        meanMs: 5.5,
        medianMs: 5,
        minMs: 1,
        p25Ms: 3,
        p90Ms: 9,
    });
    assert.equal(summarizeFrameTimes([]).medianMs, null);
});

test('the edge probe reports the edges over an empty frame', () => {
    const frames = (times, draws, triangles) => ({
        draws: times.map(() => draws),
        times,
        triangles: times.map(() => triangles),
    });
    const request = {
        cpuThrottlingRate: 1,
        edgeProbeFrames: 3,
        frames: 3,
        warmupFrames: 1,
    };
    const summary = summarizeFencedFrames(
        {
            canvas: { height: 720, width: 1280 },
            edgeProbe: {
                all: frames([9, 10, 11], 300, 50_000),
                edgeMeshCount: 12,
                edgesOnly: frames([2, 2.5, 3], 13, 20_002),
                // A background or anything else an empty frame still draws.
                empty: frames([0.5, 0.5, 0.6], 1, 2),
            },
            frame: frames([10, 11, 12], 310, 52_000),
        },
        request,
    );
    assert.equal(summary.measurementMode, fencedFrameMeasurementMode);
    assert.equal(summary.frame.medianMs, 11);
    assert.equal(summary.drawsPerFrame, 310);
    assert.equal(summary.trianglesPerFrame, 52_000);
    assert.equal(summary.edgeProbe.edgeCostMs, 2);
    assert.equal(summary.edgeProbe.edgeDrawsPerFrame, 12);
    assert.equal(summary.edgeProbe.edgeTrianglesPerFrame, 20_000);
    assert.equal(summary.edgeProbe.emptyDrawsPerFrame, 1);

    const markdown = buildFencedFrameMarkdown([
        { name: 'game-high-target-low-fenced-desktop', fencedFrames: summary },
        { name: 'not-fenced' },
    ]).join('\n');
    assert.match(markdown, /## Fenced frame cost/);
    assert.match(
        markdown,
        /\| game-high-target-low-fenced-desktop \| 1280x720 \| 1x \| 3 \| 11\.00 \|/,
    );
    // Edge meshes, draws and triangles, the empty frame's taken off.
    assert.match(markdown, /\| 12 \| 12 \| 20000 \|/);
    assert.match(markdown, /\| 2\.00 \|$/m);
    assert.doesNotMatch(markdown, /not-fenced/);
});

test('a probe without edge pieces or a root reports why', () => {
    const request = {
        cpuThrottlingRate: 4,
        edgeProbeFrames: 0,
        frames: 3,
        warmupFrames: 0,
    };
    const missing = summarizeFencedFrames(
        { error: 'No react-three-fiber root was observed.' },
        request,
    );
    assert.equal(missing.error, 'No react-three-fiber root was observed.');
    assert.match(
        buildFencedFrameMarkdown([{ name: 'x', fencedFrames: missing }]).join(
            '\n',
        ),
        /No react-three-fiber root/,
    );
    const noEdges = summarizeFencedFrames(
        {
            canvas: { height: 844, width: 390 },
            edgeProbe: {
                all: { draws: [1], times: [1], triangles: [1] },
                edgeMeshCount: 0,
                edgesOnly: { draws: [0], times: [0.4], triangles: [0] },
                empty: { draws: [0], times: [0.4], triangles: [0] },
            },
            frame: { draws: [1], times: [1], triangles: [1] },
        },
        request,
    );
    assert.equal(noEdges.edgeProbe.edgeCostMs, null);
    assert.equal(terrainEdgeMaterialTag, ':TerrainEdge');
});

test('fenced frame acceptance needs the tier, the garden and every frame', () => {
    const fencedFrames = {
        drawsPerFrame: 300,
        frame: { count: 3 },
        request: { frames: 3 },
    };
    const runtime = {
        generatedPlantExpectedInstanceCount: 537,
        generatedPlantInstanceCount: 537,
        qualityTier: 'low',
    };
    const accepted = evaluateFencedFrameAcceptance({
        consoleMessages: [
            {
                text: 'Failed to load resource: the server responded with a status of 500',
                type: 'error',
            },
        ],
        expectedQualityTier: 'low',
        fencedFrames,
        pageErrors: [],
        runtime,
    });
    assert.equal(accepted.pass, true);

    const shaderError = evaluateFencedFrameAcceptance({
        consoleMessages: [
            { text: 'THREE.WebGLProgram: Shader Error', type: 'error' },
        ],
        expectedQualityTier: 'low',
        fencedFrames,
        runtime,
    });
    assert.equal(shaderError.pass, false);
    assert.equal(
        evaluateFencedFrameAcceptance({
            expectedQualityTier: 'high',
            fencedFrames,
            runtime,
        }).pass,
        false,
    );
    assert.equal(
        evaluateFencedFrameAcceptance({
            expectedQualityTier: 'low',
            fencedFrames: { ...fencedFrames, frame: { count: 2 } },
            runtime,
        }).pass,
        false,
    );
});

/**
 * A stand-in for the page: a scene of plain objects, a renderer that issues
 * one `drawElements` per shown mesh, and a root on R3F's own scheduler whose
 * loop adds an animal while the fenced frames run, as the garden does.
 */
function createFakeGarden() {
    const createObject = (name, materialName = 'Material.Ground') => ({
        children: [],
        isMesh: true,
        material: { name: materialName },
        name,
        parent: null,
        visible: true,
    });
    const scene = {
        children: [],
        isScene: true,
        traverse(callback) {
            const visit = (object) => {
                callback(object);
                for (const child of object.children) visit(child);
            };
            visit(this);
        },
    };
    const add = (object) => {
        object.parent = scene;
        scene.children.push(object);
        return object;
    };
    const shown = (object) => {
        for (let node = object; node; node = node.parent) {
            if (node.visible === false) return false;
        }
        return true;
    };
    class FakeContext {
        TRIANGLES = 4;
        TRIANGLE_STRIP = 5;
        TRIANGLE_FAN = 6;
        RGBA = 6408;
        UNSIGNED_BYTE = 5121;
        drawingBufferWidth = 1280;
        drawingBufferHeight = 720;
        getExtension() {
            return null;
        }
        drawElements() {}
        readPixels() {}
    }
    const context = new FakeContext();
    const drawn = [];
    const gl = {
        getContext: () => context,
        render(renderScene) {
            renderScene.traverse((object) => {
                if (object.isMesh && shown(object)) {
                    drawn.push(object.name);
                    context.drawElements(context.TRIANGLES, 3 * 10);
                }
            });
        },
        setRenderTarget() {},
    };
    let advances = 0;
    const deltas = [];
    const rootId = 'garden';
    const scheduler = Scheduler.get();
    scheduler.registerRoot(rootId, { frameloop: 'never' });
    scheduler.register(
        (_frameState, delta) => {
            deltas.push(delta);
            advances += 1;
            // An animal arrives after the scene was first seen.
            if (advances === 2) add(createObject('Butterfly'));
            gl.render(scene);
        },
        { rootId },
    );
    // What R3F's `state.advance` does for a root the page steps by hand.
    const advance = (timestamp) => scheduler.stepRoot(rootId, timestamp);
    const state = {
        advance,
        camera: {},
        gl,
        internal: { rootId },
        invalidate() {},
        scene,
    };
    scene.__r3f = { root: { getState: () => state } };
    add(createObject('Lawn'));
    add(createObject('Lip', 'Material.Grass:TerrainEdge'));
    add(createObject('Verge', 'Material.Grass:TerrainEdge'));
    const hiddenStone = add(createObject('Stone'));
    hiddenStone.visible = false;
    return { advance, deltas, drawn, scene, state };
}

/** Runs a page probe against the fake garden, then puts the globals back. */
async function withFakeGarden(run) {
    Scheduler.reset();
    const garden = createFakeGarden();
    const previousScenes = globalThis.__gameProfileFencedFrameScenes;
    globalThis.__gameProfileFencedFrameScenes = [new WeakRef(garden.scene)];
    try {
        await run(garden);
    } finally {
        globalThis.__gameProfileFencedFrameScenes = previousScenes;
        Scheduler.reset();
    }
}

const fencedFramePageOptions = {
    edgeMaterialTag: terrainEdgeMaterialTag,
    schedulerInstanceKey: fiberSchedulerInstanceKey,
};

test('every fenced frame steps the root timeline by 1/60 s', async () => {
    await withFakeGarden(async ({ advance, deltas }) => {
        // The game's own loop has drawn for 12.5 s, in milliseconds.
        advance(12_484);
        advance(12_500);
        deltas.length = 0;
        // It draws again between two batches of ten and sets the root's
        // timeline back to its own time.
        const setTimeoutBefore = globalThis.setTimeout;
        let gameFrameAt = null;
        globalThis.setTimeout = (callback, delay) =>
            setTimeoutBefore(() => {
                gameFrameAt ??= deltas.length;
                if (gameFrameAt === deltas.length) advance(12_516);
                callback();
            }, delay);
        try {
            const raw = await measureFencedFramesInPage({
                ...fencedFramePageOptions,
                edgeProbeFrames: 0,
                frames: 12,
                warmupFrames: 2,
            });
            assert.equal(raw.frame.times.length, 12);
        } finally {
            globalThis.setTimeout = setTimeoutBefore;
        }
        assert.equal(gameFrameAt, 10);
        // 14 fenced frames and the game's own one, which the fenced frames
        // had already passed.
        assert.equal(deltas.length, 15);
        assert.equal(deltas[gameFrameAt], 0);
        for (const [index, delta] of deltas.entries()) {
            if (index === gameFrameAt) continue;
            // `useFrame` deltas are seconds.
            assert.ok(Math.abs(delta - 1 / 60) < 1e-9, `${index}: ${delta}`);
        }
    });
});

test('a root without a scheduler timeline reports why', async () => {
    await withFakeGarden(async ({ advance, state }) => {
        const measure = () =>
            measureFencedFramesInPage({
                ...fencedFramePageOptions,
                edgeProbeFrames: 0,
                frames: 1,
                warmupFrames: 0,
            });
        // The game has not drawn yet, so there is no time to step from.
        assert.match((await measure()).error, /no scheduler timeline/);
        advance(16);
        assert.equal((await measure()).error, undefined);
        state.internal.rootId = 'gone';
        assert.match((await measure()).error, /no scheduler timeline/);
    });
});

test('the edge probe hides objects that arrive after the fenced frames', async () => {
    await withFakeGarden(async ({ advance, drawn, scene }) => {
        // The game drew once before the probe; the animal arrives in the
        // probe's first frame.
        advance(16);
        const raw = await measureFencedFramesInPage({
            ...fencedFramePageOptions,
            edgeProbeFrames: 4,
            frames: 3,
            warmupFrames: 1,
        });
        assert.equal(raw.frame.times.length, 3);
        assert.equal(raw.edgeProbe.edgeMeshCount, 2);
        // Lawn, both edges and the butterfly; the stone stays hidden.
        assert.deepEqual(raw.edgeProbe.all.draws, [4, 4, 4, 4]);
        assert.deepEqual(raw.edgeProbe.edgesOnly.draws, [2, 2, 2, 2]);
        assert.deepEqual(raw.edgeProbe.edgesOnly.triangles, [20, 20, 20, 20]);
        assert.deepEqual(raw.edgeProbe.empty.draws, [0, 0, 0, 0]);
        assert.ok(!drawn.includes('Stone'));
        // Every object is as the game left it, the late one included.
        assert.deepEqual(
            scene.children.map((object) => [object.name, object.visible]),
            [
                ['Lawn', true],
                ['Lip', true],
                ['Verge', true],
                ['Stone', false],
                ['Butterfly', true],
            ],
        );
        const summary = summarizeFencedFrames(raw, {
            cpuThrottlingRate: 1,
            edgeProbeFrames: 4,
            frames: 3,
            warmupFrames: 1,
        });
        assert.equal(summary.edgeProbe.edgeDrawsPerFrame, 2);
        assert.equal(summary.edgeProbe.edgeTrianglesPerFrame, 20);
    });
});
