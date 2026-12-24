'use client';

import { createContext, useContext } from 'react';

export interface GameFeatureFlags {
    enableAdventCalendarDateSimulationFlag?: boolean;
    enableAdventCalendarRedesignFlag?: boolean;
    enableGardenAvatarFlag?: boolean;
    /** Local art comparison on the game profiling page. */
    foliagePreview?: 'sprigs' | 'layers' | 'lush' | 'clusters';
    enableGardenChunkyPlantsFlag?: boolean;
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
