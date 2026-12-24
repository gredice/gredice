'use client';

import { useThree } from '@react-three/fiber';
import {
    createContext,
    lazy,
    type PropsWithChildren,
    type ReactNode,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import {
    type BufferGeometry,
    type Camera,
    Color,
    DepthFormat,
    DepthTexture,
    type Group,
    InstancedMesh,
    type Light,
    type LightShadow,
    type Material,
    Matrix4,
    Mesh,
    NearestFilter,
    type Object3D,
    RGBAFormat,
    type Scene,
    SRGBColorSpace,
    type Texture,
    UnsignedByteType,
    UnsignedIntType,
    Vector2,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { useGameFlags } from '../GameFlagsContext';
import { useOptionalGameState } from '../useGameState';
import {
    type CloudShadowMaterialUniforms,
    cloudShadowEllipseFunction,
    getCloudShadowAttenuationMaterialUniforms,
    isCloudShadowLayerActive,
} from './cloudShadowAttenuation';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import {
    GardenStartupShaderLiveRenderer,
    GardenStartupShaderPrewarmContext,
    useGardenStartupShaderPrewarm,
} from './GardenStartupRender';
import { gameToneMapping } from './gameArtStyle';
import {
    type StaticOpaqueSceneCacheLayerState,
    updateGameProfileMetadata,
} from './gameProfileMetadata';
import { linkMeshesAhead } from './rendererPrograms';
import {
    useSceneFrameRateSampleSkip,
    useSceneRenderRequest,
    useSceneResume,
} from './SceneTime';
import {
    createStaticOpaqueSceneCacheBenefitState,
    invalidateStaticOpaqueSceneCacheBenefitGpuSamples,
    isStaticOpaqueSceneCacheBenefitAllowed,
    isStaticOpaqueSceneCacheHitSampleDue,
    recordStaticOpaqueSceneCacheBenefitFrame,
    recordStaticOpaqueSceneCacheBenefitGpuSample,
    recordStaticOpaqueSceneCacheLiveProbe,
    restartStaticOpaqueSceneCacheBenefit,
    resumeStaticOpaqueSceneCacheBenefit,
    type StaticOpaqueSceneCacheBenefitState,
    shouldProbeStaticOpaqueSceneCacheLive,
} from './staticOpaqueSceneCacheBenefit';
import {
    readNavigatorDeviceMemoryGiB,
    readNavigatorIsComputer,
    resolveStaticOpaqueSceneCacheBudget,
} from './staticOpaqueSceneCacheBudget';
import {
    buildStaticOpaqueSceneCacheObservedLiveMetadata,
    buildStaticOpaqueSceneCacheRejectedMetadata,
    releaseStaticOpaqueSceneCacheTargets,
    renderStaticOpaqueSceneCacheFrame,
    staticOpaqueSceneCacheDisabledMetadata,
    staticOpaqueSceneCacheObserverWindowId,
} from './staticOpaqueSceneCacheFrame';
import {
    hasTimerQueries,
    type StaticOpaqueSceneCacheGpuSample,
    StaticOpaqueSceneCacheGpuTimer,
} from './staticOpaqueSceneCacheGpuTimer';
import {
    createStaticOpaqueSceneCacheEligibilityCheck,
    createStaticOpaqueSceneCacheFinder,
    createStaticOpaqueSceneCacheMarker,
    createStaticOpaqueSceneCacheReplay,
    readStaticOpaqueSceneCacheShaderValues,
    type StaticOpaqueSceneCacheReplay,
} from './staticOpaqueSceneCacheReplay';
import {
    createStaticOpaqueSceneCacheRuntime,
    resolveStaticOpaqueSceneCacheShadowBypass,
    resolveStaticOpaqueSceneCacheTarget,
    type StaticOpaqueSceneCacheReason,
    type StaticOpaqueSceneCacheRuntime,
    transitionStaticOpaqueSceneCache,
} from './staticOpaqueSceneCacheState';
import { StaticOpaqueSceneCacheWaitTimer } from './staticOpaqueSceneCacheWaitTimer';
import { useSceneFrameJob } from './useSceneFrameJob';
import {
    getGroundMistUniforms,
    groundMistReplayFragment,
    groundMistShaderFunctions,
    suspendGroundMist,
} from './weather/fog/groundMistShaderChunk';
import { countGeometryTriangles } from './weatherSurfaceGeometry';

export type StaticOpaqueSceneCacheGroup = 'base-terrain' | 'static-props';

type StaticOpaqueSceneCacheBoundaryEntry = {
    contentKey: unknown;
    /** A compiled surface can shrink or disappear as neighbor chunks arrive. */
    measureMeshCounts?: boolean;
    group: StaticOpaqueSceneCacheGroup;
    instanceCount: number;
    root: Object3D;
    submissionCount: number;
    triangleCount: number;
};

type StaticOpaqueSceneCacheRegistrySnapshot = {
    boundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[];
    ineligibleBoundaryCount: number;
    instanceCount: number;
    invalidationCount: number;
    lastInvalidationReason: StaticOpaqueSceneCacheReason;
    /** Mounted boundaries rendered live because a renderable is ineligible. */
    liveBoundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[];
    meshCount: number;
    renderables: readonly Object3D[];
    revision: number;
    submissionCount: number;
    triangleCount: number;
};

export class StaticOpaqueSceneCacheRegistry {
    private pendingReason: StaticOpaqueSceneCacheReason | undefined;
    private readonly boundaries = new Map<
        symbol,
        StaticOpaqueSceneCacheBoundaryEntry
    >();
    private snapshot: StaticOpaqueSceneCacheRegistrySnapshot = {
        boundaries: [],
        ineligibleBoundaryCount: 0,
        instanceCount: 0,
        invalidationCount: 0,
        lastInvalidationReason: 'boundary-change',
        liveBoundaries: [],
        meshCount: 0,
        renderables: [],
        revision: 0,
        submissionCount: 0,
        triangleCount: 0,
    };

    constructor(private readonly onInvalidate: () => void) {}

    deleteBoundary = (id: symbol) => {
        if (!this.boundaries.delete(id)) {
            return;
        }
        this.bump('boundary-change');
    };

    getSnapshot = () => {
        if (this.pendingReason) this.bump(this.pendingReason, false);
        return this.snapshot;
    };

    /** Compiler handoffs coalesce until the next draw, after all layout effects. */
    markContentDirty = () => {
        if (this.pendingReason) return;
        this.pendingReason = 'boundary-change';
        this.onInvalidate();
    };

    invalidate = (reason: StaticOpaqueSceneCacheReason) => {
        this.bump(reason);
    };

    setBoundary = (
        id: symbol,
        boundary: StaticOpaqueSceneCacheBoundaryEntry,
    ) => {
        const previous = this.boundaries.get(id);
        if (
            previous &&
            previous.contentKey === boundary.contentKey &&
            previous.measureMeshCounts === boundary.measureMeshCounts &&
            previous.group === boundary.group &&
            previous.instanceCount === boundary.instanceCount &&
            previous.root === boundary.root &&
            previous.submissionCount === boundary.submissionCount &&
            previous.triangleCount === boundary.triangleCount
        ) {
            return;
        }

        this.boundaries.set(id, boundary);
        this.bump('boundary-change');
    };

    private bump(reason: StaticOpaqueSceneCacheReason, requestRender = true) {
        this.pendingReason = undefined;
        const mountedBoundaries = [...this.boundaries.values()].filter(
            (boundary) => boundary.root.parent !== null,
        );
        const boundaries: StaticOpaqueSceneCacheBoundaryEntry[] = [];
        const liveBoundaries: StaticOpaqueSceneCacheBoundaryEntry[] = [];
        const renderables: Object3D[] = [];
        const checkRenderable = createStaticOpaqueSceneCacheEligibilityCheck();
        let ineligibleBoundaryCount = 0;
        let instanceCount = 0;
        let meshCount = 0;
        let submissionCount = 0;
        let triangleCount = 0;
        for (const boundary of mountedBoundaries) {
            const boundaryRenderables: Object3D[] = [];
            boundary.root.traverse((object) => {
                if (isRenderable(object)) {
                    boundaryRenderables.push(object);
                }
            });
            if (
                boundaryRenderables.length === 0 ||
                !boundaryRenderables.every(checkRenderable)
            ) {
                ineligibleBoundaryCount += 1;
                liveBoundaries.push(boundary);
                continue;
            }

            boundaries.push(boundary);
            renderables.push(...boundaryRenderables);
            instanceCount += boundary.instanceCount;
            if (boundary.measureMeshCounts) {
                for (const mesh of boundaryRenderables) {
                    if (!(mesh instanceof Mesh)) continue;
                    triangleCount +=
                        countGeometryTriangles(mesh.geometry) *
                        (mesh instanceof InstancedMesh ? mesh.count : 1);
                    submissionCount++;
                }
            } else {
                submissionCount += boundary.submissionCount;
                triangleCount += boundary.triangleCount;
            }
            meshCount += boundaryRenderables.length;
        }
        this.snapshot = {
            boundaries,
            ineligibleBoundaryCount,
            instanceCount,
            invalidationCount: this.snapshot.invalidationCount + 1,
            lastInvalidationReason: reason,
            liveBoundaries,
            meshCount,
            renderables,
            revision: this.snapshot.revision + 1,
            submissionCount,
            triangleCount,
        };
        if (requestRender) this.onInvalidate();
    }
}

import { StaticPacketPreviewContext } from './webgpu/staticPacketPreviewContext';

const StaticOpaqueSceneCacheContext =
    createContext<StaticOpaqueSceneCacheRegistry | null>(null);

/** Refresh retained renderable references when compiled geometry replaces fallback meshes. */
export function useStaticOpaqueSceneCacheContent(
    key: unknown,
    enabled: boolean,
) {
    const registry = useContext(StaticOpaqueSceneCacheContext);
    // biome-ignore lint/correctness/useExhaustiveDependencies: the immutable geometry identity is the commit key.
    useLayoutEffect(() => {
        if (!enabled || !registry) return;
        registry.markContentDirty();
        return registry.markContentDirty;
    }, [enabled, key, registry]);
}

export function StaticOpaqueSceneCacheBoundary({
    children,
    contentKey,
    measureMeshCounts,
    group,
    instanceCount,
    submissionCount,
    triangleCount,
}: {
    children: ReactNode;
    contentKey: unknown;
    measureMeshCounts?: boolean;
    group?: StaticOpaqueSceneCacheGroup;
    instanceCount: number;
    submissionCount: number;
    triangleCount: number;
}) {
    const registry = useContext(StaticOpaqueSceneCacheContext);
    const id = useMemo(() => Symbol(group ?? 'disabled'), [group]);
    const rootRef = useRef<Group>(null);

    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!registry || !group || !root) {
            return;
        }

        registry.setBoundary(id, {
            contentKey,
            measureMeshCounts,
            group,
            instanceCount,
            root,
            submissionCount,
            triangleCount,
        });
    }, [
        contentKey,
        measureMeshCounts,
        group,
        id,
        instanceCount,
        registry,
        submissionCount,
        triangleCount,
    ]);

    useLayoutEffect(
        () => () => {
            registry?.deleteBoundary(id);
        },
        [id, registry],
    );

    if (!group || !registry) {
        return children;
    }

    return (
        <group ref={rootRef} name={`StaticOpaqueCache:${group}`}>
            {children}
        </group>
    );
}

