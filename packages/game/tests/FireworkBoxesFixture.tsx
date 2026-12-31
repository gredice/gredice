import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { Vector3 } from 'three';
import { EntityFactory } from '../src/entities/EntityFactory';
import {
    type FireworkBoxName,
    fireworkBoxes,
} from '../src/fireworkBoxes/fireworkBoxes';
import { getFireworkBoxLaunchStore } from '../src/fireworkBoxes/fireworkBoxLaunchStore';
import { GameFlagsContext } from '../src/GameFlagsContext';
import { ParticleSystemProvider } from '../src/particles/ParticleSystem';
import { Environment } from '../src/scene/Environment';
import { Scene } from '../src/scene/Scene';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

const times = {
    day: '2026-12-31T12:00:00+01:00',
    night: '2026-12-31T23:30:00+01:00',
};
// Two rows along the screen, so no box hides another.
const places = [
    [-1.5, 1.5],
    [0, 0],
    [1.5, -1.5],
    [-1, 3],
    [0.5, 1.5],
    [2, 0],
    [3.5, -1.5],
];

/** The firework boxes side by side, closed or lit. Draws no fireworks. */
export function FireworkBoxesFixture({
    boxes = fireworkBoxes.map(({ name }) => name),
    lit = false,
    snow = 0,
    time = 'day',
    zoom = 95,
}: {
    boxes?: readonly FireworkBoxName[];
    lit?: boolean;
    /** Lying snow in centimetres. */
    snow?: number;
    time?: keyof typeof times;
    zoom?: number;
}) {
    const client = useMemo(() => new QueryClient(), []);
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '',
                freezeTime: new Date(times[time]),
                isMock: true,
                winterMode: 'winter',
            }),
        [time],
    );
    useDisposeGameStateStore(store);
    const stacks = useMemo(
        () =>
            boxes.map((name, index) => {
                const [x = 0, z = 0] =
                    boxes.length === 1 ? [] : (places[index] ?? []);
                return {
                    position: new Vector3(x, 0, z),
                    // This camera looks from the corner a box faces at rest.
                    blocks: [{ id: name, name, rotation: 0 }],
                };
            }),
        [boxes],
    );
    useEffect(() => {
        store.getState().setWeather({
            cloudy: 0,
            foggy: 0,
            rainy: 0,
            snowAccumulation: snow,
            snowy: 0,
            thundery: 0,
        });
    }, [snow, store]);
    useEffect(() => {
        const launches = getFireworkBoxLaunchStore(store);
        if (!lit) return;
        for (const box of boxes)
            launches.getState().launch({
                blockId: box,
                box,
                position: { x: 0, y: 0, z: 0 },
            });
        return () => {
            for (const { id } of launches.getState().launches)
                launches.getState().finish(id);
        };
    }, [boxes, lit, store]);

    return (
        <QueryClientProvider client={client}>
            <GameStateContext.Provider value={store}>
                <GameFlagsContext.Provider value={{}}>
                    <div style={{ height: 560, width: '100%' }}>
                        <Scene position={100} zoom={zoom}>
                            <ParticleSystemProvider>
                                <Environment noSound />
                                {stacks.map((stack) =>
                                    stack.blocks.map((block) => (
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
                            </ParticleSystemProvider>
                        </Scene>
                    </div>
                </GameFlagsContext.Provider>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
}
