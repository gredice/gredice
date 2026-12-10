import { type NextRequest, NextResponse } from 'next/server';
import {
    deploymentStatsCacheWindow,
    getDeploymentStats,
    getDeploymentStatsPeriodFromSearchParams,
} from '../deploymentStats';

export const dynamic = 'force-dynamic';

const unavailableCacheControl = 'private, no-store';

export async function GET(request: NextRequest) {
    const period = getDeploymentStatsPeriodFromSearchParams(
        request.nextUrl.searchParams,
    );
    const snapshot = await getDeploymentStats(period);
    const maxAge =
        snapshot.status === 'ready' && snapshot.updatedAt
            ? Math.max(
                  0,
                  Math.floor(
                      (deploymentStatsCacheWindow(
                          snapshot.period,
                          Date.parse(snapshot.updatedAt),
                      ).expiresAt -
                          Date.now()) /
                          1000,
                  ),
              )
            : 0;

    return NextResponse.json(snapshot, {
        headers: {
            'Cache-Control':
                snapshot.status === 'ready'
                    ? `public, max-age=0, s-maxage=${maxAge}, must-revalidate`
                    : unavailableCacheControl,
        },
    });
}
