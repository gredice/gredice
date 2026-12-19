import 'server-only';

import {
    claimSocialPost,
    listReadySocialPosts,
    type SelectSocialPost,
    type SocialPostMediaUrl,
    type SocialPostStatus,
    updateSocialPostStatus,
} from '@gredice/storage';
import { instagramProcessing } from '@gredice/storage/instagramProcessing';
import {
    createSocialProviderAdapter,
    InstagramProviderAdapter,
    providerUnavailable,
    type SocialDeliveryResult,
} from './providers';
import { uncertainSocialResponse } from './socialPublishingProgress';

export type SubmitSocialPostResult = {
    ok: boolean;
    errorCode?: 'provider_error' | 'internal_error';
    message: string;
    socialPostId: number;
    status: SocialPostStatus;
    providerPermalink?: string | null;
    uncertain?: boolean;
};

export type ProcessReadySocialPostsResult = {
    processed: number;
    failed: number;
};

const uncertainMessage =
    'Slanje nije potvrđeno. Prije ponovnog slanja provjeri objavu na odredišnom kanalu.';

export async function processReadySocialPosts({
    limit,
}: {
    limit: number;
}): Promise<ProcessReadySocialPostsResult> {
    const readyPosts = await listReadySocialPosts({ limit });
    let processed = 0;
    let failed = 0;
    for (const post of readyPosts) {
        const result = await submitSocialPost(post);
        if (!result) continue;
        processed += 1;
        if (!result.ok) failed += 1;
    }

    return { processed, failed };
}

export async function submitSocialPost(
    candidate: SelectSocialPost,
): Promise<SubmitSocialPostResult | null> {
    const post = await claimSocialPost({
        id: candidate.id,
        source: candidate.status === 'created' ? 'immediate' : 'queue',
    });
    if (!post) return null;
    try {
        const adapter = createSocialProviderAdapter(post.provider);
        const configError = adapter.validateConfig({
            providerAccountKey: post.providerAccountKey,
        });
        const result =
            configError ?? (await adapter.publishPost(socialPostInput(post)));
        return await recordSocialResult(post, result);
    } catch (error) {
        // A final status update can commit even if its response was lost.
        await updateSocialPostStatus({
            ...postClaim(post),
            status: 'failed',
            failureCode: 'unexpected_publish_error',
            failureMessage: uncertainMessage,
            failureMetadata: sanitizeUnexpectedErrorDetails(error),
        });

        return {
            ok: false,
            errorCode: 'internal_error',
            uncertain: true,
            message: uncertainMessage,
            socialPostId: post.id,
            status: 'failed',
        };
    }
}

function postClaim(post: SelectSocialPost) {
    return {
        id: post.id,
        expectedStatus: post.status,
        expectedUpdatedAt: post.updatedAt,
    };
}

function socialPostInput(post: SelectSocialPost) {
    return {
        providerAccountKey: post.providerAccountKey,
        postType: post.postType,
        title: post.title ?? '',
        body: post.body ?? undefined,
        url: post.url ?? undefined,
        destination: post.destination,
        mediaUrls: normalizeStoredMediaUrls(post.mediaUrls),
    };
}

function accountMetadata(post: SelectSocialPost) {
    return post.providerMetadata &&
        typeof post.providerMetadata === 'object' &&
        'accountId' in post.providerMetadata
        ? { accountId: post.providerMetadata.accountId }
        : {};
}

export async function resumeInstagramPost(
    post: SelectSocialPost,
    issue: string | null,
) {
    const state = instagramProcessing(post);
    if (!state || (issue && state.phase === 'publishing')) {
        return recordSocialResult(
            post,
            providerUnavailable('Nije moguće potvrditi objavu na Instagramu.'),
        );
    }
    if (issue)
        return recordSocialResult(post, {
            ok: false,
            code: 'media_not_ready',
            retriable: true,
            message: `Objava nije poslana. ${issue}`,
        });

    const timeout = AbortSignal.timeout(30_000);
    const adapter = new InstagramProviderAdapter((url, init) =>
        fetch(url, {
            ...init,
            signal: init?.signal
                ? AbortSignal.any([timeout, init.signal])
                : timeout,
        }),
    );
    let current = post;
    const result = await adapter.resume(
        socialPostInput(post),
        state,
        async (containerId) => {
            const publishing = await updateSocialPostStatus({
                ...postClaim(post),
                status: 'submitting',
                providerMetadata: {
                    ...accountMetadata(post),
                    instagramProcessing: {
                        ...state,
                        containerIds: [containerId],
                        phase: 'publishing',
                    },
                },
            });
            if (!publishing) throw new Error('Instagram processing claim lost');
            current = publishing;
        },
    );
    return recordSocialResult(current, result);
}

