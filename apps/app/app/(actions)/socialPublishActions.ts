'use server';

import {
    createSocialPost,
    getSocialAccountByProviderKey,
    type SocialPostStatus,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../lib/auth/auth';
import { KnownPages } from '../../src/KnownPages';
import {
    processReadySocialPosts,
    submitSocialPost,
} from '../../src/social/socialPublishingQueue';

import {
    normalizePayload,
    type ProcessSocialQueueState,
    type PublishSocialPostState,
    type SubmissionIntent,
    type ValidatedPayload,
    validatePayload,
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

    const normalizedPayload = normalizePayload(formData);
    const payloadValidation = validatePayload(normalizedPayload);
    if (!payloadValidation.ok) {
        return payloadValidation.state;
    }

    const payload = payloadValidation.payload;
    const accountValidation = await validateManagedAccount(payload);
    if (accountValidation) return accountValidation;

    const duplicateState = reserveSubmissionToken(payload.submissionToken);
    if (duplicateState) return duplicateState;

    try {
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
            revalidatePath(KnownPages.SocialPublishing);
            return result;
        }

        revalidatePath(KnownPages.SocialPublishing);
        return {
            ok: true,
            message:
                payload.intent === 'schedule'
                    ? 'Objava je zakazana.'
                    : 'Objava je dodana u red.',
            socialPostId: created.id,
            status: created.status,
        };
    } catch {
        duplicateSubmissionKeys.delete(payload.submissionToken);
        return {
            ok: false,
            errorCode: 'internal_error',
            message: 'Objava nije spremljena zbog neočekivane greške.',
            status: 'failed',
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

function reserveSubmissionToken(
    submissionToken: string,
): PublishSocialPostState | null {
    const now = Date.now();
    cleanupSubmissionKeyCache(now);
    if (duplicateSubmissionKeys.has(submissionToken)) {
        return {
            ok: false,
            errorCode: 'duplicate_submission',
            message:
                'Objava je već poslana. Pričekajte prije ponovnog pokušaja.',
        };
    }
    duplicateSubmissionKeys.set(submissionToken, now + 5 * 60_000);
    return null;
}

function statusForIntent(intent: SubmissionIntent): SocialPostStatus {
    if (intent === 'queue') return 'queued';
    if (intent === 'schedule') return 'scheduled';
    return 'created';
}

async function validateManagedAccount(
    payload: ValidatedPayload,
): Promise<PublishSocialPostState | null> {
    const account = await getSocialAccountByProviderKey({
        provider: payload.provider,
        providerAccountKey: payload.providerAccountKey,
    });
    if (!account) return null;
    if (account.status !== 'active') {
        return {
            ok: false,
            errorCode: 'invalid_payload',
            message: 'Odabrani društveni račun nije aktivan.',
        };
    }

    const allowedDestinations = normalizeAccountDestinations(
        account.allowedDestinations,
    );
    if (
        allowedDestinations.length > 0 &&
        !allowedDestinations.includes(payload.destination)
    ) {
        return {
            ok: false,
            errorCode: 'invalid_payload',
            message: 'Odredište nije dopušteno za odabrani društveni račun.',
        };
    }

    return null;
}

function normalizeAccountDestinations(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter((entry) => typeof entry === 'string');
}
