'use client';

import { useStore, useThree } from '@react-three/fiber';
import {
    type RefObject,
    useCallback,
    useContext,
    useLayoutEffect,
    useRef,
} from 'react';
import type { DirectionalLight } from 'three';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import { updateGameProfileMetadata } from './gameProfileMetadata';
import { useModelLodScheduler } from './modelLod/ModelLodProvider';
import { useSceneFrame } from './SceneFrameProvider';
import {
    useSceneRenderRequest,
    useSceneResume,
    useSceneScheduleDeadlineAfter,
} from './SceneTime';
import { isWebGpuRenderer, type SceneRenderer } from './sceneRenderer';
import { getSceneRootRuntime } from './sceneRootRuntime';
import {
    consumeDeferredShadowRefresh,
    createDeferredShadowRefreshState,
    requestPrimaryShadowMapRefresh,
    shouldRefreshRevealShadowMap,
    transitionDeferredShadowRefresh,
} from './shadowMapScheduling';

export function ShadowMapController({
    activePlacementCount = 0,
    bedCameraMoving = false,
    tapping = false,
    directionalLightRef,
    enabled,
    geometryKey,
    invalidationKey,
}: {
    activePlacementCount?: number;
    bedCameraMoving?: boolean;
    tapping?: boolean;
    directionalLightRef: RefObject<DirectionalLight | null>;
    enabled: boolean;
    geometryKey?: string;
    invalidationKey: string;
}) {
    const renderer = useThree<SceneRenderer>((state) => state.renderer);
    const native = isWebGpuRenderer(renderer);
    const geometryUpdates = getSceneRootRuntime(useStore()).geometryUpdates;
    const requestRender = useSceneRenderRequest();
    const lod = useModelLodScheduler();
    const schedule = useSceneScheduleDeadlineAfter();
    const wake = useRef<(() => void) | undefined>(undefined);
    const waitingSince = useRef<number | undefined>(undefined);
    const bedDetailPending = useRef(false);
    const initialReveal = useContext(GardenInitialRevealContext);
    const refreshedRevealRef = useRef<typeof initialReveal>(null);
    const previousRevealRef = useRef(initialReveal);
    const activePlacementCountRef = useRef(activePlacementCount);
    activePlacementCountRef.current = activePlacementCount;
    const deferredRefreshRef = useRef(
        createDeferredShadowRefreshState(activePlacementCount),
    );
    const deferredChangeCountRef = useRef(0);
    const invalidationCountRef = useRef(0);
    const placementFlushCountRef = useRef(0);
    const previousGeometryKeyRef = useRef(geometryKey);
    const previousInvalidationKeyRef = useRef(invalidationKey);
    const refreshCountRef = useRef(0);
    const previousGeometryRevisionRef = useRef(geometryUpdates.revision);
    const appliedGeometryRevisionRef = useRef(geometryUpdates.revision);

    const reportShadowMapState = useCallback(() => {
        updateGameProfileMetadata({
            animatedCasterShadowRefreshCount: 0,
            placementShadowActiveCount:
                deferredRefreshRef.current.activePlacementCount,
            placementShadowDeferredChangeCount: deferredChangeCountRef.current,
            placementShadowFlushCount: placementFlushCountRef.current,
            primaryShadowRefreshCount: refreshCountRef.current,
            shadowMapAutoUpdate: native
                ? directionalLightRef.current?.shadow.autoUpdate
                : renderer.shadowMap.autoUpdate,
            shadowMapDynamicRefreshMs: 0,
            shadowMapInvalidationCount: invalidationCountRef.current,
            shadowGeometryRevision: appliedGeometryRevisionRef.current,
        });
    }, [directionalLightRef, native, renderer]);

    const requestShadowRefresh = useCallback(
        (invalidateFrame: boolean) => {
            if (!enabled) {
                return;
            }

            if (native) {
                const shadow = directionalLightRef.current?.shadow;
                if (!shadow) return;
                shadow.autoUpdate = false;
                shadow.needsUpdate = true;
                refreshCountRef.current++;
            } else {
                refreshCountRef.current = requestPrimaryShadowMapRefresh(
                    renderer.shadowMap,
                    enabled,
                    refreshCountRef.current,
                );
            }
            appliedGeometryRevisionRef.current = geometryUpdates.revision;
            if (invalidateFrame) {
                requestRender('primary-shadow-refresh');
            }
            reportShadowMapState();
        },
        [
            directionalLightRef,
            enabled,
            geometryUpdates,
            native,
            renderer,
            reportShadowMapState,
            requestRender,
        ],
    );

    const queueDeferredRefresh = useCallback(
        ({
            activeCount = activePlacementCountRef.current,
            forceDirty = false,
            geometryChanged = false,
        }: {
            activeCount?: number;
            forceDirty?: boolean;
            geometryChanged?: boolean;
        }) => {
            const transition = transitionDeferredShadowRefresh(
                deferredRefreshRef.current,
                {
                    activePlacementCount: activeCount,
                    forceDirty,
                    geometryChanged,
                },
            );
            deferredRefreshRef.current = transition.state;
            deferredChangeCountRef.current +=
                transition.deferredChangeCountDelta;
            if (enabled && transition.shouldInvalidate) {
                requestRender('deferred-shadow-refresh');
            }
            reportShadowMapState();
        },
        [enabled, reportShadowMapState, requestRender],
    );

    const queueResumeRefresh = useCallback(() => {
        if (enabled) {
            queueDeferredRefresh({ forceDirty: true });
        }
    }, [enabled, queueDeferredRefresh]);
    useSceneResume(queueResumeRefresh);

    useLayoutEffect(() => {
        const shadowMap = renderer.shadowMap;
        const previousEnabled = shadowMap.enabled;
        const updateTarget = native
            ? directionalLightRef.current?.shadow
            : renderer.shadowMap;
        const previousAutoUpdate = updateTarget?.autoUpdate;

        shadowMap.enabled = enabled;
        if (updateTarget) {
            updateTarget.autoUpdate = !enabled;
            if (!enabled) updateTarget.needsUpdate = true;
        }
        if (enabled) requestShadowRefresh(true);
        deferredRefreshRef.current = createDeferredShadowRefreshState(
            activePlacementCountRef.current,
        );
        reportShadowMapState();

        return () => {
            shadowMap.enabled = previousEnabled;
            if (updateTarget && previousAutoUpdate !== undefined) {
                updateTarget.autoUpdate = previousAutoUpdate;
                updateTarget.needsUpdate = true;
            }
        };
    }, [
        directionalLightRef,
        enabled,
        native,
        renderer,
        reportShadowMapState,
        requestShadowRefresh,
    ]);

    useLayoutEffect(() => {
        const invalidationChanged =
            previousInvalidationKeyRef.current !== invalidationKey;
        const geometryChanged = previousGeometryKeyRef.current !== geometryKey;
        if (
            initialReveal?.requiresCurrentShadows &&
            (invalidationChanged || geometryChanged)
        ) {
            refreshedRevealRef.current = null;
        }
        previousInvalidationKeyRef.current = invalidationKey;
        previousGeometryKeyRef.current = geometryKey;
        const gardenChanged =
            initialReveal !== null &&
            previousRevealRef.current !== initialReveal;
        previousRevealRef.current = initialReveal;
        if (gardenChanged) {
            // A placement cycle from the outgoing garden does not own the
            // shadow map of the newly displayed garden on the retained canvas.
            deferredRefreshRef.current =
                createDeferredShadowRefreshState(activePlacementCount);
        }
        if (enabled && invalidationChanged) {
            invalidationCountRef.current += 1;
        }
        queueDeferredRefresh({
            activeCount: activePlacementCount,
            forceDirty: invalidationChanged || gardenChanged,
            geometryChanged,
        });
    }, [
        activePlacementCount,
        enabled,
        geometryKey,
        initialReveal,
        invalidationKey,
        queueDeferredRefresh,
    ]);

    useLayoutEffect(() => {
        // A quick reopen can interrupt the return's pending fades. Give
        // the new trip its own deadline so the old one cannot fire mid-flight.
        if (bedCameraMoving) waitingSince.current = undefined;
        else if (waitingSince.current !== undefined)
            requestRender('bed-shadow-settled');
        return () => {
            wake.current?.();
            wake.current = undefined;
        };
    }, [bedCameraMoving, requestRender]);

    useLayoutEffect(() => {
        if (
            !tapping &&
            (deferredRefreshRef.current.dirty ||
                waitingSince.current !== undefined)
        )
            requestRender('tap-shadow-settled');
    }, [tapping, requestRender]);

    useSceneFrame(() => {
        // On return the first plant proxy may be removed one frame after
        // travel ends. Remember both directions until the LOD queue drains.
        bedDetailPending.current =
            bedCameraMoving || (bedDetailPending.current && !!lod?.settling);
        if (previousGeometryRevisionRef.current !== geometryUpdates.revision) {
            // Terrain, edits, light changes, reveal and real placements
            // always bypass camera and LOD deferral.
            if (
                enabled &&
                lod &&
                !initialReveal?.needsFullFrame &&
                !deferredRefreshRef.current.dirty &&
                geometryUpdates.onlyDetailSince(
                    appliedGeometryRevisionRef.current,
                )
            ) {
                const now = performance.now();
                waitingSince.current ??= now;
                // Retain the resting shadow through the tap and the move.
                // Give a bed up to one more second to finish its LOD queue
                // instead of doing a second pass just for the final fades.
                const remaining =
                    (bedDetailPending.current ? 2500 : 1500) -
                    (now - waitingSince.current);
                if (
                    schedule &&
                    remaining > 0 &&
                    (tapping || bedDetailPending.current)
                ) {
                    wake.current ??= schedule(
                        'bed-shadow-timeout',
                        remaining,
                        () => {
                            wake.current = undefined;
                            requestRender('bed-shadow-timeout');
                        },
                    );
                    return;
                }
                if (
                    geometryUpdates.onlyPropsSince(
                        appliedGeometryRevisionRef.current,
                    ) &&
                    lod.batchingProps(now, waitingSince.current)
                ) {
                    requestRender('model-detail-shadows', 2);
                    return;
                }
            }
            wake.current?.();
            wake.current = undefined;
            waitingSince.current = undefined;
            previousGeometryRevisionRef.current = geometryUpdates.revision;
            queueDeferredRefresh({ geometryChanged: true });
        }
        if (!enabled) {
            return;
        }

        const reveal = initialReveal?.needsFullFrame ? initialReveal : null;
        if (!reveal) refreshedRevealRef.current = null;

        const pending = geometryUpdates.pendingCount;
        const revision = geometryUpdates.revision;
        const consumption = consumeDeferredShadowRefresh(
            deferredRefreshRef.current,
            pending,
            tapping && !reveal,
        );
        if (consumption.shouldRefresh) {
            deferredRefreshRef.current = consumption.state;
            if (consumption.placementFlush) {
                placementFlushCountRef.current += 1;
            }
            requestShadowRefresh(false);
            reveal?.recordShadowFrame(revision);
            return;
        }

        if (!reveal) return;
        const state = deferredRefreshRef.current;
        const alreadyRefreshed = refreshedRevealRef.current === reveal;
        const staleRevision = appliedGeometryRevisionRef.current !== revision;
        if (
            (!alreadyRefreshed ||
                (reveal.requiresCurrentShadows && staleRevision)) &&
            shouldRefreshRevealShadowMap(state, pending, staleRevision)
        ) {
            refreshedRevealRef.current = reveal;
            // Keep the deferred refresh pending for the final compiled meshes.
            const shadowNeedsUpdate = native
                ? directionalLightRef.current?.shadow.needsUpdate
                : renderer.shadowMap.needsUpdate;
            if (shadowNeedsUpdate) {
                appliedGeometryRevisionRef.current = revision;
                reportShadowMapState();
            } else {
                requestShadowRefresh(false);
            }
            reveal.recordShadowFrame(revision);
        } else if (
            !staleRevision &&
            !state.placementCyclePending &&
            (!state.dirty || alreadyRefreshed)
        ) {
            reveal.recordShadowFrame(revision);
        }
    });

    return null;
}
