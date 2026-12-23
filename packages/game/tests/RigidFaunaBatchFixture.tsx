import { useFrame, useThree } from '@react-three/fiber';
import {
    type RefObject,
    Suspense,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { type Group, InstancedMesh, Mesh } from 'three';
import { useActorGroundingShadow } from '../src/entities/animals/ActorGroundingShadows';
import type { ActorGroundingShadowSpecies } from '../src/entities/animals/actorGroundingShadowRegistry';
import { useFaunaRenderFrame } from '../src/entities/animals/FaunaRuntimeProvider';
import { useFaunaActorCulling } from '../src/entities/animals/useFaunaActorCulling';
import { getButterflyWingVariant } from '../src/entities/butterflies/butterflyBehavior';
import {
    butterflyRigidParents,
    cloneButterflyModel,
} from '../src/entities/butterflies/butterflyModel';
import {
    gameQualityProfiles,
    resolveGameQualityProfile,
} from '../src/scene/gameQuality';
import { Scene } from '../src/scene/Scene';
import { readSceneDrawCalls } from '../src/scene/sceneRenderer';
import { useSceneAfterFrame } from '../src/scene/useSceneAfterFrame';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';

// Frame all four actors side by side along the camera's horizontal axis.
const actors = {
    BirdSmall: {
        species: 'bird',
        parents: ['BirdSmall_HeadPivot'],
        position: [-2.42, 0.12, 1.61],
        scale: 1.6,
    },
    Bee: {
        species: 'bee',
        parents: ['Bee_HeadPivot', 'Bee_BodyPivot'],
        position: [-1.12, 0.12, 0.17],
        scale: 1.45,
    },
    Ladybug: {
        species: 'ladybug',
        parents: [
            'Ladybug_ElytraPivot_L',
            'Ladybug_ElytraPivot_R',
            'Ladybug_HeadPivot',
            'Ladybug_BodyPivot',
        ],
        position: [0.5, 0.12, -0.32],
        scale: 1.09,
    },
    Butterfly: {
        species: 'butterfly',
        parents: butterflyRigidParents,
        position: [2.4, 0.12, -1.55],
        scale: 0.95,
    },
} satisfies Record<
    string,
    {
        species: ActorGroundingShadowSpecies;
        parents: string[];
        position: [number, number, number];
        scale: number;
    }
>;

function Model({
    asset,
    batch,
    pose,
}: {
    asset: keyof typeof actors;
    batch: boolean;
    pose: number;
}) {
    const gltf = useGameGLTF(asset);
    const actor = actors[asset];
    const group = useRef<Group>(null);
    const updateShadow = useActorGroundingShadow({
        id: asset,
        species: actor.species,
        primaryCasterCount: 0,
    });
    const variant =
        asset === 'Butterfly'
            ? getButterflyWingVariant(
                  ['sage-rose', 'adriatic-blue', 'copper-cream'][pose],
              )
            : undefined;
    const { scene: model, dispose } = useMemo(() => {
        if (variant) {
            const butterfly = cloneButterflyModel(gltf.scene, variant);
            butterfly.scene.name = `RigidModel:${asset}`;
            return butterfly;
        }
        const clone = gltf.scene.clone(true);
        clone.name = `RigidModel:${asset}`;
        clone.traverse((object) => {
            if (object instanceof Mesh) {
                object.castShadow = false;
                object.receiveShadow = true;
            }
        });
        return { scene: clone, dispose: undefined };
    }, [asset, gltf.scene, variant]);
    useEffect(() => dispose, [dispose]);
    useLayoutEffect(() => {
        function rotate(name: string, axis: 'x' | 'z', amount: number) {
            const pivot = model.getObjectByName(`${asset}_${name}`);
            if (!pivot) throw new Error(`Missing ${asset} pivot ${name}`);
            pivot.rotation[axis] = pose * amount;
        }
        if (asset === 'BirdSmall') {
            rotate('HeadPivot', 'x', 0.27);
            rotate('LegPivot_L', 'x', 0.24);
            rotate('Foot_L', 'x', -0.13);
            return;
        }
        if (asset === 'Butterfly') {
            rotate('BodyPivot', 'x', 0.06);
            rotate('HeadPivot', 'x', 0.04);
            rotate('WingPivot_L', 'z', -0.42);
            rotate('WingPivot_R', 'z', 0.42);
            return;
        }
        for (const [index, name] of actor.parents.entries()) {
            const pivot = model.getObjectByName(name);
            if (!pivot) continue;
            pivot.rotation.y = pose * (index % 2 ? -0.4 : 0.3);
            // Breathing bodies scale unevenly, which only correct normals survive.
            pivot.scale.set(1, 1 - pose * 0.15, 1 + pose * 0.1);
        }
    }, [actor.parents, asset, model, pose]);
    useFaunaActorCulling(model, {
        rigidSource: batch ? gltf.scene : undefined,
        rigidParents: actor.parents,
        smallPartsOnly: asset === 'BirdSmall' || asset === 'Butterfly',
    });
    useFaunaRenderFrame(() => {
        if (!group.current || !updateShadow) return;
        updateShadow({
            actorY: group.current.position.y,
            receiverY: 0,
            visible: true,
            x: group.current.position.x,
            z: group.current.position.z,
            yaw: group.current.rotation.y,
        });
    });
    return (
        <group
            ref={group}
            position={actor.position}
            rotation={[0, pose * 0.6, 0]}
            scale={actor.scale}
        >
            <primitive object={model} />
        </group>
    );
}

type BatchMode = 'none' | 'existing' | 'all';

// WebGL draws each actor as one skin, plus one for the butterfly's unshadowed
// wings. WebGPU joins the rigid parts below each pivot.
function expectedBatchCount(batch: BatchMode, nativeWebGpu: boolean) {
    if (batch === 'none') return 0;
    if (batch === 'existing') return nativeWebGpu ? 8 : 2;
    return nativeWebGpu ? 14 : 5;
}

function Probe({
    output,
    marker,
    batchCount: expectedBatches,
}: {
    output: RefObject<HTMLOutputElement | null>;
    marker: string;
    batchCount: number;
}) {
    const { renderer, scene, camera } = useThree();
    const frames = useRef({ marker, count: 0 });
    useLayoutEffect(() => {
        frames.current = { marker, count: 0 };
        camera.lookAt(0, 0.45, 0);
        camera.updateMatrixWorld();
    }, [camera, marker]);
    useFrame(() => {
        frames.current.count++;
    });
    useSceneAfterFrame(() => {
        let batchCount = 0;
        const geometryIds: string[] = [];
        scene.traverse((object) => {
            if (
                object instanceof Mesh &&
                /^FaunaRigid(Batch|Skin):/.test(object.name)
            ) {
                batchCount++;
                geometryIds.push(object.geometry.uuid);
            }
        });
        const ready =
            frames.current.marker === marker &&
            frames.current.count >= 3 &&
            Object.keys(actors).every((asset) =>
                scene.getObjectByName(`RigidModel:${asset}`),
            ) &&
            batchCount === expectedBatches;
        if (!output.current || !ready) return;
        const shadows = scene.getObjectByName('ActorGroundingShadows');
        output.current.dataset.ready = marker;
        output.current.dataset.result = JSON.stringify({
            calls: readSceneDrawCalls(renderer),
            triangles: renderer.info.render.triangles,
            batchCount,
            geometryIds,
            shadowCount: shadows instanceof InstancedMesh ? shadows.count : 0,
        });
    });
    return null;
}

export function RigidFaunaBatchFixture({
    appBaseUrl,
    batch,
    nativeWebGpu = false,
    pose = 0,
    quality = 'high',
    night = false,
}: {
    appBaseUrl: string;
    batch: BatchMode;
    nativeWebGpu?: boolean;
    pose?: number;
    quality?: keyof typeof gameQualityProfiles | 'auto' | 'auto-constrained';
    night?: boolean;
}) {
    const [store] = useState(() =>
        createGameState({
            appBaseUrl,
            isMock: true,
            authenticatedGardenQueriesEnabled: false,
            freezeTime: new Date('2026-06-01T12:00:00Z'),
        }),
    );
    useDisposeGameStateStore(store);
    const output = useRef<HTMLOutputElement>(null);
    const marker = `${batch}:${pose}:${quality}:${night}`;
    return (
        <div data-testid="rigid-fauna" style={{ width: 1200, height: 384 }}>
            <output ref={output} data-testid="rigid-receipt" />
            <GameStateContext.Provider value={store}>
                <Scene
                    nativeWebGpu={nativeWebGpu}
                    position={[4, 3, 6]}
                    zoom={155}
                    pixelRatio={1}
                    quality={
                        quality === 'auto' || quality === 'auto-constrained'
                            ? resolveGameQualityProfile('auto', undefined, {
                                  coarsePointer: false,
                                  coreCount: quality === 'auto' ? 8 : 4,
                                  dpr: 2,
                                  memoryGb: quality === 'auto' ? 8 : 4,
                                  narrowViewport: false,
                              })
                            : gameQualityProfiles[quality]
                    }
                    baseFramesPerSecond={60}
                    fixedTimeSeconds={43200}
                    suspendWhenOffscreen={false}
                    rendererOptions={{
                        antialias: false,
                        preserveDrawingBuffer: true,
                    }}
                >
                    <ambientLight intensity={night ? 0.15 : 0.8} />
                    <directionalLight
                        castShadow
                        position={[3, 7, 4]}
                        intensity={night ? 0.6 : 3}
                        shadow-mapSize={[2048, 2048]}
                    />
                    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                        <planeGeometry args={[8, 8]} />
                        <meshStandardMaterial color="#b8ad83" />
                    </mesh>
                    <Suspense fallback={null}>
                        <Model
                            asset="BirdSmall"
                            batch={batch === 'all'}
                            pose={pose}
                        />
                        <Model
                            asset="Bee"
                            batch={batch !== 'none'}
                            pose={pose}
                        />
                        <Model
                            asset="Ladybug"
                            batch={batch !== 'none'}
                            pose={pose}
                        />
                        <Model
                            asset="Butterfly"
                            batch={batch === 'all'}
                            pose={pose}
                        />
                    </Suspense>
                    <Probe
                        output={output}
                        marker={marker}
                        batchCount={expectedBatchCount(batch, nativeWebGpu)}
                    />
                </Scene>
            </GameStateContext.Provider>
        </div>
    );
}
