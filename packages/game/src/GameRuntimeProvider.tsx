'use client';

import { type PropsWithChildren, useEffect, useRef } from 'react';
import { FoliageDetailsProvider } from './FoliageDetails';
import { type GameFeatureFlags, GameFlagsContext } from './GameFlagsContext';
import type { GameSceneProps } from './GameScene';
import { GardenSelectionGate } from './GardenSelectionGate';
import { AdventDateSimulationProvider } from './hud/AdventDateSimulationProvider';
import {
    isLocalHudPreviewEnabled,
    keepLocalPreviewPreferencesInMemory,
    LocalHudPreviewContext,
} from './localPreview';
import {
    createGameState,
    GameStateContext,
    type GameStateStore,
    useDisposeGameStateStore,
} from './useGameState';

export type GameRuntimeProviderProps = PropsWithChildren<
    Pick<
        GameSceneProps,
        | 'appBaseUrl'
        | 'authenticatedGardenQueriesEnabled'
        | 'dayNightCycleDisabled'
        | 'flags'
        | 'freezeTime'
        | 'initialQualitySetting'
        | 'initialWorldRotation'
        | 'localHudPreview'
        | 'localSandboxInitialStacks'
        | 'localSandboxStorageKey'
        | 'mockGarden'
        | 'mockGardenProfile'
        | 'noSound'
        | 'spriteBaseUrl'
        | 'winterMode'
    > & {
        visualPlacementEffectsEnabled?: boolean;
    }
>;

export function GameRuntimeProvider({
    appBaseUrl,
    authenticatedGardenQueriesEnabled = true,
    children,
    dayNightCycleDisabled,
    flags,
    freezeTime,
    initialQualitySetting,
    initialWorldRotation,
    localHudPreview,
    localSandboxInitialStacks,
    localSandboxStorageKey,
    mockGarden,
    mockGardenProfile,
    noSound = false,
    spriteBaseUrl,
    visualPlacementEffectsEnabled,
    winterMode,
}: GameRuntimeProviderProps) {
    const isLocalHudPreview = isLocalHudPreviewEnabled(
        localHudPreview,
        localSandboxStorageKey,
    );
    const storeRef = useRef<GameStateStore>(null);
    if (!storeRef.current) {
        storeRef.current = createGameState({
            appBaseUrl: appBaseUrl || '',
            authenticatedGardenQueriesEnabled,
            spriteBaseUrl,
            dayNightCycleDisabled,
            freezeTime: freezeTime || null,
            initialQualitySetting,
            isMock: mockGarden || false,
            localSandboxStorageKey,
            localSandboxInitialStacks,
            mockGardenProfile,
            visualPlacementEffectsEnabled,
            winterMode: winterMode ?? 'summer',
        });
        if (initialWorldRotation !== undefined) {
            storeRef.current.getState().setWorldRotation(initialWorldRotation);
        }
        if (localSandboxStorageKey) {
            keepLocalPreviewPreferencesInMemory(
                storeRef.current,
                isLocalHudPreview,
            );
        }
        if (noSound) storeRef.current.getState().audio.setEnabled(false);
    }
    useDisposeGameStateStore(storeRef.current);

    useEffect(() => {
        storeRef.current?.getState().audio.setEnabled(!noSound);
    }, [noSound]);

    useEffect(() => {
        storeRef.current?.getState().setWinterMode(winterMode ?? 'summer');
    }, [winterMode]);

    useEffect(() => {
        storeRef.current
            ?.getState()
            .setMockGardenProfile(mockGardenProfile ?? 'default');
    }, [mockGardenProfile]);

    const appliedFreezeTimeRef = useRef(freezeTime);
    useEffect(() => {
        const game = storeRef.current?.getState();
        // The time a player chose in a sandbox garden stays when they leave
        // the page and come back.
        if (appliedFreezeTimeRef.current === freezeTime && game?.freezeTime)
            return;
        appliedFreezeTimeRef.current = freezeTime;
        game?.setFreezeTime(freezeTime ?? null);
    }, [freezeTime]);

    useEffect(() => {
        if (initialQualitySetting) {
            storeRef.current?.setState({
                gameQualitySetting: initialQualitySetting,
            });
        }
    }, [initialQualitySetting]);

    return (
        <GameStateContext.Provider value={storeRef.current}>
            <LocalHudPreviewContext.Provider value={isLocalHudPreview}>
                <GameFlagsContext.Provider
                    value={(flags ?? {}) satisfies GameFeatureFlags}
                >
                    <FoliageDetailsProvider>
                        <AdventDateSimulationProvider>
                            <GardenSelectionGate
                                winterMode={winterMode}
                                disabled={Boolean(
                                    !authenticatedGardenQueriesEnabled ||
                                        mockGarden ||
                                        localSandboxStorageKey,
                                )}
                            >
                                {children}
                            </GardenSelectionGate>
                        </AdventDateSimulationProvider>
                    </FoliageDetailsProvider>
                </GameFlagsContext.Provider>
            </LocalHudPreviewContext.Provider>
        </GameStateContext.Provider>
    );
}
