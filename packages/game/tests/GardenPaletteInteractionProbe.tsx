import {
    type RootState,
    useFrame,
    useStore,
    useThree,
} from '@react-three/fiber';
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import {
    type BufferGeometry,
    DirectionalLight,
    Light,
    type Material,
    Mesh,
    MeshStandardMaterial,
    type Object3D,
    ShaderMaterial,
    Vector3,
} from 'three';
import { useHoveredBlockStore } from '../src/controls/useHoveredBlockStore';
import { useEntityBlockInstances } from '../src/entities/EntityInstancesBlock';
import {
    bounceMotions,
    bouncePoseTransform,
} from '../src/entities/helpers/bounceMotion';
import { readPlacementAnimationProfileMetrics } from '../src/entities/placementAnimationProfileMetrics';
import type { GLTFResult } from '../src/models/GameAssets';
import { readChunkCompilerMetrics } from '../src/scene/compiler/chunkCompilerMetrics';
import { useStaticRenderPacketRegistry } from '../src/scene/compiler/StaticRenderPacketBatch';
import { readStaticRenderPacketMetrics } from '../src/scene/compiler/staticRenderPackets';
import { getModelLodGeometries } from '../src/scene/modelLodGeometries';
import {
    useSceneFrameElapsedTimeReader,
    useSceneFrameReceiptSubscription,
    useSceneTimeUniform,
} from '../src/scene/SceneTime';
import { getSceneRootRuntime } from '../src/scene/sceneRootRuntime';
import { SceneSpringValue } from '../src/scene/sceneSpring';
import { useSceneAfterFrame } from '../src/scene/useSceneAfterFrame';
import type { Stack } from '../src/types/Stack';
import { useGameStateStore } from '../src/useGameState';
import type { GardenPaletteInteractionPhase } from './GardenPaletteInteractionFixture';
import type {
    GardenPaletteFrameInputReceipt,
    GardenPaletteFrameInputSnapshot,
} from './gardenPaletteFrameInput';

/**
 * The placement bounce moves the drop group with one scene spring per
 * transform value; its height is the `positionY` spring. The drop starts
 * lifted and stretched about the block's ground point (its stack height).
 */
const placementDropSpringKey = 'positionY';
function placementDropStartOffsetY(instance?: {
    position: readonly number[];
    stackHeight: number;
}) {
    if (!instance) return null;
    return bouncePoseTransform(
        [bounceMotions.drop.lift, bounceMotions.drop.stretch],
        [0, instance.stackHeight - (instance.position[1] ?? 0), 0],
    ).positionY;
}

type DropNativeDraw = {
    geometry: string;
    calls: number;
    triangles: number;
    originalGeometry: boolean;
};
type ActiveDropCapture = {
    readback: ReturnType<typeof readInteractionSnapshot>;
    png: string;
    deltaSequence: number[];
    frameInputReceipt: GardenPaletteFrameInputReceipt | undefined;
};
type DropSpringAdvance = {
    springIdentity: number;
    deltaMs: number;
    before: number;
    after: number;
    performanceNow: number;
};
type WeatherEvolution = {
    frames: number;
    deltaSeconds: number;
    deltas: number[];
    firstRendererFrame: number | null;
    lastRendererFrame: number | null;
};

function isInside(object: Object3D, prefix: string) {
    let current: Object3D | null = object;
    while (current) {
        if (current.name.startsWith(prefix)) return true;
        current = current.parent;
    }
    return false;
}

function readPacketBlock(instance: object) {
    const block: unknown = Reflect.get(instance, 'block');
    if (
        block === null ||
        typeof block !== 'object' ||
        !('id' in block) ||
        !('name' in block) ||
        typeof block.id !== 'string' ||
        typeof block.name !== 'string'
    )
        return { blockId: '', blockName: '' };
    return { blockId: block.id, blockName: block.name };
}

function materialInputs(material: Material | Material[]) {
    return (Array.isArray(material) ? material : [material]).map((value) =>
        value instanceof MeshStandardMaterial
            ? {
                  color: value.color.toArray(),
                  emissive: value.emissive.toArray(),
                  roughness: value.roughness,
                  metalness: value.metalness,
                  opacity: value.opacity,
                  alphaTest: value.alphaTest,
                  maps: [
                      value.map?.uuid ?? null,
                      value.alphaMap?.uuid ?? null,
                      value.roughnessMap?.uuid ?? null,
                      value.metalnessMap?.uuid ?? null,
                      value.emissiveMap?.uuid ?? null,
                  ],
              }
            : { type: value.type },
    );
}

