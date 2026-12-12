import { clientPublic } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { FARM_SCHEDULE_TIME_ZONE } from '../schedule/scheduleShared';

export async function fetchWeatherNow(farmId: number, signal: AbortSignal) {
    const response = await clientPublic().api.data.weather.now.$get(
        { query: { farmId: String(farmId) } },
        { init: { signal } },
    );
    if (!response.ok) throw new Error('Vrijeme nije dostupno.');
    return response.json();
}

export function fetchWeatherForecast(signal: AbortSignal) {
    return collectCursorPages(async (cursor) => {
        const response = await clientPublic().api.data.weather.$get(
            { query: { cursor } },
            { init: { signal } },
        );
        if (!response.ok) throw new Error('Prognoza nije dostupna.');
        return response.json();
    });
}

export type ForecastDay = Awaited<
    ReturnType<typeof fetchWeatherForecast>
>[number];

const weatherNumber = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 1,
});
export const numberLabel = (value: number) => weatherNumber.format(value);
export const windLabel = (strength: number) =>
    ['Tiho', 'Slab', 'Umjeren', 'Jak', 'Vrlo jak'][strength] ?? '—';
export const night = (hour: number) => hour < 6 || hour >= 19;
export const weatherTime = new Intl.DateTimeFormat('hr-HR', {
    timeZone: FARM_SCHEDULE_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});
