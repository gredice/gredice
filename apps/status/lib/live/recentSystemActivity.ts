import { createHash } from 'node:crypto';
import { domainWindowHours, liveEventCatalog } from '@gredice/js/liveActivity';
import type { ActivityDelivery } from './activityDelivery';

export const HOUR_MS = 60 * 60 * 1000;
export const LIVE_WINDOW_HOURS = domainWindowHours;
export const SYSTEM_EVENT_LIMIT = 384;

// One hash field per allowlisted type and UTC minute. Public reads never scan
// the pending queue or individual delivery replay markers.
export function recentActivityGroups(delivery: ActivityDelivery) {
    const received = Date.parse(delivery.receivedAt);
    const groups = new Map<number, { field: string; count: number }[]>();
    for (const event of delivery.events) {
        const time = Date.parse(event.occurredAt);
        if (time < received - LIVE_WINDOW_HOURS * HOUR_MS || time > received)
            continue;
        const hour = Math.floor(time / HOUR_MS);
        const fields = groups.get(hour) ?? [];
        fields.push({
            field: `${event.type}|${time}`,
            count: event.eventCount,
        });
        groups.set(hour, fields);
    }
    return Array.from(groups, ([hour, fields]) => ({
        hour,
        fields,
        expiresAt: ((hour + LIVE_WINDOW_HOURS + 1) * HOUR_MS) / 1000,
    }));
}

export function decodeRecentActivity(hashes: unknown, now: number) {
    if (!Array.isArray(hashes))
        throw new Error('Invalid live activity hashes.');
    const rows = [];
    for (const fields of hashes) {
        if (!Array.isArray(fields) || fields.length % 2 !== 0)
            throw new Error('Invalid live activity fields.');
        for (let i = 0; i < fields.length; i += 2) {
            const field: unknown = fields[i];
            if (typeof field !== 'string') continue;
            const [type, timestamp] = field.split('|');
            const source = type && liveEventCatalog[type]?.source;
            const time = Number(timestamp);
            const eventCount = Number(fields[i + 1]);
            if (
                !type ||
                (source !== 'github' && source !== 'vercel') ||
                !Number.isSafeInteger(time) ||
                time % 60_000 !== 0 ||
                time < now - LIVE_WINDOW_HOURS * HOUR_MS ||
                time > now ||
                !Number.isSafeInteger(eventCount) ||
                eventCount <= 0
            )
                continue;
            const occurredAt = new Date(time);
            rows.push({
                id: systemActivityId(source, type, occurredAt.toISOString()),
                source,
                type,
                occurredAt,
                eventCount,
            });
        }
    }
    return rows;
}

export function systemActivityId(
    source: string,
    type: string,
    occurredAt: string,
) {
    return createHash('sha256')
        .update(`${source}:${type}:${occurredAt}`)
        .digest('base64url');
}
