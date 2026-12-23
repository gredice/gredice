import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';
import {
    createRaisedBedPlantShadowProxyGeometry,
    createRaisedBedPlantShadowProxyMaterial,
} from '../../../entities/raisedBed/plantShadowProxy';
import {
    getCloudShadowAttenuationMaterialUniforms,
    hasCloudShadowAttenuation,
    retainCloudShadowAttenuationMaterial,
} from '../../../scene/cloudShadowAttenuation';
import { plantSwayVertexShader } from '../hooks/usePlantSway';
import {
    instancedStemSurfaceVertexShader,
    stemSurfaceFragmentShader,
} from './plant-stem-material';
import { createPlantBillboardInstances } from './plantBillboardInstances';
import {
    leafColorFragmentShader,
    leafColorVertexShader,
} from './plantLeafMaterial';
import {
    createPlantBillboardShapeUniforms,
    createWebGlPlantCardMaterials,
    PLANT_BILLBOARD_SHAPE,
} from './plantMidBillboardMaterial';
import {
    PLANT_LEAF_ROUGHNESS,
    PLANT_LEAF_SPECULAR_INTENSITY,
    PLANT_PETAL_ROUGHNESS,
    PLANT_STEM_ROUGHNESS,
} from './plantPartRendering';
import {
    createPlantSpriteInstances,
    createWebGlPlantSpriteMaterial,
} from './plantSpriteInstances';
import {
    createPlantStemGeometryShell,
    disposePlantStemGeometryShell,
} from './plantStemGeometry';
import {
    vegetableColorFragmentShader,
    vegetableColorVertexShader,
} from './plantVegetableMaterial';

export const GENERATED_PLANT_SHADER_PREWARM_COMPILE_TIMEOUT_MS = 4_000;

export const generatedPlantShaderPrewarmVariants = [
    'stem',
    'leaf',
    'flower',
    'standard-sway',
    'vegetable',
    'billboard',
    'mid-billboard',
    'mid-billboard-single',
    'sprite',
    'sprite-cloud',
    'shadow-proxy',
] as const;

export const generatedPlantInstancedSwayShaderPrewarmVariants = [
    'stem',
    'leaf',
    'flower',
    'standard-sway',
    'vegetable',
    'mid-billboard',
    'sprite',
    'sprite-cloud',
] as const;

export type GeneratedPlantShaderPrewarmCompletionStatus =
    | 'cancelled'
    | 'failed'
    | 'ready'
    | 'timed-out';

export type GeneratedPlantShaderPrewarmLifecycleStatus =
    | GeneratedPlantShaderPrewarmCompletionStatus
    | 'compiling'
    | 'scheduled';

export type GeneratedPlantShaderPrewarmFailureReason =
    | 'aborted'
    | 'compile-rejected'
    | 'context-lost'
    | 'resource-creation-failed'
    | 'timeout';

export interface GeneratedPlantShaderPrewarmResult {
    deduplicated: boolean;
    durationMs: number;
    reason: GeneratedPlantShaderPrewarmFailureReason | null;
    status: GeneratedPlantShaderPrewarmCompletionStatus;
    variantKey: string;
}

export interface GeneratedPlantShaderPrewarmRequest {
    completion: Promise<GeneratedPlantShaderPrewarmResult>;
    deduplicated: boolean;
}

export interface GeneratedPlantShaderPrewarmResources {
    dispose: () => void;
    prepareReactUpdatedMaterials: () => void;
    root: THREE.Group;
}

export interface GeneratedPlantShaderCompiler {
    compileAsync: (
        object: THREE.Object3D,
        camera: THREE.Camera,
        targetScene: THREE.Scene,
    ) => Promise<unknown>;
    isContextLost: () => boolean;
    /** False where the next paint waits for every link under way. */
    linksInParallel?: boolean;
}

interface GeneratedPlantShaderPrewarmOptions {
    camera: THREE.Camera;
    compiler: GeneratedPlantShaderCompiler;
    retainReadyResources?: (
        resources: GeneratedPlantShaderPrewarmResources,
    ) => void;
    scene: THREE.Scene;
    timeoutMs?: number;
    variantKey: string;
}

