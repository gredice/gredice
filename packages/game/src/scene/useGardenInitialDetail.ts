import { useContext, useLayoutEffect } from 'react';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';

/** Report non-suspending work needed for the displayed garden's first draw. */
export function useGardenInitialDetail(pending: boolean, failed = false) {
    const reveal = useContext(GardenInitialRevealContext);
    useLayoutEffect(() => {
        if (failed) reveal?.assetUnavailable();
        if (pending) return reveal?.addPending();
    }, [failed, pending, reveal]);
}
