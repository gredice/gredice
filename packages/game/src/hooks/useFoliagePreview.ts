import { useEffect, useMemo } from 'react';
import type { BufferGeometry } from 'three';
import {
    type FoliageFeature,
    foliageDetail,
    useFoliageDetails,
} from '../FoliageDetails';
import { useGameFlags } from '../GameFlagsContext';
import { type Crown, createFoliagePreview } from '../scene/foliagePreview';
import { useModelDetailScale } from '../scene/modelLod/ModelLodProvider';

export function usePlantDetail(feature: FoliageFeature) {
    const { settings } = useFoliageDetails();
    const detail = foliageDetail(useModelDetailScale());
    return settings[feature] ? detail : 0;
}

export function useFoliagePreviewSettings() {
    const { foliagePreview: preset } = useGameFlags();
    const { settings } = useFoliageDetails();
    const detail = foliageDetail(useModelDetailScale());
    const preview = preset === 'clusters' ? undefined : preset;
    const foliagePreview: typeof preset = settings.trees ? 'clusters' : preview;
    return { foliagePreview, detail };
}

export function useFoliagePreview(
    source: BufferGeometry,
    crown: Crown,
    seed: string,
    full = true,
) {
    const { foliagePreview, detail } = useFoliagePreviewSettings();
    const geometry = useMemo(
        () =>
            full && foliagePreview && detail
                ? createFoliagePreview(
                      source,
                      crown,
                      foliagePreview,
                      seed,
                      detail,
                  )
                : null,
        [source, crown, foliagePreview, seed, full, detail],
    );
    useEffect(() => () => geometry?.dispose(), [geometry]);
    return {
        geometry: geometry ?? source,
        clustered: geometry !== null && foliagePreview === 'clusters',
    };
}