interface RequestGeneratedPlantShaderPrewarmOptions
    extends GeneratedPlantShaderPrewarmOptions {
    renderer: object;
    signal?: AbortSignal;
}

type GeneratedPlantShaderPrewarmOutcome = Pick<
    GeneratedPlantShaderPrewarmResult,
    'reason' | 'status'
>;

interface GeneratedPlantShaderPrewarmCacheEntry {
    completion: Promise<GeneratedPlantShaderPrewarmResult>;
    invalidate: () => void;
}

const prewarmRequestsByRenderer = new WeakMap<
    object,
    Map<string, GeneratedPlantShaderPrewarmCacheEntry>
>();

type GeneratedPlantShaderPrewarmLifecycleEntry = {
    listeners: Set<() => void>;
    status: GeneratedPlantShaderPrewarmLifecycleStatus | null;
};

const prewarmLifecycleByRenderer = new WeakMap<
    object,
    Map<string, GeneratedPlantShaderPrewarmLifecycleEntry>
>();

function getOrCreatePrewarmLifecycleEntry(
    renderer: object,
    variantKey: string,
) {
    let rendererEntries = prewarmLifecycleByRenderer.get(renderer);
    if (!rendererEntries) {
        rendererEntries = new Map();
        prewarmLifecycleByRenderer.set(renderer, rendererEntries);
    }

    let entry = rendererEntries.get(variantKey);
    if (!entry) {
        entry = {
            listeners: new Set(),
            status: null,
        };
        rendererEntries.set(variantKey, entry);
    }

    return entry;
}

export function getGeneratedPlantShaderPrewarmLifecycleStatus({
    renderer,
    variantKey,
}: {
    renderer: object;
    variantKey: string;
}) {
    return (
        prewarmLifecycleByRenderer.get(renderer)?.get(variantKey)?.status ??
        null
    );
}

export function publishGeneratedPlantShaderPrewarmLifecycleStatus({
    renderer,
    status,
    variantKey,
}: {
    renderer: object;
    status: GeneratedPlantShaderPrewarmLifecycleStatus | null;
    variantKey: string;
}) {
    const entry = getOrCreatePrewarmLifecycleEntry(renderer, variantKey);
    if (entry.status === status) {
        return;
    }

    entry.status = status;
    for (const listener of entry.listeners) {
        listener();
    }
}

export function subscribeToGeneratedPlantShaderPrewarmLifecycle({
    listener,
    renderer,
    variantKey,
}: {
    listener: () => void;
    renderer: object;
    variantKey: string;
}) {
    const entry = getOrCreatePrewarmLifecycleEntry(renderer, variantKey);
    entry.listeners.add(listener);
    return () => {
        entry.listeners.delete(listener);
    };
}

export function shouldRenderGeneratedPlantDetailAfterPrewarm({
    required,
    status,
}: {
    required: boolean;
    status: GeneratedPlantShaderPrewarmLifecycleStatus | null;
}) {
    return (
        !required ||
        (status !== null && status !== 'scheduled' && status !== 'compiling')
    );
}

