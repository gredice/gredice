import { useLayoutEffect } from 'react';
import type { GardenInitialReveal } from './gardenInitialReveal';

export function GardenInitialAssetFallback({
    reveal,
}: {
    reveal: GardenInitialReveal;
}) {
    useLayoutEffect(() => reveal.addPending(), [reveal]);
    return null;
}
