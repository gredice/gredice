'use client';

import { createContext, useContext } from 'react';

export interface GameFeatureFlags {
    enableAdventCalendarDateSimulationFlag?: boolean;
    enableAdventCalendarRedesignFlag?: boolean;
    enableGardenAvatarFlag?: boolean;
    /**
     * Shows the New Year fireworks outside their three nights as a rehearsal.
     * During them everybody has the show, with or without the flag.
     */
    enableNewYearFireworksFlag?: boolean;
    /** Local art comparison on the game profiling page. */
    foliagePreview?: 'sprigs' | 'layers' | 'lush' | 'clusters';
    enableGardenMeadowFlag?: boolean;
    enableGardenSwampDetailsFlag?: boolean;
    enableGardenSandDetailsFlag?: boolean;
    enableGardenSoilDetailsFlag?: boolean;
    enableGardenStoneDetailsFlag?: boolean;
    enableGardenTreeDetailsFlag?: boolean;
    enableGardenPlantDetailsFlag?: boolean;
    enableGardenWebGpuFlag?: boolean;
    enableGardenStaticCacheEverywhereFlag?: boolean;
    enableDebugHudFlag?: boolean;
    enableRaisedBedWateringFlag?: boolean;
    enableRaisedBedDiaryFlag?: boolean;
    enableRaisedBedOperationsFlag?: boolean;
    enableRaisedBedFieldOperationsFlag?: boolean;
    enableRaisedBedFieldWateringFlag?: boolean;
    enableRaisedBedFieldDiaryFlag?: boolean;
    enableIntegratedWeatherSurfacesFlag?: boolean;
    enableSuncokretDebugFlag?: boolean;
}

export const GameFlagsContext = createContext<GameFeatureFlags>({});

export function useGameFlags() {
    return useContext(GameFlagsContext);
}
