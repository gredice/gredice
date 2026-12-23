'use client';

import { useThree } from '@react-three/fiber';
import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import {
    DoubleSide,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    type InstancedMesh,
    Matrix4,
    PlaneGeometry,
    Quaternion,
    ShaderMaterial,
    Vector3,
} from 'three';
import { useSnowContacts } from '../../audio/SnowContactsProvider';
import {
    actorGroundingShadowTintScale,
    contactShadowDepthGlsl,
    contactShadowMultiplyBlending,
    contactShadowSurfaceLift,
    contactShadowTint,
    resolveContactShadowLift,
    resolveContactShadowSnowCoverage,
    resolveContactShadowSnowStrength,
} from '../../scene/contactShadowStyle';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import { useSceneFrameJob } from '../../scene/useSceneFrameJob';
import { useOptionalWeatherSurfaceUniformRegistry } from '../../scene/WeatherSurfaceUniformProvider';
import { nativeGarden } from '../../scene/webgpu/nativeGarden';
import { registerPreviewFauna } from '../../scene/webgpu/previewFaunaSources';
import { useGardenProjectionEnabled } from '../../scene/webgpu/staticPacketPreviewContext';
import { useOptionalGameState } from '../../useGameState';
import type { ContactShadowReceiverLookup } from '../helpers/staticContactShadowLayout';
import {
    type ActorGroundingShadowRegistration,
    ActorGroundingShadowRegistry,
    type ActorGroundingShadowSpeciesCounts,
    type ActorGroundingShadowState,
    actorGroundingShadowCapacity,
    actorGroundingShadowProfiles,
    type GroundingShadowProfile,
    type PlacementGroundingShadowRegistration,
    resolveGroundingShadow,
} from './actorGroundingShadowRegistry';

export const actorGroundingShadowGeometry = new PlaneGeometry(2, 2);
actorGroundingShadowGeometry.rotateX(-Math.PI / 2);
actorGroundingShadowGeometry.name = 'ActorGroundingShadowGeometry';
const actorGroundingShadowProfileReportIntervalSeconds = 0.25;

export const actorGroundingShadowMaterial = new ShaderMaterial({
    ...contactShadowMultiplyBlending,
    depthTest: true,
    depthWrite: false,
    fragmentShader: `
        uniform vec3 uTint;
        uniform float uTintScale;

        varying float vActorShadowOpacity;
        varying vec2 vActorShadowUv;
        ${contactShadowDepthGlsl.fragment}

        void main() {
            float radiusSquared = dot(vActorShadowUv, vActorShadowUv);
            if (radiusSquared >= 1.0 || vActorShadowOpacity <= 0.0) {
                discard;
            }

            float radialFade = 1.0 - smoothstep(0.08, 1.0, radiusSquared);
            float alpha = vActorShadowOpacity * radialFade * radialFade;
            if (alpha <= 0.001) {
                discard;
            }

            gl_FragDepth = contactShadowDepth();
            gl_FragColor = vec4(
                mix(vec3(1.0), uTint, clamp(alpha * uTintScale, 0.0, 1.0)),
                1.0
            );
        }
    `,
    side: DoubleSide,
    transparent: true,
    uniforms: {
        uTint: { value: new Vector3(...contactShadowTint) },
        uTintScale: { value: actorGroundingShadowTintScale },
    },
    vertexShader: `
        varying float vActorShadowOpacity;
        varying vec2 vActorShadowUv;
        ${contactShadowDepthGlsl.vertex}

        void main() {
            vActorShadowUv = uv * 2.0 - 1.0;
            vLiftDepth = contactShadowLiftDepth();

            #ifdef USE_INSTANCING
                vActorShadowOpacity = clamp(
                    length(instanceMatrix[1].xyz),
                    0.0,
                    1.0
                );
                vec4 worldPosition =
                    modelMatrix * instanceMatrix * vec4(position, 1.0);
            #else
                vActorShadowOpacity = 0.0;
                vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            #endif

            gl_Position =
                projectionMatrix * viewMatrix * worldPosition;
        }
    `,
});
actorGroundingShadowMaterial.name = 'ActorGroundingShadowMaterial';
actorGroundingShadowMaterial.toneMapped = false;