function hashProgramCacheKey(cacheKey: string) {
    let hash = 0x811c9dc5;
    for (let index = 0; index < cacheKey.length; index += 1) {
        hash ^= cacheKey.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

export function getGeneratedPlantShaderProgramDiagnostics(
    programs: Array<{
        cacheKey: string;
        id: number;
        name: string;
    }> | null,
) {
    return (
        programs?.map((program) => ({
            cacheKeyHash: hashProgramCacheKey(program.cacheKey),
            id: program.id,
            name: program.name,
        })) ?? null
    );
}

function now() {
    return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function elapsedSince(startedAt: number) {
    return Math.max(0, now() - startedAt);
}

function validateTimeout(timeoutMs: number) {
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new RangeError(
            'Generated plant shader prewarm timeout must be a positive finite number.',
        );
    }
}

function isContextLost(compiler: GeneratedPlantShaderCompiler) {
    try {
        return compiler.isContextLost();
    } catch {
        return true;
    }
}

function createSwayUniforms() {
    return {
        uTime: { value: 0 },
        uSwayAmplitude: { value: 0.1 },
        uSwaySpeed: { value: 1 },
        uSwayPhase: { value: 0 },
        uWindStrength: { value: 0 },
        uWindDirection: { value: [1, 0] },
        uBreathAmplitude: { value: 0.03 },
        uBreathSpeed: { value: 1 },
        uBreathPhase: { value: 0 },
    };
}

function initializeWarmupMesh(
    mesh: THREE.InstancedMesh,
    { usesSway = false }: { usesSway?: boolean } = {},
) {
    mesh.setMatrixAt(0, new THREE.Matrix4());
    mesh.instanceMatrix.needsUpdate = true;
    if (usesSway) {
        mesh.geometry.setAttribute(
            'instanceSwayPhase',
            new THREE.InstancedBufferAttribute(new Float32Array([0]), 1),
        );
    }
    return mesh;
}

export function createGeneratedPlantShaderPrewarmResources({
    cloudShadows = false,
}: {
    cloudShadows?: boolean;
} = {}): GeneratedPlantShaderPrewarmResources {
    const root = new THREE.Group();
    root.name = 'GeneratedPlantShaderPrewarm';

    const stemGeometry = createPlantStemGeometryShell();
    stemGeometry.setAttribute(
        'stemRadius',
        new THREE.InstancedBufferAttribute(new Float32Array([0.08, 0.04]), 2),
    );
    const stemMaterial = new CustomShaderMaterial({
        baseMaterial: THREE.MeshStandardMaterial,
        vertexShader: instancedStemSurfaceVertexShader,
        fragmentShader: stemSurfaceFragmentShader,
        uniforms: {
            ...createSwayUniforms(),
            uStemDetailColor: { value: new THREE.Color('#31592f') },
            uStemDetailScale: { value: 1 },
            uStemDetailStrength: { value: 0.3 },
        },
        color: '#4c7a3f',
        roughness: PLANT_STEM_ROUGHNESS,
        metalness: 0,
    });
    const stem = initializeWarmupMesh(
        new THREE.InstancedMesh(stemGeometry, stemMaterial, 1),
        { usesSway: true },
    );
    stem.name = 'GeneratedPlantShaderPrewarm:stem';

    const leafGeometry = new THREE.PlaneGeometry(1, 1);
    leafGeometry.setAttribute(
        'leafInstanceColor',
        new THREE.InstancedBufferAttribute(
            new Float32Array([0.3, 0.6, 0.2]),
            3,
        ),
    );
    const leafMaterial = new CustomShaderMaterial({
        baseMaterial: THREE.MeshPhysicalMaterial,
        vertexShader: leafColorVertexShader,
        fragmentShader: leafColorFragmentShader,
        uniforms: createSwayUniforms(),
        color: '#ffffff',
        side: THREE.DoubleSide,
        roughness: PLANT_LEAF_ROUGHNESS,
        metalness: 0,
        specularIntensity: PLANT_LEAF_SPECULAR_INTENSITY,
    });
    const leaf = initializeWarmupMesh(
        new THREE.InstancedMesh(leafGeometry, leafMaterial, 1),
        { usesSway: true },
    );
    leaf.name = 'GeneratedPlantShaderPrewarm:leaf';

    const flowerGeometry = new THREE.CircleGeometry(1, 5);
    const flowerMaterial = new CustomShaderMaterial({
        baseMaterial: THREE.MeshStandardMaterial,
        vertexShader: plantSwayVertexShader,
        uniforms: createSwayUniforms(),
        color: '#ffffff',
        side: THREE.DoubleSide,
        roughness: PLANT_PETAL_ROUGHNESS,
        metalness: 0,
    });
    const flower = initializeWarmupMesh(
        new THREE.InstancedMesh(flowerGeometry, flowerMaterial, 1),
        { usesSway: true },
    );
    flower.name = 'GeneratedPlantShaderPrewarm:flower';

    const standardSwayGeometry = new THREE.ConeGeometry(0.5, 1, 6);
    const standardSwayMaterial = new CustomShaderMaterial({
        baseMaterial: THREE.MeshStandardMaterial,
        vertexShader: plantSwayVertexShader,
        uniforms: createSwayUniforms(),
        color: '#ffffff',
        roughness: 0.7,
    });
    const standardSway = initializeWarmupMesh(
        new THREE.InstancedMesh(standardSwayGeometry, standardSwayMaterial, 1),
        { usesSway: true },
    );
    standardSway.name = 'GeneratedPlantShaderPrewarm:standard-sway';

    const vegetableGeometry = new THREE.ConeGeometry(0.5, 1, 6);
    vegetableGeometry.setAttribute(
        'vegetableInstanceColor',
        new THREE.InstancedBufferAttribute(
            new Float32Array([0.84, 0.16, 0.16]),
            3,
        ),
    );
    const vegetableMaterial = new CustomShaderMaterial({
        baseMaterial: THREE.MeshStandardMaterial,
        fragmentShader: vegetableColorFragmentShader,
        vertexShader: vegetableColorVertexShader,
        uniforms: createSwayUniforms(),
        color: '#ffffff',
        roughness: 0.7,
    });
    const vegetable = initializeWarmupMesh(
        new THREE.InstancedMesh(vegetableGeometry, vegetableMaterial, 1),
        { usesSway: true },
    );
    vegetable.name = 'GeneratedPlantShaderPrewarm:vegetable';

    const {
        geometry: midBillboardGeometry,
        tint,
        accent,
    } = createPlantBillboardInstances(1);
    tint.setXYZ(0, 0.3, 0.6, 0.2);
    accent.setXYZW(0, 0.6, 0.15, 0.1, 3.5);
    const createMidBillboardMaterials = () =>
        createWebGlPlantCardMaterials({
            ...createSwayUniforms(),
            ...createPlantBillboardShapeUniforms(PLANT_BILLBOARD_SHAPE.clump),
            uTint: { value: new THREE.Color('#ffffff') },
        });
    // The cloud layer can pick up a newly mounted batch between prewarm
    // and the detail swap. Keep both versions of the instanced passes live.
    const billboardMaterials = createMidBillboardMaterials();
    const spriteGeometry = createPlantSpriteInstances(1).geometry;
    const spriteMaterial = createWebGlPlantSpriteMaterial(
        createSwayUniforms(),
        null,
    );
    const cloudSpriteMaterial = createWebGlPlantSpriteMaterial(
        createSwayUniforms(),
        null,
    );
    const sprite = initializeWarmupMesh(
        new THREE.InstancedMesh(spriteGeometry, spriteMaterial, 1),
    );
    const cloudSprite = initializeWarmupMesh(
        new THREE.InstancedMesh(spriteGeometry, cloudSpriteMaterial, 1),
    );
    sprite.name = 'GeneratedPlantShaderPrewarm:sprite';
    cloudSprite.name = 'GeneratedPlantShaderPrewarm:sprite-cloud';
    const cloudLeases = [...billboardMaterials, cloudSpriteMaterial].map(
        (material) =>
            retainCloudShadowAttenuationMaterial(
                material,
                getCloudShadowAttenuationMaterialUniforms(),
            ),
    );
    const billboard = initializeWarmupMesh(
        new THREE.InstancedMesh(midBillboardGeometry, billboardMaterials, 1),
    );
    billboard.name = 'GeneratedPlantShaderPrewarm:billboard';
    const midBillboardMaterials = createMidBillboardMaterials();
    const midBillboard = initializeWarmupMesh(
        new THREE.InstancedMesh(midBillboardGeometry, midBillboardMaterials, 1),
    );
    midBillboard.name = 'GeneratedPlantShaderPrewarm:mid-billboard';
    const midBillboardSingleMaterials = createMidBillboardMaterials();
    const midBillboardSingle = new THREE.Mesh(
        midBillboardGeometry,
        midBillboardSingleMaterials,
    );
    midBillboardSingle.name =
        'GeneratedPlantShaderPrewarm:mid-billboard-single';

    const shadowProxyGeometry = createRaisedBedPlantShadowProxyGeometry();
    const shadowProxyColorMaterial = createRaisedBedPlantShadowProxyMaterial();
    const shadowProxyDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.BasicDepthPacking,
    });
    const shadowProxy = initializeWarmupMesh(
        new THREE.InstancedMesh(
            shadowProxyGeometry,
            [shadowProxyColorMaterial, shadowProxyDepthMaterial],
            1,
        ),
    );
    shadowProxy.castShadow = true;
    shadowProxy.name = 'GeneratedPlantShaderPrewarm:shadow-proxy';

    root.add(
        stem,
        leaf,
        flower,
        standardSway,
        vegetable,
        billboard,
        midBillboard,
        midBillboardSingle,
        sprite,
        cloudSprite,
        shadowProxy,
    );

    // The cloud layer patches a close-up plant after its first draws, so it
    // needs both versions there.
    const cloudCloseUps = cloudShadows
        ? [
              { material: stemMaterial, mesh: stem },
              { material: leafMaterial, mesh: leaf },
              { material: flowerMaterial, mesh: flower },
              { material: standardSwayMaterial, mesh: standardSway },
              { material: vegetableMaterial, mesh: vegetable },
          ].map(({ material, mesh }) => {
              const cloudMaterial: THREE.Material = material.clone();
              cloudLeases.push(
                  retainCloudShadowAttenuationMaterial(
                      cloudMaterial,
                      getCloudShadowAttenuationMaterialUniforms(),
                  ),
              );
              const cloudMesh = initializeWarmupMesh(
                  new THREE.InstancedMesh(mesh.geometry, cloudMaterial, 1),
              );
              cloudMesh.name = `${mesh.name}-cloud`;
              root.add(cloudMesh);
              return cloudMaterial;
          })
        : [];

    let disposed = false;
    let preparedReactUpdates = false;
    const reactShaderMaterials = [
        stemMaterial,
        leafMaterial,
        flowerMaterial,
        standardSwayMaterial,
        vegetableMaterial,
    ];
    return {
        root,
        prepareReactUpdatedMaterials: () => {
            if (preparedReactUpdates) {
                return;
            }
            preparedReactUpdates = true;
            for (const material of reactShaderMaterials) {
                material.update({
                    fragmentShader: material.fragmentShader,
                    uniforms: material.uniforms,
                    vertexShader: material.vertexShader,
                });
            }
        },
        dispose: () => {
            if (disposed) {
                return;
            }
            disposed = true;

            root.clear();
            disposePlantStemGeometryShell(stemGeometry);
            leafGeometry.dispose();
            flowerGeometry.dispose();
            standardSwayGeometry.dispose();
            vegetableGeometry.dispose();
            midBillboardGeometry.dispose();
            spriteGeometry.dispose();
            shadowProxyGeometry.dispose();
            stemMaterial.dispose();
            leafMaterial.dispose();
            flowerMaterial.dispose();
            standardSwayMaterial.dispose();
            vegetableMaterial.dispose();
            for (const lease of cloudLeases) lease.release();
            for (const material of [
                ...billboardMaterials,
                ...midBillboardMaterials,
                ...midBillboardSingleMaterials,
                spriteMaterial,
                cloudSpriteMaterial,
                ...cloudCloseUps,
            ]) {
                material.dispose();
            }
            shadowProxyColorMaterial.dispose();
            shadowProxyDepthMaterial.dispose();
        },
    };
}

