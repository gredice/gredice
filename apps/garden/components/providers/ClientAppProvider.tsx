'use client';

import { isKestenijadaPublicSamplePath } from '@gredice/js/kestenijada';
import { isPumpkinTrailPublicPath } from '@gredice/js/pumpkinTrail';
import { AuthProvider } from '@gredice/ui/auth';
import { NotificationsContainer } from '@gredice/ui/notifications';
import { NuqsAdapter } from '@gredice/ui/nuqs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { type PropsWithChildren, type ReactNode, useState } from 'react';
import { markReturningUser } from '../../lib/auth/returningUser';
import { TemporaryAccountLoginModal } from '../auth/TemporaryAccountLoginModal';
import { GardenAcquisition } from '../game/GardenAcquisition';
import { GardenThemeProvider } from './GardenThemeProvider';

// Account links can carry credentials or addresses. Keep analytics,
// session recording and feedback out of the entire login and recovery flow.
function isPrivateAccountPage(pathname: string) {
    return pathname === '/racun/brisanje' || pathname.startsWith('/prijava/');
}

export function GardenObservability({
    application,
    children,
}: PropsWithChildren<{ application: ReactNode }>) {
    return isPrivateAccountPage(usePathname()) ? application : children;
}

export type User = {
    id: string;
    isTemporary: boolean;
    userName: string;
};

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isUser(value: unknown): value is User {
    return (
        isObject(value) &&
        typeof value.id === 'string' &&
        typeof value.isTemporary === 'boolean' &&
        typeof value.userName === 'string'
    );
}

async function currentUserFactory() {
    const response = await fetch('/api/gredice/api/auth/current-claims', {
        cache: 'no-store',
    });
    if (response.status === 401) {
        const unauthorized: unknown = await response.json().catch(() => null);
        if (isObject(unauthorized) && unauthorized.returningUser === true) {
            markReturningUser();
        }
        return null;
    }

    if (!response.ok) {
        console.warn('Failed to fetch current user claims:', response.status);
        return undefined;
    }

    const user: unknown = await response.json().catch(() => null);
    if (!isUser(user)) {
        console.warn('Received invalid current user claims');
        return undefined;
    }
    if (!user.isTemporary) {
        markReturningUser();
    }
    return user;
}

/**
 * Next.js keeps the page a player leaves and shows it again on Back. Keep its
 * data as well: after the default five minutes the signed-in user is gone, and
 * the garden closes and loads from the start.
 */
const leftPageDataMs = 60 * 60_000;

export function ClientAppProvider({ children }: PropsWithChildren) {
    const [queryClient] = useState(
        () =>
            new QueryClient({
                defaultOptions: { queries: { gcTime: leftPageDataMs } },
            }),
    );
    const pathname = usePathname();
    const privateAccountPage = isPrivateAccountPage(pathname);
    const publicSample =
        isKestenijadaPublicSamplePath(pathname) ||
        isPumpkinTrailPublicPath(pathname);
    return (
        <GardenThemeProvider>
            <NuqsAdapter>
                {publicSample ? (
                    children
                ) : (
                    <QueryClientProvider client={queryClient}>
                        <AuthProvider currentUserFactory={currentUserFactory}>
                            {children}
                            {!privateAccountPage &&
                                process.env.NODE_ENV !== 'development' &&
                                (process.env.NEXT_PUBLIC_POSTHOG_KEY ||
                                    process.env
                                        .NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) && (
                                    <GardenAcquisition />
                                )}
                            {!privateAccountPage && (
                                <TemporaryAccountLoginModal />
                            )}
                            <NotificationsContainer />
                        </AuthProvider>
                    </QueryClientProvider>
                )}
            </NuqsAdapter>
        </GardenThemeProvider>
    );
}
