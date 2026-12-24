import { useThree } from '@react-three/fiber/legacy';
import { Activity, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
    CircleGeometry,
    DataTexture,
    MeshBasicMaterial,
    PlaneGeometry,
    RingGeometry,
    type WebGLRenderer,
} from 'three';
import { readGameProfileMetadata } from '../src/scene/gameProfileMetadata';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import { StaticOpaqueSceneCacheBoundary } from '../src/scene/StaticOpaqueSceneCache';
import { useSceneFrameJob } from '../src/scene/useSceneFrameJob';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

type StaticSceneCacheFrame = {
    action: 'capture' | 'hit' | 'live' | 'probe';
    /** Color channels that are not as in the first cached frame. */
    changed: number;
    /**
     * The furthest any channel is from the first view drawn live. The page
     * shines through where alpha is off.
     */
    largestDifference: number;
    /** Programs that were first linked in this frame. */
    linked: number;
};

declare global {
    interface Window {
        /** The browser has no timer queries, as Safari and Firefox. */
        staticSceneCacheWithoutTimer?: boolean;
        staticSceneCacheFrames?: StaticSceneCacheFrame[];
    }
}

const columns = 8;
const rows = 6;
const islands = Array.from({ length: columns * rows }, (_, index) => ({
    x: (index % columns) - (columns - 1) / 2,
    y: Math.floor(index / columns) - (rows - 1) / 2,
}));

/**
 * The cache only stays on while a GPU timer shows a saving. This one charges a
 * fixed time for each draw, so the test does not hang on a real measurement.
 */
function installGpuTimer(gl: WebGLRenderer) {
    const context = gl.getContext();
    const extension = { GPU_DISJOINT_EXT: 0x8fbb, TIME_ELAPSED_EXT: 0x88bf };
    const getExtension = context.getExtension.bind(context);
    const getParameter = context.getParameter.bind(context);
    const nanoseconds = new WeakMap<WebGLQuery, number>();
    let open: WebGLQuery | null = null;
    Object.assign(context, {
        beginQuery: (_target: number, query: WebGLQuery) => {
            open = query;
        },
        endQuery: () => {
            if (open) nanoseconds.set(open, gl.info.render.calls * 15_000);
            open = null;
        },
        getExtension: (name: string) =>
            name === 'EXT_disjoint_timer_query_webgl2'
                ? extension
                : getExtension(name),
        getParameter: (parameter: number) =>
            parameter === extension.GPU_DISJOINT_EXT
                ? false
                : getParameter(parameter),
        getQuery: () => open,
        getQueryParameter: (query: WebGLQuery, parameter: number) =>
            parameter === WebGL2RenderingContext.QUERY_RESULT
                ? nanoseconds.get(query)
                : nanoseconds.has(query),
    });
}

/**
 * Without a timer the game waits for the GPU by reading one pixel. Here that
 * takes at least a millisecond for each draw. A slow software renderer needs
 * longer to replay these few islands than to draw them, and must not decide.
 */
function installSlowGpu(gl: WebGLRenderer) {
    const context = gl.getContext();
    const read = context.readPixels.bind(context);
    context.readPixels = (
        x: number,
        y: number,
        width: number,
        height: number,
        format: number,
        type: number,
        pixels: ArrayBufferView | null,
    ) => {
        const readyAt = performance.now() + gl.info.render.calls;
        read(x, y, width, height, format, type, pixels);
        while (width === 1 && performance.now() < readyAt);
    };
}

function readPixels(gl: WebGLRenderer) {
    const context = gl.getContext();
    const { drawingBufferHeight, drawingBufferWidth } = context;
    const pixels = new Uint8Array(drawingBufferWidth * drawingBufferHeight * 4);
    context.readPixels(
        0,
        0,
        drawingBufferWidth,
        drawingBufferHeight,
        context.RGBA,
        context.UNSIGNED_BYTE,
        pixels,
    );
    return pixels;
}

function readFrameCounts() {
    const profile = readGameProfileMetadata();
    return {
        capture: profile?.staticOpaqueSceneCacheCaptureCount ?? 0,
        hit: profile?.staticOpaqueSceneCacheHitFrameCount ?? 0,
        probe: profile?.staticOpaqueSceneCacheProbeFrameCount ?? 0,
    };
}

