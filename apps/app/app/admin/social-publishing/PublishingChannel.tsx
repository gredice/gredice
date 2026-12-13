import { Chip } from '@gredice/ui/Chip';
import { IconButton } from '@gredice/ui/IconButton';
import { Check, Down, Layers, Settings } from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { KnownPages } from '../../../src/KnownPages';
import { getSocialProviderDefinition } from '../../../src/social/providers/definitions';
import { socialAccountStatuses } from '../settings/integrations/social/_components/SocialAccountLink';
import {
    settingsSectionHref,
    settingsSections,
} from '../settings/settingsSections';
import { PublishingAvatar } from './PublishingAvatar';
import { PublishingProviderIcon } from './PublishingProviderIcon';
import {
    type PublishingAccount,
    type PublishingFeed,
    publishingHref,
} from './publishingModel';

const integrations = settingsSectionHref(settingsSections.integrations);

function channelName(account: PublishingAccount) {
    return `${getSocialProviderDefinition(account.provider)?.label} · ${account.handle || account.providerAccountKey}`;
}

export function PublishingChannel({
    accounts,
    account,
    view,
    kind,
}: {
    accounts: PublishingAccount[];
    account?: PublishingAccount;
    view: PublishingFeed['view']['key'];
    kind: PublishingFeed['kind'];
}) {
    const status = account && socialAccountStatuses[account.status];
    return (
        <div className="flex min-w-0 items-center gap-1">
            <DropdownMenu>
                <DropdownMenuTrigger
                    className="flex min-w-0 items-center gap-3 rounded-lg text-left outline-offset-4 enabled:hover:bg-muted/60"
                    disabled={!accounts.length}
                >
                    {account ? (
                        <PublishingAvatar provider={account.provider} />
                    ) : (
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                            <Layers className="size-6" aria-hidden />
                        </span>
                    )}
                    <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-xl font-semibold">
                            <span className="truncate">
                                {account?.label ?? 'Svi kanali'}
                            </span>
                            {accounts.length > 0 && (
                                <Down
                                    aria-hidden
                                    className="size-4 shrink-0 text-muted-foreground"
                                />
                            )}
                        </span>
                        <span className="flex items-center gap-2 text-sm text-muted-foreground">
                            <span className="truncate">
                                {account
                                    ? channelName(account)
                                    : accounts.length
                                      ? `Povezani računi · ${accounts.length}`
                                      : 'Nema povezanih računa'}
                            </span>
                            {status && (
                                <Chip
                                    size="sm"
                                    color={status.color}
                                    variant="soft"
                                >
                                    {status.label}
                                </Chip>
                            )}
                        </span>
                    </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align="start"
                    className="w-72 max-w-[calc(100vw-2rem)]"
                >
                    <DropdownMenuItem
                        href={publishingHref(undefined, view, kind)}
                        className="gap-2"
                    >
                        <Layers className="size-5" aria-hidden /> Svi kanali
                        {!account && (
                            <Check className="ml-auto size-4" aria-hidden />
                        )}
                    </DropdownMenuItem>
                    {accounts.map((channel) => (
                        <DropdownMenuItem
                            key={channel.id}
                            href={publishingHref(channel.id, view, kind)}
                            className="gap-2"
                        >
                            <PublishingProviderIcon
                                provider={channel.provider}
                                className="size-5 shrink-0"
                            />
                            <span className="min-w-0">
                                <span className="block truncate font-medium">
                                    {channel.label}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                    {channelName(channel)}
                                </span>
                            </span>
                            {account?.id === channel.id && (
                                <Check
                                    className="ml-auto size-4 shrink-0"
                                    aria-hidden
                                />
                            )}
                        </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem href={integrations} className="gap-2">
                        <Settings aria-hidden className="size-4" />
                        Upravljaj kanalima
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <IconButton
                href={
                    account
                        ? KnownPages.SocialIntegrationAccount(
                              account.provider,
                              account.id,
                          )
                        : integrations
                }
                title={
                    account
                        ? `Uredi račun ${account.label}`
                        : 'Upravljaj kanalima'
                }
                size="sm"
                className="shrink-0 text-muted-foreground"
            >
                <Settings className="size-4" aria-hidden />
            </IconButton>
        </div>
    );
}
