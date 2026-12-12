import { listSocialAccounts } from '@gredice/storage';
import { notFound } from 'next/navigation';
import { auth } from '../../../../../../../lib/auth/auth';
import { isSocialProvider } from '../../../../../../../src/social/providers/definitions';
import { SocialIntegrationSetup } from '../../_components/SocialIntegrationSetup';

export default async function SocialIntegrationInstallPage({
    params,
}: {
    params: Promise<{ provider: string }>;
}) {
    await auth(['admin']);

    const { provider: providerParam } = await params;
    if (!isSocialProvider(providerParam)) notFound();

    const existingAccounts = await listSocialAccounts({
        provider: providerParam,
    });

    return (
        <SocialIntegrationSetup
            provider={providerParam}
            existingAccounts={existingAccounts}
        />
    );
}
