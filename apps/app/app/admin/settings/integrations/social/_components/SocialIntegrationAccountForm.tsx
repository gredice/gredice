'use client';

import type {
    SelectSocialAccount,
    SocialAccountStatus,
    SocialProvider,
} from '@gredice/storage';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, useActionState, useEffect, useState } from 'react';
import { KnownPages } from '../../../../../../src/KnownPages';
import { getSocialProviderDefinition } from '../../../../../../src/social/providers/definitions';
import type { SocialProviderFormFieldHelp } from '../../../../../../src/social/providers/setupGuide';
import {
    type SocialAccountActionState,
    saveSocialAccountAction,
} from '../../../../../(actions)/socialAccountActions';
import { SocialPublishingSubmitButton } from '../../../../social-publishing/SocialPublishingSubmitButton';
import { SettingsCardBody } from '../../../_components/SettingsCardBody';
import { SettingsCardFooter } from '../../../_components/SettingsCardFooter';
import { SettingsFormMessage } from '../../../_components/SettingsFormMessage';

type SocialIntegrationAccountFormProps = {
    fieldHelp?: SocialProviderFormFieldHelp;
    provider: SocialProvider;
    account?: Pick<
        SelectSocialAccount,
        | 'id'
        | 'providerAccountKey'
        | 'label'
        | 'status'
        | 'handle'
        | 'externalAccountId'
        | 'defaultDestination'
        | 'allowedDestinations'
        | 'credentialReference'
    >;
};

const accountStatusItems = [
    { value: 'active', label: 'Aktivan' },
    { value: 'disabled', label: 'Onemogućen' },
    { value: 'needs_reauth', label: 'Treba prijavu' },
] satisfies { value: SocialAccountStatus; label: string }[];

function destinationsText(value: unknown) {
    if (!Array.isArray(value)) return '';

    return value.filter((entry) => typeof entry === 'string').join('\n');
}

function referenceSegment(value: string) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function credentialReferencePlaceholder(
    provider: SocialProvider,
    providerAccountKey: string | undefined,
) {
    const accountKey =
        referenceSegment(providerAccountKey || 'brand-main') || 'brand-main';

    return `social/${referenceSegment(provider)}/${accountKey}`;
}

