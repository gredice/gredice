'use server';

import { createHash } from 'node:crypto';
import {
    changeSocialPostSchedule,
    createSocialPost,
    getSocialPostById,
    listReadySocialPosts,
    listSocialAccounts,
    redisCacheKeyForEnvironment,
    redisFailFastClient,
    requeueFailedSocialPost,
    type SelectSocialPost,
    withDueWorkCommitSignals,
} from '@gredice/storage';
import { after } from 'next/server';
import { runTasksWithConcurrency } from '../../components/shared/media/runTasksWithConcurrency';
import { auth } from '../../lib/auth/auth';
import { revalidateSocialPublishing } from '../../lib/revalidation/socialPublishing';
import {
    confirmedSocialFailure,
    socialPostProgress,
} from '../../src/social/socialPublishingProgress';
import { submitSocialPost } from '../../src/social/socialPublishingQueue';

import {
    accountIssue,
    destinationIssue,
    publishSocialBatch,
} from './socialPublishBatch';
import type {
    ProcessSocialQueueState,
    PublishSocialPostState,
    SocialPublishOutcome,
    ValidatedPayload,
} from './socialPublishPayload';

export type {
    ProcessSocialQueueState,
    PublishSocialPostState,
} from './socialPublishPayload';

const SOCIAL_QUEUE_BATCH_LIMIT = 20;
const duplicateSubmissionKeys = new Map<string, number>();

function cleanupSubmissionKeyCache(now: number): void {
    for (const [key, expiresAt] of duplicateSubmissionKeys) {
        if (expiresAt <= now) {
            duplicateSubmissionKeys.delete(key);
        }
    }
}

export async function publishSocialPostAction(
    _prevState: PublishSocialPostState | null,
    formData: FormData,
): Promise<PublishSocialPostState> {
    try {
        await auth(['admin']);
    } catch {
        return {
            ok: false,
            errorCode: 'unauthorized',
            message: 'Niste ovlašteni za objavu društvenih objava.',
        };
    }

    const immediate: SelectSocialPost[] = [];
    // Publish one due-work hint for the batch, including any partial save.
    const result = await withDueWorkCommitSignals(() =>
        publishSocialBatch(formData, {
            listAccounts: listSocialAccounts,
            reserve: reserveSubmissionToken,
            save: (payload, accountId) =>
                saveSocialPost(payload, accountId, immediate),
        }),
    );
    if (result.results || result.socialPostId || result.uncertain)
        revalidateSocialPublishing();
    if (immediate.length)
        return { ...result, progress: startDelivery(immediate) };
    return result;
}

// The durable queue is the fallback if the response ends before this task
// runs. The cron worker and this fast path compete for the same atomic claim.
function startDelivery(posts: SelectSocialPost[]) {
    after(async () => {
        await runTasksWithConcurrency(posts, 3, async (post) => {
            try {
                await submitSocialPost(post);
            } catch (error) {
                console.error('Social post delivery could not be recorded', {
                    postId: post.id,
                    errorType:
                        error instanceof Error ? error.name : typeof error,
                });
            }
        });
        revalidateSocialPublishing();
    });
    return posts.map(socialPostProgress);
}

async function saveSocialPost(
    payload: ValidatedPayload,
    accountId: number | undefined,
    immediate: SelectSocialPost[],
): Promise<SocialPublishOutcome> {
    const created = await createSocialPost({
        provider: payload.provider,
        providerAccountKey: payload.providerAccountKey,
        destination: payload.destination,
        status: payload.intent === 'schedule' ? 'scheduled' : 'queued',
        postType: payload.postType,
        title: payload.title || null,
        body: payload.body || null,
        url: payload.url || null,
        mediaUrls: payload.mediaUrls,
        scheduledAt: payload.scheduledAtDate,
        providerMetadata: {
            requestedBy: 'admin-action',
            submissionIntent: payload.intent,
            accountId,
        },
    });

    if (payload.intent === 'publish') immediate.push(created);
    return {
        ok: true,
        message:
            payload.intent === 'schedule'
                ? 'Objava je zakazana.'
                : payload.intent === 'publish'
                  ? 'Objava je prihvaćena za slanje.'
                  : 'Objava je dodana u red.',
        socialPostId: created.id,
        status: created.status,
    };
}

