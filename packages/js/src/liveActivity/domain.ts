import { createHmac } from 'node:crypto';
import { type LiveEventRow, toPublicEvent } from './publicEvent';

export const domainCategoryLimit = 96;
export const domainWindowHours = 3;

export function domainPulse(row: LiveEventRow) {
    const event = toPublicEvent(row);
    if (event?.source !== 'gredice') throw new Error('Invalid domain event.');
    return {
        id: event.id,
        type: row.type,
        occurredAt: event.occurredAt,
        lane: event.lane,
        intensity: event.intensity,
    };
}

export type DomainPublication = {
    version: string;
    cutoff: number;
    events: ReturnType<typeof domainPulse>[];
};

export function domainSignature(secret: string, body: string) {
    return createHmac('sha256', secret)
        .update('status-domain-v1\n')
        .update(body)
        .digest('hex');
}
