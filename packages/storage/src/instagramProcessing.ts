import type { SelectSocialPost } from './schema/socialPostsSchema';

export const instagramCheckDelay = 60_000;
export const instagramProcessingWindow = 5 * 60_000;

// Multiple IDs are the ordered children of a carousel. Once assembled, only
// the parent ID is needed. A container is never a publication receipt.
export type InstagramProcessing = {
    containerIds: string[];
    startedAt: number;
    phase: 'processing' | 'unavailable' | 'publishing';
};

export function instagramProcessing(
    post: SelectSocialPost,
): InstagramProcessing | null {
    const metadata = post.providerMetadata;
    if (
        post.provider !== 'instagram' ||
        post.status !== 'submitting' ||
        post.providerSubmissionId !== null ||
        post.providerPermalink !== null ||
        post.submittedAt ||
        post.publishedAt ||
        post.canceledAt ||
        !metadata ||
        typeof metadata !== 'object' ||
        'via' in metadata ||
        !('instagramProcessing' in metadata)
    )
        return null;
    const state = metadata.instagramProcessing;
    if (
        !state ||
        typeof state !== 'object' ||
        !('containerIds' in state) ||
        !Array.isArray(state.containerIds) ||
        !('startedAt' in state) ||
        typeof state.startedAt !== 'number' ||
        !('phase' in state)
    )
        return null;
    const { containerIds, startedAt, phase } = state;
    if (
        !Number.isSafeInteger(startedAt) ||
        startedAt <= 0 ||
        startedAt > post.updatedAt.getTime() ||
        (phase !== 'processing' &&
            phase !== 'unavailable' &&
            phase !== 'publishing') ||
        !containerIds.length ||
        containerIds.length > 10 ||
        (containerIds.length > 1 &&
            (post.postType !== 'carousel' ||
                !Array.isArray(post.mediaUrls) ||
                post.mediaUrls.length !== containerIds.length)) ||
        !containerIds.every(
            (id) => typeof id === 'string' && /^\d{1,32}$/.test(id),
        ) ||
        new Set(containerIds).size !== containerIds.length
    )
        return null;
    return { containerIds, startedAt, phase };
}
