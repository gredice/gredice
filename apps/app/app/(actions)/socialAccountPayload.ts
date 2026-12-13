import 'server-only';

import type {
    SelectSocialAccount,
    SocialAccountStatus,
    SocialProvider,
} from '@gredice/storage';
import { isSocialProvider } from '../../src/social/providers/definitions';
import { parseSetupDestinations } from '../../src/social/providers/setupDestinations';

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
    route?: string;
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

export function normalizeAccountPayload(
    formData: FormData,
): NormalizedAccountPayload {
    return {
        route: normalizeTrimmed(formData.get('targetChoice')),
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

export function validateAccountPayload(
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
              payload.route,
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
