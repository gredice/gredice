import { PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    type RefObject,
    Suspense,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import { InstancedMesh, Mesh, OrthographicCamera, Vector3 } from 'three';
import { EntityFactory } from '../src/entities/EntityFactory';
import { EntityInstancesBlock } from '../src/entities/EntityInstancesBlock';
import { StaticRenderPacketBatchProvider } from '../src/scene/compiler/StaticRenderPacketBatch';
import {
    type GameQualityTier,
    gameQualityProfiles,
} from '../src/scene/gameQuality';
import {
    bindIdleBreathingWorldMaterial,
    createIdleBreathingWorldUniforms,
    idleBreathingAmplitudes,
} from '../src/scene/idleBreathing';
import { ModelLodGroup } from '../src/scene/modelLod/ModelLodGroup';
import { createModelLodFadeMaterial } from '../src/scene/modelLod/modelLodFade';
import { getRenderedModelLodLevel } from '../src/scene/modelLodGeometries';
import { Scene } from '../src/scene/Scene';
import { SceneBlockDataBoundary } from '../src/scene/SceneBlockDataBoundary';
import {
    useSceneAfterRenderSubscription,
    useSceneRenderRequest,
    useSceneTimeUniform,
} from '../src/scene/SceneTime';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
} from '../src/useGameState';
import { useGameGLTF } from '../src/utils/useGameGLTF';

const block = { id: 'lod-cart', name: 'ChestnutRoastingCart', rotation: 0 };
const stack = { position: new Vector3(0, 0, 0), blocks: [block] };
const stacks = [
    stack,
    {
        position: new Vector3(1.7, 0, 0),
        blocks: [{ ...block, id: 'lod-cart-2' }],
    },
];
// Both placements share the same 8 × 8 render chunk. The avatar lens sees
// the second cart 1.5 units away and the first one 8.5 units away. Separate
// the carts horizontally so the near one's stall does not hide the far one.
const depthStacks = [stack, { ...stacks[1], position: new Vector3(3, 0, 7) }];

function InstancedCarts({
    perspective,
    includeRoaster,
    snowEnabled,
}: {
    perspective: boolean;
    includeRoaster: boolean;
    snowEnabled: boolean;
}) {
    const { nodes } = useGameGLTF('ChestnutRoastingCart');
    const cart = nodes.ChestnutRoastingCart_Cart;
    return (
        <SceneBlockDataBoundary>
            <StaticRenderPacketBatchProvider>
                <EntityInstancesBlock
                    name={block.name}
                    stacks={perspective ? depthStacks : stacks}
                    geometry={cart.geometry}
                    material={cart.material}
                    batchStaticMaterial
                    renderSnow={snowEnabled}
                    snow={snowEnabled ? {} : undefined}
                />
                {includeRoaster && (
                    <EntityInstancesBlock
                        name={block.name}
                        stacks={perspective ? depthStacks : stacks}
                        geometry={nodes.ChestnutRoastingCart_Roaster.geometry}
                        material={cart.material}
                        batchStaticMaterial
                        renderSnow={false}
                    />
                )}
            </StaticRenderPacketBatchProvider>
        </SceneBlockDataBoundary>
    );
}

function ShrubWood({ output }: { output: RefObject<HTMLDivElement | null> }) {
    const { nodes, materials } = useGameGLTF('AutumnShrub');
    const time = useSceneTimeUniform();
    const wood = useMemo(() => {
        // Recreate the hook ordering from a shrub rebound during an earlier fade.
        // The inherited outgoing mask is fully visible when the next fade starts.
        const material = createModelLodFadeMaterial(
            materials['Material.AutumnShrub.Wood'],
            false,
            { value: 0 },
        );
        const uniforms = createIdleBreathingWorldUniforms(time);
        uniforms.grediceIdleBreathAmplitude.value =
            idleBreathingAmplitudes.shrub;
        bindIdleBreathingWorldMaterial(material, uniforms);
        return material;
    }, [materials, time]);
    useLayoutEffect(() => () => wood.dispose(), [wood]);
    return (
        <mesh
            geometry={nodes.AutumnShrub_Wood.geometry}
            material={wood}
            name={nodes.AutumnShrub_Wood.name}
            onAfterRender={(renderer, _scene, _camera, _geometry, drawn) => {
                if (drawn === wood || !output.current) return;
                const gl = renderer.getContext();
                const program: unknown = gl.getParameter(gl.CURRENT_PROGRAM);
                if (!(program instanceof WebGLProgram)) return;
                const shaders = gl.getAttachedShaders(program) ?? [];
                const source = shaders
                    .map((shader) => gl.getShaderSource(shader))
                    .join('\n');
                Object.assign(output.current.dataset, {
                    woodFadeMasks:
                        source.match(/float modelLodNoise =/g)?.length ?? 0,
                    woodBreathes:
                        gl.getUniformLocation(
                            program,
                            'grediceIdleBreathWorldPivot',
                        ) !== null,
                    woodLinked: gl.getProgramParameter(program, gl.LINK_STATUS),
                });
            }}
        />
    );
}

