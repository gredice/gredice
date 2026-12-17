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
    isRecord,
    isSocialPostType,
    isSocialProvider,
    publishingMethod,
    socialProviderEnvVar,
    supportsBuffer,
} from '../../src/social/providers';
import { bufferMedia } from '../../src/social/providers/buffer/bufferPublishing';
import {
    destinationError,
    isMetaBufferDestination,
    normalizeDestination,
} from '../../src/social/providers/setupDestinations';
import type { SocialPostProgress } from '../../src/social/socialPublishingProgress';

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

export type SocialPublishTarget = {
    id: string;
    accountId?: number;
    provider: SocialProvider;
    providerAccountKey: string;
    destination: string;
    postType: SocialPostType;
    title?: string;
    body?: string;
    url?: string;
    mediaUrls?: string;
};

export type SocialPublishOutcome = {
    ok: boolean;
    errorCode?: ActionErrorCode;
    message: string;
    socialPostId?: number;
    status?: SocialPostStatus;
    providerPermalink?: string | null;
    uncertain?: boolean;
};

export type PublishSocialPostState = SocialPublishOutcome & {
    progress?: SocialPostProgress[];
    targetId?: string;
    results?: (SocialPublishOutcome & { id: string })[];
};

export type ProcessSocialQueueState = {
    ok: boolean;
    errorCode?: ActionErrorCode;
    message: string;
    progress?: SocialPostProgress[];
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

export function normalizePayload(
    formData: FormData,
    target?: SocialPublishTarget,
): NormalizedPayload {
    // Stories may reuse a shared asset, but never inherit feed copy or links.
    const text = (field: 'title' | 'body' | 'url') =>
        normalizeTrimmed(
            target?.[field] ??
                (target?.postType === 'story' ? null : formData.get(field)),
        );
    return {
        provider:
            target?.provider ??
            normalizeTrimmed(formData.get('provider')).toLowerCase(),
        providerAccountKey: normalizeTrimmed(
            target?.providerAccountKey ?? formData.get('providerAccountKey'),
        ),
        destination: target
            ? normalizeDestination(target.provider, target.destination)
            : normalizeTrimmed(formData.get('destination')).replace(
                  /^r\//i,
                  '',
              ),
        postType:
            target?.postType ??
            normalizeTrimmed(formData.get('postType')).toLowerCase(),
        title: text('title'),
        body: text('body'),
        url: text('url'),
        mediaUrls: parseMediaUrlLines(
            target?.mediaUrls ?? formData.get('mediaUrls'),
        ),
        scheduledAt: normalizeTrimmed(formData.get('scheduledAt')),
        submissionToken: normalizeTrimmed(formData.get('submissionToken')),
        intent: normalizeTrimmed(formData.get('intent')).toLowerCase(),
    };
}

function isTarget(value: unknown): value is SocialPublishTarget {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        Boolean(value.id.trim()) &&
        (value.accountId === undefined ||
            (typeof value.accountId === 'number' &&
                Number.isSafeInteger(value.accountId) &&
                value.accountId > 0)) &&
        typeof value.provider === 'string' &&
        isSocialProvider(value.provider) &&
        typeof value.providerAccountKey === 'string' &&
        typeof value.destination === 'string' &&
        typeof value.postType === 'string' &&
        isSocialPostType(value.postType) &&
        ['title', 'body', 'url', 'mediaUrls'].every(
            (key) => value[key] === undefined || typeof value[key] === 'string',
        )
    );
}

function targetIssue({
    provider,
    providerAccountKey,
    destination,
    postType,
    mediaUrls,
}: ValidatedPayload) {
    if (!/^[a-z0-9:_-]+$/i.test(providerAccountKey))
        return 'Neispravan ključ društvenog računa.';
    const issue = destinationError(provider, destination);
    if (issue) return issue;
    if (
        provider === 'instagram' &&
        postType === 'carousel' &&
        mediaUrls.length > 10
    )
        return 'Za Instagram vrtuljak odaberi do deset medija.';
    if (provider === 'google_business' && mediaUrls.some(isVideoMedia))
        return 'Google Business podržava samo fotografije.';
    if (
        mediaUrls.length &&
        (provider === 'reddit' ||
            (provider === 'facebook' &&
                (postType === 'text' || postType === 'link')))
    )
        return 'Za ovaj tip objave ukloni medije.';
    if (
        (provider === 'facebook' || provider === 'tiktok') &&
        postType === 'carousel' &&
        !mediaUrls.every(isImageMedia)
    )
        return 'Za ovu objavu odaberi samo fotografije.';
    if (
        mediaUrls.length > 1 &&
        postType !== 'carousel' &&
        provider !== 'x' &&
        !(
            (provider === 'facebook' || provider === 'tiktok') &&
            postType === 'image'
        )
    )
        return 'Za ovaj tip objave odaberi samo jedan medij.';
    return null;
}

