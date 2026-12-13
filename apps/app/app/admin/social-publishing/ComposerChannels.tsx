import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import {
    Add,
    Clear,
    Edit,
    Globe,
    Layers,
    Settings,
    Warning,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { cx } from '@gredice/ui/utils';
import { getSocialProviderDefinition } from '../../../src/social/providers/definitions';
import {
    settingsSectionHref,
    settingsSections,
} from '../settings/settingsSections';
import {
    accountChannel,
    type ChannelDraft,
    manualChannel,
    type ResolvedChannel,
} from './composerModel';
import { storyDestination } from './composerPlacements';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import type { PublishingAccount } from './publishingModel';

export function ComposerChannels({
    accounts,
    channels,
    selectedId,
    storyOnly,
    compact,
    retrying,
    disabled,
    onSelect,
    onChange,
}: {
    accounts: PublishingAccount[];
    channels: ResolvedChannel[];
    selectedId?: string;
    storyOnly: boolean;
    compact: boolean;
    retrying: boolean;
    disabled: boolean;
    onSelect: (id: string) => void;
    onChange: (channels: ChannelDraft[], selectedId?: string) => void;
}) {
    const drafts = channels.map(({ channel }) => channel);
    const eligible = storyOnly
        ? accounts.filter((account) =>
              storyDestination({
                  provider: account.provider,
                  destination: account.defaultDestination || '',
              }),
          )
        : accounts;
    const available = eligible.filter(
        (account) =>
            !drafts.some((channel) => channel.accountId === account.id),
    );
    function add(channel: ChannelDraft) {
        onChange([...drafts, channel], channel.id);
    }
    function remove(id: string) {
        const remaining = drafts.filter((item) => item.id !== id);
        onChange(remaining, selectedId === id ? remaining[0]?.id : selectedId);
    }
    return (
        <fieldset
            aria-label="Kanali"
            className="flex flex-wrap items-center gap-2"
        >
            {channels.map(({ channel, label, issue }) => {
                const account = accounts.find(
                    (item) => item.id === channel.accountId,
                );
                const name =
                    account?.handle ||
                    account?.label ||
                    (channel.chooseAccount
                        ? 'Odaberi račun'
                        : channel.destination || 'Ručno');
                const selected = channel.id === selectedId;
                return (
                    <div
                        key={channel.id}
                        className={cx(
                            'flex min-w-0 max-w-full items-center rounded-full border pr-1 text-xs',
                            selected
                                ? 'border-brand bg-brand/10'
                                : 'bg-card hover:bg-muted',
                        )}
                    >
                        <button
                            type="button"
                            title={issue}
                            aria-pressed={selected}
                            disabled={disabled}
                            className="flex min-w-0 items-center gap-2 rounded-full py-2 pl-2 pr-1 text-left outline-offset-2"
                            onClick={() => onSelect(channel.id)}
                        >
                            <PublishingProviderIcon
                                provider={channel.provider}
                                className="size-5"
                            />
                            <span
                                className={cx(
                                    'font-semibold',
                                    compact && 'max-[900px]:sr-only',
                                )}
                            >
                                {label}
                            </span>
                            <span
                                className={cx(
                                    'max-w-28 truncate text-muted-foreground',
                                    compact && 'max-[900px]:sr-only',
                                )}
                            >
                                {name}
                            </span>
                            {issue ? (
                                <Warning
                                    aria-label={issue}
                                    className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                                />
                            ) : (
                                (channel.body !== undefined ||
                                    channel.story?.body !== undefined) && (
                                    <Edit
                                        className="size-3.5 shrink-0 text-brand"
                                        aria-label="Prilagođeni tekst"
                                    />
                                )
                            )}
                        </button>
                        <IconButton
                            title={`Ukloni kanal ${label} · ${name}`}
                            variant="plain"
                            size="sm"
                            type="button"
                            className={cx(
                                'size-7 shrink-0 rounded-full text-muted-foreground',
                                compact && 'max-[900px]:hidden',
                            )}
                            disabled={disabled}
                            onClick={() => remove(channel.id)}
                        >
                            <Clear aria-hidden className="size-3.5" />
                        </IconButton>
                    </div>
                );
            })}
            {!retrying && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            disabled={disabled || channels.length >= 20}
                            type="button"
                            variant="outlined"
                            size="sm"
                            className={cx(
                                'h-9 rounded-full border-dashed',
                                compact && 'max-[900px]:hidden',
                            )}
                            startDecorator={
                                <Add className="size-4" aria-hidden />
                            }
                        >
                            {channels.length ? 'Dodaj kanal' : 'Odaberi kanale'}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="start"
                        className="max-w-[calc(100vw-2rem)]"
                    >
                        {available.length > 1 &&
                            drafts.length + available.length <= 20 && (
                                <DropdownMenuItem
                                    className="gap-2"
                                    onSelect={() => {
                                        const next = [
                                            ...drafts,
                                            ...available.map(accountChannel),
                                        ];
                                        onChange(
                                            next,
                                            selectedId ?? next[0].id,
                                        );
                                    }}
                                >
                                    <Layers aria-hidden className="size-5" />
                                    Svi povezani kanali ({eligible.length})
                                </DropdownMenuItem>
                            )}
                        {available.map((account) => (
                            <DropdownMenuItem
                                key={account.id}
                                className="gap-2"
                                onSelect={() => add(accountChannel(account))}
                            >
                                <PublishingProviderIcon
                                    provider={account.provider}
                                    className="size-6"
                                />
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">
                                        {account.label}
                                    </span>
                                    <span className="block truncate text-xs text-muted-foreground">
                                        {
                                            getSocialProviderDefinition(
                                                account.provider,
                                            )?.label
                                        }{' '}
                                        ·{' '}
                                        {account.handle ||
                                            account.providerAccountKey}
                                    </span>
                                </span>
                            </DropdownMenuItem>
                        ))}
                        {available.length > 0 && <DropdownMenuSeparator />}
                        <DropdownMenuItem
                            className="gap-2"
                            onSelect={() =>
                                add(
                                    manualChannel(
                                        storyOnly ? 'instagram' : 'reddit',
                                    ),
                                )
                            }
                        >
                            <Globe className="size-5" aria-hidden />
                            Ručno odredište
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className="gap-2"
                            href={settingsSectionHref(
                                settingsSections.integrations,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            <Settings aria-hidden className="size-5" />
                            Poveži novi račun
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </fieldset>
    );
}