/**
 * The ground under each blob, published by `StaticContactShadows`, which
 * knows the garden: blobs on known ground rise above its snow like static
 * blobs do; elsewhere (prop tops, slopes, water) they keep the registry lift.
 */
type ActorGroundingShadowReceivers = {
    lookup: ContactShadowReceiverLookup | null;
    snowOverlayMinCoverage: number;
    version: number;
};

type ActorGroundingShadowContextValue = {
    enabled: boolean;
    receivers: ActorGroundingShadowReceivers;
    registry: ActorGroundingShadowRegistry;
};

type ActorGroundingShadowProfileSnapshot = {
    batchCount: number;
    capacity: number;
    count: number;
    droppedCount: number;
    primaryCasterCount: number;
    placementCount: number;
    placementDroppedCount: number;
    placementPeakCount: number;
    speciesCounts: ActorGroundingShadowSpeciesCounts;
    updateCount: number;
    visibleCount: number;
};

const ActorGroundingShadowContext =
    createContext<ActorGroundingShadowContextValue | null>(null);
const actorGroundingShadowProfileSnapshots = new Map<
    symbol,
    ActorGroundingShadowProfileSnapshot
>();

const hiddenMatrix = new Matrix4().makeScale(0, 0, 0);
const upAxis = new Vector3(0, 1, 0);

function disableRaycast() {
    return undefined;
}

function publishActorGroundingShadowProfile() {
    const speciesCounts: Record<string, number> = {};
    const aggregate = {
        batchCount: 0,
        capacity: 0,
        count: 0,
        droppedCount: 0,
        placementCount: 0,
        placementDroppedCount: 0,
        placementPeakCount: 0,
        primaryCasterCount: 0,
        speciesCounts,
        updateCount: 0,
        visibleCount: 0,
    };
    for (const snapshot of actorGroundingShadowProfileSnapshots.values()) {
        aggregate.batchCount += snapshot.batchCount;
        aggregate.capacity += snapshot.capacity;
        aggregate.count += snapshot.count;
        aggregate.droppedCount += snapshot.droppedCount;
        aggregate.placementCount += snapshot.placementCount;
        aggregate.placementDroppedCount += snapshot.placementDroppedCount;
        aggregate.placementPeakCount += snapshot.placementPeakCount;
        aggregate.primaryCasterCount += snapshot.primaryCasterCount;
        for (const [species, count] of Object.entries(snapshot.speciesCounts)) {
            aggregate.speciesCounts[species] =
                (aggregate.speciesCounts[species] ?? 0) + count;
        }
        aggregate.updateCount += snapshot.updateCount;
        aggregate.visibleCount += snapshot.visibleCount;
    }

    updateGameProfileMetadata({
        actorGroundingShadowBatchCount: aggregate.batchCount,
        actorGroundingShadowCapacity: aggregate.capacity,
        actorGroundingShadowCount: aggregate.count,
        actorGroundingShadowDroppedCount: aggregate.droppedCount,
        actorGroundingShadowPrimaryCasterCount: aggregate.primaryCasterCount,
        actorGroundingShadowSpeciesCounts: aggregate.speciesCounts,
        actorGroundingShadowUpdateCount: aggregate.updateCount,
        actorGroundingShadowVisibleCount: aggregate.visibleCount,
        placementProjectedShadowCount: aggregate.placementCount,
        placementProjectedShadowDroppedCount: aggregate.placementDroppedCount,
        placementProjectedShadowPeakCount: aggregate.placementPeakCount,
    });
}

function clearActorGroundingShadowProfile(owner: symbol) {
    if (actorGroundingShadowProfileSnapshots.delete(owner)) {
        publishActorGroundingShadowProfile();
    }
}

function reportActorGroundingShadowProfile({
    batchCount,
    owner,
    placementPeakCount,
    registry,
    visibleCount,
}: {
    batchCount: number;
    owner: symbol;
    placementPeakCount: number;
    registry: ActorGroundingShadowRegistry;
    visibleCount: number;
}) {
    const stats = registry.getStats();
    actorGroundingShadowProfileSnapshots.set(owner, {
        batchCount,
        capacity: stats.capacity,
        count: stats.registeredCount,
        droppedCount: stats.droppedCount,
        placementCount: stats.placementRegisteredCount,
        placementDroppedCount: stats.placementDroppedCount,
        placementPeakCount,
        primaryCasterCount: stats.primaryCasterCount,
        speciesCounts: registry.getSpeciesCounts(),
        updateCount: stats.updateCount,
        visibleCount,
    });
    publishActorGroundingShadowProfile();
}

