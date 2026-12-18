import type { parseAcquisition } from '@gredice/js/acquisition';
import { recordAcquisitionOnce } from '@gredice/storage';
import { waitUntil } from '@vercel/functions';

// No analytics outage should interrupt OAuth, verification or guest promotion.
export function recordAcquisition(
    userId: string,
    stage: 'entry' | 'registered',
    touch?: ReturnType<typeof parseAcquisition>,
) {
    waitUntil(
        recordAcquisitionOnce(userId, stage, touch).catch(() => {
            console.warn('Acquisition stage unavailable', { stage });
        }),
    );
}
