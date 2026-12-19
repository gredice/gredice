import type { SelectSocialPost } from '@gredice/storage';

import {
    instagramCheckDelay,
    instagramProcessing,
} from '@gredice/storage/instagramProcessing';
import { socialConfirmation } from '@gredice/storage/socialConfirmation';

import { facebookReelPermalink } from './facebookReelPermalink';

export const maxTrackedPosts = 60;

export function uncertainSocialResponse(details: unknown) {
    if (!details || typeof details !== 'object') return false;
    if ('uncertain' in details && details.uncertain) return true;
    if (!('status' in details) || typeof details.status !== 'number')
        return false;
    return (
        details.status === 408 ||
        details.status === 409 ||
        details.status >= 500
    );
}

// The old adapter emitted this exact message only before media_publish.
// It saved no container ID, so only an explicit retry can start a new upload.
function legacyInstagramTimeout(post: SelectSocialPost) {
    return (
        post.provider === 'instagram' &&
        post.failureCode === 'provider_unavailable' &&
        post.failureMessage ===
            'Instagram nije potvrdio završetak obrade medija. Slanje nije potvrđeno. Prije ponovnog slanja provjeri objavu na odredišnom kanalu.'
    );
}

// A failed HTTP exchange does not necessarily mean a failed publication.
// Treat unrecognised errors and any evidence of delivery as unsafe to replay.
export function confirmedSocialFailure(post: SelectSocialPost) {
    if (
        post.status !== 'failed' ||
        post.providerSubmissionId !== null ||
        post.providerPermalink !== null ||
        post.submittedAt ||
        post.publishedAt ||
        post.canceledAt
    )
        return false;
    const details = post.failureMetadata;
    if (uncertainSocialResponse(details)) return false;
    if (legacyInstagramTimeout(post)) return true;
    // Before HTTP status was retained these generic errors could also be
    // timeouts or conflicts. Never guess whether a historical request landed.
    if (
        !(
            details &&
            typeof details === 'object' &&
            'status' in details &&
            typeof details.status === 'number'
        ) &&
        (post.failureMessage?.startsWith('Buffer je odbio zahtjev.') ||
            post.failureMessage === 'Reddit rejected the post payload.')
    )
        return false;
    switch (post.failureCode) {
        case 'publication_failed':
            return (
                !!details &&
                typeof details === 'object' &&
                'rejectedSubmissionId' in details &&
                typeof details.rejectedSubmissionId === 'string' &&
                !!details.rejectedSubmissionId
            );
        case 'auth_failed':
        case 'invalid_destination':
        case 'missing_credentials':
        case 'provider_disabled':
        case 'rate_limited':
        case 'media_not_ready':
            return true;
        case 'invalid_request':
            // Buffer can return a post ID with an unrecognised status. Older
            // rows persisted this as invalid_request without the provider ID.
            return !post.failureMessage?.startsWith(
                'Buffer nije potvrdio automatsku objavu',
            );
        default:
            return false;
    }
}

function failureMessage(post: SelectSocialPost, confirmed: boolean) {
    if (post.status !== 'failed') return null;
    if (confirmed && legacyInstagramTimeout(post))
        return 'Instagram nije na vrijeme potvrdio završetak obrade medija. Objava nije poslana. Pokušaj ponovno.';
    if (!confirmed)
        return 'Slanje nije potvrđeno. Provjeri objavu na odredišnom kanalu prije novog slanja.';
    switch (post.failureCode) {
        case 'auth_failed':
            if (
                post.provider === 'facebook' &&
                post.failureMessage?.includes('pages_show_list')
            )
                return post.failureMessage;
            return 'Pristup je odbijen. Provjeri dozvole za objavljivanje na ovom računu.';
        case 'missing_credentials':
        case 'provider_disabled':
            return 'Kanal nije spreman za slanje. Provjeri postavke integracije.';
        case 'rate_limited':
            return 'Dosegnuto je ograničenje slanja. Pokušaj ponovno kasnije.';
        case 'media_not_ready':
            return (
                post.failureMessage ??
                'Medij još nije spreman. Pokušaj ponovno kasnije.'
            );
        case 'invalid_destination':
            return 'Provjeri odredište i vezu s računom u postavkama integracije.';
        default:
            return post.failureMessage &&
                !post.failureMessage.endsWith('rejected the post payload.')
                ? post.failureMessage
                : 'Kanal je odbio objavu. Provjeri sadržaj, medije i dozvole za objavljivanje.';
    }
}

// WhatsApp pushes delivery receipts. Only the open panel reads our stored
// status during the initial grace period. No provider check is enqueued.
export function nextProgressRead(post: SelectSocialPost) {
    const upload = instagramProcessing(post);
    if (upload && upload.phase !== 'publishing')
        return post.updatedAt.getTime() + instagramCheckDelay;
    if (
        post.provider === 'whatsapp' &&
        post.status === 'submitted' &&
        post.submittedAt &&
        post.providerMetadata &&
        typeof post.providerMetadata === 'object' &&
        'deliveryWebhook' in post.providerMetadata &&
        post.providerMetadata.deliveryWebhook === true &&
        Date.now() < post.submittedAt.getTime() + 24 * 60 * 60_000
    )
        return post.submittedAt.getTime() + 30_000;
    return socialConfirmation(post)?.nextAt ?? null;
}

function publishedPermalink(post: SelectSocialPost) {
    if (post.provider !== 'facebook' || post.postType !== 'reel')
        return post.providerPermalink;
    if (post.status !== 'published') return null;
    const metadata = post.providerMetadata;
    if (
        !metadata ||
        typeof metadata !== 'object' ||
        'via' in metadata ||
        !('submittedAs' in metadata) ||
        metadata.submittedAs !== 'reel'
    )
        return post.providerPermalink;
    return (
        facebookReelPermalink(
            post.providerPermalink,
            post.providerSubmissionId,
        ) ?? null
    );
}

// Only this projection is returned by progress reads. Never forward provider
// responses, failure metadata, credentials, or the contents of the post.
export function socialPostProgress(post: SelectSocialPost) {
    const upload = instagramProcessing(post);
    const retryable = confirmedSocialFailure(post);
    const confirmed = retryable || post.failureCode === 'publication_rejected';
    return {
        id: post.id,
        provider: post.provider,
        providerAccountKey: post.providerAccountKey,
        destination: post.destination,
        postType: post.postType,
        status: post.status,
        scheduledAt: post.scheduledAt?.getTime() ?? null,
        nextCheckAt: nextProgressRead(post),
        ...(upload && upload.phase !== 'publishing'
            ? { mediaProcessing: upload.phase }
            : {}),
        uncertain: post.status === 'failed' && !confirmed,
        retryVersion: retryable ? post.updatedAt.getTime() : null,
        failureMessage: failureMessage(post, confirmed),
        providerPermalink: publishedPermalink(post),
    };
}

export type SocialPostProgress = ReturnType<typeof socialPostProgress>;
