import { configuredActivityBuffer } from './activityBuffer';
import { MAX_PENDING_DELIVERIES } from './activityDelivery';
import { storeAzureBatch } from './azureSystemActivity';
import { flushSystemActivity } from './flushSystemActivity';
import { liveTables } from './liveTables';

export async function handleActivityFlush(
    request: Request,
    pressureOnly: boolean,
) {
    const secret = process.env.CRON_SECRET?.trim();
    const headers = { 'Cache-Control': 'private, no-store' };
    if (
        !secret ||
        request.headers.get('authorization') !== `Bearer ${secret}`
    ) {
        return new Response('Unauthorized', { status: 401, headers });
    }
    try {
        const buffer = configuredActivityBuffer();
        if (!buffer)
            return new Response('Source unavailable', { status: 503, headers });
        if (pressureOnly) {
            const pressure = await buffer.pressure();
            // Half the bounded queue leaves headroom for incoming provider bursts.
            // Age recovers a missed checkpoint before the 24-hour admission bound.
            if (
                pressure.pending < MAX_PENDING_DELIVERIES / 2 &&
                pressure.oldestAgeMs < 65 * 60_000
            ) {
                return Response.json(
                    { status: 'deferred', ...pressure },
                    { headers },
                );
            }
        }
        const { system } = liveTables('writer');
        return Response.json(
            await flushSystemActivity(buffer, (batch) =>
                storeAzureBatch(system, batch),
            ),
            { headers },
        );
    } catch {
        console.error('Unable to flush status activity buffer.');
        return new Response('Unable to flush activity', {
            status: 503,
            headers,
        });
    }
}
