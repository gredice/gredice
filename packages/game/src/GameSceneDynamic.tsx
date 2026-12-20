'use client';

import { useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { parseAsInteger } from 'nuqs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameAnalytics } from './analytics/GameAnalyticsContext';
import { GardenSceneLoadTelemetry } from './analytics/gardenSceneLoadTelemetry';
import { GameLoadingContext } from './GameLoadingContext';
import type { GameSceneProps } from './GameScene';
import { blockCatalogQueryOptions } from './hooks/blockCatalogQuery';
import { gardenAccountGroupsQueryOptions } from './hooks/useGardenAccountGroups';
import { GardenLoadingIndicator } from './indicators/GardenLoadingIndicator';
import type { GardenLoadingStage } from './indicators/gardenLoadingProgress';
import { GamePresence } from './shared-ui/game-motion';

const GameSceneInner = dynamic(
    () => import('./GameSceneWrapper').then((mod) => mod.GameSceneWrapper),
    {
        ssr: false,
        loading: () => null,
    },
);

const INDICATOR_DELAY_MS = 200;
const SCENE_LOAD_TELEMETRY_TIMEOUT_MS = 30_000;

export function GameSceneDynamic(props: GameSceneProps) {
    const queryClient = useQueryClient();
    const loadAccountGardens =
        props.authenticatedGardenQueriesEnabled !== false &&
        !props.mockGarden &&
        props.localSandboxStorageKey == null;
    const winterMode = props.winterMode ?? 'summer';
    useEffect(() => {
        if (loadAccountGardens) {
            void queryClient.prefetchQuery(blockCatalogQueryOptions);
            const gardenParam = new URLSearchParams(window.location.search).get(
                'vrt',
            );
            void queryClient.prefetchQuery(
                gardenAccountGroupsQueryOptions({
                    queryClient,
                    selectedGardenId:
                        gardenParam === null
                            ? null
                            : parseAsInteger.parse(gardenParam),
                    winterMode,
                }),
            );
        }
    }, [loadAccountGardens, queryClient, winterMode]);
    const [isReady, setIsReady] = useState(false);
    const [showIndicator, setShowIndicator] = useState(false);
    const [loadingStage, setLoadingStage] =
        useState<GardenLoadingStage>('runtime');
    const { coordinateInitialReveal } = props;
    const { track } = useGameAnalytics();
    const trackRef = useRef(track);
    trackRef.current = track;
    const lifecycleGeneration = useRef(0);
    const [sceneLoadTelemetry] = useState(() =>
        props.trackGardenPerformance &&
        !props.mockGarden &&
        !props.localSandboxStorageKey &&
        typeof window !== 'undefined'
            ? new GardenSceneLoadTelemetry(
                  performance.now(),
                  Boolean(props.flags?.enableGardenAvatarFlag),
                  (event, properties) => trackRef.current(event, properties),
                  () => performance.now(),
                  () =>
                      globalThis.crypto?.randomUUID?.() ??
                      Math.random().toString(36).slice(2),
              )
            : undefined,
    );

    useEffect(() => {
        if (!sceneLoadTelemetry) return;
        const generation = ++lifecycleGeneration.current;
        sceneLoadTelemetry.start();
        const onVisibilityChange = () => {
            if (document.hidden) sceneLoadTelemetry.markHidden();
        };
        const onPageHide = () => sceneLoadTelemetry.finish('left_before_ready');
        onVisibilityChange();
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);
        const timeout = window.setTimeout(
            () => sceneLoadTelemetry.finish('timeout'),
            SCENE_LOAD_TELEMETRY_TIMEOUT_MS,
        );
        return () => {
            window.clearTimeout(timeout);
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange,
            );
            window.removeEventListener('pagehide', onPageHide);
            // Strict Mode can immediately reattach effects to the same attempt.
            queueMicrotask(() => {
                if (lifecycleGeneration.current === generation) onPageHide();
            });
        };
    }, [sceneLoadTelemetry]);

    useEffect(() => {
        if (coordinateInitialReveal) return;
        if (isReady) {
            setShowIndicator(false);
            return;
        }
        const timeout = setTimeout(
            () => setShowIndicator(true),
            INDICATOR_DELAY_MS,
        );
        return () => clearTimeout(timeout);
    }, [coordinateInitialReveal, isReady]);

    const contextValue = useMemo(
        () => ({
            setIsReady,
            setLoadingStage: coordinateInitialReveal
                ? setLoadingStage
                : undefined,
            sceneLoadTelemetry,
        }),
        [coordinateInitialReveal, sceneLoadTelemetry],
    );

    return (
        <GameLoadingContext.Provider value={contextValue}>
            <GameSceneInner {...props} />
            {/* The loader fades out as the garden fades in. */}
            <GamePresence
                appear={false}
                motion="fade"
                visible={
                    (showIndicator || Boolean(coordinateInitialReveal)) &&
                    !isReady
                }
            >
                <GardenLoadingIndicator
                    progressStage={
                        coordinateInitialReveal ? loadingStage : undefined
                    }
                />
            </GamePresence>
        </GameLoadingContext.Provider>
    );
}
