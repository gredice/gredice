import { createHmac, timingSafeEqual } from 'node:crypto';
import {
    getFarms,
    getWeatherHistory,
    getWeatherHistoryBounds,
    grediceCached,
    grediceCacheKeys,
} from '@gredice/storage';
import { type Context, Hono } from 'hono';
import { describeRoute } from 'hono-openapi';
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
    fallbackWeatherNow,
    findClosestForecastEntry,
    pickFarmSnowAccumulation,
    pickWeatherFarm,
} from '../../../../lib/weather/weatherNowContract';

// import { signalcoClient } from '@gredice/signalco';

async function getCachedBjelovarForecast(
    key = grediceCacheKeys.forecastBjelovar,
    load = getBjelovarForecast,
) {
    return grediceCached(key, load, 60 * 60).catch((error) => {
        console.warn('Weather forecast unavailable', { error });
        return [];
    });
}

export async function weatherBaseline(context: Context) {
    const secret = process.env.GREDICE_WEATHER_NATIVE_AB_SECRET;
    const run = context.req.query('weatherRun');
    const edge = context.req.query('weatherEdge');
    const proof = context.req.query('weatherProof');
    if (
        process.env.VERCEL_ENV !== 'preview' ||
        !process.env.GREDICE_DIRECTORY_CACHE_PREFIX?.trim() ||
        !secret ||
        secret.length < 32 ||
        !run ||
        !/^[a-z0-9-]{1,48}$/.test(run) ||
        (edge !== 'cold' && edge !== 'warm') ||
        !proof ||
        !/^[0-9a-f]{64}$/.test(proof)
    ) {
        context.header('Cache-Control', 'private, no-store');
        return context.notFound();
    }

    const signature = createHmac('sha256', secret)
        .update(`${context.req.path}\n${run}\n${edge}`)
        .digest();
    if (!timingSafeEqual(Buffer.from(proof, 'hex'), signature)) {
        context.header('Cache-Control', 'private, no-store');
        return context.notFound();
    }

    const start = performance.now();
    let redis = 'hit';
    let upstream = 'none';
    const forecast = await getCachedBjelovarForecast(
        `${grediceCacheKeys.forecastBjelovar}:benchmark:hono:${run}`,
        async () => {
            redis = 'miss';
            upstream = 'error';
            const { snapshot, transport } =
                await fetchBjelovarForecastWithTransport();
            upstream = transport;
            return snapshot.forecast;
        },
    );
    context.header('X-Gredice-Weather-Engine', 'hono');
    context.header('X-Gredice-Weather-Redis', redis);
    context.header('X-Gredice-Weather-Upstream', upstream);
    context.header(
        'Server-Timing',
        `weather;dur=${(performance.now() - start).toFixed(2)}`,
    );
    setCacheControl(context, cacheControlPresets.weatherShortTerm);
    return context.json(forecast ?? []);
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

const app = new Hono()
    .use('/', async (context, next) => {
        const benchmark = context.req.query('weatherBenchmark');
        if (benchmark === undefined) return next();

        context.header('Cache-Control', 'private, no-store');
        const preview = process.env.VERCEL_ENV === 'preview';
        const secret = preview
            ? process.env.GREDICE_WEATHER_GO_SECRET
            : getProductionWeatherVerificationToken();
        if (
            context.req.method !== 'GET' ||
            !isWeatherBenchmarkAuthorized(context, secret)
        ) {
            return context.notFound();
        }
        if (
            (benchmark !== 'go' &&
                benchmark !== 'ts' &&
                benchmark !== 'auto') ||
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
            return context.json(
                { error: 'Weather benchmark unavailable' },
                502,
            );
        }
    })
    .get(
        '/',
        describeRoute({
            description: 'Get weather forecast',
        }),
        async (context) => {
            const forecast = await getCachedBjelovarForecast();
            setCacheControl(context, cacheControlPresets.weatherShortTerm);
            return context.json(forecast ?? []);
        },
    )
    .get(
        '/now',
        describeRoute({
            description: 'Get current weather',
        }),
        async (context) => {
            const farmId = context.req.query('farmId');
            const [forecast, source, farms] = await Promise.all([
                getCachedBjelovarForecast(),
                getDhmzWeatherAlerts(),
                getFarms(),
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

            const farm = pickWeatherFarm(farms, farmId);
            const snowAccumulation = pickFarmSnowAccumulation(farms, farmId);
            const alerts = filterWeatherAlertsForFarm(source.alerts, farm);

            const closestEntry = findClosestForecastEntry(forecast, Date.now());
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
    )
    .get(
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
    )
    .get(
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
    )
    .get(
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
    );

export default app;
