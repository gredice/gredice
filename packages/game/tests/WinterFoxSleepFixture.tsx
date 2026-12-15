import { useFrame, useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { GameCameraRig } from '../src/controls/GameCameraRig';
import { EntityFactory } from '../src/entities/EntityFactory';
import { StaticContactShadows } from '../src/entities/helpers/StaticContactShadows';
import { RetainedEntitySceneContext } from '../src/entities/retainedEntitySceneContext';
import { WinterAnimalMesh } from '../src/entities/WinterAnimal';
import type { WinterWalk } from '../src/entities/winterWalk';
import { currentGardenKeys } from '../src/hooks/currentGardenData';
import { getLocalSandboxBlockData } from '../src/localSandboxBlockData';
import { createDefaultLocalSandboxGarden } from '../src/localSandboxGarden';
import { Environment } from '../src/scene/Environment';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import { getSeasonDebugDates } from '../src/scene/seasonDebugDates';
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { getStackHeight } from '../src/utils/stackHeightCore';
import { createDateForGameTimeOfDay } from '../src/utils/timeOfDay';

const weather = {
    cloudy: 0,
    foggy: 0,
    rainy: 0,
    snowy: 0,
    snowAccumulation: 0,
    windSpeed: 0,
    windDirection: 0,
};
const steps = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
];

// Reports the live fox's pose once per frame: how far its eyes are closed and
// where its face and brush point, so a capture can wait for a settled sleep.
// `away` counts the frames since the camera last turned that drew the
// sleeping fox without its face to the camera.
function FoxProbe({ onPose }: { onPose: (pose: string) => void }) {
    const { scene, camera } = useThree();
    const head = useMemo(() => new Vector3(), []);
    const nose = useMemo(() => new Vector3(), []);
    const view = useMemo(() => new Vector3(), []);
    const turn = useRef({ bearing: 0, away: 0 });
    useFrame(() => {
        const skull = scene.getObjectByName('WinterFox_Head');
        const eye = scene.getObjectByName('WinterFox_EyeL');
        const tail = scene.getObjectByName('WinterFox_Tail');
        if (!skull || !eye || !tail) return;
        skull.getWorldPosition(head);
        skull
            .localToWorld(nose.set(0, 0.016, 0.287))
            .sub(head)
            .normalize();
        camera.getWorldDirection(view);
        const bearing = Math.atan2(-view.x, -view.z);
        const facing = -nose.dot(view);
        if (Math.abs(bearing - turn.current.bearing) > 0.1)
            turn.current = { bearing, away: 0 };
        if (eye.scale.y < 0.07 && facing < 0.7) turn.current.away++;
        onPose(
            JSON.stringify({
                eye: Number(eye.scale.y.toFixed(2)),
                // Positive when the face points at the camera.
                facing: Number(facing.toFixed(2)),
                away: turn.current.away,
                camera: Number(bearing.toFixed(2)),
                head: Number(skull.rotation.y.toFixed(2)),
                tail: Number(tail.rotation.y.toFixed(2)),
            }),
        );
    });
    return null;
}

/**
 * One fox on a snow patch in the live scene, walking one tile and then
 * sleeping for as long as the fixture stays mounted: its walk is the real
 * route type with a pause that never ends. `yaw` is the quarter turn it
 * faces while it sleeps and `worldRotation` the camera's quarter turn.
 */
