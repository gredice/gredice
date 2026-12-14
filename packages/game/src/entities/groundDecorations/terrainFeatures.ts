import { useMemo } from 'react';
import { type GameFeatureFlags, useGameFlags } from '../../GameFlagsContext';
import { useGameState } from '../../useGameState';

export const terrainFeatures = [
    'meadow',
    'swamp',
    'sand',
    'soil',
    'stone',
] as const;
export type TerrainFeature = (typeof terrainFeatures)[number];
export type TerrainSettings = Record<TerrainFeature, boolean>;

export function terrainDefaults(flags: GameFeatureFlags): TerrainSettings {
    return {
        meadow: flags.enableGardenMeadowFlag ?? false,
        swamp: flags.enableGardenSwampDetailsFlag ?? false,
        sand: flags.enableGardenSandDetailsFlag ?? false,
        soil: flags.enableGardenSoilDetailsFlag ?? false,
        stone: flags.enableGardenStoneDetailsFlag ?? false,
    };
}

export function useTerrainFeatures() {
    const flags = useGameFlags();
    const overrides = useGameState((state) => state.terrainDebugOverrides);
    return useMemo(() => {
        const settings = terrainDefaults(flags);
        for (const key of terrainFeatures)
            settings[key] = overrides[key] ?? settings[key];
        return settings;
    }, [flags, overrides]);
}

// Pollinators only need the flower layout when grass changes.
export function useMeadowEnabled() {
    const { enableGardenMeadowFlag = false } = useGameFlags();
    return useGameState(
        (state) => state.terrainDebugOverrides.meadow ?? enableGardenMeadowFlag,
    );
}