function weatherUniformInputs(gl: RootState['gl'], material: Material) {
    const properties: unknown = gl.properties.get(material);
    const uniforms: unknown =
        material instanceof ShaderMaterial
            ? material.uniforms
            : properties !== null &&
                typeof properties === 'object' &&
                'uniforms' in properties
              ? properties.uniforms
              : undefined;
    if (uniforms === null || typeof uniforms !== 'object') return {};
    return Object.fromEntries(
        Object.entries(uniforms)
            .filter(([key]) =>
                /Rain|Wet|Puddle|Darkness|Glossiness|Bounds|Frost|Time/.test(
                    key,
                ),
            )
            .map(([key, uniform]) => {
                const value: unknown =
                    uniform !== null &&
                    typeof uniform === 'object' &&
                    'value' in uniform
                        ? uniform.value
                        : undefined;
                return [
                    key,
                    typeof value === 'number'
                        ? value
                        : value instanceof Vector3
                          ? value.toArray()
                          : null,
                ];
            }),
    );
}

export function GardenPaletteInteractionProbe({
    batch,
    phase,
    stacks,
    tree,
    box,
    entityName,
}: {
    batch: boolean;
    phase: GardenPaletteInteractionPhase;
    stacks: Stack[];
    tree: GLTFResult;
    entityName: 'Tree' | 'Stool';
    box: GLTFResult;
}) {
    const registry = useStaticRenderPacketRegistry();
    const scene = useThree((state) => state.scene);
    const gl = useThree((state) => state.gl);
    const camera = useThree((state) => state.camera);
    const readFrameElapsedSeconds = useSceneFrameElapsedTimeReader();
    const time = useSceneTimeUniform();
    const runtime = getSceneRootRuntime(useStore());
    const subscribeFrameReceipt = useSceneFrameReceiptSubscription();
    useLayoutEffect(() => {
        const release = subscribeFrameReceipt((timestamp) => {
            window.gardenPaletteFrameInput?.bindReceipt(
                runtime,
                timestamp,
                gl.info.render.frame,
            );
        });
        return () => {
            release();
            window.gardenPaletteFrameInput?.releaseRoot(runtime);
        };
    }, [runtime, gl, subscribeFrameReceipt]);
    const store = useGameStateStore();
    const instances = useEntityBlockInstances({
        name: entityName,
        stacks,
        yOffset: entityName === 'Stool' ? 1 : 0.5,
    });
    const receipts = useRef(0);
    const lastDelta = useRef(0);
    const springStarted = useRef(false);
    const dropNativeDraws = useRef<DropNativeDraw[]>([]);
    const rainNativeDraws = useRef(new Set<string>());
    const activeDrop = useRef<ActiveDropCapture | undefined>(undefined);
    const dropDeltas = useRef<number[]>([]);
    const pendingDropAdvances = useRef<DropSpringAdvance[]>([]);
    const dropSpringAdvances = useRef<DropSpringAdvance[]>([]);
    const weatherEvolution = useRef<WeatherEvolution>({
        frames: 0,
        deltaSeconds: 0,
        deltas: [],
        firstRendererFrame: null,
        lastRendererFrame: null,
    });
    const renderedTiming = useRef({
        performanceNow: 0,
        dateNow: 0,
        elapsedTime: 0,
        delta: 0,
    });
    useFrame((_, delta) => {
        lastDelta.current = delta;
        dropNativeDraws.current = [];
        rainNativeDraws.current.clear();
    });
    const sourceDisposals = useRef(0);
    const sources = useMemo(
        () => [
            entityName === 'Stool' ? tree.nodes.Stool : tree.nodes.Tree_1_1,
            box.nodes.GardenBox_Body_Planks,
            box.nodes.GardenBox_Lid_HingeOrigin,
        ],
        [box, entityName, tree],
    );
    useLayoutEffect(() => {
        if (phase !== 'drop') {
            springStarted.current = false;
            activeDrop.current = undefined;
            dropDeltas.current = [];
            pendingDropAdvances.current = [];
            dropSpringAdvances.current = [];
        }
    }, [phase]);
    useLayoutEffect(() => {
        // Observe the exact public spring input without changing its arguments,
        // scheduling or value. Tree has one drop owner; Stool also has its
        // independent authored rain-overlay drop owner.
        const original = SceneSpringValue.prototype.advance;
        const identities = new WeakMap<object, number>();
        let nextIdentity = 0;
        const observed: typeof original = function (
            this: SceneSpringValue<unknown>,
            deltaMs,
        ) {
            const before: unknown = this.get();
            const result = original.call(this, deltaMs);
            const after: unknown = this.get();
            if (
                this.key === placementDropSpringKey &&
                typeof before === 'number' &&
                typeof after === 'number'
            ) {
                let springIdentity = identities.get(this);
                if (springIdentity === undefined) {
                    springIdentity = ++nextIdentity;
                    identities.set(this, springIdentity);
                }
                pendingDropAdvances.current.push({
                    springIdentity,
                    deltaMs,
                    before,
                    after,
                    performanceNow: performance.now(),
                });
            }
            return result;
        };
        SceneSpringValue.prototype.advance = observed;
        return () => {
            if (SceneSpringValue.prototype.advance === observed)
                SceneSpringValue.prototype.advance = original;
        };
    }, []);
    useLayoutEffect(() => {
        const original = runtime.startAnimation;
        const observed: typeof original = (animation) => {
            if ('key' in animation && animation.key === placementDropSpringKey)
                springStarted.current = true;
            original(animation);
        };
        runtime.startAnimation = observed;
        return () => {
            if (runtime.startAnimation === observed)
                runtime.startAnimation = original;
        };
    }, [runtime]);
    useLayoutEffect(() => {
        const original = gl.renderBufferDirect;
        const originals = new Set(sources.map((source) => source.geometry));
        const observed: typeof original = (...args) => {
            const [drawCamera, , geometry, material, object] = args;
            const calls = gl.info.render.calls,
                triangles = gl.info.render.triangles;
            original.apply(gl, args);
            if (
                drawCamera === camera &&
                material instanceof ShaderMaterial &&
                'uWetness' in material.uniforms &&
                gl.info.render.calls > calls
            )
                rainNativeDraws.current.add(object.uuid);
            if (
                drawCamera === camera &&
                isInside(object, `Animation:PlacementDrop:${entityName}:`) &&
                gl.info.render.calls > calls
            )
                dropNativeDraws.current.push({
                    geometry: geometry.uuid,
                    calls: gl.info.render.calls - calls,
                    triangles: gl.info.render.triangles - triangles,
                    originalGeometry: originals.has(geometry),
                });
        };
        gl.renderBufferDirect = observed;
        return () => {
            if (gl.renderBufferDirect === observed)
                gl.renderBufferDirect = original;
        };
    }, [camera, entityName, gl, sources]);
    useLayoutEffect(() => {
        const resources = new Set<BufferGeometry | Material>();
        for (const source of sources) {
            resources.add(source.geometry);
            for (const material of Array.isArray(source.material)
                ? source.material
                : [source.material])
                resources.add(material);
        }
        const disposed = () => sourceDisposals.current++;
        for (const resource of resources)
            resource.addEventListener('dispose', disposed);
        return () => {
            for (const resource of resources)
                resource.removeEventListener('dispose', disposed);
        };
    }, [sources]);
    const snapshot = useCallback(
        () =>
            readInteractionSnapshot({
                batch,
                entityName,
                phase,
                scene,
                gl,
                camera,
                sceneTimeSeconds: time.value,
                renderedTiming: renderedTiming.current,
                sources,
                store,
                instances,
                receipts: receipts.current,
                sourceDisposals: sourceDisposals.current,
                springStarted: springStarted.current,
                dropNativeDraws: dropNativeDraws.current,
                dropSpringAdvances: dropSpringAdvances.current,
                weatherEvolution: weatherEvolution.current,
                rainOverlayDrawCount: rainNativeDraws.current.size,
                stockContributions:
                    registry?.getSnapshot().flatMap((packet) =>
                        packet.contributions.flatMap((contribution) =>
                            contribution.instances.map((instance) => ({
                                ...readPacketBlock(instance),
                                cacheGroup: contribution.cacheGroup ?? null,
                                sourceBoundsCulling:
                                    contribution.sourceBoundsCulling === true,
                            })),
                        ),
                    ) ?? [],
            }),
        [
            batch,
            entityName,
            phase,
            registry,
            scene,
            gl,
            camera,
            time,
            sources,
            store,
            instances,
        ],
    );
    useSceneAfterFrame(
        useCallback(() => {
            receipts.current++;
            renderedTiming.current = {
                performanceNow: performance.now(),
                dateNow: Date.now(),
                elapsedTime: readFrameElapsedSeconds(),
                delta: lastDelta.current,
            };
            // Rain draws no wet overlay copy since 2026-11-25, so weather
            // frames count while the rain surface target is on.
            if (store.getState().rainSurfaceIntensity > 0) {
                const evolution = weatherEvolution.current;
                evolution.frames++;
                evolution.deltaSeconds += lastDelta.current;
                evolution.deltas.push(lastDelta.current);
                evolution.firstRendererFrame ??= gl.info.render.frame;
                evolution.lastRendererFrame = gl.info.render.frame;
            }
            dropSpringAdvances.current = pendingDropAdvances.current.splice(0);
            if (phase === 'drop')
                dropDeltas.current.push(
                    ...dropSpringAdvances.current.map(
                        (advance) => advance.deltaMs,
                    ),
                );
            if (
                phase !== 'drop' ||
                !springStarted.current ||
                activeDrop.current ||
                dropNativeDraws.current.length === 0
            )
                return;
            const value = snapshot();
            if (
                value.dropOffsetY !== null &&
                value.dropStartOffsetY !== null &&
                value.dropOffsetY < value.dropStartOffsetY &&
                value.dropOffsetY > 0
            )
                activeDrop.current = {
                    readback: structuredClone(value),
                    png: gl.domElement.toDataURL('image/png'),
                    deltaSequence: [...dropDeltas.current],
                    frameInputReceipt:
                        window.gardenPaletteFrameInput?.activeReceipt(runtime),
                };
        }, [readFrameElapsedSeconds, phase, snapshot, gl, store, runtime]),
    );
    useLayoutEffect(() => {
        const witness = {
            snapshot,
            waitForModelLevels: async () => {
                await Promise.all(
                    sources.map(({ geometry }) =>
                        getModelLodGeometries(geometry),
                    ),
                );
            },
            capture: () => ({
                readback: structuredClone(snapshot()),
                png: gl.domElement.toDataURL('image/png'),
            }),
            activeDrop: () => activeDrop.current,
            frameInput: () => window.gardenPaletteFrameInput?.snapshot(runtime),
        };
        window.gardenPaletteInteractionWitness = witness;
        return () => {
            if (window.gardenPaletteInteractionWitness === witness)
                delete window.gardenPaletteInteractionWitness;
        };
    });
    return null;
}

