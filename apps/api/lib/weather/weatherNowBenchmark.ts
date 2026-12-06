import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TZDate } from '@date-fns/tz';
import { Pool } from 'pg';
import type { ForecastDay, ForecastEntry } from './weatherNowContract';

let connection: Pool | undefined;
let statement: Promise<string> | undefined;

export async function readBenchmarkWeatherFarm(farmId: string | undefined) {
    connection ??= new Pool({ connectionString: process.env.POSTGRES_URL });
    statement ??= readFile(
        join(process.cwd(), 'internal/weatherforecast/now_farm.sql'),
        'utf8',
    );
    const { rows } = await connection.query<[string, string, string]>({
        text: await statement,
        values: [farmId ?? ''],
        rowMode: 'array',
    });
    const [row] = rows;
    return (
        row && {
            latitude: Number(row[0]),
            longitude: Number(row[1]),
            snowAccumulation: Number(row[2]),
        }
    );
}

const timestamps = new Map<string, number[]>();

function forecastHours(date: string) {
    const existing = timestamps.get(date);
    if (existing) return existing;
    const [year, month, day] = date.split('-').map(Number);
    const hours = Array.from({ length: 24 }, (_, hour) =>
        new TZDate(
            year,
            month - 1,
            day,
            hour,
            0,
            0,
            0,
            'Europe/Zagreb',
        ).getTime(),
    );
    if (timestamps.size === 16) timestamps.clear();
    timestamps.set(date, hours);
    return hours;
}

export function closestBenchmarkWeatherEntry(
    forecast: ForecastDay[],
    now: number,
) {
    let closest: ForecastEntry | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const day of forecast) {
        const hours = forecastHours(day.date);
        for (const entry of day.entries) {
            const stamp = hours[entry.time];
            if (stamp === undefined) continue;
            const diff = Math.abs(stamp - now);
            if (diff < distance) {
                closest = entry;
                distance = diff;
            }
        }
    }
    return closest;
}
