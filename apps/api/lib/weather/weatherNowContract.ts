import { tzOffset } from '@date-fns/tz';

const FORECAST_TIME_ZONE = 'Europe/Zagreb';
const forecastHoursByDate = new Map<string, number[]>();

export function zagrebForecastTimestamp(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute = 0,
) {
    const nominal = Date.UTC(year, month - 1, day, hour, minute);
    const offset = (time: number) =>
        tzOffset(FORECAST_TIME_ZONE, new Date(time)) * 60_000;
    const initialOffset = offset(nominal);
    const candidate = nominal - initialOffset;
    const actualOffset = offset(candidate);
    // At the autumn transition, use the later occurrence of the repeated hour.
    if (actualOffset === initialOffset) return candidate;

    const alternate = nominal - actualOffset;
    if (offset(alternate) === actualOffset) return alternate;
    // At the spring transition, move the missing local hour forward.
    return Math.max(candidate, alternate);
}

export function getForecastHourTimestamp(date: string, hour: number) {
    let hours = forecastHoursByDate.get(date);
    if (!hours) {
        const [year, month, day] = date.split('-').map(Number);
        if (!year || !month || !day) return Number.NaN;
        hours = Array.from({ length: 24 }, (_, index) =>
            zagrebForecastTimestamp(year, month, day, index),
        );
        if (forecastHoursByDate.size >= 16) forecastHoursByDate.clear();
        forecastHoursByDate.set(date, hours);
    }
    return hours[hour] ?? Number.NaN;
}

export type ForecastEntry = {
    time: number;
    temperature: number;
    symbol: number;
    windDirection: string | null;
    windStrength: number;
    rain: number;
};

export type ForecastDay = {
    date: string;
    entries: ForecastEntry[];
};

export type WeatherNowResponse = {
    symbol: number | null;
    temperature: number | null;
    measuredTemperature: number | null;
    rain: number;
    windDirection: string | null;
    windSpeed: number;
    snowAccumulation: number;
    rainy: number;
    snowy: number;
    cloudy: number;
    foggy: number;
    thundery: number;
    source: 'forecast' | 'fallback';
    isStale: boolean;
};

export const fallbackWeatherNow: WeatherNowResponse = {
    symbol: null,
    temperature: null,
    measuredTemperature: null,
    rain: 0,
    windDirection: null,
    windSpeed: 0,
    snowAccumulation: 0,
    rainy: 0,
    snowy: 0,
    cloudy: 0.2,
    foggy: 0,
    thundery: 0,
    source: 'fallback',
    isStale: true,
};

export function findClosestForecastEntry(
    forecast: ForecastDay[],
    nowMs: number,
    maxDistanceMs = Number.POSITIVE_INFINITY,
) {
    let closestEntry: ForecastEntry | null = null;
    let minDiff = Number.POSITIVE_INFINITY;

    for (const day of forecast) {
        for (const entry of day.entries) {
            const diff = Math.abs(
                getForecastHourTimestamp(day.date, entry.time) - nowMs,
            );
            if (diff <= maxDistanceMs && diff < minDiff) {
                minDiff = diff;
                closestEntry = entry;
            }
        }
    }

    return closestEntry;
}

export function pickFarmSnowAccumulation(
    farms: Array<{ id: number | string; snowAccumulation: number }>,
    farmId?: string,
): number {
    return pickWeatherFarm(farms, farmId)?.snowAccumulation ?? 0;
}

export function pickWeatherFarm<T extends { id: number | string }>(
    farms: T[],
    farmId?: string,
): T | undefined {
    if (farmId) {
        const farm = farms.find(
            (currentFarm) => String(currentFarm.id) === farmId,
        );
        if (farm) return farm;
    }
    return farms[0];
}
