import { useEffect, useMemo } from 'react';
import type { BufferGeometry } from 'three';
import { useGameFlags } from '../GameFlagsContext';
import { type Crown, createFoliagePreview } from '../scene/foliagePreview';
import { useModelDetailScale } from '../scene/modelLod/ModelLodProvider';

export function useFoliagePreviewSettings() {
    const { foliagePreview } = useGameFlags();
    const scale = useModelDetailScale();
    const detail = scale > 1 ? 1 : scale >= 1 ? 0.65 : 0;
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
