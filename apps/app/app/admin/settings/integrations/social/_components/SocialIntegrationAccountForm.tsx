'use client';

import { slugify } from '@gredice/js/slug';
import type {
    SelectSocialAccount,
    SocialAccountStatus,
    SocialProvider,
} from '@gredice/storage';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { Down } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, useActionState, useEffect, useState } from 'react';
import { SubmitButton } from '../../../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../../../components/shared/UnsavedChangesGuard';
import { KnownPages } from '../../../../../../src/KnownPages';
import { getSocialProviderDefinition } from '../../../../../../src/social/providers/definitions';
import {
    isMetaBufferDestination,
    parseSetupDestinations,
} from '../../../../../../src/social/providers/setupDestinations';
import {
    type SocialAccountActionState,
    saveSocialAccountAction,
} from '../../../../../(actions)/socialAccountActions';
import { SettingsCardBody } from '../../../_components/SettingsCardBody';
import { SettingsCardFooter } from '../../../_components/SettingsCardFooter';
import { SettingsFormMessage } from '../../../_components/SettingsFormMessage';
import { SetupStepTitle } from '../../_components/SetupStepTitle';
import { SocialDestinationStep } from './SocialDestinationStep';
import { SocialProviderInstructions } from './SocialProviderInstructions';

type SocialIntegrationAccountFormProps = {
    existingAccounts?: React.ReactNode;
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

export function SocialIntegrationAccountForm({
    provider,
    account,
    existingAccounts,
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
    const [manualKey, setManualKey] = useState(account?.providerAccountKey);
    const [values, setValues] = useState({
        label: account?.label ?? '',
        handle: account?.handle ?? '',
        externalAccountId: account?.externalAccountId ?? '',
        defaultDestination:
            account?.defaultDestination ??
            (!account && provider === 'threads' ? 'me' : ''),
        allowedDestinations: destinationsText(account?.allowedDestinations),
        credentialReference: account?.credentialReference ?? '',
    });

    const [viaBuffer, setViaBuffer] = useState(
        () =>
            provider === 'tiktok' ||
            isMetaBufferDestination(
                values.defaultDestination ||
                    values.allowedDestinations.split('\n')[0],
            ),
    );
    const [alternate, setAlternate] = useState({
        defaultDestination: '',
        allowedDestinations: '',
    });
    function switchRoute(buffer: boolean) {
        setAlternate({
            defaultDestination: values.defaultDestination,
            allowedDestinations: values.allowedDestinations,
        });
        setValues((current) => ({ ...current, ...alternate }));
        setViaBuffer(buffer);
    }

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

    const accountKey = manualKey ?? slugify(values.label);
    const { destination, issue } = parseSetupDestinations(
        provider,
        values.defaultDestination,
        values.allowedDestinations,
        viaBuffer ? 'buffer' : 'direct',
    );
    const canCheck = !issue && /^[a-z0-9:_-]+$/i.test(accountKey);
    const isProfile = provider === 'x' || provider === 'tiktok';
    return (
        <form action={formAction} className="min-w-0 space-y-4 wrap-anywhere">
            <UnsavedChangesGuard failed={state?.ok === false} />
            <input type="hidden" name="provider" value={provider} />
            {account && <input type="hidden" name="id" value={account.id} />}
            <input
                type="hidden"
                name="defaultDestination"
                value={values.defaultDestination}
            />
            <div className="grid grid-cols-1 items-start gap-4 @4xl/setup:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]">
                <Card className="@container/account min-w-0 divide-y p-0">
                    <SocialDestinationStep
                        viaBuffer={viaBuffer}
                        switchRoute={switchRoute}
                        provider={provider}
                        isPending={isPending}
                        values={values}
                        onChange={(patch) =>
                            setValues((current) => ({ ...current, ...patch }))
                        }
                    />
                    <SettingsCardBody>
                        <SetupStepTitle step={2}>
                            Naziv i status u Gredicama
                        </SetupStepTitle>
                        <div className="grid grid-cols-1 gap-4 @lg/account:grid-cols-2">
                            <Input
                                label="Naziv računa"
                                {...field('label')}
                                placeholder={`Gredice ${definition?.label ?? provider}`}
                                helperText="Pod ovim nazivom biraš račun pri slanju."
                                required
                                fullWidth
                            />
                            <Input
                                label="Ključ računa"
                                name="providerAccountKey"
                                value={accountKey}
                                onChange={(event) =>
                                    setManualKey(event.target.value)
                                }
                                readOnly={Boolean(account) || isPending}
                                placeholder="brand-main"
                                helperText={
                                    account
                                        ? 'Ključ se ne može promijeniti.'
                                        : 'Prema ključu tražimo pristupne podatke na poslužitelju. Nakon spremanja ključ je trajan.'
                                }
                                required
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
                                    Samo aktivni računi mogu slati objave.
                                </p>
                            </div>
                            {(!isProfile || account) && (
                                <Input
                                    label={
                                        provider === 'reddit'
                                            ? 'Korisnik na Redditu'
                                            : provider === 'whatsapp'
                                              ? 'Naziv pošiljatelja'
                                              : provider === 'google_business'
                                                ? 'Naziv poslovnice'
                                                : 'Javni naziv profila'
                                    }
                                    {...field('handle')}
                                    placeholder={
                                        provider === 'reddit'
                                            ? 'u/gredice'
                                            : provider === 'google_business'
                                              ? 'Gredice Zagreb'
                                              : provider === 'whatsapp'
                                                ? 'Gredice'
                                                : '@gredice'
                                    }
                                    helperText="Neobavezno, samo za lakše prepoznavanje."
                                    fullWidth
                                />
                            )}
                            {isProfile && !account && (
                                <input
                                    type="hidden"
                                    name="handle"
                                    value={destination}
                                />
                            )}
                        </div>
                        <details className="group text-sm">
                            <summary className="flex cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
                                <Down
                                    aria-hidden
                                    className="size-4 text-muted-foreground group-open:rotate-180"
                                />
                                Dodatne oznake računa
                            </summary>
                            <div className="mt-3 grid grid-cols-1 gap-4 @lg/account:grid-cols-2">
                                <Input
                                    label="Vanjski ID računa"
                                    {...field('externalAccountId')}
                                    helperText="Neobavezna oznaka za evidenciju. Ne mijenja odredište."
                                    fullWidth
                                />
                                <Input
                                    label="Interna referenca"
                                    {...field('credentialReference')}
                                    helperText="Naziv zapisa za evidenciju. Ovdje ne upisuj lozinke ni tokene."
                                    autoComplete="off"
                                    fullWidth
                                />
                            </div>
                        </details>
                    </SettingsCardBody>
                </Card>
                <div className="min-w-0 space-y-4">
                    <SocialProviderInstructions
                        viaBuffer={viaBuffer}
                        provider={provider}
                        accountKey={accountKey}
                        destination={values.defaultDestination}
                        allowed={values.allowedDestinations}
                        canCheck={canCheck}
                    />
                    {existingAccounts}
                </div>
            </div>
            <div className="overflow-clip rounded-lg border bg-card [&>div]:border-t-0">
                <SettingsCardFooter>
                    <div className="min-w-0 flex-1 basis-52">
                        <SettingsFormMessage
                            state={
                                state && {
                                    success: state.ok,
                                    message: state.message,
                                }
                            }
                        />
                        {!state && (
                            <p className="text-sm text-muted-foreground">
                                Račun možeš spremiti i prije nego što
                                administrator omogući slanje.
                            </p>
                        )}
                    </div>
                    <SubmitButton pendingLabel="Spremanje…" variant="solid">
                        {account ? 'Spremi promjene' : 'Dodaj račun'}
                    </SubmitButton>
                </SettingsCardFooter>
            </div>
        </form>
    );
}
