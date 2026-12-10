'use client';

import { type PropsWithChildren, useEffect, useRef } from 'react';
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
        | 'gardenPacksEnabled'
        | 'autumnActivityEnabled'
        | 'dayNightCycleDisabled'
        | 'flags'
        | 'freezeTime'
        | 'initialQualitySetting'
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
    gardenPacksEnabled = false,
    autumnActivityEnabled = false,
    children,
    dayNightCycleDisabled,
    flags,
    freezeTime,
    initialQualitySetting,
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
            gardenPacksEnabled,
            autumnActivityEnabled,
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
        if (noSound) storeRef.current.getState().audio.setEnabled(false);
        if (isLocalHudPreview) {
            keepLocalPreviewPreferencesInMemory(storeRef.current);
        }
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

    useEffect(() => {
        storeRef.current?.getState().setFreezeTime(freezeTime ?? null);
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
                </GameFlagsContext.Provider>
            </LocalHudPreviewContext.Provider>
        </GameStateContext.Provider>
    );
}
