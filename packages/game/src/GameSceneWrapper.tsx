'use client';

import { useEffect } from 'react';
import { resetPlacementAnimationProfileMetrics } from './entities/placementAnimationProfileMetrics';
import { GameRuntimeProvider } from './GameRuntimeProvider';
import { GameScene, type GameSceneProps } from './GameScene';

export function GameSceneWrapper({
    appBaseUrl,
    authenticatedGardenQueriesEnabled,
    gardenPacksEnabled,
    autumnActivityEnabled,
    spriteBaseUrl,
    flags,
    freezeTime,
    dayNightCycleDisabled,
    initialQualitySetting,
    enableGameProfileController,
    mockGarden,
    mockGardenProfile,
    noSound,
    localHudPreview,
    localSandboxStorageKey,
    localSandboxInitialStacks,
    winterMode,
    ...rest
}: GameSceneProps) {
    useEffect(() => {
        resetPlacementAnimationProfileMetrics();
    }, []);

    // Asset loading follows the garden's scene manifest (see
    // GardenSceneResourceController); no bucket is preloaded up front.

    return (
        <GameRuntimeProvider
            appBaseUrl={appBaseUrl}
            authenticatedGardenQueriesEnabled={
                authenticatedGardenQueriesEnabled
            }
            gardenPacksEnabled={gardenPacksEnabled}
            autumnActivityEnabled={autumnActivityEnabled}
            dayNightCycleDisabled={dayNightCycleDisabled}
            flags={flags}
            freezeTime={freezeTime}
            initialQualitySetting={initialQualitySetting}
            localHudPreview={localHudPreview}
            localSandboxInitialStacks={localSandboxInitialStacks}
            localSandboxStorageKey={localSandboxStorageKey}
            mockGarden={mockGarden}
            mockGardenProfile={mockGardenProfile}
            noSound={noSound}
            spriteBaseUrl={spriteBaseUrl}
            winterMode={winterMode}
        >
            <GameScene
                enableGameProfileController={enableGameProfileController}
                flags={flags}
                noSound={noSound}
                {...rest}
            />
        </GameRuntimeProvider>
    );
}