function ActorGroundingShadowBatch({
    owner,
    receivers,
    registry,
}: {
    owner: symbol;
    receivers: ActorGroundingShadowReceivers;
    registry: ActorGroundingShadowRegistry;
}) {
    const meshRef = useRef<InstancedMesh | null>(null);
    const scene = useThree((state) => state.scene);
    const project = useGardenProjectionEnabled();
    const nativeRenderer = useThree((state) =>
        isWebGpuRenderer(state.renderer),
    );
    const nativeResources = useMemo(() => {
        if (!nativeRenderer) return undefined;
        const geometry = actorGroundingShadowGeometry.clone();
        const opacity = new InstancedBufferAttribute(
            new Float32Array(actorGroundingShadowCapacity),
            1,
        ).setUsage(DynamicDrawUsage);
        geometry.setAttribute('groundingOpacity', opacity);
        return {
            geometry,
            opacity,
            material: nativeGarden().createNativeGroundingShadowMaterial(),
        };
    }, [nativeRenderer]);
    useLayoutEffect(
        () => () => {
            nativeResources?.geometry.dispose();
            nativeResources?.material.dispose();
        },
        [nativeResources],
    );
    useLayoutEffect(() => {
        const root = meshRef.current;
        if (project && root)
            return registerPreviewFauna(scene, {
                kind: 'shadows',
                root,
                registry,
            });
    }, [project, registry, scene]);
    const snowContacts = useSnowContacts();
    const snowCoverage = useOptionalGameState((state) => state.snowCoverage, 0);
    // Local snow cover (the magic snow block) lifts a blob where it lies.
    const localSnowCover =
        useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const lastLocalSnowCoverVersionRef = useRef(-1);
    const batchCountRef = useRef(0);
    const lastReceiversVersionRef = useRef(-1);
    const lastSnowCoverageRef = useRef(Number.NaN);
    const lastProfileReportAtRef = useRef(Number.NEGATIVE_INFINITY);
    const lastVersionRef = useRef(-1);
    const lastReportedMembershipRef = useRef(-1);
    const placementPeakCountRef = useRef(0);
    const previousDrawCountRef = useRef(0);
    const profileReportPendingRef = useRef(false);
    const visibleCountRef = useRef(0);
    const scratch = useMemo(
        () => ({
            matrix: new Matrix4(),
            position: new Vector3(),
            quaternion: new Quaternion(),
            scale: new Vector3(),
        }),
        [],
    );

    useLayoutEffect(() => {
        const mesh = meshRef.current;
        if (!mesh) {
            return;
        }

        mesh.count = 0;
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        reportActorGroundingShadowProfile({
            batchCount: 0,
            owner,
            placementPeakCount: 0,
            registry,
            visibleCount: 0,
        });

        return () => {
            // The batch owns its instance buffer and borrows geometry and material.
            mesh.dispose();
            clearActorGroundingShadowProfile(owner);
        };
    }, [owner, registry]);

    useSceneFrameJob(
        ({ elapsed: frameElapsed }) => {
            const mesh = meshRef.current;
            if (!mesh) {
                return;
            }

            const version = registry.getVersion();
            const membershipVersion = registry.getMembershipVersion();
            const matricesChanged =
                lastVersionRef.current !== version ||
                lastReceiversVersionRef.current !== receivers.version ||
                !Object.is(lastSnowCoverageRef.current, snowCoverage) ||
                lastLocalSnowCoverVersionRef.current !==
                    (localSnowCover?.getVersion() ?? -1);
            if (matricesChanged) {
                const tierSnowCoverage = resolveContactShadowSnowCoverage(
                    snowCoverage,
                    receivers.snowOverlayMinCoverage,
                );
                const entries = registry.getEntries();
                const drawCount =
                    entries.length === 0
                        ? 0
                        : Math.max(...entries.map((entry) => entry.slot)) + 1;
                const clearCount = Math.max(
                    previousDrawCountRef.current,
                    drawCount,
                );
                for (let slot = 0; slot < clearCount; slot += 1) {
                    mesh.setMatrixAt(slot, hiddenMatrix);
                }

                nativeResources?.opacity.array.fill(0, 0, drawCount);
                let visibleCount = 0;
                for (const entry of entries) {
                    // Reuse the grounded actor poses already collected on every tier.
                    snowContacts?.animal(entry, frameElapsed);
                    const resolved = resolveGroundingShadow({
                        profile:
                            entry.kind === 'placement'
                                ? entry.profile
                                : actorGroundingShadowProfiles[entry.species],
                        snowCoverage,
                        state: entry.state,
                    });
                    if (!resolved.visible) {
                        continue;
                    }

                    if (entry.kind !== 'placement') {
                        visibleCount += 1;
                    }
                    // On known ground, rise above its snow as static blobs do.
                    const receiverSnow = receivers.lookup?.(
                        resolved.x,
                        resolved.z,
                        entry.state.receiverY,
                    );
                    const lift = receiverSnow
                        ? resolveContactShadowLift(
                              Math.max(
                                  tierSnowCoverage,
                                  localSnowCover?.resolveCover(
                                      resolved.x,
                                      resolved.z,
                                  ) ?? 0,
                              ),
                              receiverSnow,
                          )
                        : null;
                    scratch.position.set(
                        resolved.x,
                        lift === null
                            ? resolved.y
                            : entry.state.receiverY + lift,
                        resolved.z,
                    );
                    scratch.quaternion.setFromAxisAngle(upAxis, resolved.yaw);
                    scratch.scale.set(
                        resolved.halfWidth,
                        lift === null
                            ? resolved.opacity
                            : resolved.opacity *
                                  resolveContactShadowSnowStrength(
                                      lift - contactShadowSurfaceLift,
                                  ),
                        resolved.halfLength,
                    );
                    scratch.matrix.compose(
                        scratch.position,
                        scratch.quaternion,
                        scratch.scale,
                    );
                    mesh.setMatrixAt(entry.slot, scratch.matrix);
                    nativeResources?.opacity.setX(entry.slot, scratch.scale.y);
                }

                mesh.count = drawCount;
                mesh.instanceMatrix.clearUpdateRanges();
                if (drawCount > 0) {
                    mesh.instanceMatrix.addUpdateRange(0, drawCount * 16);
                    mesh.instanceMatrix.needsUpdate = true;
                    if (nativeResources) {
                        nativeResources.opacity.clearUpdateRanges();
                        nativeResources.opacity.addUpdateRange(0, drawCount);
                        nativeResources.opacity.needsUpdate = true;
                    }
                }

                const stats = registry.getStats();
                batchCountRef.current = stats.registeredCount > 0 ? 1 : 0;
                placementPeakCountRef.current = Math.max(
                    placementPeakCountRef.current,
                    stats.placementRegisteredCount,
                );
                previousDrawCountRef.current = drawCount;
                visibleCountRef.current = visibleCount;
                lastReceiversVersionRef.current = receivers.version;
                lastSnowCoverageRef.current = snowCoverage;
                lastLocalSnowCoverVersionRef.current =
                    localSnowCover?.getVersion() ?? -1;
                lastVersionRef.current = version;
                profileReportPendingRef.current = true;
            }

            // Structural counts identify the buffer just written above. Keeping
            // them behind the motion-statistics throttle makes readiness stale.
            if (
                profileReportPendingRef.current &&
                (membershipVersion !== lastReportedMembershipRef.current ||
                    frameElapsed - lastProfileReportAtRef.current >=
                        actorGroundingShadowProfileReportIntervalSeconds)
            ) {
                lastReportedMembershipRef.current = membershipVersion;
                lastProfileReportAtRef.current = frameElapsed;
                profileReportPendingRef.current = false;
                reportActorGroundingShadowProfile({
                    batchCount: batchCountRef.current,
                    owner,
                    placementPeakCount: placementPeakCountRef.current,
                    registry,
                    visibleCount: visibleCountRef.current,
                });
            }
        },
        { priority: 10 },
    );

    return (
        <instancedMesh
            ref={meshRef}
            args={[
                nativeResources?.geometry ?? actorGroundingShadowGeometry,
                nativeResources?.material ?? actorGroundingShadowMaterial,
                actorGroundingShadowCapacity,
            ]}
            castShadow={false}
            dispose={null}
            frustumCulled={false}
            name="ActorGroundingShadows"
            raycast={disableRaycast}
            receiveShadow={false}
            renderOrder={1}
        />
    );
}

