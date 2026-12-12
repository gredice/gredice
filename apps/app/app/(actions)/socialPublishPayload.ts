import 'server-only';

import type {
    SocialPostMediaUrl,
    SocialPostStatus,
    SocialPostType,
    SocialProvider,
} from '@gredice/storage';
import {
    getSocialProviderDefinition,
    isPostTypeSupportedByProvider,
    isSocialPostType,
    isSocialProvider,
    publishingMethod,
    supportsBuffer,
} from '../../src/social/providers';
import { bufferMedia } from '../../src/social/providers/buffer/bufferPublishing';

const TITLE_MAX_LENGTH = 300;
const BODY_MAX_LENGTH = 40000;
const SUBMISSION_TOKEN_MIN_LENGTH = 12;

type ActionErrorCode =
    | 'unauthorized'
    | 'invalid_payload'
    | 'duplicate_submission'
    | 'provider_error'
    | 'internal_error';

export type SubmissionIntent = 'publish' | 'queue' | 'schedule';

export type PublishSocialPostState = {
    ok: boolean;
    errorCode?: ActionErrorCode;
    message: string;
    socialPostId?: number;
    status?: SocialPostStatus;
    providerPermalink?: string | null;
};

export type ProcessSocialQueueState = {
    ok: boolean;
    errorCode?: ActionErrorCode;
    message: string;
    processed: number;
    failed: number;
};

type NormalizedPayload = {
    provider: string;
    providerAccountKey: string;
    destination: string;
    postType: string;
    title: string;
    body: string;
    url: string;
    mediaUrls: string[];
    scheduledAt: string;
    submissionToken: string;
    intent: string;
};

export type ValidatedPayload = Omit<
    NormalizedPayload,
    'provider' | 'postType' | 'mediaUrls' | 'intent'
> & {
    provider: SocialProvider;
    postType: SocialPostType;
    mediaUrls: SocialPostMediaUrl[];
    scheduledAtDate: Date | null;
    intent: SubmissionIntent;
};

export function normalizePayload(formData: FormData): NormalizedPayload {
    return {
        provider: normalizeTrimmed(formData.get('provider')).toLowerCase(),
        providerAccountKey: normalizeTrimmed(
            formData.get('providerAccountKey'),
        ),
        destination: normalizeTrimmed(formData.get('destination')).replace(
            /^r\//i,
            '',
        ),
        postType: normalizeTrimmed(formData.get('postType')).toLowerCase(),
        title: normalizeTrimmed(formData.get('title')),
        body: normalizeTrimmed(formData.get('body')),
        url: normalizeTrimmed(formData.get('url')),
        mediaUrls: parseMediaUrlLines(formData.get('mediaUrls')),
        scheduledAt: normalizeTrimmed(formData.get('scheduledAt')),
        submissionToken: normalizeTrimmed(formData.get('submissionToken')),
        intent: normalizeTrimmed(formData.get('intent')).toLowerCase(),
    };
}

