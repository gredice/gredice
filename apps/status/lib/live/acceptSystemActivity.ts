import 'server-only';
import { configuredActivityBuffer } from './activityBuffer';
import { activityDeliveryChunks, deliveryChunkId } from './activityDelivery';
import {
    normalizeSignature,
    privateDeliveryId,
    type SystemActivityInput,
} from './ingestParsers';
import { liveStorage } from './liveStorage';
import { storeSystemActivity } from './storeSystemActivity';

export async function acceptSystemActivity(
    source: SystemActivityInput['source'],
    deliveryId: string,
    events: SystemActivityInput[],
) {
    let storage: ReturnType<typeof liveStorage>;
    try {
        storage = liveStorage();
    } catch {
        return 'unavailable';
    }
    if (!storage.buffered)
        return storeSystemActivity(source, deliveryId, events);
    // An invalid mode/configuration fails closed instead of waking PG on error.
    if (
        !process.env.CRON_SECRET?.trim() ||
        (storage.writeAzure &&
            (!process.env.STATUS_AZURE_TENANT_ID?.trim() ||
                !process.env.STATUS_LIVE_AZURE_WRITER_ID?.trim()))
    )
        return 'unavailable';
    const buffer = configuredActivityBuffer();
    if (!buffer) return 'unavailable';
    let accepted = false;
    // Keep the literal v1 delivery and chunk IDs. Older handlers only check
    // those IDs. New handlers also recognize retries with the other spelling.
    const alternate =
        source === 'vercel'
            ? privateDeliveryId(
                  source,
                  deliveryId.startsWith('sha1=')
                      ? normalizeSignature(deliveryId, 'sha1')
                      : `sha1=${deliveryId}`,
              )
            : undefined;
    for (const delivery of activityDeliveryChunks(source, deliveryId, events)) {
        const alternateId =
            alternate && delivery.admission
                ? deliveryChunkId(alternate, delivery.admission.index)
                : alternate;
        const result = await buffer.enqueue(delivery, alternateId);
        if (result === 'full' || result === 'stale') return 'unavailable';
        if (result === 'buffered') accepted = true;
    }
    return accepted ? 'buffered' : 'duplicate';
}