type StaticOpaqueSceneCacheCounters = {
    bypassFrames: number;
    captureSubmissions: number;
    captureTriangles: number;
    captures: number;
    compositePasses: number;
    replayEstimatedBytes: number;
    replaySubmissions: number;
    replayTriangles: number;
    hitFrames: number;
    invalidations: number;
    lastInvalidationReason: StaticOpaqueSceneCacheReason;
    liveFrames: number;
    probeFrames: number;
    savedSubmissions: number;
    savedTriangles: number;
    unexpectedStaticSubmissions: number;
};

function createCounters(): StaticOpaqueSceneCacheCounters {
    return {
        bypassFrames: 0,
        captureSubmissions: 0,
        captureTriangles: 0,
        captures: 0,
        compositePasses: 0,
        replayEstimatedBytes: 0,
        replaySubmissions: 0,
        replayTriangles: 0,
        hitFrames: 0,
        invalidations: 0,
        lastInvalidationReason: 'boundary-change',
        liveFrames: 0,
        probeFrames: 0,
        savedSubmissions: 0,
        savedTriangles: 0,
        unexpectedStaticSubmissions: 0,
    };
}

function isWebGl2Context(
    context: WebGLRenderingContext | WebGL2RenderingContext,
): context is WebGL2RenderingContext {
    return (
        typeof WebGL2RenderingContext !== 'undefined' &&
        context instanceof WebGL2RenderingContext
    );
}

function isRenderable(
    object: Object3D & {
        isLine?: boolean;
        isMesh?: boolean;
        isPoints?: boolean;
        isSprite?: boolean;
    },
) {
    return (
        object.isMesh === true ||
        object.isLine === true ||
        object.isPoints === true ||
        object.isSprite === true
    );
}

function isBoundaryCacheEligible(
    boundary: StaticOpaqueSceneCacheBoundaryEntry,
    checkRenderable: (object: Object3D) => boolean,
) {
    let renderableCount = 0;
    let eligible = true;
    boundary.root.traverse((object) => {
        if (!eligible || !isRenderable(object)) {
            return;
        }
        renderableCount += 1;
        if (!checkRenderable(object)) {
            eligible = false;
        }
    });
    return eligible && renderableCount > 0;
}

export function countBoundaryLayerChanges(
    boundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[],
    liveBoundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[],
) {
    let becameLive = 0;
    let becameCached = 0;
    const checkRenderable = createStaticOpaqueSceneCacheEligibilityCheck();
    for (const boundary of boundaries) {
        if (!isBoundaryCacheEligible(boundary, checkRenderable)) {
            becameLive += 1;
        }
    }
    for (const boundary of liveBoundaries) {
        if (
            boundary.root.parent !== null &&
            isBoundaryCacheEligible(boundary, checkRenderable)
        ) {
            becameCached += 1;
        }
    }
    return { becameCached, becameLive };
}

export function resolveLayerState(
    group: StaticOpaqueSceneCacheGroup,
    boundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[],
    liveBoundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[],
    cached: boolean,
): StaticOpaqueSceneCacheLayerState {
    const cachedCount = boundaries.filter(
        (boundary) => boundary.group === group,
    ).length;
    const liveCount = liveBoundaries.filter(
        (boundary) => boundary.group === group,
    ).length;
    if (cachedCount === 0 && liveCount === 0) {
        return 'absent';
    }
    if (!cached || cachedCount === 0) {
        return 'live';
    }
    return liveCount === 0 ? 'cached' : 'mixed';
}

const emptyRuntimeSignature = 2_166_136_261;

function mixRuntimeSignature(hash: number, value: number) {
    const normalized = Number.isFinite(value)
        ? Math.round(value * 1_000_000)
        : 0;
    return Math.imul(hash ^ normalized, 16_777_619) >>> 0;
}

function mixNumbersSignature(hash: number, values: readonly number[]) {
    for (const value of values) hash = mixRuntimeSignature(hash, value);
    return hash;
}

const materialNumbers = [
    'aoMapIntensity',
    'bumpScale',
    'displacementBias',
    'displacementScale',
    'emissiveIntensity',
    'envMapIntensity',
    'lightMapIntensity',
    'metalness',
    'roughness',
    'transmission',
] as const;

const materialTextures = [
    'alphaMap',
    'aoMap',
    'bumpMap',
    'displacementMap',
    'emissiveMap',
    'envMap',
    'lightMap',
    'map',
    'metalnessMap',
    'normalMap',
    'roughnessMap',
] as const;

type SignatureMaterial = Material & {
    color?: Color;
    emissive?: Color;
} & { [name in (typeof materialNumbers)[number]]?: number } & {
    [name in (typeof materialTextures)[number]]?: Texture | null;
};

