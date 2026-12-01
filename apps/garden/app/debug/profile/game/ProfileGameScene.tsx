'use client';

import { GameScene, type GameSceneProps } from '@gredice/game';
import { useEffect, useMemo, useState } from 'react';
import { normalizePublicGardenStacks } from '../../../../../../packages/game/src/viewers/PublicGardenViewer';
import { createAutumnLaunchFixture } from './profileAutumnLaunch';
import { restoreGameProfileDate } from './profileDate';
import {
    getGameProfileSandboxStorageKey,
    resolveGameProfileControllerEnabled,
} from './profileFlags';
import {
    gameProfileGardenSwitchEventName,
    readGameProfileGardenSwitchProfile,
} from './profileGardenSwitch';
import { createMatrixProfileStacks } from './profileMatrix';
import {
    createGameProfileWeatherWitness,
    gameProfileWeatherTransitionEventName,
    readGameProfileWeatherTransitionRequest,
    resolveGameProfileWeatherTransition,
} from './profileWeather';

type ProfileGameSceneProps = Omit<GameSceneProps, 'freezeTime'> & {
    freezeTime?: string;
    gardenSwitchEnabled?: boolean;
    cacheClearanceWitnessMode?: string;
    autumnLaunchSize?: 'small' | 'medium' | 'dense';
    matrixProfileSize?: 8 | 64;
    sandboxEnabled?: boolean;
};

export function ProfileGameScene({
    gardenSwitchEnabled = false,
    cacheClearanceWitnessMode,
    autumnLaunchSize,
    matrixProfileSize,
    freezeTime,
    sandboxEnabled = false,
    mockGardenProfile: initialMockGardenProfile,
    weather: initialWeather,
    ...gameSceneProps
}: ProfileGameSceneProps) {
    const launchStacks = useMemo(
        () =>
            matrixProfileSize
                ? normalizePublicGardenStacks(
                      createMatrixProfileStacks(matrixProfileSize),
                  )
                : autumnLaunchSize
                  ? normalizePublicGardenStacks(
                        createAutumnLaunchFixture(autumnLaunchSize).stacks,
                    )
                  : undefined,
        [autumnLaunchSize, matrixProfileSize],
    );
    const date = useMemo(
        () => restoreGameProfileDate(freezeTime),
        [freezeTime],
    );
    const [mockGardenProfile, setMockGardenProfile] = useState(
        initialMockGardenProfile,
    );
    const profileSandboxKey = sandboxEnabled
        ? getGameProfileSandboxStorageKey(
              mockGardenProfile,
              gameSceneProps.winterMode,
          )
        : undefined;
    const [weather, setWeather] = useState(initialWeather);
    const [weatherReceipt, setWeatherReceipt] = useState({
        request: 'initial',
        revision: 0,
    });

    useEffect(() => {
        if (!gardenSwitchEnabled) {
            return;
        }

        const handleGardenSwitch = (event: Event) => {
            const profile =
                event instanceof CustomEvent
                    ? readGameProfileGardenSwitchProfile(event.detail)
                    : undefined;
            if (profile) {
                setMockGardenProfile(profile);
                if (sandboxEnabled) {
                    // Reloading (including via Reset) should reopen this garden.
                    const url = new URL(window.location.href);
                    url.searchParams.set('profile', profile);
                    window.history.replaceState(null, '', url);
                }
            }
        };

        window.addEventListener(
            gameProfileGardenSwitchEventName,
            handleGardenSwitch,
        );
        return () =>
            window.removeEventListener(
                gameProfileGardenSwitchEventName,
                handleGardenSwitch,
            );
    }, [gardenSwitchEnabled, sandboxEnabled]);

    useEffect(() => {
        const handleWeatherTransition = (event: Event) => {
            const request =
                event instanceof CustomEvent
                    ? readGameProfileWeatherTransitionRequest(event.detail)
                    : undefined;
            if (!request) {
                return;
            }

            setWeather(resolveGameProfileWeatherTransition(request));
            if (cacheClearanceWitnessMode) {
                setWeatherReceipt((previous) => ({
                    request,
                    revision: previous.revision + 1,
                }));
            }
        };

        window.addEventListener(
            gameProfileWeatherTransitionEventName,
            handleWeatherTransition,
        );
        return () =>
            window.removeEventListener(
                gameProfileWeatherTransitionEventName,
                handleWeatherTransition,
            );
    }, [cacheClearanceWitnessMode]);

    const scene = (
        <GameScene
            key={profileSandboxKey}
            {...gameSceneProps}
            enableGameProfileController={resolveGameProfileControllerEnabled(
                matrixProfileSize
                    ? true
                    : gameSceneProps.enableGameProfileController,
                cacheClearanceWitnessMode,
            )}
            localSandboxStorageKey={
                matrixProfileSize
                    ? `gredice.debug.matrix.${matrixProfileSize}`
                    : autumnLaunchSize
                      ? `gredice.debug.autumn-launch.v1.${autumnLaunchSize}`
                      : profileSandboxKey
            }
            localSandboxInitialStacks={launchStacks}
            localHudPreview={Boolean(profileSandboxKey)}
            freezeTime={date}
            mockGarden={profileSandboxKey ? false : gameSceneProps.mockGarden}
            mockGardenProfile={mockGardenProfile}
            weather={weather}
        />
    );
    return cacheClearanceWitnessMode ? (
        <>
            <output
                hidden
                data-game-profile-cache-weather-witness={JSON.stringify({
                    mode: cacheClearanceWitnessMode,
                    cacheEnabled:
                        gameSceneProps.staticOpaqueSceneCache === true,
                    ...weatherReceipt,
                    weather: createGameProfileWeatherWitness(weather),
                })}
            />
            {scene}
        </>
    ) : (
        scene
    );
}
