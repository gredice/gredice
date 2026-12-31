'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameQualityProfile } from '../scene/gameQuality';
import type { WeatherDebugOptions } from '../scene/weather/weatherDebug';
import { useGameStateStore } from '../useGameState';
import type { FireworkDebugRequest } from './fireworkBoxDebug';
import { useFireworkBoxLaunchStore } from './fireworkBoxLaunchStore';
import { endFireworkBoxesForNewYearShow } from './lightFireworkBox';

const FireworkBoxScene = lazy(async () => {
    try {
        const { FireworkBoxScene } = await import('./scene/FireworkBoxScene');
        return { default: FireworkBoxScene };
    } catch (error) {
        console.error('Failed to load the fireworks', error);
        return { default: MissingFireworkBoxScene };
    }
});

/** Without its chunk a lit box would never go out. */
function MissingFireworkBoxScene() {
    const store = useFireworkBoxLaunchStore();
    const launches = useStore(store, (state) => state.launches);
    useEffect(() => {
        for (const { id } of launches) store.getState().finish(id);
    }, [launches, store]);
    return null;
}

/** The fireworks of the lit boxes. Costs nothing until the first one. */
export function FireworkBoxLaunches({
    debug,
    gardenId,
    noSound,
    quality,
    weatherDebug,
}: {
    debug?: FireworkDebugRequest;
    gardenId: number | undefined;
    noSound?: boolean;
    quality: GameQualityProfile;
    weatherDebug?: WeatherDebugOptions;
}) {
    const gameStore = useGameStateStore();
    const store = useFireworkBoxLaunchStore();
    const lit = useStore(store, ({ launches }) => launches.length > 0);
    const [needed, setNeeded] = useState(false);
    if (!needed && (lit || debug)) setNeeded(true);

    // A box belongs to the garden it stands in.
    const shownGardenIdRef = useRef(gardenId);
    useEffect(() => {
        if (gardenId === undefined || gardenId === shownGardenIdRef.current) {
            return;
        }
        shownGardenIdRef.current = gardenId;
        const { finish, launches } = store.getState();
        for (const { id } of launches) finish(id);
    }, [gardenId, store]);

    useEffect(() => endFireworkBoxesForNewYearShow(gameStore), [gameStore]);

    if (!needed) return null;
    return (
        <Suspense fallback={null}>
            <FireworkBoxScene
                debug={debug}
                noSound={noSound}
                quality={quality}
                reducedMotion={weatherDebug?.reducedMotion}
            />
        </Suspense>
    );
}