export function validatePayload(
    payload: NormalizedPayload,
    now = new Date(),
):
    | { ok: true; payload: ValidatedPayload }
    | { ok: false; state: PublishSocialPostState } {
    const {
        provider,
        providerAccountKey,
        destination,
        postType,
        title,
        body,
        url,
        mediaUrls,
        scheduledAt,
        submissionToken,
        intent,
    } = payload;

    if (
        !isSocialProvider(provider) ||
        !isSocialPostType(postType) ||
        !isSubmissionIntent(intent)
    ) {
        return invalidPayload('Neispravan provider, tip objave ili akcija.');
    }

    const definition = getSocialProviderDefinition(provider);
    if (!definition) {
        return invalidPayload('Provider nije podržan.');
    }
    if (!isPostTypeSupportedByProvider(provider, postType)) {
        return invalidPayload('Odabrani provider ne podržava taj tip objave.');
    }
    if (!providerAccountKey) {
        return invalidPayload('Nedostaje ključ provider računa.');
    }
    if (!destination) {
        return invalidPayload('Odredište je obavezno.');
    }
    if (title.length > TITLE_MAX_LENGTH) {
        return invalidPayload('Naslov mora imati najviše 300 znakova.');
    }
    if (definition.requiresTitle && !title) {
        return invalidPayload('Naslov je obavezan za odabrani provider.');
    }
    if (body.length > BODY_MAX_LENGTH) {
        return invalidPayload('Sadržaj objave je predugačak.');
    }
    if (url && !isHttpUrl(url)) {
        return invalidPayload('Link mora biti valjani http ili https URL.');
    }
    if (postType === 'link' && !url) {
        return invalidPayload('Link objava mora imati URL.');
    }

    const requiresMedia =
        definition.requiresMedia ||
        postType === 'image' ||
        postType === 'video' ||
        postType === 'reel' ||
        postType === 'story' ||
        postType === 'carousel';
    if (requiresMedia && mediaUrls.length === 0) {
        return invalidPayload(
            'Za ovaj tip objave potreban je barem jedan medij.',
        );
    }

    const parsedMediaUrls: SocialPostMediaUrl[] = [];
    for (const mediaUrl of mediaUrls) {
        if (!isHttpUrl(mediaUrl)) {
            return invalidPayload(
                'Svaki medij mora biti valjani http ili https URL.',
            );
        }
        parsedMediaUrls.push({
            url: mediaUrl,
            type: inferMediaType(mediaUrl),
        });
    }
    const mediaValidationMessage = validateMediaForPostType(
        postType,
        parsedMediaUrls,
    );
    if (mediaValidationMessage) {
        return invalidPayload(mediaValidationMessage);
    }
    if (
        supportsBuffer(provider) &&
        publishingMethod(provider, { providerAccountKey }) === 'buffer'
    ) {
        const media = bufferMedia(provider, {
            url,
            postType,
            mediaUrls: parsedMediaUrls,
            title,
            body,
        });
        if (!media.ok) return invalidPayload(media.message);
    }

    if (!title && !body && !url && parsedMediaUrls.length === 0) {
        return invalidPayload('Potrebno je unijeti sadržaj, link ili medij.');
    }
    if (submissionToken.length < SUBMISSION_TOKEN_MIN_LENGTH) {
        return invalidPayload('Nedostaje valjan token prijave obrasca.');
    }

    const scheduledAtDate = parseScheduledAt(scheduledAt);
    if (intent === 'schedule') {
        if (!scheduledAtDate) {
            return invalidPayload('Zakazana objava mora imati valjani datum.');
        }
        if (scheduledAtDate.getTime() <= now.getTime()) {
            return invalidPayload('Zakazano vrijeme mora biti u budućnosti.');
        }
    }

    return {
        ok: true,
        payload: {
            ...payload,
            provider,
            postType,
            mediaUrls: parsedMediaUrls,
            scheduledAtDate,
            intent,
        },
    };
}

function invalidPayload(message: string): {
    ok: false;
    state: PublishSocialPostState;
} {
    return {
        ok: false,
        state: {
            ok: false,
            errorCode: 'invalid_payload',
            message,
        },
    };
}

function normalizeTrimmed(value: FormDataEntryValue | null): string {
    return typeof value === 'string' ? value.trim() : '';
}

function parseMediaUrlLines(value: FormDataEntryValue | null): string[] {
    return normalizeTrimmed(value)
        .split(/\r?\n/)
        .map((entry) => entry.trim())
        .filter(Boolean);
}

function isSubmissionIntent(intent: string): intent is SubmissionIntent {
    return intent === 'publish' || intent === 'queue' || intent === 'schedule';
}

function isHttpUrl(value: string): boolean {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

function parseScheduledAt(value: string): Date | null {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function inferMediaType(url: string): SocialPostMediaUrl['type'] {
    const pathname = new URL(url).pathname.toLowerCase();
    if (/\.(mp4|mov|m4v|webm)$/.test(pathname)) return 'video';
    return 'image';
}

function validateMediaForPostType(
    postType: SocialPostType,
    mediaUrls: SocialPostMediaUrl[],
): string | null {
    if (postType === 'image' && !mediaUrls.every(isImageMedia)) {
        return 'Slika objava smije sadržavati samo slike.';
    }
    if (postType === 'video' && !mediaUrls.every(isVideoMedia)) {
        return 'Video objava smije sadržavati samo video medije.';
    }
    if (postType === 'reel') {
        if (mediaUrls.length !== 1 || !mediaUrls.every(isVideoMedia)) {
            return 'Reel objava mora sadržavati točno jedan video.';
        }
    }
    if (postType === 'carousel' && mediaUrls.length < 2) {
        return 'Carousel objava mora sadržavati barem dva medija.';
    }

    return null;
}

function isImageMedia(mediaUrl: SocialPostMediaUrl) {
    return mediaUrl.type === 'image';
}

function isVideoMedia(mediaUrl: SocialPostMediaUrl) {
    return mediaUrl.type === 'video';
}