function ModelLodProbe({
    output,
    tier,
    zoom,
}: {
    output: RefObject<HTMLDivElement | null>;
    tier: GameQualityTier;
    zoom: number;
}) {
    const { camera, gl, scene } = useThree();
    const subscribe = useSceneAfterRenderSubscription();
    const requestRender = useSceneRenderRequest();
    useLayoutEffect(() => {
        const orthographic = camera instanceof OrthographicCamera;
        if (orthographic) camera.zoom = zoom;
        camera.lookAt(orthographic ? 0.5 : 2, 0.65, 0);
        camera.updateProjectionMatrix();
        requestRender('test:lod-camera');
        let peak = 0;
        let minimum = Infinity;
        let peakFadingInstances = 0;
        return subscribe(() => {
            if (!output.current) return;
            const triangles = gl.info.render.triangles;
            let packetInstances = 0;
            const cartLodLevels = new Set<number>();
            let snowInstances = 0;
            let fadingInstances = 0;
            let fadingMeshes = 0;
            scene.traverseVisible((object) => {
                if (
                    object.name.endsWith(':ModelLodFade') ||
                    object.name.endsWith(':lod-fade')
                )
                    fadingMeshes++;
                if (
                    object instanceof Mesh &&
                    object.name === 'ChestnutRoastingCart_Cart'
                )
                    cartLodLevels.add(
                        getRenderedModelLodLevel(object.geometry),
                    );
                if (object.name === 'SnowOverlay') snowInstances++;
                if (!(object instanceof InstancedMesh)) return;
                if (
                    object.name.startsWith('StaticRenderPacket:') &&
                    (object.name.endsWith(':singleton') ||
                        object.name.endsWith(':native-instances'))
                ) {
                    packetInstances += object.count;
                    if (object.count > 0)
                        cartLodLevels.add(
                            getRenderedModelLodLevel(object.geometry),
                        );
                }
                if (object.name.startsWith('SnowOverlay:'))
                    snowInstances += object.count;
                if (object.name.endsWith(':lod-fade'))
                    fadingInstances += object.count;
            });
            peakFadingInstances = Math.max(
                peakFadingInstances,
                fadingInstances,
            );
            peak = Math.max(peak, triangles);
            minimum = Math.min(minimum, triangles);
            Object.assign(output.current.dataset, {
                stage: orthographic ? `${tier}-${zoom}` : 'perspective',
                triangles,
                drawCalls: gl.info.render.calls,
                fadingMeshes,
                peak,
                minimum,
                packetInstances,
                cartLodLevels: [...cartLodLevels].join(','),
                snowInstances,
                peakFadingInstances,
            });
        });
    }, [camera, gl, output, requestRender, scene, subscribe, tier, zoom]);
    return null;
}

export function ModelLodFixture({
    tier,
    zoom,
    instanced = false,
    includeRoaster = false,
    perspective = false,
    debugVisible,
    shrubWood = false,
    snowCoverage,
}: {
    tier: GameQualityTier;
    zoom: number;
    instanced?: boolean;
    includeRoaster?: boolean;
    perspective?: boolean;
    debugVisible?: boolean;
    shrubWood?: boolean;
    snowCoverage?: number;
}) {
    const client = useMemo(() => new QueryClient(), []);
    const store = useMemo(
        () =>
            createGameState({
                appBaseUrl: '',
                freezeTime: new Date('2026-07-01T12:00:00Z'),
                isMock: true,
                authenticatedGardenQueriesEnabled: false,
                winterMode: 'summer',
            }),
        [],
    );
    useDisposeGameStateStore(store);
    useLayoutEffect(() => {
        if (snowCoverage !== undefined) store.setState({ snowCoverage });
    }, [snowCoverage, store]);
    useLayoutEffect(() => {
        if (debugVisible !== undefined)
            store.getState().setModelLodDebugVisible(debugVisible);
    }, [debugVisible, store]);
    const output = useRef<HTMLDivElement>(null);
    return (
        <QueryClientProvider client={client}>
            <GameStateContext.Provider value={store}>
                <div ref={output} style={{ width: 320, height: 240 }}>
                    <Scene
                        position={[3, 2, 4]}
                        zoom={60}
                        pixelRatio={1}
                        debugStats={debugVisible !== undefined}
                        quality={gameQualityProfiles[tier]}
                    >
                        <color attach="background" args={['#101010']} />
                        <ambientLight intensity={2} />
                        {perspective && (
                            <PerspectiveCamera
                                makeDefault
                                position={[2, 0.65, 8.5]}
                                fov={55}
                                near={0.05}
                                far={10000}
                            />
                        )}
                        <Suspense fallback={null}>
                            {instanced ? (
                                <InstancedCarts
                                    perspective={perspective}
                                    includeRoaster={includeRoaster}
                                    snowEnabled={snowCoverage !== undefined}
                                />
                            ) : (
                                <ModelLodGroup name="Garden models">
                                    {shrubWood ? (
                                        <ShrubWood output={output} />
                                    ) : (
                                        <EntityFactory
                                            name={block.name}
                                            block={block}
                                            stack={stack}
                                            rotation={0}
                                            noControl
                                            weatherDisabled={
                                                snowCoverage === undefined
                                            }
                                        />
                                    )}
                                </ModelLodGroup>
                            )}
                            <ModelLodProbe
                                output={output}
                                tier={tier}
                                zoom={zoom}
                            />
                        </Suspense>
                    </Scene>
                </div>
            </GameStateContext.Provider>
        </QueryClientProvider>
    );
}
