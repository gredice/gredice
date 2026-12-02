import { useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import { EntityFactory } from '../src/entities/EntityFactory';
import {
    EntityInstances,
    instancedBlockNames,
} from '../src/entities/EntityInstances';
import {
    type GameQualityTier,
    gameQualityProfiles,
} from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import { useSceneAfterRenderSubscription } from '../src/scene/SceneTime';
import { getSeasonDebugDates } from '../src/scene/seasonDebugDates';
import { useOptionalWeatherSurfaceUniformRegistry } from '../src/scene/WeatherSurfaceUniformProvider';
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

/** Where the magic snow block lies, and what stands around it. */
const props: Record<string, string> = {
    // In the patch and on its first tile out.
    '-1,0': 'Tree',
    '1,1': 'DogHouse',
    '0,-1': 'StoneMedium',
    // In the fade.
    '2,-1': 'Bush',
    '-2,1': 'Stool',
    // Past the fade: no snow at all.
    '5,2': 'Tree',
    '-5,-2': 'DogHouse',
    '5,-3': 'Bush',
};
const snowPatch = new Set(['0,0', '0,1']);

/** Where the probe samples the canvas: on the ground, clear of the props. */
const samples = {
    // Grass half a tile past the patch: full snow while the block is there.
    near: [0, 2],
    // About two tiles past the patch: the see-through part of the fade.
    fringe: [0, 3.7],
    // Past the fade.
    beyond: [3, -4],
} as const;
const groundTop = 0.4;

function Probe({
    element,
}: {
    element: React.RefObject<HTMLDivElement | null>;
}) {
    const { camera, gl, scene } = useThree();
    const registry = useOptionalWeatherSurfaceUniformRegistry();
    const subscribeAfterRender = useSceneAfterRenderSubscription();
    useLayoutEffect(() => {
        camera.lookAt(0, 0.4, 0);
        camera.updateProjectionMatrix();
    }, [camera]);
    useEffect(() => {
        const pixel = new Uint8Array(4);
        const point = new Vector3();
        /** How white the canvas is at a ground point: 0 grass, about 0.7 snow. */
        const whiteness = ([x, z]: readonly [number, number]) => {
            const context = gl.getContext();
            point.set(x, groundTop, z).project(camera);
            context.readPixels(
                Math.round(((point.x + 1) / 2) * context.drawingBufferWidth),
                Math.round(((point.y + 1) / 2) * context.drawingBufferHeight),
                1,
                1,
                context.RGBA,
                context.UNSIGNED_BYTE,
                pixel,
            );
            return Math.min(pixel[0] ?? 0, pixel[1] ?? 0, pixel[2] ?? 0) / 255;
        };
        return subscribeAfterRender(() => {
            if (!element.current || !registry) return;
            const { uniforms } = registry.localSnowCover;
            const count = uniforms.uGrediceLocalSnowAreaCount.value;
            const overlays: string[] = [];
            scene.traverse((object) => {
                if (object.name.startsWith('SnowOverlay')) {
                    overlays.push(object.name);
                }
            });
            // Kept out of React, so sampling never rebuilds the scene.
            element.current.dataset.cover = JSON.stringify({
                count,
                amounts: Array.from(
                    uniforms.uGrediceLocalSnowAmounts.value.slice(0, count),
                ).map((amount) => Math.round(amount * 1000) / 1000),
                settling: registry.localSnowCover.isSettling(),
                overlays: overlays.length,
                near: whiteness(samples.near),
                fringe: whiteness(samples.fringe),
                beyond: whiteness(samples.beyond),
            });
        });
    }, [camera, element, gl, registry, scene, subscribeAfterRender]);
    return null;
}

/**
 * A small lawn with a magic snow block in a patch of snow and props at
 * different distances from it, to see the local snow cover: full over the
 * patch, fading out over the next two to three tiles, and none beyond.
 */
export function MagicSnowCoverFixture({
    magic = true,
    snow = 0,
    tier = 'high',
}: {
    /** Whether the garden has its magic snow block. */
    magic?: boolean;
    /** The weather's snow coverage, 0 to 1. */
    snow?: number;
    tier?: GameQualityTier;
}) {
    const sampleElement = useRef<HTMLDivElement>(null);
    const client = useMemo(() => new QueryClient(), []);
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '',
                isMock: true,
                freezeTime: getSeasonDebugDates().summer,
            }),
        [],
    );
    useDisposeGameStateStore(store);
    useEffect(() => {
        store.setState({ snowCoverage: snow });
    }, [store, snow]);
    const stacks = useMemo<Stack[]>(
        () =>
            Array.from({ length: 13 * 9 }, (_, index) => {
                const x = (index % 13) - 6;
                const z = Math.floor(index / 13) - 4;
                const key = `${x},${z}`;
                const prop = props[key];
                const ground = !snowPatch.has(key)
                    ? x < -3
                        ? 'Block_Sand'
                        : 'Block_Grass'
                    : key === '0,0' && magic
                      ? 'Block_Snow_Falling'
                      : 'Block_Snow';
                return {
                    position: new Vector3(x, 0, z),
                    blocks: [
                        { name: ground, id: `ground:${key}`, rotation: 0 },
                        ...(prop
                            ? [{ name: prop, id: `prop:${key}`, rotation: 0 }]
                            : []),
                    ],
                };
            }),
        [magic],
    );
    return (
        <QueryClientProvider client={client}>
            <GameStateContext.Provider value={store}>
                <div
                    data-testid="magic-snow-cover-scene"
                    ref={sampleElement}
                    data-cover="{}"
                    style={{ width: 760, height: 520 }}
                >
                    <SceneBlockDataBoundary>
                        <Scene
                            position={[8, 9, 12]}
                            zoom={52}
                            quality={gameQualityProfiles[tier]}
                            fixedTimeSeconds={12}
                            profileStats
                        >
                            <color attach="background" args={['#9ec7e8']} />
                            <ambientLight intensity={1.5} />
                            <directionalLight
                                position={[4, 8, 3]}
                                intensity={1.5}
                            />
                            <Suspense fallback={null}>
                                <EntityInstances
                                    stacks={stacks}
                                    quality={gameQualityProfiles[tier]}
                                    renderGroundDecorations={false}
                                />
                                {stacks.flatMap((stack) =>
                                    stack.blocks
                                        .filter(
                                            (block) =>
                                                !instancedBlockNames.includes(
                                                    block.name,
                                                ),
                                        )
                                        .map((block) => (
                                            <EntityFactory
                                                key={block.id}
                                                name={block.name}
                                                stack={stack}
                                                block={block}
                                                rotation={block.rotation}
                                                noControl
                                            />
                                        )),
                                )}
                                <Probe element={sampleElement} />
                            </Suspense>
                        </Scene>
                    </SceneBlockDataBoundary>
                </div>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
}