// Always mix the binding, but visit each shared resource's mutable fields
// just once in a signature. A replacement can have the same version as its
// predecessor, and editing color or opacity need not increment that version.
function mixMaterialSignature(
    hash: number,
    material: SignatureMaterial,
    seen: Set<Material>,
) {
    hash = mixRuntimeSignature(hash, material.id);
    if (seen.has(material)) return hash;
    seen.add(material);
    hash = mixRuntimeSignature(hash, material.version);
    hash = mixRuntimeSignature(hash, material.visible ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.transparent ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.opacity);
    hash = mixRuntimeSignature(hash, material.alphaTest);
    hash = mixRuntimeSignature(hash, material.alphaToCoverage ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.depthTest ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.depthWrite ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.colorWrite ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.stencilWrite ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.toneMapped ? 1 : 0);
    hash = mixRuntimeSignature(hash, material.color?.getHex() ?? 0);
    hash = mixRuntimeSignature(hash, material.emissive?.getHex() ?? 0);
    for (const name of materialNumbers) {
        hash = mixRuntimeSignature(hash, material[name] ?? 0);
    }
    for (const name of materialTextures) {
        const texture = material[name];
        hash = mixRuntimeSignature(hash, texture?.id ?? 0);
        hash = mixRuntimeSignature(hash, texture?.version ?? 0);
    }
    return mixNumbersSignature(
        hash,
        readStaticOpaqueSceneCacheShaderValues(material) ?? [],
    );
}

type SignatureRenderable = Object3D & {
    count?: number;
    geometry?: BufferGeometry;
    instanceColor?: { version: number } | null;
    instanceMatrix?: { version: number };
    material?: Material | Material[];
    morphTargetInfluences?: number[];
};

/** Reads world matrices as they are. */
export function buildBoundaryRuntimeSignature(
    renderables: readonly SignatureRenderable[],
) {
    const seenMaterials = new Set<Material>();
    const seenGeometries = new Set<BufferGeometry>();
    let hash = emptyRuntimeSignature;
    for (const object of renderables) {
        hash = mixRuntimeSignature(hash, isEffectivelyVisible(object) ? 1 : 0);
        hash = mixRuntimeSignature(hash, object.layers.mask);
        hash = mixRuntimeSignature(hash, object.renderOrder);
        hash = mixRuntimeSignature(hash, object.castShadow ? 1 : 0);
        hash = mixRuntimeSignature(hash, object.receiveShadow ? 1 : 0);
        hash = mixRuntimeSignature(hash, object.frustumCulled ? 1 : 0);
        hash = mixNumbersSignature(hash, object.matrixWorld.elements);

        const { geometry } = object;
        // An instant LOD swap can keep the same mesh and attribute versions but use a different index buffer.
        hash = mixRuntimeSignature(hash, geometry?.id ?? 0);
        if (geometry && !seenGeometries.has(geometry)) {
            seenGeometries.add(geometry);
            hash = mixRuntimeSignature(hash, geometry.drawRange.start);
            hash = mixRuntimeSignature(hash, geometry.drawRange.count);
            hash = mixRuntimeSignature(hash, geometry.index?.version ?? 0);
            for (const attributeName of [
                'color',
                'normal',
                'position',
                'tangent',
                'uv',
                'uv1',
            ]) {
                const attribute = geometry.getAttribute(attributeName);
                hash = mixRuntimeSignature(
                    hash,
                    attribute && 'version' in attribute ? attribute.version : 0,
                );
            }
        }

        hash = mixRuntimeSignature(hash, object.count ?? 0);
        hash = mixRuntimeSignature(hash, object.instanceMatrix?.version ?? 0);
        hash = mixRuntimeSignature(hash, object.instanceColor?.version ?? 0);
        if (object.morphTargetInfluences) {
            hash = mixNumbersSignature(hash, object.morphTargetInfluences);
        }

        const { material } = object;
        if (Array.isArray(material)) {
            hash = mixRuntimeSignature(hash, material.length);
            for (const entry of material) {
                hash = mixMaterialSignature(hash, entry, seenMaterials);
            }
        } else if (material) {
            hash = mixMaterialSignature(hash, material, seenMaterials);
        }
    }
    return hash.toString(36);
}

function buildCameraSignature(camera: Camera) {
    camera.updateWorldMatrix(true, false);
    let hash = mixRuntimeSignature(emptyRuntimeSignature, camera.layers.mask);
    hash = mixNumbersSignature(hash, camera.matrixWorld.elements);
    hash = mixNumbersSignature(hash, camera.projectionMatrix.elements);
    return hash.toString(36);
}

type SignatureLight = Light & {
    groundColor?: Color;
    shadow?: LightShadow;
    target?: Object3D;
};

function isLight(
    object: Object3D & { isLight?: boolean },
): object is SignatureLight {
    return object.isLight === true;
}

/** Reads world matrices as they are. */
export function buildLightingSignature(scene: Scene) {
    const lights: SignatureLight[] = [];
    // A hidden light lights nothing.
    scene.traverseVisible((object) => {
        if (isLight(object)) lights.push(object);
    });
    // Their order in the scene does not change the picture.
    lights.sort((a, b) => a.id - b.id);
    const { environment, environmentRotation, fog } = scene;
    let hash = mixNumbersSignature(emptyRuntimeSignature, [
        environment?.id ?? 0,
        environment?.version ?? 0,
        scene.environmentIntensity,
        environmentRotation.x,
        environmentRotation.y,
        environmentRotation.z,
        fog ? fog.color.getHex() : -1,
        fog && 'near' in fog ? fog.near : 0,
        fog && 'far' in fog ? fog.far : 0,
        fog && 'density' in fog ? fog.density : 0,
    ]);
    for (const light of lights) {
        const { shadow, target } = light;
        hash = mixNumbersSignature(hash, [
            light.id,
            light.layers.mask,
            light.castShadow ? 1 : 0,
            light.color.getHex(),
            light.groundColor?.getHex() ?? 0,
            light.intensity,
        ]);
        hash = mixNumbersSignature(hash, light.matrixWorld.elements);
        if (target) {
            // It need not be a part of the scene.
            target.updateWorldMatrix(true, false);
            hash = mixNumbersSignature(hash, target.matrixWorld.elements);
        }
        if (shadow) {
            hash = mixNumbersSignature(hash, [
                shadow.intensity,
                shadow.bias,
                shadow.normalBias,
                shadow.radius,
                shadow.blurSamples,
                shadow.mapSize.x,
                shadow.mapSize.y,
            ]);
            hash = mixNumbersSignature(
                hash,
                shadow.camera.projectionMatrix.elements,
            );
        }
    }
    return hash.toString(36);
}

function isEffectivelyVisible(object: Object3D) {
    let current: Object3D | null = object;
    while (current) {
        if (!current.visible) return false;
        current = current.parent;
    }
    return true;
}

function createOutputSpaceTarget({
    depthTexture,
    depthBuffer = depthTexture !== null,
    name,
    samples,
}: {
    depthBuffer?: boolean;
    depthTexture: DepthTexture | null;
    name: string;
    samples: number;
}) {
    const target = new WebGLRenderTarget(1, 1, {
        depthBuffer,
        depthTexture,
        format: RGBAFormat,
        internalFormat: 'RGBA8',
        magFilter: NearestFilter,
        minFilter: NearestFilter,
        resolveDepthBuffer: true,
        samples,
        stencilBuffer: false,
        type: UnsignedByteType,
    });
    target.texture.colorSpace = SRGBColorSpace;
    target.texture.generateMipmaps = false;
    target.texture.name = `${name}.Color`;
    target.viewport.set(0, 0, 1, 1);
    target.scissor.set(0, 0, 1, 1);
    target.scissorTest = false;

    /*
     * Three preserves the canvas tone-mapping/output pipeline for XR-style
     * targets. Keeping the cache in the same encoded RGBA8 representation
     * reuses the live material programs and avoids scene-linear variants that
     * would exist only for a cold capture.
     */
    Reflect.set(target, 'isXRRenderTarget', true);
    return target;
}

/** The garden under full cloud shade. Its alpha holds the finder's work. */
function createCloudResponseTarget() {
    return createOutputSpaceTarget({
        depthBuffer: false,
        depthTexture: null,
        name: 'StaticOpaqueSceneCache.CloudFullResponse',
        samples: 0,
    });
}

