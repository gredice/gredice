import { createHash, timingSafeEqual } from 'node:crypto';
import { liveStorage } from '../../../../lib/live/liveStorage';
import { reconcileActivity } from '../../../../lib/live/reconcileActivity';

export const maxDuration = 60;

export async function POST(request: Request) {
    const headers = { 'Cache-Control': 'private, no-store' };
    const [boundary, expires, digest] = (
        process.env.STATUS_LIVE_RECONCILE ?? ''
    ).split('.');
    const bearer = request.headers
        .get('authorization')
        ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const now = Date.now();
    if (
        process.env.VERCEL_ENV !== 'production' ||
        request.headers.get('host') !== 'status.gredice.com' ||
        !bearer ||
        !/^\d{13}$/.test(boundary) ||
        !/^\d{13}$/.test(expires) ||
        Number(boundary) >= now ||
        Number(expires) <= now ||
        Number(expires) > now + 4 * 3600000 ||
        !/^[a-f0-9]{64}$/.test(digest) ||
        !timingSafeEqual(
            createHash('sha256').update(bearer).digest(),
            Buffer.from(digest, 'hex'),
        )
    )
        return new Response('Unauthorized', { status: 401, headers });
    try {
        const { stage } = liveStorage();
        const apply = request.headers.get('x-status-reconcile') === 'backfill';
        if (stage !== 'mirror' && (stage !== 'verify' || apply))
            return Response.json({ status: 'disabled', stage }, { headers });
        return Response.json(
            { stage, ...(await reconcileActivity(Number(boundary), apply)) },
            { headers },
        );
    } catch {
        return new Response('Unable to reconcile activity', {
            status: 503,
            headers,
        });
    }
}
