import { checkpointDomain } from '../../../../lib/live/azureDomainActivity';
import { queryDomainEvents } from '../../../../lib/live/getLiveActivitySnapshot';
import { liveStorage } from '../../../../lib/live/liveStorage';
import { liveTables } from '../../../../lib/live/liveTables';

export const maxDuration = 60;

export async function GET(request: Request) {
    const secret = process.env.CRON_SECRET?.trim();
    const headers = { 'Cache-Control': 'private, no-store' };
    if (
        !secret ||
        request.headers.get('authorization') !== `Bearer ${secret}`
    ) {
        return new Response('Unauthorized', { status: 401, headers });
    }
    try {
        if (!liveStorage().writeAzure)
            return Response.json({ status: 'disabled' }, { headers });
        if (process.env.STATUS_DOMAIN_READ === 'published')
            return Response.json({ status: 'disabled' }, { headers });
        const result = await checkpointDomain(
            liveTables('checkpoint').domain,
            queryDomainEvents,
        );
        return Response.json(result, { headers });
    } catch {
        console.error('Unable to publish status domain activity.');
        return new Response('Unable to publish activity', {
            status: 503,
            headers,
        });
    }
}