function createCacheTarget(samples: number) {
    const depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    depthTexture.format = DepthFormat;
    depthTexture.magFilter = NearestFilter;
    depthTexture.minFilter = NearestFilter;
    depthTexture.name = 'StaticOpaqueSceneCache.Depth';

    return {
        depthTexture,
        target: createOutputSpaceTarget({
            depthTexture,
            name: 'StaticOpaqueSceneCache',
            samples,
        }),
    };
}

/** This frame's cloud shade and ground mist on a cached pixel. */
const cacheReplayColorFunction = `
    uniform sampler2D cacheShadowColor;
    uniform mat4 inverseViewProjection;

    // WP1 cloud shadows: the analytic ellipses of the lit materials.
    ${cloudShadowEllipseFunction}

    // WP4 ground mist and back haze, as in the lit materials.
    ${groundMistShaderFunctions}

    vec3 replayColor(
        vec3 cachedColor, ivec2 pixel, float cachedDepth, float share
    ) {
        if (grediceCloudShadowStrength > 0.001 && cachedDepth < emptyDepth) {
            vec2 cacheUv =
                (vec2(pixel) + vec2(0.5)) / vec2(textureSize(cacheDepth, 0));
            vec4 worldPosition = inverseViewProjection * vec4(
                cacheUv * 2.0 - 1.0,
                cachedDepth * 2.0 - 1.0,
                1.0
            );
            vec3 world = worldPosition.xyz / max(worldPosition.w, 0.000001);
            float response = clamp(
                grediceCloudShadowAmount(world.xz, world.y),
                0.0,
                1.0
            );
            if (response > 0.000001) {
                cachedColor = mix(
                    cachedColor,
                    texelFetch(cacheShadowColor, pixel, 0).rgb / share,
                    response
                );
            }
        }
        ${groundMistReplayFragment}
        return cachedColor;
    }
`;

function createCacheReplay({
    cacheTarget: { depthTexture, target },
    cloudUniforms,
    inverseViewProjection,
    responseTexture,
}: {
    cacheTarget: ReturnType<typeof createCacheTarget>;
    cloudUniforms: CloudShadowMaterialUniforms;
    inverseViewProjection: Matrix4;
    responseTexture: Texture;
}) {
    return createStaticOpaqueSceneCacheReplay({
        colorFunction: cacheReplayColorFunction,
        colorTexture: target.texture,
        depthTexture,
        finderTexture: responseTexture,
        samples: target.samples,
        uniforms: {
            cacheShadowColor: { value: responseTexture },
            grediceCloudShadowAmounts: cloudUniforms.amounts,
            grediceCloudShadowAxis: cloudUniforms.axis,
            grediceCloudShadowCapture: cloudUniforms.capture,
            grediceCloudShadowEllipses: cloudUniforms.ellipses,
            grediceCloudShadowProjection: cloudUniforms.projection,
            grediceCloudShadowStrength: cloudUniforms.strength,
            grediceCloudShadowTint: cloudUniforms.tint,
            inverseViewProjection: { value: inverseViewProjection },
            ...getGroundMistUniforms(),
        },
    });
}

function restoreVisibility(
    changedVisibility: readonly {
        object: Object3D;
        visible: boolean;
    }[],
) {
    for (const { object, visible } of changedVisibility) {
        object.visible = visible;
    }
}

function captureStaticScene({
    boundaries,
    camera,
    gl,
    outlines,
    scene,
    target,
}: {
    boundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[];
    camera: Parameters<WebGLRenderer['render']>[1];
    gl: WebGLRenderer;
    /** Prepares the pixels that hold two surfaces for the replay. */
    outlines?: { finder: Mesh; marker: Mesh; target: WebGLRenderTarget };
    scene: Scene;
    target: WebGLRenderTarget;
}) {
    const allowed = new Set<Object3D>();
    for (const boundary of boundaries) {
        boundary.root.traverse((object) => allowed.add(object));
    }

    const changedVisibility: { object: Object3D; visible: boolean }[] = [];
    scene.traverse((object) => {
        if (isRenderable(object) && !allowed.has(object) && object.visible) {
            changedVisibility.push({ object, visible: true });
            object.visible = false;
        }
    });

    const previousAutoClear = gl.autoClear;
    const previousBackground = scene.background;
    const previousClearAlpha = gl.getClearAlpha();
    const previousClearColor = gl.getClearColor(new Color());
    const previousRenderTarget = gl.getRenderTarget();
    const previousActiveCubeFace = gl.getActiveCubeFace();
    const previousActiveMipmapLevel = gl.getActiveMipmapLevel();

    try {
        scene.background = null;
        gl.autoClear = false;
        target.viewport.set(0, 0, target.width, target.height);
        target.scissor.set(0, 0, target.width, target.height);
        target.scissorTest = false;
        gl.setRenderTarget(target);
        // After the draws, the answer would wait for all of them.
        const context = gl.getContext();
        if (
            context.checkFramebufferStatus(context.FRAMEBUFFER) !==
            context.FRAMEBUFFER_COMPLETE
        ) {
            return { captured: false, submissions: 0, triangles: 0 };
        }
        gl.setClearColor(0x000000, 0);
        gl.clear(true, true, false);
        const submissionsBefore = gl.info.render.calls;
        const trianglesBefore = gl.info.render.triangles;
        // WP4: the cache holds the garden without the moving ground mist;
        // the replay adds it on top every frame.
        const resumeGroundMist = suspendGroundMist();
        try {
            gl.render(scene, camera);
        } finally {
            resumeGroundMist();
        }
        const submissions = gl.info.render.calls - submissionsBefore;
        const triangles = gl.info.render.triangles - trianglesBefore;
        if (outlines) {
            gl.render(outlines.marker, camera);
            gl.setRenderTarget(outlines.target);
            gl.render(outlines.finder, camera);
        }

        return { captured: true, submissions, triangles };
    } finally {
        gl.setRenderTarget(
            previousRenderTarget,
            previousActiveCubeFace,
            previousActiveMipmapLevel,
        );
        gl.setClearColor(previousClearColor, previousClearAlpha);
        gl.autoClear = previousAutoClear;
        scene.background = previousBackground;
        restoreVisibility(changedVisibility);
    }
}

function captureStaticCloudResponse({
    boundaries,
    camera,
    cloudUniforms,
    finder,
    gl,
    marker,
    responseTarget,
    scene,
    target,
}: {
    boundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[];
    camera: Parameters<WebGLRenderer['render']>[1];
    cloudUniforms: CloudShadowMaterialUniforms;
    finder: Mesh;
    gl: WebGLRenderer;
    marker: Mesh;
    responseTarget: WebGLRenderTarget;
    scene: Scene;
    target: WebGLRenderTarget;
}) {
    // The fully shadowed capture shades every static fragment with the
    // whole cloud shadow tint; the replay blends toward it per pixel.
    const shadowsActive = isCloudShadowLayerActive(cloudUniforms);
    const previousCapture = cloudUniforms.capture.value;
    const previousStrength = cloudUniforms.strength.value;
    try {
        if (shadowsActive) {
            cloudUniforms.capture.value = 1;
            cloudUniforms.strength.value = 1;
            const response = captureStaticScene({
                boundaries,
                camera,
                gl,
                scene,
                target,
            });
            if (!response.captured) {
                return { ...response, passes: 1 };
            }

            gl.initRenderTarget(responseTarget);
            gl.copyTextureToTexture(target.texture, responseTarget.texture);
        }

        cloudUniforms.capture.value = 0;
        cloudUniforms.strength.value = 0;
        return {
            ...captureStaticScene({
                boundaries,
                camera,
                gl,
                outlines: { finder, marker, target: responseTarget },
                scene,
                target,
            }),
            passes: shadowsActive ? 2 : 1,
        };
    } finally {
        cloudUniforms.capture.value = previousCapture;
        cloudUniforms.strength.value = previousStrength;
    }
}

/**
 * The replay leaves the share of its samples in the alpha of an outline, and
 * the page would shine through there. The color is right as it is. Doing this
 * within the replay takes a color mask or blending, and then the GPU also
 * shades everything the replay hides.
 */
function makeCanvasOpaque(gl: WebGLRenderer) {
    const context = gl.getContext();
    const clearAlpha = gl.getClearAlpha();
    gl.setClearAlpha(1);
    // Three skips a mask it believes to be set, so leave it as it knows it.
    gl.state.buffers.color.setMask(true);
    context.colorMask(false, false, false, true);
    gl.clear(true, false, false);
    context.colorMask(true, true, true, true);
    gl.setClearAlpha(clearAlpha);
}

