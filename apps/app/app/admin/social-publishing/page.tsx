import { auth } from '../../../lib/auth/auth';
import {
    changeSocialPostScheduleAction,
    processSocialPublishingQueueAction,
    publishSocialPostAction,
} from '../../(actions)/socialPublishActions';
import { getKnowledgeDetail } from '../knowledge/data';
import { planHandoff } from '../social-planner/socialPlannerModel';
import { loadSocialPublishing } from './loadSocialPublishing';
import { type PublishingQuery, publishingFeed } from './publishingModel';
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
    const params = await searchParams;
    const [{ accounts, posts }, handoff] = await Promise.all([
        loadSocialPublishing(),
        loadHandoff(params),
    ]);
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
            accounts={accounts}
            feed={publishingFeed(accounts, posts, params)}
            handoff={handoff}
            invalidPlan={params.plan !== undefined && !handoff}
            publishAction={publishSocialPostAction}
            changeSchedule={changeSocialPostScheduleAction}
            processQueueAction={processSocialPublishingQueueAction}
        />
    );
}
