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

// A tree always has a leafy silhouette. Use a smaller set of folded
// leaves for constrained profiles and for distant deciduous crowns.
export function treeDetail(scale: number, overview = false) {
    return overview ? 0.35 : foliageDetail(scale) || 0.35;
}

/**
 * The leaves a crown is drawn with. A pine is always layered leaf sprays,
 * on every device and outside the garden too: the smooth model under them
 * is never shown as it is. For a pine the tree details switch only decides
 * whether an art preset under comparison takes their place.
 */
export function resolveFoliagePreview({
    pine,
    preset,
    trees,
    configured,
    adaptive,
    overview = false,
}: {
    pine: boolean;
    preset: GameFeatureFlags['foliagePreview'];
    trees: boolean;
    /** The detail scale of the chosen quality, and the one in use now. */
    configured: number;
    adaptive: number;
    overview?: boolean;
}) {
    const compared = preset === 'clusters' ? undefined : preset;
    const layered = pine && (trees || !compared);
    const foliagePreview: typeof preset =
        trees || layered ? 'clusters' : compared;
    return {
        foliagePreview,
        detail: layered
            ? treeDetail(configured)
            : trees
              ? treeDetail(adaptive, overview)
              : foliageDetail(adaptive),
    };
}

export function foliageDefaults(flags: GameFeatureFlags): FoliageSettings {
    const clusters = flags.foliagePreview === 'clusters';
    return {
        trees:
            flags.enableGardenTreeDetailsFlag ??
            (flags.foliagePreview === undefined || clusters),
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