function renderCachedScene({
    boundaries,
    camera,
    gl,
    replay,
    scene,
}: {
    boundaries: readonly StaticOpaqueSceneCacheBoundaryEntry[];
    camera: Parameters<WebGLRenderer['render']>[1];
    gl: WebGLRenderer;
    replay: StaticOpaqueSceneCacheReplay;
    scene: Scene;
}) {
    const changedVisibility: { object: Object3D; visible: boolean }[] = [];
    const previousAutoClear = gl.autoClear;
    try {
        for (const { root } of boundaries) {
            if (root.visible) {
                changedVisibility.push({ object: root, visible: true });
                root.visible = false;
            }
        }
        scene.add(replay.scene);
        gl.setRenderTarget(null);
        gl.autoClear = true;
        gl.render(scene, camera);
        makeCanvasOpaque(gl);
        return 'ready';
    } finally {
        scene.remove(replay.scene);
        gl.autoClear = previousAutoClear;
        restoreVisibility(changedVisibility);
    }
}

/** A cache frame reads the matrices, then may draw the scene several times. */
function withUpdatedWorldMatrices(scene: Scene, render: () => void) {
    const { matrixWorldAutoUpdate } = scene;
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    try {
        render();
    } finally {
        scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    }
}

function renderLiveScene({
    camera,
    gl,
    scene,
}: {
    camera: Parameters<WebGLRenderer['render']>[1];
    gl: WebGLRenderer;
    scene: Scene;
}) {
    gl.setRenderTarget(null);
    gl.render(scene, camera);
}

function getSignatureChangeReason(
    previous: readonly string[] | null,
    current: readonly string[],
    registryReason: StaticOpaqueSceneCacheReason,
): StaticOpaqueSceneCacheReason {
    if (!previous) {
        return 'boundary-change';
    }
    if (previous[0] !== current[0]) {
        return 'target-resize';
    }
    if (previous[1] !== current[1]) {
        return 'camera-change';
    }
    if (previous[2] !== current[2]) {
        return 'lighting-change';
    }
    if (previous[3] !== current[3]) {
        return registryReason;
    }
    return 'boundary-change';
}