function readInteractionSnapshot({
    batch,
    entityName,
    phase,
    scene,
    gl,
    camera,
    sceneTimeSeconds,
    renderedTiming,
    sources,
    store,
    instances,
    receipts,
    sourceDisposals,
    springStarted,
    dropNativeDraws,
    dropSpringAdvances,
    weatherEvolution,
    rainOverlayDrawCount,
    stockContributions,
}: {
    batch: boolean;
    entityName: 'Tree' | 'Stool';
    phase: GardenPaletteInteractionPhase;
    scene: RootState['scene'];
    gl: RootState['gl'];
    camera: RootState['camera'];
    sceneTimeSeconds: number;
    renderedTiming: {
        performanceNow: number;
        dateNow: number;
        elapsedTime: number;
        delta: number;
    };
    sources: Mesh[];
    store: ReturnType<typeof useGameStateStore>;
    instances: ReturnType<typeof useEntityBlockInstances>;
    receipts: number;
    sourceDisposals: number;
    springStarted: boolean;
    dropNativeDraws: DropNativeDraw[];
    dropSpringAdvances: DropSpringAdvance[];
    weatherEvolution: WeatherEvolution;
    rainOverlayDrawCount: number;
    stockContributions: {
        blockId: string;
        blockName: string;
        cacheGroup: string | null;
        sourceBoundsCulling: boolean;
    }[];
}) {
    const originalGeometries = new Set(sources.map((s) => s.geometry));
    const packetMeshes: Mesh[] = [];
    const animatedMeshes: Mesh[] = [];
    const outlineMeshes: Mesh[] = [];
    const authoredMeshes: Mesh[] = [];
    const weatherMeshes: Mesh[] = [];
    const lights: Light[] = [];
    let lodFading = false;
    scene.traverse((object) => {
        if (object.name.endsWith(':lod-fade')) lodFading = true;
        if (object instanceof Light) lights.push(object);
        if (!(object instanceof Mesh)) return;
        if (object.visible) weatherMeshes.push(object);
        if (
            object.name.startsWith('StaticRenderPacket:') &&
            !object.name.includes(':visible-range:')
        )
            packetMeshes.push(object);
        if (isInside(object, `Animation:PlacementDrop:${entityName}:`))
            animatedMeshes.push(object);
        if (isInside(object, 'Interaction:HoverOutlineTarget'))
            outlineMeshes.push(object);
        if (object.name.startsWith(`BlockInstances:${entityName}:`))
            authoredMeshes.push(object);
    });
    const drop = scene.getObjectByName(
        `Animation:PlacementDropOffset:${entityName}:palette-picked-tree`,
    );
    const state = store.getState();
    return {
        batch,
        phase,
        lodFading,
        stockContributions,
        hoveredBlockId:
            useHoveredBlockStore.getState().hoveredBlock?.id ?? null,
        receipts: receipts,
        rendererFrame: gl.info.render.frame,
        springStarted,
        dropNativeDraws,
        dropSpringAdvances,
        weatherEvolution,
        rainOverlayDrawCount,
        sceneTimeSeconds,
        renderedTiming,
        camera: {
            type: camera.type,
            matrixWorld: camera.matrixWorld.toArray(),
            projection: camera.projectionMatrix.toArray(),
        },
        lights: lights.map((value) => ({
            type: value.type,
            intensity: value.intensity,
            color: value.color.toArray(),
            matrixWorld: value.matrixWorld.toArray(),
            castShadow: value.castShadow,
            shadow:
                value instanceof DirectionalLight
                    ? {
                          matrix: value.shadow.matrix.toArray(),
                          bias: value.shadow.bias,
                          normalBias: value.shadow.normalBias,
                          mapSize: value.shadow.mapSize.toArray(),
                          cameraWorld:
                              value.shadow.camera.matrixWorld.toArray(),
                          cameraProjection:
                              value.shadow.camera.projectionMatrix.toArray(),
                      }
                    : null,
        })),
        weatherUniforms: weatherMeshes
            .map((mesh) => ({
                name: mesh.name,
                matrixWorld: mesh.matrixWorld.toArray(),
                materials: (Array.isArray(mesh.material)
                    ? mesh.material
                    : [mesh.material]
                ).map((material) => weatherUniformInputs(gl, material)),
            }))
            .filter((mesh) =>
                mesh.materials.some(
                    (uniforms) => Object.keys(uniforms).length > 0,
                ),
            ),
        sourceDisposals: sourceDisposals,
        sourceInputs: sources.map((source) => ({
            geometry: source.geometry.uuid,
            positionCount: source.geometry.getAttribute('position').count,
            indexCount: source.geometry.index?.count ?? null,
            material: materialInputs(source.material),
        })),
        compiler: readChunkCompilerMetrics(),
        packets: readStaticRenderPacketMetrics(),
        placement: readPlacementAnimationProfileMetrics(),
        paletteMeshes: packetMeshes.filter(
            (mesh) =>
                !Array.isArray(mesh.material) &&
                mesh.material.name.endsWith(':GardenStock'),
        ).length,
        singletonMeshes: packetMeshes.filter((mesh) =>
            mesh.name.endsWith(':singleton'),
        ).length,
        pendingMeshes: packetMeshes.filter((mesh) =>
            mesh.name.includes(':fallback:'),
        ).length,
        authoredMeshes: authoredMeshes.length,
        animatedMeshes: animatedMeshes.length,
        animatedOriginalGeometry: animatedMeshes.filter((mesh) =>
            originalGeometries.has(mesh.geometry),
        ).length,
        outlineMeshes: outlineMeshes.length,
        outlineOriginalGeometry: outlineMeshes.filter((mesh) =>
            originalGeometries.has(mesh.geometry),
        ).length,
        dropOffsetY: drop?.position.y ?? null,
        dropStartOffsetY: placementDropStartOffsetY(
            instances?.find(
                (instance) => instance.block.id === 'palette-picked-tree',
            ),
        ),
        dropAnimation:
            state.blockPlacementDropAnimations['palette-picked-tree'],
        treePositions: instances?.map((instance) => ({
            id: instance.block.id,
            position: instance.position,
            pickupOutlineVisible: instance.pickupOutlineVisible,
        })),
        rainSurfaceIntensity: state.rainSurfaceIntensity,
    };
}

declare global {
    interface Window {
        gardenPaletteInteractionWitness?: {
            snapshot: () => ReturnType<typeof readInteractionSnapshot>;
            waitForModelLevels: () => Promise<void>;
            capture: () => {
                readback: ReturnType<typeof readInteractionSnapshot>;
                png: string;
            };
            activeDrop: () => ActiveDropCapture | undefined;
            frameInput: () => GardenPaletteFrameInputSnapshot | undefined;
        };
    }
}
