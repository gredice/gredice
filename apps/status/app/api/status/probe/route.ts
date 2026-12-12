import { connectTable } from '../../../../lib/status/observations';
import { runProbes } from '../../../../lib/status/probe';

export const maxDuration = 90;
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const headers = { 'Cache-Control': 'private, no-store' };
    const secret = process.env.CRON_SECRET?.trim();
    if (
        !secret ||
        request.headers.get('authorization') !== `Bearer ${secret}`
    ) {
        return new Response('Unauthorized', { status: 401, headers });
    }
    try {
        return Response.json(await runProbes(await connectTable('writer')), {
            headers,
        });
    } catch {
        console.error('Unable to complete status probes.');
        return new Response('Monitoring unavailable', { status: 503, headers });
    }
}
