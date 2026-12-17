'use server';

import {
    createSocialAccount,
    getSocialAccount,
    type SelectSocialAccount,
    type SocialProvider,
    updateSocialAccount,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../lib/auth/auth';
import { revalidateSocialPublishing } from '../../lib/revalidation/socialPublishing';
import { KnownPages } from '../../src/KnownPages';
import { checkBufferChannels } from '../../src/social/providers/buffer/bufferPublishing';
import {
    checkSocialSetup,
    publishingMethod,
    supportsBuffer,
} from '../../src/social/providers/config';
import { isSocialProvider } from '../../src/social/providers/definitions';
import { checkMetaDestination } from '../../src/social/providers/meta/checkMetaDestination';
import { parseSetupDestinations } from '../../src/social/providers/setupDestinations';

import {
    normalizeAccountPayload,
    type SocialAccountActionState,
    validateAccountPayload,
} from './socialAccountPayload';

export type { SocialAccountActionState } from './socialAccountPayload';

export async function saveSocialAccountAction(
    _prevState: SocialAccountActionState | null,
    formData: FormData,
): Promise<SocialAccountActionState> {
    try {
        await auth(['admin']);
    } catch {
        return {
            ok: false,
            errorCode: 'unauthorized',
            message: 'Nemaš ovlasti za upravljanje računima.',
        };
    }

    const normalizedPayload = normalizeAccountPayload(formData);
    try {
        const existing = normalizedPayload.id
            ? await getSocialAccount(normalizedPayload.id)
            : null;
        const validation = validateAccountPayload(normalizedPayload, existing);
        if (!validation.ok) return validation.state;
        const payload = validation.payload;
        let savedAccount: SelectSocialAccount;

        if (payload.id) {
            const updated = await updateSocialAccount({
                id: payload.id,
                label: payload.label,
                handle: payload.handle || null,
                externalAccountId: payload.externalAccountId || null,
                status: payload.status,
                defaultDestination: payload.defaultDestination || null,
                allowedDestinations: payload.allowedDestinations,
                credentialReference: payload.credentialReference || null,
                providerMetadata: {
                    managedBy: 'admin-social-publishing',
                },
            });
            if (!updated) {
                return {
                    ok: false,
                    errorCode: 'invalid_payload',
                    message: 'Društveni račun nije pronađen.',
                };
            }
            savedAccount = updated;
        } else {
            savedAccount = await createSocialAccount({
                provider: payload.provider,
                providerAccountKey: payload.providerAccountKey,
                label: payload.label,
                handle: payload.handle || null,
                externalAccountId: payload.externalAccountId || null,
                status: payload.status,
                defaultDestination: payload.defaultDestination || null,
                allowedDestinations: payload.allowedDestinations,
                credentialReference: payload.credentialReference || null,
                providerMetadata: {
                    managedBy: 'admin-social-publishing',
                },
            });
        }

        revalidateSocialPublishing();
        revalidatePath(KnownPages.Settings);
        revalidatePath(KnownPages.SocialIntegrationInstall(payload.provider));
        revalidatePath(
            KnownPages.SocialIntegrationAccount(
                savedAccount.provider,
                savedAccount.id,
            ),
        );
        return {
            ok: true,
            accountId: savedAccount.id,
            provider: savedAccount.provider,
            message: payload.id
                ? 'Društveni račun je ažuriran.'
                : 'Društveni račun je dodan.',
        };
    } catch {
        return {
            ok: false,
            errorCode: 'internal_error',
            message:
                'Društveni račun nije spremljen. Provjeri je li ključ već zauzet.',
        };
    }
}

export async function checkSocialSetupAction(
    provider: SocialProvider,
    key: string,
    destination: string,
    allowed: string,
) {
    await auth(['admin']);
    if (
        !isSocialProvider(provider) ||
        typeof key !== 'string' ||
        !/^[a-z0-9:_-]+$/i.test(key) ||
        typeof destination !== 'string' ||
        typeof allowed !== 'string'
    )
        return null;
    const {
        destination: target,
        allowed: destinations,
        issue,
    } = parseSetupDestinations(provider, destination, allowed);
    if (issue) return null;
    const targets = destinations.length ? destinations : [target];
    const options = { providerAccountKey: key };
    const check = checkSocialSetup(provider, targets, options);
    const method = supportsBuffer(provider)
        ? publishingMethod(provider, options)
        : null;
    const buffer =
        supportsBuffer(provider) &&
        method === 'buffer' &&
        !check.missing.length &&
        check.destinations === 'allowed'
            ? await checkBufferChannels(provider, key, targets)
            : null;
    const meta =
        (provider === 'facebook' || provider === 'instagram') &&
        method === 'direct' &&
        !check.missing.length &&
        check.destinations !== 'blocked'
            ? await checkMetaDestination(
                  provider,
                  target || targets[0],
                  options,
              )
            : null;
    return { ...check, method, buffer, meta };
}
