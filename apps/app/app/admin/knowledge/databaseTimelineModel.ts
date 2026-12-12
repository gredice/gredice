import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { dateValue, moveDate, property } from './databaseModel';

export function dayOffset(start: string, end: string) {
    return Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
}

export function shiftDay(day: string, steps: number) {
    const next = new Date(Date.parse(day) + steps * 86400000);
    if (
        !Number.isFinite(next.getTime()) ||
        next.getUTCFullYear() < 1000 ||
        next.getUTCFullYear() > 9999
    )
        return;
    return next.toISOString().slice(0, 10);
}

// Reschedule a whole interval in one optimistic save, retaining both wall times.
export function rescheduledDates(
    row: KnowledgeItem,
    startKey: string,
    endKey: string | undefined,
    next: string,
) {
    const start = property(row, startKey);
    const from = dateValue(start);
    if (!dateValue(next) || next === from) return;
    const values: Record<string, string> = {
        [startKey]: moveDate(start, next),
    };
    if (from && endKey && endKey !== startKey) {
        const raw = property(row, endKey);
        const end = dateValue(raw);
        if (end) {
            const shifted = shiftDay(end, dayOffset(from, next));
            if (!shifted) return;
            values[endKey] = moveDate(raw, shifted);
        }
    }
    return values;
}