export function ActorGroundingShadowProvider({
    children,
    enabled,
}: PropsWithChildren<{ enabled: boolean }>) {
    const registry = useMemo(() => new ActorGroundingShadowRegistry(), []);
    const receivers = useMemo<ActorGroundingShadowReceivers>(
        () => ({ lookup: null, snowOverlayMinCoverage: 0, version: 0 }),
        [],
    );
    const profileOwner = useMemo(
        () => Symbol('actor-grounding-shadow-profile-owner'),
        [],
    );
    const context = useMemo(
        () => ({ enabled, receivers, registry }),
        [enabled, receivers, registry],
    );

    useLayoutEffect(() => {
        if (!enabled) {
            clearActorGroundingShadowProfile(profileOwner);
        }
    }, [enabled, profileOwner]);

    return (
        <ActorGroundingShadowContext.Provider value={context}>
            {children}
            {enabled && (
                <ActorGroundingShadowBatch
                    owner={profileOwner}
                    receivers={receivers}
                    registry={registry}
                />
            )}
        </ActorGroundingShadowContext.Provider>
    );
}

/**
 * Tells the actor and placement blobs what ground lies where, and from which
 * snow coverage the quality tier draws snow on it. Without a provider it does
 * nothing.
 */
export function useActorGroundingShadowReceivers(
    lookup: ContactShadowReceiverLookup,
    snowOverlayMinCoverage: number,
) {
    const receivers = useContext(ActorGroundingShadowContext)?.receivers;

    useLayoutEffect(() => {
        if (!receivers) {
            return;
        }
        receivers.lookup = lookup;
        receivers.snowOverlayMinCoverage = snowOverlayMinCoverage;
        receivers.version += 1;
        return () => {
            if (receivers.lookup === lookup) {
                receivers.lookup = null;
                receivers.version += 1;
            }
        };
    }, [lookup, receivers, snowOverlayMinCoverage]);
}

