'use client';

import { createContext, useContext } from 'react';
import type { GardenSceneLoadTelemetry } from './analytics/gardenSceneLoadTelemetry';

type GameLoadingContextValue = {
    setIsReady: (ready: boolean) => void;
    sceneLoadTelemetry?: GardenSceneLoadTelemetry;
};

export const GameLoadingContext = createContext<GameLoadingContextValue | null>(
    null,
);

export function useGameLoading() {
    return useContext(GameLoadingContext);
}
