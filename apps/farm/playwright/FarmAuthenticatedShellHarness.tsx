'use client';

import { AuthProvider } from '@gredice/ui/auth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { FarmAuthenticatedShell } from '../components/navigation/FarmAuthenticatedShell';

async function noCurrentUser() {
    return null;
}

export function FarmAuthenticatedShellHarness({
    authenticated = true,
    children,
}: {
    authenticated?: boolean;
    children?: ReactNode;
}) {
    const [queryClient] = useState(
        () =>
            new QueryClient({
                defaultOptions: {
                    queries: { retry: false },
                },
            }),
    );

    return (
        <QueryClientProvider client={queryClient}>
            <AuthProvider currentUserFactory={noCurrentUser}>
                <FarmAuthenticatedShell
                    authenticated={authenticated}
                    pathname="/"
                >
                    {children ?? (
                        <main className="flex min-h-[60rem] flex-col justify-end p-2">
                            <button
                                className="min-h-11 w-full"
                                data-final-content-action
                                type="button"
                            >
                                Zadnja radnja sadržaja
                            </button>
                        </main>
                    )}
                </FarmAuthenticatedShell>
            </AuthProvider>
        </QueryClientProvider>
    );
}
