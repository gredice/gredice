import {
    getWeatherForecastFarm,
    getWeatherHistoryBounds,
    getWeatherHistoryPage,
} from '@gredice/storage';
import { z } from 'zod';
import { publicSecurity } from '../../../../lib/docs/security';
import { describeRoute, validator } from '../../../../lib/http/apiOpenApi';
import {
    type ApiContext as Context,
    defineApiRoute,
} from '../../../../lib/http/apiRoute';
import {
    cacheControlPresets,
    setCacheControl,
} from '../../../../lib/http/cacheControl';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../../../../lib/http/pagination';
import {
    alertSortKey,
    configuredRegionCode,
    filterWeatherAlertsForFarm,
    getDhmzWeatherAlerts,
    resolveWeatherAlertRegionCode,
} from '../../../../lib/weather/alerts';
import { getCachedBjelovarForecast } from '../../../../lib/weather/cachedForecast';
import { populateWeatherFromSymbol } from '../../../../lib/weather/populateWeatherFromSymbol';
import {
    fallbackWeatherNow,
    findClosestForecastEntry,
} from '../../../../lib/weather/weatherNowContract';

const route = defineApiRoute();

function cacheProviderResponse(context: Context, expiresAt: number) {
    const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
    setCacheControl(context, {
        maxAgeSeconds: remaining,
        sharedMaxAgeSeconds: remaining,
        mustRevalidate: true,
    });
}

function setFarmWeatherCacheControl(context: Context, complete: boolean) {
    if (complete) setCacheControl(context, cacheControlPresets.publicRead);
    else context.header('Cache-Control', 'no-store');
}

async function readPublicForecast() {
    try {
        return await getCachedBjelovarForecast();
    } catch (error) {
        console.warn('Weather forecast unavailable', { error });
        return null;
    }
}

