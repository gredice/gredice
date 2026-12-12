import { listSocialAccounts, listSocialPosts } from '@gredice/storage';
import { auth } from '../../../lib/auth/auth';
import {
    changeSocialPostScheduleAction,
    processSocialPublishingQueueAction,
    publishSocialPostAction,
} from '../../(actions)/socialPublishActions';
import { getKnowledgeDetail } from '../knowledge/data';
import { planHandoff } from '../social-planner/socialPlannerModel';
import {
    type PublishingQuery,
    publishingAccount,
    publishingFeed,
} from './publishingModel';
import { SocialPublishingWorkspace } from './SocialPublishingWorkspace';

type HandoffQuery = {
    plan?: string | string[];
    channel?: string | string[];
    version?: string | string[];
};

async function loadHandoff({ plan, channel, version }: HandoffQuery) {
    if (
        typeof plan !== 'string' ||
        typeof channel !== 'string' ||
        typeof version !== 'string' ||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(plan)
    )
        return null;
    const detail = await getKnowledgeDetail(plan);
    if (!detail) return null;
    return planHandoff(detail.item, detail.section.canEdit, channel, version);
}

export default async function SocialPublishingPage({
    searchParams,
}: {
    searchParams: Promise<HandoffQuery & PublishingQuery>;
}) {
    await auth(['admin']);
    const [accounts, posts, params] = await Promise.all([
        listSocialAccounts(),
        listSocialPosts(),
        searchParams,
    ]);
    const handoff = await loadHandoff(params);

    const channels = accounts.map(publishingAccount);
    return (
        <SocialPublishingWorkspace
            key={
                handoff
                    ? JSON.stringify([
                          params.plan,
                          params.channel,
                          params.version,
                      ])
                    : 'empty'
            }
            accounts={channels}
            feed={publishingFeed(channels, posts, params)}
            handoff={handoff}
            invalidPlan={params.plan !== undefined && !handoff}
            publishAction={publishSocialPostAction}
            changeSchedule={changeSocialPostScheduleAction}
            processQueueAction={processSocialPublishingQueueAction}
        />
    );
}
