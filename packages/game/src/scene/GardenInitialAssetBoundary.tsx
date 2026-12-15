import { type PropsWithChildren, Suspense, useContext } from 'react';
import { GardenInitialAssetErrorBoundary } from './GardenInitialAssetErrorBoundary';
import { GardenInitialAssetFallback } from './GardenInitialAssetFallback';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import { EntityGridBlock } from './resources/EntityGridBlock';
import { EntityGridStreamContext } from './resources/EntityGridStreamContext';

/** Track only assets actually requested by a mounted scene component. */
export function GardenInitialAssetBoundary({
    blockName,
    children,
    initialRevealOnly,
}: PropsWithChildren<{ blockName?: string; initialRevealOnly?: boolean }>) {
    const reveal = useContext(GardenInitialRevealContext);
    const grid = useContext(EntityGridStreamContext);
    if (grid && blockName) {
        return (
            <EntityGridBlock stream={grid} name={blockName}>
                {children}
            </EntityGridBlock>
        );
    }
    if (!reveal) {
        return initialRevealOnly ? (
            children
        ) : (
            <Suspense fallback={null}>{children}</Suspense>
        );
    }

    return (
        <GardenInitialAssetErrorBoundary reveal={reveal}>
            <Suspense fallback={<GardenInitialAssetFallback reveal={reveal} />}>
                {children}
            </Suspense>
        </GardenInitialAssetErrorBoundary>
    );
}
