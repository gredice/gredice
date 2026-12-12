import type { SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Add } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { KnownPages } from '../../../../../../src/KnownPages';
import { socialProviderDefinitions } from '../../../../../../src/social/providers/definitions';
import {
    SocialAccountLink,
    type SocialAccountSummary,
} from './SocialAccountLink';
import { SocialIntegrationIcon } from './SocialIntegrationIcon';

type SocialIntegrationsOverviewProps = {
    accounts: SocialAccountSummary[];
};

const providerDescriptions: Record<SocialProvider, string> = {
    facebook: 'Objave na stranici',
    google_business: 'Novosti o lokaciji',
    instagram: 'Fotografije, video i priče',
    linkedin: 'Profil ili stranica tvrtke',
    reddit: 'Objave u zajednicama',
    threads: 'Tekst i multimedija',
    tiktok: 'Video i fotografije putem Buffera',
    whatsapp: 'Poruke primateljima',
    x: 'Kratke objave i poveznice',
};

const providers = socialProviderDefinitions.toSorted((a, b) =>
    a.label.localeCompare(b.label, 'hr'),
);

export function SocialIntegrationsOverview({
    accounts,
}: SocialIntegrationsOverviewProps) {
    const byProvider = Map.groupBy(accounts, (account) => account.provider);
    const available = providers.filter(({ name }) => !byProvider.has(name));

    return (
        <div className="@container space-y-6">
            {accounts.length > 0 && (
                <div className="space-y-3">
                    <h3 className="text-base font-semibold">Dodani računi</h3>
                    <div className="grid items-start gap-3 @2xl:grid-cols-2">
                        {providers.map(({ name, label }) => {
                            const installed = byProvider.get(name);
                            if (!installed) return null;
                            return (
                                <section
                                    key={name}
                                    className="min-w-0 divide-y overflow-clip rounded-lg border bg-card shadow-xs"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                                        <h4 className="flex items-center gap-2.5 text-sm font-semibold">
                                            <SocialIntegrationIcon
                                                provider={name}
                                                className="size-6 shrink-0"
                                            />
                                            {label}
                                        </h4>
                                        <Button
                                            href={KnownPages.SocialIntegrationInstall(
                                                name,
                                            )}
                                            size="sm"
                                            variant="outlined"
                                            startDecorator={
                                                <Add
                                                    className="size-4"
                                                    aria-hidden
                                                />
                                            }
                                        >
                                            Dodaj račun
                                            <span className="sr-only">
                                                {' '}
                                                – {label}
                                            </span>
                                        </Button>
                                    </div>
                                    {installed.map((account) => (
                                        <SocialAccountLink
                                            key={account.id}
                                            account={account}
                                        />
                                    ))}
                                </section>
                            );
                        })}
                    </div>
                </div>
            )}
            {available.length > 0 && (
                <div className="space-y-3">
                    <h3 className="text-base font-semibold">
                        {accounts.length
                            ? 'Ostale platforme'
                            : 'Dodaj račun za objave'}
                    </h3>
                    <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @3xl:grid-cols-3">
                        {available.map(({ name, label }) => (
                            <li key={name} className="min-w-0">
                                <Link
                                    href={KnownPages.SocialIntegrationInstall(
                                        name,
                                    )}
                                    className="group flex h-full items-center gap-3 rounded-lg border bg-card p-4 shadow-xs transition-colors hover:border-foreground/30 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <SocialIntegrationIcon
                                        provider={name}
                                        className="size-8 shrink-0"
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-semibold">
                                            <span className="sr-only">
                                                Dodaj račun –{' '}
                                            </span>
                                            {label}
                                        </span>
                                        <span className="mt-0.5 block text-xs text-muted-foreground">
                                            {providerDescriptions[name]}
                                        </span>
                                    </span>
                                    <Add
                                        className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
                                        aria-hidden
                                    />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