function createResult({
    deduplicated = false,
    outcome,
    startedAt,
    variantKey,
}: {
    deduplicated?: boolean;
    outcome: GeneratedPlantShaderPrewarmOutcome;
    startedAt: number;
    variantKey: string;
}): GeneratedPlantShaderPrewarmResult {
    return {
        deduplicated,
        durationMs: elapsedSince(startedAt),
        reason: outcome.reason,
        status: outcome.status,
        variantKey,
    };
}

/**
 * Compiles every generated-plant program variant and owns the temporary
 * resources until the renderer has finished touching them. A timeout bounds
 * the caller-visible wait; late compiler settlement still performs cleanup.
 */
export async function prewarmGeneratedPlantShaders({
    camera,
    compiler,
    retainReadyResources,
    scene,
    timeoutMs = GENERATED_PLANT_SHADER_PREWARM_COMPILE_TIMEOUT_MS,
    variantKey,
}: GeneratedPlantShaderPrewarmOptions): Promise<GeneratedPlantShaderPrewarmResult> {
    validateTimeout(timeoutMs);
    const startedAt = now();

    if (isContextLost(compiler)) {
        return createResult({
            outcome: {
                reason: 'context-lost',
                status: 'failed',
            },
            startedAt,
            variantKey,
        });
    }

    let resources: GeneratedPlantShaderPrewarmResources;
    try {
        resources = createGeneratedPlantShaderPrewarmResources({
            cloudShadows: hasCloudShadowAttenuation(scene),
        });
    } catch {
        return createResult({
            outcome: {
                reason: 'resource-creation-failed',
                status: 'failed',
            },
            startedAt,
            variantKey,
        });
    }
    resources.root.name = `GeneratedPlantShaderPrewarm:${variantKey}`;

    const compile = async () => {
        const batches =
            compiler.linksInParallel === false
                ? [...resources.root.children]
                : [resources.root];
        for (const batch of batches)
            await compiler.compileAsync(batch, camera, scene);
    };
    const compileOutcome = Promise.resolve()
        .then(async (): Promise<GeneratedPlantShaderPrewarmOutcome> => {
            await compile();
            if (isContextLost(compiler)) {
                return {
                    reason: 'context-lost',
                    status: 'failed',
                };
            }

            resources.prepareReactUpdatedMaterials();
            await compile();
            return isContextLost(compiler)
                ? {
                      reason: 'context-lost',
                      status: 'failed',
                  }
                : {
                      reason: null,
                      status: 'ready',
                  };
        })
        .catch(
            (): GeneratedPlantShaderPrewarmOutcome => ({
                reason: 'compile-rejected',
                status: 'failed',
            }),
        );
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutOutcome = new Promise<GeneratedPlantShaderPrewarmOutcome>(
        (resolve) => {
            timeoutId = setTimeout(() => {
                resolve({
                    reason: 'timeout',
                    status: 'timed-out',
                });
            }, timeoutMs);
        },
    );
    const outcome = await Promise.race([compileOutcome, timeoutOutcome]);
    if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
    }

    if (outcome.status === 'timed-out') {
        void compileOutcome.then(() => {
            resources.dispose();
        });
    } else if (outcome.status === 'ready' && retainReadyResources) {
        retainReadyResources(resources);
    } else {
        resources.dispose();
    }

    return createResult({
        outcome,
        startedAt,
        variantKey,
    });
}

