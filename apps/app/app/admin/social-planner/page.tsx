import { createHash } from 'node:crypto';
import { timeZoneDayKey } from '@gredice/js/dates';
import { listSocialAccounts, listSocialPosts } from '@gredice/storage';
import { notFound } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { publishSocialPostAction } from '../../(actions)/socialPublishActions';
import { getPlannerData, plannerViewData } from '../knowledge/data';
import { scopePlanner } from '../projects/boardModel';
import { publishingAccount } from '../social-publishing/publishingModel';
import { SocialPlanner } from './SocialPlanner';
import { plannerPosts } from './socialPlannerModel';

async function loadPublishing() {
    const [accounts, posts] = await Promise.all([
        listSocialAccounts(),
        listSocialPosts(),
    ]);
    return {
        accounts: accounts.map(publishingAccount),
        posts: plannerPosts(posts),
        publishAction: publishSocialPostAction,
    };
}

export default async function SocialPlannerPage({
    searchParams,
}: {
    searchParams: Promise<{ section?: string | string[] }>;
}) {
    const { userId } = await auth(['admin']);
    const params = await searchParams;
    const [data, publishing] = await Promise.all([
        getPlannerData('social'),
        params.section === undefined ? loadPublishing() : undefined,
    ]);
    const scoped = scopePlanner(data, params.section);
    if (!scoped) notFound();
    const plannerViews =
        params.section !== undefined
            ? await plannerViewData(
                  { userId, admin: true },
                  scoped.sections[0],
                  'social',
              )
            : undefined;
    return (
        <SocialPlanner
            publishing={publishing}
            plannerViews={plannerViews}
            key={JSON.stringify(params.section)}
            {...scoped}
            scoped={params.section !== undefined}
            preferenceScope={createHash('sha256')
                .update(JSON.stringify([userId, params.section]))
                .digest('hex')}
            today={timeZoneDayKey(new Date(), 'Europe/Zagreb')}
        />
    );
}
