'use client';

import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';

const GeneralTabArrivalContext = createContext({
    /** Whether this visit showed the skeleton while the code loaded. */
    waited: false,
    markWaited: () => {},
});

/**
 * One visit to "Generalno": it remembers whether the skeleton showed, so
 * the content that takes its place fades in, and forgets it when the
 * section is left.
 */
export function GeneralTabArrival({ children }: { children: ReactNode }) {
    const [waited, setWaited] = useState(false);
    return (
        <GeneralTabArrivalContext.Provider
            value={{ markWaited: () => setWaited(true), waited }}
        >
            {children}
        </GeneralTabArrivalContext.Provider>
    );
}

/** Whether the content of this visit replaces the skeleton. */
export function useGeneralTabWaited() {
    return useContext(GeneralTabArrivalContext).waited;
}

/**
 * Stands in for "Generalno" while its code loads the first time: its
 * header and its cards.
 */
export function GeneralTabSkeleton() {
    const { markWaited } = useContext(GeneralTabArrivalContext);
    useEffect(() => {
        markWaited();
    }, [markWaited]);
    return (
        <Stack aria-busy spacing={6}>
            <Skeleton className="h-10 w-36 rounded-full" />
            <Stack spacing={3}>
                <Skeleton className="h-44 w-full rounded-[1.375rem]" />
                <Skeleton className="h-28 w-full rounded-[1.375rem]" />
                <Skeleton className="h-28 w-full rounded-[1.375rem]" />
            </Stack>
        </Stack>
    );
}
