import type { NextRequest } from 'next/server';
import { runAdventReminderDispatch } from '../../../../../lib/occasions/adventReminders';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
    const secret = process.env.CRON_SECRET?.trim();
    if (
        !secret ||
        request.headers.get('authorization') !== `Bearer ${secret}`
    ) {
        return new Response('Unauthorized', { status: 401 });
    }
    const result = await runAdventReminderDispatch();
    return Response.json(result, { status: result.failed > 0 ? 503 : 200 });
}
