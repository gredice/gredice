import { timingSafeEqual } from 'node:crypto';
import {
    getFarms,
    getWeatherHistory,
    getWeatherHistoryBounds,
    grediceCached,
    grediceCacheKeys,
} from '@gredice/storage';
import { describeRoute } from '../../../../lib/http/apiOpenApi';
import {
    type ApiContext as Context,
    defineApiRoute,
    type MiddlewareHandler,
} from '../../../../lib/http/apiRoute';
import {
    cacheControlPresets,
    setCacheControl,
} from '../../../../lib/http/cacheControl';
import {
    type DhmzWeatherAlert,
    filterWeatherAlertsForFarm,
    getDhmzWeatherAlerts,
    resolveWeatherAlertRegionCode,
} from '../../../../lib/weather/alerts';
import {
    fetchBjelovarForecastWithTransport,
    getBjelovarForecast,
    getProductionWeatherVerificationToken,
} from '../../../../lib/weather/forecast';
import { populateWeatherFromSymbol } from '../../../../lib/weather/populateWeatherFromSymbol';
import {
    closestBenchmarkWeatherEntry,
    readBenchmarkWeatherFarm,
} from '../../../../lib/weather/weatherNowBenchmark';
import {
    fallbackWeatherNow,
    findClosestForecastEntry,
    pickWeatherFarm,
} from '../../../../lib/weather/weatherNowContract';

const route = defineApiRoute();

// import { signalcoClient } from '@gredice/signalco';

async function getCachedBjelovarForecast(load = getBjelovarForecast) {
    return grediceCached(
        grediceCacheKeys.forecastBjelovar,
        load,
        60 * 60,
    ).catch((error) => {
        console.warn('Weather forecast unavailable', { error });
        return [];
    });
}

function isWeatherBenchmarkAuthorized(
    context: Context,
    secret: string | undefined,
) {
    const token = context.req.header('X-Gredice-Weather-Benchmark-Token');
    if (!secret || secret.length < 32 || !token) return false;
    const supplied = Buffer.from(token);
    const expected = Buffer.from(secret);
    return (
        supplied.length === expected.length &&
        timingSafeEqual(supplied, expected)
    );
}

function setWeatherAlertCacheControl(
    context: Context,
    alerts: DhmzWeatherAlert[],
    complete: boolean,
) {
    if (!complete) {
        context.header('Cache-Control', 'no-store');
        return;
    }
    if (alerts.length === 0) {
        setCacheControl(context, cacheControlPresets.weatherShortTerm);
        return;
    }

    const expiresAt = Math.min(
        ...alerts.map((alert) => Date.parse(alert.expires)),
    );
    const maxAgeSeconds = Math.max(
        0,
        Math.min(
            cacheControlPresets.weatherShortTerm.maxAgeSeconds,
            Math.floor((expiresAt - Date.now()) / 1000),
        ),
    );
    setCacheControl(context, {
        maxAgeSeconds,
        sharedMaxAgeSeconds: maxAgeSeconds,
        mustRevalidate: true,
    });
}

export async function verifyWeatherTransport(context: Context) {
    const benchmark = context.req.query('weatherBenchmark');
    context.header('Cache-Control', 'private, no-store');
    const preview = process.env.VERCEL_ENV === 'preview';
    const secret = preview
        ? process.env.GREDICE_WEATHER_GO_SECRET
        : getProductionWeatherVerificationToken();
    if (
        context.req.method !== 'GET' ||
        benchmark === undefined ||
        !isWeatherBenchmarkAuthorized(context, secret)
    ) {
        return context.notFound();
    }
    if (
        (benchmark !== 'go' && benchmark !== 'ts' && benchmark !== 'auto') ||
        (preview ? benchmark === 'auto' : benchmark === 'go')
    ) {
        return context.json({ error: 'Invalid benchmark transport' }, 400);
    }
    try {
        const start = performance.now();
        const { snapshot, transport } =
            await fetchBjelovarForecastWithTransport(
                undefined,
                benchmark === 'auto' ? undefined : benchmark,
            );
        context.header('X-Gredice-Weather-Transport', transport);
        context.header(
            'Server-Timing',
            `weather;dur=${(performance.now() - start).toFixed(2)}`,
        );
        return context.json(snapshot.forecast);
    } catch {
        return context.json({ error: 'Weather benchmark unavailable' }, 502);
    }
}

const handleWeatherBenchmark: MiddlewareHandler = (context, next) => {
    return context.req.query('weatherBenchmark') === undefined
        ? next()
        : verifyWeatherTransport(context);
};

