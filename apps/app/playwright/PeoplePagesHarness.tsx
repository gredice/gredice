import { type ReactNode, useEffect, useState } from 'react';
import { AccountSunflowersCard } from '../app/admin/accounts/[accountId]/AccountSunflowersCard';
import AchievementsPage from '../app/admin/achievements/page';
import CommunityEditDetailPage from '../app/admin/community-edits/[requestId]/page';

const searchParams = Promise.resolve({ status: 'all' });

const parts = {
    achievements: () => AchievementsPage({ searchParams }),
    communityEdit: () =>
        CommunityEditDetailPage({
            params: Promise.resolve({ requestId: '7' }),
            searchParams,
        }),
    sunflowers: () => AccountSunflowersCard({ accountId: 'racun-1' }),
};

/** Real server pages on made-up data, see `peoplePagesMock.ts`. */
export function PeoplePagesHarness({ part }: { part: keyof typeof parts }) {
    const [content, setContent] = useState<ReactNode>(null);

    useEffect(() => {
        void parts[part]().then(setContent);
    }, [part]);

    return content;
}