function StaticOpaqueSceneCacheRenderer({
    enabled,
    interactionActive,
    qualityKey,
    registry,
    startupShaderPrewarm,
    wireframe,
}: {
    enabled: boolean;
    interactionActive: boolean;
    qualityKey: string;
    registry: StaticOpaqueSceneCacheRegistry;
    startupShaderPrewarm: boolean;
    wireframe: boolean;
}) {
    const camera = useThree((state) => state.camera);
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const prepareStartupShaders =
        useGardenStartupShaderPrewarm(startupShaderPrewarm);
    const initialReveal = useContext(GardenInitialRevealContext);
    const drawingBufferSize = useMemo(() => new Vector2(), []);
    const cacheSampleCount = useMemo(() => {
        const context = gl.getContext();
        const samples = context.getParameter(context.SAMPLES);
        return typeof samples === 'number' && samples > 0
            ? Math.min(samples, gl.capabilities.maxSamples)
            : 0;
    }, [gl]);
    const cacheTarget = useMemo(() => {
        return createCacheTarget(cacheSampleCount);
    }, [cacheSampleCount]);
    const { target } = cacheTarget;
    const cloudUniforms = useMemo(
        getCloudShadowAttenuationMaterialUniforms,
        [],
    );
    const cloudFullResponseTarget = useMemo(createCloudResponseTarget, []);
    const cacheTargets = useMemo(
        () => [target, cloudFullResponseTarget],
        [target, cloudFullResponseTarget],
    );
    const inverseViewProjection = useMemo(() => new Matrix4(), []);
    const cacheMarker = useMemo(
        () =>
            createStaticOpaqueSceneCacheMarker({
                depthTexture: cacheTarget.depthTexture,
                samples: cacheTarget.target.samples,
            }),
        [cacheTarget],
    );
    const cacheFinder = useMemo(
        () =>
            createStaticOpaqueSceneCacheFinder({
                colorTexture: cacheTarget.target.texture,
                depthTexture: cacheTarget.depthTexture,
                samples: cacheTarget.target.samples,
            }),
        [cacheTarget],
    );
    const cacheReplay = useMemo(
        () =>
            createCacheReplay({
                cacheTarget,
                cloudUniforms,
                inverseViewProjection,
                responseTexture: cloudFullResponseTarget.texture,
            }),
        [
            cacheTarget,
            cloudFullResponseTarget.texture,
            cloudUniforms,
            inverseViewProjection,
        ],
    );
    const countersRef = useRef(createCounters());
    const runtimeRef = useRef<StaticOpaqueSceneCacheRuntime>(
        createStaticOpaqueSceneCacheRuntime(),
    );
    const signaturePartsRef = useRef<readonly string[] | null>(null);
    const cachePathSupportedRef = useRef(true);
    const replayStatusRef = useRef('pending');
    const budget = useMemo(
        () =>
            resolveStaticOpaqueSceneCacheBudget({
                deviceMemoryGiB: readNavigatorDeviceMemoryGiB(),
                isComputer: readNavigatorIsComputer(),
            }),
        [],
    );
    const peakTargetBytesRef = useRef(0);
    const { enableGardenStaticCacheEverywhereFlag: waitForGpu } =
        useGameFlags();
    const skipFrameRateSample = useSceneFrameRateSampleSkip();
    const gpuTimer = useMemo(() => {
        const context = gl.getContext();
        return waitForGpu &&
            isWebGl2Context(context) &&
            !hasTimerQueries(context)
            ? new StaticOpaqueSceneCacheWaitTimer(skipFrameRateSample)
            : new StaticOpaqueSceneCacheGpuTimer();
    }, [gl, skipFrameRateSample, waitForGpu]);
    const benefitRef = useRef<StaticOpaqueSceneCacheBenefitState>(
        createStaticOpaqueSceneCacheBenefitState(gpuTimer.cadence),
    );
    const gpuSampleCountRef = useRef(0);
    const gpuEvidenceEpochRef = useRef(0);
    const cacheWasEnabledRef = useRef(false);
    const closeupView = useOptionalGameState(
        (state) => state.view === 'closeup',
        false,
    );

    const invalidateForResume = useCallback(() => {
        registry.invalidate('target-resize');
    }, [registry]);
    useSceneResume(invalidateForResume);

    useEffect(() => {
        const canvas = gl.domElement;
        const context = gl.getContext();
        gpuTimer.attach(isWebGl2Context(context) ? context : null);
        // The flag can change under a garden that stays open. The gate then has
        // to measure as often as its new timer allows.
        if (benefitRef.current.cadence !== gpuTimer.cadence) {
            benefitRef.current = createStaticOpaqueSceneCacheBenefitState(
                gpuTimer.cadence,
            );
        }
        const handleContextLost = () => {
            gpuTimer.markContextLost();
            // The restored context could not delete the lost one's textures.
            releaseStaticOpaqueSceneCacheTargets(cacheTargets);
        };
        const handleContextRestored = () => {
            cachePathSupportedRef.current = true;
            benefitRef.current = createStaticOpaqueSceneCacheBenefitState(
                gpuTimer.cadence,
            );
            gpuTimer.dispose();
            const restoredContext = gl.getContext();
            gpuTimer.attach(
                isWebGl2Context(restoredContext) ? restoredContext : null,
            );
            registry.invalidate('unsupported');
        };
        canvas.addEventListener('webglcontextlost', handleContextLost);
        canvas.addEventListener('webglcontextrestored', handleContextRestored);
        return () => {
            canvas.removeEventListener('webglcontextlost', handleContextLost);
            canvas.removeEventListener(
                'webglcontextrestored',
                handleContextRestored,
            );
            gpuTimer.dispose();
        };
    }, [cacheTargets, gl, gpuTimer, registry]);

    // Next.js also runs this when it hides the page a player leaves, and shows
    // the same garden again later. The next draw uploads these objects again,
    // but the captured picture is gone.
    useEffect(
        () => () => {
            runtimeRef.current = createStaticOpaqueSceneCacheRuntime();
            cloudFullResponseTarget.dispose();
            cacheFinder.dispose();
            cacheMarker.dispose();
            cacheReplay.dispose();
            target.dispose();
        },
        [
            cacheFinder,
            cacheMarker,
            cacheReplay,
            cloudFullResponseTarget,
            target,
        ],
    );

    const consumeGpuSamples = (
        gpuSamples: readonly StaticOpaqueSceneCacheGpuSample[],
        evidenceEpoch: number,
    ) => {
        if (gpuEvidenceEpochRef.current !== evidenceEpoch) {
            gpuEvidenceEpochRef.current = evidenceEpoch;
            benefitRef.current =
                invalidateStaticOpaqueSceneCacheBenefitGpuSamples(
                    benefitRef.current,
                );
        }
        for (const sample of gpuSamples) {
            gpuSampleCountRef.current += 1;
            if (!enabled) {
                continue;
            }
            benefitRef.current = recordStaticOpaqueSceneCacheBenefitGpuSample(
                benefitRef.current,
                sample.kind,
                sample.elapsedMs,
                sample.windowId,
            );
        }
    };

    const renderCacheFrame = (nowMs: number) => {
        cacheWasEnabledRef.current = true;
        benefitRef.current = resumeStaticOpaqueSceneCacheBenefit(
            benefitRef.current,
            nowMs,
        );
        const benefitAllowed = isStaticOpaqueSceneCacheBenefitAllowed(
            benefitRef.current,
            nowMs,
        );

        const registrySnapshot = registry.getSnapshot();
        const context = gl.getContext();
        const webGlSupported =
            gl.capabilities.isWebGL2 &&
            cacheSampleCount > 0 &&
            gl.toneMapping === gameToneMapping &&
            gl.outputColorSpace === SRGBColorSpace &&
            target.texture.colorSpace === SRGBColorSpace &&
            cloudFullResponseTarget.texture.colorSpace === SRGBColorSpace &&
            Reflect.get(target, 'isXRRenderTarget') === true &&
            !context.isContextLost() &&
            cachePathSupportedRef.current;
        gl.getDrawingBufferSize(drawingBufferSize);
        const targetConfig = resolveStaticOpaqueSceneCacheTarget({
            additionalBytes: cacheReplay.estimatedBytes,
            height: drawingBufferSize.y,
            maximumBytes: budget.bytes,
            sampleCount: cacheSampleCount,
            width: drawingBufferSize.x,
        });
        // A cache the benefit gate rejected keeps 1x1 targets, so its memory
        // is released for the cooldown.
        const allocateTarget =
            enabled &&
            targetConfig.supported &&
            benefitAllowed &&
            webGlSupported &&
            registrySnapshot.boundaries.length > 0;
        const targetWidth = allocateTarget ? targetConfig.width : 1;
        const targetHeight = allocateTarget ? targetConfig.height : 1;
        let allocatedTargetBytes = allocateTarget
            ? targetConfig.estimatedBytes
            : 0;
        peakTargetBytesRef.current = Math.max(
            peakTargetBytesRef.current,
            allocatedTargetBytes,
        );
        if (target.width !== targetWidth || target.height !== targetHeight) {
            target.setSize(targetWidth, targetHeight);
        }
        if (
            cloudFullResponseTarget.width !== targetWidth ||
            cloudFullResponseTarget.height !== targetHeight
        ) {
            cloudFullResponseTarget.setSize(targetWidth, targetHeight);
        }

        // Read the registry directly: a layer change invalidates it from this
        // callback, and the next frame must not see the stale snapshot.
        const boundaries = registrySnapshot.boundaries;
        const liveBoundaries = registrySnapshot.liveBoundaries;
        // Layers are independently dirty: a boundary whose materials stop
        // being cacheable (for example base ground whose frost starts to
        // twinkle) moves to the live path and the rest stay cached. A boundary
        // that becomes cacheable again rejoins.
        // Recheck material eligibility on the first frame that can use the
        // cache. A moving or unsupported view always draws all layers live.
        const layerChanges =
            interactionActive ||
            closeupView ||
            !targetConfig.supported ||
            !webGlSupported
                ? { becameCached: 0, becameLive: 0 }
                : countBoundaryLayerChanges(boundaries, liveBoundaries);
        if (layerChanges.becameLive > 0 || layerChanges.becameCached > 0) {
            registry.invalidate('layer-change');
        }
        const ineligibleBoundaryCount =
            registrySnapshot.ineligibleBoundaryCount + layerChanges.becameLive;
        const boundaryMetrics = {
            instances: registrySnapshot.instanceCount,
            meshes: registrySnapshot.meshCount,
            submissions: registrySnapshot.submissionCount,
            triangles: registrySnapshot.triangleCount,
        };
        const supported =
            targetConfig.supported && webGlSupported && boundaries.length > 0;
        const shadowBypassReason = resolveStaticOpaqueSceneCacheShadowBypass(
            gl.shadowMap,
        );
        let bypassReason: StaticOpaqueSceneCacheReason | undefined;
        if (boundaries.length === 0) {
            bypassReason = 'empty';
        } else if (wireframe) {
            bypassReason = 'wireframe';
        } else if (interactionActive || closeupView) {
            bypassReason = 'interaction';
        } else if (
            gl.xr.isPresenting ||
            shadowBypassReason === 'unsupported' ||
            scene.overrideMaterial !== null
        ) {
            bypassReason = 'unsupported';
        } else if (shadowBypassReason === 'shadow-update') {
            bypassReason = 'shadow-update';
        } else if (layerChanges.becameLive > 0) {
            bypassReason = 'layer-change';
        } else if (!targetConfig.supported) {
            bypassReason = targetConfig.reason;
        } else if (!webGlSupported) {
            bypassReason = 'unsupported';
        } else if (!benefitAllowed) {
            bypassReason = 'low-benefit';
        }

        const transition = transitionStaticOpaqueSceneCache(
            runtimeRef.current,
            {
                bypassReason,
                enabled,
                supported,
                readSignature: () => {
                    const signatureParts = [
                        [
                            drawingBufferSize.x,
                            drawingBufferSize.y,
                            gl.getPixelRatio(),
                            gl.outputColorSpace,
                            gl.toneMapping,
                            gl.toneMappingExposure,
                            qualityKey,
                            isCloudShadowLayerActive(cloudUniforms)
                                ? `cloud-response:${cloudUniforms.tint.value.getHexString()}`
                                : 'no-cloud-response',
                        ].join(':'),
                        buildCameraSignature(camera),
                        buildLightingSignature(scene),
                        String(registrySnapshot.revision),
                        buildBoundaryRuntimeSignature(
                            registrySnapshot.renderables,
                        ),
                    ] as const;
                    const signatureChangeReason = getSignatureChangeReason(
                        signaturePartsRef.current,
                        signatureParts,
                        registrySnapshot.lastInvalidationReason,
                    );
                    signaturePartsRef.current = signatureParts;
                    inverseViewProjection.multiplyMatrices(
                        camera.matrixWorld,
                        camera.projectionMatrixInverse,
                    );
                    return {
                        signature: signatureParts.join('||'),
                        signatureChangeReason,
                    };
                },
            },
        );
        runtimeRef.current = transition.runtime;
        const counters = countersRef.current;
        if (transition.invalidated) {
            counters.invalidations += 1;
            counters.lastInvalidationReason = transition.reason;
        }
        const renderLive = () => {
            counters.liveFrames += 1;
            if (
                transition.state === 'bypass' ||
                transition.state === 'unsupported'
            ) {
                counters.bypassFrames += 1;
            }
            renderLiveScene({
                camera,
                gl,
                scene,
            });
        };
        const resetCachePath = () => {
            cachePathSupportedRef.current = false;
            runtimeRef.current = createStaticOpaqueSceneCacheRuntime();
            renderLive();
        };
        // A probe renders one valid hit frame live so the gate can compare
        // measured live and cached GPU time on the same scene. It runs only
        // once its timer query is open, so a timer held by another owner
        // never turns hits into unmeasured live frames. Probes, captures and
        // the hits beside them may interrupt adaptive High's own query.
        const timingAllowed = benefitRef.current.status !== 'disabled';
        const probeLive =
            timingAllowed &&
            transition.action === 'hit' &&
            shouldProbeStaticOpaqueSceneCacheLive(
                benefitRef.current,
                gpuTimer.isAvailable(nowMs, true),
            ) &&
            gpuTimer.begin('live', nowMs, benefitRef.current.windowId, true);
        const gpuTimed =
            probeLive ||
            (timingAllowed &&
                (transition.action === 'capture' ||
                    transition.action === 'hit') &&
                gpuTimer.begin(
                    transition.action,
                    nowMs,
                    benefitRef.current.windowId,
                    transition.action === 'capture' ||
                        isStaticOpaqueSceneCacheHitSampleDue(
                            benefitRef.current,
                        ),
                )) ||
            (transition.action === 'live' &&
                gpuTimer.isProfileObserved() &&
                gpuTimer.begin(
                    'live',
                    nowMs,
                    staticOpaqueSceneCacheObserverWindowId,
                ));
        let cachedFrame = false;

        const previousInfoAutoReset = gl.info.autoReset;
        gl.info.autoReset = false;
        gl.info.reset();
        try {
            if (transition.action === 'capture') {
                const capture = captureStaticCloudResponse({
                    boundaries,
                    camera,
                    cloudUniforms,
                    finder: cacheFinder.mesh,
                    gl,
                    marker: cacheMarker.mesh,
                    responseTarget: cloudFullResponseTarget,
                    scene,
                    target,
                });
                counters.replayEstimatedBytes = cacheReplay.estimatedBytes;
                counters.replaySubmissions = cacheReplay.submissionCount;
                counters.replayTriangles = cacheReplay.triangleCount;
                counters.captureSubmissions = capture.submissions;
                counters.captureTriangles = capture.triangles;
                counters.unexpectedStaticSubmissions = Math.max(
                    0,
                    counters.captureSubmissions - boundaryMetrics.submissions,
                );
                const replayStatus = capture.captured
                    ? renderCachedScene({
                          boundaries,
                          camera,
                          gl,
                          replay: cacheReplay,
                          scene,
                      })
                    : 'capture-failed';
                replayStatusRef.current = replayStatus;
                if (capture.captured && replayStatus === 'ready') {
                    counters.captures += 1;
                    counters.compositePasses += 1;
                    cachedFrame = true;
                    benefitRef.current =
                        recordStaticOpaqueSceneCacheBenefitFrame(
                            benefitRef.current,
                            {
                                action: 'capture',
                                capturePasses: capture.passes,
                                staticSubmissions: counters.captureSubmissions,
                                staticTriangles: counters.captureTriangles,
                            },
                            nowMs,
                        );
                } else {
                    resetCachePath();
                }
            } else if (transition.action === 'hit' && probeLive) {
                counters.probeFrames += 1;
                counters.compositePasses += 1;
                benefitRef.current = recordStaticOpaqueSceneCacheLiveProbe(
                    benefitRef.current,
                );
                renderLive();
                // A few outline pixels differ between the live and the cached
                // picture. Cover the measured one, or a still garden would
                // flash once a second.
                gpuTimer.end();
                replayStatusRef.current = renderCachedScene({
                    boundaries,
                    camera,
                    gl,
                    replay: cacheReplay,
                    scene,
                });
                cachedFrame = true;
            } else if (transition.action === 'hit') {
                counters.hitFrames += 1;
                counters.compositePasses += 1;
                counters.savedSubmissions += Math.max(
                    0,
                    counters.captureSubmissions - counters.replaySubmissions,
                );
                counters.savedTriangles += Math.max(
                    0,
                    counters.captureTriangles - counters.replayTriangles,
                );
                const replayStatus = renderCachedScene({
                    boundaries,
                    camera,
                    gl,
                    replay: cacheReplay,
                    scene,
                });
                replayStatusRef.current = replayStatus;
                if (replayStatus === 'ready') {
                    cachedFrame = true;
                    benefitRef.current =
                        recordStaticOpaqueSceneCacheBenefitFrame(
                            benefitRef.current,
                            {
                                action: 'hit',
                                staticSubmissions: counters.captureSubmissions,
                                staticTriangles: counters.captureTriangles,
                            },
                            nowMs,
                        );
                } else {
                    resetCachePath();
                }
            } else {
                renderLive();
            }
        } finally {
            if (gpuTimed) {
                gpuTimer.end();
            }
            gl.info.autoReset = previousInfoAutoReset;
        }

        const benefit = benefitRef.current;
        if (benefit.status === 'disabled') {
            // The last demanded frame may be the one that rejects the cache.
            // Invalidate the captured contents before shrinking their targets.
            runtimeRef.current = createStaticOpaqueSceneCacheRuntime();
            releaseStaticOpaqueSceneCacheTargets(cacheTargets);
            allocatedTargetBytes = 0;
            replayStatusRef.current = 'disabled';
            cachedFrame = false;
        }
        updateGameProfileMetadata({
            staticOpaqueSceneCacheAllocatedTargetBytes: allocatedTargetBytes,
            staticOpaqueSceneCacheBaseTerrainLayer: resolveLayerState(
                'base-terrain',
                boundaries,
                liveBoundaries,
                cachedFrame,
            ),
            staticOpaqueSceneCacheBenefitEvaluationCount: benefit.evaluations,
            staticOpaqueSceneCacheBenefitNetGpuMsPerFrame:
                benefit.lastNetGpuMsPerFrame,
            staticOpaqueSceneCacheBenefitNetWorkPerFrame:
                benefit.lastNetWorkPerFrame,
            staticOpaqueSceneCacheBenefitReason: benefit.reason,
            staticOpaqueSceneCacheBenefitStatus: benefit.status,
            staticOpaqueSceneCacheBoundaryCount: boundaries.length,
            staticOpaqueSceneCacheBudgetBytes: budget.bytes,
            staticOpaqueSceneCacheBudgetSource: budget.source,
            staticOpaqueSceneCacheBypassFrameCount: counters.bypassFrames,
            staticOpaqueSceneCacheCaptureCount: counters.captures,
            staticOpaqueSceneCacheCaptureSubmissionCount:
                counters.captureSubmissions,
            staticOpaqueSceneCacheCaptureTriangleCount:
                counters.captureTriangles,
            staticOpaqueSceneCacheCompositePassCount: counters.compositePasses,
            staticOpaqueSceneCacheReplayEstimatedBytes:
                counters.replayEstimatedBytes,
            staticOpaqueSceneCacheReplayStatus: replayStatusRef.current,
            staticOpaqueSceneCacheReplaySubmissionCount:
                counters.replaySubmissions,
            staticOpaqueSceneCacheReplayTriangleCount: counters.replayTriangles,
            staticOpaqueSceneCacheEnabled: enabled,
            staticOpaqueSceneCacheGpuSampleCount: gpuSampleCountRef.current,
            staticOpaqueSceneCacheGpuTimingSupported: gpuTimer.supported,
            staticOpaqueSceneCacheHitFrameCount: counters.hitFrames,
            staticOpaqueSceneCacheIneligibleBoundaryCount:
                ineligibleBoundaryCount,
            staticOpaqueSceneCacheInvalidationCount: counters.invalidations,
            staticOpaqueSceneCacheLastInvalidationReason:
                counters.lastInvalidationReason,
            staticOpaqueSceneCacheLiveBoundaryCount: liveBoundaries.length,
            staticOpaqueSceneCacheLiveFrameCount: counters.liveFrames,
            staticOpaqueSceneCacheMeshCount: boundaryMetrics.meshes,
            staticOpaqueSceneCachePeakTargetBytes: peakTargetBytesRef.current,
            staticOpaqueSceneCacheProbeFrameCount: counters.probeFrames,
            staticOpaqueSceneCacheReason:
                benefit.status === 'disabled'
                    ? 'low-benefit'
                    : capturedStateReason(
                          transition.reason,
                          cachePathSupportedRef.current,
                      ),
            staticOpaqueSceneCacheSavedSubmissionCount:
                counters.savedSubmissions,
            staticOpaqueSceneCacheSavedTriangleCount: counters.savedTriangles,
            staticOpaqueSceneCacheState:
                benefit.status === 'disabled'
                    ? 'bypass'
                    : !cachePathSupportedRef.current
                      ? 'unsupported'
                      : transition.action === 'capture'
                        ? 'capturing'
                        : transition.state,
            staticOpaqueSceneCacheStaticPropsLayer: resolveLayerState(
                'static-props',
                boundaries,
                liveBoundaries,
                cachedFrame,
            ),
            staticOpaqueSceneCacheSupported:
                supported && cachePathSupportedRef.current,
            staticOpaqueSceneCacheTargetEstimatedBytes:
                targetConfig.estimatedBytes,
            staticOpaqueSceneCacheTargetHeight: targetConfig.height,
            staticOpaqueSceneCacheTargetSampleCount: target.samples,
            staticOpaqueSceneCacheTargetWidth: targetConfig.width,
            staticOpaqueSceneCacheTriangleCount: boundaryMetrics.triangles,
            staticOpaqueSceneCacheUnexpectedStaticSubmissionCount:
                counters.unexpectedStaticSubmissions,
        });
    };

    useSceneFrameJob(
        () => {
            const now = performance.now();
            const stageStartupMeshes = prepareStartupShaders(now);
            const startupLiveDraw =
                stageStartupMeshes || initialReveal?.needsFullFrame;
            renderStaticOpaqueSceneCacheFrame({
                enabled,
                canRenderCache: (nowMs) =>
                    !startupLiveDraw &&
                    isStaticOpaqueSceneCacheBenefitAllowed(
                        benefitRef.current,
                        nowMs,
                    ) &&
                    // The scene holds no pass, so nothing else links them.
                    linkMeshesAhead(
                        gl,
                        [cacheMarker.mesh, cacheFinder.mesh, cacheReplay.mesh],
                        camera,
                        scene,
                    ),
                gpuTimer,
                nowMs: now,
                consumeGpuSamples,
                renderCache: (nowMs) =>
                    withUpdatedWorldMatrices(scene, () =>
                        renderCacheFrame(nowMs),
                    ),
                prepareLive: () => {
                    // Switching back to live releases cache targets without any
                    // registry, lighting, geometry or material traversal.
                    releaseStaticOpaqueSceneCacheTargets(cacheTargets);
                    if (
                        (!enabled ||
                            startupLiveDraw ||
                            gpuTimer.supported === false) &&
                        cacheWasEnabledRef.current
                    ) {
                        runtimeRef.current =
                            createStaticOpaqueSceneCacheRuntime();
                        benefitRef.current =
                            restartStaticOpaqueSceneCacheBenefit(
                                benefitRef.current,
                            );
                        signaturePartsRef.current = null;
                        replayStatusRef.current = 'disabled';
                        cacheWasEnabledRef.current = false;
                    }
                },
                renderLive: () => {
                    const previousInfoAutoReset = gl.info.autoReset;
                    gl.info.autoReset = false;
                    gl.info.reset();
                    const restoreStartupMeshes = stageStartupMeshes?.();
                    try {
                        renderLiveScene({ camera, gl, scene });
                    } finally {
                        restoreStartupMeshes?.();
                        gl.info.autoReset = previousInfoAutoReset;
                    }
                    countersRef.current.liveFrames += 1;
                    if (enabled) countersRef.current.bypassFrames += 1;
                },
                publishLive: () => {
                    const diagnostics = {
                        staticOpaqueSceneCachePeakTargetBytes:
                            peakTargetBytesRef.current,
                        staticOpaqueSceneCacheBudgetBytes: budget.bytes,
                        staticOpaqueSceneCacheBudgetSource: budget.source,
                        staticOpaqueSceneCacheGpuSampleCount:
                            gpuSampleCountRef.current,
                        staticOpaqueSceneCacheGpuTimingSupported:
                            gpuTimer.supported,
                        staticOpaqueSceneCacheLiveFrameCount:
                            countersRef.current.liveFrames,
                    };
                    if (!enabled) {
                        updateGameProfileMetadata(
                            buildStaticOpaqueSceneCacheObservedLiveMetadata(
                                diagnostics,
                            ),
                        );
                        return;
                    }
                    const snapshot = registry.getSnapshot();
                    const counters = countersRef.current;
                    updateGameProfileMetadata({
                        ...buildStaticOpaqueSceneCacheRejectedMetadata(
                            diagnostics,
                            benefitRef.current,
                        ),
                        staticOpaqueSceneCacheBaseTerrainLayer:
                            resolveLayerState(
                                'base-terrain',
                                snapshot.boundaries,
                                snapshot.liveBoundaries,
                                false,
                            ),
                        staticOpaqueSceneCacheStaticPropsLayer:
                            resolveLayerState(
                                'static-props',
                                snapshot.boundaries,
                                snapshot.liveBoundaries,
                                false,
                            ),
                        staticOpaqueSceneCacheLiveBoundaryCount:
                            snapshot.boundaries.length +
                            snapshot.liveBoundaries.length,
                        staticOpaqueSceneCacheBypassFrameCount:
                            counters.bypassFrames,
                        staticOpaqueSceneCacheCaptureCount: counters.captures,
                        staticOpaqueSceneCacheCompositePassCount:
                            counters.compositePasses,
                        staticOpaqueSceneCacheHitFrameCount: counters.hitFrames,
                        staticOpaqueSceneCacheInvalidationCount:
                            counters.invalidations,
                        staticOpaqueSceneCacheLastInvalidationReason:
                            counters.lastInvalidationReason,
                        staticOpaqueSceneCacheProbeFrameCount:
                            counters.probeFrames,
                        staticOpaqueSceneCacheSavedSubmissionCount:
                            counters.savedSubmissions,
                        staticOpaqueSceneCacheSavedTriangleCount:
                            counters.savedTriangles,
                    });
                },
            });
        },
        { phase: 'render', priority: -1 },
    );

    return null;
}

