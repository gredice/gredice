'use server';

import {
    createSocialAccount,
    getSocialAccount,
    type SelectSocialAccount,
    type SocialAccountStatus,
    type SocialProvider,
    updateSocialAccount,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../lib/auth/auth';
import { KnownPages } from '../../src/KnownPages';
import {
    checkSocialSetup,
    tikTokPublishingMethod,
} from '../../src/social/providers/config';
import { isSocialProvider } from '../../src/social/providers/definitions';
import { parseSetupDestinations } from '../../src/social/providers/setupDestinations';
import { checkBufferChannels } from '../../src/social/providers/tiktok/bufferTikTok';

type SocialAccountActionErrorCode =
    | 'unauthorized'
    | 'invalid_payload'
    | 'internal_error';

export type SocialAccountActionState =
    | {
          ok: true;
          message: string;
          accountId: number;
          provider: SocialProvider;
      }
    | {
          ok: false;
          errorCode?: SocialAccountActionErrorCode;
          message: string;
          provider?: SocialProvider;
      };

type NormalizedAccountPayload = {
    id: number | null;
    provider: string;
    providerAccountKey: string;
    label: string;
    handle: string;
    externalAccountId: string;
    defaultDestination: string;
    allowedDestinations: string;
    credentialReference: string;
    status: string;
};

type ValidatedAccountPayload = Omit<
    NormalizedAccountPayload,
    'provider' | 'status' | 'allowedDestinations'
> & {
    provider: SocialProvider;
    status: SocialAccountStatus;
    allowedDestinations: string[];
};

function normalizeAccountPayload(formData: FormData): NormalizedAccountPayload {
    return {
        id: normalizeId(formData.get('id')),
        provider: normalizeTrimmed(formData.get('provider')).toLowerCase(),
        providerAccountKey: normalizeTrimmed(
            formData.get('providerAccountKey'),
        ),
        label: normalizeTrimmed(formData.get('label')),
        handle: normalizeTrimmed(formData.get('handle')),
        externalAccountId: normalizeTrimmed(formData.get('externalAccountId')),
        defaultDestination: normalizeTrimmed(
            formData.get('defaultDestination'),
        ),
        allowedDestinations: normalizeTrimmed(
            formData.get('allowedDestinations'),
        ),
        credentialReference: normalizeTrimmed(
            formData.get('credentialReference'),
        ),
        status: normalizeTrimmed(formData.get('status')).toLowerCase(),
    };
}

function validateAccountPayload(
    payload: NormalizedAccountPayload,
    existing?: SelectSocialAccount | null,
):
    | { ok: true; payload: ValidatedAccountPayload }
    | ReturnType<typeof invalidPayload> {
    const {
        provider,
        providerAccountKey,
        label,
        status,
        defaultDestination,
        allowedDestinations,
    } = payload;

    if (!isSocialProvider(provider)) {
        return invalidPayload('Odaberi podržanu platformu.');
    }
    if (!isSocialAccountStatus(status)) {
        return invalidPayload('Neispravan status računa.');
    }
    if (!providerAccountKey) {
        return invalidPayload('Ključ računa je obavezan.');
    }
    if (!/^[a-z0-9:_-]+$/i.test(providerAccountKey)) {
        return invalidPayload(
            'Ključ računa smije sadržavati slova, brojeve, :, _ i -.',
        );
    }
    if (!label) {
        return invalidPayload('Naziv računa je obavezan.');
    }
    if (
        payload.id &&
        (!existing ||
            existing.provider !== provider ||
            existing.providerAccountKey !== providerAccountKey)
    ) {
        return invalidPayload('Račun ili ključ računa nije pronađen.');
    }

    // Keep an older account editable even if it uses an older destination format.
    const previous = Array.isArray(existing?.allowedDestinations)
        ? existing.allowedDestinations.filter(
              (entry) => typeof entry === 'string',
          )
        : [];
    const unchanged =
        existing &&
        (existing.defaultDestination ?? '') === defaultDestination &&
        previous.join('\n') === allowedDestinations;
    const { destination, allowed, issue } = unchanged
        ? { destination: defaultDestination, allowed: previous, issue: null }
        : parseSetupDestinations(
              provider,
              defaultDestination,
              allowedDestinations,
          );
    if (issue) return invalidPayload(issue);

    return {
        ok: true,
        payload: {
            ...payload,
            defaultDestination: destination,
            allowedDestinations: allowed,
            provider,
            status,
        },
    };
}

export const __testUtils = {
    normalizeAccountPayload,
    validateAccountPayload,
};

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

        revalidatePath(KnownPages.SocialPublishing);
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

function invalidPayload(message: string): {
    ok: false;
    state: Extract<SocialAccountActionState, { ok: false }>;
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

function normalizeId(value: FormDataEntryValue | null): number | null {
    const normalized = normalizeTrimmed(value);
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function isSocialAccountStatus(status: string): status is SocialAccountStatus {
    return (
        status === 'active' ||
        status === 'disabled' ||
        status === 'needs_reauth'
    );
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
    const method =
        provider === 'tiktok' ? tikTokPublishingMethod(options) : null;
    const buffer =
        method === 'buffer' &&
        !check.missing.length &&
        check.destinations === 'allowed'
            ? await checkBufferChannels(key, targets)
            : null;
    return { ...check, method, buffer };
}
