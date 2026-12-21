import { useEffect, useMemo } from 'react';
import type { BufferGeometry, Color } from 'three';
import {
    type FoliageFeature,
    foliageDetail,
    resolveFoliagePreview,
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
    return resolveFoliagePreview({
        pine: crown === 'pine',
        preset,
        trees: settings.trees,
        configured,
        adaptive,
    });
}

export function useFoliagePreview(
    source: BufferGeometry,
    crown: Crown,
    seed: string,
    stage: CanopyStage = 'full',
    {
        enabled = true,
        blossom,
        tint,
    }: {
        enabled?: boolean;
        blossom?: BufferGeometry;
        tint?: Color;
    } = {},
) {
    const { foliagePreview, detail } = useFoliagePreviewSettings(crown);
    const flowerTint = blossom ? tint : undefined;
    const style = detail ? foliagePreview : undefined;
    const geometry = useMemo(
        () =>
            enabled && stage !== 'bare' && (style || blossom)
                ? createFoliagePreview(
                      source,
                      crown,
                      style,
                      seed,
                      detail,
                      stage,
                      blossom,
                      flowerTint,
                  )
                : null,
        [
            source,
            crown,
            style,
            seed,
            stage,
            enabled,
            detail,
            blossom,
            flowerTint,
        ],
    );
    useEffect(() => () => geometry?.dispose(), [geometry]);
    return {
        geometry: geometry ?? source,
        clustered: geometry !== null && style === 'clusters',
    };
}
