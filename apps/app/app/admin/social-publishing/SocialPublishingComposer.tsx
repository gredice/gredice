import type { SocialPostType, SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { CalendarDays, Check, Layers, Send } from '@gredice/ui/icons';
import { DropdownMenuItem } from '@gredice/ui/Menu';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { SelectItems } from '@gredice/ui/SelectItems';
import { SplitButton } from '@gredice/ui/SplitButton';
import { type FormEvent, useState, useTransition } from 'react';
import {
    getSocialProviderDefinition,
    isPostTypeSupportedByProvider,
    isSocialPostType,
    isSocialProvider,
    socialPostTypeLabels,
    socialProviderDefinitions,
} from '../../../src/social/providers/definitions';
import { isMetaBufferDestination } from '../../../src/social/providers/setupDestinations';
import type {
    PublishSocialPostState,
    publishSocialPostAction,
} from '../../(actions)/socialPublishActions';
import type { SubmissionIntent } from '../../(actions)/socialPublishPayload';
import { SocialIntegrationIcon } from '../settings/integrations/social/_components/SocialIntegrationIcon';
import type { planHandoff } from '../social-planner/socialPlannerModel';
import type { PublishingAccount } from './publishingModel';
import { SocialMediaUploadField } from './SocialMediaUploadField';

const intents = [
    { value: 'queue', label: 'Dodaj u red', icon: Layers },
    { value: 'schedule', label: 'Zakaži', icon: CalendarDays },
    { value: 'publish', label: 'Objavi sada', icon: Send },
] as const;

type ComposerProps = {
    accounts: PublishingAccount[];
    account?: PublishingAccount;
    handoff?: ReturnType<typeof planHandoff>;
    initialIntent: SubmissionIntent;
    publishAction: typeof publishSocialPostAction;
    onClose: (result?: PublishSocialPostState) => void;
};

function defaultDestination(account?: PublishingAccount) {
    const allowed = account?.allowedDestinations;
    return (
        account?.defaultDestination ||
        (Array.isArray(allowed) &&
            allowed.find(
                (entry): entry is string => typeof entry === 'string',
            )) ||
        ''
    );
}

export function SocialPublishingComposer({
    accounts,
    account,
    handoff,
    initialIntent,
    publishAction,
    onClose,
}: ComposerProps) {
    const active = accounts.filter((item) => item.status === 'active');
    const matching = handoff
        ? active.filter((item) => item.provider === handoff.provider)
        : active;
    const [accountId, setAccountId] = useState(() => {
        if (account && (!handoff || handoff.provider === account.provider)) {
            return account.status === 'active' ? String(account.id) : '';
        }
        if (matching.length === 1) return String(matching[0].id);
        return matching.length ? '' : 'custom';
    });
    const selected = active.find((item) => item.id.toString() === accountId);
    const bufferTarget = isMetaBufferDestination(defaultDestination(selected));
    const needsAccount = !selected && accountId !== 'custom';
    // Switching between the drawer and dialog mid-edit remounts the upload field and draft.
    const [useDrawer] = useState(
        () =>
            typeof window !== 'undefined' &&
            window.matchMedia('(max-width: 767px)').matches,
    );
    const [manualProvider, setManualProvider] = useState<SocialProvider>(
        handoff?.provider ?? account?.provider ?? 'reddit',
    );
    const [manualKey, setManualKey] = useState('default');
    const provider = selected?.provider ?? manualProvider;
    const definition = getSocialProviderDefinition(provider);
    const [requestedType, setRequestedType] = useState<SocialPostType>(
        handoff?.postType ?? 'text',
    );
    const postType = isPostTypeSupportedByProvider(provider, requestedType)
        ? requestedType
        : definition?.supportedPostTypes[0];
    const [intent, setIntent] = useState(initialIntent);
    const [uploading, setUploading] = useState(false);
    const [pending, startPublishing] = useTransition();
    const [error, setError] = useState('');
    const [dirty, setDirty] = useState(false);
    const [discard, setDiscard] = useState(false);
    const [token, setToken] = useState(() => crypto.randomUUID());
    const busy = pending || uploading;
    if (!definition || !postType) return null;

    function close() {
        if (busy) return;
        if (dirty) setDiscard(true);
        else onClose();
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        if (needsAccount) return;
        const data = new FormData(event.currentTarget);
        data.set('intent', intent);
        data.set('submissionToken', token);
        if (intent === 'schedule') {
            const scheduled = new Date(String(data.get('scheduledAt')));
            if (!Number.isNaN(scheduled.getTime()))
                data.set('scheduledAt', scheduled.toISOString());
        }
        setError('');
        startPublishing(async () => {
            try {
                const result = await publishAction(null, data);
                if (result.ok) onClose(result);
                else {
                    setError(result.message);
                    setToken(crypto.randomUUID());
                }
            } catch {
                setError(
                    'Slanje nije potvrđeno. Provjeri status objave prije ponovnog pokušaja.',
                );
            }
        });
    }

    return (
        <Modal
            title="Nova objava"
            open
            onOpenChange={(open) => {
                if (!open) close();
            }}
            dismissible={!busy}
            disableMobile
            mobileOverride={useDrawer}
            className="ph-no-capture mx-auto max-w-2xl"
        >
            <form
                onSubmit={submit}
                onChange={() => setDirty(true)}
                className="min-w-0 space-y-4"
            >
                <h2 className="text-lg font-semibold">Nova objava</h2>
                {handoff && (
                    <p className="rounded-md bg-muted p-3 text-sm">
                        Tekst je preuzet iz planera. Provjeri račun i odredište
                        te dodaj javne medije. Status plana ažurira se ručno.
                    </p>
                )}
                <fieldset disabled={pending} className="min-w-0 space-y-4">
                    <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                        <SelectItems
                            className="min-w-0"
                            label="Račun"
                            value={needsAccount ? '' : accountId}
                            required
                            disabled={busy}
                            items={[
                                ...(needsAccount
                                    ? [
                                          {
                                              value: '',
                                              label: 'Odaberi račun',
                                              disabled: true,
                                          },
                                      ]
                                    : []),
                                ...active.map((item) => ({
                                    value: item.id.toString(),
                                    icon: (
                                        <SocialIntegrationIcon
                                            provider={item.provider}
                                            className="size-5 shrink-0"
                                        />
                                    ),
                                    label: `${item.label} · ${getSocialProviderDefinition(item.provider)?.label} · ${item.handle || item.providerAccountKey}`,
                                })),
                                { value: 'custom', label: 'Ručno odredište' },
                            ]}
                            onValueChange={(id) => {
                                setManualProvider(provider);
                                setAccountId(id);
                            }}
                        />
                        {!needsAccount && (
                            <SelectItems
                                className="min-w-0"
                                label="Tip objave"
                                name="postType"
                                value={postType}
                                items={definition.supportedPostTypes.map(
                                    (type) => ({
                                        value: type,
                                        label: socialPostTypeLabels[type],
                                    }),
                                )}
                                onValueChange={(type) => {
                                    if (isSocialPostType(type))
                                        setRequestedType(type);
                                }}
                                required
                            />
                        )}
                    </div>

                    <fieldset
                        hidden={needsAccount}
                        disabled={needsAccount}
                        className="min-w-0 space-y-4"
                    >
                        {selected ? (
                            <>
                                <input
                                    type="hidden"
                                    name="provider"
                                    value={selected.provider}
                                />
                                <input
                                    type="hidden"
                                    name="providerAccountKey"
                                    value={selected.providerAccountKey}
                                />
                            </>
                        ) : (
                            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                                <SelectItems
                                    label="Platforma"
                                    name="provider"
                                    value={provider}
                                    items={socialProviderDefinitions.map(
                                        (item) => ({
                                            value: item.name,
                                            label: item.label,
                                        }),
                                    )}
                                    onValueChange={(name) => {
                                        if (isSocialProvider(name))
                                            setManualProvider(name);
                                    }}
                                    disabled={busy}
                                    required
                                />
                                <Input
                                    label={definition.accountLabel}
                                    name="providerAccountKey"
                                    placeholder="default"
                                    value={manualKey}
                                    onChange={(event) =>
                                        setManualKey(event.target.value)
                                    }
                                    disabled={busy}
                                    required
                                    fullWidth
                                />
                            </div>
                        )}

                        <Input
                            key={`${accountId}-${provider}`}
                            label={
                                bufferTarget
                                    ? 'Kanal u Bufferu'
                                    : definition.destinationLabel
                            }
                            readOnly={
                                bufferTarget &&
                                Array.isArray(selected?.allowedDestinations) &&
                                selected.allowedDestinations.length === 1
                            }
                            helperText={
                                bufferTarget
                                    ? 'Buffer će poslati objavu na odabrani kanal.'
                                    : undefined
                            }
                            name="destination"
                            placeholder={definition.destinationPlaceholder}
                            defaultValue={defaultDestination(selected)}
                            required
                            fullWidth
                        />
                        <div className="overflow-hidden rounded-xl border bg-card focus-within:border-brand">
                            <textarea
                                name="body"
                                aria-label="Sadržaj objave"
                                defaultValue={handoff?.caption}
                                rows={6}
                                maxLength={40000}
                                placeholder="Što želiš podijeliti?"
                                className="block w-full resize-y bg-transparent p-4 text-sm outline-none placeholder:text-muted-foreground"
                            />
                            <SocialMediaUploadField
                                provider={provider}
                                providerAccountKey={
                                    selected?.providerAccountKey ?? manualKey
                                }
                                isUploading={uploading}
                                onUploadingChange={setUploading}
                            />
                        </div>
                        <details
                            open={
                                definition.requiresTitle || postType === 'link'
                            }
                        >
                            <summary className="cursor-pointer text-sm font-medium">
                                Naslov i poveznica
                            </summary>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <Input
                                    label="Naslov"
                                    name="title"
                                    maxLength={300}
                                    required={definition.requiresTitle}
                                    fullWidth
                                />
                                <Input
                                    label="URL"
                                    name="url"
                                    type="url"
                                    placeholder="https://gredice.com"
                                    required={postType === 'link'}
                                    fullWidth
                                />
                            </div>
                        </details>
                        <div hidden={intent !== 'schedule'}>
                            <Input
                                label="Zakazano vrijeme (lokalno)"
                                name="scheduledAt"
                                type="datetime-local"
                                fullWidth
                                required={intent === 'schedule'}
                                disabled={intent !== 'schedule'}
                                className="dark:scheme-dark"
                            />
                        </div>
                    </fieldset>
                </fieldset>
                {error && (
                    <p
                        role="alert"
                        className="text-sm text-red-700 dark:text-red-300"
                    >
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                    {intent === 'queue' && !needsAccount && (
                        <p className="mr-auto text-xs text-muted-foreground">
                            Automatsko slanje pri sljedećoj obradi reda.
                        </p>
                    )}
                    <Button
                        type="button"
                        variant="plain"
                        disabled={busy}
                        onClick={close}
                    >
                        Odustani
                    </Button>
                    <SplitButton
                        type="submit"
                        color="brand"
                        disabled={busy || needsAccount}
                        loading={pending}
                        dropdownLabel="Način slanja"
                        menuContent={intents.map(
                            ({ value, label, icon: Icon }) => (
                                <DropdownMenuItem
                                    key={value}
                                    className="gap-2"
                                    onSelect={() => setIntent(value)}
                                >
                                    <Icon aria-hidden className="size-4" />
                                    {label}
                                    {intent === value && (
                                        <Check
                                            aria-hidden
                                            className="ml-auto size-4"
                                        />
                                    )}
                                </DropdownMenuItem>
                            ),
                        )}
                    >
                        {intents.find((item) => item.value === intent)?.label}
                    </SplitButton>
                </div>
            </form>
            {discard && (
                <ModalConfirm
                    open
                    title="Potvrda"
                    header="Odbaciti nespremljenu objavu?"
                    confirmLabel="Odbaci"
                    onOpenChange={setDiscard}
                    onConfirm={() => onClose()}
                />
            )}
        </Modal>
    );
}
