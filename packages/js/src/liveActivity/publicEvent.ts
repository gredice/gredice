import { createHash } from 'node:crypto';
import type {
    LiveActivityEvent,
    LiveActivitySource,
} from '../liveActivityTypes';
import { liveEventCatalog } from './eventCatalog';

export type LiveEventRow = {
    id: string;
    source: LiveActivitySource;
    type: string;
    occurredAt: Date;
    eventCount: number;
};

function publicEventId(row: LiveEventRow) {
    return createHash('sha256')
        .update(
            `${row.source}:${row.id}:${row.type}:${row.occurredAt.toISOString()}`,
        )
        .digest('base64url')
        .slice(0, 12);
}

function visualValue(row: LiveEventRow, divisor: number) {
    const hash = createHash('sha256')
        .update(`${row.source}:${row.id}`)
        .digest();
    return (hash[0] ?? 0) % divisor;
}

function visualIntensity(row: LiveEventRow) {
    if (row.source === 'vercel') {
        return Math.min(
            3,
            Math.max(1, Math.floor(Math.log10(row.eventCount)) + 1),
        );
    }

    return visualValue(row, 3) + 1;
}

export function toPublicEvent(row: LiveEventRow): LiveActivityEvent | null {
    const definition = liveEventCatalog[row.type];
    if (!definition || definition.source !== row.source) {
        return null;
    }

    return {
        id: publicEventId(row),
        source: definition.source,
        category: definition.category,
        label: definition.label,
        title: definition.title,
        detail: definition.detail,
        occurredAt: row.occurredAt.toISOString(),
        lane: visualValue(row, 12),
        intensity: visualIntensity(row),
    };
}
