import type { SelectSocialPost } from '@gredice/storage';
import { useEffect, useState } from 'react';
import { SocialPlannerWorkspace } from '../app/admin/social-planner/SocialPlannerWorkspace';
import { plannerPosts } from '../app/admin/social-planner/socialPlannerModel';
import {
    publishingCounts,
    publishingFeed,
} from '../app/admin/social-publishing/publishingModel';
import { SocialPublishingWorkspace } from '../app/admin/social-publishing/SocialPublishingWorkspace';
import { KnownPages } from '../src/KnownPages';
import { account, post } from './SocialPublishingStory';

const accounts = [
    account,
    { ...account, id: 2, provider: 'instagram' as const },
];
const posts: SelectSocialPost[] = [
    post,
    {
        ...post,
        id: 2,
        provider: 'instagram',
        postType: 'story',
        body: 'Zimska berba',
        scheduledAt: new Date('2026-12-15T10:00:00Z'),
    },
    {
        ...post,
        id: 3,
        status: 'published',
        body: 'Jutarnja berba',
        publishedAt: new Date('2026-12-11T08:30:00Z'),
        providerPermalink: 'https://example.com/berba',
    },
    {
        ...post,
        id: 4,
        provider: 'instagram',
        postType: 'story',
        status: 'failed',
        body: 'Zalijevanje',
        failureMessage: 'Greška',
    },
    { ...post, id: 5, status: 'canceled', body: 'Priprema tla' },
];

async function unexpectedAction(): Promise<never> {
    throw new Error('Unexpected mutation');
}

// The component server has no Next router. Follow actual links in browser
// history and project the fixture data for the requested page.
export function SocialWorkspaceStory() {
    const [url, setUrl] = useState(
        new URL(KnownPages.SocialPlanner, window.location.origin),
    );
    useEffect(() => {
        window.history.replaceState(null, '', KnownPages.SocialPlanner);
        function readLocation() {
            setUrl(new URL(window.location.href));
        }
        function navigate(event: MouseEvent) {
            const link =
                event.target instanceof Element && event.target.closest('a');
            if (!link || link.origin !== window.location.origin) return;
            event.preventDefault();
            window.history.pushState(null, '', link.href);
            readLocation();
        }
        document.addEventListener('click', navigate);
        window.addEventListener('popstate', readLocation);
        return () => {
            document.removeEventListener('click', navigate);
            window.removeEventListener('popstate', readLocation);
        };
    }, []);
    return (
        <main className="p-4">
            {url.pathname === KnownPages.SocialPlanner ? (
                <SocialPlannerWorkspace
                    today="2026-12-13"
                    items={[]}
                    sections={[]}
                    files={[]}
                    preferenceScope="test"
                    publishing={{
                        accounts,
                        posts: plannerPosts(posts),
                        counts: publishingCounts(posts),
                        publishAction: unexpectedAction,
                    }}
                    openComposer={unexpectedAction}
                    refresh={unexpectedAction}
                    saveKnowledge={unexpectedAction}
                    trashKnowledge={unexpectedAction}
                />
            ) : (
                <SocialPublishingWorkspace
                    accounts={accounts}
                    feed={publishingFeed(
                        accounts,
                        posts,
                        Object.fromEntries(url.searchParams),
                    )}
                    publishAction={unexpectedAction}
                    processQueueAction={unexpectedAction}
                    changeSchedule={unexpectedAction}
                />
            )}
        </main>
    );
}
