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
    const { configured, adaptive, overview } = useModelDetailScales();
    return resolveFoliagePreview({
        pine: crown === 'pine',
        preset,
        trees: settings.trees,
        configured,
        adaptive,
        overview,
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
    // The sparse shrub meshes are fallen leaves resting on the ground.
    const fallen = crown === 'shrub' && stage === 'sparse';
    const geometry = useMemo(
        () =>
            enabled && stage !== 'bare' && !fallen && (style || blossom)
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
            fallen,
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
