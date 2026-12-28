'use client';

import type { PlantCatalogPerformanceViewerProps } from '@gredice/game';
import dynamic from 'next/dynamic';

const PlantCatalogPerformanceViewer = dynamic(
    () =>
        import('@gredice/game').then(
            (module) => module.PlantCatalogPerformanceViewer,
        ),
    { ssr: false },
);

export function PlantCatalogPerformanceViewerDynamic({
    condition,
    plantStyle,
    showLabels = false,
}: Pick<
    PlantCatalogPerformanceViewerProps,
    'condition' | 'plantStyle' | 'showLabels'
>) {
    return (
        <PlantCatalogPerformanceViewer
            className="h-full w-full"
            condition={condition}
            debugHud
            plantStyle={plantStyle}
            showLabels={showLabels}
        />
    );
}
