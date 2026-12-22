import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Vector3 } from 'three';
import { AutumnShrub } from '../src/entities/AutumnShrub';
import { Bush } from '../src/entities/Bush';
import { EntityInstances } from '../src/entities/EntityInstances';
import { FenceGate } from '../src/entities/FenceGate';
import { GardenBox } from '../src/entities/GardenBox';
import { QueuedPlacementDropAnimation } from '../src/entities/helpers/PlacementDropAnimation';
import { OutletDisplayTable } from '../src/entities/OutletDisplayTable';
import { SeasonalMaple } from '../src/entities/SeasonalMaple';
import { Tree } from '../src/entities/Tree';
import { WoodenBench } from '../src/entities/WoodenBench';
import { GameFlagsContext } from '../src/GameFlagsContext';
import { ParticleSystemProvider } from '../src/particles/ParticleSystem';
import { AutumnLeaves } from '../src/scene/AutumnLeaves';
import type { GameQualityTier } from '../src/scene/gameQuality';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import { animated, useSpring } from '../src/scene/sceneSpring';
import { getSeasonDebugDates } from '../src/scene/seasonDebugDates';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { AutumnSceneProbe } from './AutumnSceneProbe';

const vegetationModels = { Tree, Bush, AutumnShrub, SeasonalMaple };
const smoothCrowns = { enableGardenTreeDetailsFlag: false };

function MovingAutumnBench({ targetX }: { targetX: number }) {
    const stack = useMemo(
        () => ({
            position: new Vector3(10, 0, 1.5),
            blocks: [{ name: 'WoodenBench', id: 'moving-bench', rotation: 0 }],
        }),
        [],
    );
    const [{ offsetX }, api] = useSpring(() => ({
        from: { offsetX: 0 },
        config: { tension: 120, friction: 24 },
    }));
    useEffect(() => {
        void api.start({ offsetX: targetX - 10 });
    }, [api, targetX]);
    return (
        <animated.group position-x={offsetX}>
            <WoodenBench stack={stack} block={stack.blocks[0]} rotation={0} />
        </animated.group>
    );
}