function subscribeToPrewarmCompletion({
    completion,
    deduplicated,
    signal,
    variantKey,
}: {
    completion: Promise<GeneratedPlantShaderPrewarmResult>;
    deduplicated: boolean;
    signal?: AbortSignal;
    variantKey: string;
}) {
    const startedAt = now();
    const decorate = (
        result: GeneratedPlantShaderPrewarmResult,
    ): GeneratedPlantShaderPrewarmResult => ({
        ...result,
        deduplicated,
        durationMs: deduplicated ? elapsedSince(startedAt) : result.durationMs,
    });

    if (!signal) {
        return completion.then(decorate);
    }
    if (signal.aborted) {
        return Promise.resolve(
            createResult({
                deduplicated,
                outcome: {
                    reason: 'aborted',
                    status: 'cancelled',
                },
                startedAt,
                variantKey,
            }),
        );
    }

    return new Promise<GeneratedPlantShaderPrewarmResult>((resolve) => {
        let settled = false;
        const finish = (result: GeneratedPlantShaderPrewarmResult) => {
            if (settled) {
                return;
            }
            settled = true;
            signal.removeEventListener('abort', handleAbort);
            resolve(result);
        };
        const handleAbort = () => {
            finish(
                createResult({
                    deduplicated,
                    outcome: {
                        reason: 'aborted',
                        status: 'cancelled',
                    },
                    startedAt,
                    variantKey,
                }),
            );
        };

        signal.addEventListener('abort', handleAbort, { once: true });
        void completion.then((result) => {
            finish(decorate(result));
        });
    });
}

