'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DeliveryTrackingFreshnessSummary } from '../lib/deliveryDashboardTypes';
import { assertDeliveryOfflineWritesAllowed } from '../lib/deliveryOfflineEvents';
import {
    classifyDriverLocationResponse,
    type DriverLocationAcknowledgement,
    type DriverLocationSample,
    DriverTrackingController,
    type DriverTrackingServerSeed,
    type DriverTrackingViewState,
    driverTrackingLiveThresholdMs,
    driverTrackingMinimumAttemptIntervalMs,
    driverTrackingSampleTtlMs,
    driverTrackingUploadTimeoutMs,
    initialDriverTrackingViewState,
} from '../lib/driverTracking';

type UseDriverTrackingOptions = {
    runId: string | null;
    serverTracking: DeliveryTrackingFreshnessSummary | null;
    dashboardRefreshedAt: string | null;
    onDashboardRefresh?: () => void | Promise<void>;
};

type TrackingControls = {
    runId: string;
    reconcileServerSeed: (seed: DriverTrackingServerSeed) => void;
    recheckPermission: () => void;
    retryNow: () => void;
};

export type DriverTrackingState = DriverTrackingViewState & {
    retryNow: () => void;
    recheckPermission: () => void;
};

function createLocationSample(
    position: GeolocationPosition,
    nowMonotonicMs: number,
): DriverLocationSample | null {
    const { latitude, longitude, accuracy, heading, speed } = position.coords;
    if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180 ||
        !Number.isFinite(position.timestamp)
    ) {
        return null;
    }
    const observedAtWallMs = Date.now();
    const initialAgeMs = Math.max(0, observedAtWallMs - position.timestamp);
    if (initialAgeMs > driverTrackingSampleTtlMs) return null;
    const remainingTtlMs = driverTrackingSampleTtlMs - initialAgeMs;
    return {
        latitude,
        longitude,
        accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null,
        heading:
            heading !== null &&
            Number.isFinite(heading) &&
            heading >= 0 &&
            heading <= 360
                ? heading
                : null,
        speed:
            speed !== null && Number.isFinite(speed) && speed >= 0
                ? speed
                : null,
        recordedAt: new Date(position.timestamp).toISOString(),
        recordedAtMs: position.timestamp,
        observedAtMonotonicMs: nowMonotonicMs,
        expiresAtMonotonicMs: nowMonotonicMs + remainingTtlMs,
        observedAtWallMs,
        expiresAtWallMs: observedAtWallMs + remainingTtlMs,
    };
}

