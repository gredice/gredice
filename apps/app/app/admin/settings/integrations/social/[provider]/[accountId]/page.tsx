import { getSocialAccount } from '@gredice/storage';
import { notFound } from 'next/navigation';
import { auth } from '../../../../../../../lib/auth/auth';
import { isSocialProvider } from '../../../../../../../src/social/providers/definitions';
import { SocialIntegrationSetup } from '../../_components/SocialIntegrationSetup';

export default async function SocialIntegrationAccountPage({
    params,
}: {
    params: Promise<{ provider: string; accountId: string }>;
}) {
    await auth(['admin']);

    const { provider: providerParam, accountId } = await params;
    if (!isSocialProvider(providerParam)) notFound();

    const accountIdNumber = Number(accountId);
    if (!Number.isInteger(accountIdNumber) || accountIdNumber <= 0) notFound();

    const account = await getSocialAccount(accountIdNumber);
    if (!account || account.provider !== providerParam) notFound();

    return (
        <SocialIntegrationSetup provider={providerParam} account={account} />
    );
}
