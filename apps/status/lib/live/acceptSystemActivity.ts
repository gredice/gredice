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
    // Earlier v1 workers hashed the literal header, including the optional
    // sha1= prefix. Check that ID as well when admitting a canonical retry.
    const canonical =
        source === 'vercel'
            ? normalizeSignature(deliveryId.trim(), 'sha1')
            : deliveryId;
    const legacy =
        source === 'vercel'
            ? privateDeliveryId(source, `sha1=${canonical}`)
            : undefined;
    for (const delivery of activityDeliveryChunks(source, canonical, events)) {
        const legacyId =
            legacy && delivery.admission
                ? deliveryChunkId(legacy, delivery.admission.index)
                : legacy;
        const result = await buffer.enqueue(delivery, legacyId);
        if (result === 'full' || result === 'stale') return 'unavailable';
        if (result === 'buffered') accepted = true;
    }
    return accepted ? 'buffered' : 'duplicate';
}