export function useActorGroundingShadow({
    id,
    primaryCasterCount,
    species,
}: ActorGroundingShadowRegistration) {
    const context = useContext(ActorGroundingShadowContext);
    if (!context) {
        throw new Error('Missing ActorGroundingShadowProvider in scene tree');
    }
    const { enabled, registry } = context;

    useLayoutEffect(() => {
        if (!enabled) {
            return;
        }

        const registration = registry.register({
            id,
            primaryCasterCount,
            species,
        });
        return registration.unregister;
    }, [enabled, id, primaryCasterCount, registry, species]);

    const update = useCallback(
        (state: ActorGroundingShadowState) => {
            if (enabled) {
                registry.update(id, state);
            }
        },
        [enabled, id, registry],
    );

    return enabled ? update : null;
}

export function usePlacementGroundingShadow({
    id,
    profile,
    state,
}: Omit<PlacementGroundingShadowRegistration, 'kind'> & {
    state: ActorGroundingShadowState;
}) {
    const context = useContext(ActorGroundingShadowContext);
    if (!context) {
        throw new Error('Missing ActorGroundingShadowProvider in scene tree');
    }
    const { enabled, registry } = context;
    const {
        baseHalfLength,
        baseHalfWidth,
        baseOpacity,
        cutoffHeight,
        maxFootprintScale,
    } = profile;
    const { actorY, receiverY, visible, x, yaw, z } = state;

    useLayoutEffect(() => {
        if (!enabled) {
            return;
        }

        const placementProfile: GroundingShadowProfile = {
            baseHalfLength,
            baseHalfWidth,
            baseOpacity,
            cutoffHeight,
            maxFootprintScale,
        };
        const registration = registry.register({
            id,
            kind: 'placement',
            profile: placementProfile,
        });
        registry.update(id, {
            actorY,
            receiverY,
            visible,
            x,
            yaw,
            z,
        });
        return registration.unregister;
    }, [
        actorY,
        baseHalfLength,
        baseHalfWidth,
        baseOpacity,
        cutoffHeight,
        enabled,
        id,
        maxFootprintScale,
        receiverY,
        registry,
        visible,
        x,
        yaw,
        z,
    ]);
}
