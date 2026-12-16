import { pruneAzureSystem } from '../../../../lib/live/azureSystemActivity';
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
        return Response.json(
            await pruneAzureSystem(liveTables('writer').system),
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