/**
 * Shares one warmup per WebGL renderer and quality/shader variant. Successful
 * results remain cached because Three.js retains the compiled programs.
 * Failed or timed-out attempts are evicted so a later mount can retry.
 */
export function requestGeneratedPlantShaderPrewarm({
    camera,
    compiler,
    renderer,
    scene,
    signal,
    timeoutMs,
    variantKey,
}: RequestGeneratedPlantShaderPrewarmOptions): GeneratedPlantShaderPrewarmRequest {
    const resolvedTimeoutMs =
        timeoutMs ?? GENERATED_PLANT_SHADER_PREWARM_COMPILE_TIMEOUT_MS;
    validateTimeout(resolvedTimeoutMs);

    let rendererRequests = prewarmRequestsByRenderer.get(renderer);
    if (!rendererRequests) {
        rendererRequests = new Map();
        prewarmRequestsByRenderer.set(renderer, rendererRequests);
    }

    const existingEntry = rendererRequests.get(variantKey);
    const deduplicated = existingEntry !== undefined;
    let sharedEntry = existingEntry;
    if (!sharedEntry) {
        let invalidated = false;
        let retainedResources: GeneratedPlantShaderPrewarmResources | null =
            null;
        const completion = prewarmGeneratedPlantShaders({
            camera,
            compiler,
            retainReadyResources: (resources) => {
                if (invalidated) {
                    resources.dispose();
                    return;
                }

                retainedResources = resources;
            },
            scene,
            timeoutMs: resolvedTimeoutMs,
            variantKey,
        });
        sharedEntry = {
            completion,
            invalidate: () => {
                invalidated = true;
                retainedResources?.dispose();
                retainedResources = null;
            },
        };
        rendererRequests.set(variantKey, sharedEntry);

        const createdEntry = sharedEntry;
        void completion.then((result) => {
            if (
                result.status !== 'ready' &&
                rendererRequests?.get(variantKey) === createdEntry
            ) {
                createdEntry.invalidate();
                rendererRequests.delete(variantKey);
                if (rendererRequests.size === 0) {
                    prewarmRequestsByRenderer.delete(renderer);
                }
            }
        });
    }

    return {
        completion: subscribeToPrewarmCompletion({
            completion: sharedEntry.completion,
            deduplicated,
            signal,
            variantKey,
        }),
        deduplicated,
    };
}

