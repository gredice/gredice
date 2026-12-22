import { withAuth } from '../../../../lib/auth/auth';

export async function GET() {
    const response = await withAuth(
        ['user', 'farmer', 'driver', 'admin'],
        async ({ user }) =>
            Response.json({
                id: user.id,
                userName: user.userName,
                role: user.role,
                accounts: user.accountIds.map((accountId) => ({ accountId })),
            }),
    );
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
}
