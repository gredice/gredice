import {
    claimInstagramProcessing,
    listDueInstagramPosts,
    listSocialAccounts,
} from '@gredice/storage';
import { revalidateSocialPublishing } from '../../../../lib/revalidation/socialPublishing';
import { getNumber } from '../../../../src/social/providers/http';
import { resumeInstagramPost } from '../../../../src/social/socialPublishingQueue';
import {
    accountIssue,
    destinationIssue,
} from '../../../(actions)/socialPublishBatch';

export async function POST(request: Request) {
    const secret = process.env.SOCIAL_PUBLISHING_QUEUE_SECRET?.trim();
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)
        return Response.json({ success: false }, { status: 401 });

    const due = await listDueInstagramPosts();
    const accounts = due.length ? await listSocialAccounts() : [];
    let processed = 0;
    let errors = 0;
    // The repository limits each batch to four. Claims are taken immediately
    // before each check, independently of the original request and browser.
    await Promise.all(
        due.map(async (candidate) => {
            try {
                const post = await claimInstagramProcessing(candidate);
                if (!post) return;
                const issue =
                    accountIssue(
                        accounts,
                        post,
                        getNumber(post.providerMetadata, 'accountId'),
                    ) ?? destinationIssue(post);
                const result = await resumeInstagramPost(post, issue);
                if (result) processed++;
            } catch (error) {
                errors++;
                console.warn('Instagram processing worker failed', {
                    postId: candidate.id,
                    errorName: error instanceof Error ? error.name : 'Unknown',
                });
            }
        }),
    );
    if (processed) revalidateSocialPublishing();
    return Response.json(
        { success: !errors, processed, errors },
        { status: errors ? 503 : 200 },
    );
}
