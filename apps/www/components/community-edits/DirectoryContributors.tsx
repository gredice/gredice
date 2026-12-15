'use client';

import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext } from 'react';
import type { CommunityEditButtonProps } from './CommunityEditButton.types';
import {
    type CommunityEntityContributorsView,
    emptyCommunityEntityContributors,
} from './communityContributors';

const DirectoryCredits = createContext(emptyCommunityEntityContributors);

export function useDirectoryContributors() {
    return useContext(DirectoryCredits);
}

/** One anonymous request per visit, shared by the page and every section. */
export function DirectoryContributors({
    entityTypeName,
    entityId,
    children,
}: Pick<CommunityEditButtonProps, 'entityTypeName' | 'entityId'> & {
    children: ReactNode;
}) {
    const { data, isFetchedAfterMount, isSuccess } = useQuery({
        queryKey: ['directory-contributors', entityTypeName, entityId],
        queryFn: async ({
            signal,
        }): Promise<CommunityEntityContributorsView> => {
            const response = await fetch(
                `/api/directory-contributors?type=${entityTypeName}&id=${entityId}`,
                { cache: 'no-store', credentials: 'omit', signal },
            );
            return response.ok
                ? response.json()
                : emptyCommunityEntityContributors;
        },
        gcTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
    });

    return (
        <DirectoryCredits
            value={
                isFetchedAfterMount && isSuccess
                    ? data
                    : emptyCommunityEntityContributors
            }
        >
            {children}
        </DirectoryCredits>
    );
}
