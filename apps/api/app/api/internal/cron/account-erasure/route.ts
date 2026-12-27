import { processPostHogErasures } from '../../../../../lib/accounts/postHogErasure';

export const dynamic = 'force-dynamic';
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
    const totals = await processPostHogErasures();
    return Response.json(totals, { status: totals.retry ? 503 : 200, headers });
}
