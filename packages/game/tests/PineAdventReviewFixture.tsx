import { useFrame } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { Suspense, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { GameCameraRig } from '../src/controls/GameCameraRig';
import { EntityFactory } from '../src/entities/EntityFactory';
import { StaticContactShadows } from '../src/entities/helpers/StaticContactShadows';
import { RetainedEntitySceneContext } from '../src/entities/retainedEntitySceneContext';
import { GameFlagsContext } from '../src/GameFlagsContext';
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
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { createDateForGameTimeOfDay } from '../src/utils/timeOfDay';

export type PineAdventReviewLight = 'day' | 'dusk' | 'night';
export type PineAdventReviewLayout = 'single' | 'scene';

function Loaded({ onReady }: { onReady: () => void }) {
    const count = useRef(0);
    useSceneTimeInvalidation('test:pine-advent', count.current < 14);
    useFrame(() => {
        if (++count.current === 14) onReady();
    });
    return null;
}

function createStacks(layout: PineAdventReviewLayout, quarter: number) {
    const size = layout === 'single' ? 1 : 2;
    const props = new Map<string, string>();
    props.set('0:0', 'PineAdvent');
    if (layout === 'scene') {
        props.set('2:1', 'PineAdvent');
        props.set('-1:2', 'Pine');
        props.set('-2:-1', 'GiftBox_RedWhite');
        props.set('1:-2', 'Snowman');
    }
    const stacks: Stack[] = [];
    for (let x = -size; x <= size; x++) {
        for (let z = -size; z <= size; z++) {
            const name = props.get(`${x}:${z}`);
            stacks.push({
                position: new Vector3(x, 0, z),
                blocks: [
                    { id: `pine:${x}:${z}:0`, name: 'Block_Snow', rotation: 0 },
                    ...(name
                        ? [
                              {
                                  id: `pine:${x}:${z}:1`,
                                  name,
                                  rotation: quarter,
                              },
                          ]
                        : []),
                ],
            });
        }
    }
    return stacks;
}

export function PineAdventReviewFixture({
    light,
    layout,
    zoom,
    details,
    days,
    quarter = 0,
    view = 0,
    tier = 'high',
    snowCm,
    targetY = 1.6,
    width = 700,
    height = 700,
}: {
    light: PineAdventReviewLight;
    layout: PineAdventReviewLayout;
    zoom: number;
    /** The tree details flag: leaf sprays instead of the smooth model. */
    details: boolean;
    /** Opened Advent days, which decide how many decorations hang. */
    days: number;
    /** Quarter turns of the trees. */
    quarter?: number;
    /** Quarter turns of the camera round the garden, from its home corner. */
    view?: number;
    /** The quality tier: lower tiers draw the pine with fewer, larger sprays. */
    tier?: keyof typeof gameQualityProfiles;
    /** Lying snow outside winter; leave out for the fixed winter cover. */
    snowCm?: number;
    targetY?: number;
    width?: number;
    height?: number;
}) {
    const cameraPosition = useMemo(() => {
        const azimuth = (view * Math.PI) / 2 + (5 * Math.PI) / 4;
        const reach = Math.hypot(100, 100);
        return new Vector3(
            Math.sin(azimuth) * reach,
            100,
            Math.cos(azimuth) * reach,
        );
    }, [view]);
    const target = useMemo(() => new Vector3(0, targetY, 0), [targetY]);
    const [ready, setReady] = useState(false);
    const stacks = useMemo(
        () => createStacks(layout, quarter),
        [layout, quarter],
    );
    const data = useMemo(() => getLocalSandboxBlockData(), []);
    const key = 'pine-advent-review';
    const client = useMemo(() => {
        const queries = new QueryClient({
            defaultOptions: { queries: { retry: false, staleTime: Infinity } },
        });
        const garden = createDefaultLocalSandboxGarden({ stacks });
        queries.setQueryData(['blocks', 'local'], data);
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
        // The tree reads its progress from the past calendar's cache.
        queries.setQueryData(
            ['occasions', 'advent', 'calendar-2025', undefined, undefined],
            {
                openedCount: days,
                days: Array.from({ length: 24 }, (_, index) => ({
                    day: index + 1,
                    opened: index < days,
                })),
            },
        );
        return queries;
    }, [data, stacks, days]);
    const store = useMemo(() => {
        const dates = getSeasonDebugDates(2026);
        const date = snowCm === undefined ? dates.winter : dates.lateAutumn;
        return createGameState({
            appBaseUrl: '',
            isMock: false,
            localSandboxStorageKey: key,
            localSandboxInitialStacks: stacks,
            authenticatedGardenQueriesEnabled: false,
            winterMode: snowCm === undefined ? 'winter' : 'summer',
            freezeTime: createDateForGameTimeOfDay(
                date,
                light === 'night' ? 0.9 : light === 'dusk' ? 0.77 : 0.5,
            ),
            dayNightCycleDisabled: false,
        });
    }, [stacks, light, snowCm]);
    useDisposeGameStateStore(store);
    const quality = gameQualityProfiles[tier];
    const weather = useMemo(
        () => ({
            cloudy: 0,
            foggy: 0,
            rainy: 0,
            snowy: 0,
            snowAccumulation: snowCm ?? 0,
            windSpeed: 0,
            windDirection: 0,
        }),
        [snowCm],
    );
    const flags = useMemo(
        () => ({ enableGardenTreeDetailsFlag: details }),
        [details],
    );
    return (
        <NuqsAdapter>
            <QueryClientProvider client={client}>
                <GameStateContext.Provider value={store}>
                    <GameFlagsContext.Provider value={flags}>
                        <div data-ready={ready} style={{ width, height }}>
                            <Scene
                                position={cameraPosition.toArray()}
                                zoom={zoom}
                                pixelRatio={1}
                                quality={quality}
                                fixedTimeSeconds={12}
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
                                                        rotation={
                                                            block.rotation
                                                        }
                                                        noControl
                                                    />
                                                )),
                                            )}
                                            <Loaded
                                                onReady={() => setReady(true)}
                                            />
                                        </Suspense>
                                    </RetainedEntitySceneContext.Provider>
                                </SceneBlockDataBoundary>
                            </Scene>
                        </div>
                    </GameFlagsContext.Provider>
                </GameStateContext.Provider>
            </QueryClientProvider>
        </NuqsAdapter>
    );
}
