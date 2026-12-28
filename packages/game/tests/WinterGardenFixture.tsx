import { useFrame, useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { Suspense, useMemo, useRef, useState } from 'react';
import { InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import {
    createWinterGarden,
    type WinterGardenId,
} from '../src/arrangements/winterGardens';
import { GameCameraRig } from '../src/controls/GameCameraRig';
import { EntityFactory } from '../src/entities/EntityFactory';
import { StaticContactShadows } from '../src/entities/helpers/StaticContactShadows';
import { RetainedEntitySceneContext } from '../src/entities/retainedEntitySceneContext';
import { WinterVisitors } from '../src/entities/WinterVisitors';
import { currentGardenKeys } from '../src/hooks/currentGardenData';
import { gardenAccountGroupsKeys } from '../src/hooks/useGardenAccountGroups';
import { useGardensKeys } from '../src/hooks/useGardens';
import { getLocalSandboxBlockData } from '../src/localSandboxBlockData';
import { createDefaultLocalSandboxGarden } from '../src/localSandboxGarden';
import { Environment } from '../src/scene/Environment';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import { useSceneTimeInvalidation } from '../src/scene/SceneTime';
import { getSeasonDebugDates } from '../src/scene/seasonDebugDates';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { createDateForGameTimeOfDay } from '../src/utils/timeOfDay';

// What snow lying on a ground piece is drawn as.
const groundPieceSnow = (name: string) => {
    if (name.startsWith('review:WinterCliff')) return 'SnowOverlay';
    if (name.startsWith('review:WinterSnowSteps'))
        return 'WinterSnowSteps_Snow';
    return undefined;
};
// The banks are snow already and take no second layer.
const snowBank = /^review:WinterSnowBorder/;

function Loaded({
    onReady,
    snow,
    small,
}: {
    onReady: (names: string) => void;
    snow: boolean;
    small: boolean;
}) {
    const { scene } = useThree();
    const count = useRef(0);
    useSceneTimeInvalidation('test:winter', count.current < 10);
    useFrame(() => {
        if (++count.current !== 10) return;
        if (snow) {
            const field = scene.getObjectByName('Weather:Snow');
            if (
                !field ||
                Math.hypot(field.position.x, field.position.z) > 0.01
            ) {
                throw new Error('Snow must fall over the garden');
            }
        }
        const names: string[] = [];
        scene.traverse((root) => {
            if (!root.name.startsWith('review:Winter')) return;
            const groundSnow = groundPieceSnow(root.name);
            let meshes = 0;
            root.traverse((node) => {
                if (node instanceof Mesh) meshes++;
            });
            if (!meshes) throw new Error(`Empty model ${root.name}`);
            // This much snow is under the low tier's cutoff, where the snow
            // tiles stay as they are. A ground piece must not turn white
            // between them.
            if (
                snow &&
                groundSnow &&
                Boolean(root.getObjectByName(groundSnow)) === small
            )
                throw new Error(
                    `${root.name} does not match the snow tiles around it`,
                );
            if (snowBank.test(root.name) && root.getObjectByName('SnowOverlay'))
                throw new Error(`${root.name} must not take a snow overlay`);
            names.push(root.name.slice(7));
        });
        onReady(JSON.stringify(names.sort()));
    });
    return null;
}

// Compare the actual batched shadow after the fauna and shadow passes.
function MotionProbe({
    id,
    light,
    onVerified,
}: {
    id: WinterGardenId;
    light: WinterLightMode;
    onVerified: () => void;
}) {
    const { scene } = useThree();
    const start = useRef<Vector3 | null>(null);
    const done = useRef(false);
    const matrix = useMemo(() => new Matrix4(), []);
    const sliding = id === 'slope';
    const visitor =
        light === 'night'
            ? 'WinterOwl'
            : light === 'dawn'
              ? 'WinterRoeDeer'
              : 'WinterRobin';
    useFrame(() => {
        if (done.current) return;
        const species = sliding ? 'WinterPenguin' : 'WinterFox';
        const shadows = scene.getObjectByName('ActorGroundingShadows');
        if (!(shadows instanceof InstancedMesh)) return;
        let animal = scene.getObjectByName(`${species}_Body`);
        while (animal && !animal.name.startsWith(`${species}:`))
            animal = animal.parent ?? undefined;
        if (!animal?.visible) return;
        start.current ??= animal.position.clone();
        if (start.current.distanceTo(animal.position) < 0.48) return;
        if (sliding && animal.rotation.x < 1) return;
        if (!sliding) {
            const guest = scene.getObjectByName(`winter-visitor:${visitor}`);
            if (
                !guest?.visible ||
                guest.scale.x < 0.45 ||
                guest.position.y < 0.39
            )
                return;
        }
        const offset = 0.31 * Math.sin(animal.rotation.x);
        const x = animal.position.x + Math.sin(animal.rotation.y) * offset;
        const z = animal.position.z + Math.cos(animal.rotation.y) * offset;
        for (let i = 0; i < shadows.count; i++) {
            shadows.getMatrixAt(i, matrix);
            const [sx, sy, sz] = matrix.elements.slice(12, 15);
            if (Math.hypot(sx - x, sz - z) < 0.02 && sy >= 0.4 && sy < 0.45) {
                // The fox leaves prints behind; the slope's penguin does not.
                const prints = scene.getObjectByName('SnowFootprints');
                if (
                    !sliding &&
                    !(prints instanceof InstancedMesh && prints.count > 0)
                )
                    return;
                done.current = true;
                onVerified();
                return;
            }
        }
    });
    return null;
}

export type WinterLightMode =
    | 'dawn'
    | 'day'
    | 'dusk'
    | 'night'
    | 'snow'
    | 'mobile';

export function WinterGardenFixture({
    id,
    light,
    small,
    live = false,
}: {
    id: WinterGardenId;
    light: WinterLightMode;
    small: boolean;
    /** Moves, in the garden of a signed-in player instead of the sandbox. */
    live?: boolean;
}) {
    const cameraPosition = useMemo(() => new Vector3(-100, 100, -100), []);
    const target = useMemo(() => new Vector3(0, 0.86, 0), []);
    const zoom = small ? 46 : 96;
    const [ready, setReady] = useState('');
    const [verified, setVerified] = useState(false);
    const stacks = useMemo(() => createWinterGarden(id), [id]);
    const data = useMemo(() => getLocalSandboxBlockData(), []);
    const key = live ? undefined : `winter-review:${id}`;
    const client = useMemo(() => {
        const queries = new QueryClient({
            defaultOptions: { queries: { retry: false, staleTime: Infinity } },
        });
        const garden = createDefaultLocalSandboxGarden({ stacks });
        queries.setQueryData(key ? ['blocks', 'local'] : ['blocks'], data);
        queries.setQueryData(
            currentGardenKeys('winter', garden.id, undefined, key),
            garden,
        );
        queries.setQueryData(useGardensKeys, [garden]);
        queries.setQueryData(gardenAccountGroupsKeys, [
            { accountId: 'test', isCurrent: true, gardens: [garden] },
        ]);
        queries.setQueryData(['weather', 'now', null], null);
        queries.setQueryData(['sorts'], []);
        queries.setQueryData(['operations'], []);
        queries.setQueryData(['currentUser'], null);
        return queries;
    }, [key, data, stacks]);
    const store = useMemo(() => {
        const date = getSeasonDebugDates(2026).winter;
        return createGameState({
            appBaseUrl: '',
            isMock: false,
            localSandboxStorageKey: key,
            localSandboxInitialStacks: stacks,
            authenticatedGardenQueriesEnabled: live,
            winterMode: 'winter',
            freezeTime: createDateForGameTimeOfDay(
                date,
                light === 'dawn'
                    ? 0.2
                    : light === 'night'
                      ? 0.9
                      : light === 'dusk'
                        ? 0.77
                        : 0.5,
            ),
            dayNightCycleDisabled: false,
        });
    }, [key, stacks, light, live]);
    useDisposeGameStateStore(store);
    const quality = gameQualityProfiles[small ? 'low' : 'high'];
    const snow = light === 'snow' || light === 'mobile';
    const weather = useMemo(
        () => ({
            cloudy: snow ? 0.6 : 0,
            foggy: 0,
            rainy: 0,
            snowy: snow ? 0.65 : 0,
            snowAccumulation: snow ? 4 : 0,
            windSpeed: 0,
            windDirection: 0,
        }),
        [snow],
    );
    return (
        <NuqsAdapter>
            <QueryClientProvider client={client}>
                <GameStateContext.Provider value={store}>
                    <div
                        data-ready={ready}
                        data-motion={verified}
                        style={{
                            width: small ? 390 : 850,
                            height: small ? 420 : 650,
                        }}
                    >
                        <Scene
                            position={[-100, 100, -100]}
                            zoom={zoom}
                            pixelRatio={1}
                            quality={quality}
                            fixedTimeSeconds={live ? undefined : 12}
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
                                        shadowMapsEnabled={!small}
                                    />
                                    <Suspense fallback={null}>
                                        {stacks.flatMap((stack) =>
                                            stack.blocks.map((block) => (
                                                <group
                                                    key={block.id}
                                                    name={`review:${block.name}`}
                                                >
                                                    <EntityFactory
                                                        name={block.name}
                                                        block={block}
                                                        stack={stack}
                                                        rotation={
                                                            block.rotation
                                                        }
                                                        noControl
                                                    />
                                                </group>
                                            )),
                                        )}
                                        <WinterVisitors
                                            stacks={stacks}
                                            blockData={data}
                                        />
                                        <Loaded
                                            onReady={setReady}
                                            snow={snow}
                                            small={small}
                                        />
                                        {live && (
                                            <MotionProbe
                                                id={id}
                                                light={light}
                                                onVerified={() =>
                                                    setVerified(true)
                                                }
                                            />
                                        )}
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
