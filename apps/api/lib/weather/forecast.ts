import {
    createBjelovarForecastReader,
    type ForecastSourceEntry,
} from './forecastXml';
import {
    getForecastHourTimestamp,
    zagrebForecastTimestamp,
} from './weatherNowContract';

const MAX_SOURCE_AGE_MS = 36 * 60 * 60 * 1000;
const EXPIRED_FORECAST_GRACE_MS = 3 * 60 * 60 * 1000;

interface WeatherEntry {
    time: number;
    temperature: number;
    symbol: number;
    windDirection: string | null;
    windStrength: number;
    rain: number;
}

interface DayForecast {
    date: string;
    minTemp: number;
    maxTemp: number;
    symbol: number;
    windDirection: string | null;
    windStrength: number;
    rain: number;
    entries: WeatherEntry[];
}

function parseFiniteNumber(value: string | undefined): number | null {
    if (!value) return null;
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function parseForecastDate(value: string | undefined): string | null {
    if (!value) return null;
    const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\.$/.exec(value.trim());
    if (!match) return null;

    const day = match[1];
    const month = match[2];
    const year = match[3];
    if (!day || !month || !year) return null;

    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function parseIssuedAt(text: string | undefined): Date | null {
    if (!text) return null;

    const match =
        /(\d{1,2})\.(\d{1,2})\.(\d{4})\.\s+u\s+(\d{1,2})(?::(\d{2}))?/.exec(
            text,
        );
    if (!match) return null;

    const day = match[1];
    const month = match[2];
    const year = match[3];
    const hour = match[4];
    const minute = match[5] ?? '0';
    if (!day || !month || !year || !hour) return null;

    return new Date(
        zagrebForecastTimestamp(
            Number.parseInt(year, 10),
            Number.parseInt(month, 10),
            Number.parseInt(day, 10),
            Number.parseInt(hour, 10),
            Number.parseInt(minute, 10),
        ),
    );
}

function parseWind(value: string | undefined): {
    windDirection: string | null;
    windStrength: number;
} {
    if (!value) {
        return { windDirection: null, windStrength: 0 };
    }

    const match = /^([A-Z]+)(\d+)$/.exec(value.trim().toUpperCase());
    if (!match) {
        return { windDirection: null, windStrength: 0 };
    }

    const direction = match[1];
    const strength = Number.parseInt(match[2] ?? '0', 10);
    if (!direction || direction === 'C') {
        return { windDirection: null, windStrength: 0 };
    }

    return {
        windDirection: direction,
        // DHMZ symbols range from calm (C0) through stormy wind (e.g. N4).
        windStrength: Number.isFinite(strength) ? Math.min(strength, 4) : 0,
    };
}

function parseWeatherEntry(entry: ForecastSourceEntry): {
    date: string;
    point: WeatherEntry;
} | null {
    const date = parseForecastDate(entry.date);
    const time = Number.parseInt(entry.hour ?? '', 10);
    const temperature = parseFiniteNumber(entry.fields.t_2m);
    const symbolText = entry.fields.simbol?.trim().replace(/n$/i, '') ?? null;
    const symbol = symbolText ? Number.parseInt(symbolText, 10) : Number.NaN;
    const rain = parseFiniteNumber(entry.fields.oborina) ?? 0;
    const { windDirection, windStrength } = parseWind(entry.fields.vjetar);

    if (
        !date ||
        !Number.isInteger(time) ||
        time < 0 ||
        time > 23 ||
        temperature == null ||
        !Number.isInteger(symbol)
    ) {
        return null;
    }

    return {
        date,
        point: {
            time,
            temperature,
            symbol,
            windDirection,
            windStrength,
            rain,
        },
    };
}

export function isForecastIssueRecent(issuedAtMs: number, nowMs: number) {
    return nowMs - issuedAtMs <= MAX_SOURCE_AGE_MS;
}

function validateForecastFreshness(
    forecast: DayForecast[],
    issuedAt: Date | null,
    now: Date,
) {
    const nowTime = now.getTime();

    if (issuedAt && !isForecastIssueRecent(issuedAt.getTime(), nowTime)) {
        throw new Error(
            `DHMZ forecast feed is stale; last update was ${issuedAt.toISOString()}`,
        );
    }

    const latestEntryTime = forecast.reduce((latest, day) => {
        const dayLatest = day.entries.reduce((entryLatest, entry) => {
            const timestamp = getForecastHourTimestamp(day.date, entry.time);
            return Number.isFinite(timestamp)
                ? Math.max(entryLatest, timestamp)
                : entryLatest;
        }, Number.NEGATIVE_INFINITY);
        return Math.max(latest, dayLatest);
    }, Number.NEGATIVE_INFINITY);

    if (
        latestEntryTime === Number.NEGATIVE_INFINITY ||
        latestEntryTime < nowTime - EXPIRED_FORECAST_GRACE_MS
    ) {
        throw new Error('DHMZ forecast feed does not contain current data');
    }
    return Math.min(
        issuedAt ? issuedAt.getTime() + MAX_SOURCE_AGE_MS : Infinity,
        latestEntryTime + EXPIRED_FORECAST_GRACE_MS,
    );
}

function projectBjelovarForecast(
    {
        entries,
        issue,
    }: ReturnType<ReturnType<typeof createBjelovarForecastReader>['finish']>,
    now: Date,
) {
    const forecastByDate = new Map<string, DayForecast>();

    for (const sourceEntry of entries) {
        const parsedEntry = parseWeatherEntry(sourceEntry);
        if (!parsedEntry) continue;

        const { date, point } = parsedEntry;
        const currentDay = forecastByDate.get(date);

        if (!currentDay) {
            forecastByDate.set(date, {
                date,
                minTemp: point.temperature,
                maxTemp: point.temperature,
                windDirection: point.windDirection,
                windStrength: point.windStrength,
                entries: [point],
                symbol: point.symbol,
                rain: point.rain,
            });
            continue;
        }

        currentDay.minTemp = Math.min(currentDay.minTemp, point.temperature);
        currentDay.maxTemp = Math.max(currentDay.maxTemp, point.temperature);
        currentDay.rain += point.rain;

        if (point.windStrength > currentDay.windStrength) {
            currentDay.windDirection = point.windDirection;
            currentDay.windStrength = point.windStrength;
        }
        currentDay.entries.push(point);
    }

    const forecast = Array.from(forecastByDate.values())
        .map((day) => ({
            ...day,
            entries: day.entries.sort((a, b) => a.time - b.time),
            rain: Math.round(day.rain * 10) / 10,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

    if (forecast.length === 0) {
        throw new Error('No usable Bjelovar forecast entries found.');
    }

    const issuedAt = parseIssuedAt(issue);
    const validUntilMs = validateForecastFreshness(forecast, issuedAt, now);

    return { forecast, issuedAtMs: issuedAt?.getTime() ?? null, validUntilMs };
}

export async function parseBjelovarForecastXml(
    xml: string,
    now: Date = new Date(),
): Promise<DayForecast[]> {
    const reader = createBjelovarForecastReader();
    reader.write(xml);
    return projectBjelovarForecast(reader.finish(), now).forecast;
}

const MAX_FEED_BYTES = 16 * 1024 * 1024;
const DHMZ_FORECAST_URL = 'https://meteo.hr/7d_graf_i_simboli.xml';

function forecastSourceUrl() {
    if (process.env.TEST_ENV === '1') {
        const url = URL.parse(
            process.env.GREDICE_WEATHER_TEST_SOURCE_URL ?? '',
        );
        if (
            url?.protocol === 'http:' &&
            ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
            !url.username &&
            !url.password &&
            !url.hash
        )
            return url.href;
    }
    return DHMZ_FORECAST_URL;
}

export async function fetchBjelovarForecastSnapshot(now = new Date()) {
    const response = await fetch(forecastSourceUrl(), {
        cache: 'no-store',
        signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new Error(`DHMZ forecast request failed with ${response.status}`);
    }
    if (Number(response.headers.get('content-length')) > MAX_FEED_BYTES) {
        await response.body.cancel();
        throw new Error('DHMZ forecast feed is too large');
    }

    const source = response.body.getReader();
    const decoder = new TextDecoder();
    const forecast = createBjelovarForecastReader();
    let bytes = 0;
    try {
        for (
            let chunk = await source.read();
            !chunk.done;
            chunk = await source.read()
        ) {
            bytes += chunk.value.byteLength;
            if (bytes > MAX_FEED_BYTES)
                throw new Error('DHMZ forecast feed is too large');
            forecast.write(decoder.decode(chunk.value, { stream: true }));
        }
        forecast.write(decoder.decode());
        return projectBjelovarForecast(forecast.finish(), now);
    } catch (error) {
        await source.cancel().catch(() => undefined);
        throw error;
    } finally {
        source.releaseLock();
    }
}
