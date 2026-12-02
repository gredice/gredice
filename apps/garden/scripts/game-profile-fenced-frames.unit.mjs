import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildFencedFrameMarkdown,
    defaultEdgeProbeFrameCount,
    defaultFencedFrameCount,
    defaultFencedFrameWarmupCount,
    evaluateFencedFrameAcceptance,
    fencedFrameMeasurementMode,
    fencedFrameScenarios,
    resolveFencedFrameRequest,
    summarizeFencedFrames,
    summarizeFrameTimes,
    terrainEdgeMaterialTag,
} from './game-profile-fenced-frames.mjs';
import { resolveScenarios } from './profile-game-scene.mjs';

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
                edgesOnly: frames([2, 2.5, 3], 12, 20_000),
                empty: frames([0.5, 0.5, 0.6], 0, 0),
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
    assert.equal(summary.edgeProbe.edgeTrianglesPerFrame, 20_000);

    const markdown = buildFencedFrameMarkdown([
        { name: 'game-high-target-low-fenced-desktop', fencedFrames: summary },
        { name: 'not-fenced' },
    ]).join('\n');
    assert.match(markdown, /## Fenced frame cost/);
    assert.match(
        markdown,
        /\| game-high-target-low-fenced-desktop \| 1280x720 \| 1x \| 3 \| 11\.00 \|/,
    );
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
