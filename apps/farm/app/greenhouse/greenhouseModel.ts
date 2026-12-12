import { getFarmScheduleDateKey } from '../schedule/scheduleShared';

export function daysSinceSowing(
    sowing: Date | string | null | undefined,
    today: Date,
) {
    if (!sowing) return null;
    const sowDate = new Date(sowing);
    if (!Number.isFinite(sowDate.getTime())) return null;
    // Count calendar days in the farm timezone, including DST changes.
    const delta =
        Date.parse(getFarmScheduleDateKey(today)) -
        Date.parse(getFarmScheduleDateKey(sowDate));
    return Math.max(0, delta / 86400000);
}

export function formatDayCount(days: number) {
    return `${days} ${days % 10 === 1 && days % 100 !== 11 ? 'dan' : 'dana'}`;
}