/** Compares every drawn frame with the first cached one and with a live one. */
function FrameRecorder() {
    const camera = useThree((state) => state.camera);
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const countsRef = useRef({ capture: 0, hit: 0, probe: 0 });
    const picturesRef = useRef<{ cached: Uint8Array; live: Uint8Array }>(null);
    const programsRef = useRef(0);
    useSceneTimeInvalidation('static-scene-cache-fixture', true, 60);

    // Before the cache looks for a timer, in an effect of its own.
    useLayoutEffect(() => {
        if (window.staticSceneCacheWithoutTimer) installSlowGpu(gl);
        else installGpuTimer(gl);
    }, [gl]);

    useEffect(() => {
        window.staticSceneCacheFrames = [];
        return () => {
            window.staticSceneCacheFrames = undefined;
        };
    }, []);

    useSceneFrameJob(
        () => {
            const counts = readFrameCounts();
            const previous = countsRef.current;
            countsRef.current = counts;
            const action =
                (['capture', 'hit', 'probe'] as const).find(
                    (kind) => counts[kind] > previous[kind],
                ) ?? 'live';
            const programs = gl.info.programs?.length ?? 0;
            const linked = programs - programsRef.current;
            programsRef.current = programs;
            const pixels = readPixels(gl);
            if (action !== 'live' && !picturesRef.current) {
                gl.render(scene, camera);
                picturesRef.current = { cached: pixels, live: readPixels(gl) };
            }
            const { cached, live } = picturesRef.current ?? {
                cached: pixels,
                live: pixels,
            };
            let changed = 0;
            let largestDifference = 0;
            for (let index = 0; index < pixels.length; index += 1) {
                if (pixels[index] !== cached[index]) changed += 1;
                largestDifference = Math.max(
                    largestDifference,
                    Math.abs(pixels[index] - live[index]),
                );
            }
            window.staticSceneCacheFrames?.push({
                action,
                changed,
                largestDifference,
                linked,
            });
        },
        { phase: 'finish' },
    );

    return null;
}

/** Green and pink. The offset of the texture picks one. */
function createPaint() {
    const paint = new DataTexture(
        new Uint8Array([0, 170, 0, 255, 255, 105, 180, 255]),
        2,
        1,
    );
    paint.repeat.setX(0);
    paint.needsUpdate = true;
    return paint;
}

/**
 * Bright-rimmed islands in a pond. They and its bed are still, the water
 * between them and the sky are not.
 */
export function StaticSceneCacheFixture({
    contentKey,
    hidden = false,
    pink = false,
}: {
    contentKey: string;
    /** As Next.js hides the page a player leaves. */
    hidden?: boolean;
    pink?: boolean;
}) {
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '/',
                freezeTime: null,
                isMock: true,
            }),
        [],
    );
    useDisposeGameStateStore(store);
    const { bed, circle, island, paint, plane, ring, rim, sky, water } =
        useMemo(() => {
            const paint = createPaint();
            return {
                bed: new MeshBasicMaterial({ color: '#ff0000' }),
                circle: new CircleGeometry(0.4, 48),
                island: new MeshBasicMaterial({ map: paint }),
                paint,
                plane: new PlaneGeometry(20, 20),
                rim: new MeshBasicMaterial({ color: '#eeffcc' }),
                ring: new RingGeometry(0.36, 0.4, 48),
                sky: new MeshBasicMaterial({
                    color: '#88ccff',
                    depthWrite: false,
                }),
                water: new MeshBasicMaterial({ color: '#0000ff' }),
            };
        }, []);

    useLayoutEffect(() => {
        paint.offset.setX(pink ? 0.75 : 0.25);
    }, [paint, pink]);

    return (
        <GameStateContext.Provider value={store}>
            <Activity mode={hidden ? 'hidden' : 'visible'}>
                <div style={{ height: 180, width: 240 }}>
                    <Scene
                        pixelRatio={1}
                        position={[0, 0, 100]}
                        profileStats
                        quality={gameQualityProfiles.low}
                        rendererOptions={{ antialias: true }}
                        staticOpaqueCacheEnabled
                        zoom={30}
                    >
                        <mesh
                            geometry={plane}
                            material={sky}
                            position-z={-4}
                            renderOrder={-1000}
                        />
                        <mesh geometry={plane} material={water} />
                        <StaticOpaqueSceneCacheBoundary
                            contentKey={contentKey}
                            group="static-props"
                            instanceCount={0}
                            submissionCount={islands.length * 2 + 1}
                            triangleCount={islands.length * 144 + 2}
                        >
                            <mesh
                                geometry={plane}
                                material={bed}
                                position-z={-1}
                            />
                            {islands.map(({ x, y }) => (
                                <group key={`${x}:${y}`} position={[x, y, 1]}>
                                    <mesh geometry={circle} material={island} />
                                    <mesh
                                        geometry={ring}
                                        material={rim}
                                        position-z={0.1}
                                    />
                                </group>
                            ))}
                        </StaticOpaqueSceneCacheBoundary>
                        <FrameRecorder />
                    </Scene>
                </div>
            </Activity>
        </GameStateContext.Provider>
    );
}
