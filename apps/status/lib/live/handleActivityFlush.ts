import { configuredActivityBuffer } from './activityBuffer';
import {
    type ActivityDelivery,
    MAX_PENDING_DELIVERIES,
} from './activityDelivery';
import { storeAzureBatch } from './azureSystemActivity';
import { flushSystemActivity } from './flushSystemActivity';
import { liveStorage } from './liveStorage';
import { liveTables } from './liveTables';
import { storeActivityBatch } from './storeSystemActivity';

function batchWriter(storage: ReturnType<typeof liveStorage>) {
    if (!storage.writeAzure) return storeActivityBatch;
    const { system } = liveTables('writer');
    return async (batch: ActivityDelivery[]) => {
        // Always retry BOTH stores after a partial mirror. A duplicate in the
        // first tells us nothing about the second. ACK only after both commits.
        if (storage.writePostgres && !(await storeActivityBatch(batch)))
            return null;
        return storeAzureBatch(system, batch);
    };
}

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
        const storage = liveStorage();
        if (!storage.buffered)
            return Response.json({ status: 'disabled' }, { headers });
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
        return Response.json(
            await flushSystemActivity(buffer, batchWriter(storage)),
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
