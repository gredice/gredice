import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Vector3 } from 'three';
import { EntityInstances } from '../src/entities/EntityInstances';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import { getSeasonDebugDates } from '../src/scene/seasonDebugDates';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';

// A raised snow field with a ramp between an inner and an outer corner.
// At the far edge one ramp meets grass, which carries shallower snow.
function upperTile(x: number, z: number) {
    if (z < -1 || (x > 0 && z < 1))
        return x === 2 ? 'Block_Grass' : 'Block_Snow';
    if (x === 0 && z === -1) return 'Block_Snow_Reverse_Corner';
    if (x === 0 && z === 1) return 'Block_Snow_Corner';
    if ((x < 0 && z === -1) || (x > 0 && z === 1) || (x === 0 && z === 0))
        return 'Block_Snow_Angle';
}

const stacks = Array.from({ length: 25 }, (_, i) => {
    const x = (i % 5) - 2;
    const z = Math.floor(i / 5) - 2;
    const upper = upperTile(x, z);
    const blocks = [{ name: 'Block_Snow', id: `base:${i}`, rotation: 0 }];
    if (upper)
        blocks.push({ name: upper, id: `top:${i}`, rotation: x === 0 ? 0 : 1 });
    return { position: new Vector3(x, 0, z), blocks };
});

// The terrain batches load independently. A frame with just the flat base
// would also be seamless.
function Loaded({ onReady }: { onReady: (ready: boolean) => void }) {
    useGameGLTF('BlockGrass');
    useGameGLTF('BlockSand');
    useGameGLTF('BlockSandAngle');
    useGameGLTF('BlockTerrainCorner');
    useGameGLTF('BlockTerrainReverseCorner');
    useEffect(() => onReady(true), [onReady]);
    return null;
}

export function SnowSlopeFixture() {
    const [ready, setReady] = useState(false);
    const client = useMemo(() => {
        const queries = new QueryClient();
        queries.setQueryData(['weather', 'now', null], null);
        return queries;
    }, []);
    const store = useMemo(() => {
        const game = createGameState({
            appBaseUrl: '',
            isMock: true,
            freezeTime: getSeasonDebugDates().summer,
        });
        game.setState({ snowCoverage: 1 });
        return game;
    }, []);
    useDisposeGameStateStore(store);
    return (
        <QueryClientProvider client={client}>
            <GameStateContext.Provider value={store}>
                <div data-ready={ready} style={{ width: 920, height: 700 }}>
                    <SceneBlockDataBoundary>
                        <Scene
                            position={[-100, 100, -100]}
                            zoom={115}
                            quality={gameQualityProfiles.high}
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
                                    quality={gameQualityProfiles.high}
                                    renderGroundDecorations={false}
                                />
                                <Loaded onReady={setReady} />
                            </Suspense>
                        </Scene>
                    </SceneBlockDataBoundary>
                </div>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
}
