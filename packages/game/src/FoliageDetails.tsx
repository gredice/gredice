import {
    createContext,
    type PropsWithChildren,
    useContext,
    useMemo,
    useState,
} from 'react';
import { type GameFeatureFlags, useGameFlags } from './GameFlagsContext';

export const foliageFeatures = ['trees', 'plants'] as const;
export type FoliageFeature = (typeof foliageFeatures)[number];
export type FoliageSettings = Record<FoliageFeature, boolean>;

export function foliageDetail(scale: number) {
    return scale > 1 ? 1 : scale >= 1 ? 0.65 : 0;
}

// Even on constrained profiles pines need a pointed, layered silhouette.
// The sparse budget is specific to conifers, not every tree or crop.
export function pineDetail(scale: number) {
    return foliageDetail(scale) || 0.35;
}

export function foliageDefaults(flags: GameFeatureFlags): FoliageSettings {
    const clusters = flags.foliagePreview === 'clusters';
    return {
        trees: flags.enableGardenTreeDetailsFlag ?? clusters,
        plants: flags.enableGardenPlantDetailsFlag ?? clusters,
    };
}

type Overrides = Partial<FoliageSettings>;
const FoliageContext = createContext<{
    settings: FoliageSettings;
    toggle: (feature: FoliageFeature, enabled: boolean) => void;
} | null>(null);

// The HUD and the Canvas share this runtime. Only foliage consumers need
// to render again when a switch changes. Closing the HUD keeps the overrides.
export function FoliageDetailsProvider({ children }: PropsWithChildren) {
    const flags = useGameFlags();
    const [state, setState] = useState<{
        style: GameFeatureFlags['foliagePreview'];
        overrides: Overrides;
    }>({ style: flags.foliagePreview, overrides: {} });
    // Selecting a different art preset starts a fresh comparison.
    if (state.style !== flags.foliagePreview)
        setState({ style: flags.foliagePreview, overrides: {} });
    const value = useMemo(() => {
        const defaults = foliageDefaults(flags);
        return {
            settings: { ...defaults, ...state.overrides },
            toggle(feature: FoliageFeature, enabled: boolean) {
                setState((previous) => {
                    const overrides = { ...previous.overrides };
                    if (enabled === defaults[feature])
                        delete overrides[feature];
                    else overrides[feature] = enabled;
                    return { ...previous, overrides };
                });
            },
        };
    }, [flags, state.overrides]);
    return (
        <FoliageContext.Provider value={value}>
            {children}
        </FoliageContext.Provider>
    );
}

export function useFoliageDetails() {
    const flags = useGameFlags();
    const context = useContext(FoliageContext);
    return context ?? { settings: foliageDefaults(flags), toggle: undefined };
}
