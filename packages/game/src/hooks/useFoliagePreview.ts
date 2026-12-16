import { useEffect, useMemo } from 'react';
import type { BufferGeometry } from 'three';
import {
    type FoliageFeature,
    foliageDetail,
    pineDetail,
    useFoliageDetails,
} from '../FoliageDetails';
import { useGameFlags } from '../GameFlagsContext';
import type { CanopyStage } from '../scene/autumnCanopy';
import { type Crown, createFoliagePreview } from '../scene/foliagePreview';
import { useModelDetailScales } from '../scene/modelLod/ModelLodProvider';

export function usePlantDetail(feature: FoliageFeature) {
    const { settings } = useFoliageDetails();
    const detail = foliageDetail(useModelDetailScales().adaptive);
    return settings[feature] ? detail : 0;
}

export function useFoliagePreviewSettings(crown?: Crown) {
    const { foliagePreview: preset } = useGameFlags();
    const { settings } = useFoliageDetails();
    const { configured, adaptive } = useModelDetailScales();
    const detail =
        crown === 'pine' && settings.trees
            ? pineDetail(configured)
            : foliageDetail(adaptive);
    const preview = preset === 'clusters' ? undefined : preset;
    const foliagePreview: typeof preset = settings.trees ? 'clusters' : preview;
    return { foliagePreview, detail };
}

export function useFoliagePreview(
    source: BufferGeometry,
    crown: Crown,
    seed: string,
    stage: CanopyStage = 'full',
    enabled = true,
) {
    const { foliagePreview, detail } = useFoliagePreviewSettings(crown);
    const geometry = useMemo(
        () =>
            enabled && stage !== 'bare' && foliagePreview && detail
                ? createFoliagePreview(
                      source,
                      crown,
                      foliagePreview,
                      seed,
                      detail,
                      stage,
                  )
                : null,
        [source, crown, foliagePreview, seed, stage, enabled, detail],
    );
    useEffect(() => () => geometry?.dispose(), [geometry]);
    return {
        geometry: geometry ?? source,
        clustered: geometry !== null && foliagePreview === 'clusters',
    };
}
