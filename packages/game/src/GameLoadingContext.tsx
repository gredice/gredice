'use client';

import { createContext, useContext } from 'react';
import type { GardenSceneLoadTelemetry } from './analytics/gardenSceneLoadTelemetry';

import type { GardenLoadingStage } from './indicators/gardenLoadingProgress';

type GameLoadingContextValue = {
    setIsReady: (ready: boolean) => void;
    setLoadingStage?: (stage: GardenLoadingStage) => void;
    sceneLoadTelemetry?: GardenSceneLoadTelemetry;
};

export const GameLoadingContext = createContext<GameLoadingContextValue | null>(
    null,
);

export function useGameLoading() {
    return useContext(GameLoadingContext);
}