export function AutumnVisualFixture({
    stage = 'midAutumn',
    vegetation = 'Tree',
    smoothCanopies = false,
    sceneTier = 'low',
    weatherDisabled = false,
    calendarDate,
    disabled = false,
    snow = 0,
    lighting = 'day',
    instanced = false,
    zoom = 95,
    leaves = false,
    gusts = false,
    wind = 3,
    rain = 0,
    tier = 'high',
    ground = false,
    groundDecorations = false,
    entities = false,
    partEntities = false,
    partRotation = 0,
    animateSprings = false,
    standaloneBox = false,
    motionDrop = false,
    movingBenchTargetX,
    focus,
    cameraHeight = 4,
}: {
    vegetation?: keyof typeof vegetationModels;
    smoothCanopies?: boolean;
    /** The seasonal baselines use a Low scene with independent leaf and ground budgets. */
    sceneTier?: GameQualityTier;
    weatherDisabled?: boolean;
    stage?: keyof ReturnType<typeof getSeasonDebugDates>;
    calendarDate?: readonly [year: number, month: number, day: number];
    disabled?: boolean;
    snow?: number;
    lighting?: 'day' | 'twilight' | 'cloudy';
    zoom?: number;
    leaves?: boolean;
    gusts?: boolean;
    wind?: number;
    rain?: number;
    tier?: GameQualityTier;
    instanced?: boolean;
    ground?: boolean;
    groundDecorations?: boolean;
    entities?: boolean;
    partEntities?: boolean;
    partRotation?: number;
    animateSprings?: boolean;
    standaloneBox?: boolean;
    motionDrop?: boolean;
    movingBenchTargetX?: number;
    focus?: readonly [number, number, number];
    cameraHeight?: number;
}) {
    const [ready, setReady] = useState('');
    const [sprigColors, setSprigColors] = useState('');
    const [leafCount, setLeafCount] = useState(0);
    const [leafHeights, setLeafHeights] = useState('');
    const [gustCount, setGustCount] = useState(0);
    const [groundCount, setGroundCount] = useState(0);
    const [settledLeafLengths, setSettledLeafLengths] = useState('');
    const [groundDecorationCount, setGroundDecorationCount] = useState(0);
    const [entityCount, setEntityCount] = useState(0);
    const [partCount, setPartCount] = useState(0);
    const [partMismatchFrames, setPartMismatchFrames] = useState(0);
    const [partMotionSamples, setPartMotionSamples] = useState(0);
    const [partMismatchDetail, setPartMismatchDetail] = useState('');
    const [dropMotionSamples, setDropMotionSamples] = useState(0);
    const boxStack = useMemo(
        () => ({
            position: new Vector3(0, 0, -1.5),
            blocks: [
                {
                    name: 'GardenBox',
                    id: 'standalone-box',
                    rotation: partRotation % 4,
                },
            ],
        }),
        [partRotation],
    );
    const stacks = useMemo(
        () => [
            ...[-1.4, 0, 1.4].map((x, index) => ({
                position: new Vector3(x, 0, 0),
                blocks: [
                    ...(ground
                        ? [
                              {
                                  name:
                                      index === 2
                                          ? 'Block_Grass_Angle'
                                          : 'Block_Grass',
                                  id: `ground:${index}`,
                                  rotation: index,
                              },
                          ]
                        : []),
                    {
                        name: vegetation,
                        id: `autumn-fixture:${index}`,
                        rotation: 0,
                    },
                ],
            })),
            ...(entities
                ? [
                      'Stool',
                      'StoneMedium',
                      'GiftBox_BlueWhite',
                      'Raised_Bed',
                      'Fence',
                  ].map((name, index) => ({
                      position: new Vector3(
                          ((index % 3) - 1) * 1.4,
                          0,
                          1.3 + Math.floor(index / 3) * 1.4,
                      ),
                      blocks: [
                          { name, id: `surface:${index}`, rotation: index % 4 },
                      ],
                  }))
                : []),
            ...(partEntities
                ? [
                      'WoodenBench',
                      'OutletDisplayTable',
                      'GardenBox',
                      'StoneLarge',
                      'FenceGate',
                      'StoneFenceGate',
                      'PolishedStoneFenceGate',
                  ].map((name, index) => ({
                      position: new Vector3(
                          ((index % 3) - 1) * 2.2,
                          0,
                          1.8 + Math.floor(index / 3) * 1.5,
                      ),
                      blocks: [
                          {
                              name,
                              id: `part-surface:${index}`,
                              rotation: partRotation % 4,
                          },
                      ],
                  }))
                : []),
            ...(partEntities
                ? [-2.2, 0, 2.2].map((x, index) => ({
                      position: new Vector3(x, 0, 4.5),
                      blocks: [
                          {
                              name: 'Tree',
                              id: `part-tree:${index}`,
                              rotation: 0,
                          },
                      ],
                  }))
                : []),
        ],
        [ground, entities, partEntities, partRotation, vegetation],
    );
    const client = useMemo(() => new QueryClient(), []);
    const store = useMemo(() => {
        const next = createGameState({
            appBaseUrl: '',
            isMock: true,
            freezeTime: calendarDate
                ? new Date(
                      calendarDate[0],
                      calendarDate[1] - 1,
                      calendarDate[2],
                      12,
                  )
                : getSeasonDebugDates()[stage],
        });
        next.setState({
            weatherVisualizationDisabled: disabled,
            snowCoverage: snow,
            rainSurfaceIntensity: rain,
        });
        return next;
    }, [stage, calendarDate, disabled, snow, rain]);
    useDisposeGameStateStore(store);
    const Foliage = vegetationModels[vegetation];
    const fixture = (
        <QueryClientProvider client={client}>
            <GameStateContext.Provider value={store}>
                <div
                    data-testid="autumn-scene"
                    data-canopies={ready}
                    data-sprigs={sprigColors}
                    data-leaves={leafCount}
                    data-leaf-heights={leafHeights}
                    data-gust-leaves={gustCount}
                    data-ground-leaves={groundCount}
                    data-settled-leaf-lengths={settledLeafLengths}
                    data-ground-decorations={groundDecorationCount}
                    data-entity-leaves={entityCount}
                    data-part-leaves={partCount}
                    data-part-mismatch-frames={partMismatchFrames}
                    data-part-motion-samples={partMotionSamples}
                    data-part-mismatch-detail={partMismatchDetail}
                    data-drop-motion-samples={dropMotionSamples}
                    style={{ width: 640, height: 420 }}
                >
                    {standaloneBox && (
                        <>
                            <button
                                type="button"
                                data-testid="open-autumn-box"
                                onClick={() =>
                                    store.setState({
                                        openGardenBoxBlockId: 'standalone-box',
                                    })
                                }
                            >
                                Open box
                            </button>
                            <button
                                type="button"
                                data-testid="close-autumn-box"
                                onClick={() =>
                                    store.setState({
                                        openGardenBoxBlockId: null,
                                    })
                                }
                            >
                                Close box
                            </button>
                        </>
                    )}
                    {motionDrop && (
                        <button
                            type="button"
                            data-testid="start-autumn-combined-motion"
                            onClick={() => {
                                store
                                    .getState()
                                    .queueBlockPlacementDropAnimation(
                                        'part-surface:0',
                                        { mutationConfirmed: true },
                                    );
                                store.setState({
                                    openGardenBoxBlockId: 'standalone-box',
                                });
                            }}
                        >
                            Start motion
                        </button>
                    )}
                    <SceneBlockDataBoundary>
                        <Scene
                            position={[
                                4 + (focus?.[0] ?? 0),
                                cameraHeight + (focus?.[1] ?? 0),
                                6 + (focus?.[2] ?? 0),
                            ]}
                            zoom={zoom}
                            quality={gameQualityProfiles[sceneTier]}
                            fixedTimeSeconds={gusts ? 10.7 : 12}
                            animateSprings={animateSprings}
                            style={{ width: '100%', height: '100%' }}
                        >
                            <color attach="background" args={['#e7e2cc']} />
                            <ambientLight
                                intensity={lighting === 'twilight' ? 0.45 : 1.5}
                            />
                            <directionalLight
                                position={[4, 8, 3]}
                                intensity={
                                    lighting === 'cloudy'
                                        ? 0.4
                                        : lighting === 'twilight'
                                          ? 0.6
                                          : 2
                                }
                                color={
                                    lighting === 'twilight'
                                        ? '#efac78'
                                        : '#ffffff'
                                }
                            />
                            {leaves && (
                                <AutumnLeaves
                                    tier={tier}
                                    windSpeed={wind}
                                    windDirection={90}
                                    stacks={gusts ? stacks : undefined}
                                    gardenId={7}
                                    rain={rain}
                                    snow={snow}
                                    enabled={!disabled}
                                />
                            )}
                            <Suspense fallback={null}>
                                {instanced ? (
                                    <>
                                        <EntityInstances
                                            weatherDisabled={weatherDisabled}
                                            stacks={stacks}
                                            quality={
                                                gameQualityProfiles[
                                                    ground ||
                                                    entities ||
                                                    partEntities
                                                        ? tier
                                                        : sceneTier
                                                ]
                                            }
                                            weather={{
                                                windSpeed: 0,
                                                windDirection: 0,
                                            }}
                                            renderGroundDecorations={
                                                groundDecorations
                                            }
                                        />
                                        {partEntities &&
                                            stacks.map((stack) => {
                                                const block =
                                                    stack.blocks.at(-1);
                                                if (!block) return null;
                                                const props = {
                                                    stack,
                                                    block,
                                                    rotation: block.rotation,
                                                };
                                                if (
                                                    block.name === 'WoodenBench'
                                                )
                                                    return motionDrop ? (
                                                        <ParticleSystemProvider
                                                            key={block.id}
                                                        >
                                                            <QueuedPlacementDropAnimation
                                                                block={block}
                                                                particlePosition={[
                                                                    stack
                                                                        .position
                                                                        .x,
                                                                    0,
                                                                    stack
                                                                        .position
                                                                        .z,
                                                                ]}
                                                            >
                                                                <WoodenBench
                                                                    {...props}
                                                                />
                                                            </QueuedPlacementDropAnimation>
                                                        </ParticleSystemProvider>
                                                    ) : (
                                                        <WoodenBench
                                                            key={block.id}
                                                            {...props}
                                                        />
                                                    );
                                                if (
                                                    block.name ===
                                                    'OutletDisplayTable'
                                                )
                                                    return (
                                                        <OutletDisplayTable
                                                            key={block.id}
                                                            {...props}
                                                        />
                                                    );
                                                if (
                                                    block.name ===
                                                        'FenceGate' ||
                                                    block.name ===
                                                        'StoneFenceGate' ||
                                                    block.name ===
                                                        'PolishedStoneFenceGate'
                                                )
                                                    return (
                                                        <FenceGate
                                                            key={block.id}
                                                            {...props}
                                                        />
                                                    );
                                                return null;
                                            })}
                                        {standaloneBox && (
                                            <GardenBox
                                                stack={boxStack}
                                                block={boxStack.blocks[0]}
                                                rotation={partRotation % 4}
                                            />
                                        )}
                                        {movingBenchTargetX !== undefined && (
                                            <MovingAutumnBench
                                                targetX={movingBenchTargetX}
                                            />
                                        )}
                                    </>
                                ) : (
                                    stacks.map((stack) => (
                                        <Foliage
                                            weatherDisabled={weatherDisabled}
                                            key={stack.blocks[0].id}
                                            stack={stack}
                                            block={stack.blocks[0]}
                                            rotation={0}
                                        />
                                    ))
                                )}
                                <AutumnSceneProbe
                                    onReady={setReady}
                                    onSprigColors={setSprigColors}
                                    onLeafCount={setLeafCount}
                                    onLeafHeights={setLeafHeights}
                                    onGustCount={setGustCount}
                                    onGroundCount={setGroundCount}
                                    onSettledLeafLengths={
                                        ground && (entities || partEntities)
                                            ? setSettledLeafLengths
                                            : undefined
                                    }
                                    onGroundDecorationCount={
                                        groundDecorations
                                            ? setGroundDecorationCount
                                            : undefined
                                    }
                                    onEntityCount={setEntityCount}
                                    onPartCount={setPartCount}
                                    onPartMismatchFrames={setPartMismatchFrames}
                                    onPartMotionSamples={setPartMotionSamples}
                                    onPartMismatchDetail={setPartMismatchDetail}
                                    onDropMotionSamples={setDropMotionSamples}
                                    focus={focus}
                                />
                            </Suspense>
                        </Scene>
                    </SceneBlockDataBoundary>
                </div>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
    if (!smoothCanopies) return fixture;
    return (
        <GameFlagsContext.Provider value={smoothCrowns}>
            {fixture}
        </GameFlagsContext.Provider>
    );
}
