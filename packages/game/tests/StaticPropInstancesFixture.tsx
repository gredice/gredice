import { harvestPumpkinNames } from '@gredice/js/harvestPumpkins';
import { useFrame, useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useState } from 'react';
import {
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    Vector3,
} from 'three';
import { EntityFactory } from '../src/entities/EntityFactory';
import { StaticPropInstances } from '../src/entities/StaticPropInstances';
import { getLocalSandboxBlockData } from '../src/localSandboxBlockData';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataContext } from '../src/scene/SceneBlockDataContext';
import type { Stack } from '../src/types/Stack';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';

// Both copies of each prop sit in one chunk, with water under one set of paths.
const names = [
    'WoodenWalkway',
    'StoneWalkway',
    'SmallWoodenBridge',
    'WoodlandMushrooms',
    'StackedFirewood',
    'SeedDryingRack',
    'HarvestCrate',
    'HarvestCrateOrchard',
    ...harvestPumpkinNames,
];
const blockData = getLocalSandboxBlockData();
const sceneBlockData = { data: blockData };
const stacks = names.flatMap((name, index) =>
    [0, 1].map(
        (copy): Stack => ({
            position: new Vector3(
                index % 6,
                0,
                Math.floor(index / 6) + copy * 3,
            ),
            blocks: [
                {
                    name: 'Block_Grass',
                    id: `${name}:${copy}:ground`,
                    rotation: 0,
                },
                ...(copy === 1 &&
                (name === 'WoodenWalkway' || name === 'SmallWoodenBridge')
                    ? [
                          {
                              name: 'Block_Water',
                              id: `${name}:${copy}:water`,
                              rotation: 0,
                          },
                      ]
                    : []),
                { name, id: `${name}:${copy}`, rotation: copy },
            ],
        }),
    ),
);

function PropInstanceProbe({
    onReady,
    snow,
}: {
    onReady: (result: string) => void;
    snow: boolean;
}) {
    const scene = useThree((state) => state.scene);
    useFrame(() => {
        const placed = scene.getObjectByName('placed-props');
        if (!placed) return;
        scene.updateMatrixWorld(true);
        const batches = new Map<string, InstancedMesh>();
        let snowInstances = 0;
        placed.traverse((object) => {
            if (
                object instanceof InstancedMesh &&
                object.name.startsWith('SnowOverlay:')
            ) {
                snowInstances += object.count;
            }
            if (
                !(object instanceof InstancedMesh) ||
                !object.name.startsWith('BlockInstances:')
            )
                return;
            const [, blockName, partName] = object.name.split(':');
            batches.set(`${blockName}:${partName}`, object);
        });
        const instance = new Matrix4();
        let componentMeshes = 0;
        let matched = 0;
        let doubleBatches = 0;
        for (const batch of batches.values()) {
            if (batch.count === 2) doubleBatches++;
        }
        for (const stack of stacks) {
            const block = stack.blocks.at(-1);
            if (!block) return;
            const preview = scene.getObjectByName(`preview:${block.id}`);
            if (!preview?.children.length) return;
            preview.traverse((object) => {
                if (!(object instanceof Mesh) || object.name === 'SnowOverlay')
                    return;
                componentMeshes++;
                const candidates = object.name
                    ? [batches.get(`${block.name}:${object.name}`)]
                    : [...batches.values()].filter((batch) =>
                          batch.name.startsWith(
                              `BlockInstances:${block.name}:`,
                          ),
                      );
                for (const batch of candidates) {
                    if (
                        !batch ||
                        !(batch.material instanceof MeshStandardMaterial) ||
                        !(object.material instanceof MeshStandardMaterial) ||
                        !batch.material.color.equals(object.material.color)
                    )
                        continue;
                    for (let i = 0; i < batch.count; i++) {
                        batch.getMatrixAt(i, instance);
                        instance.premultiply(batch.matrixWorld);
                        if (
                            instance.elements.every(
                                (value, j) =>
                                    Math.abs(
                                        value - object.matrixWorld.elements[j],
                                    ) < 0.00001,
                            )
                        ) {
                            matched++;
                            return;
                        }
                    }
                }
            });
        }
        if (
            !componentMeshes ||
            matched !== componentMeshes ||
            (snow && snowInstances !== componentMeshes)
        )
            return;
        onReady(
            JSON.stringify({
                componentMeshes,
                batchMeshes: batches.size,
                doubleBatches,
                snowInstances,
            }),
        );
    });
    return null;
}

export function StaticPropInstancesFixture({ snow }: { snow: boolean }) {
    const [result, setResult] = useState('');
    const [store] = useState(() => {
        const state = createGameState({
            appBaseUrl: '',
            isMock: true,
            freezeTime: new Date('2026-09-23T12:00:00+02:00'),
        });
        state.setState({ snowCoverage: snow ? 1 : 0 });
        return state;
    });
    useDisposeGameStateStore(store);
    const [client] = useState(() => {
        const query = new QueryClient();
        query.setQueryData(['blocks', 'local'], blockData);
        return query;
    });
    return (
        <QueryClientProvider client={client}>
            <GameStateContext.Provider value={store}>
                <div
                    data-testid="static-prop-batches"
                    data-result={result}
                    style={{ width: 640, height: 480 }}
                >
                    <Scene
                        position={[-100, 100, -100]}
                        zoom={55}
                        fixedTimeSeconds={12}
                        frameloop="always"
                        animateSprings={false}
                    >
                        <ambientLight intensity={2} />
                        <SceneBlockDataContext.Provider value={sceneBlockData}>
                            <group name="placed-props">
                                <StaticPropInstances stacks={stacks} />
                            </group>
                            <group visible={false}>
                                {stacks.map((stack) => {
                                    const block = stack.blocks.at(-1);
                                    return (
                                        block && (
                                            <Suspense
                                                key={block.id}
                                                fallback={null}
                                            >
                                                <group
                                                    name={`preview:${block.id}`}
                                                >
                                                    <EntityFactory
                                                        noControl
                                                        name={block.name}
                                                        stack={stack}
                                                        block={block}
                                                        rotation={
                                                            block.rotation
                                                        }
                                                    />
                                                </group>
                                            </Suspense>
                                        )
                                    );
                                })}
                            </group>
                            {!result && (
                                <PropInstanceProbe
                                    onReady={setResult}
                                    snow={snow}
                                />
                            )}
                        </SceneBlockDataContext.Provider>
                    </Scene>
                </div>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
}
