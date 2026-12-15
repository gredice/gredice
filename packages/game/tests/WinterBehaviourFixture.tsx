import { useFrame } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { Suspense, useMemo, useRef, useState } from 'react';
import { Group, Vector3 } from 'three';
import { GameCameraRig } from '../src/controls/GameCameraRig';
import { createFaunaWorld } from '../src/entities/animals/faunaWorld';
import { EntityFactory } from '../src/entities/EntityFactory';
import { RetainedEntitySceneContext } from '../src/entities/retainedEntitySceneContext';
import { WinterAnimalMesh } from '../src/entities/WinterAnimal';
import { createWinterBirdRoam } from '../src/entities/winterBirdRoam';
import {
    createWinterClaims,
    type WinterGround,
    winterCellKey,
} from '../src/entities/winterGround';
import {
    createWinterGroundRoam,
    type WinterGroundRoam,
} from '../src/entities/winterGroundRoam';
import {
    isWinterBird,
    type WinterSpecies,
} from '../src/entities/winterWildlife';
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
const surface = 0.4;
const step = 1 / 60;

/** Three tiles in a row: the animal does its act on one of them. */
function strip({ x, z }: Vector3, ice: boolean): WinterGround {
    const points = [1, 0, -1].map((i) => new Vector3(x + i, surface, z));
    const keys = points.map(winterCellKey);
    return {
        cells: new Map(points.map((point, i) => [keys[i], point])),
        snow: new Set(ice ? [] : keys),
        ice: new Set(ice ? keys : []),
        blocks: new Map(keys.map((key) => [key, key])),
        occupied: new Set(keys),
        targets: (['gift', 'pine', 'log'] as const).map((kind) => ({
            kind,
            point: new Vector3(x - 2, surface, z),
        })),
    };
}

/** Acts that follow from something else than their own debug command. */
const causes: Record<string, string> = { stretch: 'sleep' };
const answers = new Set(['bow', 'wave', 'bound']);

/**
 * The real engine, run ahead to one moment of one act and held there. The
 * mesh poses and places the animal from it as it would in a garden.
 */
function holdAct(
    species: WinterSpecies,
    behavior: string,
    share: number,
    spot: Vector3,
    ice: boolean,
): WinterGroundRoam {
    const id = `hold:${behavior}`;
    const garden = {
        ground: strip(spot, ice),
        home: new Vector3(spot.x + 1, surface, spot.z),
        heading: -Math.PI / 2,
    };
    const visitor = answers.has(behavior)
        ? // The deer runs toward the camera, the others turn to it.
          { x: spot.x + (behavior === 'bound' ? 2.4 : -2.2), z: spot.z }
        : undefined;
    const command =
        species === 'WinterFox' ? (causes[behavior] ?? behavior) : behavior;
    // The same seed plays the same way every time, so one run finds the act
    // and a second one stops inside it.
    function start() {
        const claims = createWinterClaims();
        if (!isWinterBird(species)) {
            const roam = createWinterGroundRoam(species, id);
            roam.update({ ...garden, claims });
            return roam;
        }
        const world = createFaunaWorld({ publishDebugEntries: () => {} });
        const roam = createWinterBirdRoam(species, id, world);
        roam.update({
            ...garden,
            claims,
            night: species === 'WinterOwl',
            perches: [],
            obstacles: [],
        });
        return roam;
    }
    const scout = start();
    const ghost = new Group();
    let frame = 0;
    let began: number | undefined;
    let ended = 0;
    for (; frame < 60 / step; frame++) {
        const sample = scout.sample(ghost, frame * step, {
            command: frame === 1 ? command : undefined,
            visitor,
        });
        if (sample?.behavior === behavior) began ??= frame;
        else if (began !== undefined) break;
        ended = frame;
    }
    if (began === undefined)
        throw new Error(`${species} never did ${behavior}`);
    const held = Math.round(began + share * (ended - began));
    const roam = start();
    let played = 0;
    return {
        sample(actor) {
            let sample = roam.sample(actor, played * step);
            while (played < held) {
                played++;
                sample = roam.sample(actor, played * step, {
                    command: played === 1 ? command : undefined,
                    visitor,
                });
            }
            return sample;
        },
        update: () => {},
        release: () => {},
        targetId: () => id,
    };
}

function Ready({ onReady }: { onReady: () => void }) {
    const frames = useRef(0);
    useFrame(() => {
        if (++frames.current === 12) onReady();
    });
    return null;
}

/** One act of one animal at six moments, in two rows of three. */
export function WinterBehaviourFixture({
    species,
    behavior,
    ice = false,
    zoom = 150,
    from = 0.06,
    to = 0.94,
}: {
    species: WinterSpecies;
    behavior: string;
    ice?: boolean;
    zoom?: number;
    from?: number;
    to?: number;
}) {
    const [ready, setReady] = useState(false);
    const data = useMemo(() => getLocalSandboxBlockData(), []);
    const stacks = useMemo(() => {
        const field: Stack[] = [];
        for (let x = -6; x <= 6; x++)
            for (let z = -6; z <= 6; z++)
                field.push({
                    position: new Vector3(x, 0, z),
                    blocks: [
                        {
                            id: `field:${x}:${z}`,
                            name: ice ? 'WinterLakeIce' : 'Block_Snow',
                            rotation: 0,
                        },
                    ],
                });
        return field;
    }, [ice]);
    const actors = useMemo(
        () =>
            Array.from({ length: 6 }, (_, i) => {
                // Rows run across the screen, the first one at the top.
                const across = (i % 3) - 1;
                const down = i < 3 ? 1 : -1;
                const spot = new Vector3(
                    -2 * across + down,
                    surface,
                    2 * across + down,
                );
                return {
                    spot,
                    roam: holdAct(
                        species,
                        behavior,
                        from + ((to - from) * i) / 5,
                        spot,
                        ice,
                    ),
                };
            }),
        [species, behavior, ice, from, to],
    );
    const key = 'winter-behaviour';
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
    const quality = gameQualityProfiles.high;
    const camera = useMemo(() => new Vector3(-100, 100, -100), []);
    const target = useMemo(() => new Vector3(0, surface + 0.3, 0), []);
    return (
        <NuqsAdapter>
            <QueryClientProvider client={client}>
                <GameStateContext.Provider value={store}>
                    <div
                        data-ready={ready}
                        style={{ width: zoom * 8.2, height: zoom * 3.9 }}
                    >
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
                                initialPosition={camera}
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
                                        {actors.map(({ spot, roam }, i) => (
                                            <WinterAnimalMesh
                                                key={winterCellKey(spot)}
                                                id={`behaviour:${i}`}
                                                species={species}
                                                home={spot}
                                                roam={roam}
                                            />
                                        ))}
                                        <Ready onReady={() => setReady(true)} />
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