export function SocialIntegrationAccountForm({
    provider,
    account,
    fieldHelp,
}: SocialIntegrationAccountFormProps) {
    const router = useRouter();
    const [state, formAction, isPending] = useActionState<
        SocialAccountActionState | null,
        FormData
    >(saveSocialAccountAction, null);
    const definition = getSocialProviderDefinition(provider);
    const [status, setStatus] = useState<SocialAccountStatus>(
        account?.status ?? 'active',
    );
    // React resets uncontrolled inputs even when a server action returns a validation error.
    const [values, setValues] = useState({
        providerAccountKey: account?.providerAccountKey ?? '',
        label: account?.label ?? '',
        handle: account?.handle ?? '',
        externalAccountId: account?.externalAccountId ?? '',
        defaultDestination: account?.defaultDestination ?? '',
        allowedDestinations: destinationsText(account?.allowedDestinations),
        credentialReference: account?.credentialReference ?? '',
    });

    function field(name: keyof typeof values) {
        return {
            name,
            value: values[name],
            readOnly: isPending,
            onChange(
                event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
            ) {
                const value = event.target.value;
                setValues((current) => ({ ...current, [name]: value }));
            },
        };
    }

    useEffect(() => {
        if (account || !state?.ok || !state.accountId) return;

        router.replace(
            KnownPages.SocialIntegrationAccount(
                state.provider,
                state.accountId,
            ),
        );
    }, [account, router, state]);

    return (
        <Card className="@container/account min-w-0 overflow-clip p-0 wrap-anywhere">
            <form action={formAction}>
                <input type="hidden" name="provider" value={provider} />
                {account && (
                    <input type="hidden" name="id" value={account.id} />
                )}
                <SettingsCardBody>
                    <h3 className="text-base font-semibold">Podaci o računu</h3>
                    <div className="grid grid-cols-1 gap-4 @lg/account:grid-cols-2">
                        <Input
                            label="Naziv računa *"
                            {...field('label')}
                            placeholder={`Gredice ${definition?.label ?? provider}`}
                            helperText={fieldHelp?.label}
                            required
                            fullWidth
                        />
                        <Input
                            label={account ? 'Ključ računa' : 'Ključ računa *'}
                            {...field('providerAccountKey')}
                            placeholder="brand-main"
                            readOnly={Boolean(account) || isPending}
                            helperText={
                                account
                                    ? 'Ključ se ne može promijeniti.'
                                    : fieldHelp?.providerAccountKey
                            }
                            required
                            fullWidth
                        />
                        <Input
                            label="Korisničko ime"
                            {...field('handle')}
                            placeholder="@gredice"
                            helperText={fieldHelp?.handle}
                            fullWidth
                        />
                        <div className="min-w-0 space-y-1">
                            <SelectItems<SocialAccountStatus>
                                name="status"
                                label="Status"
                                value={status}
                                onValueChange={setStatus}
                                items={accountStatusItems}
                                disabled={isPending}
                                required
                            />
                            <p className="text-xs text-muted-foreground">
                                {fieldHelp?.status}
                            </p>
                        </div>
                    </div>
                </SettingsCardBody>
                <SettingsCardBody className="border-t">
                    <div className="space-y-1">
                        <h3 className="text-base font-semibold">
                            Odredišta objava
                        </h3>
                        <p className="text-sm text-muted-foreground">
                            Unesi zadano odredište ili barem jedno dopušteno
                            odredište.
                        </p>
                    </div>
                    <Input
                        label="Zadano odredište"
                        {...field('defaultDestination')}
                        placeholder={definition?.destinationPlaceholder}
                        helperText={fieldHelp?.defaultDestination}
                        fullWidth
                    />
                    <div className="space-y-1">
                        <label
                            htmlFor="allowedDestinations"
                            className="block text-sm font-medium"
                        >
                            Dopuštena odredišta
                        </label>
                        <textarea
                            id="allowedDestinations"
                            {...field('allowedDestinations')}
                            rows={3}
                            placeholder={definition?.destinationPlaceholder}
                            aria-describedby="allowed-destinations-help"
                            className="block w-full rounded-md border border-input bg-field px-3 py-2 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <p
                            id="allowed-destinations-help"
                            className="text-xs text-muted-foreground"
                        >
                            {fieldHelp?.allowedDestinations}
                        </p>
                    </div>
                </SettingsCardBody>
                <SettingsCardBody className="border-t">
                    <h3 className="text-base font-semibold">
                        Pristup platformi
                    </h3>
                    <div className="grid grid-cols-1 gap-4 @lg/account:grid-cols-2">
                        <Input
                            label="Vanjski ID računa"
                            {...field('externalAccountId')}
                            helperText={fieldHelp?.externalAccountId}
                            fullWidth
                        />
                        <Input
                            label="Interna referenca"
                            {...field('credentialReference')}
                            placeholder={credentialReferencePlaceholder(
                                provider,
                                values.providerAccountKey,
                            )}
                            helperText="Unesi samo naziv zapisa vjerodajnice. Ovdje ne upisuj lozinke ni tokene."
                            autoComplete="off"
                            fullWidth
                        />
                    </div>
                </SettingsCardBody>
                <SettingsCardFooter>
                    <SettingsFormMessage
                        state={
                            state && {
                                success: state.ok,
                                message: state.message,
                            }
                        }
                    />
                    <SocialPublishingSubmitButton
                        pendingLabel="Spremanje…"
                        variant="solid"
                    >
                        {account ? 'Spremi promjene' : 'Dodaj račun'}
                    </SocialPublishingSubmitButton>
                </SettingsCardFooter>
            </form>
        </Card>
    );
}
