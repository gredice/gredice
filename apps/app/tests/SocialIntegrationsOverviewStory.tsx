import type { SelectSocialAccount } from '@gredice/storage';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { GoogleCalendarSettingForm } from '../app/admin/settings/GoogleCalendarSettingForm';
import { SocialIntegrationSetup } from '../app/admin/settings/integrations/social/_components/SocialIntegrationSetup';
import { SocialIntegrationsOverview } from '../app/admin/settings/integrations/social/_components/SocialIntegrationsOverview';

const createdAt = new Date('2026-11-20T10:00:00.000Z');

function account(
    id: number,
    provider: SelectSocialAccount['provider'],
    label: string,
    providerAccountKey: string,
): SelectSocialAccount {
    return {
        id,
        provider,
        providerAccountKey,
        label,
        handle: null,
        externalAccountId: null,
        status: 'active',
        defaultDestination: null,
        allowedDestinations: null,
        credentialReference: null,
        providerMetadata: null,
        createdAt,
        updatedAt: createdAt,
    };
}

const accounts = [
    account(
        1,
        'linkedin',
        'Gredice',
        'urn:li:organization:123456789012345678901234567890123456789012345',
    ),
    {
        ...account(2, 'reddit', 'Gredice', 'brand-main'),
        status: 'needs_reauth' as const,
    },
    { ...account(3, 'reddit', 'Vrt', 'vrt'), status: 'disabled' as const },
];

export function SocialIntegrationsOverviewStory({
    mode = 'overview',
    provider = 'reddit',
}: {
    provider?: SelectSocialAccount['provider'];
    mode?: 'overview' | 'add' | 'edit';
}) {
    if (mode === 'overview') {
        return (
            <div className="@container/settings max-w-4xl space-y-5 p-4">
                <GoogleCalendarSettingForm
                    initialCalendarId="delivery@example.com"
                    initialClientEmail="sync@example.com"
                    hasPrivateKey
                />
                <SocialIntegrationsOverview accounts={accounts} />
            </div>
        );
    }
    return (
        <AppRouterContext.Provider
            value={{
                bfcacheId: 'social-settings',
                back() {},
                forward() {},
                refresh() {},
                push() {},
                prefetch() {},
                replace(path) {
                    document.documentElement.dataset.savedAccountUrl = path;
                },
            }}
        >
            <div className="p-4">
                <SocialIntegrationSetup
                    provider={provider}
                    existingAccounts={
                        mode === 'add' && provider === 'reddit'
                            ? accounts.slice(1)
                            : []
                    }
                    account={mode === 'edit' ? accounts[1] : undefined}
                />
            </div>
        </AppRouterContext.Provider>
    );
}
