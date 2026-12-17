import type {
    SelectSocialPost,
    SocialProvider,
} from './schema/socialPostsSchema';

export const confirmationProviders: SocialProvider[] = [
    'facebook',
    'instagram',
    'threads',
    'tiktok',
    'google_business',
    'linkedin',
];

// Delays since submission or the last completed check. Reading the status
// from the admin UI never moves the deadline or resets the attempt count.
export const confirmationDelays = [1, 2, 5, 15, 45, 120, 360].map(
    (minutes) => minutes * 60_000,
);
export const confirmationWindow = 24 * 60 * 60_000;

export function socialConfirmation(post: SelectSocialPost, now = Date.now()) {
    if (
        post.status !== 'submitted' ||
        !post.submittedAt ||
        !post.providerSubmissionId ||
        post.providerPermalink !== null ||
        post.publishedAt ||
        post.canceledAt ||
        !confirmationProviders.includes(post.provider)
    )
        return null;
    const submitted = post.submittedAt.getTime();
    const expires = submitted + confirmationWindow;
    if (now >= expires) return null;
    const metadata = post.providerMetadata;
    // Recent submissions from before the checker was deployed are eligible too.
    if (
        !metadata ||
        typeof metadata !== 'object' ||
        !('confirmation' in metadata)
    )
        return { attempts: 0, nextAt: submitted + confirmationDelays[0] };
    const check = metadata.confirmation;
    if (
        !check ||
        typeof check !== 'object' ||
        !('attempts' in check) ||
        typeof check.attempts !== 'number' ||
        !Number.isInteger(check.attempts) ||
        check.attempts < 0 ||
        check.attempts > confirmationDelays.length ||
        !('nextAt' in check) ||
        typeof check.nextAt !== 'number' ||
        !Number.isSafeInteger(check.nextAt) ||
        check.nextAt >= expires ||
        (check.attempts === confirmationDelays.length && now >= check.nextAt)
    )
        return null;
    return { attempts: check.attempts, nextAt: check.nextAt };
}

export type SocialConfirmationResult =
    | { status: 'pending' }
    | { status: 'manual' }
    | { status: 'published'; permalink?: string; publishedAt?: Date }
    | { status: 'failed'; retryable: boolean; message: string };
