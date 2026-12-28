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
    showLabels = false,
}: Pick<PlantCatalogPerformanceViewerProps, 'condition' | 'showLabels'>) {
    return (
        <PlantCatalogPerformanceViewer
            className="h-full w-full"
            condition={condition}
            debugHud
            showLabels={showLabels}
        />
    );
}
