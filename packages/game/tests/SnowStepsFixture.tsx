import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Vector3 } from 'three';
import { EntityFactory } from '../src/entities/EntityFactory';
import {
    EntityInstances,
    instancedBlockNames,
} from '../src/entities/EntityInstances';
import { RetainedEntitySceneContext } from '../src/entities/retainedEntitySceneContext';
import {
    type GameQualityTier,
    gameQualityProfiles,
} from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import { getSeasonDebugDates } from '../src/scene/seasonDebugDates';
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';

// Two flights side by side climb from a snow field to a raised one along +X,
// with snow tiles as high as each step beside them.
function level(x: number, z: number) {
    if (x > 0) return 2;
    if (z === 1 && x > -2) return x + 2;
    return 0;
}

const stacks: Stack[] = Array.from({ length: 25 }, (_, i) => {
    const x = (i % 5) - 2;
    const z = Math.floor(i / 5) - 2;
    const steps = (z === -1 || z === 0) && (x === -1 || x === 0);
    const names = Array.from(
        { length: (steps ? x + 1 : level(x, z)) + 1 },
        () => 'Block_Snow',
    );
    if (steps) names.push('WinterSnowSteps');
    return {
        position: new Vector3(x, 0, z),
        blocks: names.map((name, index) => ({
            id: `steps:${x}:${z}:${index}`,
            name,
            rotation: 0,
        })),
    };
});

function Loaded({ onReady }: { onReady: (ready: boolean) => void }) {
    useGameGLTF('BlockSand');
    useGameGLTF('WinterSnowSteps');
    useEffect(() => onReady(true), [onReady]);
    return null;
}

export function SnowStepsFixture({ tier }: { tier: GameQualityTier }) {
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
                            zoom={150}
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
                            <RetainedEntitySceneContext.Provider value={stacks}>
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
                                    <Loaded onReady={setReady} />
                                </Suspense>
                            </RetainedEntitySceneContext.Provider>
                        </Scene>
                    </SceneBlockDataBoundary>
                </div>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
}
