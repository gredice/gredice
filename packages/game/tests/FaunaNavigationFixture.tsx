import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { Cats } from '../src/entities/cats/Cats';
import { gameQualityProfiles } from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

export function FaunaNavigationFixture() {
    const [fencePlaced, setFencePlaced] = useState(false);
    const [client] = useState(() => new QueryClient());
    const [store] = useState(() =>
        createGameState({
            appBaseUrl: '',
            authenticatedGardenQueriesEnabled: false,
            freezeTime: new Date('2026-06-15T08:15:00+02:00'),
            isMock: true,
            winterMode: 'summer',
        }),
    );
    useDisposeGameStateStore(store);
    const report = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const timer = setInterval(() => {
            if (!report.current) return;
            const cat = store
                .getState()
                .faunaWorld.getSpeciesPresences('Cat')[0];
            if (!cat) return;
            const { x, z } = cat.position;
            report.current.dataset.catX = String(x);
            report.current.dataset.catUpdatedAt = String(cat.updatedAt);
            if (fencePlaced && Math.round(x) === 2) {
                if (Math.round(z) === 0)
                    report.current.dataset.crossedFence = 'true';
                else report.current.dataset.usedDetour = 'true';
            }
        }, 30);
        return () => clearInterval(timer);
    }, [fencePlaced, store]);
    const stacks = useMemo(
        (): Stack[] =>
            [0, 1, 2, 3, 4].flatMap((x) =>
                [0, 1].map((z) => ({
                    position: new Vector3(x, 0, z),
                    blocks: [
                        {
                            id: `ground-${x}-${z}`,
                            name: 'Block_Grass',
                            rotation: 0,
                        },
                        ...(x === 0 && z === 0
                            ? [{ id: 'home', name: 'CatPillow', rotation: 0 }]
                            : []),
                        ...(x === 2 && z === 0 && fencePlaced
                            ? [{ id: 'fence', name: 'StoneFence', rotation: 0 }]
                            : []),
                        ...(x === 4 && z === 0
                            ? [{ id: 'tree', name: 'Tree', rotation: 0 }]
                            : []),
                    ],
                })),
            ),
        [fencePlaced],
    );
    return (
        <NuqsAdapter>
            <QueryClientProvider client={client}>
                <GameStateContext.Provider value={store}>
                    <button
                        type="button"
                        onClick={() =>
                            store.getState().triggerAnimalDebugBehavior({
                                species: 'Cat',
                                behavior: 'cover',
                            })
                        }
                    >
                        Seek cover
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            store.getState().triggerAnimalDebugBehavior({
                                species: 'Cat',
                                behavior: 'pillow',
                            })
                        }
                    >
                        Return to pillow
                    </button>
                    <button type="button" onClick={() => setFencePlaced(true)}>
                        Add fence
                    </button>
                    <div
                        ref={report}
                        data-testid="cat-navigation"
                        data-fence-placed={fencePlaced}
                        style={{ width: 300, height: 250 }}
                    >
                        <Scene
                            position={[4, 6, 9]}
                            zoom={40}
                            quality={gameQualityProfiles.medium}
                            adaptiveHighEnabled={false}
                            pixelRatio={1}
                            frameloop="demand"
                        >
                            <Suspense fallback={null}>
                                <Cats stacks={stacks} weatherDisabled />
                            </Suspense>
                        </Scene>
                    </div>
                </GameStateContext.Provider>
            </QueryClientProvider>
        </NuqsAdapter>
    );
}
