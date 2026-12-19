import type {
    SocialPostMediaUrl,
    SocialPostType,
    SocialProvider,
} from '@gredice/storage';
import type { InstagramProcessing } from '@gredice/storage/instagramProcessing';

export type {
    SocialPostMediaUrl,
    SocialPostType,
    SocialProvider,
} from '@gredice/storage';

export type SocialProviderName = SocialProvider;

export type SocialPostInput = {
    providerAccountKey: string;
    postType: SocialPostType;
    title: string;
    body?: string;
    url?: string;
    destination?: string;
    mediaUrls?: SocialPostMediaUrl[];
};

export type SocialPublishSuccess = {
    ok: true;
    providerPostId: string;
    permalink: string;
    metadata?: Record<string, unknown>;
};

export type SocialPublishErrorCode =
    | 'provider_disabled'
    | 'missing_credentials'
    | 'invalid_destination'
    | 'auth_failed'
    | 'rate_limited'
    | 'media_not_ready'
    | 'invalid_request'
    | 'provider_unavailable'
    | 'unknown_error';

export type SocialPublishError = {
    ok: false;
    code: SocialPublishErrorCode;
    message: string;
    retriable: boolean;
    details?: Record<string, unknown>;
};

// An Instagram container can confirm publication without returning the
// media ID. Never use the upload ID for a subsequent media lookup.
type PublishedInstagramContainer = {
    ok: true;
    providerPostId: null;
    permalink: '';
    metadata: Record<string, unknown> & {
        mediaContainerId: string;
        status: 'PUBLISHED';
    };
};

export type SocialPublishResult = SocialPublishSuccess | SocialPublishError;

export type SocialDeliveryResult =
    | SocialPublishResult
    | PublishedInstagramContainer
    | InstagramPending;

type InstagramPending = {
    ok: true;
    processing: InstagramProcessing;
    providerPostId?: never;
    permalink?: never;
    metadata?: never;
};

export type SocialProviderValidationInput = Pick<
    SocialPostInput,
    'providerAccountKey'
>;

export interface SocialProviderAdapter {
    readonly name: SocialProviderName;
    validateConfig(
        input?: SocialProviderValidationInput,
    ): SocialPublishError | null;
    publishPost(input: SocialPostInput): Promise<SocialDeliveryResult>;
}
