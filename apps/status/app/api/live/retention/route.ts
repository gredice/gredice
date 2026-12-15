import { pruneAzureSystem } from '../../../../lib/live/azureSystemActivity';
import { getActivityCheckpoint } from '../../../../lib/live/getLiveActivitySnapshot';
import { liveStorage } from '../../../../lib/live/liveStorage';
import { liveTables } from '../../../../lib/live/liveTables';
import { pruneSystemActivity } from '../../../../lib/live/storeSystemActivity';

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
        const storage = liveStorage();
        if (!storage.buffered)
            return Response.json({ status: 'disabled' }, { headers });
        const [postgres, azure] = await Promise.all([
            storage.writePostgres ? pruneSystemActivity() : null,
            storage.writeAzure
                ? pruneAzureSystem(liveTables('writer').system)
                : null,
            storage.readAzure ? null : getActivityCheckpoint(),
        ]);
        if (storage.writePostgres && !postgres)
            return new Response('Source unavailable', { status: 503, headers });
        return Response.json(
            azure && postgres ? { azure, postgres } : (azure ?? postgres),
            { headers },
        );
    } catch {
        console.error('Unable to prune status activity history.');
        return new Response('Unable to prune activity', {
            status: 503,
            headers,
        });
    }
}
