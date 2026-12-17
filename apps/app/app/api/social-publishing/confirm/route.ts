import {
    claimSocialConfirmation,
    finishSocialConfirmation,
    listDueSocialConfirmations,
    listSocialAccounts,
} from '@gredice/storage';
import { socialConfirmation } from '@gredice/storage/socialConfirmation';
import { runTasksWithConcurrency } from '../../../../components/shared/media/runTasksWithConcurrency';
import { revalidateSocialPublishing } from '../../../../lib/revalidation/socialPublishing';
import { checkSocialPublication } from '../../../../src/social/providers/confirmation';
import { getNumber } from '../../../../src/social/providers/http';
import { accountIssue } from '../../../(actions)/socialPublishBatch';

export async function POST(request: Request) {
    const secret = (
        process.env.SOCIAL_PUBLISHING_QUEUE_SECRET ?? process.env.CRON_SECRET
    )?.trim();
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)
        return Response.json({ success: false }, { status: 401 });

    const due = await listDueSocialConfirmations();
    const counts = {
        published: 0,
        failed: 0,
        pending: 0,
        manual: 0,
        errors: 0,
    };
    const accounts = due.length ? await listSocialAccounts() : [];
    await runTasksWithConcurrency(due, 4, async (candidate) => {
        try {
            const claim = await claimSocialConfirmation(candidate);
            if (!claim) return;
            const { post } = claim;
            const issue = accountIssue(
                accounts,
                post,
                getNumber(post.providerMetadata, 'accountId'),
            );
            const result = issue
                ? { status: 'manual' as const }
                : await checkSocialPublication(post);
            const updated = await finishSocialConfirmation(claim, result);
            if (!updated) return;
            if (updated.status === 'submitted') {
                if (socialConfirmation(updated)) counts.pending++;
                else counts.manual++;
            } else if (updated.status === 'published') counts.published++;
            else counts.failed++;
        } catch (error) {
            counts.errors++;
            console.warn('Social confirmation worker failed', {
                postId: candidate.id,
                errorName: error instanceof Error ? error.name : 'Unknown',
            });
        }
    });
    if (counts.published || counts.failed || counts.manual)
        revalidateSocialPublishing();
    return Response.json(
        { success: !counts.errors, ...counts },
        { status: counts.errors ? 503 : 200 },
    );
}