export function WinterFoxSleepFixture({
    yaw = 0,
    worldRotation = 0,
    zoom = 520,
}: {
    yaw?: number;
    worldRotation?: number;
    zoom?: number;
}) {
    const [pose, setPose] = useState('');
    const data = useMemo(() => getLocalSandboxBlockData(), []);
    const stacks = useMemo(() => {
        const patch: Stack[] = [];
        for (let x = -2; x <= 2; x++)
            for (let z = -2; z <= 2; z++)
                patch.push({
                    position: new Vector3(x, 0, z),
                    blocks: [
                        {
                            id: `fox-sleep:${x}:${z}`,
                            name: 'Block_Snow',
                            rotation: 0,
                        },
                    ],
                });
        return patch;
    }, []);
    const height = getStackHeight(data, stacks[0]);
    const home = useMemo(() => new Vector3(0, height, 0), [height]);
    const walk = useMemo<WinterWalk>(() => {
        const [dx, dz] = steps[((yaw % 4) + 4) % 4];
        return {
            species: 'WinterFox',
            points: [new Vector3(-dx, height, -dz), home],
            heading: (yaw * Math.PI) / 2,
            look: (yaw * Math.PI) / 2,
            pause: 1e6,
            duration: 1,
            returnDuration: 1,
        };
    }, [yaw, height, home]);
    const target = useMemo(() => new Vector3(0, height + 0.12, 0), [height]);
    const cameraPosition = useMemo(() => new Vector3(-100, 100, -100), []);
    const key = 'winter-fox-sleep';
    const client = useMemo(() => {
        const queries = new QueryClient({
            defaultOptions: { queries: { retry: false, staleTime: Infinity } },
        });
        queries.setQueryData(['blocks', 'local'], data);
        queries.setQueryData(
            currentGardenKeys('winter', 0, undefined, key),
            createDefaultLocalSandboxGarden({ stacks }),
        );
        queries.setQueryData(['sorts'], []);
        queries.setQueryData(['operations'], []);
        queries.setQueryData(['currentUser'], null);
        return queries;
    }, [data, stacks]);
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '',
                isMock: false,
                localSandboxStorageKey: key,
                localSandboxInitialStacks: stacks,
                authenticatedGardenQueriesEnabled: false,
                winterMode: 'winter',
                freezeTime: createDateForGameTimeOfDay(
                    getSeasonDebugDates(2026).winter,
                    0.5,
                ),
                dayNightCycleDisabled: false,
            }),
        [stacks],
    );
    useDisposeGameStateStore(store);
    // The camera rig starts at quarter turn 0 and turns from there, as it
    // does in the game, so wait for its first frame before turning it.
    const drawn = pose !== '';
    useEffect(() => {
        if (drawn) store.getState().setWorldRotation(worldRotation);
    }, [store, worldRotation, drawn]);
    const quality = gameQualityProfiles.high;
    return (
        <NuqsAdapter>
            <QueryClientProvider client={client}>
                <GameStateContext.Provider value={store}>
                    <div data-pose={pose} style={{ width: 640, height: 520 }}>
                        <Scene
                            position={[-100, 100, -100]}
                            zoom={zoom}
                            pixelRatio={1}
                            quality={quality}
                            animateSprings={false}
                            style={{ width: '100%', height: '100%' }}
                        >
                            <GameCameraRig
                                controlsEnabled={false}
                                initialPosition={cameraPosition}
                                initialTarget={target}
                                initialZoom={zoom}
                            />
                            <Environment
                                quality={quality}
                                weather={weather}
                                noSound
                                displayedStacks={stacks}
                            />
                            <SceneBlockDataBoundary>
                                <RetainedEntitySceneContext.Provider
                                    value={stacks}
                                >
                                    <StaticContactShadows
                                        stacks={stacks}
                                        shadowMapsEnabled
                                    />
                                    <Suspense fallback={null}>
                                        {stacks.flatMap((stack) =>
                                            stack.blocks.map((block) => (
                                                <EntityFactory
                                                    key={block.id}
                                                    name={block.name}
                                                    block={block}
                                                    stack={stack}
                                                    rotation={block.rotation}
                                                    noControl
                                                />
                                            )),
                                        )}
                                        <WinterAnimalMesh
                                            id="WinterFox:fox-sleep"
                                            species="WinterFox"
                                            home={home}
                                            rotation={yaw}
                                            walk={walk}
                                        />
                                        <FoxProbe onPose={setPose} />
                                    </Suspense>
                                </RetainedEntitySceneContext.Provider>
                            </SceneBlockDataBoundary>
                        </Scene>
                    </div>
                </GameStateContext.Provider>
            </QueryClientProvider>
        </NuqsAdapter>
    );
}