export function useDriverTracking({
    runId,
    serverTracking,
    dashboardRefreshedAt,
    onDashboardRefresh,
}: UseDriverTrackingOptions): DriverTrackingState {
    const [viewState, setViewState] = useState<DriverTrackingViewState>(
        initialDriverTrackingViewState,
    );
    const controlsRef = useRef<TrackingControls | null>(null);
    const refreshDashboardRef = useRef(onDashboardRefresh);
    const serverSeedRef = useRef<DriverTrackingServerSeed | null>(null);
    refreshDashboardRef.current = onDashboardRefresh;
    serverSeedRef.current =
        serverTracking && dashboardRefreshedAt
            ? { tracking: serverTracking, refreshedAt: dashboardRefreshedAt }
            : null;

    const retryNow = useCallback(() => {
        controlsRef.current?.retryNow();
    }, []);
    const recheckPermission = useCallback(() => {
        controlsRef.current?.recheckPermission();
    }, []);

    useEffect(() => {
        if (!runId) {
            controlsRef.current = null;
            setViewState(initialDriverTrackingViewState);
            return;
        }

        const controller = new DriverTrackingController();
        let disposed = false;
        let watchId: number | null = null;
        let watchGeneration = 0;
        let freshPositionPending = false;
        let freshPositionGeneration = 0;
        let lastProbedAcknowledgement: string | null = null;
        let permissionStatus: PermissionStatus | null = null;
        let timerId: ReturnType<typeof setTimeout> | null = null;
        let timerTargetMonotonicMs: number | null = null;
        let requestController: AbortController | null = null;
        let requestGeneration = 0;
        let networkOnline = navigator.onLine;
        let pendingPositionError:
            | 'position-timeout'
            | 'position-unavailable'
            | null = null;
        let state: DriverTrackingViewState = {
            ...initialDriverTrackingViewState,
            status: 'requesting',
        };
        setViewState(state);

        const publish = (patch: Partial<DriverTrackingViewState>) => {
            if (disposed) return;
            state = { ...state, ...patch };
            setViewState(state);
        };

        const requestDashboardRefresh = () => {
            try {
                const result = refreshDashboardRef.current?.();
                if (result) void result.catch(() => undefined);
            } catch {
                // The regular dashboard poll remains the fallback.
            }
        };

        const clearTimer = () => {
            if (timerId !== null) clearTimeout(timerId);
            timerId = null;
            timerTargetMonotonicMs = null;
        };

        const currentAcknowledgementStatus = () =>
            controller.acknowledgementStatus(performance.now(), Date.now()) ??
            'requesting';

        const refreshAcknowledgementFreshness = () => {
            if (state.status !== 'active' && state.status !== 'delayed') return;
            const status = currentAcknowledgementStatus();
            if (status === 'delayed' && pendingPositionError) {
                publish({
                    status: 'unavailable',
                    reason: pendingPositionError,
                });
                return;
            }
            if (status !== state.status) publish({ status });
        };

        const hasVisibleUnconfirmedFailure = () =>
            state.status === 'retrying' ||
            (state.status === 'unavailable' &&
                (state.reason === 'upload-rejected' ||
                    state.reason === 'server-rejected' ||
                    state.reason === 'sample-expired'));

        const scheduleTimerAt = (targetMonotonicMs: number) => {
            if (
                disposed ||
                (timerTargetMonotonicMs !== null &&
                    timerTargetMonotonicMs <= targetMonotonicMs)
            ) {
                return;
            }
            clearTimer();
            timerTargetMonotonicMs = targetMonotonicMs;
            timerId = setTimeout(
                () => {
                    timerId = null;
                    timerTargetMonotonicMs = null;
                    tick();
                },
                Math.max(0, targetMonotonicMs - performance.now()),
            );
        };

        const scheduleFreshnessCheck = () => {
            if (state.status !== 'active') return;
            const now = performance.now();
            const age = controller.acknowledgementAgeMs(now, Date.now());
            if (age === null) return;
            const liveUntil = now + driverTrackingLiveThresholdMs - age;
            scheduleTimerAt(liveUntil + 1);

            // A stationary driver's watch may stay silent. Leave one upload
            // interval for a fresh fix, at most once per server receipt.
            if (
                watchId === null ||
                !networkOnline ||
                document.visibilityState !== 'visible' ||
                controller.hasPendingSample ||
                controller.hasInFlightSample ||
                lastProbedAcknowledgement === controller.lastAcceptedAt
            ) {
                return;
            }
            const probeAt = liveUntil - driverTrackingMinimumAttemptIntervalMs;
            if (now < probeAt) {
                scheduleTimerAt(probeAt);
                return;
            }
            lastProbedAcknowledgement = controller.lastAcceptedAt;
            requestFreshPosition();
        };

        const publishExpiredSample = () => {
            if (state.status === 'denied') {
                publish({ nextRetryAt: null, sampleQueued: false });
                return;
            }
            publish({
                status: 'unavailable',
                nextRetryAt: null,
                sampleQueued: false,
                reason: 'sample-expired',
            });
        };

        const scheduleAttempt = (advance = false) => {
            if (disposed || !controller.hasPendingSample) return;
            if (controller.dropExpiredPending(performance.now(), Date.now())) {
                publishExpiredSample();
                return;
            }
            if (controller.blockedReason !== null) return;
            if (!networkOnline) {
                clearTimer();
                publish({
                    status: 'retrying',
                    reason: 'offline',
                    nextRetryAt: null,
                    sampleQueued: controller.hasPendingSample,
                });
                const expiresAt = controller.pendingExpiresAtMonotonicMs;
                if (expiresAt !== null) scheduleTimerAt(expiresAt + 1);
                return;
            }
            const now = performance.now();
            const target = advance
                ? controller.advanceRetry(now)
                : controller.nextAttemptAt(now);
            if (target === null) return;
            scheduleTimerAt(target);
            const expiresAt = controller.pendingExpiresAtMonotonicMs;
            if (expiresAt !== null) scheduleTimerAt(expiresAt + 1);
            scheduleFreshnessCheck();
            publish({
                nextRetryAt: new Date(
                    Date.now() + Math.max(0, target - performance.now()),
                ).toISOString(),
                sampleQueued: controller.hasPendingSample,
            });
        };

        const abortCurrentRequest = () => {
            requestGeneration += 1;
            requestController?.abort();
            requestController = null;
        };

        const acknowledge = (
            acknowledgement: DriverLocationAcknowledgement,
            minimumInitialAgeMs: number,
        ) => {
            controller.acknowledge(
                acknowledgement,
                performance.now(),
                Date.now(),
                minimumInitialAgeMs,
            );
            publish({
                status: networkOnline
                    ? currentAcknowledgementStatus()
                    : 'retrying',
                lastAcceptedAt: controller.lastAcceptedAt,
                nextRetryAt: null,
                retryAttempt: 0,
                sampleQueued: controller.hasPendingSample,
                reason: networkOnline ? null : 'offline',
            });
        };

        const attemptUpload = async () => {
            if (disposed || !networkOnline || controller.blockedReason !== null)
                return;
            const attemptStartedAtMonotonicMs = performance.now();
            const attemptStartedAtWallMs = Date.now();
            const attempt = controller.beginAttempt(
                attemptStartedAtMonotonicMs,
                attemptStartedAtWallMs,
            );
            if (attempt.kind === 'expired') {
                publishExpiredSample();
                return;
            }
            if (attempt.kind === 'wait') {
                scheduleTimerAt(attempt.eligibleAtMonotonicMs);
                scheduleFreshnessCheck();
                return;
            }
            if (attempt.kind !== 'send') {
                scheduleFreshnessCheck();
                return;
            }

            const retrying = controller.retryAttempt > 0;
            const visibleFailure = hasVisibleUnconfirmedFailure();
            const request = new AbortController();
            requestController = request;
            const currentRequestGeneration = ++requestGeneration;
            publish({
                status: visibleFailure
                    ? state.status
                    : retrying
                      ? 'retrying'
                      : controller.lastAcceptedAt
                        ? currentAcknowledgementStatus()
                        : 'sending',
                lastAttemptAt: new Date().toISOString(),
                nextRetryAt: null,
                sampleQueued: controller.hasPendingSample,
                reason: visibleFailure || retrying ? state.reason : null,
            });
            scheduleFreshnessCheck();

            let result: ReturnType<typeof classifyDriverLocationResponse>;
            const uploadTimeoutId = setTimeout(
                () => request.abort(),
                driverTrackingUploadTimeoutMs,
            );
            try {
                assertDeliveryOfflineWritesAllowed();
                const response = await fetch(
                    `/api/driver/runs/${runId}/location`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            latitude: attempt.sample.latitude,
                            longitude: attempt.sample.longitude,
                            accuracy: attempt.sample.accuracy,
                            heading: attempt.sample.heading,
                            speed: attempt.sample.speed,
                            recordedAt: attempt.sample.recordedAt,
                        }),
                        signal: request.signal,
                    },
                );
                const body: unknown = await response.json().catch(() => null);
                assertDeliveryOfflineWritesAllowed();
                result = classifyDriverLocationResponse({
                    status: response.status,
                    body,
                    retryAfter: response.headers.get('Retry-After'),
                });
            } catch {
                result = { kind: 'retry', retryAfterMs: null };
            } finally {
                clearTimeout(uploadTimeoutId);
            }

            if (disposed || currentRequestGeneration !== requestGeneration) {
                return;
            }
            requestController = null;

            if (result.kind === 'acknowledged') {
                acknowledge(
                    result.acknowledgement,
                    Math.max(
                        0,
                        performance.now() - attemptStartedAtMonotonicMs,
                        Date.now() - attemptStartedAtWallMs,
                    ),
                );
                if (
                    result.acknowledgement.status === 'offline' ||
                    result.acknowledgement.status === 'unavailable'
                ) {
                    requestDashboardRefresh();
                }
                if (controller.hasPendingSample) scheduleAttempt();
                else scheduleFreshnessCheck();
                return;
            }
            if (result.kind === 'retry') {
                const retry = controller.retryInFlight({
                    nowMonotonicMs: performance.now(),
                    retryAfterMs: result.retryAfterMs,
                    randomValue: Math.random(),
                });
                if (!retry) return;
                publish({
                    status: 'retrying',
                    retryAttempt: retry.retryAttempt,
                    sampleQueued: controller.hasPendingSample,
                    reason: networkOnline ? 'upload-failed' : 'offline',
                });
                scheduleAttempt();
                return;
            }

            if (result.kind === 'reconcile') {
                controller.reconcileInFlight();
                publish({
                    status: 'unavailable',
                    nextRetryAt: null,
                    retryAttempt: 0,
                    sampleQueued: controller.hasPendingSample,
                    reason: 'upload-rejected',
                });
                requestDashboardRefresh();
                if (controller.hasPendingSample) scheduleAttempt();
                return;
            }

            controller.rejectInFlight({
                acceptNewSample: result.acceptNewSample,
            });
            publish({
                status: 'unavailable',
                nextRetryAt: null,
                retryAttempt: 0,
                sampleQueued: controller.hasPendingSample,
                reason:
                    result.reason === 'server-rejected'
                        ? 'server-rejected'
                        : 'upload-rejected',
            });
            if (result.reason === 'server-rejected') {
                pendingPositionError = null;
                stopWatch();
                requestDashboardRefresh();
            } else if (controller.hasPendingSample) {
                scheduleAttempt();
            }
        };

        function tick() {
            if (disposed) return;
            refreshAcknowledgementFreshness();
            if (controller.dropExpiredPending(performance.now(), Date.now())) {
                publishExpiredSample();
                scheduleFreshnessCheck();
                return;
            }
            if (controller.hasPendingSample) {
                void attemptUpload();
                return;
            }
            scheduleFreshnessCheck();
        }

        // getCurrentPosition has no abort API. A lookup started before
        // suspension must neither block a new fix nor publish a late result.
        const invalidateFreshPosition = () => {
            freshPositionGeneration += 1;
            freshPositionPending = false;
        };

        const stopWatch = () => {
            invalidateFreshPosition();
            watchGeneration += 1;
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
            watchId = null;
        };

        const permissionDenied = () => {
            pendingPositionError = null;
            stopWatch();
            clearTimer();
            abortCurrentRequest();
            controller.blockAndDiscardExactSamples();
            publish({
                status: 'denied',
                nextRetryAt: null,
                retryAttempt: 0,
                sampleQueued: false,
                reason: 'permission-denied',
            });
        };

        const handlePosition = (position: GeolocationPosition) => {
            if (disposed || controller.blockedReason !== null) return;
            const sample = createLocationSample(position, performance.now());
            if (!sample) {
                if (
                    state.status === 'retrying' ||
                    controller.hasPendingSample ||
                    controller.hasInFlightSample ||
                    controller.acknowledgementMonotonicMs !== null
                ) {
                    return;
                }
                publish({
                    status: 'unavailable',
                    reason: 'position-unavailable',
                });
                return;
            }
            pendingPositionError = null;
            if (controller.queueSample(sample)) {
                publish({ sampleQueued: true });
                scheduleAttempt();
            }
        };

        const handlePositionError = (error: GeolocationPositionError) => {
            if (disposed || controller.blockedReason !== null) return;
            if (error.code === 1) {
                permissionDenied();
                return;
            }
            if (
                state.status === 'retrying' ||
                controller.hasPendingSample ||
                controller.hasInFlightSample
            ) {
                return;
            }
            pendingPositionError =
                error.code === 3 ? 'position-timeout' : 'position-unavailable';
            if (
                controller.acknowledgementMonotonicMs !== null &&
                currentAcknowledgementStatus() === 'active'
            ) {
                scheduleFreshnessCheck();
                return;
            }
            publish({
                status: 'unavailable',
                nextRetryAt: null,
                reason: pendingPositionError,
            });
        };

        const requestFreshPosition = () => {
            if (
                disposed ||
                freshPositionPending ||
                controller.blockedReason !== null ||
                !networkOnline ||
                document.visibilityState !== 'visible' ||
                !('geolocation' in navigator)
            ) {
                return;
            }
            freshPositionPending = true;
            const generation = ++freshPositionGeneration;
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    if (generation !== freshPositionGeneration) return;
                    freshPositionPending = false;
                    handlePosition(position);
                },
                (error) => {
                    if (generation !== freshPositionGeneration) return;
                    freshPositionPending = false;
                    handlePositionError(error);
                },
                {
                    enableHighAccuracy: true,
                    maximumAge: 0,
                    timeout: 20_000,
                },
            );
        };

        const startWatch = () => {
            if (
                disposed ||
                watchId !== null ||
                controller.blockedReason !== null ||
                !('geolocation' in navigator)
            ) {
                return;
            }
            if (!networkOnline && state.status === 'denied') {
                publish({ status: 'retrying', reason: 'offline' });
            } else if (
                networkOnline &&
                (controller.acknowledgementMonotonicMs === null ||
                    state.status === 'denied')
            ) {
                publish({ status: 'requesting', reason: null });
            }
            const generation = watchGeneration;
            watchId = navigator.geolocation.watchPosition(
                (position) => {
                    if (generation === watchGeneration)
                        handlePosition(position);
                },
                (error) => {
                    if (generation === watchGeneration)
                        handlePositionError(error);
                },
                {
                    enableHighAccuracy: true,
                    maximumAge: 5_000,
                    timeout: 20_000,
                },
            );
            scheduleFreshnessCheck();
        };

        const allowPermissionUploadsAndStartWatch = () => {
            controller.allowPermissionUploads();
            if (controller.blockedReason === 'server') {
                publish({ status: 'unavailable', reason: 'server-rejected' });
                return;
            }
            startWatch();
        };

        const handlePermissionChange = () => {
            if (permissionStatus?.state === 'denied') {
                permissionDenied();
                return;
            }
            allowPermissionUploadsAndStartWatch();
            if (controller.hasPendingSample) scheduleAttempt(true);
        };

        const queryPermission = async () => {
            if (!navigator.permissions?.query) {
                allowPermissionUploadsAndStartWatch();
                return;
            }
            try {
                const status = await navigator.permissions.query({
                    name: 'geolocation',
                });
                if (disposed) return;
                permissionStatus?.removeEventListener(
                    'change',
                    handlePermissionChange,
                );
                permissionStatus = status;
                permissionStatus.addEventListener(
                    'change',
                    handlePermissionChange,
                );
                handlePermissionChange();
            } catch {
                allowPermissionUploadsAndStartWatch();
            }
        };

        const reconcileServerSeed = (seed: DriverTrackingServerSeed) => {
            const previousAcceptedAt = controller.lastAcceptedAt;
            const serverRejected = controller.blockedReason === 'server';
            const parsed = controller.reconcileServerSeed(
                seed,
                performance.now(),
                Date.now(),
            );
            if (!parsed) return;
            const strictlyNewerAcknowledgement =
                previousAcceptedAt === null ||
                Date.parse(parsed.acceptedAt) > Date.parse(previousAcceptedAt);
            const permissionOverridesFreshness =
                (!networkOnline && state.reason === 'offline') ||
                controller.blockedReason !== null ||
                (state.status === 'unavailable' &&
                    state.reason === 'tracking-unsupported') ||
                (hasVisibleUnconfirmedFailure() &&
                    !strictlyNewerAcknowledgement);
            publish({
                ...(permissionOverridesFreshness
                    ? {}
                    : { status: parsed.status }),
                lastAcceptedAt: parsed.acceptedAt,
                ...(strictlyNewerAcknowledgement
                    ? { nextRetryAt: null, retryAttempt: 0 }
                    : {}),
                reason: permissionOverridesFreshness ? state.reason : null,
            });
            if (serverRejected && strictlyNewerAcknowledgement) {
                startWatch();
                if (controller.hasPendingSample) scheduleAttempt();
            }
            scheduleFreshnessCheck();
        };

        const advanceRetry = () => {
            if (disposed) return;
            if (controller.blockedReason === 'server') {
                requestDashboardRefresh();
                return;
            }
            refreshAcknowledgementFreshness();
            if (controller.hasPendingSample) scheduleAttempt(true);
            // A suspended tab may wake after the wall-clock TTL but before
            // its timer fires. scheduleAttempt discards that expired sample.
            if (!controller.hasPendingSample) requestFreshPosition();
            scheduleFreshnessCheck();
        };
        const handleOnline = () => {
            networkOnline = true;
            if (state.reason === 'offline') {
                const queuedExactSample =
                    controller.hasPendingSample || controller.hasInFlightSample;
                publish({
                    status: queuedExactSample
                        ? 'retrying'
                        : (controller.acknowledgementStatus(
                              performance.now(),
                              Date.now(),
                          ) ?? 'requesting'),
                    reason: queuedExactSample ? 'upload-failed' : null,
                    nextRetryAt: null,
                    sampleQueued: controller.hasPendingSample,
                });
            }
            advanceRetry();
        };
        const handleOffline = () => {
            networkOnline = false;
            clearTimer();
            if (
                controller.blockedReason !== null ||
                state.reason === 'tracking-unsupported'
            ) {
                return;
            }
            if (!controller.hasPendingSample && !controller.hasInFlightSample) {
                publish({
                    status: 'retrying',
                    nextRetryAt: null,
                    sampleQueued: false,
                    reason: 'offline',
                });
                return;
            }
            publish({
                status: 'retrying',
                nextRetryAt: null,
                sampleQueued: controller.hasPendingSample,
                reason: 'offline',
            });
            scheduleAttempt();
        };
        const handleVisibilityChange = () => {
            if (document.visibilityState !== 'visible') {
                invalidateFreshPosition();
                return;
            }
            // Network and permission change events can be missed while frozen.
            if (
                permissionStatus?.state === 'denied' ||
                (controller.blockedReason === 'permission' &&
                    permissionStatus?.state === 'granted')
            ) {
                handlePermissionChange();
            }
            if (navigator.onLine) handleOnline();
            else handleOffline();
        };

        const initialSeed = serverSeedRef.current;
        if (initialSeed) reconcileServerSeed(initialSeed);
        controlsRef.current = {
            runId,
            reconcileServerSeed,
            retryNow: advanceRetry,
            recheckPermission: () => {
                publish({ status: 'requesting', reason: null });
                void queryPermission();
            },
        };

        if (!('geolocation' in navigator)) {
            publish({
                status: 'unavailable',
                reason: 'tracking-unsupported',
            });
            return () => {
                disposed = true;
                if (controlsRef.current?.runId === runId) {
                    controlsRef.current = null;
                }
                controller.discard();
            };
        }

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('pagehide', invalidateFreshPosition);
        window.addEventListener('pageshow', handleVisibilityChange);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        if (!networkOnline) handleOffline();
        void queryPermission();

        return () => {
            disposed = true;
            if (controlsRef.current?.runId === runId) {
                controlsRef.current = null;
            }
            stopWatch();
            clearTimer();
            permissionStatus?.removeEventListener(
                'change',
                handlePermissionChange,
            );
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('pagehide', invalidateFreshPosition);
            window.removeEventListener('pageshow', handleVisibilityChange);
            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange,
            );
            abortCurrentRequest();
            controller.discard();
        };
    }, [runId]);

    useEffect(() => {
        if (!runId || !serverTracking || !dashboardRefreshedAt) return;
        const controls = controlsRef.current;
        if (controls?.runId !== runId) return;
        controls.reconcileServerSeed({
            tracking: serverTracking,
            refreshedAt: dashboardRefreshedAt,
        });
    }, [dashboardRefreshedAt, runId, serverTracking]);

    return {
        ...viewState,
        retryNow,
        recheckPermission,
    };
}