const app = {
    getRoot: route(
        '/',
        handleWeatherBenchmark,
        describeRoute({
            description: 'Get weather forecast',
        }),
        async (context) => {
            const forecast = await getCachedBjelovarForecast();
            setCacheControl(context, cacheControlPresets.weatherShortTerm);
            return context.json(forecast ?? []);
        },
    ),
    getNow: route(
        '/now',
        describeRoute({
            description: 'Get current weather',
        }),
        async (context) => {
            const farmId = context.req.query('farmId');
            const mode = context.req.header('X-Gredice-Weather-Now-Mode');
            const narrow =
                process.env.TEST_ENV === '1' &&
                (mode === 'typescript' || mode === 'typescript-direct') &&
                isWeatherBenchmarkAuthorized(
                    context,
                    process.env.GREDICE_WEATHER_NOW_BENCHMARK_SECRET,
                );
            const [forecast, source, farm] = await Promise.all([
                getCachedBjelovarForecast(
                    narrow && mode === 'typescript-direct'
                        ? async () =>
                              (
                                  await fetchBjelovarForecastWithTransport(
                                      undefined,
                                      'ts',
                                  )
                              ).snapshot.forecast
                        : undefined,
                ),
                getDhmzWeatherAlerts(),
                narrow
                    ? readBenchmarkWeatherFarm(farmId)
                    : getFarms().then((farms) =>
                          pickWeatherFarm(farms, farmId),
                      ),
            ]);

            // const measurements = await grediceCached(grediceCacheKeys.airSensorOpgIb, async () => {
            //     const airSensorData = await signalcoClient().GET('/entity/{id}', { params: { path: { id: '565c2653-b3eb-4a7e-9399-bf5734128e03' } } });
            //     const temperatureContact = airSensorData.data?.contacts?.find((contact) => contact.contactName === 'temperature');
            //     const actualTemperature =
            //         temperatureContact &&
            //             temperatureContact.timeStamp &&
            //             typeof temperatureContact.valueSerialized === 'string' &&
            //             TZDate.now() - new Date(temperatureContact.timeStamp).getTime() < 1000 * 60 * 60 * 6 // within the last 6 hours
            //             ? parseFloat(temperatureContact.valueSerialized)
            //             : null;
            //     return {
            //         actualTemperature
            //     };
            // }, 60 * 60);

            if (narrow)
                context.header(
                    'X-Gredice-Weather-Now-Runtime',
                    mode === 'typescript-direct'
                        ? 'TypeScriptDirect'
                        : 'TypeScript',
                );
            const snowAccumulation = farm?.snowAccumulation ?? 0;
            const alerts = filterWeatherAlertsForFarm(source.alerts, farm);

            const closestEntry = (
                narrow ? closestBenchmarkWeatherEntry : findClosestForecastEntry
            )(forecast, Date.now());
            setWeatherAlertCacheControl(
                context,
                alerts,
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
                measuredTemperature: null as number | null, //measurements?.actualTemperature,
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
            description: 'Get regional weather alerts for a farm',
        }),
        async (context) => {
            const farmId = context.req.query('farmId');
            const [farms, source] = await Promise.all([
                getFarms(),
                getDhmzWeatherAlerts(),
            ]);
            const farm = pickWeatherFarm(farms, farmId);
            const alerts = filterWeatherAlertsForFarm(source.alerts, farm);
            setWeatherAlertCacheControl(context, alerts, source.complete);
            return context.json({
                alerts,
                regionCode: resolveWeatherAlertRegionCode(farm),
            });
        },
    ),
    getHistory: route(
        '/history',
        describeRoute({
            description: 'Get historical weather data',
        }),
        async (context) => {
            const fromParam = context.req.query('from');
            const toParam = context.req.query('to');

            const from = fromParam ? new Date(fromParam) : undefined;
            const to = toParam ? new Date(toParam) : undefined;

            if (from && Number.isNaN(from.getTime())) {
                return context.json({ error: 'Invalid "from" date' }, 400);
            }
            if (to && Number.isNaN(to.getTime())) {
                return context.json({ error: 'Invalid "to" date' }, 400);
            }

            const history = await getWeatherHistory(from, to);
            setCacheControl(context, cacheControlPresets.weatherShortTerm);
            return context.json(history);
        },
    ),
    getHistoryRange: route(
        '/history/range',
        describeRoute({
            description: 'Get the available range of historical weather data',
        }),
        async (context) => {
            const bounds = await getWeatherHistoryBounds();
            setCacheControl(context, cacheControlPresets.weatherShortTerm);
            return context.json({
                from: bounds.from ? bounds.from.toISOString() : null,
                to: bounds.to ? bounds.to.toISOString() : null,
            });
        },
    ),
};

export default app;
