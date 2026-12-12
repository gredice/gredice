import type { SelectSocialAccount, SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Add, ArrowLeft, Down } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { KnownPages } from '../../../../../../src/KnownPages';
import { getSocialProviderDefinition } from '../../../../../../src/social/providers/definitions';
import { socialProviderSetupGuides } from '../../../../../../src/social/providers/setupGuide';
import {
    settingsSectionHref,
    settingsSections,
} from '../../../settingsSections';
import { SocialAccountLink } from './SocialAccountLink';
import { SocialIntegrationAccountForm } from './SocialIntegrationAccountForm';
import { SocialIntegrationIcon } from './SocialIntegrationIcon';

export function SocialIntegrationSetup({
    provider,
    account,
    existingAccounts = [],
}: {
    provider: SocialProvider;
    account?: SelectSocialAccount;
    existingAccounts?: SelectSocialAccount[];
}) {
    const definition = getSocialProviderDefinition(provider);
    const guide = socialProviderSetupGuides[provider];
    const label = definition?.label ?? provider;

    return (
        <div className="@container/setup min-w-0 max-w-6xl space-y-5 pb-6">
            <Link
                href={settingsSectionHref(settingsSections.integrations)}
                className="inline-flex items-center gap-1.5 rounded text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
                <ArrowLeft aria-hidden className="size-4" />
                Integracije
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <SocialIntegrationIcon
                        provider={provider}
                        className="size-10 shrink-0"
                    />
                    <div className="min-w-0 wrap-anywhere">
                        <h2 className="text-xl font-semibold tracking-tight">
                            {account?.label ?? label}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            {account
                                ? `${label} · ${account.providerAccountKey}`
                                : guide.summary}
                        </p>
                    </div>
                </div>
                {account && (
                    <Button
                        href={KnownPages.SocialIntegrationInstall(provider)}
                        variant="outlined"
                        size="sm"
                        startDecorator={<Add className="size-4" aria-hidden />}
                    >
                        Dodaj još jedan račun
                    </Button>
                )}
            </div>
            <SocialIntegrationAccountForm
                provider={provider}
                account={
                    account && {
                        id: account.id,
                        providerAccountKey: account.providerAccountKey,
                        label: account.label,
                        status: account.status,
                        handle: account.handle,
                        externalAccountId: account.externalAccountId,
                        defaultDestination: account.defaultDestination,
                        allowedDestinations: account.allowedDestinations,
                        credentialReference: account.credentialReference,
                    }
                }
                existingAccounts={
                    existingAccounts.length ? (
                        <Card className="overflow-clip p-0">
                            <details className="group">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 text-sm font-medium hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                                    Postojeći računi ({existingAccounts.length})
                                    <Down
                                        aria-hidden
                                        className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                                    />
                                </summary>
                                <div className="divide-y border-t">
                                    {existingAccounts.map((item) => (
                                        <SocialAccountLink
                                            key={item.id}
                                            account={item}
                                        />
                                    ))}
                                </div>
                            </details>
                        </Card>
                    ) : null
                }
            />
        </div>
    );
}
