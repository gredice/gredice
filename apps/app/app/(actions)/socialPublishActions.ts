'use server';

import { createHash } from 'node:crypto';
import {
    changeSocialPostSchedule,
    createSocialPost,
    listSocialAccounts,
    redisCacheKeyForEnvironment,
    redisFailFastClient,
    type SocialPostStatus,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../lib/auth/auth';
import { KnownPages } from '../../src/KnownPages';
import {
    processReadySocialPosts,
    submitSocialPost,
} from '../../src/social/socialPublishingQueue';

import { publishSocialBatch } from './socialPublishBatch';
import type {
    ProcessSocialQueueState,
    PublishSocialPostState,
    SocialPublishOutcome,
    SubmissionIntent,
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

    const result = await publishSocialBatch(formData, {
        listAccounts: listSocialAccounts,
        reserve: reserveSubmissionToken,
        save: saveSocialPost,
    });
    if (result.results || result.socialPostId || result.uncertain)
        revalidatePath(KnownPages.SocialPublishing);
    return result;
}

async function saveSocialPost(
    payload: ValidatedPayload,
): Promise<SocialPublishOutcome> {
    const created = await createSocialPost({
        provider: payload.provider,
        providerAccountKey: payload.providerAccountKey,
        destination: payload.destination,
        status: statusForIntent(payload.intent),
        postType: payload.postType,
        title: payload.title || null,
        body: payload.body || null,
        url: payload.url || null,
        mediaUrls: payload.mediaUrls,
        scheduledAt: payload.scheduledAtDate,
        providerMetadata: {
            requestedBy: 'admin-action',
            submissionIntent: payload.intent,
        },
    });

    if (payload.intent === 'publish') {
        const result = await submitSocialPost(created);
        return (
            result ?? {
                ok: false,
                errorCode: 'internal_error',
                uncertain: true,
                socialPostId: created.id,
                message:
                    'Status objave se promijenio. Prije ponovnog slanja provjeri odredišni kanal.',
            }
        );
    }

    return {
        ok: true,
        message:
            payload.intent === 'schedule'
                ? 'Objava je zakazana.'
                : 'Objava je dodana u red.',
        socialPostId: created.id,
        status: created.status,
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
        revalidatePath(KnownPages.SocialPublishing);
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
            processed: 0,
            failed: 0,
        };
    }

    const result = await processReadySocialPosts({
        limit: SOCIAL_QUEUE_BATCH_LIMIT,
    });

    revalidatePath(KnownPages.SocialPublishing);
    return {
        ok: result.failed === 0,
        errorCode: result.failed ? 'provider_error' : undefined,
        message:
            result.processed === 0
                ? 'Nema objava spremnih za slanje.'
                : `Obrađeno objava: ${result.processed}. Neuspjelo: ${result.failed}.`,
        processed: result.processed,
        failed: result.failed,
    };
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

function statusForIntent(intent: SubmissionIntent): SocialPostStatus {
    if (intent === 'queue') return 'queued';
    if (intent === 'schedule') return 'scheduled';
    return 'created';
}
