import { Input } from '@gredice/ui/Input';
import { Camera, Layers, Link, Play, Text, Timer } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import {
    isSocialPostType,
    isSocialProvider,
    socialPostTypeLabels,
    socialProviderDefinitions,
} from '../../../src/social/providers/definitions';
import { isMetaBufferDestination } from '../../../src/social/providers/setupDestinations';
import {
    accountChannel,
    allowedDestinations,
    type ChannelDraft,
    isVideo,
    type ResolvedChannel,
} from './composerModel';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import type { PublishingAccount } from './publishingModel';

const typeIcons = {
    text: Text,
    image: Camera,
    link: Link,
    video: Play,
    reel: Play,
    story: Camera,
    carousel: Layers,
    other: Text,
};

export function ComposerChannelFields({
    current,
    accounts,
    media,
    disabled,
    lockDestination,
    onChange,
}: {
    current: ResolvedChannel;
    accounts: PublishingAccount[];
    media: string[];
    disabled: boolean;
    lockDestination: boolean;
    onChange: (patch: Partial<ChannelDraft>) => void;
}) {
    const {
        channel,
        automatic,
        definition,
        chooseMedia,
        target,
        label,
        attachments,
    } = current;
    if (!definition) return null;
    const account = accounts.find((item) => item.id === channel.accountId);
    const allowed = allowedDestinations(account);
    const bufferTarget = isMetaBufferDestination(channel.destination);
    const destinationLabel = bufferTarget
        ? 'Kanal u Bufferu'
        : definition.destinationLabel;
    const AutoIcon = typeIcons[automatic];
    return (
        <div className="space-y-3">
            {channel.chooseAccount ? (
                <SelectItems
                    label={`Račun za ${label}`}
                    placeholder="Odaberi račun"
                    disabled={disabled || lockDestination}
                    value=""
                    items={[
                        ...accounts
                            .filter(
                                (item) => item.provider === channel.provider,
                            )
                            .map((item) => ({
                                value: String(item.id),
                                label: `${item.label} · ${item.handle || item.providerAccountKey}`,
                            })),
                        { value: 'custom', label: 'Ručno odredište' },
                    ]}
                    onValueChange={(id) => {
                        const selected = accounts.find(
                            (item) => String(item.id) === id,
                        );
                        if (selected)
                            onChange({
                                ...accountChannel(selected),
                                id: channel.id,
                                chooseAccount: false,
                            });
                        else if (id === 'custom')
                            onChange({ chooseAccount: false });
                    }}
                />
            ) : (
                !account && (
                    <div className="grid min-w-0 grid-cols-2 gap-3">
                        <SelectItems
                            className="min-w-0"
                            label="Platforma"
                            value={channel.provider}
                            items={socialProviderDefinitions.map(
                                ({ name, label }) => ({
                                    value: name,
                                    label,
                                    icon: (
                                        <PublishingProviderIcon
                                            provider={name}
                                            className="size-4"
                                        />
                                    ),
                                }),
                            )}
                            disabled={disabled || lockDestination}
                            searchable={false}
                            onValueChange={(provider) => {
                                if (
                                    isSocialProvider(provider) &&
                                    provider !== channel.provider
                                )
                                    onChange({
                                        provider,
                                        providerAccountKey: 'default',
                                        destination: '',
                                        postType: undefined,
                                        mediaUrl: undefined,
                                        story: undefined,
                                        format: undefined,
                                    });
                            }}
                        />
                        <Input
                            label={definition.accountLabel}
                            placeholder="default"
                            value={channel.providerAccountKey}
                            onChange={(event) =>
                                onChange({
                                    providerAccountKey: event.target.value,
                                })
                            }
                            disabled={disabled || lockDestination}
                            fullWidth
                        />
                    </div>
                )
            )}
            {!channel.chooseAccount && (
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                    {allowed.length &&
                    !(bufferTarget && allowed.length === 1) ? (
                        <SelectItems
                            className="min-w-0"
                            label={destinationLabel}
                            value={channel.destination}
                            items={allowed.map((value) => ({
                                value,
                                label: value,
                            }))}
                            onValueChange={(destination) =>
                                onChange({ destination })
                            }
                            disabled={disabled || lockDestination}
                        />
                    ) : (
                        <Input
                            label={destinationLabel}
                            readOnly={bufferTarget && allowed.length === 1}
                            helperText={
                                bufferTarget
                                    ? 'Buffer će poslati objavu na odabrani kanal.'
                                    : undefined
                            }
                            placeholder={definition.destinationPlaceholder}
                            value={channel.destination}
                            onChange={(event) =>
                                onChange({ destination: event.target.value })
                            }
                            disabled={disabled || lockDestination}
                            fullWidth
                        />
                    )}
                    {target.postType === 'story' ? (
                        <span className="flex items-center gap-1.5 self-center text-sm font-medium">
                            <Timer aria-hidden className="size-4 text-brand" />
                            Story · 24 h
                        </span>
                    ) : (
                        <SelectItems
                            className="min-w-0"
                            label="Tip objave"
                            disabled={disabled}
                            searchable={false}
                            value={channel.postType ?? 'auto'}
                            items={[
                                {
                                    value: 'auto',
                                    label: `${socialPostTypeLabels[automatic]} · auto`,
                                    icon: (
                                        <AutoIcon
                                            aria-hidden
                                            className="size-4"
                                        />
                                    ),
                                },
                                ...definition.supportedPostTypes
                                    .filter((type) => type !== 'story')
                                    .map((type) => {
                                        const Icon = typeIcons[type];
                                        return {
                                            value: type,
                                            label: socialPostTypeLabels[type],
                                            icon: (
                                                <Icon
                                                    aria-hidden
                                                    className="size-4"
                                                />
                                            ),
                                        };
                                    }),
                            ]}
                            onValueChange={(type) =>
                                onChange({
                                    postType: isSocialPostType(type)
                                        ? type
                                        : undefined,
                                })
                            }
                        />
                    )}
                </div>
            )}
            {chooseMedia ? (
                <SelectItems
                    label={`Medij za ${label}`}
                    value={channel.mediaUrl ?? ''}
                    placeholder="Odaberi jedan medij"
                    disabled={disabled}
                    items={media.map((url, index) => ({
                        value: url,
                        disabled:
                            channel.provider === 'google_business' &&
                            isVideo(url),
                        label: `${index + 1}. ${url.split(/[?#]/)[0].split('/').pop() || url}`,
                    }))}
                    onValueChange={(mediaUrl) => onChange({ mediaUrl })}
                />
            ) : media.length > 0 && !attachments.length ? (
                <p className="text-xs text-muted-foreground">
                    Za ovaj tip objave na kanalu {label} mediji se izostavljaju.
                </p>
            ) : (
                !media.length &&
                target.postType !== 'text' &&
                target.postType !== 'link' && (
                    <p className="text-xs text-muted-foreground">
                        {label} zahtijeva{' '}
                        {target.postType === 'reel' ||
                        target.postType === 'video'
                            ? 'video'
                            : target.postType === 'carousel'
                              ? 'najmanje dva medija'
                              : 'sliku ili video'}
                        .
                    </p>
                )
            )}
        </div>
    );
}