export function invalidateGeneratedPlantShaderPrewarm(
    renderer: object,
    variantKey?: string,
) {
    const rendererRequests = prewarmRequestsByRenderer.get(renderer);
    if (!rendererRequests) {
        return;
    }

    if (variantKey === undefined) {
        for (const entry of rendererRequests.values()) {
            entry.invalidate();
        }
        prewarmRequestsByRenderer.delete(renderer);
        return;
    }

    rendererRequests.get(variantKey)?.invalidate();
    rendererRequests.delete(variantKey);
    if (rendererRequests.size === 0) {
        prewarmRequestsByRenderer.delete(renderer);
    }
}

export function subscribeToGeneratedPlantShaderPrewarmContextRecovery({
    eventTarget,
    onContextLost,
    onContextRestored,
    renderer,
}: {
    eventTarget: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
    onContextLost: () => void;
    onContextRestored: () => void;
    renderer: object;
}) {
    const handleContextLost = () => {
        invalidateGeneratedPlantShaderPrewarm(renderer);
        onContextLost();
    };
    const handleContextRestored = () => {
        onContextRestored();
    };

    eventTarget.addEventListener('webglcontextlost', handleContextLost);
    eventTarget.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
        eventTarget.removeEventListener('webglcontextlost', handleContextLost);
        eventTarget.removeEventListener(
            'webglcontextrestored',
            handleContextRestored,
        );
    };
}
