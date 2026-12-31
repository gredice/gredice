'use client';

import { GameScene, type GameSceneProps } from '@gredice/game';
import type { FireworkDebugRequest } from '@gredice/game/firework-debug';
import { useEffect, useMemo, useState } from 'react';
import { normalizePublicGardenStacks } from '../../../../../../packages/game/src/viewers/PublicGardenViewer';
import { FireworksDebugPanel } from './FireworksDebugPanel';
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

const foliageOptions = [
    ['current', 'Current'],
    ['sprigs', 'A · Sprigs'],
    ['layers', 'B · Layers'],
    ['lush', 'C · Lush'],
    ['clusters', 'D · Clusters'],
] as const;

type ProfileGameSceneProps = Omit<GameSceneProps, 'freezeTime'> & {
    fireworks?: FireworkDebugRequest;
    showFireworksPicker?: boolean;
    foliageStyle?: string;
    showFoliagePicker?: boolean;
    freezeTime?: string;
    gardenSwitchEnabled?: boolean;
    cacheClearanceWitnessMode?: string;
    autumnLaunchSize?: 'small' | 'medium' | 'dense';
    matrixProfileSize?: 8 | 64;
    sandboxEnabled?: boolean;
};

export function ProfileGameScene({
    fireworks: initialFireworks,
    showFireworksPicker,
    foliageStyle,
    showFoliagePicker,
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

    const [fireworks, setFireworks] = useState(initialFireworks);
    const [style, setStyle] = useState(foliageStyle);
    const flags = useMemo<GameSceneProps['flags']>(() => {
        const selected = foliageOptions.find(([value]) => value === style)?.[0];
        if (selected && selected !== 'current')
            return { ...gameSceneProps.flags, foliagePreview: selected };
        return gameSceneProps.flags;
    }, [gameSceneProps.flags, style]);
    const scene = (
        <GameScene
            key={profileSandboxKey}
            {...gameSceneProps}
            debugFireworks={fireworks}
            flags={flags}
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
    return (
        <>
            {cacheClearanceWitnessMode && (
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
            )}
            {scene}
            {fireworks && showFireworksPicker && (
                <FireworksDebugPanel
                    onChange={setFireworks}
                    request={fireworks}
                />
            )}
            {showFoliagePicker && (
                <fieldset
                    className="absolute inset-x-0 bottom-18 min-[900px]:bottom-5 z-40 mx-auto flex w-fit gap-1 rounded-full bg-white/95 p-1 text-xs font-medium text-stone-700 shadow-lg"
                    aria-label="Foliage preview"
                >
                    {foliageOptions.map(([value, label]) => (
                        <button
                            type="button"
                            key={value}
                            aria-pressed={
                                (flags?.foliagePreview ?? 'current') === value
                            }
                            className="cursor-pointer whitespace-nowrap rounded-full px-1 py-2.5 text-[11px] min-[360px]:px-1.5 min-[390px]:text-xs min-[450px]:px-3 hover:bg-stone-100 aria-pressed:bg-emerald-800 aria-pressed:text-white"
                            onClick={() => {
                                setStyle(value);
                                const url = new URL(window.location.href);
                                url.searchParams.set('foliage', value);
                                window.history.replaceState(null, '', url);
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </fieldset>
            )}
        </>
    );
}
