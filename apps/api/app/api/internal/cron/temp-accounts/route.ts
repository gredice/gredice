import {
    cleanupDeliveryNativeAuth,
    cleanupInactiveTemporaryAccounts,
    warmPublicContentCache,
    warmPublicGardenCache,
} from '@gredice/storage';
import type { NextRequest } from 'next/server';
import { warmPopularPublicProfiles } from '../../../../../lib/users/publicProfileWarmup';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return new Response('Unauthorized', {
            status: 401,
        });
    }

    try {
        const nativeAuthCleanup = await cleanupDeliveryNativeAuth();
        const cleanup = await cleanupInactiveTemporaryAccounts();
        const cleanupFinishedAt = performance.now();

        // Account cleanup can invalidate public garden membership.
        try {
            await warmPublicGardenCache();
        } catch {
            console.warn('Failed to warm the public garden cache');
        }

        try {
            await warmPublicContentCache();
        } catch {
            console.warn('Failed to warm the public News and directory cache');
        }

        try {
            await warmPopularPublicProfiles(cleanupFinishedAt);
        } catch {
            console.warn('Failed to warm the public profile cache');
        }

        return Response.json({
            success: true,
            nativeAuthCleanup,
            checkedUsers: cleanup.checkedUsers,
            deletedAccounts: cleanup.deletedAccounts,
            deletedUsers: cleanup.deletedUsers,
            failedUserIds: cleanup.failedUserIds,
            cutoff: cleanup.cutoff.toISOString(),
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Failed to clean up temporary accounts', { error });
        return Response.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date().toISOString(),
            },
            { status: 500 },
        );
    }
}