const app = {
    getRoot: route(
        '/',
        describeRoute({
            description: 'List forecast days in date order.',
            security: publicSecurity,
            responses: paginationResponse({
                type: 'object',
                properties: {
                    date: { type: 'string', format: 'date' },
                    entries: { type: 'array', items: { type: 'object' } },
                },
            }),
        }),
        validator('query', z.object(paginationQuery())),
        async (context) => {
            if (context.req.query('weatherBenchmark') !== undefined) {
                context.header('Cache-Control', 'private, no-store');
                return context.notFound();
            }
            const { limit, cursor } = context.req.valid('query');
            const codec = cursorCodec('weather-forecast', z.iso.date());
            const afterDate =
                cursor === undefined ? undefined : codec.decode(cursor);
            const snapshot = await readPublicForecast();
            const forecast = (snapshot?.forecast ?? []).filter(
                (day) => !afterDate || day.date > afterDate,
            );
            if (snapshot) {
                cacheProviderResponse(context, snapshot.expiresAt);
            } else context.header('Cache-Control', 'no-store');
            return context.json(
                cursorPage(forecast, limit, (day) => codec.encode(day.date)),
            );
        },
    ),
    getSky: route(
        '/sky',
        describeRoute({
            description:
                'Return forecast sky intensities for the public site and the time when they need refreshing.',
            security: publicSecurity,
            responses: {
                200: {
                    description: 'Public sky conditions',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    cloudy: { type: 'number' },
                                    foggy: { type: 'number' },
                                    rainy: { type: 'number' },
                                    snowy: { type: 'number' },
                                    thundery: { type: 'number' },
                                    validUntil: {
                                        type: 'string',
                                        format: 'date-time',
                                    },
                                },
                            },
                        },
                    },
                },
                503: { description: 'The forecast provider is unavailable.' },
            },
        }),
        async (context) => {
            const snapshot = await readPublicForecast();
            const now = Date.now();
            const entry =
                snapshot && findClosestForecastEntry(snapshot.forecast, now);
            if (!snapshot || !entry) {
                context.header('Cache-Control', 'no-store');
                return context.json({ error: 'Weather unavailable' }, 503);
            }
            // Forecast entries use whole hours. Nearest-entry selection can
            // change on any full or half hour, including through Zagreb DST.
            const halfHourMs = 30 * 60_000;
            const expiresAt = Math.min(
                snapshot.expiresAt,
                Math.ceil(now / halfHourMs) * halfHourMs,
            );
            cacheProviderResponse(context, expiresAt);
            return context.json({
                ...populateWeatherFromSymbol(entry.symbol),
                validUntil: new Date(expiresAt).toISOString(),
            });
        },
    ),
    getNow: route(
        '/now',
        describeRoute({
            description: 'Get current weather',
        }),
        async (context) => {
            const farmId = context.req.query('farmId');
            const [forecast, source, farm] = await Promise.all([
                readPublicForecast(),
                getDhmzWeatherAlerts(),
                getWeatherForecastFarm(farmId),
            ]);
            const snowAccumulation = farm?.snowAccumulation ?? 0;
            const alerts = filterWeatherAlertsForFarm(source.alerts, farm);
            const closestEntry = findClosestForecastEntry(
                forecast?.forecast ?? [],
                Date.now(),
            );
            setFarmWeatherCacheControl(
                context,
                source.complete && !!closestEntry,
            );
            if (!closestEntry) {
                return context.json({
                    ...fallbackWeatherNow,
                    snowAccumulation,
                    alerts,
                });
            }
            const weather = {
                symbol: closestEntry.symbol,
                temperature: closestEntry?.temperature,
                measuredTemperature: null as number | null,
                rain: closestEntry.rain,
                windDirection: closestEntry.windDirection,
                windSpeed: closestEntry.windStrength,
                snowAccumulation,
                ...populateWeatherFromSymbol(closestEntry.symbol),
                source: 'forecast' as const,
                isStale: false,
                alerts,
            };

            return context.json(weather);
        },
    ),
    getAlerts: route(
        '/alerts',
        describeRoute({
            description:
                'List regional weather alerts for a farm, ordered by severity and onset.',
            security: publicSecurity,
            responses: paginationResponse(
                {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        onset: { type: 'string', format: 'date-time' },
                        expires: { type: 'string', format: 'date-time' },
                    },
                },
                { regionCode: { type: 'string' } },
            ),
        }),
        validator(
            'query',
            z.object({ farmId: z.string().optional(), ...paginationQuery() }),
        ),
        async (context) => {
            const { farmId, cursor, limit } = context.req.valid('query');
            const [farm, source] = await Promise.all([
                configuredRegionCode()
                    ? undefined
                    : getWeatherForecastFarm(farmId),
                getDhmzWeatherAlerts(),
            ]);
            const alerts = filterWeatherAlertsForFarm(source.alerts, farm);
            setFarmWeatherCacheControl(context, source.complete);
            const regionCode = resolveWeatherAlertRegionCode(farm);
            const codec = cursorCodec(
                JSON.stringify(['weather-alerts', farmId ?? null, regionCode]),
                z.string(),
            );
            const after =
                cursor === undefined ? undefined : codec.decode(cursor);
            const matching =
                after === undefined
                    ? alerts
                    : alerts.filter(
                          (alert) =>
                              alertSortKey(alert).localeCompare(after) > 0,
                      );
            return context.json({
                ...cursorPage(matching, limit, (alert) =>
                    codec.encode(alertSortKey(alert)),
                ),
                regionCode,
            });
        },
    ),
    getHistory: route(
        '/history',
        describeRoute({
            description:
                'List recorded weather observations in ascending time order within an optional inclusive range.',
            security: publicSecurity,
            responses: paginationResponse({
                type: 'object',
                properties: {
                    id: { type: 'integer' },
                    recordedAt: { type: 'string', format: 'date-time' },
                },
            }),
        }),
        validator(
            'query',
            z.object({
                from: z.string().optional(),
                to: z.string().optional(),
                ...paginationQuery(100, 500),
            }),
        ),
        async (context) => {
            const {
                from: fromParam,
                to: toParam,
                cursor,
                limit,
            } = context.req.valid('query');
            const from = fromParam ? new Date(fromParam) : undefined;
            const to = toParam ? new Date(toParam) : undefined;
            if (from && Number.isNaN(from.getTime())) {
                return context.json({ error: 'Invalid "from" date' }, 400);
            }
            if (to && Number.isNaN(to.getTime())) {
                return context.json({ error: 'Invalid "to" date' }, 400);
            }
            const page = await getWeatherHistoryPage({
                from,
                to,
                limit,
                cursor,
            });
            setCacheControl(context, cacheControlPresets.publicRead);
            return context.json(page);
        },
    ),
    getHistoryRange: route(
        '/history/range',
        describeRoute({
            description: 'Get the available range of historical weather data',
        }),
        async (context) => {
            const bounds = await getWeatherHistoryBounds();
            setCacheControl(context, cacheControlPresets.publicRead);
            return context.json({
                from: bounds.from ? bounds.from.toISOString() : null,
                to: bounds.to ? bounds.to.toISOString() : null,
            });
        },
    ),
};

export default app;
