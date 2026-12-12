'use client';

import { mainContentId, SkipLink } from '@gredice/ui/SkipLink';
import { endUierReviewSession, UierReview } from '@gredice/ui/UierReview';
import { type PropsWithChildren, useEffect, useRef } from 'react';
import { OperationCompletionSyncBanner } from '../offline/OperationCompletionSyncBanner';
import { FarmAuthenticatedNavigation } from './FarmAuthenticatedNavigation';
import { FarmTopBar } from './FarmTopBar';

type FarmAuthenticatedShellProps = PropsWithChildren<{
    authenticated?: boolean;
    pathname: string;
}>;

export function FarmAuthenticatedShell({
    authenticated = true,
    children,
    pathname,
}: FarmAuthenticatedShellProps) {
    const wasAuthenticated = useRef(authenticated);
    useEffect(() => {
        if (wasAuthenticated.current && !authenticated) {
            endUierReviewSession('farm');
        }
        wasAuthenticated.current = authenticated;
    }, [authenticated]);

    return (
        <div
            className={`flex min-w-0 flex-1 flex-col ${authenticated ? 'min-[960px]:pl-[var(--farm-sidebar-width)]' : ''}`}
            data-farm-app-shell
        >
            {authenticated ? <SkipLink /> : null}
            {authenticated ? <UierReview project="farm" /> : null}
            <div
                className={`min-w-0 flex-1 [padding-top:var(--farm-safe-area-top,0px)] [padding-left:var(--farm-safe-area-left,0px)] [padding-right:var(--farm-safe-area-right,0px)] ${
                    authenticated
                        ? 'pb-[calc(var(--farm-mobile-navigation-height,3.5rem)+var(--farm-safe-area-bottom,0px)+1px)] min-[960px]:pb-[var(--farm-safe-area-bottom,0px)]'
                        : 'pb-[var(--farm-safe-area-bottom,0px)]'
                }`}
                data-farm-shell-content
            >
                {authenticated ? <FarmTopBar /> : null}
                <div
                    id={authenticated ? mainContentId : undefined}
                    tabIndex={authenticated ? -1 : undefined}
                >
                    {authenticated ? <OperationCompletionSyncBanner /> : null}
                    {children}
                </div>
            </div>
            {authenticated ? (
                <FarmAuthenticatedNavigation pathname={pathname} />
            ) : null}
        </div>
    );
}