type ValidatedTarget = {
    id: string;
    accountId?: number;
    payload: ValidatedPayload;
};

// Different credential keys can still point at the same Meta or Buffer channel.
export function publishingChannelKey({
    provider,
    providerAccountKey,
    destination,
}: ValidatedPayload) {
    const canonical =
        provider === 'x' || provider === 'tiktok' || provider === 'reddit'
            ? destination.replace(/^@/, '').toLowerCase()
            : destination;
    const profile =
        provider === 'instagram' ||
        provider === 'facebook' ||
        (provider === 'threads' && destination !== 'me') ||
        (provider === 'tiktok' &&
            publishingMethod(provider, { providerAccountKey }) === 'buffer')
            ? provider
            : socialProviderEnvVar(provider, 'ENABLED', providerAccountKey);
    return `${profile}:${canonical}`;
}

export function validateSubmission(
    formData: FormData,
    now = new Date(),
):
    | { ok: true; targets: ValidatedTarget[] }
    | { ok: false; state: PublishSocialPostState } {
    const raw = formData.get('targets');
    if (raw === null) {
        const result = validatePayload(normalizePayload(formData), now);
        if (!result.ok) return result;
        return { ok: true, targets: [{ id: '', payload: result.payload }] };
    }

    let rows: unknown;
    try {
        rows = typeof raw === 'string' ? JSON.parse(raw) : null;
    } catch {
        return invalidPayload('Neispravan popis kanala.');
    }
    if (
        !Array.isArray(rows) ||
        !rows.length ||
        rows.length > 20 ||
        formData.getAll('targets').length !== 1
    )
        return invalidPayload('Odaberi od 1 do 20 objava.');

    const targets: ValidatedTarget[] = [];
    const ids = new Set<string>();
    const destinations = new Set<string>();
    for (const row of rows) {
        if (!isTarget(row))
            return invalidPayload(
                'Neispravan kanal.',
                isRecord(row) && typeof row.id === 'string'
                    ? row.id
                    : undefined,
            );
        const result = validatePayload(normalizePayload(formData, row), now);
        if (!result.ok)
            return { ...result, state: { ...result.state, targetId: row.id } };
        const issue = targetIssue(result.payload);
        if (issue) return invalidPayload(issue, row.id);
        const format = result.payload.postType === 'story' ? 'story' : 'feed';
        const key = `${publishingChannelKey(result.payload)}:${format}`;
        if (ids.has(row.id.trim()) || destinations.has(key))
            return invalidPayload(
                'Za isto odredište odaberi najviše jednu objavu i jednu priču.',
                row.id,
            );
        ids.add(row.id.trim());
        destinations.add(key);
        targets.push({
            id: row.id,
            accountId: row.accountId,
            payload: result.payload,
        });
    }
    return { ok: true, targets };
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
    if (postType === 'story' && mediaUrls.length !== 1)
        return invalidPayload('Za priču odaberi točno jednu sliku ili video.');
    if (provider === 'facebook' || provider === 'instagram') {
        const method = publishingMethod(provider, { providerAccountKey });
        if (
            method === 'invalid' ||
            isMetaBufferDestination(destination) !== (method === 'buffer')
        )
            return invalidPayload('Provjeri odredište i način slanja objave.');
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

function invalidPayload(
    message: string,
    targetId?: string,
): {
    ok: false;
    state: PublishSocialPostState;
} {
    return {
        ok: false,
        state: {
            ok: false,
            errorCode: 'invalid_payload',
            message,
            targetId,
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
