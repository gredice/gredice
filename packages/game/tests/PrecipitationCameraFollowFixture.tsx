import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { useMemo, useState } from 'react';
import { Color, Vector3 } from 'three';
import { GameCameraRig } from '../src/controls/GameCameraRig';
import { magicSnowBlockName } from '../src/entities/magicSnowfallAreas';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { RainDropField } from '../src/scene/Rain/Drops';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataContext } from '../src/scene/SceneBlockDataContext';
import { MagicSnowLayer } from '../src/scene/weather/snow/MagicSnowLayer';
import { SnowLayer } from '../src/scene/weather/snow/SnowLayer';
import { WeatherFrameProvider } from '../src/scene/weather/WeatherFrameContext';
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useGameState,
} from '../src/useGameState';

const overviewPosition = new Vector3(-10, 10, -10);
const overviewTarget = new Vector3(2, 0, 3);

// One magic snow block: its local snowfall stands on it. Without block data
// every block has no height, so the block top is the stack position.
const magicSnowStacks: Stack[] = [
    {
        blocks: [{ id: 'magic-snow', name: magicSnowBlockName, rotation: 0 }],
        position: new Vector3(7, 0, 9),
    },
];
const noBlockData = { data: undefined };
const snowing = { snowy: 1 };

function CharacterCamera({ position }: { position: [number, number, number] }) {
    const view = useGameState((state) => state.gardenAvatarView);

    return view === 'overview' ? null : (
        <PerspectiveCamera makeDefault position={position} />
    );
}

type PrecipitationPositions = {
    activeCamera: string;
    localSnow: string;
    rain: string;
    snow: string;
};

const rainHead = new Color('#a2dcff');
const rainTail = new Color('#2f9aff');
const worldPosition = new Vector3();

function formatPosition({ x, y, z }: { x: number; y: number; z: number }) {
    return JSON.stringify([x, y, z]);
}

function PrecipitationPositionProbe({
    onChange,
}: {
    onChange: (positions: PrecipitationPositions) => void;
}) {
    const camera = useThree((state) => state.camera);
    const scene = useThree((state) => state.scene);

    useFrame(() => {
        const globalWeather = scene.getObjectByName('GlobalWeather');
        const rain = globalWeather?.getObjectByName('Weather:Rain');
        const snow = globalWeather?.getObjectByName('Weather:Snow');
        // The local flakes take their place from the world position of
        // their group, so that is where the local snowfall is.
        const localSnow = scene
            .getObjectByName('MagicSnowfall')
            ?.getObjectByName('MagicSnowfall:Flakes');
        if (!rain || !snow || !localSnow) {
            return;
        }

        onChange({
            activeCamera: formatPosition(camera.position),
            localSnow: formatPosition(
                localSnow.getWorldPosition(worldPosition),
            ),
            rain: formatPosition(rain.position),
            snow: formatPosition(snow.position),
        });
    });

    return null;
}

export function PrecipitationCameraFollowFixture() {
    const [cameraPosition, setCameraPosition] = useState<
        [number, number, number]
    >([10, 3, -6]);
    const [positions, setPositions] = useState<PrecipitationPositions | null>(
        null,
    );
    const queryClient = useMemo(
        () =>
            new QueryClient({
                defaultOptions: { queries: { retry: false } },
            }),
        [],
    );
    const gameStore = useMemo(
        () =>
            createGameState({
                appBaseUrl: 'http://localhost',
                authenticatedGardenQueriesEnabled: false,
                freezeTime: new Date('2026-08-15T12:00:00.000Z'),
                isMock: true,
            }),
        [],
    );

    return (
        <NuqsTestingAdapter>
            <QueryClientProvider client={queryClient}>
                <GameStateContext.Provider value={gameStore}>
                    <div
                        data-active-camera-position={positions?.activeCamera}
                        data-local-snow-position={positions?.localSnow}
                        data-rain-position={positions?.rain}
                        data-snow-position={positions?.snow}
                        data-testid="precipitation-camera-follow-fixture"
                        style={{ height: 400, width: 640 }}
                    >
                        <button
                            type="button"
                            onClick={() =>
                                gameStore
                                    .getState()
                                    .setGardenAvatarView('third-person')
                            }
                        >
                            Enter character mode
                        </button>
                        <button
                            type="button"
                            onClick={() => setCameraPosition([22, 3, 14])}
                        >
                            Move character camera
                        </button>
                        <Scene
                            pixelRatio={1}
                            position={overviewPosition}
                            suspendWhenOffscreen={false}
                            zoom={100}
                        >
                            <SceneBlockDataContext.Provider value={noBlockData}>
                                <WeatherFrameProvider
                                    quality={gameQualityProfiles.high}
                                    snowCover={0}
                                    stacks={undefined}
                                    timeOfDay={0.5}
                                    weather={snowing}
                                >
                                    <group name="GlobalWeather">
                                        <RainDropField
                                            capacity={1}
                                            coreWidthPx={2.5}
                                            count={1}
                                            fallSpeed={7.5}
                                            fallVelocity={0.75}
                                            groundY={0.4}
                                            head={rainHead}
                                            lengthPx={14}
                                            opacity={1}
                                            quadWidthPx={5}
                                            slant={0}
                                            tail={rainTail}
                                            viewHeightPx={400}
                                            windVelocity={0}
                                        />
                                        <SnowLayer />
                                    </group>
                                    <MagicSnowLayer stacks={magicSnowStacks} />
                                </WeatherFrameProvider>
                            </SceneBlockDataContext.Provider>
                            <GameCameraRig
                                controlsEnabled={false}
                                initialPosition={overviewPosition}
                                initialTarget={overviewTarget}
                                initialZoom={100}
                            />
                            <CharacterCamera position={cameraPosition} />
                            <PrecipitationPositionProbe
                                onChange={setPositions}
                            />
                        </Scene>
                    </div>
                </GameStateContext.Provider>
            </QueryClientProvider>
        </NuqsTestingAdapter>
    );
}
