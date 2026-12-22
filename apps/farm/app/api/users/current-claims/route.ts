import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { getUser } from '@gredice/storage';
import { getFeatureFlagRequest } from '@gredice/ui/FeatureFlagOverrides/server';
import { evaluate } from 'flags/next';
import { withAuth } from '../../../../lib/auth/auth';
import { farmOperationCompletionSyncModeFlag } from '../../../flags';

export async function GET() {
    const response = await withAuth(
        ['farmer', 'admin'],
        async ({ accountId, sessionIncarnation, user }) => {
            const [[operationCompletionSyncMode], profile] = await Promise.all([
                evaluate(
                    [farmOperationCompletionSyncModeFlag],
                    await getFeatureFlagRequest('farm'),
                ),
                getUser(user.id).catch(() => null),
            ]);

            return Response.json({
                accountId,
                id: user.id,
                userName: user.userName,
                displayName: safeUserDisplayName(
                    profile?.displayName ?? user.userName,
                    'Farmer',
                ),
                role: user.role,
                accounts: user.accountIds.map((accountId) => ({ accountId })),
                operationCompletionSyncMode,
                sessionIncarnation,
            });
        },
    );
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
}
