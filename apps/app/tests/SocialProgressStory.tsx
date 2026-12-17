import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useState } from 'react';
import { SocialPublishingProvider } from '../app/admin/social-publishing/SocialPublishingProvider';
import { KnownPages } from '../src/KnownPages';
import { SocialPublishingStory } from './SocialPublishingStory';

export function SocialProgressStory({
    history = false,
}: {
    history?: boolean;
}) {
    const [client] = useState(() => new QueryClient());
    const [away, setAway] = useState(false);
    return (
        <QueryClientProvider client={client}>
            <AppRouterContext.Provider
                value={{
                    bfcacheId: 'publishing',
                    back() {},
                    forward() {},
                    replace() {},
                    push() {},
                    prefetch: async () => {},
                    refresh() {
                        document.documentElement.dataset.refreshed = 'yes';
                    },
                }}
            >
                <PathnameContext.Provider
                    value={away ? '/admin' : KnownPages.SocialPublishing}
                >
                    <SocialPublishingProvider
                        userId="admin"
                        retryAction={async (input) => {
                            const { dataset } = document.documentElement;
                            dataset.retry = JSON.stringify(input);
                            dataset.calls = String(
                                Number(dataset.calls ?? 0) + 1,
                            );
                            await new Promise((resolve) =>
                                setTimeout(resolve, 150),
                            );
                            return {
                                ok: true,
                                message: 'Prihvaćeno za ponovno slanje',
                                progress: [
                                    {
                                        id: input.id,
                                        provider: 'instagram',
                                        providerAccountKey: 'gredice',
                                        destination:
                                            'buffer:111111111111111111111111',
                                        postType: 'story',
                                        status: 'queued',
                                        nextCheckAt: null,
                                        uncertain: false,
                                        retryVersion: null,
                                        failureMessage: null,
                                        providerPermalink: null,
                                        scheduledAt: null,
                                    },
                                ],
                            };
                        }}
                    >
                        <button type="button" onClick={() => setAway(!away)}>
                            {away ? 'Natrag' : 'Početna'}
                        </button>
                        {!away && (
                            <SocialPublishingStory
                                mode={history ? 'failed' : 'buffer'}
                            />
                        )}
                    </SocialPublishingProvider>
                </PathnameContext.Provider>
            </AppRouterContext.Provider>
        </QueryClientProvider>
    );
}