function capturedStateReason(
    reason: StaticOpaqueSceneCacheReason,
    framebufferSupported: boolean,
) {
    return framebufferSupported ? reason : 'unsupported';
}

const WebGpuStaticPacketPreview = lazy(
    () => import('./webgpu/WebGpuStaticPacketPreview'),
);
const WebGpuOpaqueGardenPreview = lazy(
    () => import('./webgpu/WebGpuOpaqueGardenPreview'),
);

export function StaticOpaqueSceneCacheProvider({
    children,
    enabled,
    interactionActive,
    qualityKey,
    wireframe,
}: PropsWithChildren<{
    enabled: boolean;
    interactionActive: boolean;
    qualityKey: string;
    wireframe: boolean;
}>) {
    const requestRender = useSceneRenderRequest();
    const staticPacketPreview = useContext(StaticPacketPreviewContext);
    const startupShaderPrewarm = useContext(GardenStartupShaderPrewarmContext);
    const registry = useMemo(
        () =>
            new StaticOpaqueSceneCacheRegistry(() =>
                requestRender('static-opaque-cache'),
            ),
        [requestRender],
    );

    useEffect(() => {
        if (enabled) {
            return;
        }
        updateGameProfileMetadata(staticOpaqueSceneCacheDisabledMetadata);
    }, [enabled]);

    const profileObserved =
        typeof window !== 'undefined' &&
        typeof Reflect.get(window, '__gameProfileCacheGpuObserver') ===
            'function';
    return (
        <StaticOpaqueSceneCacheContext.Provider value={registry}>
            {children}
            {staticPacketPreview ? (
                <Suspense fallback={null}>
                    {staticPacketPreview.mode === 'webgpu' ? (
                        <WebGpuStaticPacketPreview
                            config={staticPacketPreview}
                        />
                    ) : (
                        <WebGpuOpaqueGardenPreview
                            config={staticPacketPreview}
                        />
                    )}
                </Suspense>
            ) : enabled || profileObserved ? (
                <StaticOpaqueSceneCacheRenderer
                    enabled={enabled}
                    interactionActive={interactionActive}
                    qualityKey={qualityKey}
                    registry={registry}
                    startupShaderPrewarm={startupShaderPrewarm}
                    wireframe={wireframe}
                />
            ) : startupShaderPrewarm ? (
                <GardenStartupShaderLiveRenderer />
            ) : null}
        </StaticOpaqueSceneCacheContext.Provider>
    );
}