async function recordSocialResult(
    post: SelectSocialPost,
    providerResult: SocialDeliveryResult,
): Promise<SubmitSocialPostResult | null> {
    const claim = postClaim(post);
    const account = accountMetadata(post);
    if ('processing' in providerResult) {
        const updated = await updateSocialPostStatus({
            ...claim,
            status: 'submitting',
            providerMetadata: {
                ...account,
                instagramProcessing: providerResult.processing,
            },
        });
        if (!updated) return null;
        return {
            ok: true,
            message: 'Obrada medija nastavlja se u pozadini.',
            socialPostId: post.id,
            status: 'submitting',
        };
    }
    if (!providerResult.ok) {
        const uncertain =
            providerResult.code === 'provider_unavailable' ||
            providerResult.code === 'unknown_error' ||
            uncertainSocialResponse(providerResult.details);
        const message = uncertain
            ? `${providerResult.message} ${uncertainMessage}`
            : providerResult.message;
        await updateSocialPostStatus({
            ...claim,
            providerMetadata: instagramProcessing(post) ? account : undefined,
            status: 'failed',
            failureCode: providerResult.code,
            failureMessage: message,
            failureMetadata: sanitizeProviderErrorDetails(
                providerResult.details,
            ),
        });

        return {
            ok: false,
            errorCode: 'provider_error',
            message,
            uncertain,
            socialPostId: post.id,
            status: 'failed',
        };
    }

    // Facebook video links can resolve before processing finishes.
    const videoPending =
        post.provider === 'facebook' &&
        providerResult.metadata?.submittedAs === 'video';
    const confirmed =
        (post.provider === 'instagram' &&
            providerResult.metadata?.status === 'PUBLISHED' &&
            providerResult.providerPostId === null) ||
        (providerResult.metadata?.via === 'buffer' &&
            providerResult.metadata.status === 'sent') ||
        (post.provider === 'google_business' &&
            providerResult.metadata?.state === 'LIVE');
    const finalStatus =
        confirmed || (!videoPending && providerResult.permalink)
            ? 'published'
            : 'submitted';
    const permalink =
        finalStatus === 'published' ? providerResult.permalink || null : null;
    await updateSocialPostStatus({
        ...claim,
        status: finalStatus,
        providerSubmissionId: providerResult.providerPostId,
        providerPermalink: permalink,
        providerMetadata: {
            ...account,
            ...providerResult.metadata,
        },
    });

    return {
        ok: true,
        message:
            finalStatus === 'published'
                ? 'Objava je objavljena.'
                : 'Objava je uspješno poslana.',
        socialPostId: post.id,
        status: finalStatus,
        providerPermalink: permalink,
    };
}

export function sanitizeProviderErrorDetails(
    details: Record<string, unknown> | undefined,
): Record<string, unknown> | null {
    if (!details) return null;
    const safeKeys = new Set([
        'status',
        'providerErrorId',
        'reason',
        'errorCode',
        'errorType',
    ]);
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(details)) {
        if (safeKeys.has(key) && value !== undefined) {
            sanitized[key] = value;
        }
    }
    return Object.keys(sanitized).length ? sanitized : null;
}

function sanitizeUnexpectedErrorDetails(
    error: unknown,
): Record<string, unknown> {
    return {
        errorType: error instanceof Error ? error.name : typeof error,
    };
}

function normalizeStoredMediaUrls(value: unknown): SocialPostMediaUrl[] {
    if (!Array.isArray(value)) return [];
    const mediaUrls: SocialPostMediaUrl[] = [];
    for (const item of value) {
        if (!isRecord(item)) continue;
        const url = item.url;
        const type = item.type;
        if (typeof url !== 'string' || !isHttpUrl(url)) continue;
        mediaUrls.push({
            url,
            type: type === 'video' || type === 'image' ? type : undefined,
        });
    }
    return mediaUrls;
}

function isHttpUrl(value: string): boolean {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
