import { type PropsWithChildren, Suspense, useContext } from 'react';
import { GardenInitialAssetErrorBoundary } from './GardenInitialAssetErrorBoundary';
import { GardenInitialAssetFallback } from './GardenInitialAssetFallback';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';

/** Track only assets actually requested by a mounted scene component. */
export function GardenInitialAssetBoundary({
    children,
    initialRevealOnly,
}: PropsWithChildren<{ initialRevealOnly?: boolean }>) {
    const reveal = useContext(GardenInitialRevealContext);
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