export async function retrySocialPostAction(input: {
    id: number;
    version: number;
}): Promise<PublishSocialPostState> {
    try {
        await auth(['admin']);
    } catch {
        return { ok: false, message: 'Nemaš ovlasti za ponovno slanje.' };
    }
    if (
        !Number.isSafeInteger(input?.id) ||
        input.id <= 0 ||
        input.id > 2147483647 ||
        !Number.isSafeInteger(input.version)
    )
        return { ok: false, message: 'Neispravna objava.' };

    const stale = {
        ok: false,
        message:
            'Ponovno slanje nije dostupno. Provjeri trenutačni status objave.',
    };
    const post = await getSocialPostById(input.id);
    if (
        !post ||
        !confirmedSocialFailure(post) ||
        !post.failureCode ||
        post.updatedAt.getTime() !== input.version
    )
        return stale;

    const metadata = post.providerMetadata;
    const accountId =
        metadata &&
        typeof metadata === 'object' &&
        'accountId' in metadata &&
        typeof metadata.accountId === 'number'
            ? metadata.accountId
            : undefined;
    const issue =
        accountIssue(await listSocialAccounts(), post, accountId) ??
        destinationIssue(post);
    if (issue) return { ok: false, message: issue };

    const queued = await requeueFailedSocialPost({
        id: post.id,
        updatedAt: post.updatedAt,
        failureCode: post.failureCode,
    });
    if (!queued) return stale;
    revalidateSocialPublishing();
    return {
        ok: true,
        message: 'Objava je prihvaćena za ponovno slanje.',
        progress: startDelivery([queued]),
    };
}

export async function changeSocialPostScheduleAction(input: {
    id: number;
    scheduledAt: string | null;
}): Promise<{ ok: boolean; message: string }> {
    try {
        await auth(['admin']);
    } catch {
        return { ok: false, message: 'Niste ovlašteni za izmjenu objave.' };
    }
    if (!Number.isSafeInteger(input?.id) || input.id <= 0)
        return { ok: false, message: 'Neispravna objava.' };

    let scheduledAt: Date | null = null;
    if (input.scheduledAt !== null) {
        const value = input.scheduledAt;
        if (
            typeof value !== 'string' ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(
                value,
            ) ||
            !(Date.parse(value) > Date.now()) ||
            !new Date(value.slice(0, 10))
                .toISOString()
                .startsWith(value.slice(0, 10))
        )
            return {
                ok: false,
                message: 'Odaberi valjano vrijeme u budućnosti.',
            };
        scheduledAt = new Date(value);
    }

    try {
        const updated = await changeSocialPostSchedule({
            id: input.id,
            scheduledAt,
        });
        revalidateSocialPublishing();
        if (!updated)
            return {
                ok: false,
                message:
                    'Objavu više nije moguće mijenjati. Provjeri njezin status.',
            };
        return {
            ok: true,
            message: scheduledAt
                ? 'Vrijeme objave je ažurirano.'
                : 'Objava je otkazana.',
        };
    } catch {
        return {
            ok: false,
            message:
                'Izmjena nije potvrđena. Osvježi stranicu i provjeri status objave.',
        };
    }
}

export async function processSocialPublishingQueueAction(
    _prevState: ProcessSocialQueueState | null,
    _formData: FormData,
): Promise<ProcessSocialQueueState> {
    try {
        await auth(['admin']);
    } catch {
        return {
            ok: false,
            errorCode: 'unauthorized',
            message: 'Niste ovlašteni za obradu reda društvenih objava.',
        };
    }

    const ready = await listReadySocialPosts({
        limit: SOCIAL_QUEUE_BATCH_LIMIT,
    });
    return ready.length
        ? {
              ok: true,
              message: `Obrada je pokrenuta za ${ready.length} objava.`,
              progress: startDelivery(ready),
          }
        : { ok: true, message: 'Nema objava spremnih za slanje.' };
}

async function reserveSubmissionToken(
    submissionToken: string,
): Promise<boolean> {
    const key = createHash('sha256').update(submissionToken).digest('hex');
    const redis = redisFailFastClient('gredice', { timeoutMs: 2000 });
    const ttlSeconds = 5 * 60;
    if (redis) {
        return (
            (await redis.set(
                redisCacheKeyForEnvironment(
                    `social-publishing:submission:${key}`,
                ),
                1,
                {
                    nx: true,
                    ex: ttlSeconds,
                },
            )) === 'OK'
        );
    }

    // Keep the process-local guard for installations without a Redis namespace.
    const now = Date.now();
    cleanupSubmissionKeyCache(now);
    if (duplicateSubmissionKeys.has(key)) return false;
    duplicateSubmissionKeys.set(key, now + ttlSeconds * 1000);
    return true;
}
