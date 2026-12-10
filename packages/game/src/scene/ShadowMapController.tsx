'use client';

import { useFrame, useStore, useThree } from '@react-three/fiber';
import { useCallback, useContext, useLayoutEffect, useRef } from 'react';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import { updateGameProfileMetadata } from './gameProfileMetadata';
import { useSceneRenderRequest, useSceneResume } from './SceneTime';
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
    enabled,
    geometryKey,
    invalidationKey,
}: {
    activePlacementCount?: number;
    enabled: boolean;
    geometryKey?: string;
    invalidationKey: string;
}) {
    const gl = useThree((state) => state.gl);
    const geometryUpdates = getSceneRootRuntime(useStore()).geometryUpdates;
    const requestRender = useSceneRenderRequest();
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
            shadowMapAutoUpdate: gl.shadowMap.autoUpdate,
            shadowMapDynamicRefreshMs: 0,
            shadowMapInvalidationCount: invalidationCountRef.current,
            shadowGeometryRevision: appliedGeometryRevisionRef.current,
        });
    }, [gl]);

    const requestShadowRefresh = useCallback(
        (invalidateFrame: boolean) => {
            if (!enabled) {
                return;
            }

            refreshCountRef.current = requestPrimaryShadowMapRefresh(
                gl.shadowMap,
                enabled,
                refreshCountRef.current,
            );
            appliedGeometryRevisionRef.current = geometryUpdates.revision;
            if (invalidateFrame) {
                requestRender('primary-shadow-refresh');
            }
            reportShadowMapState();
        },
        [enabled, geometryUpdates, gl, reportShadowMapState, requestRender],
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
        const previousAutoUpdate = gl.shadowMap.autoUpdate;
        const previousEnabled = gl.shadowMap.enabled;

        gl.shadowMap.enabled = enabled;
        gl.shadowMap.autoUpdate = !enabled;
        if (enabled) {
            requestShadowRefresh(true);
        } else {
            gl.shadowMap.needsUpdate = true;
        }
        deferredRefreshRef.current = createDeferredShadowRefreshState(
            activePlacementCountRef.current,
        );
        reportShadowMapState();

        return () => {
            gl.shadowMap.autoUpdate = previousAutoUpdate;
            gl.shadowMap.enabled = previousEnabled;
            gl.shadowMap.needsUpdate = true;
        };
    }, [enabled, gl, reportShadowMapState, requestShadowRefresh]);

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

    useFrame(() => {
        if (previousGeometryRevisionRef.current !== geometryUpdates.revision) {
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
            if (gl.shadowMap.needsUpdate) {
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
