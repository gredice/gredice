import 'server-only';

import {
    claimSocialPost,
    listReadySocialPosts,
    type SelectSocialPost,
    type SocialPostMediaUrl,
    type SocialPostStatus,
    updateSocialPostStatus,
} from '@gredice/storage';
import { createSocialProviderAdapter } from './providers';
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
    const claim = {
        id: post.id,
        expectedStatus: post.status,
        expectedUpdatedAt: post.updatedAt,
    };
    try {
        const adapter = createSocialProviderAdapter(post.provider);
        const configError = adapter.validateConfig({
            providerAccountKey: post.providerAccountKey,
        });
        if (configError) {
            await updateSocialPostStatus({
                ...claim,
                status: 'failed',
                failureCode: configError.code,
                failureMessage: configError.message,
                failureMetadata: sanitizeProviderErrorDetails(
                    configError.details,
                ),
            });
            return {
                ok: false,
                errorCode: 'provider_error',
                message: configError.message,
                socialPostId: post.id,
                status: 'failed',
            };
        }

        const providerResult = await adapter.publishPost({
            providerAccountKey: post.providerAccountKey,
            postType: post.postType,
            title: post.title ?? '',
            body: post.body ?? undefined,
            url: post.url ?? undefined,
            destination: post.destination,
            mediaUrls: normalizeStoredMediaUrls(post.mediaUrls),
        });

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
            (providerResult.metadata?.via === 'buffer' &&
                providerResult.metadata.status === 'sent') ||
            (post.provider === 'google_business' &&
                providerResult.metadata?.state === 'LIVE');
        const finalStatus =
            confirmed || (!videoPending && providerResult.permalink)
                ? 'published'
                : 'submitted';
        const permalink =
            finalStatus === 'published'
                ? providerResult.permalink || null
                : null;
        await updateSocialPostStatus({
            ...claim,
            status: finalStatus,
            providerSubmissionId: providerResult.providerPostId,
            providerPermalink: permalink,
            providerMetadata: {
                ...(post.providerMetadata &&
                typeof post.providerMetadata === 'object' &&
                'accountId' in post.providerMetadata
                    ? { accountId: post.providerMetadata.accountId }
                    : {}),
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
    } catch (error) {
        // A final status update can commit even if its response was lost.
        await updateSocialPostStatus({
            ...claim,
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
